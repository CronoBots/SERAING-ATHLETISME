import { useMemo } from 'react';
import { EventRow, HeadActions, upcoming } from '../components/bits';
import { useWide } from '../components/Desk';
import { Kit, downloadCalendar } from '../components/EventSheet';
import { Icon } from '../components/Icon';
import { MonthCalendar } from '../components/MonthCalendar';
import { Empty, NavBar, Section, Segmented } from '../components/ui';
import { WEEKDAYS, capital, todayISO } from '../lib/format';
import { useKept } from '../lib/kept';
import { hour, outdated } from '../lib/trainings';
import { navigate } from '../router';
import { followed, useStore } from '../store';
import type { TrainingGroup } from '../types';

/** Horaires d'un groupe à la fois ; celui des athlètes suivis s'ouvre en premier. */
export function Trainings() {
  const s = useStore();
  const mine = followed(s);
  const has = (g: TrainingGroup) => mine.some((a) => g.cats.includes(a.cat));
  const groups = [...(s.club?.trainings ?? [])].sort((a, b) => Number(has(b)) - Number(has(a)));
  const who = (i: number) => mine.filter((a) => groups[i].cats.includes(a.cat)).map((a) => a.first);
  const [i, setAt] = useKept('groupe', 0);
  if (!s.club || !groups.length) return null;
  const g = groups[i];
  const names = who(i);
  return (
    <Section title="Entraînements" footer={s.club.trainingNote}>
      <div className="card training-card">
        <div className="chips" role="group" aria-label="Groupe">
          {groups.map((x, k) => (
            <button key={x.group} type="button" className={`chip${k === i ? ' active' : ''}`} aria-pressed={k === i} onClick={() => setAt(k)}>
              {x.group}
            </button>
          ))}
        </div>
        {outdated(s.club, todayISO()) && <p className="callout">Horaires de la saison passée : à confirmer auprès du club.</p>}
        <p className="training-who">
          <span className="muted">{g.detail}</span>
          {names.length > 0 && <span className="badge mine">{names.join(', ')}</span>}
        </p>
        <dl>
          {g.slots.map((x) => (
            <div key={x.day}>
              <dt>{capital(WEEKDAYS[x.day])}</dt>
              <dd>
                {hour(x.from)} – {hour(x.to)}
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" className="card-link" onClick={() => navigate('/reglages')}>
          <Icon name="bell" /> Recevoir un rappel avant chaque séance <Icon name="chevronRight" className="chev" />
        </button>
      </div>
    </Section>
  );
}

const FEW = 5;

export function Agenda() {
  const s = useStore();
  const { club } = s;
  const wide = useWide();
  const [kind, setKind] = useKept<'all' | 'cross' | 'indoor'>('genre', 'all');
  const [all, setAll] = useKept('tout', false);
  const today = todayISO();
  const events = upcoming(club?.calendar ?? [], today).filter((e) => kind === 'all' || e.kind === kind);
  const shown = all ? events : events.slice(0, FEW);
  const cats = followed(s).map((a) => a.cat).join();
  const catSet = useMemo(() => new Set(cats.split(',').filter(Boolean)), [cats]);
  const comps = useMemo(() => (s.index?.comps ?? []).filter((c) => c.club), [s.index]);
  const month = club && <MonthCalendar club={club} comps={comps} cats={catSet} />;
  const list = (
    <Section
      title="À venir"
      footer={
        <>
          Une date peut changer : vérifiez avant de partir.{' '}
          {club?.calendarSources.map((x, i) => (
            <span key={x.id}>
              {i ? ' et ' : 'Sources : '}
              <a href={x.url} target="_blank" rel="noopener noreferrer">
                {x.label}
              </a>
            </span>
          ))}
          .
        </>
      }
    >
      <div style={{ marginBottom: 12 }}>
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
      </div>
      {events.length ? (
        <div className="list">
          {shown.map((e) => (
            <EventRow key={e.start + e.name} event={e} today={today} />
          ))}
          {events.length > shown.length && (
            <button type="button" className="row more" onClick={() => setAll(true)}>
              Voir les {events.length} compétitions
            </button>
          )}
          <button type="button" className="row more" onClick={() => downloadCalendar(events)}>
            <Icon name="calendar" /> Tout ajouter à mon calendrier
          </button>
        </div>
      ) : (
        <div className="card">
          <Empty icon="calendar" title="Rien au calendrier" text="Les prochaines dates seront ajoutées dès que le club les publie." />
        </div>
      )}
    </Section>
  );
  const kit = club && (
    <Section title="Dans le sac pour un cross">
      <div className="card pad">
        <Kit />
      </div>
    </Section>
  );
  return (
    <>
      <NavBar title="Agenda" subtitle="Compétitions et entraînements" wide={wide} action={<HeadActions />} />
      <div className={`page${wide ? ' wide split' : ''}`}>
        {wide ? (
          <>
            <div>
              {month}
              <Trainings />
              {kit}
            </div>
            <div>{list}</div>
          </>
        ) : (
          <>
            {month}
            {list}
            <Trainings />
            {kit}
          </>
        )}
      </div>
    </>
  );
}
