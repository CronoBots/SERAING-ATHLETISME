import type { ReactNode } from 'react';
import { type Athlete, type Race, catName, catSex } from '../lib/model';
import type { CalendarEvent, CompInfo } from '../types';
import { capital, countdown, dateRange, fromISO, gap, monthShort, pace, place, plural, seasonDay, time, weekday } from '../lib/format';
import { navigate } from '../router';
import { type State, followed, getState, refresh, select, toggleFollow, useStore } from '../store';
import { haptic } from '../lib/motion';
import { trendOf } from '../lib/insights';
import { openEvent } from './EventSheet';
import { Icon } from './Icon';
import { openSearch } from './Search';
import { Avatar, PlaceLabel, overlay } from './ui';

export function DateBlock({ iso, accent }: { iso: string; accent?: boolean }) {
  return (
    <span className={`date-block${accent ? ' accent' : ''}`} aria-hidden="true">
      <span className="m">{monthShort(iso).replace('.', '').toUpperCase()}</span>
      <span className="d">{fromISO(iso).getDate()}</span>
    </span>
  );
}

let again: ReturnType<typeof setTimeout> | undefined;
/** Actualiser : relit les fichiers publiés, puis dit ce qui a changé. */
export async function runRefresh(silent = false) {
  const fresh = await refresh();
  const s = getState();
  // Copie affichée faute de réseau rapide : nouvel essai un peu plus tard
  if (s.partial && navigator.onLine && !s.demo) {
    clearTimeout(again);
    again = setTimeout(() => document.visibilityState === 'visible' && void runRefresh(true), 20_000);
  }
  if (fresh.length) {
    const names = [...new Set(fresh.map((f) => f.athlete.first))];
    overlay.toast(`Nouveaux résultats : ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}`, '🏃');
    const ids = new Set(fresh.map((f) => `${f.athlete.id}@${f.comp.id}`));
    if (s.athletes.some((a) => a.races.some((r) => ids.has(`${a.id}@${r.comp.id}`) && r.place != null && r.place <= 3))) overlay.celebrate();
  } else if (!silent) {
    if (s.demo) overlay.toast('Démonstration : résultats fictifs', 'ℹ️');
    else if (s.partial || s.status === 'offline') overlay.toast('Connexion faible ou coupée : dernières données affichées', '⚠️');
    else overlay.toast('Tout est à jour');
  }
}

export function HeadActions() {
  const { refreshing } = useStore();
  return (
    <>
      <button type="button" className="refresh-btn" onClick={openSearch} aria-label="Rechercher" title="Rechercher (Ctrl+K)">
        <Icon name="search" />
      </button>
      <button type="button" className={`refresh-btn${refreshing ? ' busy' : ''}`} onClick={() => void runRefresh()} disabled={refreshing} aria-label="Actualiser" title="Actualiser">
        <Icon name="refresh" />
      </button>
      <button type="button" className="refresh-btn head-settings" onClick={() => navigate('/reglages')} aria-label="Réglages" title="Réglages">
        <Icon name="gear" />
      </button>
    </>
  );
}

