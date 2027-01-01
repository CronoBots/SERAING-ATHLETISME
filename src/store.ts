import { useSyncExternalStore } from 'react';
import type { ClubInfo, ClubRecord, Comp, CompInfo, Index, NewsItem } from './types.ts';
import { type Coffre, normalizeKey, openCoffre, unseal } from './lib/coffre.ts';
import { type Athlete, buildAthletes, tidy } from './lib/model.ts';
import { demoData } from './lib/demo.ts';
import { todayISO } from './lib/format.ts';
import { clearActivities } from './lib/activities.ts';
import { clearKept } from './lib/kept.ts';
import { clearPhotos } from './lib/photo.ts';
import { clearPushPrefs, disablePush, unmute } from './lib/push.ts';

/**
 * État de l'application. Rien n'est envoyé : les fichiers publiés par le robot sont lus, déchiffrés sur le téléphone
 * avec la clé du lien d'invitation, et gardés chiffrés par le service worker pour le mode hors connexion.
 */
export type Status = 'loading' | 'locked' | 'wrong-key' | 'offline' | 'ready';
export interface State {
  status: Status;
  demo: boolean;
  index: Index | null;
  comps: Map<string, Comp>;
  athletes: Athlete[];
  records: ClubRecord[];
  club: ClubInfo | null;
  news: NewsItem[];
  follow: string[];
  /** Athlète choisi dans l'onglet Athlète. */
  selected: string | null;
  refreshing: boolean;
  /** Certains fichiers n'ont pas pu être lus (réseau). */
  partial: boolean;
}

const KEY = 'sa-cle';
const FOLLOW = 'sa-suivis';
const SEEN = 'sa-vus';
const local = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* stockage refusé : valable jusqu'à la fermeture */
    }
  },
};
const list = (raw: string | null): string[] => {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

let state: State = {
  status: 'loading',
  demo: false,
  index: null,
  comps: new Map(),
  athletes: [],
  records: [],
  club: null,
  news: [],
  follow: list(local.get(FOLLOW)),
  selected: null,
  refreshing: false,
  partial: false,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
// Athlètes suivis changés dans une autre fenêtre de l'application
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === FOLLOW && !state.demo) set({ follow: list(e.newValue) });
  });
export const getState = () => state;
export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

/* ------------------------------------------------------------------ Clé du club */

