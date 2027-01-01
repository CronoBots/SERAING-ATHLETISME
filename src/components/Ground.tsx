import { memo, useEffect, useState } from 'react';
import type { Ground, Layer, Site } from '../lib/sites';

/** Du plan à l'image : échelle, puis décalage. */
export type Place = [k: number, dx: number, dy: number];

/** Surfaces, puis chemins avec leur largeur ; du dessous vers le dessus. */
const AREAS: Layer[] = ['wood', 'track', 'grass', 'water', 'building'];
const LINES: [Layer, number][] = [['stream', 1.5], ['path', 1.2], ['road', 4]];
const tint = (name: Layer) => `--map-${name === 'stream' ? 'water' : name}`;

const outline = (shape: number[][], closed: boolean) =>
  shape.map((line) => line.map((v, i) => (i % 2 ? `${v}` : `${i ? 'L' : 'M'}${v} `)).join('') + (closed ? 'Z' : '')).join('');

/** Plan d'un lieu, chargé quand il sert. Illisible, il laisse le tracé seul. */
export function useGround(site: Site | null | undefined): Ground | null {
  const [got, setGot] = useState<{ site: Site; ground: Ground } | null>(null);
  useEffect(() => {
    if (!site) return;
    let live = true;
    site.load().then((m) => live && setGot({ site, ground: m.default }), () => {});
    return () => {
      live = false;
    };
  }, [site]);
  return got && got.site === site ? got.ground : null;
}

/** Sur un canvas. */
export function paintGround(g: CanvasRenderingContext2D, ground: Ground, [k, dx, dy]: Place, color: (v: string) => string) {
  g.save();
  g.transform(k, 0, 0, k, dx, dy);
  g.lineJoin = g.lineCap = 'round';
  for (const name of AREAS) {
    g.fillStyle = color(tint(name));
    for (const shape of ground[name]) g.fill(new Path2D(outline(shape, true)), 'evenodd');
  }
  for (const [name, width] of LINES) {
    g.strokeStyle = color(tint(name));
    g.lineWidth = width / k;
    for (const shape of ground[name]) g.stroke(new Path2D(outline(shape, false)));
  }
  g.restore();
}

/** Dans un SVG ; redessiné seulement si le plan change, pas à chaque mouvement du doigt sur un graphique. */
export const GroundLayer = memo(function GroundLayer({ ground, place: [k, dx, dy] }: { ground: Ground; place: Place }) {
  return (
    <g transform={`matrix(${k} 0 0 ${k} ${dx} ${dy})`} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {AREAS.map((name) => (
        <g key={name} style={{ fill: `var(${tint(name)})` }} fillRule="evenodd">
          {ground[name].map((shape, i) => (
            <path key={i} d={outline(shape, true)} />
          ))}
        </g>
      ))}
      {LINES.map(([name, width]) => (
        <path key={name} d={ground[name].map((shape) => outline(shape, false)).join('')} fill="none" strokeWidth={width / k} style={{ stroke: `var(${tint(name)})` }} />
      ))}
    </g>
  );
});

/** Source obligatoire de la carte. */
export const MapCredit = () => (
  <>
    Carte ©{' '}
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
      contributeurs OpenStreetMap
    </a>
  </>
);
