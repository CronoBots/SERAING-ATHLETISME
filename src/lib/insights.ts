/** Ce que les résultats racontent : progression, objectifs, bilan de saison. Fonctions pures, testées. */
import type { ResultRow } from '../types.ts';
import { type Athlete, type Race, rankingOf } from './model.ts';

/** Saison d'athlétisme : du 1er septembre au 31 août. */
export function seasonOf(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const start = Number(iso.slice(5, 7)) >= 9 ? y : y - 1;
  return `${start}/${String(start + 1).slice(2)}`;
}

/** Courses individuelles classées, de la plus récente à la plus ancienne. */
export const soloOf = (a: Athlete) => a.races.filter((r) => !r.relay && r.place != null);

/** Progression depuis la course individuelle précédente, en points de catégorie battue. */
export function trendOf(a: Athlete, race: Race): number | null {
  const solo = soloOf(a).filter((r) => r.beaten != null);
  const i = solo.findIndex((r) => r.key === race.key);
  return i < 0 || i === solo.length - 1 ? null : solo[i].beaten! - solo[i + 1].beaten!;
}

/** Le classement où l'athlète est placé, du premier au dernier. */
export function fieldOf(race: Race): { row: ResultRow; pos: number }[] {
  const rows = race.event.rows;
  const own = rankingOf(race.event, rows.indexOf(race.row));
  const list = own ? own.rows.map(([at, pos]) => ({ row: rows[at], pos })) : rows.map((row) => ({ row, pos: row.pos }));
  return list.filter((x): x is { row: ResultRow; pos: number } => x.pos != null && !x.row.status).sort((a, b) => a.pos - b.pos);
}

export interface Goal {
  place: number;
  label: string;
  /** Secondes à gagner. */
  gap: number;
}
/** Prochains paliers d'après la dernière course : une place, puis top 10, top 5, podium, victoire. */
export function goalsOf(race: Race): Goal[] {
  if (race.time == null || race.place == null || race.place === 1) return [];
  const field = fieldOf(race);
  const steps: [number, string][] = [
    [race.place - 1, 'Gagner une place'],
    [10, 'Top 10'],
    [5, 'Top 5'],
    [3, 'Podium'],
    [1, 'Victoire'],
  ];
  const out: Goal[] = [];
  for (const [place, label] of steps) {
    if (place >= race.place || out.some((g) => g.place === place)) continue;
    const t = field.find((x) => x.pos === place)?.row.time;
    if (t != null && race.time >= t) out.push({ place, label: place === race.place - 1 && [10, 5, 3, 1].includes(place) ? steps.find(([p, l]) => p === place && l !== label)![1] : label, gap: race.time - t });
  }
  return out;
}

export interface Season {
  name: string;
  comps: number;
  races: number;
  metres: number;
  podiums: number;
  wins: number;
  /** Meilleure place, au plus grand nombre de classés si elle revient plusieurs fois. */
  best: Race | null;
  /** Allure la plus rapide, en secondes par km. */
  pace: { race: Race; value: number } | null;
  /** De la première à la dernière course individuelle. */
  progress: { from: Race; to: Race; diff: number } | null;
}
export function seasonRecap(a: Athlete, name = a.races[0] ? seasonOf(a.races[0].comp.date) : ''): Season {
  const races = a.races.filter((r) => seasonOf(r.comp.date) === name);
  const solo = soloOf({ ...a, races });
  const placed = races.filter((r) => r.place != null);
  const timed = solo.filter((r) => r.time != null && r.distance);
  const beaten = solo.filter((r) => r.beaten != null);
  const pace = timed.map((race) => ({ race, value: (race.time! / race.distance!) * 1000 })).sort((x, y) => x.value - y.value)[0];
  return {
    name,
    comps: new Set(races.map((r) => r.comp.id)).size,
    races: races.length,
    metres: timed.reduce((s, r) => s + r.distance!, 0),
    podiums: placed.filter((r) => r.place! <= 3).length,
    wins: placed.filter((r) => r.place === 1).length,
    best: [...solo].sort((x, y) => x.place! - y.place! || y.of - x.of)[0] ?? null,
    pace: pace ?? null,
    progress: beaten.length > 1 ? { from: beaten[beaten.length - 1], to: beaten[0], diff: beaten[0].beaten! - beaten[beaten.length - 1].beaten! } : null,
  };
}

/** Plus belles progressions du club à une compétition. */
export function risersOf(athletes: Athlete[], comp: string, max = 3): { athlete: Athlete; race: Race; diff: number }[] {
  return athletes
    .flatMap((athlete) => soloOf(athlete).filter((r) => r.comp.id === comp).map((race) => ({ athlete, race, diff: trendOf(athlete, race) ?? 0 })))
    .filter((x) => x.diff >= 5)
    .sort((x, y) => y.diff - x.diff)
    .slice(0, max);
}

/** Podiums de la saison par athlète, les relais compris. */
export function medalTable(athletes: Athlete[], season: string): { athlete: Athlete; medals: [number, number, number] }[] {
  return athletes
    .map((athlete) => {
      const n = (p: number) => athlete.races.filter((r) => r.place === p && seasonOf(r.comp.date) === season).length;
      return { athlete, medals: [n(1), n(2), n(3)] as [number, number, number] };
    })
    .filter((x) => x.medals.some(Boolean))
    .sort((x, y) => y.medals[0] - x.medals[0] || y.medals[1] - x.medals[1] || y.medals[2] - x.medals[2]);
}

/** Position de chacun quand le premier franchit la ligne, à allure régulière : part de la course déjà faite. */
export const doneAt = (t: number, own: number) => Math.min(1, t / own);