/** Clé dans une adresse (…/#/?cle=… ou …/?cle=…) ou dans un texte collé. */
export function keyFrom(text: string): string | null {
  const t = text.trim();
  const m = /[?&]cle=([^&#\s]+)/.exec(t);
  let v = m?.[1] ?? /\bSER(?:[-\s]?[A-Z0-9]{4}){4}\b/i.exec(t)?.[0] ?? '';
  try {
    v = decodeURIComponent(v);
  } catch {
    /* texte non encodé */
  }
  return normalizeKey(v).length === 19 ? v : null;
}
let clubKey = local.get(KEY);
let privateKey: CryptoKey | null = null;

/** Lien d'invitation : la clé est après le « # », donc jamais envoyée au serveur. */
export const inviteUrl = () => `${location.origin}${location.pathname}#/?cle=${encodeURIComponent(clubKey ?? '')}`;
export const appUrl = () => `${location.origin}${location.pathname}`;

/* ------------------------------------------------------------------ Lecture */

const file = (name: string) => new URL(`./data/${name}`, document.baseURI).href;
/** Réseau lent ou coupé pendant cette lecture : le service worker a rendu une copie. */
let copied = false;
/** Augmenté quand l'accès est retiré : une lecture en cours s'arrête sans rien réafficher. */
let session = 0;
/** Ouverture : lecture des copies gardées par le service worker, sans attendre le réseau. */
let fromCopies = false;
async function fetchOk(name: string): Promise<Response> {
  if (fromCopies) {
    const copy = await caches.match(file(name), { ignoreSearch: true, ignoreVary: true });
    if (!copy) throw new Error(`${name} : pas de copie`);
    return copy;
  }
  const res = await fetch(file(name), { cache: 'no-cache', signal: AbortSignal.timeout?.(25_000) });
  if (!res.ok) throw new Error(`${name} : ${res.status}`);
  if (res.headers.get('x-copie')) copied = true;
  return res;
}
const json = async <T>(name: string): Promise<T> => (await fetchOk(name)).json() as Promise<T>;
const secret = async <T>(name: string): Promise<T> => unseal<T>(privateKey!, new Uint8Array(await (await fetchOk(name)).arrayBuffer()));

let recordsHash = '';
/** Jour du dernier calcul des athlètes : leur catégorie en dépend. */
let builtOn = '';

async function open(): Promise<'ok' | 'wrong-key' | 'locked'> {
  if (privateKey) return 'ok';
  if (!clubKey) return 'locked';
  const coffre = await json<Coffre>('coffre.json');
  try {
    privateKey = await openCoffre(coffre, clubKey);
    return 'ok';
  } catch {
    return 'wrong-key';
  }
}

export interface NewResult {
  athlete: Athlete;
  comp: CompInfo;
}

/** Nouveaux résultats des athlètes suivis depuis la dernière lecture sur ce téléphone. */
function freshResults(): NewResult[] {
  const now = state.athletes.filter((a) => state.follow.includes(a.id)).flatMap((a) => a.races.filter((r) => r.place != null).map((r) => ({ id: `${a.id}@${r.comp.id}`, athlete: a, comp: r.comp })));
  const before = local.get(SEEN);
  const seen = new Set(list(before));
  // Un résultat vu le reste, même si son fichier manque à cette lecture : il n'est pas annoncé deux fois
  local.set(SEEN, JSON.stringify([...new Set([...seen, ...now.map((x) => x.id)])]));
  if (before == null) return [];
  return now.filter((x) => !seen.has(x.id));
}

let running: Promise<NewResult[]> | null = null;
/** Lit ce qui a changé. Renvoie les nouveaux résultats des athlètes suivis. */
export function refresh(): Promise<NewResult[]> {
  if (state.demo) return Promise.resolve([]);
  running ??= load().finally(() => {
    running = null;
    set({ refreshing: false });
  });
  return running;
}

/** À l'ouverture : affiche aussitôt ce que le téléphone a déjà. Faux s'il manque quelque chose ; `refresh` suit dans tous les cas. */
export async function openCopies(): Promise<boolean> {
  if (state.demo || running || !clubKey || typeof caches === 'undefined') return false;
  fromCopies = true;
  running = load().finally(() => {
    running = null;
    fromCopies = false;
  });
  await running.catch(() => {});
  return state.status === 'ready';
}

/** Infos publiques du club : affichées même si les résultats ne peuvent pas être lus. */
async function publicInfo() {
  const [club, news] = await Promise.allSettled([json<ClubInfo>('club.json'), json<NewsItem[]>('news.json')]);
  if (club.status === 'fulfilled') set({ club: club.value });
  if (news.status === 'fulfilled') set({ news: news.value });
}

async function load(): Promise<NewResult[]> {
  set({ refreshing: true });
  copied = false;
  const mine = session;
  let access: Awaited<ReturnType<typeof open>>;
  let index: Index;
  try {
    [access, index] = await Promise.all([open(), json<Index>('index.json'), publicInfo()]);
  } catch {
    if (mine !== session || fromCopies) return [];
    if (state.status !== 'ready') set({ status: 'offline' });
    else set({ partial: true });
    return [];
  }
  if (state.demo || mine !== session) return [];
  if (access !== 'ok') {
    if (fromCopies) return [];
    set({ status: access });
    return [];
  }
  const old = new Map(state.index?.comps.map((c) => [c.id, c.revision]));
  const comps = new Map(state.comps);
  const missed = new Set<string>();
  let changed = false;
  await Promise.all(
    index.comps
      .filter((c) => c.club && (!comps.has(c.id) || old.get(c.id) !== c.revision))
      .map((c) =>
        secret<Comp>(`c/${c.id}.bin`).then(
          (comp) => {
            comps.set(c.id, tidy(comp));
            changed = true;
          },
          () => missed.add(c.id),
        ),
      ),
  );
  let records = state.records;
  // Réseau lent : une ancienne copie peut accompagner un index récent, elle garde alors son propre numéro
  for (const c of index.comps) if (comps.has(c.id) && !missed.has(c.id) && comps.get(c.id)!.revision < c.revision) missed.add(c.id);
  let failed = missed.size > 0;
  if (index.hashes.records !== recordsHash || !records.length)
    try {
      records = await secret<ClubRecord[]>('records.bin');
      recordsHash = index.hashes.records;
    } catch {
      failed = true;
    }
  // Un fichier manqué garde son ancien numéro : il sera relu au prochain passage
  const kept = missed.size ? { ...index, comps: index.comps.map((c) => (missed.has(c.id) ? { ...c, revision: -1 } : c)) } : index;
  // Démonstration ouverte pendant la lecture : elle garde l'écran
  if (state.demo || mine !== session) return [];
  // Copies incomplètes : le réseau répondra mieux
  if (fromCopies && missed.size) return [];
  // Rien de nouveau : mêmes objets, pour que les écrans ne recalculent pas tout (chaque minute, un jour de cross)
  const day = todayISO();
  const same = !changed && builtOn === day && state.athletes.length > 0 && JSON.stringify(state.index?.comps) === JSON.stringify(kept.comps);
  builtOn = day;
  set(
    same
      ? { status: 'ready', index: { ...kept, comps: state.index!.comps }, records, partial: failed || copied }
      : { status: 'ready', index: kept, comps, records, partial: failed || copied, athletes: athletesOf(kept, comps) },
  );
  return fromCopies ? [] : freshResults();
}

const athletesOf = (index: Index, comps: Map<string, Comp>) =>
  buildAthletes(index.comps.flatMap((info) => (comps.has(info.id) ? [{ info, comp: comps.get(info.id)! }] : [])));

/* ------------------------------------------------------------------ Actions */

/** Ouvre l'application avec un lien d'invitation ou une clé ; faux si le texte n'en contient pas. */
export async function openWith(text: string): Promise<boolean> {
  const k = keyFrom(text);
  if (!k) return false;
  // Une lecture en cours finit avec l'ancienne clé avant d'en changer
  await running;
  const before = clubKey;
  clubKey = k;
  privateKey = null;
  set({ status: 'loading', demo: false });
  await refresh();
  if (state.status === 'wrong-key' || (before && before !== k && state.status !== 'ready')) {
    // Mauvais lien, ou lien impossible à vérifier, sur un téléphone déjà en service : l'ancienne clé reprend
    clubKey = before;
    privateKey = null;
    if (before && before !== k) await refresh();
    return false;
  }
  local.set(KEY, k);
  return true;
}

export function toggleFollow(id: string): boolean {
  const on = !state.follow.includes(id);
  const follow = on ? [...state.follow, id] : state.follow.filter((x) => x !== id);
  if (!state.demo) {
    local.set(FOLLOW, JSON.stringify(follow));
    if (!on) unmute(id);
    // Le navigateur est prié de ne pas effacer ces choix quand la place manque
    else void navigator.storage?.persist?.().catch(() => {});
  }
  set({ follow });
  // Résultats déjà publiés d'un athlète qu'on commence à suivre : pas annoncés comme nouveaux
  if (!state.demo) freshResults();
  return on;
}
export const select = (id: string) => set({ selected: id });

export function startDemo() {
  const d = demoData();
  const athletes = athletesOf(d.index, d.comps);
  const pick = athletes.filter((a) => a.cat === 'MIN').slice(0, 2);
  set({ demo: true, status: 'ready', ...d, athletes, follow: pick.map((a) => a.id), selected: null, news: state.news });
  // Calendrier, horaires et nouvelles du club : publics, les mêmes que dans l'application ouverte
  if (!state.club) void publicInfo();
}
export function stopDemo() {
  set({ demo: false, status: 'loading', index: null, comps: new Map(), athletes: [], records: [], follow: list(local.get(FOLLOW)), selected: null });
  void refresh();
}
/** Retire la clé et les athlètes suivis de ce téléphone. */
export function forget() {
  session++;
  void disablePush();
  clearPushPrefs();
  clearPhotos();
  clearActivities();
  clearKept();
  for (const k of [KEY, FOLLOW, SEEN]) local.set(k, null);
  clubKey = null;
  privateKey = null;
  recordsHash = '';
  set({ status: 'locked', index: null, comps: new Map(), athletes: [], records: [], follow: [], selected: null });
}

/** Jour de compétition au calendrier : l'application relit les résultats chaque minute. */
export const isRaceDay = () => {
  const today = todayISO();
  return !!state.index?.comps.some((c) => c.date === today) || !!state.club?.calendar.some((e) => e.kind === 'cross' && e.start <= today && (e.end ?? e.start) >= today);
};

/** Athlètes suivis, dans l'ordre où ils ont été choisis. */
export const followed = (s: State) => s.follow.map((id) => s.athletes.find((a) => a.id === id)).filter((a): a is Athlete => !!a);