export function FollowButton({ athlete }: { athlete: Athlete }) {
  const on = useStore().follow.includes(athlete.id);
  return (
    <button
      type="button"
      className={`follow-btn${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-label={`Suivre ${athlete.name}`}
      onClick={() => {
        haptic();
        toggleFollow(athlete.id);
      }}
    >
      <Icon name={on ? 'heartFill' : 'heart'} />
    </button>
  );
}

export const athleteSub = (a: Athlete) => [catName(a.cat, a.sex), a.yob, plural(new Set(a.races.map((r) => r.comp.id)).size, 'compétition')].filter(Boolean).join(' · ');

export function AthleteRow({ athlete }: { athlete: Athlete }) {
  return (
    <div className="row athlete-row">
      <button type="button" className="athlete-main" onClick={() => navigate(`/athlete/${athlete.id}`)}>
        <Avatar athlete={athlete} />
        <span className="row-body">
          <span className="row-title">{athlete.name}</span>
          <span className="row-sub">{athleteSub(athlete)}</span>
        </span>
      </button>
      <FollowButton athlete={athlete} />
    </div>
  );
}

/** Choix parmi les athlètes suivis. */
export function AthleteChips({ current }: { current: Athlete }) {
  const s = useStore();
  const mine = followed(s);
  const shown = mine.some((a) => a.id === current.id) ? mine : [current, ...mine];
  return (
    <div className="switcher" role="group" aria-label="Choisir un athlète">
      {shown.map((a) => (
        <button key={a.id} type="button" aria-pressed={a.id === current.id} className={a.id === current.id ? 'active' : ''} onClick={() => select(a.id)}>
          <Avatar athlete={a} size={30} />
          <span className="name">{a.first}</span>
        </button>
      ))}
      <button type="button" className="add" onClick={() => navigate('/athletes')} aria-label="Suivre d’autres athlètes" title="Suivre d’autres athlètes">
        <Icon name="plus" />
      </button>
    </div>
  );
}
export const selectedAthlete = (s: State) => s.athletes.find((a) => a.id === s.selected) ?? followed(s)[0];

const STATUS: Record<string, string> = { DNF: 'Abandon', DQ: 'Disqualifié', DSQ: 'Disqualifié', DNS: 'Absent' };
export const statusLabel = (s?: string) => (s ? (STATUS[s] ?? 'Non classé') : '');

/** Points de catégorie gagnés depuis la course précédente. Un recul ne s'affiche pas : ce sont des enfants. */
export const Trend = ({ value }: { value: number }) => (
  <span className="trend up" title="Part de la catégorie battue, depuis la course précédente" aria-label={`en progrès de ${plural(value, 'point')} depuis la course précédente`}>
    ▲ {plural(value, 'pt')}
  </span>
);

/** « 1re » : course individuelle d'une athlète. */
export const womanWins = (race: Race) => !race.relay && (catSex(race.row.cat) ?? race.event.sex) === 'W';

/** Le résultat d'une course : place dans la catégorie, temps, écart avec la première place. */
export function RaceLine({ race, who, athlete, open = athlete?.id, showEvent = true }: { race: Race; who?: ReactNode; athlete?: Athlete; /** Athlète dont la page de course s'ouvre ; sinon, le classement. */ open?: string; showEvent?: boolean }) {
  const trend = athlete ? trendOf(athlete, race) : null;
  const sub = [
    who && showEvent ? race.event.title : null,
    race.relay ? `Relais · ${race.row.name}` : null,
    race.overall != null && race.of !== race.overallOf ? `${race.overall}/${race.overallOf} au général` : null,
    race.distance && race.time && !race.row.status ? pace(race.time, race.distance) : null,
  ].filter(Boolean);
  return (
    <button type="button" className="row race-line" onClick={() => navigate(`${open ? `/performance/${open}` : '/course'}/${race.comp.id}/${race.event.id}`)}>
      <PlaceLabel place={race.place} of={race.of} feminine={womanWins(race)} />
      <span className="row-body">
        <span className="row-title">{who ?? race.event.title}</span>
        {sub.length > 0 && <span className="row-sub">{sub.join(' · ')}</span>}
      </span>
      <span className="result-time">
        <span className="time-big">{race.row.status ? statusLabel(race.row.status) : time(race.time)}</span>
        {trend && trend > 0 ? <Trend value={trend} /> : race.gap ? <span className="row-sub">{gap(race.gap)}</span> : null}
      </span>
    </button>
  );
}

export const compSub = (c: CompInfo) => [seasonDay(c.date), place(c)].filter(Boolean).join(' · ');

export const KINDS: Record<CalendarEvent['kind'], string> = { cross: 'Cross', indoor: 'En salle', other: 'Rendez-vous' };
/** Compétition à venir du calendrier. */
export function EventRow({ event, today }: { event: CalendarEvent; today: string }) {
  return (
    <button type="button" className="row event-row" onClick={() => openEvent(event)}>
      <DateBlock iso={event.start} accent={event.kind === 'cross'} />
      <span className="row-body">
        <span className="row-title">{event.name}</span>
        <span className="row-sub">{[event.end ? dateRange(event.start, event.end) : capital(weekday(event.start)), event.place].join(' · ')}</span>
        <span className="tl-badges">
          <span className="badge soon">{countdown(event.start, today)}</span>
          <span className="badge">{KINDS[event.kind]}</span>
        </span>
      </span>
      <Icon name="chevronRight" className="chev" />
    </button>
  );
}
export const upcoming = (events: CalendarEvent[], today: string) => events.filter((e) => (e.end ?? e.start) >= today).sort((a, b) => a.start.localeCompare(b.start));
