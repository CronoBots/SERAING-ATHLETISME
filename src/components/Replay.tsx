import { useEffect, useMemo, useRef, useState } from 'react';
import { type Sample, along, at, flat } from '../lib/activity';
import { type Ground, type Pt, courseOf, evenly, rounded } from '../lib/courses';
import { distance, ordinal, time } from '../lib/format';
import { doneAt, fieldOf, rankAt } from '../lib/insights';
import type { Race } from '../lib/model';
import { reducedMotion } from '../lib/motion';
import { useTheme } from '../lib/theme';
import { fit } from './Activity';
import { Icon } from './Icon';
import { Segmented } from './ui';

const W = 345;
const PAD = 14;
const STEPS = 1500;
/** Avec un vrai plan : de quoi voir les environs du parcours. */
const MAP_PAD = 24;
/** Vitesses de lecture : ×1 est le temps réel de la course. */
const SPEEDS = ['1', '5', '10', '30'] as const;
type Speed = (typeof SPEEDS)[number];

/** Plan sous le parcours, dessiné une fois : `k`, `dx`, `dy` posent ses points sur l'image. */
function paintGround(g: CanvasRenderingContext2D, ground: Ground, [k, dx, dy]: number[], color: (v: string) => string) {
  const path = (shape: number[][], closed: boolean) => {
    const p = new Path2D();
    for (const line of shape) {
      for (let i = 0; i < line.length; i += 2) p[i ? 'lineTo' : 'moveTo'](line[i] * k + dx, line[i + 1] * k + dy);
      if (closed) p.closePath();
    }
    return p;
  };
  for (const name of ['wood', 'grass', 'water', 'track', 'building'] as const) {
    g.fillStyle = color(`--map-${name}`);
    for (const shape of ground[name]) g.fill(path(shape, true), 'evenodd');
  }
  g.lineCap = 'round';
  for (const [name, width] of [['stream', 1.5], ['path', 1.2], ['road', 4]] as const) {
    g.strokeStyle = color(name === 'stream' ? '--map-water' : `--map-${name}`);
    g.lineWidth = width;
    for (const shape of ground[name]) g.stroke(path(shape, false));
  }
}

/**
 * « Revoir la course » : chacun avance à l'allure régulière qui donne son temps officiel. L'ordre et les écarts à
 * l'arrivée sont justes ; ce qui s'est passé en chemin n'est pas publié, et l'écran le dit. Avec une trace GPS (`track`),
 * le parcours et l'allure de l'athlète sont les vrais.
 */
