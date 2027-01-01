import { useMemo, useState } from 'react';
import { CLUB } from '../club';
import { statusLabel, womanWins } from '../components/bits';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { Replay } from '../components/Replay';
import { Avatar, Empty, NavBar, PlaceLabel, Row, Section, overlay } from '../components/ui';
import { useActivities, useTrackOf } from '../lib/activities';
import { flat, matchRace } from '../lib/activity';
import { courseOf } from '../lib/courses';
import { distance, gap, longDate, ordinal, pace, place, plural, seasonDay, time } from '../lib/format';
import { aroundOf, binsOf, clubmatesOf, goalsOf, soloOf, trendOf } from '../lib/insights';
import { type Athlete, type Race, personId } from '../lib/model';
import { navigate } from '../router';
import { useStore } from '../store';
import { SourceLink } from './Results';

export const perfPath = (athlete: string, race: Race) => `/performance/${athlete}/${race.comp.id}/${race.event.id}`;
const clock = (s: number) => time(s).replace(/[.,]0$/, '');

/** Répartition des arrivées : la tranche de l'athlète ressort. */
function Spread({ race, name }: { race: Race; name: string }) {
  const bins = useMemo(() => binsOf(race), [race]);
  if (bins.length < 3) return null;
  const top = Math.max(...bins.map((b) => b.count));
  const mine = bins.find((b) => b.mine)!;
  return (
    <Section title="Répartition des temps" footer={`Nombre d’arrivées par tranche de ${mine.to - mine.from} secondes, dans le même classement.`}>
      <div className="card spread" role="img" aria-label={`${name} est dans la tranche ${clock(mine.from)} à ${clock(mine.to)}, avec ${mine.count} arrivées`}>
        <div className="spread-bars">
          {bins.map((b) => (
            <span key={b.from} className={b.mine ? 'mine' : ''}>
              {b.count > 0 && <small>{b.count}</small>}
              <i style={{ height: `${(b.count / top) * 100}%` }} />
            </span>
          ))}
        </div>
        <p className="graph-axis" aria-hidden="true">
          <span>{clock(bins[0].from)}</span>
          <span>{clock(bins[bins.length - 1].to)}</span>
        </p>
        <p className="spread-key">
          <i /> {name} : {time(race.time)}
        </p>
      </div>
    </Section>
  );
}

