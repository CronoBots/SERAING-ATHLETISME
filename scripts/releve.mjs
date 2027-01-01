/**
 * Robot : relève les résultats publics d'AB Timing et les infos du site du club, puis écrit public/data/.
 *
 *   npm run releve              compétitions récentes, seulement si AB Timing annonce du nouveau
 *   npm run releve -- --tout    relit et rechiffre toutes les compétitions
 *   npm run releve -- --club    en plus : records et derniers articles du site du club
 *   --prevenir[=auto|=veille]   prépare les notifications (workflow) ; avec les rappels selon l'heure, ou ceux du lendemain
 *
 * AB Timing : une requête toutes les 10 secondes au plus (Crawl-delay de son robots.txt). La première demande
 * seulement le numéro de version du site : sans nouveauté, le robot s'arrête là.
 * Une compétition n'est gardée en détail que si un athlète du club y court ; elle est chiffrée (noms d'enfants).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { publicKeyOf, seal } from '../src/lib/coffre.ts';
import { clock, isNight, newsMessages, reminderMoment, reminders, resultMessages } from '../src/lib/messages.ts';
import { countsOf, parseCompetition, parseIndex, poorer } from './abtiming.mjs';
import { prepare } from './prevenir.mjs';
import { RECORDS, SITE, parseFeed, parseRecords } from './siteclub.mjs';

const CLUB = 'SER';
const BASE = 'https://results.abtiming.be/public';
const DATA = new URL('../public/data/', import.meta.url);
const all = process.argv.includes('--tout');
const club = all || process.argv.includes('--club');
const notify = process.argv.find((a) => a.startsWith('--prevenir'));
const messages = [];
const brussels = (days = 0) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Brussels' }).format(Date.now() + days * 864e5);
/** Au-delà, une compétition n'est relue qu'avec --club ou --tout (corrections tardives). */
const RECENT_DAYS = 14;

const read = (name, fallback) => (existsSync(new URL(name, DATA)) ? JSON.parse(readFileSync(new URL(name, DATA), 'utf8')) : fallback);
const write = (name, value) => writeFileSync(new URL(name, DATA), `${JSON.stringify(value, null, 1)}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let last = 0;
async function get(url, gap) {
  await wait(Math.max(0, last + gap - Date.now()));
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'SeraingAthletisme-app/1.0' }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    throw new Error(`${url} : ${e.message}`);
  } finally {
    last = Date.now();
  }
}
const ab = (path) => get(`${BASE}/${path}`, 10_000);

const coffre = read('coffre.json');
if (!coffre) throw new Error('public/data/coffre.json absent : node scripts/coffre.mjs creer');
const publicKey = await publicKeyOf(coffre);
mkdirSync(new URL('c/', DATA), { recursive: true });
const index = read('index.json', { source: BASE, revision: 0, updated: '', comps: [], hashes: {} });
/** Avant ce passage : repris si les notifications n'ont pas pu être préparées. */
const before = structuredClone(index);

async function results() {
  const site = JSON.parse(await ab('api/list-status.php'));
  if (!Number.isInteger(site.revision)) throw new Error('AB Timing : numéro de version illisible, la page a peut-être changé de forme.');
  if (!club && site.revision === index.revision) return console.log('AB Timing : rien de nouveau.');
  const known = new Map(index.comps.map((c) => [c.id, c]));
  const since = new Date(Date.now() - RECENT_DAYS * 864e5).toISOString().slice(0, 10);
  const listed = parseIndex(await ab('index.php'));
  if (!listed.length) throw new Error('AB Timing : liste vide, la page a peut-être changé de forme.');
  let failed = false;
  for (const c of listed) {
    const old = known.get(c.id);
    const entry = { ...old, ...c };
    known.set(c.id, entry);
    if (old && !club && c.date < since) continue;
    try {
      if (old && !all) {
        const s = JSON.parse(await ab(`api/status.php?id=${c.id}`));
        if (!Number.isInteger(s.revision)) throw new Error('numéro de version illisible');
        if (s.revision === old.revision) continue;
      }
      const comp = parseCompetition(await ab(`competition.php?id=${c.id}`));
      const rows = comp.events.flatMap((e) => e.rows);
      const counts = countsOf(comp, CLUB);
      const { ours } = counts;
      // Une page illisible ne remplace jamais des résultats déjà publiés
      if (old?.club && !ours) throw new Error('plus aucun athlète du club dans la page');
      if (!all && old?.club && poorer(counts, old.counts)) throw new Error(`page incomplète (${JSON.stringify(counts)}, avant ${JSON.stringify(old.counts)}) : npm run releve -- --tout si c'est voulu`);
      // Annoncée sans résultat, ou page mal lue : sans numéro de version, elle sera relue au prochain changement
      entry.revision = rows.length ? comp.revision : undefined;
      if (ours) entry.counts = counts;
      entry.events = comp.events.length;
      entry.results = rows.some((r) => r.pos != null);
      entry.official = comp.events.length > 0 && comp.events.every((e) => e.status === 'official');
      entry.club = ours > 0;
      // Résultats de plus de deux jours : corrections, pas des nouvelles
      if (ours && c.date >= brussels(-2)) messages.push(...(await resultMessages(entry, comp)));
      if (ours) writeFileSync(new URL(`c/${c.id}.bin`, DATA), await seal(publicKey, comp));
      console.log(`${c.date} ${c.title} : ${rows.length} lignes, ${ours} du club`);
    } catch (e) {
      failed = true;
      if (old) known.set(c.id, old);
      else known.delete(c.id);
      console.error(`${c.title} : ${e.message}`);
    }
  }
  index.comps = [...known.values()].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  // En cas d'échec, l'ancienne version est gardée : le prochain passage réessaie
  if (!failed) index.revision = site.revision;
  else process.exitCode = 1;
  index.updated = site.updated_at;
}

