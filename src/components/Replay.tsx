import { useEffect, useMemo, useRef, useState } from 'react';
import { type Sample, along, at, flat } from '../lib/activity';
import { type Pt, courseOf, evenly, rounded } from '../lib/courses';
import { de, distance, ordinal, time } from '../lib/format';
import { doneAt, fieldOf, rankAt } from '../lib/insights';
import type { Race } from '../lib/model';
import { reducedMotion } from '../lib/motion';
import { siteOf } from '../lib/sites';
import { useTheme } from '../lib/theme';
import { fit } from './Activity';
import { MapCredit, type Place, paintGround, useGround } from './Ground';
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
  const spot = useMemo(() => (track ? siteOf(track) : null), [track]);
  const site = track ? spot?.site : course.official ? course.site : undefined;
  const ground = useGround(site);
  const { points, line, H, place } = useMemo((): { points: Pt[]; line: Pt[]; H: number; place: Place } => {
    if (track) {
      const box = spot ? fit(spot.points, W, 420, MAP_PAD) : fit(flat(track), W, 280, PAD + 4);
      return { points: evenly(box.points, STEPS), line: box.points, H: Math.ceil(box.height), place: box.place };
    }
    const xs = course.points.map((p) => p[0]);
    const ys = course.points.map((p) => p[1]);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const pad = site ? MAP_PAD : PAD;
    const k = (W - 2 * pad) / (Math.max(...xs) - x0);
    const line = rounded(course.points.map(([x, y]) => [pad + (x - x0) * k, pad + (y - y0) * k]));
    return { points: evenly(line, STEPS), line, H: Math.ceil((Math.max(...ys) - y0) * k + 2 * pad), place: [k, pad - x0 * k, pad - y0 * k] };
  }, [course, track, spot, site]);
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
      // Téléphone verrouillé ou autre application : la course reprend où elle en était
      const dt = Math.min(0.1, (now - before) / 1000);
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
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
    const g = el.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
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
    for (let i = field.length - 1; i >= 0; i--) {
      const x = field[i];
      if (x.row !== race.row) {
        const first = x.pos === 1;
        dot(doneAt(t, x.row.time!), first ? 6 : 4, first ? '#f5b301' : ground ? '#0b0b0c' : color('--text-2'), first ? (ground ? '#0b0b0c' : color('--card')) : ground ? '#fff' : undefined);
      }
    }
    dot(own(t), 8, color('--accent-fill'), '#fff');
  }, [t, theme, field, points, line, H, course, race, track, own, ground, place]);

  const speeds = useMemo(() => <Segmented ariaLabel="Vitesse de lecture" value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ id: s, label: `×${s}` }))} />, [speed]);

  if (field.length < 2 || race.place == null || race.time == null || !race.distance) return null;
  const here = Math.round(own(t) * race.distance);
  const front = Math.round(doneAt(t, lead) * race.distance);
  const rank = rankAt(race, t, own(t), field);
  const status =
    t === 0
      ? 'Touchez lecture pour voir la course'
      : t >= race.time
        ? `${name} est à l’arrivée : ${ordinal(race.place!, feminine)} en ${time(race.time)}`
        : t >= lead
          ? `${name} est à ${Math.max(1, race.distance - here)}\u00a0m de l’arrivée`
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
      <canvas ref={canvas} className={site && 'on-map'} style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Course rejouée : ${field.length} classés, ${name} termine ${ordinal(race.place!, feminine)}`} />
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
          <input type="range" min={0} max={Math.ceil(last * 2) / 2} step={0.5} value={t} onChange={(e) => (setOn(false), setT(Math.min(last, Number(e.target.value))))} aria-label="Moment de la course" aria-valuetext={time(t)} style={{ '--p': `${(t / last) * 100}%` } as React.CSSProperties} />
          <p>
            {status}
          </p>
        </div>
      </div>
      {speeds}
      <p className="replay-key">
        <i style={{ background: 'var(--accent-fill)' }} /> {name}
        <i style={{ background: '#f5b301' }} /> Première place
        <span>{[distance(race.distance), course.official && course.laps && `${/ |×/.test(course.laps) ? 'boucles' : 'boucle'} ${course.laps}`].filter(Boolean).join(' · ')}</span>
      </p>
      <p className="replay-note">
        <Icon name="info" />
        <span>
          {track
            ? `Parcours et allure ${de(name)} d’après sa trace GPS. Les autres avancent à allure régulière, calculée sur leur temps final : la position en course est donc une estimation, seule la place à l’arrivée est officielle. `
            : 'Simulation à allure régulière, calculée sur le temps final de chacun : la position affichée en course est donc celle de l’arrivée, pas l’ordre réel en chemin. '}
          {track ? site && <><MapCredit />. La trace ne quitte pas ce téléphone.</> : course.official && course.gps ? (
            'Parcours relevé par GPS le jour de la course.'
          ) : course.official ? (
            <>
              Parcours redessiné d’après le <a href={course.source} target="_blank" rel="noopener noreferrer">plan de l’organisateur</a>
              {course.site ? (
                <>
                  , posé à quelques mètres près. <MapCredit />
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
