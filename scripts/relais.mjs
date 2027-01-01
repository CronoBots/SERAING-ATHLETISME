/**
 * Relais des jours de cross. Le planificateur de GitHub saute ou retarde de plusieurs heures la plupart des passages :
 * il suffit qu'il lance ce relais une fois la veille. Le relais reste ensuite actif et se relance lui-même jusqu'au soir
 * du cross. Il ne lit ni n'écrit aucun résultat : il lance site.yml au bon moment.
 *
 *   veille, 19 h – 22 h     rappel du lendemain
 *   jour du cross, dès 9 h  relève, dès qu'AB Timing annonce du nouveau (une requête toutes les 10 minutes)
 *
 *   node scripts/relais.mjs         relais
 *   node scripts/relais.mjs essai   un seul passage de site.yml, pour contrôler les droits
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MINUTE = 60_000;
/** Une tâche GitHub s'arrête au bout de 6 heures : relève avant. */
const SHIFT = 330 * MINUTE;

const brussels = (date) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Brussels' }).format(date);
const hourOf = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: '2-digit', hourCycle: 'h23' }).format(date));

/** Ce que le relais doit faire à cette heure (testé). */
export function relayPlan(calendar, now) {
  const today = brussels(now);
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  const h = hourOf(now);
  const cross = calendar.filter((e) => e.kind === 'cross');
  const eve = cross.some((e) => e.start === tomorrow);
  const day = cross.some((e) => e.start <= today && today <= (e.end ?? e.start));
  return { active: eve || (day && h < 22), reminder: eve && h >= 19 && h < 22, results: day && h >= 9 && h < 22 };
}

async function github(path, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub : HTTP ${res.status} (${path})`);
  return res;
}
const launch = (workflow, inputs) => github(`actions/workflows/${workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME, inputs }) });

/** Vrai si AB Timing annonce une autre version que celle déjà publiée. */
async function somethingNew() {
  const res = await fetch('https://results.abtiming.be/public/api/list-status.php', { headers: { 'User-Agent': 'SeraingAthletisme-app/1.0' }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`AB Timing : HTTP ${res.status}`);
  const { revision } = await res.json();
  const known = await (await github(`contents/public/data/index.json?ref=${process.env.GITHUB_REF_NAME}`)).json();
  return revision !== known.revision;
}

async function relay() {
  const { calendar } = JSON.parse(readFileSync(new URL('../public/data/club.json', import.meta.url), 'utf8'));
  const end = Date.now() + SHIFT;
  let reminded = -1;
  for (;;) {
    const plan = relayPlan(calendar, new Date());
    if (!plan.active) return console.log('Relais : pas de cross aujourd’hui ni demain, arrêt.');
    try {
      if (Date.now() >= end) {
        await launch('relais.yml', {});
        return console.log('Relais : passage de témoin.');
      }
      // Une fois par heure : un passage en panne ou remplacé est rattrapé, un rappel déjà envoyé ne repart pas
      if (plan.reminder && reminded !== hourOf(new Date())) {
        await launch('site.yml', { relais: 'true', rappel: 'true' });
        reminded = hourOf(new Date());
        console.log('Relais : rappel de la veille lancé.');
      } else if (plan.results && (await somethingNew())) {
        await launch('site.yml', { relais: 'true' });
        console.log('Relais : relève lancée.');
      }
    } catch (e) {
      // Panne passagère : nouvel essai au tour suivant
      console.warn(e.message);
    }
    await new Promise((r) => setTimeout(r, 10 * MINUTE));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'essai') {
    await launch('site.yml', { relais: 'true' });
    console.log('Relais : passage d’essai lancé.');
  } else await relay();
}
