/**
 * Lecture des pages publiques d'AB Timing (results.abtiming.be) : liste des compétitions et résultats.
 * Fonctions pures (texte HTML → objets), sans dépendance : testées dans tests/abtiming.test.ts.
 */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
    return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  });
export const text = (html) => decode(html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const pick = (re, s) => re.exec(s)?.[1];

/** 20/12/2026 → 2026-12-20 */
const isoDate = (fr) => fr.split('/').reverse().join('-');

/** Page d'accueil : une compétition par carte. */
export function parseIndex(html) {
  return html
    .split(/<a class="card\b/)
    .slice(1)
    .map((part) => {
      const card = part.slice(0, part.indexOf('</a>'));
      const id = pick(/competition\.php\?id=([\w-]+)/, card);
      const date = pick(/<span>(\d{2}\/\d{2}\/\d{4})<\/span>/, card);
      if (!id || !date) return null;
      const meta = text(pick(/class="place place-meta">([\s\S]*?)<\/div>/, card) ?? '');
      const cut = meta.lastIndexOf('·');
      return {
        id,
        date: isoDate(date),
        title: text(pick(/<h2>([\s\S]*?)<\/h2>/, card) ?? ''),
        series: text(pick(/<div class="place">([\s\S]*?)<\/div>/, card) ?? ''),
        place: (cut < 0 ? meta : meta.slice(0, cut)).trim(),
        organizer: cut < 0 ? '' : meta.slice(cut + 1).trim(),
      };
    })
    .filter(Boolean);
}

/** « 26:46.41 », « 1:02:03.5 » → secondes ; vide ou statut → null */
export function seconds(t) {
  const m = /^\+?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(t.trim());
  return m ? Math.round((Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 100) / 100 : null;
}

/** « 1.450m », « 3040m », « 2km » → mètres */
export function metres(s) {
  const m = /([\d.,]+)\s*(km|m)\b/i.exec(s);
  if (!m) return null;
  if (m[2].toLowerCase() === 'km') return Math.round(Number(m[1].replace(',', '.')) * 1000);
  return Number(m[1].replace(/[.,](?=\d{3}$)/, ''));
}

/** « JUN W 4580m · ESP/SEN W 6120m · W » → distance commune, ou par catégorie ; sexe ; relais. */
export function parseMeta(meta) {
  const out = { sex: null, relay: false, distance: null, distances: {} };
  for (const part of meta.split('·').map((p) => p.trim())) {
    if (/^relais$/i.test(part)) out.relay = true;
    else if (/^[MWXHF]$/.test(part)) out.sex = { H: 'M', F: 'W' }[part] ?? part;
    else {
      const d = metres(part);
      const cat = /^([A-Z/]+) [MW]\b/.exec(part)?.[1];
      if (d && cat) for (const c of cat.split('/')) out.distances[c] = d;
      else if (d) out.distance = d;
    }
  }
  return out;
}

/** Code de club : la page écrit parfois « Ser » pour « SER ». */
const clubOf = (html) => text(html).toUpperCase();

function parseTable(html) {
  const head = [...(pick(/<thead>([\s\S]*?)<\/thead>/, html) ?? '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]));
  const body = pick(/<tbody>([\s\S]*?)<\/tbody>/, html) ?? '';
  // Colonne renommée : une erreur, pas des résultats sans temps
  if (/<tr\b/.test(body) && !(head.includes('#') && head.includes('Temps') && (head.includes('Athlète') || head.includes('Équipe'))))
    throw new Error('colonnes inconnues, la page a peut-être changé de forme');
  return [...body.matchAll(/<tr class="([^"]*)"[^>]*>([\s\S]*?)<\/tr>/g)]
    .map(([, cls, tr]) => {
      const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      const col = (name) => (head.indexOf(name) < 0 ? '' : (cells[head.indexOf(name)] ?? ''));
      const team = col('Équipe');
      const time = text(col('Temps'));
      const pos = Number(pick(/class="pos-num">(\d+)/, col('#')) ?? (text(col('#')).match(/^\d+$/)?.[0] || 0)) || null;
      const status = /result-(\w+)/.exec(cls)?.[1]?.toUpperCase() ?? (seconds(time) == null && !pos ? text(col('#')) || time || 'NC' : '');
      const row = {
        pos,
        bib: text(pick(/class="bib-num">([\s\S]*?)<\/span>/, col('Dossard')) ?? col('Dossard')),
        name: text(team ? (pick(/class="team-name">([\s\S]*?)<\/span>/, team) ?? '') : col('Athlète')),
        club: clubOf(col('Club')),
        cat: text(col('Cat.')),
        time: seconds(time),
      };
      const catPos = Number(text(col('Pl.cat.')));
      const yob = Number(text(col('AdN')));
      if (catPos) row.catPos = catPos;
      if (yob) row.yob = yob;
      if (status) row.status = status;
      if (team)
        row.members = [...team.matchAll(/class="team-member">([\s\S]*?)<\/div>/g)].map((m) => ({
          bib: text(pick(/class="tm-bib">([\s\S]*?)<\/span>/, m[1]) ?? ''),
          name: text(pick(/class="tm-name">([\s\S]*?)<\/span>/, m[1]) ?? ''),
          club: clubOf(pick(/class="tm-club">([\s\S]*?)<\/span>/, m[1]) ?? ''),
        }));
      return row;
    })
    .filter((r) => r.name);
}

/** Page d'une compétition : épreuves, classement général et classements par catégorie. */
export function parseCompetition(html) {
  const events = html
    .split(/<details class="event-block"/)
    .slice(1)
    .map((part) => {
      const meta = text(pick(/class="event-meta"[^>]*>([\s\S]*?)<\/span>/, part) ?? '');
      const panes = part.split(/<div class="ranking-pane\b/).slice(1);
      const titles = new Map(
        [...part.matchAll(/<button type="button"\s+class="ranking-tab[\s\S]*?data-ranking-code="([^"]*)">([\s\S]*?)<\/button>/g)].map((m) => [decode(m[1]), text(m[2])]),
      );
      const tables = panes.length
        ? panes.map((p) => ({ code: decode(pick(/data-ranking-code="([^"]*)"/, p) ?? ''), rows: parseTable(p) }))
        : [{ code: 'scratch', rows: parseTable(part) }];
      const main = tables.find((t) => t.code === 'scratch') ?? tables[0];
      // Classements par catégorie : [rang de la ligne dans le général, place]
      const at = new Map(main.rows.map((r, i) => [`${r.bib}|${r.name}`, i]));
      const ranks = tables
        .filter((t) => t !== main && t.rows.length)
        .map((t) => ({
          code: t.code,
          title: titles.get(t.code) || t.code,
          rows: t.rows.map((r) => [at.get(`${r.bib}|${r.name}`), r.pos]).filter(([i]) => i != null),
        }));
      return {
        id: pick(/data-event-key="([\w-]+)"/, part) ?? '',
        title: text(pick(/class="event-title">([\s\S]*?)<\/span>/, part) ?? ''),
        time: text(pick(/class="event-time">([\s\S]*?)<\/span>/, part) ?? ''),
        status: pick(/data-race-status="([^"]*)"/, part) ?? '',
        ...parseMeta(meta),
        rows: main.rows,
        ranks,
      };
    });
  return { revision: Number(pick(/data-revision="(\d+)"/, html) ?? 0), updated: pick(/data-updated="([^"]*)"/, html) ?? '', events };
}

/** Ce que contient une compétition : gardé dans l'index, pour repérer une page tronquée au passage suivant. */
export const countsOf = (comp, code) => {
  const rows = comp.events.flatMap((e) => e.rows);
  return { races: comp.events.length, rows: rows.length, times: rows.filter((r) => r.time != null).length, ours: rows.filter((r) => inClub(r, code)).length };
};
/** Nouvelle lecture nettement plus pauvre que la précédente : une course en moins avec des lignes perdues (deux courses réunies sont admises), ou plus de 20 % de lignes, de temps ou d'athlètes du club perdus. */
export const poorer = (now, before) => !!before && ((now.races < before.races && ['rows', 'times', 'ours'].some((k) => now[k] < before[k])) || ['rows', 'times', 'ours'].some((k) => now[k] < before[k] * 0.8));

/** Un athlète du club dans une ligne (individuel) ou une équipe de relais. */
export const inClub = (row, code) => row.club === code || !!row.members?.some((m) => m.club === code);
