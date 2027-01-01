import { describe, expect, it } from 'vitest';
import type { Race } from '../src/lib/model.ts';
import { type Sample, along, curveOf, matchRace, onClock, parseTrack, raceWindow, statsOf } from '../src/lib/activity.ts';

const T0 = Date.parse('2026-11-22T14:40:00Z');
const DEG = 111194.93;
/** Course vers le nord à `v(t)` mètres par seconde, un point par seconde. */
const run = (n: number, v: (t: number) => number, more?: (t: number) => Partial<{ ele: number; hr: number }>): Sample[] => {
  let d = 0;
  return Array.from({ length: n + 1 }, (_, t) => {
    if (t) d += v(t);
    return [t, 50 + d / DEG, 5, more?.(t).ele ?? null, more?.(t).hr ?? null];
  });
};
const gpx = (s: Sample[]) =>
  `<?xml version="1.0"?><gpx creator="Test" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${s
    .map(([t, lat, lon, ele, hr]) => `<trkpt lat="${lat}" lon="${lon}"><ele>${ele ?? 0}</ele><time>${new Date(T0 + t * 1000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr ?? 150}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`)
    .join('\n')}</trkseg></trk></gpx>`;

describe('Lecture des fichiers', () => {
  it('lit un GPX avec altitude et pouls', () => {
    const { start, samples } = parseTrack(gpx(run(100, () => 4, () => ({ ele: 200, hr: 180 }))));
    expect(start).toBe('2026-11-22T14:40:00.000Z');
    expect(samples).toHaveLength(101);
    expect(samples[100]).toMatchObject({ 0: 100, 3: 200, 4: 180 });
    expect(along(samples)[100]).toBeCloseTo(400, -1);
  });
  it('lit un TCX', () => {
    const tcx = `<TrainingCenterDatabase>${run(20, () => 4).map(([t, lat, lon]) => `<Trackpoint><Time>${new Date(T0 + t * 1000).toISOString()}</Time><Position><LatitudeDegrees>${lat}</LatitudeDegrees><LongitudeDegrees>${lon}</LongitudeDegrees></Position><AltitudeMeters>120</AltitudeMeters><HeartRateBpm><Value>171</Value></HeartRateBpm></Trackpoint>`).join('')}</TrainingCenterDatabase>`;
    expect(parseTrack(tcx).samples[20]).toMatchObject({ 0: 20, 3: 120, 4: 171 });
  });
  it('écarte un saut de GPS et allège une longue sortie', () => {
    const s = run(100, () => 4);
    s[50] = [50, 51, 5, null, null];
    expect(parseTrack(gpx(s)).samples).toHaveLength(100);
    expect(parseTrack(gpx(run(7000, () => 3))).samples.length).toBeLessThanOrEqual(2001);
  });
  it('explique pourquoi un fichier ne convient pas', () => {
    expect(() => parseTrack('bonjour')).toThrow(/pas un GPX/);
    expect(() => parseTrack(gpx(run(100, () => 4)).replace(/<time>.*?<\/time>/g, ''))).toThrow(/heures de passage/);
    expect(() => parseTrack('<gpx></gpx>')).toThrow(/Aucune trace/);
  });
});

describe('Statistiques', () => {
  it('calcule allure, tronçons, meilleurs efforts et moitiés', () => {
    // 200 s à 4 m/s puis 140 s à 5 m/s : 1 500 m
    const s = statsOf(run(340, (t) => (t <= 200 ? 4 : 5)));
    expect(s.distance).toBeCloseTo(1500, 0);
    expect(s.pace).toBeCloseTo((340 / 1500) * 1000, 0);
    expect(s.splits).toHaveLength(6);
    expect([s.splits[0].pace, s.splits[5].pace].map(Math.round)).toEqual([250, 200]);
    expect(s.efforts.map((e) => [e.label, Math.round(e.seconds)])).toEqual([['200 m', 40], ['400 m', 80], ['800 m', 165], ['1 km', 215]]);
    expect(s.halves[0]).toBeCloseTo(187.5, 0);
    expect(s.halves[1]).toBeCloseTo(152.5, 0);
    expect([s.climb, s.hrAvg]).toEqual([null, null]);
  });
  it('ne compte ni les arrêts ni le bruit de l’altitude', () => {
    const s = statsOf(run(300, (t) => (t > 100 && t <= 160 ? 0 : 4), (t) => ({ ele: 200 + (t % 2) + (t > 200 ? 10 : 0), hr: 170 })));
    expect(s.moving).toBe(240);
    expect(s.climb).toBeGreaterThanOrEqual(10);
    expect(s.climb).toBeLessThanOrEqual(12);
    expect([s.hrAvg, s.hrMax]).toEqual([170, 170]);
  });
  it('retrouve la course officielle entre l’échauffement et le retour au calme', () => {
    const rec = run(600, (t) => (t > 120 && t <= 460 ? 4.41 : 1));
    const w = raceWindow(rec, 340, 1500)!;
    expect(w[0][0]).toBe(0);
    expect(w[w.length - 1][0]).toBeCloseTo(340, 3);
    expect(along(w)[w.length - 1]).toBeCloseTo(1500, -1);
    expect(raceWindow(rec, 340, 3000)).toBeNull();
    expect(raceWindow(rec, 900, 3000)).toBeNull();
  });
  it('garde le départ quand le chrono officiel est plus court que la course', () => {
    const rec = run(450, (t) => (t <= 430 ? 3.49 : 1));
    const w = raceWindow(rec, 400, 1500)!;
    expect(w[w.length - 1][0]).toBeCloseTo(430, -1);
    expect(along(w)[w.length - 1]).toBeCloseTo(1500, -1);
    expect(raceWindow(rec, 300, 1500)).toBeNull();
  });
  it('donne des courbes complètes et bornées', () => {
    const c = curveOf(run(300, (t) => (t > 100 && t <= 160 ? 0 : 4), () => ({ ele: 200, hr: 170 })), 50);
    expect([c.pace.length, c.ele!.length, c.hr!.length]).toEqual([51, 51, 51]);
    expect(Math.max(...c.pace)).toBeLessThanOrEqual(900);
    expect(Math.round(c.pace[5])).toBe(250);
  });

  it('retire le trajet en voiture et un premier point faux', () => {
    const drive = parseTrack(gpx(run(1300, (t) => (t <= 400 ? 3.9 : t <= 700 ? 1.2 : 10))));
    expect(drive.samples[drive.samples.length - 1][0]).toBeGreaterThan(660);
    expect(drive.samples[drive.samples.length - 1][0]).toBeLessThan(720);
    expect(along(raceWindow(drive.samples, 400, 1550)!).pop()).toBeCloseTo(1560, -2);
    const back = parseTrack(gpx(run(1300, (t) => (t <= 600 ? 10 : t <= 900 ? 1.2 : 3.9))));
    expect(back.start).not.toBe(new Date(T0).toISOString());
    const bad = run(400, () => 3.9);
    bad[0] = [0, 50.004, 5, null, null];
    expect(along(parseTrack(gpx(bad)).samples).pop()).toBeCloseTo(3.9 * 399, -1);
  });
  it('retire les premiers points restés loin de la course, et ne relie pas une course non classée', () => {
    for (const n of [1, 2, 3]) {
      const late = run(360, () => 4);
      for (let i = 0; i < n; i++) late[i] = [i, 50.02, 5, null, null];
      const { samples } = parseTrack(gpx(late));
      expect(samples.length).toBeGreaterThan(350);
      expect(Math.abs(along(samples).pop()! - 1440)).toBeLessThan(20);
    }
    const out = { key: 'x', time: 640, distance: 2550, place: null, relay: false, comp: { date: '2026-11-22' } } as unknown as Race;
    expect(matchRace({ start: new Date(T0).toISOString(), samples: run(640, () => 4) }, [out])).toBeNull();
  });
  it('relie la bonne course quand il y en a deux le même jour, et cale la trace sur le chrono', () => {
    const race = (key: string, time: number, distance: number) => ({ key, time, distance, place: 3, relay: false, comp: { date: '2026-11-22' } }) as unknown as Race;
    const both = [race('court', 640, 2550), race('long', 1640, 6550)];
    const start = new Date(T0).toISOString();
    expect(matchRace({ start, samples: run(1640, () => 4) }, both)?.race.key).toBe('long');
    expect(matchRace({ start, samples: run(640, () => 4) }, both)?.race.key).toBe('court');
    expect(onClock(run(388, () => 4), 404).pop()![0]).toBeCloseTo(404, 6);
  });
});