export function Replay({ race, name, track, feminine }: { race: Race; name: string; track?: Sample[] | null; feminine?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  const field = useMemo(() => fieldOf(race).filter((x) => x.row.time != null), [race]);
  const course = useMemo(() => courseOf(race.comp.id, race.distance), [race]);
  // Le plan mis à la largeur de la carte, puis un point tous les 1/1500 du parcours
  const loader = !track && course.official ? course.ground : undefined;
  const { points, line, H, place } = useMemo(() => {
    if (track) {
      const box = fit(flat(track), W, 280, PAD + 4);
      return { points: evenly(box.points, STEPS), line: box.points, H: Math.ceil(box.height), place: [1, 0, 0] };
    }
    const xs = course.points.map((p) => p[0]);
    const ys = course.points.map((p) => p[1]);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const pad = loader ? MAP_PAD : PAD;
    const k = (W - 2 * pad) / (Math.max(...xs) - x0);
    const line = rounded(course.points.map(([x, y]) => [pad + (x - x0) * k, pad + (y - y0) * k]));
    return { points: evenly(line, STEPS), line, H: Math.ceil((Math.max(...ys) - y0) * k + 2 * pad), place: [k, pad - x0 * k, pad - y0 * k] };
  }, [course, track, loader]);
  const [ground, setGround] = useState<Ground | null>(null);
  useEffect(() => {
    setGround(null);
    if (!loader) return;
    let live = true;
    // Plan illisible : le tracé reste seul
    loader().then((m) => live && setGround(m.default), () => {});
    return () => {
      live = false;
    };
  }, [loader]);
  const map = useRef<{ key: unknown[]; image: HTMLCanvasElement } | null>(null);
  /** Part du parcours faite par l'athlète à l'instant `t`. */
  const own = useMemo(() => {
    if (!track) return (t: number) => doneAt(t, race.time ?? 1);
    const d = along(track);
    const ts = track.map((x) => x[0]);
    return (t: number) => at(ts, d, t) / d[d.length - 1];
  }, [track, race]);
  const last = Math.max(...field.map((x) => x.row.time!));
  const lead = field[0]?.row.time ?? 0;
  // Tout le monde sur la ligne de départ ; au réglage proposé, la course dure un quart de minute environ
  const [t, setT] = useState(0);
  const [on, setOn] = useState(false);
  const [speed, setSpeed] = useState<Speed>(last <= 240 ? '10' : '30');

  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let before = performance.now();
    const step = (now: number) => {
      const dt = (now - before) / 1000;
      before = now;
      setT((x) => {
        const next = x + dt * Number(speed);
        if (next >= last) setOn(false);
        return Math.min(last, next);
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, last, speed]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    el.width = W * dpr;
    el.height = H * dpr;
    const g = el.getContext('2d')!;
    const css = getComputedStyle(el);
    const color = (v: string) => css.getPropertyValue(v).trim();
    if (ground) {
      const key = [ground, place, theme, dpr];
      if (!map.current?.key.every((x, i) => x === key[i])) {
        const image = document.createElement('canvas');
        image.width = el.width;
        image.height = el.height;
        const m = image.getContext('2d')!;
        m.scale(dpr, dpr);
        m.lineJoin = 'round';
        m.fillStyle = color('--map-land');
        m.fillRect(0, 0, W, H);
        paintGround(m, ground, place, color);
        map.current = { key, image };
      }
      g.drawImage(map.current!.image, 0, 0);
    }
    g.scale(dpr, dpr);
    g.lineJoin = 'round';
    const road = new Path2D();
    for (const [x, y] of line) road.lineTo(x, y);
    g.lineCap = 'round';
    if (ground) {
      // Rouge bordé, pour ressortir sur le bois comme sur les chemins
      g.strokeStyle = color('--map-edge');
      g.lineWidth = 6.5;
      g.stroke(road);
      g.strokeStyle = color('--accent-fill');
      g.lineWidth = 3.5;
    } else {
      g.strokeStyle = color('--fill-2');
      g.lineWidth = track || course.official ? 9 : 15;
    }
    g.stroke(road);
    // Arrivée en damier ; départ en trait, quand il est ailleurs
    const across = ([x, y]: Pt, q: Pt, paint: () => void) => {
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(q[1] - y, q[0] - x) + Math.PI / 2);
      paint();
      g.restore();
    };
    across(points[STEPS], points[STEPS - 8], () => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = (i + (i > 3 ? 1 : 0)) % 2 ? '#0b0b0c' : '#fff';
        g.fillRect(-10 + (i % 4) * 5, i < 4 ? -4 : 0, 5, 4);
      }
    });
    if (track || course.official)
      across(points[0], points[8], () => {
        g.fillStyle = color(ground ? '--text' : '--accent-fill');
        g.fillRect(-10, -1.5, 20, 3);
      });
    const dot = (part: number, r: number, fill: string, ring?: string) => {
      const [x, y] = points[Math.round(part * STEPS)];
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = fill;
      g.fill();
      if (ring) {
        g.lineWidth = r > 4 ? 2 : 1;
        g.strokeStyle = ring;
        g.stroke();
      }
    };
    for (const x of [...field].reverse())
      if (x.row !== race.row) {
        const first = x.pos === 1;
        dot(doneAt(t, x.row.time!), first ? 6 : 4, first ? '#f5b301' : ground ? '#0b0b0c' : color('--text-2'), first ? (ground ? '#0b0b0c' : color('--card')) : ground ? '#fff' : undefined);
      }
    dot(own(t), 8, color('--accent-fill'), '#fff');
  }, [t, theme, field, points, line, H, course, race, track, own, ground, place]);

  if (field.length < 2 || race.time == null || !race.distance) return null;
  const here = Math.round(own(t) * race.distance);
  const front = Math.round(doneAt(t, lead) * race.distance);
  const rank = rankAt(race, t, own(t));
  const status =
    t === 0
      ? 'Touchez lecture pour voir la course'
      : t >= race.time
        ? `${name} est à l’arrivée : ${ordinal(race.place!, feminine)} en ${time(race.time)}`
        : rank === 1
          ? `${name} court en tête`
          : front - here > 0
            ? `${name} est à ${front - here}\u00a0m de la tête`
            : `${name} est au contact de la tête`;
  const play = () => {
    if (on) return setOn(false);
    if (reducedMotion()) return setT((x) => (x >= last ? 0 : x >= lead ? last : lead));
    if (t >= last) setT(0);
    setOn(true);
  };
  return (
    <div className="card replay">
      <canvas ref={canvas} className={loader && 'on-map'} style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Course rejouée : ${field.length} classés, ${name} termine ${ordinal(race.place!, feminine)}`} />
      <div className="replay-now">
        <span>
          <small>Temps</small>
          <b>{time(t)}</b>
        </span>
        <span>
          <small>{rank == null ? 'Au départ' : t >= race.time ? 'Place officielle' : 'Position d’après le temps final'}</small>
          <b>
            {rank == null ? race.of : ordinal(rank, feminine)} <em>{rank == null ? 'classés' : `sur ${race.of}`}</em>
          </b>
        </span>
      </div>
      <div className="replay-bar">
        <button type="button" className="replay-play" onClick={play} aria-label={on ? 'Pause' : 'Revoir la course'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'} fill="currentColor" />
          </svg>
        </button>
        <div className="grow">
          <input type="range" min={0} max={Math.ceil(last * 2) / 2} step={0.5} value={t} onChange={(e) => (setOn(false), setT(Math.min(last, Number(e.target.value))))} aria-label="Moment de la course" style={{ '--p': `${(t / last) * 100}%` } as React.CSSProperties} />
          <p>
            {status}
          </p>
        </div>
      </div>
      <Segmented ariaLabel="Vitesse de lecture" value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ id: s, label: `×${s}` }))} />
      <p className="replay-key">
        <i style={{ background: 'var(--accent-fill)' }} /> {name}
        <i style={{ background: '#f5b301' }} /> Première place
        <span>{[distance(race.distance), course.official && course.laps && `${/ |×/.test(course.laps) ? 'boucles' : 'boucle'} ${course.laps}`].filter(Boolean).join(' · ')}</span>
      </p>
      <p className="replay-note">
        <Icon name="info" />
        <span>
          {track
            ? `Parcours et allure de ${name} d’après sa trace GPS. Les autres avancent à allure régulière, calculée sur leur temps final : la position en course est donc une estimation, seule la place à l’arrivée est officielle.`
            : 'Simulation à allure régulière, calculée sur le temps final de chacun : la position affichée en course est donc celle de l’arrivée, pas l’ordre réel en chemin. '}
          {track ? null : course.official && course.gps ? (
            'Parcours relevé par GPS le jour de la course.'
          ) : course.official ? (
            <>
              Parcours redessiné d’après le <a href={course.source} target="_blank" rel="noopener noreferrer">plan de l’organisateur</a>
              {course.ground ? (
                <>
                  , posé à quelques mètres près. Carte ©{' '}
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                    contributeurs OpenStreetMap
                  </a>
                </>
              ) : null}
              .
            </>
          ) : (
            'Le plan du parcours n’est pas publié : tracé illustratif.'
          )}
        </span>
      </p>
    </div>
  );
}
