/**
 * Robot des notifications. La relève prépare les messages (chiffrés : le fichier passe d'une étape à l'autre du
 * workflow, dans un dépôt public) ; ils partent une fois le site publié, pour que l'application montre déjà le résultat.
 *
 *   node scripts/prevenir.mjs verifier   contrôle l'accès à la base, n'envoie rien
 *   node scripts/prevenir.mjs envoyer    envoie envoi.bin
 *   node scripts/prevenir.mjs essai CODE   notification d'essai vers un seul téléphone (CODE : 8 premiers caractères du
 *                                        md5 de son adresse de notification)
 *
 * Aucun secret : GitHub signe un jeton d'identité pour ce workflow, vérifié par la fonction sa-robot. Les journaux
 * d'Actions sont publics : jamais un nom ni un texte de message.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as webpush from 'web-push';
import { messagesFor } from '../src/lib/messages.ts';
import { ROBOT_URL } from '../src/lib/pushApi.ts';

const FILE = 'envoi.bin';
let token;
async function robot(action, body = {}) {
  if (!token) {
    const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: bearer } = process.env;
    if (!url) throw new Error('jeton d’identité GitHub absent (hors du workflow)');
    const res = await fetch(`${url}&audience=seraing-athletisme`, { headers: { Authorization: `Bearer ${bearer}` } });
    token = (await res.json()).value;
  }
  const res = await fetch(ROBOT_URL, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`base des notifications : HTTP ${res.status} (${action})`);
  return res.json();
}

export const lock = (cipher, value) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', Buffer.from(cipher, 'base64url'), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
};
export const unlock = (cipher, file) => {
  const d = createDecipheriv('aes-256-gcm', Buffer.from(cipher, 'base64url'), file.subarray(0, 12));
  d.setAuthTag(file.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(file.subarray(28)), d.final()]));
};

/** Met les messages de côté pour l'étape d'envoi ; rien à faire si aucun téléphone n'est concerné. */
export async function prepare(messages) {
  if (!messages.length) return;
  const { cipher, subs } = await robot('acces');
  if (!subs.some((s) => messagesFor(s, messages).length)) return console.log('Notifications : aucun téléphone concerné.');
  writeFileSync(FILE, lock(cipher, messages));
  console.log(`Notifications : ${messages.length} message(s) préparé(s).`);
}

/** Trois essais en cas de panne passagère (réseau, 429, 5xx) : un message réservé et non parti serait perdu. */
export async function patient(send, pause = 4000) {
  for (let n = 1; ; n++)
    try {
      return await send();
    } catch (e) {
      if (n === 3 || (e.statusCode && e.statusCode !== 429 && e.statusCode < 500)) throw e;
      await new Promise((r) => setTimeout(r, n * pause));
    }
}

const hash = (id) => createHash('sha256').update(id).digest('hex').slice(0, 40);

/** Essai vers un seul téléphone : jamais vers toutes les familles. */
async function trial(code) {
  const { publicKey, privateKey, subs } = await robot('acces');
  const target = subs.filter((s) => /^[0-9a-f]{8}$/.test(code ?? '') && createHash('md5').update(s.endpoint).digest('hex').startsWith(code));
  if (target.length !== 1) throw new Error('aucun téléphone abonné avec ce code');
  const [s] = target;
  webpush.setVapidDetails('https://cronobots.github.io/SERAING-ATHLETISME/', publicKey, privateKey);
  const payload = JSON.stringify({ title: 'Notification d’essai', body: 'Tout fonctionne : les prochains résultats arriveront ici.', url: './', tag: 'essai' });
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high', timeout: 15_000 });
  } catch (e) {
    // L'erreur complète contient l'adresse du téléphone : seul le code est écrit
    throw new Error(`envoi refusé (${e.statusCode ?? e.code ?? 'réseau'})`);
  }
  console.log('Notifications : essai accepté par le service du téléphone.');
}

async function send() {
  if (!existsSync(FILE)) return console.log('Notifications : rien à envoyer.');
  const { cipher, publicKey, privateKey, subs } = await patient(() => robot('acces'));
  const all = unlock(cipher, readFileSync(FILE));
  // Déjà envoyés à un passage précédent : écartés
  const fresh = new Set();
  for (let i = 0; i < all.length; i += 2000) for (const k of (await robot('reserver', { keys: all.slice(i, i + 2000).map((m) => hash(m.id)) })).fresh) fresh.add(k);
  const messages = all.filter((m) => fresh.has(hash(m.id)));
  webpush.setVapidDetails('https://cronobots.github.io/SERAING-ATHLETISME/', publicKey, privateKey);
  let sent = 0;
  let refused = 0;
  const one = async (s) => {
    for (const m of messagesFor(s, messages)) {
      const payload = JSON.stringify({ title: m.title, body: m.body, url: m.url, tag: hash(m.id).slice(0, 16) });
      try {
        await patient(() => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: 'high', timeout: 15_000 }));
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          await robot('retirer', { endpoint: s.endpoint }).catch(() => {});
          return;
        }
        refused++;
        console.warn(`Envoi refusé (${e.statusCode ?? e.code ?? 'réseau'})`);
      }
    }
  };
  for (let i = 0; i < subs.length; i += 10) await Promise.all(subs.slice(i, i + 10).map(one));
  console.log(`Notifications : ${messages.length} nouveau(x) message(s), ${sent} envoi(s), ${refused} refus.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'verifier') {
    const { subs, publicKey } = await robot('acces');
    const { VAPID_PUBLIC_KEY } = await import('../src/lib/pushApi.ts');
    if (publicKey !== VAPID_PUBLIC_KEY) throw new Error('la clé publique de src/lib/pushApi.ts n’est pas celle de la base');
    console.log(`Notifications : accès au serveur vérifié, ${subs.length} téléphone(s) abonné(s).`);
  } else if (process.argv[2] === 'essai') await trial(process.argv[3]);
  else await send();
}
