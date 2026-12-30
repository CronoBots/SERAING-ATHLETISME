import { useMemo } from 'react';
import { CLUB } from '../club';
import { EventRow, HeadActions, RaceLine, compSub, upcoming } from '../components/bits';
import { useWide } from '../components/Desk';
import { downloadCalendar, mapLink, openEvent } from '../components/EventSheet';
import { Icon } from '../components/Icon';
import { PushCard } from '../components/Notifications';
import { Sparkline } from '../components/ProgressChart';
import { Avatar, Empty, NavBar, Row, Runner, Section } from '../components/ui';
import { LETTERING } from '../components/lettering';
import { WhatsNewRow } from '../components/WhatsNew';
import { capital, countdown, dateRange, dayMonth, daysBetween, fromISO, longDate, ordinal, plural, toISO, todayISO } from '../lib/format';
import { soloOf } from '../lib/insights';
import { type Athlete, catName, tally } from '../lib/model';
import { whereOf } from '../lib/maps';
import { hour, startsOf, trainingsOn } from '../lib/trainings';
import { navigate } from '../router';
import { type State, followed, useStore } from '../store';
import type { CalendarEvent, CompInfo } from '../types';

export function Tiles({ items }: { items: { label: string; value: string | number; sub?: string }[] }) {
  return (
    <div className={`tiles${items.length === 3 ? ' three' : ''}`}>
      {items.map((t) => (
        <div className="tile" key={t.label}>
          <div className="tile-label">{t.label}</div>
          <div className="tile-value">{t.value}</div>
          {t.sub && <div className="tile-sub">{t.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Bilan du club à une compétition. */
export function MeetSummary({ comp }: { comp: CompInfo }) {
  const { athletes } = useStore();
  const t = useMemo(() => tally(athletes, (r) => r.comp.id === comp.id), [athletes, comp.id]);
  return <Tiles items={[{ label: 'Athlètes', value: t.athletes }, { label: 'Podiums', value: t.podiums, sub: t.wins ? plural(t.wins, 'victoire') : undefined }, { label: 'Top 10', value: t.top10 }]} />;
}

const tomorrowOf = (iso: string) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + 1);
  return toISO(d);
};

/** Entraînements d'aujourd'hui ou de demain et articles de la semaine. */
function DontMiss({ s, mine, today }: { s: State; mine: Athlete[]; today: string }) {
  const cats = new Set(mine.map((a) => a.cat));
  const now = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const on = (iso: string) => (s.club ? trainingsOn(s.club, iso).filter(({ g, x }) => g.cats.some((c) => cats.has(c)) && (iso !== today || x.to > now)) : []);
  const sessions = [...on(today).map((t) => ({ ...t, day: 'aujourd’hui' })), ...on(tomorrowOf(today)).map((t) => ({ ...t, day: 'demain' }))].slice(0, 2);
  const news = s.news.filter((n) => daysBetween(n.date, today) <= 7).slice(0, 2);
  if (!sessions.length && !news.length) return null;
  return (
    <Section title="À ne pas manquer">
      <div className="list">
        {sessions.map(({ g, x, day }) => (
          <Row key={day + g.group} icon="stopwatch" className="ic-green" title={`Entraînement ${day} · ${hour(x.from)} – ${hour(x.to)}`} sub={g.group} chevron onClick={() => navigate('/agenda')} />
        ))}
        {news.map((n) => (
          <Row key={n.url} icon="flag" title={n.title} sub={`Nouvelle du club · ${countdown(n.date, today).toLowerCase()}`} href={n.url} external />
        ))}
      </div>
    </Section>
  );
}

/** Le prochain cross, avec ce qu'il faut pour s'y préparer. */
function NextComp({ event, today, s }: { event: CalendarEvent; today: string; s: State }) {
  const starts = s.club ? followed(s).flatMap((a) => startsOf(s.club!, event, a).map((x) => ({ a, x }))).slice(0, 4) : [];
  const days = daysBetween(today, event.start);
  return (
    <div className="next">
      <button type="button" className="next-main" onClick={() => openEvent(event)}>
        <span className="next-count">
          {days <= 0 ? (
            <b className="word">Jour J</b>
          ) : (
            <>
              <b>{days}</b>
              {days > 1 ? 'jours' : 'jour'}
            </>
          )}
        </span>
        <span className="row-body">
          <span className="next-title">{event.name}</span>
          <span className="next-sub">{dateRange(event.start, event.end)}</span>
          <span className="next-sub">{event.place}</span>
          {starts.map(({ a, x }) => (
            <span className="next-start" key={a.id + x.at}>
              {a.first} : départ <b>{hour(x.at)}</b>
            </span>
          ))}
        </span>
        <Icon name="chevronRight" className="chev" />
      </button>
      <div className="next-actions">
        {event.kind === 'cross' && (
          <button type="button" onClick={() => openEvent(event)}>
            <Icon name="clipboard" /> Le sac
          </button>
        )}
        <a {...mapLink(whereOf(event))} target="_blank" rel="noopener noreferrer">
          <Icon name="pin" /> Carte
        </a>
        <button type="button" onClick={() => downloadCalendar([event])}>
          <Icon name="calendar" /> Ajouter
        </button>
      </div>
    </div>
  );
}

/** Dernière compétition des athlètes suivis : une carte, un bloc par athlète. */
function LastResults({ mine }: { mine: Athlete[] }) {
  const raced = mine.filter((a) => a.races.length);
  if (!raced.length) return null;
  const last = raced.map((a) => a.races[0].comp).sort((a, b) => b.date.localeCompare(a.date))[0];
  const groups = raced.map((a) => ({ a, races: a.races.filter((r) => r.comp.id === last.id) })).filter((g) => g.races.length);
  return (
    <Section
      title="Derniers résultats"
      action={
        <button type="button" className="section-link" onClick={() => navigate('/resultats')}>
          Tout voir
        </button>
      }
    >
      <div className="list">
        <button type="button" className="row" onClick={() => navigate(`/competition/${last.id}`)}>
          <span className="row-body">
            <span className="tl-title">{last.title}</span>
            <span className="row-sub">{compSub(last)}</span>
          </span>
          <Icon name="chevronRight" className="chev" />
        </button>
        {groups.map(({ a, races }) => (
          <div className="who" key={a.id}>
            <button type="button" className="who-name" onClick={() => navigate(`/athlete/${a.id}`)}>
              <Avatar athlete={a} size={26} /> {a.first}
            </button>
            {races.map((r) => (
              <RaceLine key={r.key} race={r} athlete={a} />
            ))}
          </div>
        ))}
      </div>
    </Section>
  );
}

function AthleteCard({ athlete }: { athlete: Athlete }) {
  const solo = soloOf(athlete);
  const pts = solo.filter((r) => r.beaten != null).map((r) => r.beaten!).reverse();
  const last = solo[0];
  return (
    <button type="button" className="card athlete-card" onClick={() => navigate(`/athlete/${athlete.id}`)}>
      <span className="athlete-card-top">
        <Avatar athlete={athlete} size={46} />
        <span className="row-body">
          <span className="row-title strong">{athlete.name}</span>
          <span className="row-sub">{[catName(athlete.cat, athlete.sex), athlete.yob].filter(Boolean).join(' · ')}</span>
        </span>
        <Icon name="chevronRight" className="chev" />
      </span>
      {last && (
        <span className="athlete-card-facts">
          <span>
            <b>{ordinal(last.place!, athlete.sex === 'W')}</b> sur {last.of}
            <small>{last.comp.title}</small>
          </span>
          {pts.length > 1 && <Sparkline values={pts} />}
        </span>
      )}
    </button>
  );
}

export function Home() {
  const s = useStore();
  const wide = useWide();
  const today = todayISO();
  const mine = followed(s);
  const last = s.index?.comps.find((c) => c.club && c.results);
  const next = upcoming(s.club?.calendar ?? [], today);
  // Le cross d'abord : les compétitions en salle s'adressent surtout aux plus grands
  const first = next.find((e) => e.kind === 'cross') ?? next[0];
  const live = s.index?.comps.find((c) => c.date === today);

  const left = (
    <>
      {live && (
        <button type="button" className="live-card" onClick={() => navigate(live.club ? `/competition/${live.id}` : '/resultats')}>
          <span className="live-dot" aria-hidden="true" />
          <span>
            <b>{live.title}</b>
            <span>Aujourd’hui · {live.results ? 'résultats en cours de publication' : 'pas encore de résultats'}</span>
          </span>
          <Icon name="chevronRight" className="chev" />
        </button>
      )}
      {!mine.length && (
        <Section title="Mes athlètes">
          <div className="card">
            <Empty
              icon="heart"
              title="Qui suivez-vous ?"
              text="Choisissez vos enfants et leurs amis du club : leurs résultats s’afficheront ici."
              action={
                <button type="button" className="btn" onClick={() => navigate('/athletes')}>
                  Choisir des athlètes
                </button>
              }
            />
          </div>
        </Section>
      )}
      {mine.length > 0 && <PushCard />}
      <DontMiss s={s} mine={mine} today={today} />
      {first && (
        <Section
          title={first.kind === 'cross' ? 'Prochain cross' : 'Prochaine compétition'}
          action={
            <button type="button" className="section-link" onClick={() => navigate('/agenda')}>
              Agenda
            </button>
          }
        >
          <NextComp event={first} today={today} s={s} />
        </Section>
      )}
      <LastResults mine={mine} />
    </>
  );
  const right = (
    <>
      {mine.length > 0 && (
        <Section
          title="Mes athlètes"
          action={
            <button type="button" className="section-link" onClick={() => navigate('/athletes')}>
              Modifier
            </button>
          }
        >
          <div className="stack tight">
            {mine.map((a) => (
              <AthleteCard key={a.id} athlete={a} />
            ))}
          </div>
        </Section>
      )}
      {last && (
        <Section title="Le club à la dernière compétition">
          <div className="card">
            <button type="button" className="row" onClick={() => navigate(`/competition/${last.id}`)}>
              <span className="row-body">
                <span className="tl-title">{last.title}</span>
                <span className="row-sub">{compSub(last)}</span>
              </span>
              <Icon name="chevronRight" className="chev" />
            </button>
            <MeetSummary comp={last} />
          </div>
        </Section>
      )}
      {next.length > 1 && (
        <Section title="Ensuite">
          <div className="list">
            {next
              .filter((e) => e !== first)
              .slice(0, 3)
              .map((e) => (
                <EventRow key={e.start + e.name} event={e} today={today} />
              ))}
          </div>
        </Section>
      )}
      <Section>
        <div className="list">
          <WhatsNewRow />
          <Row icon="users" title="Nouvelles du club" sub={s.news[0] ? `${s.news[0].title} · ${dayMonth(s.news[0].date)}` : undefined} chevron onClick={() => navigate('/club')} />
        </div>
      </Section>
    </>
  );
  return (
    <>
      <NavBar
        title={CLUB.name}
        brand={
          <div className="club-mark" aria-hidden="true">
            <Runner size={52} />
            <svg viewBox="0 0 1000 478">
              <path d={LETTERING} fill="currentColor" />
            </svg>
          </div>
        }
        subtitle={[capital(longDate(today)), mine.length ? new Intl.ListFormat('fr').format(mine.slice(0, 3).map((a) => a.first)) : null].filter(Boolean).join(' · ')}
        wide={wide}
        action={<HeadActions />}
      />
      <div className={`page${wide ? ' wide split' : ''}`}>
        {wide ? (
          <>
            <div>{left}</div>
            <div>{right}</div>
          </>
        ) : (
          <>
            {left}
            {right}
          </>
        )}
      </div>
    </>
  );
}
