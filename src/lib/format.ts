const DAY = 864e5;
export const fromISO = (iso: string) => new Date(`${iso}T12:00:00`);
export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => toISO(new Date());
export const daysBetween = (a: string, b: string) => Math.round((+fromISO(b) - +fromISO(a)) / DAY);

/** « 1 janvier » s'écrit « 1er janvier ». */
export const first = (date: string) => date.replace(/(^|\s)1(?=\s[a-zéû])/, '$11er');
/** « de Léa », « d’Alba », « d’Hugo ». */
export const de = (name: string) => (/^(?:[aeiouhàâéèêëîïôöùûü]|y(?![aeiou]))/i.test(name) ? `d’${name}` : `de ${name}`);

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('fr-BE', o);
  return (iso: string) => first(f.format(fromISO(iso)));
};
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const weekday = fmt({ weekday: 'long' });
export const shortDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const dayMonth = fmt({ day: 'numeric', month: 'short' });
export const monthYear = fmt({ month: 'long', year: 'numeric' });
export const monthShort = fmt({ month: 'short' });
export const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function dateRange(start: string, end?: string): string {
  if (!end || end === start) return capital(longDate(start));
  const from = start.slice(0, 7) === end.slice(0, 7) ? fromISO(start).getDate() : dayMonth(start);
  return `${from} – ${first(`${fromISO(end).getDate()} ${monthYear(end)}`)}`;
}
export function countdown(iso: string, today = todayISO()): string {
  const n = daysBetween(today, iso);
  if (n < 0) return n === -1 ? 'Hier' : `Il y a ${-n}\u00a0jours`;
  if (n === 0) return 'Aujourd’hui';
  if (n === 1) return 'Demain';
  return n < 14 ? `Dans ${n}\u00a0jours` : `Dans ${Math.round(n / 7)}\u00a0semaines`;
}
/** Rendez-vous de plusieurs jours : « En cours » dès le deuxième. */
export const eventWhen = (e: { start: string; end?: string }, today = todayISO()) => (e.start < today && today <= (e.end ?? e.start) ? 'En cours' : countdown(e.start, today));

/** « 6 déc. », avec l'année quand la date n'est pas de la saison en cours. */
export const seasonDay = (iso: string, today = todayISO()) => (seasonOf(iso) === seasonOf(today) ? dayMonth(iso) : shortDate(iso));
/** Saison d'athlétisme : du 1er septembre au 31 août. */
export function seasonOf(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const start = Number(iso.slice(5, 7)) >= 9 ? y : y - 1;
  return `${start}/${String(start + 1).slice(2)}`;
}

/** 566.41 → 9:26.4 ; plus d'une heure : 1:02:03 */
export function time(s: number | null | undefined): string {
  if (s == null) return '–';
  const t = Math.round(s * 10);
  const h = Math.floor(t / 36000);
  const m = Math.floor((t % 36000) / 600);
  const sec = (t % 600) / 10;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(Math.floor(sec)).padStart(2, '0')}`;
  return `${m}:${sec.toFixed(1).padStart(4, '0')}`;
}
/** Écart ; au centième quand il est minuscule, pour ne pas afficher « 0,0 s ». */
export const gap = (s: number) => `+${Math.round(s * 10) < 600 ? `${s.toFixed(s > 0 && s < 0.1 ? 2 : 1).replace('.', ',')}\u00a0s` : time(s)}`;
/** Allure en min/km */
export function pace(seconds: number, metres: number): string {
  const p = Math.round((seconds / metres) * 1000);
  return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, '0')}/km`;
}
export const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 2 })}\u00a0km` : `${m}\u00a0m`);
export const ordinal = (n: number, feminine = false) => `${n}${n === 1 ? (feminine ? 're' : 'er') : 'e'}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n}\u00a0${n > 1 ? many : one}`;
/** Titres d'AB Timing : abréviations collées, espaces manquants */
export const place = (c: { place: string; organizer: string }) => c.place || c.organizer;

/** Recherche sans accents ni majuscules */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
