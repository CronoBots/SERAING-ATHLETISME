import { useState } from 'react';
import { EventRow, HeadActions, upcoming } from '../components/bits';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { Empty, NavBar, Section, Segmented } from '../components/ui';
import { WEEKDAYS, capital, monthYear, todayISO } from '../lib/format';
import { calendarFile } from '../lib/ics';
import { useStore } from '../store';
import type { CalendarEvent } from '../types';

const hour = (t: string) => t.replace(':', '\u00a0h\u00a0').replace(/\u00a000$/, '');

export function Trainings() {
  const { club } = useStore();
  if (!club) return null;
  return (
    <Section title="Entraînements" footer={club.trainingNote}>
      <div className="list">
        {club.trainings.map((g) => (
          <div className="row training" key={g.group}>
            <div className="row-body">
              <div className="row-title strong">{g.group}</div>
              <div className="row-sub">{g.detail}</div>
              <dl>
                {g.slots.map((s) => (
                  <div key={s.day}>
                    <dt>{capital(WEEKDAYS[s.day])}</dt>
                    <dd>
                      {hour(s.from)} – {hour(s.to)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function download(events: CalendarEvent[]) {
  const url = URL.createObjectURL(new Blob([calendarFile(events)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'seraing-athletisme.ics' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Agenda() {
  const { club } = useStore();
  const wide = useWide();
  const [kind, setKind] = useState<'all' | 'cross' | 'indoor'>('all');
  const today = todayISO();
  const events = upcoming(club?.calendar ?? [], today).filter((e) => kind === 'all' || e.kind === kind);
  const months = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const m = e.start.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), e]);
  }
  const calendar = (
    <>
      <Segmented
        value={kind}
        onChange={setKind}
        ariaLabel="Type de compétition"
        options={[
          { id: 'all', label: 'Tout' },
          { id: 'cross', label: 'Cross' },
          { id: 'indoor', label: 'En salle' },
        ]}
      />
      {events.length === 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <Empty level={2} icon="calendar" title="Rien au calendrier" text="Les prochaines dates seront ajoutées dès que le club les publie." />
        </div>
      )}
      {[...months].map(([m, list]) => (
        <Section key={m} title={capital(monthYear(`${m}-01`))}>
          <div className="list">
            {list.map((e) => (
              <EventRow key={e.start + e.name} event={e} today={today} />
            ))}
          </div>
        </Section>
      ))}
      {events.length > 0 && (
        <>
          <button type="button" className="btn secondary block" style={{ marginTop: 18 }} onClick={() => download(events)}>
            <Icon name="calendar" /> Ajouter à mon calendrier
          </button>
          <p className="section-foot">
            Une date peut changer : vérifiez avant de partir.{' '}
            {club?.calendarSources.map((s, i) => (
              <span key={s.id}>
                {i ? ' et ' : 'Sources : '}
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.label}
                </a>
              </span>
            ))}
            .
          </p>
        </>
      )}
    </>
  );
  const kit = club && (
    <Section title="Dans le sac pour un cross" footer={club.crossNote}>
      <div className="card pad">
        <ul className="kit">
          {club.crossKit.map((k) => (
            <li key={k}>
              <Icon name="check" />
              {k}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
  return (
    <>
      <NavBar title="Agenda" subtitle="Compétitions et entraînements" wide={wide} action={<HeadActions />} />
      <div className={`page${wide ? ' wide split' : ''}`}>
        {wide ? (
          <>
            <div>{calendar}</div>
            <div>
              <Trainings />
              {kit}
            </div>
          </>
        ) : (
          <>
            {calendar}
            <Trainings />
            {kit}
          </>
        )}
      </div>
    </>
  );
}
