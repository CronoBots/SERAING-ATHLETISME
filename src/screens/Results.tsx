import { useMemo } from 'react';
import { CLUB, TIMING } from '../club';
import { AthleteChips, DateBlock, Trend, HeadActions, RaceLine, compSub, selectedAthlete, statusLabel } from '../components/bits';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { Replay } from '../components/Replay';
import { SearchField, matches } from '../components/Search';
import { Avatar, Empty, NavBar, PlaceLabel, Row, Section, Segmented } from '../components/ui';
import { capital, distance, gap, longDate, ordinal, pace, place, plural, time } from '../lib/format';
import { useTrackOf } from '../lib/activities';
import { useKept } from '../lib/kept';
import { isRound, risersOf, seasonOf } from '../lib/insights';
import { type Athlete, type Race, catCode, catSex, personId, rankingOf, tally } from '../lib/model';
import { navigate, useRoute } from '../router';
import { useStore } from '../store';
import type { CompInfo, RaceEvent, ResultRow } from '../types';
import { MeetSummary } from './Home';

const official = (id: string) => `${TIMING.url}competition.php?id=${id}`;

function CompCard({ comp, races, athlete }: { comp: CompInfo; races?: Race[]; athlete?: Athlete }) {
  const { athletes } = useStore();
  const t = useMemo(() => tally(athletes, (r) => r.comp.id === comp.id), [athletes, comp.id]);
  const medal = races?.some((r) => r.place != null && r.place <= 3);
  return (
    <article className={`tl-card${medal ? ' medal-day' : ''}`}>
      <button type="button" className="tl-head" onClick={() => navigate(`/competition/${comp.id}`)}>
        <DateBlock iso={comp.date} />
        <span className="row-body">
          <span className="tl-title">{comp.title}</span>
          <span className="row-sub">{place(comp)}</span>
          <span className="tl-badges">
            {isRound(comp) && <span className="badge">Challenge</span>}
            {races?.map((r) => (r.beaten != null && !r.relay ? <span className="badge" key={r.key}>{`${r.beaten}\u00a0% derrière`}</span> : null))}
            {!races && <span className="badge">{plural(t.athletes, 'athlète')}</span>}
            {!races && t.podiums > 0 && <span className="badge pb">{plural(t.podiums, 'podium')}</span>}
            {!comp.official && <span className="badge">Provisoire</span>}
          </span>
        </span>
        <Icon name="chevronRight" className="chev" />
      </button>
      {races && (
        <div className="tl-results">
          {races.map((r) => (
            <RaceLine key={r.key} race={r} athlete={athlete} />
          ))}
        </div>
      )}
    </article>
  );
}

/** Compétitions d'un athlète, avec ses résultats. */
export function AthleteMeets({ athlete }: { athlete: Athlete }) {
  const comps = [...new Map(athlete.races.map((r) => [r.comp.id, r.comp])).values()];
  const seasons = [...new Set(comps.map((c) => seasonOf(c.date)))];
  return (
    <>
      {seasons.map((name) => {
        const list = comps.filter((c) => seasonOf(c.date) === name);
        return (
          <div className="timeline" key={name}>
            <h3>
              Saison {name} <span>{plural(list.length, 'compétition')}</span>
            </h3>
            {list.map((c) => (
              <CompCard key={c.id} comp={c} athlete={athlete} races={athlete.races.filter((r) => r.comp.id === c.id)} />
            ))}
          </div>
        );
      })}
    </>
  );
}

