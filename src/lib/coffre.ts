/**
 * Fichiers chiffrés du club (public/data/*.bin) : ils contiennent des noms d'enfants et le site est public.
 *
 * Deux clés, pour que le robot n'ait aucun secret à garder :
 *  - la clé PUBLIQUE (coffre.json) chiffre : le robot publie de nouveaux résultats sans pouvoir relire les anciens ;
 *  - la clé PRIVÉE déchiffre : elle est elle-même chiffrée dans coffre.json avec la clé du club, que les familles
 *    reçoivent dans le lien d'invitation. La clé du club n'est jamais dans le dépôt.
 *
 * Fichier .bin : [taille de la clé enveloppée, 2 octets][clé AES enveloppée RSA-OAEP][iv, 12 octets][AES-GCM(gzip(JSON))]
 * Même code dans le navigateur et dans les scripts Node (WebCrypto).
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';

export interface Coffre {
  v: 1;
  kdf: 'PBKDF2-SHA-256';
  iterations: number;
  salt: string;
  iv: string;
  privateKey: string;
  publicKey: string;
}

const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' } as const;
export const ITERATIONS = 310_000;
type Bytes = Uint8Array<ArrayBuffer>;

export const toB64 = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
export const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** « ser-abcd efgh… » → « SERABCDEFGH… » : espaces, tirets et minuscules sans importance. */
export const normalizeKey = (key: string) => key.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Sans 0/O, 1/I/L : une clé dictée ou recopiée ne se trompe pas de caractère. 16 caractères = 79 bits. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newClubKey(): string {
  const out: string[] = [];
  while (out.length < 16) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < 248) out.push(ALPHABET[b % 31]); // 248 = 8 × 31 : tirage sans biais
  }
  return `SER-${out.join('').replace(/(.{4})(?!$)/g, '$1-')}`;
}

async function wrappingKey(clubKey: string, salt: Bytes, iterations: number, usage: KeyUsage) {
  const base = await crypto.subtle.importKey('raw', strToU8(normalizeKey(clubKey)) as Bytes, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

/** Range une clé privée (PKCS8) sous une clé du club. */
async function lock(clubKey: string, pkcs8: Bytes, publicKey: string): Promise<Coffre> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await wrappingKey(clubKey, salt, ITERATIONS, 'encrypt');
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, pkcs8));
  return { v: 1, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toB64(salt), iv: toB64(iv), privateKey: toB64(data), publicKey };
}

export async function createCoffre(clubKey: string): Promise<Coffre> {
  const pair = await crypto.subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  return lock(clubKey, pkcs8, toB64(spki));
}

/** Ouvre la clé privée avec la clé du club ; échoue (exception) si la clé est fausse. */
export async function openCoffre(coffre: Coffre, clubKey: string): Promise<CryptoKey> {
  const k = await wrappingKey(clubKey, fromB64(coffre.salt), coffre.iterations, 'decrypt');
  const pkcs8 = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(coffre.iv) }, k, fromB64(coffre.privateKey));
  return crypto.subtle.importKey('pkcs8', pkcs8, RSA, false, ['decrypt']);
}

export const publicKeyOf = (coffre: Coffre) => crypto.subtle.importKey('spki', fromB64(coffre.publicKey), RSA, false, ['encrypt']);

export async function seal(publicKey: CryptoKey, value: unknown): Promise<Uint8Array> {
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const wrapped = new Uint8Array(await crypto.subtle.encrypt(RSA, publicKey, await crypto.subtle.exportKey('raw', aes)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, gzipSync(strToU8(JSON.stringify(value)), { mtime: 0 }) as Bytes));
  const out = new Uint8Array(2 + wrapped.length + 12 + data.length);
  out.set([wrapped.length >> 8, wrapped.length & 255]);
  out.set(wrapped, 2);
  out.set(iv, 2 + wrapped.length);
  out.set(data, 14 + wrapped.length);
  return out;
}

export async function unseal<T>(privateKey: CryptoKey, file: Bytes): Promise<T> {
  const n = (file[0] << 8) | file[1];
  const raw = await crypto.subtle.decrypt(RSA, privateKey, file.slice(2, 2 + n));
  const aes = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(2 + n, 14 + n) }, aes, file.slice(14 + n));
  return JSON.parse(strFromU8(gunzipSync(new Uint8Array(data)))) as T;
}
