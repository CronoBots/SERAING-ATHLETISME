import { describe, expect, it } from 'vitest';
import { SITES, clipArea, clipLine, groundOf, place } from '../scripts/plans.mjs';
import seraing from '../src/plans/seraing.json';
import { PLANS, courseOf, lengthOf } from '../src/lib/courses.ts';

const id = Object.keys(PLANS)[0];

describe('Plan réel sous le parcours', () => {
  it('pose le parcours de Seraing à quelques mètres près', () => {
    expect(place(SITES.seraing.marks).error).toBeLessThan(3);
  });

  // Mesurée sur la carte, chaque course doit retrouver sa distance officielle, que l’organisateur arrondit
  it.each(Object.keys(PLANS[id].runs).map(Number))('retrouve les %i m annoncés', (m) => {
    const real = lengthOf(courseOf(id, m).points) / place(SITES.seraing.marks).perMeter;
    expect(Math.abs(real / m - 1)).toBeLessThan(0.1);
  });

  it('coupe surfaces et chemins au bord du cadre', () => {
    const box = [0, 0, 10, 10];
    expect(clipArea([[-5, -5], [5, -5], [5, 5], [-5, 5]], box)).toHaveLength(4);
    expect(clipLine([[-5, 5], [5, 5], [5, 15], [8, 15], [8, 5]], box)).toEqual([[[0, 5], [5, 5], [5, 10]], [[8, 10], [8, 5]]]);
    expect(clipLine([[-5, 5], [15, 5]], box)).toEqual([[[0, 5], [10, 5]]]);
  });

  it('garde un cadre plus large que le parcours, et des formes complètes', () => {
    const [x0, y0, x1, y1] = SITES.seraing.box;
    for (const m of Object.keys(PLANS[id].runs))
      for (const [x, y] of courseOf(id, Number(m)).points) expect(x > x0 + 90 && x < x1 - 90 && y > y0 + 90 && y < y1 - 90).toBe(true);
    const lines = Object.values(seraing).flat(2);
    expect(lines.length).toBeGreaterThan(50);
    for (const l of lines) expect(l.length % 2 === 0 && l.length >= 4).toBe(true);
  });

  it('range chaque élément dans sa couche', () => {
    const at = (lat: number, lon: number) => ({ lat: 50.5795 - lat / 1e4, lon: 5.487 + lon / 1e4 });
    const g = groundOf([{ type: 'way', tags: { highway: 'path' }, geometry: [at(1, 0), at(2, 1)] }, { type: 'way', tags: { highway: 'path', tunnel: 'yes' }, geometry: [at(1, 0), at(2, 1)] }], SITES.seraing);
    expect([g.path.length, g.road.length]).toEqual([1, 0]);
  });
});
