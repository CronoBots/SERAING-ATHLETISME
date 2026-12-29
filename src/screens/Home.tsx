import { useMemo } from 'react';
import { CLUB } from '../club';
import { EventRow, HeadActions, RaceLine, compSub, upcoming } from '../components/bits';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { Empty, NavBar, Row, Runner, Section } from '../components/ui';
import { capital, countdown, dayMonth, daysBetween, longDate, plural, todayISO } from '../lib/format';
import { type Athlete, tally } from '../lib/model';
import { navigate } from '../router';
import { followed, useStore } from '../store';
import type { CompInfo } from '../types';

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

function LastRaces({ athlete }: { athlete: Athlete }) {
  const last = athlete.races[0];
  const same = athlete.races.filter((r) => r.comp.id === last.comp.id);
  return (
    <div className="list">
      <button type="button" className="row group-link" onClick={() => navigate(`/athlete/${athlete.id}`)}>
        <span className="row-body">
          <span className="row-title strong">{athlete.name}</span>
          <span className="row-sub">
            {last.comp.title} · {dayMonth(last.comp.date)}
          </span>
        </span>
        <Icon name="chevronRight" className="chev" />
      </button>
      {same.map((r) => (
        <RaceLine key={r.key} race={r} />
      ))}
    </div>
  );
}

export function Home() {
  const s = useStore();
  const wide = useWide();
  const today = todayISO();
  const mine = followed(s);
  const last = s.index?.comps.find((c) => c.club && c.results);
  const next = upcoming(s.club?.calendar ?? [], today).slice(0, 3);
  const live = s.index?.comps.find((c) => c.date === today);
  const day = new Date().getDay();
  // Entraînement du jour, pour les groupes des athlètes suivis (tous les groupes si aucun)
  const cats = new Set(mine.map((a) => a.cat));
  const training = (s.club?.trainings ?? []).filter((g) => !cats.size || g.cats.some((c) => cats.has(c))).flatMap((g) => g.slots.filter((x) => x.day === day).map((x) => ({ g, x })));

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
      <Section
        title="Mes athlètes"
        action={
          <button type="button" className="section-link" onClick={() => navigate('/athletes')}>
            Choisir
          </button>
        }
      >
        {mine.length ? (
          <div className="stack">
            {mine.map((a) => (
              <LastRaces key={a.id} athlete={a} />
            ))}
          </div>
        ) : (
          <div className="card">
            <Empty
              icon="heart"
              title="Qui suivez-vous ?"
              text="Choisissez vos enfants et leurs amis du club : leurs résultats s’afficheront ici."
              action={
                <button type="button" className="btn" onClick={() => navigate('/athletes')}>
                  Choisir des athlètes
                </button>
              }
            />
          </div>
        )}
      </Section>
      {last && (
        <Section title="Dernière compétition du club">
          <div className="card">
            <button type="button" className="row" onClick={() => navigate(`/competition/${last.id}`)}>
              <span className="row-body">
                <span className="row-title strong">{last.title}</span>
                <span className="row-sub">{compSub(last)}</span>
              </span>
              <Icon name="chevronRight" className="chev" />
            </button>
            <MeetSummary comp={last} />
          </div>
        </Section>
      )}
    </>
  );
  const right = (
    <>
      {training.length > 0 && (
        <Section title="Entraînement aujourd’hui">
          <div className="list">
            {training.map(({ g, x }) => (
              <Row key={g.group + x.from} title={g.group} sub={g.school ? 'Sauf congés scolaires' : undefined} value={`${x.from.replace(':', '\u00a0h\u00a0')} – ${x.to.replace(':', '\u00a0h\u00a0')}`} />
            ))}
          </div>
        </Section>
      )}
      <Section
        title="Prochaines compétitions"
        action={
          <button type="button" className="section-link" onClick={() => navigate('/agenda')}>
            Agenda
          </button>
        }
      >
        {next.length ? (
          <div className="list">
            {next.map((e) => (
              <EventRow key={e.start + e.name} event={e} today={today} />
            ))}
          </div>
        ) : (
          <div className="card">
            <Empty icon="calendar" title="Rien au calendrier" text="Les prochaines dates seront ajoutées dès que le club les publie." />
          </div>
        )}
      </Section>
      {s.news.length > 0 && (
        <Section title="Nouvelles du club">
          <div className="list">
            {s.news.slice(0, 4).map((n) => (
              <Row key={n.url} title={n.title} sub={daysBetween(n.date, today) < 7 ? countdown(n.date, today) : dayMonth(n.date)} href={n.url} external />
            ))}
          </div>
        </Section>
      )}
    </>
  );
  return (
    <>
      <NavBar
        title={CLUB.name}
        brand={
          <div className="club-mark" aria-hidden="true">
            <Runner size={66} />
            <div>
              <span>Seraing</span>
              <span>Athlétisme</span>
            </div>
          </div>
        }
        subtitle={capital(longDate(today))} wide={wide} action={<HeadActions />} />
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

