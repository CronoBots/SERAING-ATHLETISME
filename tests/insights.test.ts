import { describe, expect, it } from 'vitest';
import { demoData } from '../src/lib/demo.ts';
import { isRound, rankAt, aroundOf, binsOf, clubmatesOf, doneAt, fieldOf, goalsOf, medalTable, risersOf, seasonOf, seasonRecap, soloOf, trendOf } from '../src/lib/insights.ts';
import { buildAthletes } from '../src/lib/model.ts';
import type { Comp, CompInfo, ResultRow } from '../src/types.ts';

const info = (id: string, date: string): CompInfo => ({ id, date, title: `Cross ${id}`, series: '', place: '', organizer: '', revision: 1, events: 1, results: true, official: true, club: true });
/** `place` de Léa parmi `of` classées, 10 secondes entre deux places. */
const comp = (place: number, of: number): Comp => ({
  revision: 1,
  updated: '',
  events: [
    {
      id: 'e', title: 'Cross minimes filles', time: '', status: 'official', sex: 'W', relay: false, distance: 1000, distances: {}, ranks: [],
      rows: Array.from({ length: of }, (_, i): ResultRow => ({ pos: i + 1, bib: String(i), name: i + 1 === place ? 'Léa Fictive' : `Autre N${'abcdefghijklmnopqrstuvwxyz'[i]}`, club: i + 1 === place ? 'SER' : 'XYZ', cat: 'MIN W', time: 200 + 10 * i })),
    },
  ],
});

describe('Progression et objectifs', () => {
  const [lea] = buildAthletes([
    { info: info('a', '2026-11-01'), comp: comp(11, 21) },
    { info: info('b', '2026-12-06'), comp: comp(6, 21) },
  ]);
  const [last, first] = soloOf(lea);

  it('calcule la saison, la tendance et le bilan', () => {
    expect([seasonOf('2026-08-31'), seasonOf('2026-09-01'), seasonOf('2027-01-10')]).toEqual(['2025/26', '2026/27', '2026/27']);
    expect([trendOf(lea, last), trendOf(lea, first)]).toEqual([25, null]);
    const s = seasonRecap(lea);
    expect(s).toMatchObject({ name: '2026/27', comps: 2, races: 2, metres: 2000, podiums: 0, best: { place: 6 }, pace: { value: 250 }, progress: { diff: 25 } });
    expect(risersOf([lea], 'b').map((x) => x.diff)).toEqual([25]);
    expect(risersOf([lea], 'a')).toEqual([]);
  });

  it('donne les secondes à gagner pour les places suivantes', () => {
    expect(goalsOf(last).map((g) => [g.place, g.label, g.gap])).toEqual([[5, 'Top 5', 10], [3, 'Podium', 30], [1, 'Victoire', 50]]);
    expect(goalsOf(first).map((g) => g.label)).toEqual(['Top 10', 'Top 5', 'Podium', 'Victoire']);
  });

  it('rejoue la course dans l’ordre d’arrivée', () => {
    expect(fieldOf(last).map((x) => x.pos).slice(0, 3)).toEqual([1, 2, 3]);
    expect([doneAt(200, last.time!), doneAt(400, last.time!)]).toEqual([0.8, 1]);
  });

  it('décrit l’arrivée et la répartition des temps', () => {
    expect(aroundOf(last).map((x) => [x.pos, x.diff])).toEqual([[4, -20], [5, -10], [6, 0], [7, 10], [8, 20]]);
    const bins = binsOf(last);
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(21);
    expect(bins.filter((b) => b.mine)).toMatchObject([{ from: 240, to: 255 }]);
    expect(clubmatesOf(last, [lea], lea.id)).toEqual([]);
    expect(clubmatesOf(last, [lea], 'autre')).toHaveLength(1);
  });

  it('estime la position en course d’après les temps finaux', () => {
    // À allure régulière, l'ordre est celui de l'arrivée du début à la fin
    expect([10, 100, 200].map((t) => rankAt(last, t, doneAt(t, last.time!)))).toEqual([6, 6, 6]);
    expect(rankAt(last, 0, 0)).toBeNull();
    // Partie plus vite que toutes, puis dernière en chemin : l'arrivée reste officielle
    expect([rankAt(last, 100, 0.9), rankAt(last, 100, 0.01), rankAt(last, last.time!, 1)]).toEqual([1, 21, 6]);
  });

  it('n’échoue pas pour un temps sans place', () => {
    expect(binsOf({ ...last, place: null, time: 9999 })).toEqual([]);
  });

  it('compte les podiums du club', () => {
    const d = demoData(new Date('2026-12-29T12:00:00'));
    const table = medalTable(buildAthletes(d.index.comps.map((c) => ({ info: c, comp: d.comps.get(c.id)! }))), '2026/27');
    expect(table.length).toBeGreaterThan(3);
    expect(table[0].medals[0]).toBeGreaterThanOrEqual(table[1].medals[0]);
  });

  it('ne compte pas le cross relais dans le challenge', () => {
    expect(['Cross relais du RFCL', 'Cross de Spa'].map((title) => isRound({ title, series: 'Challenge de Cross - 2026/2027' }))).toEqual([false, true]);
  });
});
