import { describe, expect, it } from 'vitest';
import { SITES as DRAWN, clipArea, clipLine, geoOf, groundOf, place } from '../scripts/plans.mjs';
import francorchamps from '../src/plans/francorchamps.json';
import seraing from '../src/plans/seraing.json';
import spa from '../src/plans/spa.json';
import waremme from '../src/plans/waremme.json';
import type { Sample } from '../src/lib/activity.ts';
import { PLANS, courseOf, lengthOf } from '../src/lib/courses.ts';
import { SITES, onSite, siteOf } from '../src/lib/sites.ts';

const [seraingId, , , spaId] = Object.keys(PLANS);
const placed = [
  ['seraing', seraingId],
  ['spa', spaId],
] as const;
const runs = placed.flatMap(([name, id]) => Object.keys(PLANS[id].runs).map((m) => [name, id, Number(m)] as const));
/** Point du plan → trace GPS : l'inverse de onSite. */
const gps = (name: keyof typeof SITES, pts: number[][]): Sample[] => {
  const [lat, lon, a, b, dx, dy] = SITES[name].geo;
  return pts.map(([x, y], t) => {
    const [X, Y, r] = [x - dx, y - dy, a * a + b * b];
    const [u, v] = [(a * X + b * Y) / r, (a * Y - b * X) / r];
    return [t, lat - v / 111250, lon + u / (111320 * Math.cos((lat * Math.PI) / 180)), null, null];
  });
};

describe('Plan réel sous le parcours', () => {
  it('pose les parcours publiés à quelques mètres près', () => {
    expect(placed.map(([name]) => place(DRAWN[name].marks).error < 3)).toEqual([true, true]);
  });

  it('recopie dans l’application la position de chaque plan', () => {
    for (const [name, site] of Object.entries(DRAWN)) expect(SITES[name as keyof typeof SITES]).toMatchObject({ geo: geoOf(site as never), box: site.box });
    expect(Object.keys(SITES)).toEqual(Object.keys(DRAWN));
  });

  // Mesurée sur la carte, chaque course doit retrouver sa distance officielle, que l’organisateur arrondit
  it.each(runs)('retrouve à %s la distance annoncée (%s, %i m)', (name, id, m) => {
    const real = lengthOf(courseOf(id, m).points) / place(DRAWN[name].marks).perMeter;
    expect(Math.abs(real / m - 1)).toBeLessThan(0.1);
  });

  it('pose une trace GPS sur le plan du lieu, et sur aucun autre', () => {
    for (const [name, id] of placed) {
      const course = courseOf(id, 1550).official ? courseOf(id, 1550).points : courseOf(id, 1500).points;
      const spot = siteOf(gps(name, course))!;
      expect(spot.site).toBe(SITES[name]);
      spot.points.forEach(([x, y], i) => expect(Math.hypot(x - course[i][0], y - course[i][1])).toBeLessThan(0.1));
    }
    expect(siteOf([[0, 50, 5, null, null], [1, 50.001, 5, null, null]])).toBeNull();
    // Un seul point hors du plan : fond neutre plutôt qu'un tracé coupé
    expect(siteOf([...gps('seraing', [[700, 700]]), [1, 50.6, 5.5, null, null]])).toBeNull();
    // Repère connu : le centre de la piste de Seraing
    expect(onSite(SITES.seraing, 50.5795, 5.487).map(Math.round)).toEqual([631, 386]);
  });

  it('coupe surfaces et chemins au bord du cadre', () => {
    const box = [0, 0, 10, 10];
    expect(clipArea([[-5, -5], [5, -5], [5, 5], [-5, 5]], box)).toHaveLength(4);
    expect(clipLine([[-5, 5], [5, 5], [5, 15], [8, 15], [8, 5]], box)).toEqual([[[0, 5], [5, 5], [5, 10]], [[8, 10], [8, 5]]]);
    expect(clipLine([[-5, 5], [15, 5]], box)).toEqual([[[0, 5], [10, 5]]]);
  });

  it('garde un cadre plus large que le parcours, et des formes complètes', () => {
    for (const [name, id, m] of runs) {
      const [x0, y0, x1, y1] = SITES[name].box;
      for (const [x, y] of courseOf(id, m).points) expect(x > x0 + 90 && x < x1 - 90 && y > y0 + 90 && y < y1 - 90).toBe(true);
    }
    for (const ground of [seraing, spa, francorchamps, waremme]) {
      const lines = Object.values(ground).flat(2);
      expect(lines.length).toBeGreaterThan(50);
      for (const l of lines) expect(l.length % 2 === 0 && l.length >= 4).toBe(true);
    }
  });

  it('range chaque élément dans sa couche', () => {
    const at = (lat: number, lon: number) => ({ lat: 50.5795 - lat / 1e4, lon: 5.487 + lon / 1e4 });
    const g = groundOf([{ type: 'way', tags: { highway: 'path' }, geometry: [at(1, 0), at(2, 1)] }, { type: 'way', tags: { highway: 'path', tunnel: 'yes' }, geometry: [at(1, 0), at(2, 1)] }], DRAWN.seraing);
    expect([g.path.length, g.road.length]).toEqual([1, 0]);
  });
});
