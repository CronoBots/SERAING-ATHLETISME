import { capital, countdown, dateRange } from '../lib/format';
import { calendarFile } from '../lib/ics';
import { getState } from '../store';
import type { CalendarEvent } from '../types';
import { DateBlock } from './bits';
import { Icon } from './Icon';
import { Row, SheetLayout, overlay } from './ui';

export function downloadCalendar(events: CalendarEvent[]) {
  const url = URL.createObjectURL(new Blob([calendarFile(events)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'seraing-athletisme.ics' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const mapUrl = (place: string) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(place)}`;

export function Kit() {
  const { club } = getState();
  if (!club) return null;
  return (
    <>
      <ul className="kit">
        {club.crossKit.map((k) => (
          <li key={k}>
            <Icon name="check" />
            {k}
          </li>
        ))}
      </ul>
      <p className="kit-note">{club.crossNote}</p>
    </>
  );
}

/** Détail d'une compétition à venir. */
export function openEvent(e: CalendarEvent) {
  const source = getState().club?.calendarSources.find((s) => s.id === e.source);
  overlay.sheet((close) => (
    <SheetLayout title={e.kind === 'cross' ? 'Cross' : 'Compétition en salle'} onCancel={close} cancelLabel="Fermer">
      <div className="event-top">
        <DateBlock iso={e.start} accent={e.kind === 'cross'} />
        <div>
          <h3>{e.name}</h3>
          <p className="muted">{capital(dateRange(e.start, e.end))}</p>
          <span className="badge">{countdown(e.start)}</span>
        </div>
      </div>
      {e.note && <p className="callout">{e.note}</p>}
      <div className="list">
        <Row icon="pin" title={e.place} sub="Ouvrir la carte" href={mapUrl(e.place)} external />
        <Row icon="calendar" title="Ajouter à mon calendrier" onClick={() => downloadCalendar([e])} chevron />
        {source && <Row icon="info" title="Source de la date" sub={source.label} href={source.url} external />}
      </div>
      {e.kind === 'cross' && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <b>Dans le sac</b>
          <Kit />
        </div>
      )}
      <p className="section-foot">Une date peut changer : vérifiez avant de partir.</p>
    </SheetLayout>
  ));
}
