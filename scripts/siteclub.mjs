/** Lecture du site public du club (seraingathle.com) : records officiels et derniers articles. */
import { decode, text } from './abtiming.mjs';

export const SITE = 'https://www.seraingathle.com';
export const RECORDS = { W: `${SITE}/post/les-records`, M: `${SITE}/post/records-hommes` };

/** Titres au-dessus des tableaux de records, dans l'ordre de la page. */
const CATS = [
  [/^benjamin/i, 'BEN'],
  [/^pupille/i, 'PUP'],
  [/^minime/i, 'MIN'],
  [/^cadet/i, 'CAD'],
  [/^scolaire/i, 'SCO'],
  [/^junior/i, 'JUN'],
  [/^(toutes|seniors?)/i, 'TC'],
  [/^masters?/i, 'MAS'],
];
const catOf = (t) => CATS.find(([re]) => re.test(t))?.[1];

/** Une cellule → ses lignes (un paragraphe chacune), sans espaces invisibles. */
const linesOf = (cell) =>
  cell
    .split(/<\/p>|<br\s*\/?>/)
    .map((p) => text(p).replace(/[\u200b\ufeff]/g, '').trim())
    .filter(Boolean);
/** Un tableau de la page → lignes de cellules. */
const rowsOf = (table) => [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((c) => linesOf(c[0])));

/** Records du club : chaque tableau appartient au dernier titre de catégorie lu avant lui. */
export function parseRecords(html, sex) {
  const out = [];
  const clean = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  const parts = clean.split(/(<table[\s\S]*?<\/table>)/);
  let cat;
  let group = '';
  for (const part of parts) {
    if (!part.startsWith('<table')) {
      for (const m of part.matchAll(/<(?:p|h\d)\b[^>]*>([\s\S]*?)<\/(?:p|h\d)>/g)) {
        const t = text(m[1]);
        const c = t.length < 60 ? catOf(t) : undefined;
        if (c) [cat, group] = [c, t];
      }
      continue;
    }
    if (!cat) continue;
    let last = '';
    for (const [event = [], perf = [], athlete = [], year = []] of rowsOf(part)) {
      if (!perf.length || /^performance/i.test(perf[0])) continue;
      last = event.join(' ') || last;
      const base = { sex, cat, group, event: last };
      // Autant de noms d'épreuve que de performances (« 3000m », « 3000m (Indoor) ») : chacune le sien
      const own = event.length === perf.length ? event : [];
      // Deux records dans la même case (en salle et dehors, deux âges de masters) : une ligne chacun
      if (perf.length > 1 && perf.length === athlete.length) perf.forEach((p, i) => out.push({ ...base, event: own[i] ?? last, perf: p, athlete: athlete[i], year: year[i] ?? '' }));
      else out.push({ ...base, perf: perf.join(' '), athlete: athlete.join(' '), year: year.join(' ') });
    }
  }
  return out;
}

/** Flux RSS du blog → derniers articles (titre, date, lien). */
export function parseFeed(xml, max = 12) {
  const get = (item, tag) => decode((new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`).exec(item)?.[1] ?? '').trim());
  return [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)]
    .map(([item]) => ({ title: get(item, 'title'), url: get(item, 'link'), date: new Date(get(item, 'pubDate')) }))
    .filter((n) => n.title && n.url.startsWith(`${SITE}/`) && !Number.isNaN(+n.date))
    .slice(0, max)
    .map((n) => ({ ...n, date: n.date.toISOString().slice(0, 10) }));
}