async function clubSite() {
  const news = parseFeed(await get(`${SITE}/blog-feed.xml`, 2000));
  if (news.length) write('news.json', news);
  messages.push(...newsMessages(news, brussels()));
  const records = [];
  for (const [sex, url] of Object.entries(RECORDS)) {
    const list = parseRecords(await get(url, 2000), sex);
    if (list.length < 100) throw new Error(`Records du club : ${list.length} lignes seulement, la page a peut-être changé de forme.`);
    records.push(...list);
  }
  // Le chiffrement change à chaque fois : le fichier n'est réécrit que si les records ont changé
  const hash = createHash('sha256').update(JSON.stringify(records)).digest('hex').slice(0, 16);
  if (all || index.hashes.records !== hash) {
    writeFileSync(new URL('records.bin', DATA), await seal(publicKey, records));
    index.hashes.records = hash;
    console.log(`Records du club : ${records.length}`);
  }
}

// Les deux sources sont indépendantes : une panne de l'une n'empêche pas l'autre
for (const step of club ? [results, clubSite] : [results]) {
  try {
    await step();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
write('index.json', index);

/** Accès aux notifications en panne : les résultats annonçables seront relus au prochain passage, donc annoncés. */
function retryLater() {
  const ids = new Set(messages.flatMap((m) => (m.comp ? [m.comp.id] : [])));
  if (!ids.size) return;
  const old = new Map(before.comps.map((c) => [c.id, c.revision]));
  for (const c of index.comps) if (ids.has(c.id)) c.revision = old.get(c.id) === c.revision ? undefined : old.get(c.id);
  index.revision = before.revision === index.revision ? 0 : before.revision;
  write('index.json', index);
}

if (notify)
  try {
    const asked = notify.split('=')[1];
    const when = asked === 'auto' ? reminderMoment(new Date()) : asked;
    if (when) messages.push(...reminders(read('club.json'), brussels(when === 'veille' ? 1 : 0), when, clock(new Date())));
    if (asked === 'auto' && isNight(new Date())) retryLater();
    else await prepare(messages);
  } catch (e) {
    retryLater();
    console.error(e.message);
    process.exitCode = 1;
  }
