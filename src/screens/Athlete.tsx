import { useMemo } from 'react';
import { AthleteChips, FollowButton, HeadActions, selectedAthlete } from '../components/bits';
import { useWide } from '../components/Desk';
import { ProgressChart } from '../components/ProgressChart';
import { Empty, NavBar, Runner, Section } from '../components/ui';
import { gap, ordinal, plural } from '../lib/format';
import { type Athlete, catName, rivalsOf, tally } from '../lib/model';
import { navigate } from '../router';
import { useStore } from '../store';
import { AthleteMeets } from './Results';

function Rivals({ athlete }: { athlete: Athlete }) {
  const rivals = useMemo(() => rivalsOf(athlete), [athlete]);
  if (!rivals.length) return null;
  return (
    <Section title="Adversaires réguliers" footer="Croisés au moins deux fois dans la même catégorie, les plus proches au classement d’abord. L’écart est celui de leur dernière course ensemble.">
      <div className="list">
        {rivals.map((r) => {
          const last = r.meetings[0];
          return (
            <div className="row" key={r.id}>
              <div className="row-body">
                <div className="row-title">
                  {r.name} <span className="club-code">{r.club}</span>
                </div>
                <div className="row-sub">
                  {last.diff == null ? last.comp.title : `${gap(Math.abs(last.diff)).slice(1)} ${last.ahead ? 'd’avance' : 'de retard'} · ${last.comp.title}`}
                </div>
              </div>
              <span className="duel" aria-label={`${athlete.first} devant ${r.ahead} fois sur ${r.meetings.length}`}>
                <b>{r.ahead}</b> – {r.meetings.length - r.ahead}
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export function AthleteFile({ athlete }: { athlete: Athlete }) {
  const wide = useWide();
  const { index } = useStore();
  const t = useMemo(() => tally([athlete]), [athlete]);
  const solo = athlete.races.filter((r) => !r.relay && r.place != null);
  const best = solo.reduce<(typeof solo)[number] | null>((b, r) => (!b || r.place! < b.place! || (r.place === b.place && r.of > b.of) ? r : b), null);
  // Challenge provincial : combien de manches courues sur celles déjà disputées
  const rounds = (index?.comps ?? []).filter((c) => /^challenge/i.test(c.series) && c.results);
  const done = rounds.filter((c) => athlete.races.some((r) => r.comp.id === c.id)).length;
  const relays = athlete.races.filter((r) => r.relay).length;
  const side = (
    <>
      <div className="hero">
        <Runner size={150} className="hero-runner" />
        <div className="hero-top">
          <div>
            <p className="hero-first">{athlete.first}</p>
            <h2 className="hero-last">{athlete.last}</h2>
          </div>
          <FollowButton athlete={athlete} />
        </div>
        <p className="hero-tags">
          <span>{catName(athlete.cat, athlete.sex)}</span>
          {athlete.yob && <span>{athlete.sex === 'W' ? 'Née' : athlete.sex === 'M' ? 'Né' : 'Naissance'} en {athlete.yob}</span>}
          <span>Dossard {athlete.bib}</span>
        </p>
        <dl className="hero-facts">
          <div>
            <dt>Courses</dt>
            <dd>{t.starts}</dd>
          </div>
          <div>
            <dt>Podiums</dt>
            <dd>{t.podiums}</dd>
          </div>
          <div>
            <dt>Meilleure place</dt>
            <dd>{best ? ordinal(best.place!, athlete.sex === 'W') : '–'}</dd>
          </div>
          {rounds.length > 0 && (
            <div>
              <dt>Challenge</dt>
              <dd>
                {done}
                <small>/{rounds.length}</small>
              </dd>
            </div>
          )}
        </dl>
      </div>
      <Section title="Progression" footer={solo.filter((r) => r.beaten != null).length > 1 ? 'Chaque cross a sa distance et son terrain : la place dans la catégorie se compare mieux que le temps.' : undefined}>
        <ProgressChart races={athlete.races} />
        {solo.filter((r) => r.beaten != null).length < 2 && (
          <div className="card pad muted">{`La courbe s’affiche à partir de deux courses individuelles.${relays ? ` ${plural(relays, 'relais', 'relais')} jusqu’ici.` : ''}`}</div>
        )}
      </Section>
      <Rivals athlete={athlete} />
    </>
  );
  const meets = (
    <Section title="Résultats">
      <AthleteMeets athlete={athlete} />
    </Section>
  );
  return wide ? (
    <>
      <div>{side}</div>
      <div>{meets}</div>
    </>
  ) : (
    <>
      {side}
      {meets}
    </>
  );
}

export function AthleteTab() {
  const s = useStore();
  const wide = useWide();
  const a = selectedAthlete(s);
  return (
    <>
      <NavBar title="Athlète" subtitle="Fiche, progression et adversaires" wide={wide} action={<HeadActions />} />
      <div className={`page${wide ? ' wide' : ''}`}>
        {a ? (
          <>
            <AthleteChips current={a} />
            <div className={wide ? 'split' : undefined}>
              <AthleteFile key={a.id} athlete={a} />
            </div>
          </>
        ) : (
          <div className="card">
            <Empty
              level={2}
              icon="heart"
              title="Aucun athlète suivi"
              text="Touchez le cœur d’un athlète pour ouvrir sa fiche ici."
              action={
                <button type="button" className="btn" onClick={() => navigate('/athletes')}>
                  Choisir des athlètes
                </button>
              }
            />
          </div>
        )}
      </div>
    </>
  );
}

export function AthleteScreen({ id }: { id: string }) {
  const a = useStore().athletes.find((x) => x.id === id);
  const wide = useWide();
  return (
    <>
      <NavBar title={a?.name ?? 'Athlète'} back="/athletes" large={false} wide={wide} />
      <div className={`page${wide ? ' wide split' : ''}`}>{a ? <AthleteFile athlete={a} /> : <Empty level={2} icon="person" title="Athlète introuvable" text="Aucun résultat à ce nom pour le club." />}</div>
    </>
  );
}
