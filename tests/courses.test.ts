import { describe, expect, it } from 'vitest';
import { PLANS, courseOf, evenly, lengthOf, rounded } from '../src/lib/courses.ts';

const [seraing, waco, fagnes, spa] = Object.keys(PLANS);

describe('Parcours officiels', () => {
  it('écrit les boucles comme l’organisateur', () => {
    const laps = (id: string, m: number) => {
      const c = courseOf(id, m);
      return c.official ? c.laps : null;
    };
    expect([650, 1550, 2550, 4650].map((m) => laps(seraing, m))).toEqual(['B', 'CD', 'C + AC', 'C + 2\u00a0×\u00a0ACD']);
    expect([615, 2500, 5835].map((m) => laps(spa, m))).toEqual(['A', 'C + B', '2\u00a0×\u00a0C + 3\u00a0×\u00a0B']);
  });

  it('garde un dessin quand le plan ou la distance manque', () => {
    expect([courseOf('autre', 1500).official, courseOf(spa, 1234).official, courseOf(spa, null).official]).toEqual([false, false, false]);
  });

  it('signale un parcours relevé par GPS', () => {
    expect(courseOf(waco, 1740)).toMatchObject({ official: true, gps: true });
    expect(courseOf(fagnes, 1500)).toMatchObject({ official: true, gps: true });
    expect(courseOf(waco, 1130).official).toBe(false);
  });

  // Une boucle oubliée ou un point mal recopié changerait l'échelle du plan
  it.each(Object.entries(PLANS))('respecte les distances annoncées (%s)', (id, plan) => {
    const scales = Object.keys(plan.runs).map((m) => lengthOf(courseOf(id, Number(m)).points) / Number(m));
    const mean = scales.reduce((a, b) => a + b, 0) / scales.length;
    for (const s of scales) expect(Math.abs(s / mean - 1)).toBeLessThan(0.15);
  });

  it('répartit les points à distance égale, vite, même sur cinq tours', () => {
    const line = rounded(courseOf(seraing, 8150).points);
    const t = performance.now();
    const pts = evenly(line, 1500);
    expect(performance.now() - t).toBeLessThan(50);
    expect(pts).toHaveLength(1501);
    expect([pts[0], pts[1500].map(Math.round)]).toEqual([line[0], line[line.length - 1]]);
    const step = lengthOf(line) / 1500;
    expect(Math.max(...pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1])))).toBeLessThanOrEqual(step + 1e-6);
  });
});
