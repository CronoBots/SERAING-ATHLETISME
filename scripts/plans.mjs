/**
 * Fond de carte d'un parcours officiel : node scripts/plans.mjs seraing
 * Lit OpenStreetMap une seule fois, sur le PC, et garde un petit dessin dans src/plans/. Le téléphone ne demande
 * donc aucune carte en ligne. Réservé aux lieux publics des cross : jamais choisi d'après une trace d'athlète.
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Mètres autour de `origin` (x vers l'est, y vers le sud). */
const meters = ([lat, lon], q) => [(q.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180), (lat - q.lat) * 111250];

/**
 * `marks` : croisements reconnus sur les deux plans, [x, y] du plan de l'organisateur puis [est, sud] en mètres.
 * Sans `marks` (parcours non publié) : le nord en haut, deux points par mètre ; seules les traces GPS s'y posent.
 * `box` : partie du plan gardée, plus large que le parcours pour remplir la carte.
 */
export const SITES = {
  seraing: {
    origin: [50.5795, 5.487],
    marks: [
      [678, 910, 40.8, 144], [683, 1160, 56.4, 215.2], [1322, 912, 221.2, 112.4], [1348, 1253, 246.4, 207.2],
      [472, 1118, -6.4, 214.4], [467, 780, -25.6, 119.2], [466, 578, -35.2, 63.2], [143, 755, -120, 131],
      [241, 595, -98.8, 79.2], [1065, 910, 150.4, 124.4], [728, 1028, 62.4, 175.2],
    ],
    box: [-60, 90, 1510, 1410],
  },
  // Plan scanné : terrains, piste, courts de tennis, chalets et carrefours
  spa: {
    origin: [50.4974668, 5.8886624],
    marks: [
      [620.9, 421.6, 84.1, -4.5], [889.1, -181.8, 16.8, -181.4], [869.8, 65.9, 67.7, -125],
      [482.3, 54.5, -17.3, -50.9], [497, -212.5, -67.3, -109.1], [150.5, 333, -29.5, 74.1],
      [894.8, 406.8, 136.4, -61.4], [792.5, 556.8, 151.8, -5.5], [750.5, 725, 172.7, 34.1],
      [440.2, 48.9, -20.5, -43.2], [411.8, 594.3, 82.3, 71.8], [1178.9, 770.5, 270, -40.9],
      [955, 321.6, 133.2, -92.3],
    ],
    box: [-140, -190, 1690, 1160],
  },
  // Hautes-Fagnes : rue de Spa 177, terrain de football
  francorchamps: { origin: [50.4596, 5.9535], box: [-650, -650, 650, 650] },
  // WACO : rue Edmond de Selys-Longchamps 111
  waremme: { origin: [50.6901, 5.2399], box: [-700, -700, 700, 700] },
};

/** Déplacement, rotation et échelle (moindres carrés) qui posent les mètres sur le plan. `error` : écart moyen en mètres. */
export function place(marks) {
  if (!marks) return { to: ([u, v]) => [2 * u, 2 * v], a: 2, b: 0, dx: 0, dy: 0, perMeter: 2, error: 0 };
  const mean = (i) => marks.reduce((s, m) => s + m[i], 0) / marks.length;
  const [cx, cy, cu, cv] = [0, 1, 2, 3].map(mean);
  let [p, q, r] = [0, 0, 0];
  for (const [x, y, u, v] of marks) {
    const [X, Y, U, V] = [x - cx, y - cy, u - cu, v - cv];
    p += X * U + Y * V;
    q += U * Y - V * X;
    r += U * U + V * V;
  }
  const [a, b] = [p / r, q / r];
  const to = ([u, v]) => [a * (u - cu) - b * (v - cv) + cx, b * (u - cu) + a * (v - cv) + cy];
  const perMeter = Math.hypot(a, b);
  const error = marks.reduce((s, [x, y, u, v]) => s + Math.hypot(to([u, v])[0] - x, to([u, v])[1] - y), 0) / marks.length / perMeter;
  const [dx, dy] = to([0, 0]);
  return { to, a, b, dx, dy, perMeter, error };
}

