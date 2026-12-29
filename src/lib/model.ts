/**
 * Des compétitions aux athlètes : rapproche les résultats d'un même athlète, calcule sa place dans sa catégorie,
 * les bilans du club et les adversaires réguliers. Fonctions pures, sans état.
 */
import type { Comp, CompInfo, RaceEvent, ResultRow } from '../types.ts';
import { CLUB } from '../club.ts';
import { fold, todayISO } from './format.ts';

export const CATS = ['KAN', 'BEN', 'PUP', 'MIN', 'CAD', 'SCO', 'JUN', 'ESP', 'SEN', 'MAS'] as const;
const CAT_NAMES: Record<string, [string, string, string]> = {
  KAN: ['Kangourou', 'Kangourou', 'Kangourous'],
  BEN: ['Benjamin', 'Benjamine', 'Benjamins'],
  PUP: ['Pupille', 'Pupille', 'Pupilles'],
  MIN: ['Minime', 'Minime', 'Minimes'],
  CAD: ['Cadet', 'Cadette', 'Cadets'],
  SCO: ['Scolaire', 'Scolaire', 'Scolaires'],
  JUN: ['Junior', 'Juniore', 'Juniors'],
  ESP: ['Espoir', 'Espoir', 'Espoirs'],
  SEN: ['Senior', 'Seniore', 'Seniors'],
  MAS: ['Master', 'Master', 'Masters'],
};
/** « U16 W (CAD) » → CAD ; « M45 », « W50 » → MAS */
export const catCode = (cat: string) =>
  /\(([A-Z]+)\)/.exec(cat)?.[1] ?? /\b(KAN|BEN|PUP|MIN|CAD|SCO|JUN|ESP|SEN|MAS)\b/.exec(cat)?.[1] ?? (/^[MW]\d{2}$/.test(cat) ? 'MAS' : '');
/** Catégorie des jeunes d'après l'année de naissance ; la nouvelle saison commence le 1er novembre. */
export function catAt(yob: number, iso: string): string {
  const age = Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) >= 11 ? 1 : 0) - yob;
  return age < 6 ? '' : age < 20 ? ['KAN', 'BEN', 'PUP', 'MIN', 'CAD', 'SCO', 'JUN'][Math.floor(age / 2) - 3] : age < 23 ? 'ESP' : 'SEN';
}
export const catSex = (cat: string): 'M' | 'W' | null => (/\bW|^W\d/.test(cat) ? 'W' : /\bM\b|^M\d/.test(cat) ? 'M' : null);
export const catName = (code: string, sex?: string | null) => CAT_NAMES[code]?.[sex === 'W' ? 1 : 0] ?? code;
export const catPlural = (code: string) => CAT_NAMES[code]?.[2] ?? code;

/** Même personne : les équipes de relais sont publiées « Nom Prénom », les courses « Prénom Nom ». */
export const personId = (name: string) =>
  fold(name)
    .split(/[^a-z]+/)
    .filter(Boolean)
    .sort()
    .join('-');

/** Codes de club en majuscules : la page d'AB Timing écrit parfois « Ser » pour « SER ». */
export function tidy(comp: Comp): Comp {
  const up = <T extends { club: string }>(x: T): T => ({ ...x, club: x.club.toUpperCase() });
  return { ...comp, events: comp.events.map((e) => ({ ...e, rows: e.rows.map((r) => ({ ...up(r), ...(r.members ? { members: r.members.map(up) } : {}) })) })) };
}

export interface Race {
  key: string;
  comp: CompInfo;
  event: RaceEvent;
  row: ResultRow;
  relay: boolean;
  /** Place et nombre de classés dans la catégorie (ou dans la course si elle n'a qu'un classement). */
  place: number | null;
  of: number;
  group: string;
  /** Place toutes catégories ; `null` si les catégories courent des distances différentes, où elle n'a pas de sens. */
  overall: number | null;
  overallOf: number;
  time: number | null;
  /** Écart avec la première place du même classement. */
  gap: number | null;
  distance: number | null;
  /** Part du classement battue, de 0 à 100. */
  beaten: number | null;
}
export interface Athlete {
  id: string;
  name: string;
  first: string;
  last: string;
  yob?: number;
  cat: string;
  sex: 'M' | 'W' | null;
  bib: string;
  /** De la plus récente à la plus ancienne. */
  races: Race[];
}

/** Le classement qui compte pour une ligne : sa catégorie si elle est classée à part, sinon la course. */
export function rankingOf(event: RaceEvent, i: number): { title: string; rows: [number, number | null][] } | null {
  // Le classement le plus fin où figure la ligne
  const own = event.ranks.filter((r) => r.rows.some(([at]) => at === i)).sort((a, b) => a.rows.length - b.rows.length)[0];
  return own ?? null;
}
const classed = (rows: ResultRow[]) => rows.filter((r) => r.pos != null && !r.status).length;

