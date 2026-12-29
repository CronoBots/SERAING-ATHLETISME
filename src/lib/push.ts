/**
 * Notifications sur ce téléphone (Web Push), comme dans ESN Compétition. Le téléphone transmet son adresse de
 * notification, une empreinte par athlète suivi, leurs catégories et les types choisis : ni nom, ni e-mail.
 */
import { APP_NAME } from '../club';
import type { Athlete } from './model';
import { type Kind, athleteKey } from './messages';
import { PUSH_API, VAPID_PUBLIC_KEY } from './pushApi';

const ON = 'sa-notifs';
const PREFS = 'sa-notifs-choix';
const SENT = 'sa-notifs-envoye';

export interface PushPrefs {
  results: 'all' | 'podium' | 'none';
  /** Rappel la veille des cross. */
  cross: boolean;
  /** Articles du site du club. */
  club: boolean;
  trainings: 'eve' | 'day' | 'none';
  /** Athlètes suivis sans notification. */
  muted: string[];
  /** Catégories choisies pour les entraînements, en plus de celles des athlètes suivis (enfant sans résultat encore). */
  cats: string[];
}
export type PushState = 'unsupported' | 'inapp' | 'install' | 'denied' | 'off' | 'on';
export type PushDevice = 'ios' | 'android' | 'other';

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* stockage refusé */
  }
};

export function pushPrefs(): PushPrefs {
  let p: Partial<PushPrefs> = {};
  try {
    p = JSON.parse(read(PREFS) ?? '{}');
  } catch {
    /* choix illisibles : valeurs de départ */
  }
  return {
    results: p.results === 'podium' || p.results === 'none' ? p.results : 'all',
    cross: p.cross !== false,
    club: p.club !== false,
    trainings: p.trainings === 'eve' || p.trainings === 'day' ? p.trainings : 'none',
    muted: Array.isArray(p.muted) ? p.muted : [],
    cats: Array.isArray(p.cats) ? p.cats : [],
  };
}
export const kindsOf = (p: PushPrefs): Kind[] => [
  ...(p.results === 'all' ? (['results'] as const) : p.results === 'podium' ? (['podium'] as const) : []),
  ...(p.cross ? (['cross'] as const) : []),
  ...(p.club ? (['club'] as const) : []),
  ...(p.trainings === 'none' ? [] : [`training-${p.trainings}` as const]),
];

export function pushDevice(ua = navigator.userAgent): PushDevice {
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return /android/i.test(ua) ? 'android' : 'other';
}
/** Navigateur intégré à une autre application (lien ouvert depuis WhatsApp, Facebook…). */
const inAppBrowser = () => /; wv\)|FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|LinkedInApp|Line\/|GSA\//.test(navigator.userAgent);
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const permissionGranted = () => 'Notification' in window && Notification.permission === 'granted';

export function pushState(): PushState {
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window) || !window.isSecureContext) {
    if (inAppBrowser()) return 'inapp';
    return pushDevice() === 'ios' && !installed() ? 'install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  return read(ON) === '1' && permissionGranted() ? 'on' : 'off';
}

/** Pourquoi l'interrupteur ne peut pas s'activer ici, et quoi faire. */
export function pushAdvice(state: PushState): string | null {
  const device = pushDevice();
  if (state === 'inapp')
    return `Cette page est ouverte dans une autre application (WhatsApp, Facebook…), qui ne gère pas les notifications. Ouvrez-la dans ${device === 'ios' ? 'Safari' : 'Chrome'}, installez-la sur l’écran d’accueil, puis activez-les ici.`;
  if (state === 'install') return 'Sur iPhone, les notifications ne marchent que dans l’application installée sur l’écran d’accueil (iOS 16.4 ou plus récent). Installez-la, ouvrez-la depuis son icône, puis activez-les ici.';
  if (state === 'unsupported')
    return device === 'ios'
      ? 'Les notifications demandent iOS 16.4 ou plus récent. Mettez l’iPhone à jour, puis activez-les ici.'
      : device === 'android'
        ? 'Ce navigateur ne gère pas les notifications. Ouvrez l’application dans Chrome, puis activez-les ici.'
        : 'Ce navigateur ne gère pas les notifications.';
  if (state === 'denied') return 'Les notifications sont bloquées sur cet appareil. Touchez l’interrupteur pour voir comment les autoriser.';
  return null;
}

/** Étapes pour autoriser les notifications, quand le téléphone n'affiche pas ou plus sa demande. */
export function pushHelpSteps(): { title: string; note?: string }[] {
  const back = { title: 'Revenez dans l’application', note: 'L’activation se termine toute seule.' };
  switch (pushDevice()) {
    case 'ios':
      return [{ title: 'Ouvrez les Réglages de l’iPhone' }, { title: `Notifications, puis ${APP_NAME}` }, { title: 'Activez « Autoriser les notifications »' }, back];
    case 'android':
      return installed()
        ? [
            { title: `Appuyez longuement sur l’icône ${APP_NAME}` },
            { title: 'Touchez « Infos sur l’appli » (ⓘ), puis « Notifications »' },
            { title: 'Activez « Autoriser les notifications »' },
            { title: 'Toujours rien ? Dans Chrome, ouvrez ⋮, Paramètres, Paramètres des sites, Notifications', note: 'Désactivez « Utiliser des messages plus discrets » et autorisez cronobots.github.io.' },
            back,
          ]
        : [{ title: 'Touchez l’icône à gauche de l’adresse, en haut' }, { title: 'Touchez « Autorisations », puis « Notifications »' }, { title: 'Choisissez « Autoriser »' }, back];
    default:
      return [{ title: 'Cliquez sur l’icône à gauche de l’adresse' }, { title: 'Autorisez les notifications' }, back];
  }
}

