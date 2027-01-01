import { useMemo, useRef, useState } from 'react';
import { AthleteChips, FollowButton, HeadActions, selectedAthlete } from '../components/bits';
import { useWide } from '../components/Desk';
import { Icon } from '../components/Icon';
import { ProgressChart } from '../components/ProgressChart';
import { Activities } from '../components/Activity';
import { Replay } from '../components/Replay';
import { Avatar, Empty, NavBar, Runner, Section, overlay } from '../components/ui';
import { CLUB } from '../club';
import { de, distance, gap, ordinal, pace, plural, seasonDay } from '../lib/format';
import { goalsOf, seasonOf, seasonRecap, soloOf, isRound } from '../lib/insights';
import { type Athlete, catName, rivalsOf } from '../lib/model';
import { useTrackOf } from '../lib/activities';
import { removePhoto, setPhoto, usePhoto } from '../lib/photo';
import { navigate } from '../router';
import { useStore } from '../store';
import { perfPath } from './Performance';
import { AthleteMeets } from './Results';

function PhotoButton({ athlete }: { athlete: Athlete }) {
  const input = useRef<HTMLInputElement>(null);
  const photo = usePhoto(athlete.id);
  const pick = () => input.current?.click();
  const ask = () =>
    photo
      ? overlay.actions({
          title: `Photo ${de(athlete.first)}`,
          message: 'Elle reste sur ce téléphone.',
          actions: [
            { label: 'Changer la photo', onSelect: pick },
            { label: 'Retirer la photo', destructive: true, onSelect: () => removePhoto(athlete.id) },
          ],
        })
      : pick();
  return (
    <button type="button" className="hero-photo" onClick={ask} aria-label={photo ? `Changer la photo ${de(athlete.first)}` : `Ajouter une photo ${de(athlete.first)}, gardée sur ce téléphone`}>
      <Avatar athlete={athlete} size={76} />
      <span>
        <Icon name="camera" />
      </span>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setPhoto(athlete.id, f).then(() => overlay.toast('Photo gardée sur ce téléphone', '📷'), () => overlay.toast('Cette photo ne peut pas être lue', '⚠️'));
        }}
      />
    </button>
  );
}

