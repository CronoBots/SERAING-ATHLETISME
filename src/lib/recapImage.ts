/** Bilan de saison en image (1080 × 1350), dessiné sur le téléphone : rien n'est envoyé. */
import { LETTERING } from '../components/lettering';
import { RUNNER } from '../components/runner';
import { fit } from '../components/Activity';
import { type Activity, type Sample, type Stats, dayOf, flat } from './activity';
import type { Pt } from './courses';
import { dayMonth, distance, ordinal, pace, plural, time } from './format';
import type { Season } from './insights';
import { type Athlete, type Race, catName } from './model';

const [W, H] = [1080, 1350];
const DISPLAY = '"Barlow Condensed", system-ui, sans-serif';
const TEXT = '"Barlow", system-ui, sans-serif';

export async function recapImage(a: Athlete, s: Season): Promise<Blob> {
  await Promise.all([document.fonts?.load(`800 90px ${DISPLAY}`), document.fonts?.load(`600 36px ${TEXT}`)]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d')!;
  const text = (t: string, x: number, y: number, font: string, color = '#fff', max = W - x - 70) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(t, x, y, max);
  };
  g.fillStyle = '#db0000';
  g.fillRect(0, 0, W, H);
  // Le coureur du club, toujours noir
  g.save();
  g.translate(700, 70);
  g.scale(0.5, 0.5);
  g.fillStyle = '#0b0b0c';
  g.fill(new Path2D(RUNNER));
  g.restore();
  g.save();
  g.translate(70, 60);
  g.scale(0.26, 0.26);
  g.fillStyle = '#0b0b0c';
  g.fill(new Path2D(LETTERING));
  g.restore();
  text(`Saison ${s.name}`, 70, 238, `600 36px ${TEXT}`);
  text(a.first, 70, 370, `600 58px ${TEXT}`, '#fff', 600);
  text(a.last.toUpperCase(), 70, 474, `800 112px ${DISPLAY}`, '#fff', W - 140);
  text(catName(a.cat, a.sex), 70, 536, `600 38px ${TEXT}`);
  // Rubalise
  g.save();
  g.beginPath();
  g.rect(0, 590, W, 26);
  g.clip();
  g.fillStyle = '#fff';
  for (let x = -40; x < W; x += 96) {
    g.beginPath();
    g.moveTo(x, 616);
    g.lineTo(x + 18, 590);
    g.lineTo(x + 66, 590);
    g.lineTo(x + 48, 616);
    g.fill();
  }
  g.restore();
  g.fillStyle = '#0b0b0c';
  g.fillRect(0, 616, W, H - 616);
  const cells: [string, string][] = [
    [String(s.comps), s.comps > 1 ? 'compétitions' : 'compétition'],
    s.podiums ? [String(s.podiums), s.podiums > 1 ? 'podiums' : 'podium'] : [(s.metres / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 1 }), 'km en compétition'],
    ...(s.best ? ([[ordinal(s.best.place!, a.sex === 'W'), `meilleure place, sur ${s.best.of}`]] as [string, string][]) : []),
    ...(s.pace ? ([[pace(s.pace.race.time!, s.pace.race.distance!), 'meilleure allure']] as [string, string][]) : []),
  ];
  cells.forEach(([v, l], i) => {
    const x = 70 + (i % 2) * 490;
    const y = 780 + Math.floor(i / 2) * 210;
    text(v, x, y, `800 120px ${DISPLAY}`, '#fff', 440);
    text(l, x, y + 52, `500 34px ${TEXT}`, '#c9c9cf', 440);
  });
  if (s.progress && s.progress.diff > 0) text(`${s.progress.diff} points de progression depuis ${s.progress.from.comp.title}`, 70, 1190, `600 34px ${TEXT}`, '#4fd277', W - 140);
  else if (s.metres && s.podiums) text(`${plural(Math.round(s.metres / 100) / 10, 'kilomètre').replace('.', ',')} en compétition`, 70, 1190, `600 34px ${TEXT}`, '#fff', W - 140);
  text('Résultats : AB Timing · results.abtiming.be', 70, 1284, `500 28px ${TEXT}`, '#a0a0a8');
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/png'));
}

