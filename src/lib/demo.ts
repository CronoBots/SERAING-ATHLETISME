/** Démonstration : club, athlètes et résultats fictifs, au même format que les vrais fichiers. */
import type { ClubRecord, Comp, CompInfo, Index, RaceEvent, ResultRow } from '../types.ts';
import { toISO } from './format.ts';

const FIRST = {
  W: ['Lina', 'Zoé', 'Clara', 'Inès', 'Maud', 'Élise', 'Nina', 'Alba', 'Romy', 'Fanny', 'Jade', 'Lou', 'Mila', 'Agathe', 'Soline', 'Talia', 'Wendy', 'Ysée'],
  M: ['Hugo', 'Noé', 'Malo', 'Tibo', 'Oscar', 'Basil', 'Eliott', 'Gaspard', 'Ilan', 'Joris', 'Kenzo', 'Loris', 'Milo', 'Nils', 'Pablo', 'Rémi', 'Sven', 'Tom'],
};
const LAST = ['Halleux', 'Collard', 'Dumoulin', 'Fontaine', 'Gillard', 'Hennuy', 'Jacquet', 'Lambotte', 'Marchal', 'Noirfalise', 'Olivier', 'Pirson', 'Quoilin', 'Renson', 'Servais', 'Thonnard', 'Urbain', 'Wathieu'];
const CLUBS = ['ALFA', 'BETA', 'GAMA', 'DELT', 'ZETA'];
const GROUPS = [
  { code: 'BEN', u: 'U10', title: 'Benjamin(e) (U10)', born: 2018, d: 660, speed: 4.1 },
  { code: 'PUP', u: 'U12', title: 'Pupille (U12)', born: 2016, d: 1130, speed: 4.3 },
  { code: 'MIN', u: 'U14', title: 'Minime (U14)', born: 2014, d: 1500, speed: 4.5 },
  { code: 'CAD', u: 'U16', title: 'Cadet(te) (U16)', born: 2012, d: 2550, speed: 4.6 },
];

/** Tirage reproductible : la démo est la même à chaque ouverture. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function demoData(today = new Date()): { index: Index; comps: Map<string, Comp>; records: ClubRecord[]; follow: string[] } {
  const rnd = random(20261229);
  const runners = GROUPS.flatMap((g, gi) =>
    (['W', 'M'] as const).flatMap((sex) =>
      Array.from({ length: 22 }, (_, i) => ({
        g,
        sex,
        name: `${FIRST[sex][(i + gi * 5) % 18]} ${LAST[(i * 7 + gi * 3 + (i > 17 ? 1 : 0)) % 18]}`,
        club: i % 5 === 0 ? 'SER' : CLUBS[Math.floor(rnd() * CLUBS.length)],
        bib: String(100 + gi * 60 + (sex === 'W' ? 0 : 30) + i),
        level: 0.82 + rnd() * 0.24,
        gain: rnd() * 0.02,
      })),
    ),
  );
  const names = ['Cross des Fagnes', 'Cross de la Fraise', 'Cross du Bois', 'Cross du Plateau', 'Cross relais des Rives'];
  const sunday = new Date(today);
  sunday.setDate(today.getDate() - ((today.getDay() || 7) + 0));
  const comps = new Map<string, Comp>();
  const infos: CompInfo[] = names.map((title, k) => {
    const d = new Date(sunday);
    d.setDate(d.getDate() - (names.length - 1 - k) * 14);
    const relay = k === names.length - 1;
    const mud = 0.94 + rnd() * 0.1;
    const events = GROUPS.flatMap((g, gi) =>
      (['W', 'M'] as const).map((sex, si): RaceEvent => {
        const field = runners.filter((r) => r.g === g && r.sex === sex && (r.club === 'SER' || rnd() > 0.15));
        const cat = `${g.u} ${sex} (${g.code})`;
        let rows: ResultRow[];
        if (relay) {
          const teams = ['SER', ...CLUBS].flatMap((club) => {
            const m = field.filter((r) => r.club === club).slice(0, 3);
            return m.length === 3 ? [{ club, m }] : [];
          });
          rows = teams
            .map((t, i) => ({
              pos: 0,
              bib: String(i + 1),
              name: `${t.club} ${g.code} ${sex === 'W' ? 'F' : 'G'}`,
              club: t.club,
              cat,
              time: Math.round(t.m.reduce((s, r) => s + g.d / (g.speed * r.level * mud), 0) * 100) / 100,
              members: t.m.map((r) => ({ bib: r.bib, club: r.club, name: r.name.split(' ').reverse().join(' ') })),
            }))
            .sort((a, b) => a.time - b.time);
        } else
          rows = field
            .map((r) => ({
              pos: 0,
              bib: r.bib,
              name: r.name,
              club: r.club,
              cat,
              yob: g.born,
              time: Math.round((g.d / (g.speed * mud * (r.level + r.gain * k + (rnd() - 0.5) * 0.04))) * 100) / 100,
            }))
            .sort((a, b) => a.time - b.time);
        rows.forEach((r, i) => (r.pos = i + 1));
        const minutes = 12 * 60 + (gi * 2 + si) * 15;
        return {
          id: `demo-${k}-${g.code}-${sex}`,
          title: `Cross ${g.code === 'CAD' ? (sex === 'W' ? 'cadettes' : 'cadets') : `${g.title.split('(')[0].toLowerCase().trim()}${sex === 'W' ? 's filles' : 's garçons'}`}`,
          time: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`,
          status: 'official',
          sex,
          relay,
          distance: relay ? null : g.d,
          distances: {},
          rows,
          ranks: [{ code: `${g.code} ${sex}`, title: g.title, rows: rows.map((r, i): [number, number | null] => [i, r.pos]) }],
        };
      }),
    );
    const id = `demo-${k}`;
    comps.set(id, { revision: 1, updated: '', events });
    return { id, date: toISO(d), title, series: 'Challenge fictif', place: 'Parcours fictif', organizer: 'DEMO', revision: 1, events: events.length, results: true, official: true, club: true };
  });
  const records: ClubRecord[] = [
    { sex: 'W', cat: 'MIN', group: 'Minimes filles', event: '1000m', perf: '3\'05"12', athlete: 'HALLEUX Lina', year: '2025' },
    { sex: 'W', cat: 'MIN', group: 'Minimes filles', event: 'Longueur', perf: '4m62', athlete: 'COLLARD Zoé', year: '2024' },
    { sex: 'M', cat: 'MIN', group: 'Minimes garçons', event: '1000m', perf: '2\'52"40', athlete: 'DUMOULIN Hugo', year: '2026' },
  ];
  return { index: { source: '', revision: 1, updated: '', comps: infos.reverse(), hashes: {} }, comps, records, follow: [] };
}