export function raceOf(comp: CompInfo, event: RaceEvent, i: number): Race {
  const row = event.rows[i];
  const own = rankingOf(event, i);
  const metres = (r: ResultRow) => event.distances[catCode(r.cat)] ?? event.distance;
  const mixed = new Set(event.rows.filter((r) => r.pos != null && !r.status).map(metres)).size > 1;
  const overall = row.status || mixed ? null : row.pos;
  const overallOf = classed(event.rows);
  const ranked = own?.rows.filter(([at, pos]) => pos != null && !event.rows[at].status);
  const place = row.status ? null : own ? (own.rows.find(([at]) => at === i)?.[1] ?? null) : row.pos;
  const of = ranked?.length ?? overallOf;
  const lead = own ? event.rows[own.rows.find(([, pos]) => pos === 1)?.[0] ?? -1] : event.rows.find((r) => r.pos === 1);
  const code = catCode(row.cat);
  const distance = event.relay ? null : (event.distances[code] ?? (Object.keys(event.distances).length ? null : event.distance));
  return {
    key: `${comp.id}/${event.id}/${i}`,
    comp,
    event,
    row,
    relay: event.relay,
    place,
    of,
    group: own?.title ?? event.title,
    overall,
    overallOf,
    time: row.time,
    gap: row.time != null && lead?.time != null && !row.status ? Math.max(0, row.time - lead.time) : null,
    distance,
    beaten: place != null && of > 1 ? Math.round(((of - place) / (of - 1)) * 100) : null,
  };
}

/** « De La Fiction Zoé » ne dit pas où finit le nom : prénom connu seulement par une course individuelle. */
function splitName(name: string, givenFirst: boolean): [string, string] {
  const parts = name.split(' ');
  if (parts.length < 2) return [name, ''];
  return givenFirst ? [parts[0], parts.slice(1).join(' ')] : [parts[parts.length - 1], parts.slice(0, -1).join(' ')];
}

export function buildAthletes(comps: { info: CompInfo; comp: Comp }[], today = todayISO()): Athlete[] {
  const map = new Map<string, Athlete & { sure: boolean }>();
  const sorted = [...comps].sort((a, b) => b.info.date.localeCompare(a.info.date));
  for (const { info, comp } of sorted)
    for (const event of comp.events)
      event.rows.forEach((row, i) => {
        const people = row.members?.length ? row.members.filter((m) => m.club === CLUB.code) : row.club === CLUB.code ? [row] : [];
        if (!people.length) return;
        const race = raceOf(info, event, i);
        for (const p of people) {
          const id = personId(p.name);
          const solo = !row.members?.length;
          let a = map.get(id);
          if (!a) {
            const [first, last] = splitName(p.name, solo);
            a = { id, name: `${first} ${last}`.trim(), first, last, cat: catCode(row.cat), sex: catSex(row.cat), bib: p.bib, races: [], sure: solo };
            map.set(id, a);
          } else if (solo && !a.sure) {
            const [first, last] = splitName(p.name, true);
            // La catégorie d'une équipe peut être plus âgée que l'athlète : la course individuelle fait foi
            Object.assign(a, { first, last, name: p.name, sure: true, cat: catCode(row.cat) || a.cat, sex: catSex(row.cat) ?? a.sex });
          }
          if (solo) a.yob ??= row.yob;
          a.races.push(race);
        }
      });
  return [...map.values()]
    .map(({ sure: _, ...a }) => {
      // Nouvelle saison sans course encore : la catégorie d'aujourd'hui, si celle de la dernière course suivait bien l'âge
      const last = a.races.find((r) => !r.relay);
      return a.yob && last && catAt(a.yob, last.comp.date) === a.cat ? { ...a, cat: catAt(a.yob, today) } : a;
    })
    .sort((a, b) => a.first.localeCompare(b.first, 'fr') || a.last.localeCompare(b.last, 'fr'));
}

export interface Tally {
  athletes: number;
  starts: number;
  wins: number;
  podiums: number;
  top10: number;
}
/** Bilan d'une liste de courses ; une équipe de relais ne compte qu'une fois. */
export function tally(athletes: Athlete[], keep: (r: Race) => boolean = () => true): Tally {
  const races = new Map<string, Race>();
  let n = 0;
  for (const a of athletes) {
    const mine = a.races.filter(keep);
    if (mine.length) n++;
    for (const r of mine) races.set(r.key, r);
  }
  const placed = [...races.values()].filter((r) => r.place != null);
  const top = (max: number) => placed.filter((r) => r.place! <= max).length;
  return { athletes: n, starts: races.size, wins: top(1), podiums: top(3), top10: top(10) };
}

export interface Rival {
  id: string;
  name: string;
  club: string;
  meetings: { comp: CompInfo; ahead: boolean; diff: number | null }[];
  ahead: number;
}
/** Adversaires d'autres clubs croisés au moins deux fois dans le même classement, les plus proches d'abord. */
export function rivalsOf(athlete: Athlete, max = 5): Rival[] {
  const map = new Map<string, Rival & { spread: number }>();
  for (const r of athlete.races) {
    if (r.relay || r.place == null) continue;
    const i = r.event.rows.indexOf(r.row);
    const rank = rankingOf(r.event, i)?.rows ?? r.event.rows.map((x, at): [number, number | null] => [at, x.pos]);
    for (const [at, pos] of rank) {
      const other = r.event.rows[at];
      if (at === i || pos == null || other.status || other.club === CLUB.code) continue;
      const id = personId(other.name);
      const v = map.get(id) ?? { id, name: other.name, club: other.club, meetings: [], ahead: 0, spread: 0 };
      const ahead = r.place < pos;
      v.meetings.push({ comp: r.comp, ahead, diff: r.time != null && other.time != null ? r.time - other.time : null });
      if (ahead) v.ahead++;
      v.spread += Math.abs(r.place - pos);
      map.set(id, v);
    }
  }
  return [...map.values()]
    .filter((v) => v.meetings.length > 1)
    .sort((a, b) => a.spread / a.meetings.length - b.spread / b.meetings.length || b.meetings.length - a.meetings.length)
    .slice(0, max)
    .map(({ spread: _, ...v }) => v);
}
