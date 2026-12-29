import { useMemo, useState } from 'react';
import { Graph, TraceMap, longDay, paceText } from '../components/Activity';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { Replay } from '../components/Replay';
import { Empty, NavBar, Row, Section, SheetLayout, overlay } from '../components/ui';
import { removeActivity, renameActivity, useActivities } from '../lib/activities';
import { type Activity, curveOf, matchRace, onClock, statsOf } from '../lib/activity';
import { distance, ordinal, time } from '../lib/format';
import type { Athlete } from '../lib/model';
import { goBack, navigate } from '../router';
import { useStore } from '../store';

const clock = (s: number) => time(Math.round(s)).replace(/[.,]0$/, '');

function RenameSheet({ activity, close }: { activity: Activity; close: () => void }) {
  const [name, setName] = useState(activity.name);
  const save = () => {
    renameActivity(activity, name.trim());
    close();
  };
  return (
    <SheetLayout title="Nom de l’activité" onCancel={close} onDone={save} doneLabel="Enregistrer" doneDisabled={!name.trim()}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save();
        }}
      >
        <input className="text-field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Nom de l’activité" autoFocus />
      </form>
    </SheetLayout>
  );
}

function Detail({ activity, athlete }: { activity: Activity; athlete: Athlete }) {
  const wide = useWide();
  const { demo } = useStore();
  const [cursor, setCursor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { match, samples, s, curve } = useMemo(() => {
    const match = matchRace(activity, athlete.races);
    const samples = match?.samples ?? activity.samples;
    return { match, samples, s: statsOf(samples, !!match), curve: curveOf(samples) };
  }, [activity, athlete]);
  const race = match?.race;
  const track = useMemo(() => (match ? onClock(match.samples, match.race.time!) : null), [match]);
  const share = async () => {
    setBusy(true);
    try {
      const { activityImage, shareImage } = await import('../lib/recapImage');
      await shareImage(await activityImage(athlete, activity, samples, s, race), 'activite.png');
    } catch {
      overlay.toast('L’image n’a pas pu être préparée', '⚠️');
    } finally {
      setBusy(false);
    }
  };
  const facts: [string, string, string?][] = [
    ['Distance GPS', distance(Math.round(s.distance / 10) * 10)],
    match?.exact ? ['Temps officiel', time(match.race.time)] : [race ? 'Temps de la montre' : 'Temps', clock(race ? s.seconds : s.moving)],
    ['Allure moyenne', paceText(s.pace), '/km'],
  ];
  if (s.climb != null) facts.push(['Montée', `${s.climb}`, 'm']);
  if (s.hrAvg) facts.push(['Pouls moyen', `${s.hrAvg}`, 'bpm'], ['Pouls max', `${s.hrMax}`, 'bpm']);
  if (!race && s.seconds - s.moving > 10) facts.push(['Temps total', clock(s.seconds)]);
  const fast = Math.min(...s.splits.map((x) => x.pace));
  const slow = Math.max(...s.splits.map((x) => x.pace));
  // Les barres comparent les tronçons entre eux : la plus lente garde 45 % de la largeur
  const bar = (p: number) => (slow === fast ? 100 : 45 + (55 * (slow - p)) / (slow - fast));
  const [h1, h2] = s.halves;

  const left = (
    <>
      <div className="card act-main">
        <TraceMap samples={samples} curve={curve} cursor={cursor} />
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
      </div>
      <button type="button" className="btn wide act-share" onClick={() => void share()} disabled={busy}>
        <Icon name="share" /> Partager l’activité
      </button>
      {race && (
        <Section title="Résultat officiel" footer={
            match!.exact
              ? 'L’enregistrement a été calé sur le temps officiel : l’échauffement et le retour au calme sont retirés.'
              : `La montre compte ${clock(s.seconds)} pour la distance de la course, le chrono officiel ${time(race.time)}. Seul le temps officiel fait foi ; les allures de cette page viennent de la montre.`
          }>
          <div className="list">
            <Row icon="trophy" title={`${ordinal(race.place!, athlete.sex === 'W')} sur ${race.of}`} sub={`${race.event.title} · ${distance(race.distance!)}`} value={time(race.time)} chevron onClick={() => navigate(`/course/${race.comp.id}/${race.event.id}`)} />
          </div>
        </Section>
      )}
      <Section title={`Temps par ${distance(s.splitSize)}`}>
        <div className="card laps">
          <div className="lap lap-head" aria-hidden="true">
            <span>Distance</span>
            <span>Allure</span>
            <span />
            <span>Temps</span>
          </div>
          {s.splits.map((x) => (
            <div className={`lap${x.pace === fast ? ' best' : ''}`} key={x.from}>
              <span>{distance(Math.round(x.to))}</span>
              <b>{paceText(x.pace)}</b>
              <i>
                <span style={{ width: `${bar(x.pace)}%` }} />
              </i>
              <span>{clock(x.seconds)}</span>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
  const right = (
    <>
      <Section title="Analyse">
        <div className="stack tight">
          <Graph label="Allure" unit="/km" d={curve.d} values={curve.pace} show={paceText} invert cursor={cursor} onCursor={setCursor} tone="red" />
          {curve.hr && <Graph label="Pouls" unit="bpm" d={curve.d} values={curve.hr} show={(v) => String(Math.round(v))} cursor={cursor} onCursor={setCursor} tone="green" />}
          {curve.ele && <Graph label="Altitude" unit="m" d={curve.d} values={curve.ele} show={(v) => String(Math.round(v))} cursor={cursor} onCursor={setCursor} tone="blue" />}
        </div>
      </Section>
      {race && (
        <Section title="Revoir la course">
          {/* Même trace que sur la page de la course : ramenée au temps officiel, pour courir avec les autres */}
          <Replay race={race} name={athlete.first} track={track} feminine={athlete.sex === 'W'} />
        </Section>
      )}
      {s.efforts.length > 0 && (
        <Section title="Meilleurs efforts" footer="Le passage le plus rapide de l’activité sur chaque distance, d’après le GPS.">
          <div className="list">
            {s.efforts.map((e) => (
              <div className="row effort" key={e.label}>
                <span className="row-body">
                  <span className="row-title">{e.label}</span>
                  <span className="row-sub">{`${paceText((e.seconds / e.metres) * 1000)} /km`}</span>
                </span>
                <span className="time-big">{clock(e.seconds)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title="Gestion de la course">
        <div className="card halves">
          <div>
            <span>1re moitié</span>
            <b>{clock(h1)}</b>
          </div>
          <div>
            <span>2e moitié</span>
            <b>{clock(h2)}</b>
          </div>
          <p>{h2 < h1 - 1 ? `Seconde moitié plus rapide de ${Math.round(h1 - h2)}\u00a0s : belle fin de course.` : Math.abs(h2 - h1) <= s.seconds * 0.02 ? 'Allure très régulière d’un bout à l’autre.' : 'Départ rapide, puis course à l’effort.'}</p>
        </div>
      </Section>
      {!demo && (
        <Section>
          <div className="list">
            <Row icon="edit" title="Changer le nom" chevron onClick={() => overlay.sheet((close) => <RenameSheet activity={activity} close={close} />)} />
            <Row
              icon="trash"
              title="Supprimer l’activité"
              danger
              onClick={() =>
                overlay.actions({
                  title: activity.name,
                  message: 'La trace sera effacée de ce téléphone. Le résultat officiel reste.',
                  actions: [
                    {
                      label: 'Supprimer',
                      destructive: true,
                      onSelect: () => {
                        goBack(`/athlete/${athlete.id}`);
                        // Après le retour, pour ne pas montrer un écran vide
                        setTimeout(() => removeActivity(activity), 400);
                      },
                    },
                  ],
                })
              }
            />
          </div>
        </Section>
      )}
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

export function ActivityScreen({ athlete: who, id }: { athlete: string; id: string }) {
  const { athletes } = useStore();
  const wide = useWide();
  const athlete = athletes.find((x) => x.id === who);
  const activity = useActivities(athlete).find((x) => x.id === id);
  return (
    <>
      <NavBar title={activity?.name ?? 'Activité'} subtitle={activity && athlete ? `${athlete.first} · ${longDay(activity.start)}` : undefined} back={athlete ? `/athlete/${athlete.id}` : '/athlete'} wide={wide} />
      <div className={`page${wide ? ' wide split' : ''}`}>
        {activity && athlete ? <Detail activity={activity} athlete={athlete} /> : <Empty level={2} icon="stopwatch" title="Activité introuvable" text="Les activités GPS restent sur le téléphone où elles ont été ajoutées." />}
      </div>
    </>
  );
}
