import { describe, expect, it } from 'vitest';
import { demoData } from '../src/lib/demo.ts';
import { distance, gap, ordinal, pace, plural, time } from '../src/lib/format.ts';
import { calendarFile } from '../src/lib/ics.ts';
import { buildAthletes, catAt, tidy, catCode, catName, personId, rivalsOf, tally } from '../src/lib/model.ts';
import type { Comp, CompInfo, ResultRow } from '../src/types.ts';

const info = (id: string, date: string): CompInfo => ({ id, date, title: id, series: '', place: 'Bois', organizer: '', revision: 1, events: 1, results: true, official: true, club: true });
const row = (pos: number | null, name: string, club: string, cat: string, t: number | null, extra: Partial<ResultRow> = {}): ResultRow => ({ pos, bib: name, name, club, cat, time: t, ...extra });
const comp = (rows: ResultRow[], ranks: Comp['events'][0]['ranks'] = [], relay = false): Comp => ({
  revision: 1,
  updated: '',
  events: [{ id: 'e', title: 'Cross', time: '', status: 'official', sex: 'W', relay, distance: 1500, distances: {}, rows, ranks }],
});

describe('Athlètes', () => {
  it('reconnaît la même personne, prénom ou nom d’abord, accents compris', () => {
    expect(personId('Léa Fictive')).toBe(personId('Fictive Lea'));
    expect(personId('Léa Fictive')).not.toBe(personId('Zoé Fictive'));
  });

  it('nomme les catégories', () => {
    expect([catCode('U16 W (CAD)'), catCode('W45')]).toEqual(['CAD', 'MAS']);
    expect([catName('MIN', 'M'), catName('CAD', 'W')]).toEqual(['Minime', 'Cadette']);
  });

  it('classe dans la catégorie et garde le général', () => {
    const rows = [row(1, 'Alba Test', 'XYZ', 'SEN W', 300), row(2, 'Léa Fictive', 'SER', 'JUN W', 310), row(3, 'Eva Test', 'XYZ', 'JUN W', 320), row(null, 'Zoé Exemple', 'SER', 'JUN W', null, { status: 'DNF' })];
    const ranks = [{ code: 'JUN W', title: 'Junior', rows: [[1, 1], [2, 2], [3, null]] as [number, number | null][] }];
    const list = buildAthletes([{ info: info('A', '2026-11-01'), comp: comp(rows, ranks) }]);
    expect(list.map((a) => a.name).sort()).toEqual(['Léa Fictive', 'Zoé Exemple']);
    const lea = list.find((a) => a.name === 'Léa Fictive')!.races[0];
    expect(lea).toMatchObject({ place: 1, of: 2, overall: 2, overallOf: 3 });
    expect(list.find((a) => a.name === 'Zoé Exemple')!.races[0].place).toBeNull();
    expect(tally(list)).toMatchObject({ athletes: 2, wins: 1, podiums: 1 });
  });

  it('compte une équipe de relais une seule fois et rattache les relayeurs', () => {
    const m = (name: string) => ({ bib: '', club: 'SER', name });
    const solo = comp([row(1, 'Léa Fictive', 'SER', 'MIN W', 300)]);
    const relay = comp([row(1, 'Trio', 'SER', 'MIN W', 900, { members: [m('Fictive Léa'), m('Exemple Zoé')] })], [], true);
    const list = buildAthletes([
      { info: info('B', '2026-12-20'), comp: relay },
      { info: info('A', '2026-11-01'), comp: solo },
    ]);
    expect(list).toHaveLength(2);
    expect(list.find((a) => a.id === personId('Léa Fictive'))!.races.map((r) => r.relay)).toEqual([true, false]);
    expect(tally(list)).toMatchObject({ wins: 2, starts: 2 });
  });

  it('retrouve les adversaires croisés au moins deux fois', () => {
    const c = (a: number, b: number) => comp([row(a, 'Léa Fictive', 'SER', 'MIN W', 300 + a), row(b, 'Eva Test', 'XYZ', 'MIN W', 300 + b), row(3, a === 1 ? 'Une Passante' : 'Une Autre', 'XYZ', 'MIN W', 303)].sort((x, y) => x.pos! - y.pos!));
    const [lea] = buildAthletes([
      { info: info('B', '2026-11-08'), comp: c(1, 2) },
      { info: info('A', '2026-11-01'), comp: c(2, 1) },
    ]);
    const rivals = rivalsOf(lea);
    expect(rivals.map((r) => r.name)).toEqual(['Eva Test']);
    expect(rivals[0]).toMatchObject({ ahead: 1, club: 'XYZ' });
    expect(rivals[0].meetings).toHaveLength(2);
  });

  it('prépare une démonstration jouable', () => {
    const d = demoData(new Date('2026-12-29T12:00:00'));
    const list = buildAthletes(d.index.comps.map((i) => ({ info: i, comp: d.comps.get(i.id)! })));
    expect(list.length).toBeGreaterThan(20);
    expect(list.some((a) => a.races.length > 3)).toBe(true);
  });
});

