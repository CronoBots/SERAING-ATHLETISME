import { useEffect, useMemo, useRef, useState } from 'react';
import { distance, ordinal, time } from '../lib/format';
import { doneAt, fieldOf } from '../lib/insights';
import type { Race } from '../lib/model';
import { reducedMotion } from '../lib/motion';
import { useTheme } from '../lib/theme';
import { Icon } from './Icon';

/** Boucle de cross dessinée, pas le vrai parcours (il n'est pas publié). */
const COURSE = 'M40 128 C22 92 38 44 86 34 C130 24 138 66 178 62 C222 58 226 18 272 24 C322 30 330 86 306 116 C284 142 240 112 200 122 C150 134 160 158 112 154 C76 152 54 150 40 128 Z';
const [W, H] = [345, 176];
const SECONDS = 14;

/**
 * « Revoir la course » : chacun avance à l'allure régulière qui donne son temps officiel. L'ordre et les écarts à
 * l'arrivée sont justes ; ce qui s'est passé en chemin n'est pas publié, et l'écran le dit.
 */
export function Replay({ race, name }: { race: Race; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  const field = useMemo(() => fieldOf(race).filter((x) => x.row.time != null), [race]);
  const points = useMemo(() => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', COURSE);
    const len = path.getTotalLength();
    return Array.from({ length: 501 }, (_, i) => path.getPointAtLength((len * i) / 500));
  }, []);
  const last = Math.max(...field.map((x) => x.row.time!));
  const lead = field[0]?.row.time ?? 0;
  // À l'arrêt : l'arrivée du premier, le moment où les écarts se voient
  const [t, setT] = useState(lead);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let before = performance.now();
    const step = (now: number) => {
      const dt = (now - before) / 1000;
      before = now;
      setT((x) => {
        const next = x + (dt * last) / SECONDS;
        if (next >= last) setOn(false);
        return Math.min(last, next);
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, last]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    el.width = W * dpr;
    el.height = H * dpr;
    const g = el.getContext('2d')!;
    const css = getComputedStyle(el);
    const color = (v: string) => css.getPropertyValue(v).trim();
    g.scale(dpr, dpr);
    g.lineJoin = 'round';
    const course = new Path2D(COURSE);
    g.strokeStyle = color('--fill-2');
    g.lineWidth = 15;
    g.stroke(course);
    // Ligne d'arrivée
    const p0 = points[0];
    g.save();
    g.translate(p0.x, p0.y);
    g.rotate(0.45);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#0b0b0c' : '#fff';
      g.fillRect(-10 + (i % 4) * 5, i < 4 ? -3 : 1, 5, 4);
    }
    g.restore();
    const dot = (own: number, r: number, fill: string, ring?: string) => {
      const p = points[Math.round(doneAt(t, own) * 500)];
      g.beginPath();
      g.arc(p.x, p.y, r, 0, 7);
      g.fillStyle = fill;
      g.fill();
      if (ring) {
        g.lineWidth = 2;
        g.strokeStyle = ring;
        g.stroke();
      }
    };
    for (const x of [...field].reverse()) if (x.row !== race.row) dot(x.row.time!, x.pos === 1 ? 6 : 4, x.pos === 1 ? '#f5b301' : color('--text-2'), x.pos === 1 ? color('--card') : undefined);
    dot(race.time!, 8, color('--accent-fill'), '#fff');
  }, [t, theme, field, points, race]);

  if (field.length < 2 || race.time == null || !race.distance) return null;
  const here = Math.round(doneAt(t, race.time) * race.distance);
  const front = Math.round(doneAt(t, lead) * race.distance);
  const status = t >= race.time ? `${name} est à l’arrivée : ${ordinal(race.place!)} en ${time(race.time)}` : here === front ? `${name} court en tête` : `${name} est à ${front - here}\u00a0m de la tête`;
  const play = () => {
    if (on) return setOn(false);
    if (reducedMotion()) return setT((x) => (x >= last ? lead : last));
    if (t >= last || t === lead) setT(0);
    setOn(true);
  };
  return (
    <div className="card replay">
      <canvas ref={canvas} style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Course rejouée : ${field.length} classés, ${name} termine ${ordinal(race.place!)}`} />
      <div className="replay-bar">
        <button type="button" className="replay-play" onClick={play} aria-label={on ? 'Pause' : 'Revoir la course'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'} fill="currentColor" />
          </svg>
        </button>
        <div className="grow">
          <input type="range" min={0} max={last} step={0.5} value={t} onChange={(e) => (setOn(false), setT(Number(e.target.value)))} aria-label="Moment de la course" style={{ '--p': `${(t / last) * 100}%` } as React.CSSProperties} />
          <p>
            <b>{time(t)}</b> {status}
          </p>
        </div>
      </div>
      <p className="replay-key">
        <i style={{ background: 'var(--accent-fill)' }} /> {name}
        <i style={{ background: '#f5b301' }} /> Première place
        <span>{distance(race.distance)}</span>
      </p>
      <p className="replay-note">
        <Icon name="info" /> Simulation à allure régulière, d’après les temps officiels. Tracé illustratif.
      </p>
    </div>
  );
}
