import { type PointerEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { addActivity, useActivities, twinOf } from '../lib/activities';
import { type Activity, type Curve, type Sample, along, at, dayOf, flat, matchRace, parseTrack, statsOf } from '../lib/activity';
import { type Pt, evenly } from '../lib/courses';
import { plural, capital, dayMonth, de, first, distance, fromISO, time } from '../lib/format';
import type { Athlete } from '../lib/model';
import { siteOf } from '../lib/sites';
import { activityId, findActivity, gpxUrl, shortLink } from '../lib/strava';
import { navigate } from '../router';
import { getState } from '../store';
import { GroundLayer, MapCredit, type Place, useGround } from './Ground';
import { Icon } from './Icon';
import { Section, SheetLayout, overlay } from './ui';

/** Allure sans l'unité : 3:47. */
export const paceText = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** Met une trace dans un cadre de `w` de large et au plus `h` de haut. */
export function fit(pts: Pt[], w: number, h: number, pad: number) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-6), (h - 2 * pad) / Math.max(y1 - y0, 1e-6));
  const height = Math.max(h * 0.45, (y1 - y0) * k + 2 * pad);
  const [dx, dy] = [(w - (x1 - x0) * k) / 2, (height - (y1 - y0) * k) / 2];
  const place: Place = [k, dx - x0 * k, dy - y0 * k];
  return { height, place, points: pts.map(([x, y]): Pt => [dx + (x - x0) * k, dy + (y - y0) * k]) };
}

