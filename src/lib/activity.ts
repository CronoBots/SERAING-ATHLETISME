/** Activité enregistrée par une montre ou un téléphone (GPX, TCX) : lecture et calculs. Fonctions pures, testées. */
import type { Pt } from './courses.ts';
import type { Race } from './model.ts';

/** Secondes depuis le départ, latitude, longitude, altitude (m), pouls. */
export type Sample = [t: number, lat: number, lon: number, ele: number | null, hr: number | null];
export interface Activity {
  id: string;
  athlete: string;
  name: string;
  /** Départ, heure universelle. */
  start: string;
  samples: Sample[];
}

const pick = (s: string, re: RegExp) => {
  const m = re.exec(s);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Lit un fichier GPX ou TCX. Lève une erreur lisible quand le fichier ne convient pas. */
export function parseTrack(xml: string): { start: string; samples: Sample[] } {
  const tcx = /<TrainingCenterDatabase/i.test(xml);
  const blocks = tcx ? xml.match(/<Trackpoint[\s>][\s\S]*?<\/Trackpoint>/g) : xml.match(/<(?:\w+:)?trkpt\b[^>]*[^/]>[\s\S]*?<\/(?:\w+:)?trkpt>/g);
  if (!tcx && !/<(?:\w+:)?gpx/i.test(xml)) throw new Error('Ce fichier n’est pas un GPX ni un TCX.');
  const raw: { at: number; s: Sample }[] = [];
  for (const b of blocks ?? []) {
    const lat = pick(b, tcx ? /<LatitudeDegrees>\s*([-\d.]+)/ : /\blat=["']([-\d.]+)/);
    const lon = pick(b, tcx ? /<LongitudeDegrees>\s*([-\d.]+)/ : /\blon=["']([-\d.]+)/);
    const at = Date.parse(/<(?:\w+:)?time>\s*([^<\s]+)/i.exec(b)?.[1] ?? '');
    if (lat == null || lon == null || Number.isNaN(at)) continue;
    const ele = pick(b, tcx ? /<AltitudeMeters>\s*([-\d.]+)/ : /<(?:\w+:)?ele>\s*([-\d.]+)/);
    const hr = pick(b, tcx ? /<HeartRateBpm[^>]*>\s*<Value>\s*(\d+)/ : /<(?:\w+:)?(?:hr|heartrate)>\s*(\d+)/i);
    raw.push({ at, s: [0, lat, lon, ele, hr] });
  }
  if (raw.length < 10) throw new Error(blocks?.length ? 'Ce fichier ne contient pas les heures de passage : c’est un itinéraire, pas une course enregistrée.' : 'Aucune trace GPS dans ce fichier.');
  raw.sort((a, b) => a.at - b.at);
  // Premiers points faux, loin de la course (dernière position connue de la montre) : les suivants les contredisent et s'accordent entre eux
  const jump = (a: number, b: number) => metres(raw[a].s, raw[b].s) / Math.max(0.5, (raw[b].at - raw[a].at) / 1000) > 12;
  for (let turn = 0; turn < 3; turn++) {
    const k = raw.slice(0, 11).findIndex((_, i) => i > 0 && i + 1 < raw.length && jump(i - 1, i) && jump(i - 1, i + 1) && !jump(i, i + 1));
    if (k < 1 || raw.length - k < 10) break;
    raw.splice(0, k);
  }
  const t0 = raw[0].at;
  const samples: Sample[] = [];
  for (const { at, s } of raw) {
    const t = (at - t0) / 1000;
    const last = samples[samples.length - 1];
    if (last && t <= last[0]) continue;
    // Saut de GPS : personne ne court à plus de 43 km/h
    if (last && metres(last, s) / (t - last[0]) > 12) continue;
    samples.push([t, s[1], s[2], s[3], s[4]]);
  }
  if (samples.length < 10) throw new Error('La trace GPS est trop courte.');
  const foot = onFoot(samples);
  const from = foot[0][0];
  return { start: new Date(t0 + from * 1000).toISOString(), samples: thin(foot.map(([t, ...x]): Sample => [t - from, ...x])) };
}

/**
 * Montre oubliée pendant le trajet en voiture : on garde le morceau à pied le plus long. Un véhicule se reconnaît à plus de
 * 29 km/h tenus 40 secondes (personne au club ne court 320 m en 40 s) ; il s'étend tant que l'allure dépasse la marche.
 */
function onFoot(s: Sample[]): Sample[] {
  const ts = s.map((x) => x[0]);
  const d = along(s);
  const end = ts[ts.length - 1];
  const speed = (t: number, span: number) => {
    const [a, b] = [Math.max(0, t - span / 2), Math.min(end, t + span / 2)];
    return b - a < span * 0.6 ? 0 : (at(ts, d, b) - at(ts, d, a)) / (b - a);
  };
  const car = ts.map((t) => speed(t, 40) > 8);
  if (!car.includes(true)) return s;
  for (let i = 1; i < s.length; i++) if (car[i - 1] && speed(ts[i], 20) > 2.5) car[i] = true;
  for (let i = s.length - 2; i >= 0; i--) if (car[i + 1] && speed(ts[i], 20) > 2.5) car[i] = true;
  let best = { from: 0, to: 0, d: 0 };
  for (let i = 0; i < s.length; i++) {
    if (car[i]) continue;
    const from = i;
    while (i + 1 < s.length && !car[i + 1]) i++;
    if (d[i] - d[from] > best.d) best = { from, to: i, d: d[i] - d[from] };
  }
  const kept = s.slice(best.from, best.to + 1);
  return best.d >= 400 && kept.length >= 10 ? kept : s;
}

/** Au plus 2 000 points : une longue sortie tient dans la mémoire du téléphone. */
function thin(s: Sample[], max = 2000): Sample[] {
  const step = Math.ceil(s.length / max);
  const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
  return s.filter((_, i) => i % step === 0 || i === s.length - 1).map(([t, a, o, e, h]) => [round(t, 1), round(a, 6), round(o, 6), e == null ? null : round(e, 1), h]);
}

/** Distance entre deux points, en mètres. */
export function metres(a: Sample, b: Sample): number {
  const r = Math.PI / 180;
  const x = (b[2] - a[2]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  return Math.hypot(x, (b[1] - a[1]) * r) * 6371008.8;
}
/** Distance parcourue à chaque point. */
export function along(s: Sample[]): number[] {
  const out = [0];
  for (let i = 1; i < s.length; i++) out.push(out[i - 1] + metres(s[i - 1], s[i]));
  return out;
}

/** Valeur de `ys` là où `xs` (croissant) vaut `x`. */
export function at(xs: number[], ys: number[], x: number): number {
  let [lo, hi] = [0, xs.length - 1];
  if (x <= xs[0]) return ys[0];
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] <= x) lo = m;
    else hi = m;
  }
  const d = xs[hi] - xs[lo];
  return d ? ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / d : ys[hi];
}

/**
 * La course officielle dans l'enregistrement : la montre part souvent avant le départ et s'arrête après l'arrivée. On garde
 * la fenêtre qui dure le temps officiel et couvre le plus de chemin. `null` si l'enregistrement ne colle pas à la course.
 */
export function raceWindow(s: Sample[], official: number, distance: number): Sample[] | null {
  const ts = s.map((x) => x[0]);
  const d = along(s);
  const end = ts[ts.length - 1];
  // Montre arrêtée un peu trop tôt : acceptée à 5 % près
  if (end < official * 0.95) return null;
  const span = Math.min(official, end);
  let best = { from: 0, d: -1 };
  for (const from of [...ts, end - span]) {
    if (from < 0 || from + span > end + 1e-6) continue;
    const run = at(ts, d, from + span) - at(ts, d, from);
    if (run > best.d + 0.01) best = { from, d: run };
  }
  // Le temps officiel ne couvre pas la distance alors que l'enregistrement la contient (chrono parti en retard, par exemple) :
  // on garde le passage le plus court qui fait la distance, plutôt que de couper le départ ou l'arrivée.
  let length = span;
  if (best.d < distance * 0.95 && d[d.length - 1] > distance * 0.97) {
    const goal = Math.min(distance, d[d.length - 1]);
    let short = { from: 0, length: Infinity };
    for (let i = 0; i < d.length && d[i] + goal <= d[d.length - 1] + 1e-6; i++) {
      const l = at(d, ts, d[i] + goal) - ts[i];
      if (l < short.length) short = { from: ts[i], length: l };
    }
    if (short.length < official * 1.15) {
      best = { from: short.from, d: goal };
      length = short.length;
    }
  }
  if (best.d < distance * 0.75 || best.d > distance * 1.3) return null;
  const cut = (t: number): Sample => {
    const col = (k: 1 | 2) => at(ts, s.map((x) => x[k]), t);
    const near = s[ts.findIndex((x) => x >= t - 1e-6)] ?? s[s.length - 1];
    return [t, col(1), col(2), near[3], near[4]];
  };
  const inside = s.filter((x) => x[0] > best.from + 0.01 && x[0] < best.from + length - 0.01);
  return [cut(best.from), ...inside, cut(best.from + length)].map(([t, ...x]) => [t - best.from, ...x] as Sample);
}

export interface Split {
  from: number;
  to: number;
  seconds: number;
  /** Secondes par km. */
  pace: number;
}
export interface Effort {
  metres: number;
  label: string;
  seconds: number;
}
export interface Stats {
  distance: number;
  seconds: number;
  /** Temps sans les arrêts. */
  moving: number;
  pace: number;
  climb: number | null;
  hrAvg: number | null;
  hrMax: number | null;
  splits: Split[];
  splitSize: number;
  efforts: Effort[];
  /** Première et seconde moitié de la distance, en secondes. */
  halves: [number, number];
}

const EFFORTS: [number, string][] = [
  [200, '200 m'],
  [400, '400 m'],
  [800, '800 m'],
  [1000, '1 km'],
  [1609.34, '1 mile'],
  [3000, '3 km'],
  [5000, '5 km'],
  [10000, '10 km'],
];

/** `race` : l'allure d'une course se compte sur tout le temps, arrêts compris. */
export function statsOf(s: Sample[], race = false): Stats {
  const ts = s.map((x) => x[0]);
  const d = along(s);
  const distance = d[d.length - 1];
  const seconds = ts[ts.length - 1] - ts[0];
  let moving = 0;
  for (let i = 1; i < s.length; i++) if ((d[i] - d[i - 1]) / (ts[i] - ts[i - 1]) > 0.6) moving += ts[i] - ts[i - 1];
  const passing = (m: number) => at(d, ts, m);

  const splitSize = distance < 3500 ? 250 : distance < 6000 ? 500 : 1000;
  const splits: Split[] = [];
  for (let from = 0; from < distance - 1; from += splitSize) {
    const to = Math.min(distance, from + splitSize);
    // Bout final trop court pour une allure sérieuse
    if (to - from < splitSize * 0.2 && splits.length) break;
    const sec = passing(to) - passing(from);
    splits.push({ from, to, seconds: sec, pace: (sec / (to - from)) * 1000 });
  }

  const efforts = EFFORTS.filter(([m]) => m <= distance).map(([m, label]) => {
    let best = Infinity;
    for (let i = 0; i < d.length && d[i] + m <= distance + 1e-6; i++) best = Math.min(best, passing(d[i] + m) - ts[i]);
    return { metres: m, label, seconds: Math.min(best, ts[ts.length - 1] - passing(distance - m)) };
  });

  // Montée : on ne compte un changement qu'à partir de 2 m, sinon le bruit du capteur s'additionne
  const eles = s.map((x) => x[3]).filter((x): x is number => x != null);
  let climb: number | null = null;
  if (eles.length > s.length / 2) {
    climb = 0;
    let ref = eles[0];
    for (const e of eles) {
      if (e - ref >= 2) {
        climb += e - ref;
        ref = e;
      } else if (ref - e >= 2) ref = e;
    }
    climb = Math.round(climb);
  }
  const hrs = s.map((x) => x[4]).filter((x): x is number => !!x);
  const mid = passing(distance / 2) - ts[0];
  return {
    distance,
    seconds,
    moving,
    pace: distance ? ((race ? seconds : moving) / distance) * 1000 : 0,
    climb,
    hrAvg: hrs.length > s.length / 2 ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
    hrMax: hrs.length > s.length / 2 ? Math.max(...hrs) : null,
    splits,
    splitSize,
    efforts,
    halves: [mid, seconds - mid],
  };
}

export interface Curve {
  /** Distance, en mètres. */
  d: number[];
  t: number[];
  /** Secondes par km, lissées. */
  pace: number[];
  ele: number[] | null;
  hr: number[] | null;
}
/** Courbes à pas de distance égal, lissées sur une dizaine de secondes. */
export function curveOf(s: Sample[], n = 160): Curve {
  const ts = s.map((x) => x[0]);
  const d = along(s);
  const total = d[d.length - 1];
  const half = Math.max(5, (ts[ts.length - 1] - ts[0]) / 60);
  const out: Curve = { d: [], t: [], pace: [], ele: s.some((x) => x[3] != null) ? [] : null, hr: s.filter((x) => x[4]).length > s.length / 2 ? [] : null };
  const filled = (k: 3 | 4) => {
    let last = s.find((x) => x[k])?.[k] ?? 0;
    return s.map((x) => (last = x[k] ?? last));
  };
  const [eles, hrs] = [out.ele && filled(3), out.hr && filled(4)];
  for (let i = 0; i <= n; i++) {
    const m = (total * i) / n;
    const t = at(d, ts, m);
    const [a, b] = [Math.max(ts[0], t - half), Math.min(ts[ts.length - 1], t + half)];
    const run = at(ts, d, b) - at(ts, d, a);
    out.d.push(m);
    out.t.push(t);
    // Arrêt : l'allure est bornée à 15 min/km pour garder une courbe lisible
    out.pace.push(Math.min(900, ((b - a) / Math.max(run, 0.1)) * 1000));
    if (eles) out.ele!.push(at(ts, eles, t));
    if (hrs) out.hr!.push(at(ts, hrs, t));
  }
  return out;
}

/** Trace à plat, le nord en haut. */
export function flat(s: Sample[]): Pt[] {
  const k = Math.cos((s[0][1] * Math.PI) / 180);
  return s.map((x) => [x[2] * k * 1e5, -x[1] * 1e5]);
}

/** Jour de l'activité, à l'heure du téléphone. */
export const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Trace mise au temps officiel : la montre et le chrono ne partent et ne s'arrêtent jamais exactement ensemble. */
export function onClock(s: Sample[], official: number): Sample[] {
  const k = official / s[s.length - 1][0];
  return Math.abs(k - 1) < 1e-6 ? s : s.map(([t, ...x]): Sample => [t * k, ...x]);
}

/** La course officielle du même jour qui correspond à l'enregistrement ; `exact` : la montre et le chrono officiel sont d'accord. */
export function matchRace(a: Pick<Activity, 'start' | 'samples'>, races: Race[]): { race: Race; samples: Sample[]; exact: boolean } | null {
  const found = races.flatMap((race) => {
    if (race.relay || race.place == null || race.time == null || !race.distance || race.comp.date !== dayOf(a.start)) return [];
    const samples = raceWindow(a.samples, race.time, race.distance);
    if (!samples) return [];
    const run = along(samples);
    return [{ race, samples, exact: samples[samples.length - 1][0] < race.time * 1.02, off: Math.abs(run[run.length - 1] / race.distance - 1) }];
  });
  // Deux courses le même jour : une longue contient toujours la courte, donc la plus longue qui colle ; sinon la plus proche
  const good = found.filter((x) => x.off < 0.1).sort((x, y) => y.race.distance! - x.race.distance!)[0] ?? found.sort((x, y) => x.off - y.off)[0];
  if (!good) return null;
  const { off: _, ...match } = good;
  return match;
}