function Rivals({ athlete }: { athlete: Athlete }) {
  const rivals = useMemo(() => rivalsOf(athlete), [athlete]);
  if (!rivals.length) return null;
  return (
    <Section title="Adversaires réguliers" footer="Croisés au moins deux fois dans la même catégorie. À droite : les courses finies devant, puis derrière.">
      <div className="list">
        {rivals.map((r) => {
          const last = r.meetings[0];
          const n = r.meetings.length;
          return (
            <div className="row rival" key={r.id}>
              <div className="row-body">
                <div className="row-title">
                  {r.name} <span className="club-code">{r.club}</span>
                </div>
                <div className="row-sub">{last.diff == null ? last.comp.title : `${gap(Math.abs(last.diff)).slice(1)} ${last.ahead ? 'd’avance' : 'de retard'} · ${last.comp.title}`}</div>
                <div className="duel-bar" aria-hidden="true">
                  <i style={{ width: `${(r.ahead / n) * 100}%` }} />
                </div>
              </div>
              <span className="duel" aria-label={`${athlete.first} devant ${r.ahead} fois sur ${n}`}>
                <b className={r.ahead * 2 > n ? 'up' : ''}>{r.ahead}</b> – {n - r.ahead}
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function SeasonCard({ athlete }: { athlete: Athlete }) {
  const s = useMemo(() => seasonRecap(athlete), [athlete]);
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const { recapImage, shareImage } = await import('../lib/recapImage');
      await shareImage(await recapImage(athlete, s), `saison-${s.name.replace('/', '-')}.png`);
    } catch {
      overlay.toast('L’image n’a pas pu être préparée', '⚠️');
    } finally {
      setBusy(false);
    }
  };
  if (!s.races) return null;
  return (
    <Section
      title={`Saison ${s.name}`}
      action={
        <button type="button" className="section-link with-icon" onClick={() => void share()} disabled={busy}>
          <Icon name="share" /> Partager
        </button>
      }
      footer="« Partager » prépare une image du bilan sur ce téléphone, à envoyer à la famille."
    >
      <div className="stats">
        <div className="card">
          <span>Compétitions</span>
          <b>{s.comps}</b>
          <small>{plural(s.races, 'course')}</small>
        </div>
        <div className="card">
          <span>Podiums</span>
          <b>{s.podiums}</b>
          <small>{s.wins ? plural(s.wins, 'victoire') : 'cette saison'}</small>
        </div>
        <div className="card">
          <span>Distance</span>
          <b>
            {(s.metres / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 1 })}
            <em> km</em>
          </b>
          <small>en compétition</small>
        </div>
      </div>
      {s.progress && s.progress.diff > 0 && (
        <div className="card pad gain">
          <span className="muted small">Progression depuis le début de saison</span>
          <p>
            {`${s.progress.from.beaten}\u00a0% → ${s.progress.to.beaten}\u00a0% de la catégorie derrière`} <b className="up">{`+${s.progress.diff}`}</b>
          </p>
        </div>
      )}
    </Section>
  );
}

export function AthleteFile({ athlete }: { athlete: Athlete }) {
  const wide = useWide();
  const { index } = useStore();
  const solo = soloOf(athlete);
  const s = useMemo(() => seasonRecap(athlete), [athlete]);
  const last = solo[0];
  const track = useTrackOf(athlete, last?.key);
  const goals = last ? goalsOf(last) : [];
  const rounds = (index?.comps ?? []).filter((c) => isRound(c) && c.results && seasonOf(c.date) === s.name);
  const done = rounds.filter((c) => athlete.races.some((r) => r.comp.id === c.id)).length;
  const podiums = athlete.races.filter((r) => r.place != null && r.place <= 3).sort((a, b) => a.place! - b.place!);
  const relays = athlete.races.filter((r) => r.relay).length;
  const curve = solo.filter((r) => r.beaten != null).length > 1;
  const side = (
    <>
      <div className="card file">
        <div className="hero">
          <Runner size={44} className="hero-runner" />
          <PhotoButton athlete={athlete} />
          <div className="hero-id">
            <i className="hero-gap" aria-hidden="true" />
            <p className="hero-first">{athlete.first}</p>
            <h2 className="hero-last">{athlete.last}</h2>
            <p className="hero-club">{CLUB.name}</p>
          </div>
          <div className="hero-tags">
            <span>{catName(athlete.cat, athlete.sex)}</span>
            <span className="line">Dossard {athlete.bib}</span>
            <FollowButton athlete={athlete} />
          </div>
        </div>
        <dl className="facts">
          {athlete.yob && (
            <div>
              <dt>{athlete.sex === 'W' ? 'Née en' : athlete.sex === 'M' ? 'Né en' : 'Naissance'}</dt>
              <dd>{athlete.yob}</dd>
            </div>
          )}
          <div>
            <dt>Courses</dt>
            <dd>{athlete.races.length}</dd>
          </div>
          <div>
            <dt>Podiums</dt>
            <dd>{podiums.length}</dd>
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
        {s.best && (
          <div className="file-part">
            <h3>Chiffres clés</h3>
            <div className="keys">
              <button type="button" onClick={() => navigate(perfPath(athlete.id, s.best!))}>
                <span>Meilleure place</span>
                <b>
                  {ordinal(s.best.place!, athlete.sex === 'W')}
                  <em> sur {s.best.of}</em>
                </b>
                <small>{s.best.comp.title}</small>
              </button>
              {s.pace && (
                <button type="button" onClick={() => navigate(perfPath(athlete.id, s.pace!.race))}>
                  <span>Meilleure allure</span>
                  <b>
                    {pace(s.pace.race.time!, s.pace.race.distance!).replace('/km', '')}
                    <em> /km</em>
                  </b>
                  <small>
                    {s.pace.race.comp.title} · {distance(s.pace.race.distance!)}
                  </small>
                </button>
              )}
            </div>
          </div>
        )}
        {podiums.length > 0 && (
          <div className="file-part">
            <h3>Palmarès</h3>
            {podiums.slice(0, 4).map((r) => (
              <button key={r.key} type="button" className="medal" onClick={() => navigate(perfPath(athlete.id, r))}>
                <span className={`medal-disc place-${r.place}`}>{r.place}</span>
                <span className="row-body">
                  <span className="row-title">{r.comp.title}</span>
                  <span className="row-sub">{[r.relay ? 'Relais' : r.event.title, seasonDay(r.comp.date)].join(' · ')}</span>
                </span>
                <Icon name="chevronRight" className="chev" />
              </button>
            ))}
          </div>
        )}
      </div>
      <Section title="Progression" footer={curve ? 'Chaque cross a sa distance et son terrain : la place dans la catégorie se compare mieux que le temps.' : undefined}>
        <ProgressChart races={athlete.races} feminine={athlete.sex === 'W'} />
        {!curve && <div className="card pad muted">{`La courbe s’affiche à partir de deux courses individuelles.${relays ? ` ${plural(relays, 'relais', 'relais')} jusqu’ici.` : ''}`}</div>}
      </Section>
      {last && goals.length > 0 && (
        <Section title="Objectifs" footer={`D’après la dernière course individuelle : ${last.comp.title}, ${ordinal(last.place!, athlete.sex === 'W')} sur ${last.of}.`}>
          <div className="list">
            {goals.map((g) => (
              <div className="row goal" key={g.place}>
                <span className={`goal-place${g.place <= 3 ? ` place-${g.place}` : ''}`}>{g.place}</span>
                <div className="row-body">
                  <div className="row-title">{g.label}</div>
                  <div className="row-sub">{last.distance ? `soit ${(g.gap / (last.distance / 1000)).toFixed(1).replace('.', ',')} s par km` : last.event.title}</div>
                </div>
                <span className="result-time">
                  <span className="time-big">{gap(g.gap).slice(1)}</span>
                  <span className="row-sub">à gagner</span>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
      <SeasonCard athlete={athlete} />
      {!wide && <Rivals athlete={athlete} />}
    </>
  );
  const meets = (
    <>
      <Activities athlete={athlete} />
      {last?.distance && last.time != null && (
        <Section title="Revoir la course" caption={`${last.comp.title} · ${last.event.title}`}>
          <Replay key={last.key} race={last} name={athlete.first} track={track} feminine={athlete.sex === 'W'} />
        </Section>
      )}
      <Section title="Résultats">
        <AthleteMeets athlete={athlete} />
      </Section>
      {wide && <Rivals athlete={athlete} />}
    </>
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
      <NavBar title="Athlète" subtitle="Fiche, progression et objectifs" wide={wide} action={<HeadActions />} />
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