export function Results() {
  const s = useStore();
  const wide = useWide();
  const mine = selectedAthlete(s);
  const [view, setView] = useKept<'mine' | 'club'>('vue', mine ? 'mine' : 'club');
  const comps = s.index?.comps ?? [];
  const ours = comps.filter((c) => c.club);
  const seasons = [...new Set(ours.map((c) => seasonOf(c.date)))];
  const others = comps.filter((c) => !c.club);
  return (
    <>
      <NavBar title="Résultats" subtitle="Compétitions chronométrées par AB Timing" wide={wide} action={<HeadActions />} />
      <div className={`page${wide ? ' wide' : ''}`}>
        <Segmented
          value={view}
          onChange={setView}
          ariaLabel="Résultats affichés"
          options={[
            { id: 'mine', label: 'Mes athlètes' },
            { id: 'club', label: 'Tout le club' },
          ]}
        />
        {view === 'mine' ? (
          mine ? (
            <div style={{ marginTop: 16 }}>
              <AthleteChips current={mine} />
              <AthleteMeets athlete={mine} />
            </div>
          ) : (
            <div className="card" style={{ marginTop: 16 }}>
              <Empty
                level={2}
                icon="heart"
                title="Aucun athlète suivi"
                text="Touchez le cœur d’un athlète pour retrouver ses résultats ici."
                action={
                  <button type="button" className="btn" onClick={() => navigate('/athletes')}>
                    Choisir des athlètes
                  </button>
                }
              />
            </div>
          )
        ) : (
          <>
            <Section title="Avec le club">
              {seasons.map((name) => (
                <div className="timeline" key={name}>
                  {seasons.length > 1 && <h3>Saison {name}</h3>}
                  {ours
                    .filter((c) => seasonOf(c.date) === name)
                    .map((c) => (
                      <CompCard key={c.id} comp={c} />
                    ))}
                </div>
              ))}
              {!ours.length && (
                <div className="card">
                  <Empty icon="flag" title="Pas encore de résultats" text="Ils arrivent ici dès leur publication." />
                </div>
              )}
            </Section>
            <Section title="Le club">
              <div className="list">
                <Row icon="trophy" title="Records du club" sub="Des benjamins aux masters" chevron onClick={() => navigate('/records')} />
                <Row icon="users" title="Athlètes" sub="Par catégorie, avec leurs résultats" chevron onClick={() => navigate('/athletes')} />
              </div>
            </Section>
            {others.length > 0 && (
              <Section title="Sans athlète du club">
                <div className="list">
                  {others.map((c) => (
                    <Row key={c.id} title={c.title} sub={compSub(c)} href={official(c.id)} external />
                  ))}
                </div>
              </Section>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Missing({ title }: { title: string }) {
  return (
    <>
      <NavBar title={title} back="/resultats" large={false} />
      <div className="page">
        <div className="card">
          <Empty level={2} icon="flag" title="Résultats indisponibles" text="Actualisez l’application, ou revenez quand le téléphone est en ligne." />
        </div>
      </div>
    </>
  );
}

const eventMeta = (e: RaceEvent) =>
  [
    e.time.replace(':', '\u00a0h\u00a0'),
    e.relay ? 'relais' : Object.keys(e.distances).length ? [...new Set(Object.values(e.distances))].sort((a, b) => a - b).map(distance).join(' / ') : e.distance ? distance(e.distance) : null,
    plural(e.rows.length, e.relay ? 'équipe' : 'participant'),
  ]
    .filter(Boolean)
    .join(' · ');

export function CompetitionScreen({ id }: { id: string }) {
  const s = useStore();
  const wide = useWide();
  const [view, setView] = useKept<'club' | 'all'>('vue', 'club');
  const info = s.index?.comps.find((c) => c.id === id);
  const comp = s.comps.get(id);
  const byEvent = useMemo(() => {
    const m = new Map<string, Map<string, { race: Race; names: string[] }>>();
    for (const a of s.athletes)
      for (const r of a.races)
        if (r.comp.id === id) {
          const ev = m.get(r.event.id) ?? new Map<string, { race: Race; names: string[] }>();
          const x = ev.get(r.key) ?? { race: r, names: [] };
          x.names.push(a.name);
          ev.set(r.key, x);
          m.set(r.event.id, ev);
        }
    return m;
  }, [s.athletes, id]);
  const risers = useMemo(() => risersOf(s.athletes, id), [s.athletes, id]);
  if (!info || !comp) return <Missing title="Compétition" />;
  const podiums = [...byEvent.values()].flatMap((e) => [...e.values()]).filter((x) => x.race.place != null && x.race.place <= 3).sort((a, b) => a.race.place! - b.race.place!);
  const line = (x: { race: Race; names: string[] }, showEvent = false) => <RaceLine key={x.race.key} race={x.race} who={x.names.join(', ')} open={!x.race.relay && x.names.length === 1 ? personId(x.names[0]) : undefined} showEvent={showEvent} />;
  return (
    <>
      <NavBar title={info.title} subtitle={`${capital(longDate(info.date))} · ${place(info)}`} back="/resultats" wide={wide} />
      <div className={`page${wide ? ' wide' : ''}`}>
        <div className="card">
          <MeetSummary comp={info} />
        </div>
        <div style={{ marginTop: 16 }}>
          <Segmented
            value={view}
            onChange={setView}
            ariaLabel="Résultats affichés"
            options={[
              { id: 'club', label: CLUB.name },
              { id: 'all', label: 'Toutes les courses' },
            ]}
          />
        </div>
        {view === 'club' ? (
          <>
            {podiums.length > 0 && (
              <Section title="Podiums">
                <div className="list">{podiums.map((x) => line(x, true))}</div>
              </Section>
            )}
            {risers.length > 0 && (
              <Section title="Plus belles progressions" footer="Points gagnés dans la part de la catégorie battue, depuis la course précédente.">
                <div className="list">
                  {risers.map((x) => (
                    <button type="button" className="row" key={x.race.key} onClick={() => navigate(`/athlete/${x.athlete.id}`)}>
                      <Avatar athlete={x.athlete} size={34} />
                      <span className="row-body">
                        <span className="row-title">{x.athlete.name}</span>
                        <span className="row-sub">{`${ordinal(x.race.place!, x.athlete.sex === 'W')} sur ${x.race.of} · ${x.race.event.title}`}</span>
                      </span>
                      <Trend value={x.diff} />
                    </button>
                  ))}
                </div>
              </Section>
            )}
            <div className={wide ? 'columns' : undefined}>
              {comp.events
                .filter((e) => byEvent.has(e.id))
                .map((e) => (
                  <Section key={e.id} title={e.title} caption={eventMeta(e)}>
                    <div className="list">{[...byEvent.get(e.id)!.values()].sort((a, b) => (a.race.row.pos ?? 999) - (b.race.row.pos ?? 999)).map((x) => line(x))}</div>
                  </Section>
                ))}
            </div>
          </>
        ) : (
          <Section>
            <div className="list">
              {comp.events.map((e) => (
                <Row key={e.id} title={e.title} sub={eventMeta(e)} value={byEvent.has(e.id) ? <span className="badge pb">{byEvent.get(e.id)!.size} du club</span> : undefined} chevron onClick={() => navigate(`/course/${id}/${e.id}`)} />
              ))}
            </div>
          </Section>
        )}
        <SourceLink id={id} />
      </div>
    </>
  );
}

export const SourceLink = ({ id }: { id: string }) => (
  <p className="section-foot source">
    Chronométrage et résultats :{' '}
    <a href={official(id)} target="_blank" rel="noopener noreferrer">
      {TIMING.name}
    </a>
    . Seule leur page fait foi.
  </p>
);

const LONG = 60;
/** Un athlète suivi, dans la ligne ou dans l'équipe ; le club compte aussi, car un homonyme peut courir pour un autre. */
const isFollowed = (row: ResultRow, follow: string[]) => (row.members ?? [row]).some((p) => p.club === CLUB.code && follow.includes(personId(p.name)));

function ResultLine({ row, pos, lead, comp, event, mine }: { comp: string; row: ResultRow; pos: number | null; lead: number | null; event: RaceEvent; mine: boolean }) {
  const ours = row.club === CLUB.code || !!row.members?.some((m) => m.club === CLUB.code);
  const d = event.relay ? null : (event.distances[catCode(row.cat)] ?? (Object.keys(event.distances).length ? null : event.distance));
  const behind = row.time != null && lead != null && !row.status ? row.time - lead : 0;
  const sub = row.members?.length
    ? row.members.map((m) => m.name + (m.club !== row.club ? ` (${m.club})` : '')).join(', ')
    : [row.yob, d && row.time && !row.status ? pace(row.time, d) : null].filter(Boolean).join(' · ');
  const body = (
    <>
      <PlaceLabel place={row.status ? null : pos} feminine={!event.relay && (catSex(row.cat) ?? event.sex) === 'W'} />
      <span className="row-body">
        <span className="row-title">
          {row.name} <span className="club-code">{row.club}</span>
        </span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      <span className="result-time">
        <span className="time-big">{row.status ? statusLabel(row.status) : time(row.time)}</span>
        {behind > 0 && <span className="row-sub">{gap(behind)}</span>}
      </span>
    </>
  );
  const cls = `row result${ours ? ' ours' : ''}${mine ? ' mine' : ''}`;
  if (ours && !row.members?.length)
    return (
      <button type="button" className={cls} onClick={() => navigate(`/performance/${personId(row.name)}/${comp}/${event.id}`)}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

export function RaceScreen({ comp: compId, id }: { comp: string; id: string }) {
  const s = useStore();
  const wide = useWide();
  const wanted = useRoute().query.get('cat');
  const [q, setQ] = useKept('recherche', '');
  const [all, setAll] = useKept('tout', false);
  const info = s.index?.comps.find((c) => c.id === compId);
  const event = s.comps.get(compId)?.events.find((e) => e.id === id);
  // Ouvre le classement de la catégorie des athlètes suivis, sinon le général
  const auto = useMemo(() => {
    if (!event) return 'scratch';
    const i = event.rows.findIndex((r) => isFollowed(r, s.follow));
    const own = i < 0 ? null : rankingOf(event, i);
    return own ? (event.ranks.find((r) => r === own)?.code ?? 'scratch') : 'scratch';
  }, [event]); // eslint-disable-line react-hooks/exhaustive-deps
  const [code, setCode] = useKept('classement', wanted ?? auto);
  // Course rejouée pour l'athlète suivi, sinon pour la meilleure place du club
  const star = useMemo(() => {
    if (!event || event.relay) return null;
    const runs = s.athletes.flatMap((a) => a.races.filter((r) => r.comp.id === compId && r.event.id === id && r.place != null && r.time != null && r.distance).map((race) => ({ race, athlete: a, mine: s.follow.includes(a.id) })));
    return runs.sort((a, b) => Number(b.mine) - Number(a.mine) || a.race.place! - b.race.place!)[0] ?? null;
  }, [s.athletes, s.follow, event, compId, id]);
  const track = useTrackOf(star?.athlete, star?.race.key);
  if (!info || !event) return <Missing title="Course" />;
  // Un seul classement par catégorie, identique au général : rien à choisir
  const ranks = event.ranks.filter((r) => r.rows.length && r.rows.length < event.rows.length);
  const rank = ranks.find((r) => r.code === code);
  const rows = rank ? rank.rows.map(([at, pos]) => ({ row: event.rows[at], pos })) : event.rows.map((row) => ({ row, pos: row.pos }));
  const lead = rows.find((r) => r.pos === 1)?.row.time ?? null;
  const found = q.trim() ? rows.filter(({ row }) => matches(q, row.name, row.club, ...(row.members ?? []).map((m) => m.name))) : rows;
  const shown = all || q.trim() ? found : found.slice(0, LONG);
  const oursBelow = found.slice(shown.length).filter(({ row }) => row.club === CLUB.code);
  const line = ({ row, pos }: { row: ResultRow; pos: number | null }) => (
    <ResultLine key={`${row.bib}|${row.name}`} row={row} pos={pos} lead={lead} comp={compId} event={event} mine={isFollowed(row, s.follow)} />
  );
  return (
    <>
      <NavBar title={event.title} subtitle={`${info.title} · ${eventMeta(event)}`} back={`/competition/${compId}`} wide={wide} />
      <div className={`page${wide ? ' wide' : ''}`}>
        {ranks.length > 0 && (
          <div className="chips" role="group" aria-label="Classement">
            {[{ code: 'scratch', title: 'Général' }, ...ranks].map((r) => (
              <button key={r.code} type="button" className={`chip${(rank?.code ?? 'scratch') === r.code ? ' active' : ''}`} aria-pressed={(rank?.code ?? 'scratch') === r.code} onClick={() => setCode(r.code)}>
                {r.title}
              </button>
            ))}
          </div>
        )}
        {star && (
          <Section title="Revoir la course">
            <Replay key={star.race.key} race={star.race} name={star.athlete.first} track={track} feminine={star.athlete.sex === 'W'} />
          </Section>
        )}
        <SearchField value={q} onChange={setQ} label="Nom ou club" />
        {event.status !== 'official' && <p className="callout">Classement provisoire : il peut encore changer.</p>}
        <div className="list results-list">{shown.map(line)}</div>
        {!found.length && (
          <div className="card">
            <Empty level={2} icon="search" title="Personne à ce nom" text="Essayez une partie du nom ou le code du club." />
          </div>
        )}
        {found.length > shown.length && (
          <>
            <button type="button" className="btn secondary block" style={{ marginTop: 14 }} onClick={() => setAll(true)}>
              {found.length - shown.length > 1 ? `Voir les ${found.length - shown.length} suivants` : 'Voir la dernière ligne'}
            </button>
            {oursBelow.length > 0 && (
              <Section title="Plus loin, du club">
                <div className="list">{oursBelow.map(line)}</div>
              </Section>
            )}
          </>
        )}
        <SourceLink id={compId} />
      </div>
    </>
  );
}
