import type { MouseEvent } from 'react';
import { capital, countdown, dateRange } from '../lib/format';
import { calendarFile } from '../lib/ics';
import { followed, getState } from '../store';
import { appleMaps, googleMaps, hasApplePlans, whereOf } from '../lib/maps';
import { hour, startsOf } from '../lib/trainings';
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
/** Lien vers la carte. Sur iPhone, le toucher propose Plans ou Google Maps ; le lien reste valable partout. */
export const mapLink = (address: string) => ({
  href: googleMaps(address),
  onClick: (ev?: MouseEvent) => {
    if (!hasApplePlans()) return;
    ev?.preventDefault();
    overlay.actions({
      title: 'Ouvrir la carte',
      message: address,
      actions: [
        { label: 'Plans', onSelect: () => location.assign(appleMaps(address)) },
        { label: 'Google Maps', onSelect: () => window.open(googleMaps(address), '_blank', 'noopener') },
      ],
    });
  },
});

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

/** Heures de départ : celles des athlètes suivis d'abord, puis l'horaire complet à déplier. */
function Starts({ event }: { event: CalendarEvent }) {
  const s = getState();
  const all = s.club?.crossTimes ?? [];
  if (!s.club || !all.length) return null;
  const mine = followed(s).flatMap((a) => startsOf(s.club!, event, a).map((x) => ({ a, x })));
  return (
    <div className="card pad starts" style={{ marginTop: 14 }}>
      <b>Heures de départ</b>
      {mine.length > 0 && (
        <dl className="hours">
          {mine.map(({ a, x }) => (
            <div key={a.id + x.at} className="mine">
              <dt>
                {a.first} <small>{x.label}</small>
              </dt>
              <dd>{hour(x.at)}</dd>
            </div>
          ))}
        </dl>
      )}
      <details open={!mine.length}>
        <summary>Toutes les courses</summary>
        <dl className="hours">
          {all.map((x) => (
            <div key={x.at + x.label}>
              <dt>{x.label}</dt>
              <dd>{hour(x.at)}</dd>
            </div>
          ))}
        </dl>
      </details>
      <p className="kit-note">Horaire officiel du challenge provincial, le même à chaque manche. Il peut changer le jour même : vérifiez sur place.</p>
    </div>
  );
}

/** Détail d'une compétition à venir. */
export function openEvent(e: CalendarEvent) {
  const source = getState().club?.calendarSources.find((s) => s.id === e.source);
  overlay.sheet((close) => (
    <SheetLayout title={e.kind === 'cross' ? 'Cross' : e.kind === 'indoor' ? 'Compétition en salle' : 'Rendez-vous'} onCancel={close} cancelLabel="Fermer">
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
        <Row icon="pin" title={whereOf(e)} sub={hasApplePlans() ? 'Ouvrir dans Plans ou Google Maps' : 'Ouvrir dans Google Maps'} {...mapLink(whereOf(e))} external />
        <Row icon="calendar" title="Ajouter à mon calendrier" onClick={() => downloadCalendar([e])} chevron />
        {source && <Row icon="info" title="Source de la date" sub={source.label} href={source.url} external />}
      </div>
      {e.times && <Starts event={e} />}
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
