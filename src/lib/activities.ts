/** Activités GPS des athlètes suivis : gardées sur ce téléphone seulement, jamais envoyées. */
import { useMemo, useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { type Activity, type Sample, matchRace, onClock } from './activity';
import { courseOf, evenly, rounded } from './courses';
import { soloOf } from './insights';
import type { Athlete } from './model';

const KEY = 'sa-activites';
const listeners = new Set<() => void>();
let cache: Activity[] | null = null;

function read(): Activity[] {
  if (!cache)
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      cache = Array.isArray(v) ? v : [];
    } catch {
      cache = [];
    }
  return cache;
}
/** Lève une erreur quand la mémoire du téléphone est pleine. */
function write(list: Activity[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  cache = list;
  listeners.forEach((l) => l());
}
/** Relu avant chaque changement : une autre fenêtre ouverte a pu ajouter une trace. */
const fresh = () => {
  cache = null;
  return read();
};
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    cache = null;
    listeners.forEach((l) => l());
  });
/** Le même fichier ajouté deux fois remplace la trace et garde le nom choisi. */
export const addActivity = (a: Activity) => {
  const twin = (x: Activity) => x.athlete === a.athlete && x.start === a.start;
  const list = fresh();
  write([{ ...a, name: list.find(twin)?.name ?? a.name }, ...list.filter((x) => !twin(x))]);
};
/** La même trace peut exister chez deux enfants, avec le même identifiant : l'athlète compte aussi. */
const same = (a: Activity) => (x: Activity) => x.athlete === a.athlete && x.id === a.id;
export const renameActivity = (a: Activity, name: string) => write(fresh().map((x) => (same(a)(x) ? { ...x, name } : x)));
export const removeActivity = (a: Activity) => write(fresh().filter((x) => !same(a)(x)));
/** Autre athlète qui a déjà une trace partie à la même seconde. */
export const twinOf = (athlete: string, start: string) => read().find((x) => x.start === start && x.athlete !== athlete)?.athlete;
export const hasActivities = () => read().length > 0;
export function clearActivities() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* stockage refusé */
  }
  cache = [];
  listeners.forEach((l) => l());
}

/** Démonstration : une trace inventée, au temps officiel de la dernière course. */
function demoActivity(a: Athlete): Activity[] {
  const race = soloOf(a)[0];
  if (!race?.time || !race.distance) return [];
  const pts = evenly(rounded(courseOf('', null).points), 8000);
  // La boucle dessinée mesure environ 800 pixels : mise à la distance de la course
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const k = race.distance / len / 111195;
  const T = Math.round(race.time);
  // Départ rapide, creux au milieu, sprint à l'arrivée
  const speed = (x: number) => 1 + 0.16 * Math.exp(-x * 14) - 0.07 * Math.sin(Math.PI * x) + 0.15 * Math.exp(-(1 - x) * 12) + 0.03 * Math.sin(x * 40);
  const sum = Array.from({ length: T }, (_, i) => speed(i / T)).reduce((s, v) => s + v, 0);
  let done = 0;
  const samples: Sample[] = [];
  for (let t = 0; t <= T; t++) {
    const x = t / T;
    const p = pts[Math.min(8000, Math.round(done * 8000))];
    samples.push([t, 50 - p[1] * k, 5 + (p[0] * k) / Math.cos((50 * Math.PI) / 180), 200 + 7 * Math.sin(x * 9) + 4 * Math.sin(x * 23), Math.round(196 - 62 * Math.exp(-x * 9) + 5 * x)]);
    done += speed(x) / sum;
  }
  return [{ id: `demo-${a.id}`, athlete: a.id, name: race.comp.title, start: new Date(`${race.comp.date}T13:00:00`).toISOString(), samples }];
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
/** Activités d'un athlète, la plus récente d'abord. */
export function useActivities(athlete?: Athlete): Activity[] {
  const { demo } = useStore();
  const all = useSyncExternalStore(subscribe, read);
  return useMemo(() => {
    if (!athlete) return [];
    if (demo) return demoActivity(athlete);
    return all.filter((x) => x.athlete === athlete.id).sort((a, b) => b.start.localeCompare(a.start));
  }, [all, athlete, demo]);
}
/** Trace GPS de l'athlète pour une de ses courses, calée sur le temps officiel. */
export function useTrackOf(athlete: Athlete | undefined, raceKey: string | undefined): Sample[] | null {
  const list = useActivities(athlete);
  return useMemo(() => {
    for (const a of list) {
      const m = matchRace(a, athlete!.races);
      if (m && m.race.key === raceKey) return onClock(m.samples, m.race.time!);
    }
    return null;
  }, [list, athlete, raceKey]);
}