export class PushError extends Error {
  constructor(
    message: string,
    readonly stage: string,
    readonly detail?: string,
  ) {
    super(message);
  }
}
const detailOf = (e: unknown) => (e instanceof Error ? `${e.name} : ${e.message}` : String(e));
const within = <T,>(p: Promise<T>, ms: number, error: PushError) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(error), ms))]);

async function rpc(name: string, body: Record<string, unknown>) {
  const res = await fetch(`${PUSH_API.url}/${name}`, { method: 'POST', headers: { apikey: PUSH_API.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** Échec d'activation signalé au club : étape, erreur du navigateur, appareil. Aucun nom. */
export function reportPushProblem(stage: string, detail?: string) {
  void rpc('sa_push_report', { p_stage: stage, p_detail: detail ?? null, p_device: `${pushDevice()} · ${installed() ? 'installée' : 'navigateur'} · ${navigator.userAgent}` }).catch(() => {});
}

const keyBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const worker = () => within(navigator.serviceWorker.ready, 15_000, new PushError('L’application n’est pas prête. Fermez-la, rouvrez-la, puis réessayez.', 'service'));

async function subscription(create: boolean): Promise<PushSubscription | null> {
  const { pushManager } = await worker();
  return (await pushManager.getSubscription()) ?? (create ? pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }) : null);
}

/** Envoie l'abonnement s'il a changé, et une fois par jour au moins. */
async function save(sub: PushSubscription, followed: Athlete[], force: boolean) {
  const prefs = pushPrefs();
  const mine = followed.filter((a) => !prefs.muted.includes(a.id));
  const { endpoint, keys } = sub.toJSON();
  const body = {
    p_endpoint: endpoint,
    p_p256dh: keys?.p256dh,
    p_auth: keys?.auth,
    p_athletes: (await Promise.all(mine.map((a) => athleteKey(a.id)))).sort(),
    p_groups: [...new Set([...mine.map((a) => a.cat), ...prefs.cats].filter(Boolean))].sort(),
    p_kinds: kindsOf(prefs),
  };
  const sig = JSON.stringify(body);
  const [last, at] = (read(SENT) ?? '').split('@@');
  if (!force && last === sig && Date.now() - Number(at) < 864e5) return;
  await rpc('sa_push_subscribe', body);
  write(SENT, `${sig}@@${Date.now()}`);
}

/** Active les notifications ; à appeler sur un toucher (le téléphone demande l'autorisation). */
export async function enablePush(followed: Athlete[]): Promise<'on' | 'denied'> {
  const wait = pushDevice() === 'android' ? 8_000 : 30_000;
  const answer = await within(Promise.resolve(Notification.requestPermission()), wait, new PushError('Le téléphone n’a pas affiché sa demande d’autorisation.', 'autorisation-sans-reponse'));
  if (answer === 'denied') return 'denied';
  if (answer !== 'granted') throw new PushError('L’autorisation n’a pas été donnée. Réessayez et touchez « Autoriser ».', 'autorisation-ignoree');
  let sub: PushSubscription | null;
  try {
    sub = await subscription(true);
  } catch (e) {
    if (e instanceof PushError) throw e;
    throw new PushError(
      pushDevice() === 'android'
        ? 'Le téléphone a refusé l’inscription. Vérifiez que Chrome a le droit d’envoyer des notifications (Paramètres du téléphone, Applications, Chrome), puis réessayez.'
        : 'Le navigateur a refusé l’inscription. Réessayez dans un moment.',
      'inscription',
      detailOf(e),
    );
  }
  try {
    await save(sub!, followed, true);
  } catch (e) {
    throw new PushError('L’abonnement n’a pas été enregistré. Vérifiez la connexion internet, puis réessayez.', 'serveur', detailOf(e));
  }
  write(ON, '1');
  const names = followed.filter((a) => !pushPrefs().muted.includes(a.id)).map((a) => a.first);
  // Confirmation sur le téléphone : la preuve que les notifications s'affichent
  await (await worker()).showNotification('Notifications activées', { body: names.length ? `Vous suivez ${names.join(', ')}.` : undefined, icon: './icons/icon-192.png', tag: 'sa-activation' }).catch(() => {});
  return 'on';
}

export async function disablePush() {
  write(ON, null);
  write(SENT, null);
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const sub = await subscription(false).catch(() => null);
  if (!sub) return;
  await rpc('sa_push_unsubscribe', { p_endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Au lancement, et quand les athlètes suivis ou les choix changent. */
export async function refreshPush(followed: Athlete[]) {
  if (pushState() !== 'on') return;
  const sub = await subscription(true);
  if (sub) await save(sub, followed, false);
}
export const savePushPrefs = (p: PushPrefs) => write(PREFS, JSON.stringify(p));
export const clearPushPrefs = () => write(PREFS, null);
/** Athlète qu'on ne suit plus : il ne reste pas muet si on le suit de nouveau. */
export function unmute(id: string) {
  const p = pushPrefs();
  if (p.muted.includes(id)) savePushPrefs({ ...p, muted: p.muted.filter((x) => x !== id) });
}

/** Prévient quand l'autorisation change dans les réglages du téléphone. */
export function watchPermission(cb: () => void): () => void {
  let status: PermissionStatus | null = null;
  let stopped = false;
  const back = () => document.visibilityState === 'visible' && cb();
  document.addEventListener('visibilitychange', back);
  navigator.permissions
    ?.query({ name: 'notifications' })
    .then((s) => {
      if (stopped) return;
      status = s;
      s.onchange = cb;
    })
    .catch(() => {});
  return () => {
    stopped = true;
    if (status) status.onchange = null;
    document.removeEventListener('visibilitychange', back);
  };
}
