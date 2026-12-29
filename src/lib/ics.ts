import type { CalendarEvent } from '../types.ts';
import { fromISO, toISO } from './format.ts';

const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
const compact = (iso: string) => iso.replace(/-/g, '');
/** RFC 5545 : lignes de 75 octets au plus. */
const foldLine = (line: string) => {
  const out: string[] = [];
  let cur = '';
  let n = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (n + size > 73) {
      out.push(cur);
      cur = '';
      n = 0;
    }
    cur += ch;
    n += size;
  }
  return [...out, cur].join('\r\n ');
};

/** Fichier de calendrier : une journée entière par compétition (l'heure de départ n'est pas encore connue). */
export function calendarFile(events: CalendarEvent[], now = new Date()): string {
  const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const next = (iso: string) => {
    const d = fromISO(iso);
    d.setDate(d.getDate() + 1);
    return toISO(d);
  };
  const lines = events.flatMap((e) => [
    'BEGIN:VEVENT',
    `UID:${compact(e.start)}-${encodeURIComponent(e.name).replace(/[^A-Za-z0-9]/g, '')}@seraing-athletisme`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(e.start)}`,
    `DTEND;VALUE=DATE:${compact(next(e.end ?? e.start))}`,
    `SUMMARY:${esc(e.name)}`,
    `LOCATION:${esc(e.address ?? e.place)}`,
    ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
    'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seraing Athletisme//Application//FR', ...lines, 'END:VCALENDAR', ''].map(foldLine).join('\r\n');
}