/** Une course d'un athlète, d'après les résultats officiels : rien n'est estimé, sauf la course rejouée, qui le dit. */
function Detail({ athlete, race }: { athlete: Athlete; race: Race }) {
  const wide = useWide();
  const { athletes } = useStore();
  const [busy, setBusy] = useState(false);
  const track = useTrackOf(athlete, race.key);
  const activities = useActivities(athlete);
  const gps = useMemo(() => activities.find((a) => matchRace(a, athlete.races)?.race.key === race.key), [activities, athlete, race]);
  const done = !race.row.status && race.time != null;
  const solo = soloOf(athlete);
  const trend = trendOf(athlete, race);
  const goals = done && !race.relay ? goalsOf(race) : [];
  const around = done ? aroundOf(race) : [];
  const mates = useMemo(() => (race.relay ? [] : clubmatesOf(race, athletes, athlete.id)), [race, athletes, athlete.id]);
  const course = courseOf(race.comp.id, race.distance);
  const share = async () => {
    setBusy(true);
    try {
      const { raceImage, shareImage } = await import('../lib/recapImage');
      await shareImage(await raceImage(athlete, race, track ? flat(track) : course.official ? course.points : null), 'course.png');
    } catch {
      overlay.toast('L’image n’a pas pu être préparée', '⚠️');
    } finally {
      setBusy(false);
    }
  };
  const facts: [string, string, string?][] = [];
  if (race.distance) facts.push(['Distance', distance(race.distance)]);
  if (done) facts.push([race.relay ? 'Temps de l’équipe' : 'Temps officiel', time(race.time)]);
  if (done && race.distance) facts.push(['Allure moyenne', pace(race.time!, race.distance).replace('/km', ''), '/km'], ['Vitesse', (race.distance / race.time! * 3.6).toFixed(1).replace('.', ','), 'km/h']);
  if (race.gap) facts.push([`Écart avec ${womanWins(race) ? 'la 1re' : 'le 1er'}`, gap(race.gap)]);
  if (race.beaten != null && !race.relay) facts.push(['Derrière', `${race.beaten}`, '%']);
  if (race.overall != null && race.of !== race.overallOf) facts.push(['Au général', ordinal(race.overall, athlete.sex === 'W'), `sur ${race.overallOf}`]);

  const left = (
    <>
      <div className="card perf">
        <button type="button" className="perf-who" onClick={() => navigate(`/athlete/${athlete.id}`)}>
          <Avatar athlete={athlete} size={44} />
          <span className="row-body">
            <span className="row-title strong">{athlete.name}</span>
            <span className="row-sub">{race.relay ? `Relais · ${race.row.name}` : race.event.title}</span>
          </span>
          <Icon name="chevronRight" className="chev" />
        </button>
        <div className={`perf-place${race.place != null && race.place <= 3 ? ` place-${race.place}` : ''}`}>
          {race.place != null ? (
            <p>
              <b>{ordinal(race.place, athlete.sex === 'W' && !race.relay)}</b> sur {race.of}
            </p>
          ) : (
            <p>
              <b className="word">{statusLabel(race.row.status) || 'Non classé'}</b>
            </p>
          )}
          {trend != null && trend > 0 && <span className="badge gain-badge">▲ {plural(trend, 'pt')} depuis la course précédente</span>}
        </div>
        {facts.length > 0 && (
          <dl className="act-stats">
            {facts.map(([l, v, u]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>
                  {v}
                  {u && <em> {u}</em>}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {race.place != null && (
        <button type="button" className="btn wide act-share" onClick={() => void share()} disabled={busy}>
          <Icon name="share" /> Partager la course
        </button>
      )}
      {race.row.members && (
        <Section title="L’équipe">
          <div className="list">
            {race.row.members.map((m) => {
              const a = m.club === CLUB.code ? athletes.find((x) => x.id === personId(m.name)) : undefined;
              return a ? <Row key={m.name} title={a.name} chevron onClick={() => navigate(`/athlete/${a.id}`)} /> : <Row key={m.name} title={m.name} />;
            })}
          </div>
        </Section>
      )}
      {done && !race.relay && race.distance && (
        <Section title="Revoir la course">
          <Replay race={race} name={athlete.first} track={track} feminine={athlete.sex === 'W'} />
        </Section>
      )}
      {gps && (
        <Section>
          <div className="list">
            <Row icon="stopwatch" title="Activité GPS" sub="Tronçons, meilleurs efforts et courbes" chevron onClick={() => navigate(`/activite/${athlete.id}/${gps.id}`)} />
          </div>
        </Section>
      )}
    </>
  );
  const right = (
    <>
      {goals.length > 0 && (
        <Section title="Écarts avec les places devant">
          <div className="list">
            {goals.map((g) => (
              <div className="row goal" key={g.place}>
                <span className={`goal-place${g.place <= 3 ? ` place-${g.place}` : ''}`}>{g.place}</span>
                <span className="row-body">
                  <span className="row-title">{g.label}</span>
                  {race.distance && <span className="row-sub">{`soit ${(g.gap / (race.distance / 1000)).toFixed(1).replace('.', ',')} s par km`}</span>}
                </span>
                <span className="time-big">{gap(g.gap).slice(1)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {around.length > 1 && (
        <Section title="À l’arrivée">
          <div className="list">
            {around.map((x) => {
              const me = x.row === race.row;
              return (
                <div className={`row race-line${me ? ' me' : ''}`} key={x.pos + x.row.name}>
                  <PlaceLabel place={x.pos} feminine={womanWins(race)} />
                  <span className="row-body">
                    <span className="row-title">
                      {x.row.name} {!race.relay && <span className="club-code">{x.row.club}</span>}
                    </span>
                  </span>
                  <span className="result-time">
                    <span className="time-big">{time(x.row.time)}</span>
                    {!me && x.diff != null && <span className="row-sub">{x.diff < 0 ? `−${gap(-x.diff).slice(1)}` : gap(x.diff)}</span>}
                  </span>
                </div>
              );
            })}
            <button type="button" className="row more" onClick={() => navigate(`/course/${race.comp.id}/${race.event.id}`)}>
              Voir tout le classement
            </button>
          </div>
        </Section>
      )}
      {done && !race.relay && <Spread race={race} name={athlete.first} />}
      {solo.length > 1 && !race.relay && (
        <Section title="Toutes ses courses" footer="La barre montre la part de la catégorie finie derrière. Chaque cross a sa distance et son terrain : les allures se comparent avec prudence.">
          <div className="list">
            {solo.map((r) => (
              <button type="button" className={`row compare${r.key === race.key ? ' me' : ''}`} key={r.key} aria-current={r.key === race.key || undefined} onClick={() => navigate(perfPath(athlete.id, r))}>
                <span className="row-body">
                  <span className="row-title">{r.comp.title}</span>
                  <span className="row-sub">{[seasonDay(r.comp.date), r.distance && distance(r.distance), r.distance && r.time && pace(r.time, r.distance)].filter(Boolean).join(' · ')}</span>
                  <span className="duel-bar" aria-hidden="true">
                    <i style={{ width: `${r.beaten ?? 0}%` }} />
                  </span>
                </span>
                <PlaceLabel place={r.place} of={r.of} feminine={womanWins(r)} />
              </button>
            ))}
          </div>
        </Section>
      )}
      {mates.length > 0 && (
        <Section title="Du club dans cette course">
          <div className="list">
            {mates.map((m) => (
              <button type="button" className="row race-line" key={m.athlete.id} onClick={() => navigate(perfPath(m.athlete.id, m.race))}>
                <PlaceLabel place={m.race.place} of={m.race.of} feminine={womanWins(m.race)} />
                <span className="row-body">
                  <span className="row-title">{m.athlete.name}</span>
                </span>
                <span className="time-big">{time(m.race.time)}</span>
              </button>
            ))}
          </div>
        </Section>
      )}
      {around.length < 2 && (
        <Section>
          <div className="list">
            <Row icon="trophy" title="Voir tout le classement" chevron onClick={() => navigate(`/course/${race.comp.id}/${race.event.id}`)} />
          </div>
        </Section>
      )}
      <SourceLink id={race.comp.id} />
    </>
  );
  return wide ? (
    <>
      <div>{left}</div>
      <div>{right}</div>
    </>
  ) : (
    <>
      {left}
      {right}
    </>
  );
}

export function PerformanceScreen({ athlete: who, comp, event }: { athlete: string; comp: string; event: string }) {
  const { athletes } = useStore();
  const wide = useWide();
  const athlete = athletes.find((x) => x.id === who);
  const race = athlete?.races.find((r) => r.comp.id === comp && r.event.id === event);
  return (
    <>
      <NavBar title={race?.comp.title ?? 'Course'} subtitle={race && [longDate(race.comp.date).replace(/^./, (c) => c.toUpperCase()), place(race.comp)].filter(Boolean).join(' · ')} back={athlete ? `/athlete/${athlete.id}` : '/resultats'} wide={wide} />
      <div className={`page${wide ? ' wide split' : ''}`}>{athlete && race ? <Detail key={race.key} athlete={athlete} race={race} /> : <Empty level={2} icon="flag" title="Course introuvable" text="Ce résultat a peut-être été corrigé par l’organisateur." />}</div>
    </>
  );
}
