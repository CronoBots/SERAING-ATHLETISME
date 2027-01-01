/**
 * Textes et destinataires des notifications. Fonctions pures, communes à l'application (abonnement) et au robot
 * (scripts/prevenir.mjs) : testées dans tests/messages.test.ts.
 */
import type { ClubInfo, Comp, CompInfo, NewsItem } from '../types.ts';
import { CLUB } from '../club.ts';
import { ordinal, place as placeOf, time } from './format.ts';
import { buildAthletes, personId } from './model.ts';
import { hour, trainingsOn } from './trainings.ts';

/** Ce que le téléphone a choisi : tous les résultats, podiums seulement, articles, rappels. */
export type Kind = 'results' | 'podium' | 'club' | 'cross' | 'training-eve' | 'training-day';
export interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  athletes: string[];
  groups: string[];
  kinds: Kind[];
}
export interface Message {
  /** Identifiant durable : un message ne part qu'une fois. */
  id: string;
  kind: Exclude<Kind, 'podium'>;
  title: string;
  body: string;
  url: string;
  /** Empreintes des athlètes concernés (résultats). */
  to?: string[];
  place?: number;
  /** Catégories concernées (entraînements). */
  groups?: string[];
  /** Compétition et ligne courte, pour regrouper les résultats nombreux. */
  comp?: { id: string; title: string };
  short?: string;
}

/** Empreinte d'un athlète : la seule chose que le téléphone transmet sur les athlètes suivis. */
export async function athleteKey(id: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sa|${id}`));
  return [...new Uint8Array(hash)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const MEDAL = ['', '🥇 ', '🥈 ', '🥉 '];

/** Un message par athlète classé, un seul par équipe de relais. */
export async function resultMessages(info: CompInfo, comp: Comp): Promise<Message[]> {
  const out = new Map<string, Message>();
  for (const a of buildAthletes([{ info, comp }]))
    for (const r of a.races) {
      if (r.place == null) continue;
      const id = r.relay ? `res|${info.id}|${r.event.id}|equipe-${r.row.bib}-${personId(r.row.name)}` : `res|${info.id}|${r.event.id}|${a.id}`;
      const key = await athleteKey(a.id);
      const known = out.get(id);
      if (known) {
        known.to!.push(key);
        continue;
      }
      // Classement provisoire : le nombre de classés monte encore
      const nth = ordinal(r.place, r.relay || a.sex === 'W');
      const rank = `${nth}${r.event.status === 'official' ? ` sur ${r.of}` : ' (provisoire)'}`;
      const who = r.relay ? r.row.name : a.first;
      const team = r.row.members?.filter((m) => m.club === CLUB.code).map((m) => m.name);
      out.set(id, {
        id,
        kind: 'results',
        title: `${MEDAL[r.place] ?? ''}${who}\u00a0: ${rank}`,
        body: [r.event.title, r.time == null ? null : time(r.time), info.title].filter(Boolean).join(' · ') + (r.relay && team?.length ? `\n${team.join(', ')}` : ''),
        url: `./#/course/${info.id}/${r.event.id}`,
        to: [key],
        place: r.place,
        comp: { id: info.id, title: info.title },
        short: `${who} ${nth}`,
      });
    }
  return [...out.values()];
}

const recent = (iso: string, today: string, days: number) => {
  const age = (Date.parse(today) - Date.parse(iso)) / 864e5;
  return age >= 0 && age <= days;
};

/** Articles du club publiés ces trois derniers jours. */
export const newsMessages = (news: NewsItem[], today: string): Message[] =>
  news.filter((n) => recent(n.date, today, 3)).map((n) => ({ id: `art|${n.url}`, kind: 'club', title: 'Nouvelle du club', body: n.title, url: n.url }));

/** Heure belge : « 07:05 ». */
export const clock = (now: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);

/**
 * Rappels à préparer à cette heure, en Belgique : ceux du jour le matin, ceux du lendemain le soir. Tous les passages de
 * la plage s'en chargent, car GitHub en saute parfois ; un message déjà envoyé ne repart pas.
 */
export function reminderMoment(now: Date): 'jour' | 'veille' | null {
  const h = Number(clock(now).slice(0, 2));
  if (h >= 7 && h < 11) return 'jour';
  return h >= 19 && h < 22 ? 'veille' : null;
}

/** La nuit, une notification réveille : les résultats attendent le matin. */
export const isNight = (now: Date) => {
  const h = Number(clock(now).slice(0, 2));
  return h >= 22 || h < 7;
};

/** Rappels : entraînements du jour (le matin, sauf séance commencée à `now`), entraînements et cross du lendemain (le soir). */
export function reminders(club: ClubInfo, iso: string, when: 'jour' | 'veille', now = '00:00'): Message[] {
  const kind = when === 'jour' ? 'training-day' : 'training-eve';
  const word = when === 'jour' ? 'aujourd’hui' : 'demain';
  const out: Message[] = trainingsOn(club, iso).filter(({ x }) => when === 'veille' || x.from > now).map(({ g, x }) => ({
    id: `ent|${kind}|${iso}|${g.group}|${x.from}`,
    kind,
    title: `Entraînement ${word} · ${hour(x.from)}\u00a0–\u00a0${hour(x.to)}`,
    body: g.group,
    url: './#/agenda',
    groups: g.cats,
  }));
  if (when === 'veille')
    for (const e of club.calendar)
      if (e.kind === 'cross' && e.start === iso)
        out.push({ id: `cross|${iso}|${e.name}`, kind: 'cross', title: `Demain\u00a0: ${e.name}`, body: `${placeOf({ place: e.place, organizer: '' })}. Dans le sac\u00a0: dossard, épingles, spikes et vêtements de rechange.`, url: './#/agenda' });
  return out;
}

/** Les messages d'un téléphone, selon ses choix ; à partir de quatre résultats d'une compétition, un seul message. */
export function messagesFor(sub: Subscription, all: Message[]): Message[] {
  const kinds = new Set(sub.kinds);
  const athletes = new Set(sub.athletes);
  const mine = all.filter((m) => {
    if (m.kind === 'results') return (kinds.has('results') || (m.place! <= 3 && kinds.has('podium'))) && m.to!.some((k) => athletes.has(k));
    return kinds.has(m.kind) && (!m.groups || m.groups.some((g) => sub.groups.includes(g)));
  });
  const byComp = new Map<string, Message[]>();
  for (const m of mine) if (m.comp) byComp.set(m.comp.id, [...(byComp.get(m.comp.id) ?? []), m]);
  const grouped = [...byComp.values()].flatMap((list) =>
    list.length < 4
      ? list
      : [{ ...list[0], id: `${list[0].id}|groupe`, title: `${list.length} résultats · ${list[0].comp!.title}`, body: [...list].sort((a, b) => a.place! - b.place!).map((m) => m.short).join(', '), url: `./#/competition/${list[0].comp!.id}` }],
  );
  return [...mine.filter((m) => !m.comp), ...grouped];
}