describe('Affichage', () => {
  it('écrit temps, écarts et places à la belge', () => {
    expect([time(341.2), time(3723.5), time(59.4)]).toEqual(['5:41.2', '1:02:03', '0:59.4']);
    expect([gap(2.6), gap(83.5)]).toEqual(['+2,6\u00a0s', '+1:23.5']);
    // Arrondi : jamais « 5:60.0 »
    expect(time(359.97)).toBe('6:00.0');
    expect([ordinal(1), ordinal(1, true), ordinal(12)]).toEqual(['1er', '1re', '12e']);
    expect([plural(0, 'podium'), plural(2, 'podium')]).toEqual(['0\u00a0podium', '2\u00a0podiums']);
    expect([distance(1450), distance(660)]).toEqual(['1,45\u00a0km', '660\u00a0m']);
    expect(pace(571.2, 2500)).toMatch(/^3:48/);
  });

  it('exporte un calendrier lisible par un téléphone', () => {
    const ics = calendarFile([{ start: '2027-01-09', end: '2027-01-10', name: 'Cross, du Bois', place: 'Huy', kind: 'cross' } as never], new Date('2026-12-29T10:00:00Z'));
    expect(ics).toContain('DTSTART;VALUE=DATE:20270109\r\nDTEND;VALUE=DATE:20270111\r\n');
    expect(ics).toContain('SUMMARY:Cross\\, du Bois');
    expect(ics).toContain('DTSTAMP:20261229T100000Z');
  });

  it('n’affiche pas de place au général quand les catégories courent des distances différentes', () => {
    const rows = [row(1, 'Alba Test', 'XYZ', 'MAS W', 300), row(2, 'Léa Fictive', 'SER', 'SEN W', 310)];
    const c = comp(rows, [{ code: 'SEN W', title: 'Seniors', rows: [[1, 1]] }]);
    const place = (distances: Record<string, number>) => buildAthletes([{ info: info('A', '2026-11-01'), comp: { ...c, events: [{ ...c.events[0], distances }] } }])[0].races[0].overall;
    expect([place({ SEN: 7000, MAS: 6000 }), place({ SEN: 6000, MAS: 6000 })]).toEqual([null, 2]);
  });

  it('suit la catégorie d’âge à la nouvelle saison, et lit « Ser » comme « SER »', () => {
    expect([catAt(2014, '2026-11-22'), catAt(2014, '2027-10-31'), catAt(2014, '2027-11-01'), catAt(2020, '2027-01-10')]).toEqual(['MIN', 'MIN', 'CAD', 'KAN']);
    const c = tidy(comp([row(1, 'Léa Fictive', 'Ser', 'MIN W', 300, { yob: 2014 })]));
    const at = (today: string) => buildAthletes([{ info: info('A', '2026-11-22'), comp: c }], today)[0].cat;
    expect([at('2027-03-01'), at('2027-11-09')]).toEqual(['MIN', 'CAD']);
  });
});
