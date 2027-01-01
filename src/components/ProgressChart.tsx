import { useLayoutEffect, useRef, useState } from 'react';
import type { Race } from '../lib/model';
import { ordinal, seasonDay, seasonOf, shortDate } from '../lib/format';

/** « 11/26 » : assez court pour l'axe, sans confondre deux saisons. */
const monthYearShort = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

/**
 * Part de la catégorie battue, cross après cross. Les parcours n'ont ni la même distance ni le même terrain : les
 * temps ne se comparent pas d'un cross à l'autre, la place parmi les autres oui. Une seule série : pas de légende.
 * Les mêmes chiffres sont dans la liste des résultats, juste dessous.
 */
export function ProgressChart({ races, feminine }: { races: Race[]; feminine?: boolean }) {
  const pts = races.filter((r) => !r.relay && r.beaten != null).reverse();
  const empty = pts.length < 2;
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  const [on, setOn] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [empty]);
  if (empty) return null;
  const manySeasons = new Set(pts.map((p) => seasonOf(p.comp.date))).size > 1;
  const H = 190;
  const [l, r, t, b] = [34, 26, 26, 28];
  const x = (i: number) => l + ((W - l - r) * i) / (pts.length - 1);
  const y = (v: number) => t + (H - t - b) * (1 - v / 100);
  const at = on ?? pts.length - 1;
  const cur = pts[at];
  const step = Math.ceil(pts.length / Math.max(2, Math.floor((W - l - r) / 58)));
  const pick = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    setOn(Math.max(0, Math.min(pts.length - 1, Math.round(((clientX - left - l) / (W - l - r)) * (pts.length - 1)))));
  };
  return (
    <div className="card pad progress">
      <p className="progress-read" aria-live="polite">
        <b>{`${cur.beaten}\u00a0%`}</b> de la catégorie derrière
        <span>
          {[cur.comp.title, manySeasons && shortDate(cur.comp.date)].filter(Boolean).join(', ')} · {ordinal(cur.place!, feminine)} sur {cur.of}
        </span>
      </p>
      <div
        ref={box}
        className="progress-plot"
        tabIndex={0}
        role="img"
        aria-label={`Part de la catégorie battue : ${pts.map((p) => `${p.comp.title} ${p.beaten} %`).join(', ')}`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setOn(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setOn(Math.max(0, Math.min(pts.length - 1, at + (e.key === 'ArrowLeft' ? -1 : 1))));
        }}
      >
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={l} x2={W - r + 10} y1={y(v)} y2={y(v)} className="grid" />
              <text x={l - 8} y={y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {on != null && <line x1={x(at)} x2={x(at)} y1={t - 8} y2={H - b} className="cross-hair" />}
          <polygon points={`${x(0)},${H - b} ${pts.map((p, i) => `${x(i)},${y(p.beaten!)}`).join(' ')} ${x(pts.length - 1)},${H - b}`} className="area" />
          <polyline points={pts.map((p, i) => `${x(i)},${y(p.beaten!)}`).join(' ')} className="line" />
          {pts.map((p, i) => (
            <g key={p.key}>
              <circle cx={x(i)} cy={y(p.beaten!)} r={i === at ? 6.5 : 4.5} className="dot" />
              {(pts.length - 1 - i) % step === 0 && (
                <text x={x(i)} y={H - 8} textAnchor="middle">
                  {manySeasons ? monthYearShort(p.comp.date) : seasonDay(p.comp.date)}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

/** Tendance en miniature, à côté du chiffre écrit : décorative. */
export function Sparkline({ values }: { values: number[] }) {
  const [W, H] = [92, 34];
  const x = (i: number) => 4 + ((W - 8) * i) / (values.length - 1);
  const y = (v: number) => 4 + (H - 8) * (1 - v / 100);
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg className="spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polygon points={`${x(0)},${H} ${line} ${x(values.length - 1)},${H}`} />
      <polyline points={line} />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="3.5" />
    </svg>
  );
}