const cut = (a, b, axis, at) => {
  const t = (at - a[axis]) / (b[axis] - a[axis]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
};
const sides = ([x0, y0, x1, y1]) => [[0, x0, 1], [1, y0, 1], [0, x1, -1], [1, y1, -1]];

/** Ce que src/lib/sites.ts recopie. */
export const geoOf = ({ origin, marks }) => {
  const { a, b, dx, dy } = place(marks);
  return [...origin, ...[a, b].map((x) => Math.round(x * 1e4) / 1e4), ...[dx, dy].map((x) => Math.round(x * 10) / 10)];
};

/** Surface coupée au bord du cadre. */
export const clipArea = (ring, box) =>
  sides(box).reduce((pts, [axis, at, dir]) => {
    const inside = (p) => (p[axis] - at) * dir >= 0;
    return pts.flatMap((p, i) => {
      const before = pts[(i + pts.length - 1) % pts.length];
      return [...(inside(p) !== inside(before) ? [cut(before, p, axis, at)] : []), ...(inside(p) ? [p] : [])];
    });
  }, ring);

/** Chemin coupé au bord du cadre : un ou plusieurs morceaux. */
export const clipLine = (line, box) =>
  sides(box).reduce(
    (lines, [axis, at, dir]) =>
      lines.flatMap((pts) => {
        const inside = (p) => (p[axis] - at) * dir >= 0;
        const out = [];
        let now = null;
        pts.forEach((p, i) => {
          const before = pts[i - 1];
          if (before && inside(p) !== inside(before)) {
            const c = cut(before, p, axis, at);
            if (inside(p)) out.push((now = [c]));
            else now.push(c);
          }
          if (inside(p)) {
            if (!now) out.push((now = []));
            now.push(p);
          } else now = null;
        });
        return out.filter((l) => l.length > 1);
      }),
    [line],
  );

/** Du dessous vers le dessus. */
const LAYERS = [
  ['wood', true, (t) => /^(wood|scrub)$/.test(t.natural) || t.landuse === 'forest'],
  ['grass', true, (t) => /^(pitch|park)$/.test(t.leisure) || /^(grass|meadow|farmland)$/.test(t.landuse) || t.natural === 'grassland'],
  ['water', true, (t) => t.natural === 'water'],
  ['track', true, (t) => t.leisure === 'track' && t.sport !== 'bmx'],
  ['building', true, (t) => t.building],
  ['stream', false, (t) => t.waterway],
  ['path', false, (t) => /^(path|footway|steps|track|bridleway|cycleway)$/.test(t.highway)],
  ['road', false, (t) => t.highway && !/^(path|footway|steps|track|bridleway|cycleway)$/.test(t.highway)],
];

/** Éléments OpenStreetMap → une suite de formes par couche, chacune faite de lignes de nombres entiers x, y, x, y… */
export function groundOf(elements, { origin, marks, box }) {
  const { to } = place(marks);
  const out = Object.fromEntries(LAYERS.map(([name]) => [name, []]));
  for (const e of elements) {
    const t = e.tags ?? {};
    const layer = LAYERS.find(([, , is]) => is(t));
    if (!layer || t.tunnel || e.type === 'node') continue;
    const [name, area] = layer;
    const lines = (e.geometry ? [e.geometry] : (e.members ?? []).map((m) => m.geometry).filter(Boolean)).map((g) => g.map((q) => to(meters(origin, q))));
    const shape = (area ? lines.map((l) => clipArea(l, box)).filter((l) => l.length > 2) : lines.flatMap((l) => clipLine(l, box))).map((l) => l.flat().map(Math.round));
    if (shape.length) out[name].push(shape);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const name = process.argv[2];
  const site = SITES[name];
  if (!site) throw new Error(`Parcours inconnu. Au choix : ${Object.keys(SITES).join(', ')}`);
  const { perMeter, error } = place(site.marks);
  // Assez large pour couvrir le cadre, même tourné
  const [x0, y0, x1, y1] = site.box;
  const half = Math.hypot(x1 - x0, y1 - y0) / perMeter;
  const [lat, lon] = site.origin;
  const [dy, dx] = [half / 111250, half / (111320 * Math.cos((lat * Math.PI) / 180))];
  const query = `[out:json][timeout:60];(nwr(${lat - dy},${lon - dx},${lat + dy},${lon + dx})[~"^(highway|building|landuse|natural|leisure|waterway)$"~"."];);out geom;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'fond-de-carte-cross/1.0' }, body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(`OpenStreetMap ne répond pas (${res.status})`);
  const data = await res.json();
  if (data.remark || !data.elements.length) throw new Error(`Carte incomplète : ${data.remark ?? 'vide'}`);
  const json = JSON.stringify(groundOf(data.elements, site));
  writeFileSync(new URL(`../src/plans/${name}.json`, import.meta.url), `${json}\n`);
  console.log(`${name} : écart moyen des repères ${error.toFixed(1)} m, ${Math.round(json.length / 1024)} Ko\n  geo: ${JSON.stringify(geoOf(site))}, box: ${JSON.stringify(site.box)}`);
}
