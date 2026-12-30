import { type ReactNode, useMemo, useState } from 'react';
import { CLUB } from '../club';
import { AthleteRow, HeadActions } from '../components/bits';
import { useWide } from '../components/Desk';
import { Kit, mapLink } from '../components/EventSheet';
import { Icon, type IconName } from '../components/Icon';
import { SearchField, matches } from '../components/Search';
import { openInvite } from '../components/Invite';
import { Avatar, Empty, NavBar, Row, Section, Segmented } from '../components/ui';
import { capital, dayMonth, daysBetween, plural, todayISO } from '../lib/format';
import { medalTable, seasonOf } from '../lib/insights';
import { useKept } from '../lib/kept';
import { type Athlete, CATS, catName, catPlural, tally } from '../lib/model';
import { navigate } from '../router';
import { useStore } from '../store';
import { Tiles } from './Home';
import { Trainings } from './Agenda';

/** Une information à déplier. */
function Fold({ icon, title, sub, children }: { icon: IconName; title: string; sub: string; children: ReactNode }) {
  return (
    <details className="fold">
      <summary className="row">
        <span className="row-icon">
          <Icon name={icon} />
        </span>
        <span className="row-body">
          <span className="row-title">{title}</span>
          <span className="row-sub">{sub}</span>
        </span>
        <Icon name="chevronDown" className="chev" />
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

function Medals({ athletes, season }: { athletes: Athlete[]; season: string }) {
  const [all, setAll] = useState(false);
  const table = useMemo(() => medalTable(athletes, season), [athletes, season]);
  if (!table.length) return null;
  return (
    <Section title="Podiums de la saison" footer="Courses individuelles et relais, dans la catégorie de l’athlète.">
      <div className="list">
        {(all ? table : table.slice(0, 5)).map(({ athlete, medals }) => (
          <button key={athlete.id} type="button" className="row" onClick={() => navigate(`/athlete/${athlete.id}`)}>
            <Avatar athlete={athlete} size={36} />
            <span className="row-body">
              <span className="row-title">{athlete.name}</span>
              <span className="row-sub">{catName(athlete.cat, athlete.sex)}</span>
            </span>
            <span className="medals" aria-label={`${plural(medals[0], 'victoire')}, ${medals[1]} fois 2e, ${medals[2]} fois 3e`}>
              {medals.map((n, i) => (n ? <span key={i} className={`place-${i + 1}`}>{n}</span> : null))}
            </span>
          </button>
        ))}
        {!all && table.length > 5 && (
          <button type="button" className="row more" onClick={() => setAll(true)}>
            Voir les {table.length} athlètes
          </button>
        )}
      </div>
    </Section>
  );
}

export function ClubScreen() {
  const s = useStore();
  const wide = useWide();
  const season = seasonOf(s.index?.comps[0]?.date ?? todayISO());
  const t = useMemo(() => tally(s.athletes, (r) => seasonOf(r.comp.date) === season), [s.athletes, season]);
  const today = todayISO();
  const left = (
    <>
      <Section title={`Saison ${season}`} footer="Résultats publiés par AB Timing. Une équipe de relais compte pour un départ.">
        <div className="card">
          <Tiles items={[{ label: 'Athlètes', value: t.athletes }, { label: 'Départs', value: t.starts }, { label: 'Podiums', value: t.podiums, sub: plural(t.wins, 'victoire') }]} />
        </div>
      </Section>
      <Section>
        <div className="list">
          <Row icon="users" title="Athlètes" sub="Par catégorie, avec leurs résultats" value={s.athletes.length} chevron onClick={() => navigate('/athletes')} />
          <Row icon="trophy" className="ic-gold" title="Records du club" sub="Des benjamins aux masters" value={s.records.length || undefined} chevron onClick={() => navigate('/records')} />
          {!s.demo && <Row icon="qr" className="ic-ink" title="Inviter une famille" sub="Lien ou QR code d’invitation" chevron onClick={() => openInvite()} />}
        </div>
      </Section>
      <Medals athletes={s.athletes} season={season} />
      <Trainings />
    </>
  );
  const right = (
    <>
      {s.news.length > 0 && (
        <Section title="Nouvelles du club">
          <div className="list">
            {s.news.slice(0, 5).map((n) => (
              <Row key={n.url} title={n.title} sub={dayMonth(n.date)} value={daysBetween(n.date, today) <= 7 ? <span className="badge new">Nouveau</span> : undefined} href={n.url} external />
            ))}
          </div>
        </Section>
      )}
      {s.club && (
        <Section title="Bon à savoir">
          <div className="list">
            <Fold icon="clipboard" title="Dans le sac pour un cross" sub="Équipement et dossard">
              <Kit />
            </Fold>
            <Fold icon="info" title="Secrétariat" sub={s.club.office.map((o) => o.when.toLowerCase()).slice(0, 2).join(' et ')}>
              <dl className="hours">
                {s.club.office.map((o) => (
                  <div key={o.when}>
                    <dt>{o.when}</dt>
                    <dd>{o.time}</dd>
                  </div>
                ))}
              </dl>
              <p className="kit-note">{s.club.officeNote}</p>
            </Fold>
          </div>
        </Section>
      )}
      <Section title="Contact et liens" footer={CLUB.sections.join(' · ')}>
        <div className="list">
          <Row icon="call" className="ic-green" title={CLUB.phone} sub="Appeler le club" href={`tel:${CLUB.phone.replace(/\s/g, '')}`} />
          <Row icon="pin" title={CLUB.address} sub="Piste du Bois de l’Abbaye" {...mapLink(CLUB.address)} external />
          <Row icon="edit" className="ic-gold" title="S’inscrire au club" sub="Cotisations et essais gratuits" href={CLUB.signup} external />
          <Row icon="link" className="ic-ink" title="Site du club" href={CLUB.website} external />
          <Row icon="users" className="ic-blue" title="Facebook" href={CLUB.facebook} external />
        </div>
      </Section>
    </>
  );
  return (
    <>
      <NavBar title="Club" subtitle={CLUB.name} wide={wide} action={<HeadActions />} />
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

export function AthletesScreen() {
  const { athletes } = useStore();
  const wide = useWide();
  const [q, setQ] = useKept('recherche', '');
  const [cat, setCat] = useKept('categorie', '');
  const cats = CATS.filter((c) => athletes.some((a) => a.cat === c));
  const found = athletes.filter((a) => (!cat || a.cat === cat) && (!q.trim() || matches(q, a.name)));
  return (
    <>
      <NavBar title="Athlètes" subtitle="Touchez le cœur pour suivre un athlète" back="/club" wide={wide} />
      <div className={`page${wide ? ' wide' : ''}`}>
        <SearchField value={q} onChange={setQ} label="Prénom ou nom" />
        <div className="chips" role="group" aria-label="Catégorie">
          {['', ...cats].map((c) => (
            <button key={c} type="button" className={`chip${cat === c ? ' active' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c ? catPlural(c) : 'Toutes'}
            </button>
          ))}
        </div>
        {!found.length && (
          <div className="card">
            <Empty level={2} icon="search" title="Pas encore dans la liste" text="Un athlète apparaît après son premier cross chronométré par AB Timing. En attendant, le rappel de ses entraînements s’active dans Réglages." />
          </div>
        )}
        <div className={wide ? 'columns' : undefined}>
          {cats
            .map((c) => ({ c, list: found.filter((a) => a.cat === c) }))
            .filter((g) => g.list.length)
            .map(({ c, list }) => (
              <Section key={c} title={catPlural(c)} action={<span className="muted small">{list.length}</span>}>
                <div className="list">
                  {list.map((a) => (
                    <AthleteRow key={a.id} athlete={a} />
                  ))}
                </div>
              </Section>
            ))}
        </div>
      </div>
    </>
  );
}

export function RecordsScreen() {
  const { records } = useStore();
  const wide = useWide();
  const [sex, setSex] = useKept<'W' | 'M'>('sexe', 'W');
  const [cat, setCat] = useKept('categorie', 'BEN');
  const [q, setQ] = useKept('recherche', '');
  const cats = [...new Set(records.filter((r) => r.sex === sex).map((r) => r.cat))];
  const searching = q.trim().length > 1;
  const current = cats.includes(cat) ? cat : cats[0];
  const list = records.filter((r) => (searching ? matches(q, r.event, r.athlete) : r.sex === sex && r.cat === current));
  const label = (c: string) => (c === 'TC' ? 'Toutes catégories' : catPlural(c));
  return (
    <>
      <NavBar title="Records du club" subtitle="Records officiels publiés par le club" back="/club" wide={wide} />
      <div className={`page${wide ? ' wide' : ''}`}>
        <SearchField value={q} onChange={setQ} label="Épreuve ou athlète" />
        {!searching && (
          <>
            <Segmented
              value={sex}
              onChange={setSex}
              ariaLabel="Filles ou garçons"
              options={[
                { id: 'W', label: 'Filles et dames' },
                { id: 'M', label: 'Garçons et hommes' },
              ]}
            />
            <div className="chips" role="group" aria-label="Catégorie">
              {cats.map((c) => (
                <button key={c} type="button" className={`chip${current === c ? ' active' : ''}`} aria-pressed={current === c} onClick={() => setCat(c)}>
                  {label(c)}
                </button>
              ))}
            </div>
          </>
        )}
        {list.length ? (
          <div className="list">
            {list.map((r, i) => (
              <div className="row record" key={i}>
                <div className="row-body">
                  <div className="row-title">{r.event}</div>
                  <div className="row-sub">
                    {[r.athlete, r.year, searching ? capital(r.group.toLowerCase()) : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <span className="time-big">{r.perf.replace(/''/g, '"')}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="card">
            <Empty level={2} icon="trophy" title="Aucun record" text={searching ? 'Essayez un autre nom ou une autre épreuve.' : 'Les records arrivent avec la prochaine mise à jour.'} />
          </div>
        )}
        <p className="section-foot">
          Source : <a href={CLUB.website}>seraingathle.com</a>
        </p>
      </div>
    </>
  );
}