interface Poster {
  title: string;
  sub: string;
  /** Tracé à dessiner ; sans lui, `big` prend la place. */
  points: Pt[] | null;
  big?: [string, string];
  cells: [string, string][];
  source: string;
}
/** Affiche d'une course (1080 × 1350) : le parcours ou la place en grand, puis trois chiffres. */
async function poster(o: Poster): Promise<Blob> {
  await Promise.all([document.fonts?.load(`800 90px ${DISPLAY}`), document.fonts?.load(`600 36px ${TEXT}`)]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d')!;
  const text = (t: string, x: number, y: number, font: string, color = '#fff', max = W - x - 70) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(t, x, y, max);
  };
  g.fillStyle = '#db0000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0b0b0c';
  g.save();
  g.translate(880, 56);
  g.scale(0.21, 0.21);
  g.fill(new Path2D(RUNNER));
  g.restore();
  g.save();
  g.translate(70, 62);
  g.scale(0.24, 0.24);
  g.fill(new Path2D(LETTERING));
  g.restore();
  text(o.title, 70, 290, `800 84px ${DISPLAY}`, '#fff', W - 140);
  text(o.sub, 70, 346, `600 38px ${TEXT}`, '#fff', W - 140);
  if (o.points) {
    // La trace, cernée de noir pour ressortir sur le rouge
    const box = fit(o.points, W - 100, 640, 30);
    g.save();
    g.translate(50, 400 + (640 - box.height) / 2);
    g.lineJoin = g.lineCap = 'round';
    for (const [w, c] of [[24, '#0b0b0c'], [11, '#fff']] as const) {
      g.beginPath();
      for (const [x, y] of box.points) g.lineTo(x, y);
      g.lineWidth = w;
      g.strokeStyle = c;
      g.stroke();
    }
    g.restore();
  } else if (o.big) {
    text(o.big[0], 70, 800, `800 420px ${DISPLAY}`);
    text(o.big[1], 76, 900, `600 58px ${TEXT}`);
  }
  g.fillStyle = '#0b0b0c';
  g.fillRect(0, 1080, W, H - 1080);
  o.cells.forEach(([l, v], i) => {
    const x = 70 + i * 325;
    text(l, x, 1154, `500 32px ${TEXT}`, '#c9c9cf', 290);
    text(v, x, 1240, `800 82px ${DISPLAY}`, '#fff', 295);
  });
  text(o.source, 70, 1310, `500 26px ${TEXT}`, '#a0a0a8');
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/png'));
}


export const activityImage = (a: Athlete, act: Activity, samples: Sample[], s: Stats, race?: Race) =>
  poster({
    title: act.name,
    sub: [a.first, dayMonth(dayOf(act.start)), race && `${ordinal(race.place!, a.sex === 'W')} sur ${race.of}`].filter(Boolean).join(' · '),
    points: flat(samples),
    cells: [
      ['Distance', distance(Math.round(s.distance / 10) * 10)],
      ['Temps', time(race?.time ?? Math.round(s.moving))],
      ['Allure', race?.distance && s.seconds > race.time! * 1.02 ? pace(race.time!, race.distance) : pace(s.pace, 1000)],
    ],
    source: race ? 'Trace GPS · temps officiel AB Timing' : 'Trace GPS',
  });

export function raceImage(a: Athlete, race: Race, points: Pt[] | null) {
  const rank = ordinal(race.place!, a.sex === 'W' && !race.relay);
  return poster({
    title: race.comp.title,
    sub: [a.name, dayMonth(race.comp.date), points && `${rank} sur ${race.of}`].filter(Boolean).join(' · '),
    points,
    big: [rank, `sur ${race.of} · ${race.relay ? race.row.name : race.event.title}`],
    cells: (
      [
        ['Distance', race.distance ? distance(race.distance) : ''],
        ['Temps', race.time != null ? time(race.time) : ''],
        ['Allure', race.distance && race.time ? pace(race.time, race.distance) : ''],
      ] as [string, string][]
    ).filter(([, v]) => v),
    source: 'Résultats : AB Timing · results.abtiming.be',
  });
}

/** Feuille de partage du téléphone, sinon téléchargement. */
export async function shareImage(blob: Blob, name: string) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
