/** Ce que les résultats racontent : progression, objectifs, bilan de saison. Fonctions pures, testées. */
import type { CompInfo, ResultRow } from '../types.ts';
import { seasonOf } from './format.ts';
import { type Athlete, type Race, rankingOf } from './model.ts';

export { seasonOf };

/** Manche du challenge provincial. Le cross relais n'en compte pas : aucun point (règlement du comité provincial, article 7). */
export const isRound = (c: Pick<CompInfo, 'series' | 'title'>) => /^challenge/i.test(c.series) && !/relais/i.test(c.title);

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

/** Les arrivées juste devant et juste derrière, l'athlète compris. */
export function aroundOf(race: Race, n = 2): { row: ResultRow; pos: number; diff: number | null }[] {
  const field = fieldOf(race);
  const i = field.findIndex((x) => x.row === race.row);
  if (i < 0) return [];
  // Près d'un bout du classement, on complète de l'autre côté
  const from = Math.max(0, Math.min(i - n, field.length - 2 * n - 1));
  return field.slice(from, from + 2 * n + 1).map((x) => ({ ...x, diff: x.row.time != null && race.time != null ? x.row.time - race.time : null }));
}

export interface Bin {
  from: number;
  to: number;
  count: number;
  mine: boolean;
}
/** Nombre d'arrivées par tranche de temps ronde : 5, 10, 15, 30 secondes ou plus. */
export function binsOf(race: Race, max = 14): Bin[] {
  const times = fieldOf(race).map((x) => x.row.time).filter((t): t is number => t != null);
  if (race.place == null || race.time == null || times.length < 5) return [];
  const [lo, hi] = [Math.min(...times), Math.max(...times)];
  const size = [5, 10, 15, 30, 60, 120, 300].find((s) => Math.floor(hi / s) - Math.floor(lo / s) < max) ?? 600;
  const first = Math.floor(lo / size);
  const bins = Array.from({ length: Math.floor(hi / size) - first + 1 }, (_, i): Bin => ({ from: (first + i) * size, to: (first + i + 1) * size, count: 0, mine: false }));
  for (const t of times) bins[Math.floor(t / size) - first].count++;
  bins[Math.floor(race.time / size) - first].mine = true;
  return bins;
}

/** Les autres du club dans le même classement, dans l'ordre d'arrivée. */
export const clubmatesOf = (race: Race, athletes: Athlete[], self: string) =>
  athletes
    .flatMap((a) => a.races.filter((r) => a.id !== self && r.comp.id === race.comp.id && r.event.id === race.event.id && r.place != null).map((r) => ({ athlete: a, race: r })))
    .sort((x, y) => (x.race.time ?? Infinity) - (y.race.time ?? Infinity));

/**
 * Position estimée à l'instant `t` : `part` est la part du parcours faite par l'athlète, les autres avancent à l'allure
 * régulière de leur temps final. À l'arrivée, c'est la place officielle. `null` au départ, où tout le monde est à égalité.
 */
export function rankAt(race: Race, t: number, part: number, field = fieldOf(race)): number | null {
  if (t <= 0 || race.place == null || race.time == null) return null;
  if (part >= 1 || t >= race.time) return race.place;
  // Sans trace, l'égalité de calcul se joue au temps final
  const ahead = field.filter((x) => x.row !== race.row && x.row.time != null && doneAt(t, x.row.time) > part + 1e-9);
  return ahead.length + 1;
}