/** Tracé miniature pour les listes. */
function MiniTrace({ samples }: { samples: Sample[] }) {
  const { points, height } = useMemo(() => fit(evenly(flat(samples), 120), 64, 56, 6), [samples]);
  return (
    <svg className="mini-trace" viewBox={`0 0 64 ${height}`} aria-hidden="true">
      <polyline points={points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')} />
    </svg>
  );
}

const TONES = 5;
/** Trace GPS colorée selon l'allure ; `cursor` : distance montrée par un point. */
export function TraceMap({ samples, curve, cursor }: { samples: Sample[]; curve: Curve; cursor: number | null }) {
  const W = 345;
  const spot = useMemo(() => siteOf(samples), [samples]);
  const ground = useGround(spot?.site);
  const { points, height, tones, place } = useMemo(() => {
    const d = along(samples);
    const box = spot ? fit(spot.points, W, 420, 24) : fit(flat(samples), W, 300, 20);
    const xs = box.points.map((p) => p[0]);
    const ys = box.points.map((p) => p[1]);
    const points = curve.d.map((m): Pt => [at(d, xs, m), at(d, ys, m)]);
    // Même nombre de points par couleur : les tons montrent les parties rapides et lentes de cette course-ci
    const order = [...curve.pace].sort((a, b) => b - a);
    const tones = curve.pace.map((p) => Math.min(TONES - 1, Math.floor((order.indexOf(p) / order.length) * TONES)));
    return { points, height: box.height, tones, place: box.place };
  }, [samples, curve, spot]);
  const runs: { tone: number; pts: Pt[] }[] = [];
  points.forEach((p, i) => {
    const last = runs[runs.length - 1];
    if (last?.tone === tones[i]) last.pts.push(p);
    else {
      if (last) last.pts.push(p);
      runs.push({ tone: tones[i], pts: [p] });
    }
  });
  const here = cursor == null ? null : [at(curve.d, points.map((p) => p[0]), cursor), at(curve.d, points.map((p) => p[1]), cursor)];
  const line = (pts: Pt[]) => pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
  const [a, b] = [points[0], points[points.length - 1]];
  return (
    <div className="trace">
      <svg viewBox={`0 0 ${W} ${height.toFixed(0)}`} role="img" className={spot ? 'on-map' : undefined} aria-label={`Trace GPS${spot ? ' sur le plan du lieu' : ', le nord en haut'}, plus foncée là où l’allure est plus rapide`}>
        {ground && <GroundLayer ground={ground} place={place} />}
        <polyline className="trace-under" points={line(points)} />
        {runs.map((r, i) => (
          <polyline key={i} className={`tone-${r.tone}`} points={line(r.pts)} />
        ))}
        <circle className="trace-start" cx={a[0]} cy={a[1]} r="6" />
        <g transform={`translate(${b[0] - 6} ${b[1] - 6})`} className="trace-end">
          <rect width="12" height="12" rx="2" />
          <path d="M0 0h4v4H0zM8 0h4v4H8zM4 4h4v4H4zM0 8h4v4H0zM8 8h4v4H8z" />
        </g>
        {here && <circle className="trace-spot" cx={here[0]} cy={here[1]} r="8" />}
      </svg>
      <p className="trace-key" aria-hidden="true">
        Plus lent
        {Array.from({ length: TONES }, (_, i) => (
          <i key={i} className={`tone-${i}`} />
        ))}
        Plus rapide
      </p>
      {spot && (
        <p className="trace-credit">
          <MapCredit />. La trace ne quitte pas ce téléphone.
        </p>
      )}
    </div>
  );
}

const CW = 340;
const CH = 118;
/** Courbe à parcourir du doigt ou au clavier. */
export function Graph({ label, unit, d, values, show, invert, cursor, onCursor, tone }: { label: string; unit: string; d: number[]; values: number[]; show: (v: number) => string; invert?: boolean; cursor: number | null; onCursor: (m: number | null) => void; tone: 'red' | 'blue' | 'green' }) {
  const id = useId();
  const total = d[d.length - 1];
  // Les 2 % extrêmes ne fixent pas l'échelle : un départ arrêté écraserait toute la courbe
  const sorted = [...values].sort((a, b) => a - b);
  let [lo, hi] = [sorted[Math.floor(values.length * 0.02)], sorted[Math.ceil(values.length * 0.98) - 1]];
  const least = invert ? 30 : 10;
  if (hi - lo < least) [lo, hi] = [(lo + hi - least) / 2, (lo + hi + least) / 2];
  const x = (m: number) => (m / total) * CW;
  const y = (v: number) => {
    const f = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    return 8 + (invert ? f : 1 - f) * (CH - 16);
  };
  const line = values.map((v, i) => `${x(d[i]).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const now = cursor == null ? null : at(d, values, cursor);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onCursor(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total);
  };
  return (
    <div className={`card graph graph-${tone}`}>
      <div className="graph-head">
        <h3 id={id}>{label}</h3>
        <span>
          {now == null ? (
            <small>Glissez sur la courbe</small>
          ) : (
            <>
              <b>{show(now)}</b> {unit} <small>à {distance(Math.round(cursor!))}</small>
            </>
          )}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${CW} ${CH}`}
        role="slider"
        tabIndex={0}
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(cursor ?? 0)}
        aria-valuetext={now == null ? 'Aucun point choisi' : `${show(now)} ${unit} à ${distance(Math.round(cursor!))}`}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), move(e))}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && move(e)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onCursor(null)}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          onCursor(Math.min(total, Math.max(0, (cursor ?? 0) + (step * total) / 40)));
        }}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className="grid" x1="0" x2={CW} y1={8 + f * (CH - 16)} y2={8 + f * (CH - 16)} />
        ))}
        <polygon points={`0,${CH} ${line} ${CW},${CH}`} />
        <polyline points={line} />
        {cursor != null && now != null && (
          <>
            <line className="graph-cursor" x1={x(cursor)} x2={x(cursor)} y1="0" y2={CH} />
            <circle cx={x(cursor)} cy={y(now)} r="5" />
          </>
        )}
      </svg>
      <p className="graph-axis" aria-hidden="true">
        <span>0</span>
        <span>{distance(Math.round(total / 2))}</span>
        <span>{distance(Math.round(total))}</span>
      </p>
    </div>
  );
}

/** Une activité dans une liste, façon carnet d'entraînement. */
function ActivityCard({ activity, athlete }: { activity: Activity; athlete: Athlete }) {
  const { s, samples, race } = useMemo(() => {
    const m = matchRace(activity, athlete.races);
    const samples = m?.samples ?? activity.samples;
    return { samples, race: !!m, s: statsOf(samples, !!m) };
  }, [activity, athlete]);
  return (
    <button type="button" className="card act-card" onClick={() => navigate(`/activite/${athlete.id}/${activity.id}`)}>
      <span className="act-top">
        <MiniTrace samples={samples} />
        <span className="row-body">
          <span className="tl-title">{activity.name}</span>
          <span className="row-sub">{dayMonth(dayOf(activity.start))}</span>
        </span>
        <Icon name="chevronRight" className="chev" />
      </span>
      <span className="act-facts">
        <span>
          <small>Distance</small>
          <b>{distance(Math.round(s.distance / 10) * 10)}</b>
        </span>
        <span>
          <small>Temps</small>
          <b>{time(Math.round(race ? s.seconds : s.moving)).replace(/[.,]0$/, '')}</b>
        </span>
        <span>
          <small>Allure</small>
          <b>
            {paceText(s.pace)}
            <em> /km</em>
          </b>
        </span>
      </span>
    </button>
  );
}

