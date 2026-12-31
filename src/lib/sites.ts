import type { Sample } from './activity.ts';
import type { Pt } from './courses.ts';

/**
 * Lieux de cross dont l'application contient le plan (OpenStreetMap, dessiné sur le PC par scripts/plans.mjs). Une trace
 * GPS y est posée par le téléphone lui-même : aucune position n'est envoyée ni demandée à un service de cartes.
 */
export type Layer = 'wood' | 'grass' | 'water' | 'track' | 'building' | 'stream' | 'path' | 'road';
export type Ground = Record<Layer, number[][][]>;
export interface Site {
  load: () => Promise<{ default: Ground }>;
  /** Latitude et longitude d'origine, puis passage des mètres au plan : rotation et échelle (a, b), décalage (x, y). */
  geo: [lat: number, lon: number, a: number, b: number, x: number, y: number];
  /** Partie dessinée : x et y du plan, du haut à gauche au bas à droite. */
  box: [number, number, number, number];
}

/** `geo` et `box` : recopiés de scripts/plans.mjs, qui les affiche (testé). */
export const SITES = {
  seraing: { load: () => import('../plans/seraing.json'), geo: [50.5795, 5.487, 3.4332, 0.6409, 631, 385.5], box: [-60, 90, 1510, 1410] },
  spa: { load: () => import('../plans/spa.json'), geo: [50.4974668, 5.8886624, 2.4914, 2.4359, 399.2, 219], box: [-140, -190, 1690, 1160] },
  francorchamps: { load: () => import('../plans/francorchamps.json'), geo: [50.4596, 5.9535, 2, 0, 0, 0], box: [-650, -650, 650, 650] },
  waremme: { load: () => import('../plans/waremme.json'), geo: [50.6901, 5.2399, 2, 0, 0, 0], box: [-700, -700, 700, 700] },
} satisfies Record<string, Site>;

/** Position GPS → point du plan. */
export function onSite({ geo: [lat0, lon0, a, b, x, y] }: Site, lat: number, lon: number): Pt {
  const [u, v] = [(lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180), (lat0 - lat) * 111250];
  return [a * u - b * v + x, b * u + a * v + y];
}

/** Le lieu connu qui contient toute la trace, et la trace posée dessus. */
export function siteOf(track: Sample[]): { site: Site; points: Pt[] } | null {
  for (const site of Object.values<Site>(SITES)) {
    const points = track.map((s) => onSite(site, s[1], s[2]));
    const [x0, y0, x1, y1] = site.box;
    if (points.every(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)) return { site, points };
  }
  return null;
}