async function importFiles(athlete: Athlete, files: File[], close: () => void) {
  const added: { id: string; title?: string }[] = [];
  let error = '';
  let twin = '';
  for (const file of files)
    try {
      if (file.size > 40e6) throw new Error('Ce fichier est trop lourd.');
      const { start, samples } = parseTrack(await file.text());
      const race = matchRace({ start, samples }, athlete.races)?.race;
      const h = new Date(start).getHours();
      const id = Date.parse(start).toString(36);
      const name = race?.comp.title ?? `Course ${h < 12 ? 'du matin' : h < 18 ? 'de l’après-midi' : 'du soir'}`;
      const other = twinOf(athlete.id, start);
      if (other) twin = getState().athletes.find((a) => a.id === other)?.first ?? '';
      try {
        addActivity({ id, athlete: athlete.id, start, samples, name });
      } catch {
        throw new Error('La mémoire de l’application est pleine : supprimez une ancienne activité.');
      }
      if (!added.some((x) => x.id === id)) added.push({ id, title: race?.comp.title });
    } catch (e) {
      error = (e as Error).message;
    }
  if (added.length) close();
  if (error) overlay.toast(added.length ? `${plural(added.length, 'activité ajoutée', 'activités ajoutées')}. Un fichier refusé : ${error}` : error, '⚠️');
  else if (twin) overlay.toast(`Cette trace est aussi enregistrée chez ${twin} : vérifiez que c’est le bon athlète`, '⚠️');
  else if (added.length > 1) {
    const linked = added.filter((x) => x.title).length;
    overlay.toast(`${plural(added.length, 'activité')} ajoutées${linked ? `, dont ${linked} ${linked > 1 ? 'reliées' : 'reliée'} à un résultat officiel` : ''}`, '👟');
  }
  else overlay.toast(added[0].title ? `Reliée au résultat officiel : ${added[0].title}` : 'Activité ajoutée', '👟');
  if (added.length === 1) navigate(`/activite/${athlete.id}/${added[0].id}`);
}

/** Lien Strava collé : mène droit au téléchargement du fichier GPX. */
function StravaLink({ opened }: { opened: () => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'bad' | 'short'>('idle');
  const [id, setId] = useState<string | null>(null);
  const asked = useRef<AbortController>(undefined);
  useEffect(() => () => asked.current?.abort(), []);

  const read = async (value: string) => {
    setText(value);
    asked.current?.abort();
    asked.current = undefined;
    const now = activityId(value);
    setId(now);
    if (now || !value.trim()) return setState('idle');
    if (!shortLink(value)) return setState('bad');
    setState('busy');
    const ask = (asked.current = new AbortController());
    const late = setTimeout(() => ask.abort(), 8000);
    const found = await findActivity(value, ask.signal);
    clearTimeout(late);
    if (asked.current !== ask) return;
    setId(found);
    setState(found ? 'idle' : 'short');
  };
  const paste = async () => {
    try {
      await read((await navigator.clipboard.readText()).trim());
    } catch {
      overlay.toast('Collez le lien dans la case', '👆');
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(gpxUrl(id!));
      overlay.toast('Adresse copiée : collez-la dans votre navigateur', '📋');
      opened();
    } catch {
      overlay.toast('La copie n’a pas fonctionné', '⚠️');
    }
  };

  return (
    <div className="strava">
      <label htmlFor="strava">Lien de l’activité Strava</label>
      <div className="strava-line">
        <input id="strava" className="textinput" type="url" value={text} onChange={(e) => void read(e.target.value)} placeholder="strava.com/activities/…" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="strava-info" />
        {!!navigator.clipboard?.readText && (
          <button type="button" className="btn ghost" onClick={() => void paste()}>
            Coller
          </button>
        )}
      </div>
      <p id="strava-info" className={state === 'bad' || state === 'short' ? 'form-error' : 'kit-note'} role="status">
        {state === 'busy'
          ? 'Lecture du lien…'
          : state === 'bad'
            ? 'Ce n’est pas le lien d’une activité Strava.'
            : state === 'short'
              ? 'Ce lien court ne dit pas quelle est l’activité. Suivez les étapes de secours, plus bas.'
              : id
                ? 'Activité trouvée. Strava peut vous demander de vous connecter : faites-le, puis revenez toucher ce bouton.'
                : 'Dans Strava : ouvrez la course, « Partager », puis « Copier le lien ». Seul le compte qui a enregistré la course peut la télécharger.'}
      </p>
      {id && (
        <>
          <a className="btn wide" href={gpxUrl(id)} target="_blank" rel="noopener noreferrer" onClick={opened}>
            <Icon name="download" /> Télécharger le fichier GPX
          </a>
          <button type="button" className="strava-copy" onClick={() => void copy()}>
            Rien ne se télécharge ? Copier l’adresse
          </button>
        </>
      )}
    </div>
  );
}

function ImportSheet({ athlete, close }: { athlete: Athlete; close: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [gone, setGone] = useState(false);
  return (
    <SheetLayout title="Ajouter une activité" onCancel={close}>
      <h3 className="sheet-h first">1. Télécharger la course</h3>
      <StravaLink opened={() => setGone(true)} />
      <h3 className="sheet-h">2. Choisir le fichier</h3>
      <p className="sheet-lead">
        {gone ? 'Le fichier est rangé dans Téléchargements.' : `Déjà un fichier GPX ou TCX, de Strava ou de la montre ${de(athlete.first)}\u00a0? Commencez ici.`}
      </p>
      <button type="button" className={`btn wide${gone ? '' : ' ghost'}`} onClick={() => input.current?.click()}>
        <Icon name="plus" /> Choisir un ou plusieurs fichiers
      </button>
      {/* Pas de filtre « accept » : l'iPhone grise les fichiers GPX quand il y en a un */}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void importFiles(athlete, files, close);
        }}
      />
      <details className="strava-help">
        <summary>Le lien ne fonctionne pas ?</summary>
        <ol className="steps">
          <li>Ouvrez strava.com dans le navigateur (l’application Strava ne propose pas l’export) et connectez-vous au compte qui a enregistré la course.</li>
          <li>Ouvrez l’activité, touchez le menu « … », puis « Exporter le GPX ».</li>
          <li>Revenez ici et choisissez le fichier, rangé dans Téléchargements.</li>
        </ol>
      </details>
      <p className="kit-note">La trace reste sur ce téléphone : elle n’est envoyée ni au club, ni à personne.</p>
    </SheetLayout>
  );
}

export function openImport(athlete: Athlete) {
  if (getState().demo) return overlay.toast('Quittez la démo pour ajouter une vraie activité', '👋');
  overlay.sheet((close) => <ImportSheet athlete={athlete} close={close} />);
}

export function Activities({ athlete }: { athlete: Athlete }) {
  const list = useActivities(athlete);
  const [all, setAll] = useState(false);
  return (
    <Section
      title="Activités GPS"
      action={
        list.length ? (
          <button type="button" className="section-link with-icon" onClick={() => openImport(athlete)}>
            <Icon name="plus" /> Ajouter
          </button>
        ) : undefined
      }
    >
      {list.length ? (
        <div className="stack tight">
          {(all ? list : list.slice(0, 3)).map((a) => (
            <ActivityCard key={a.id} activity={a} athlete={athlete} />
          ))}
          {!all && list.length > 3 && (
            <button type="button" className="btn secondary wide" onClick={() => setAll(true)}>
              Voir les {list.length} activités
            </button>
          )}
        </div>
      ) : (
        <button type="button" className="card act-empty" onClick={() => openImport(athlete)}>
          <Icon name="stopwatch" />
          <span className="row-body">
            <b>Ajouter une course Strava ou de la montre</b>
            <span>Trace, allure, temps par tronçon et meilleurs efforts, à partir du lien Strava ou du fichier GPX.</span>
          </span>
          <Icon name="chevronRight" className="chev" />
        </button>
      )}
    </Section>
  );
}

export const longDay = (iso: string) => capital(first(fromISO(dayOf(iso)).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })));
