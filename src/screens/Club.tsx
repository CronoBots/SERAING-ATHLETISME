import { useMemo, useState } from 'react';
import { CLUB } from '../club';
import { AthleteRow, HeadActions } from '../components/bits';
import { useWide } from '../components/Desk';
import { SearchField, matches } from '../components/Search';
import { openInvite } from '../components/Invite';
import { Empty, NavBar, Row, Section, Segmented } from '../components/ui';
import { capital, plural } from '../lib/format';
import { CATS, catPlural, tally } from '../lib/model';
import { navigate } from '../router';
import { useStore } from '../store';
import { Tiles } from './Home';
import { Trainings } from './Agenda';

export function ClubScreen() {
  const s = useStore();
  const wide = useWide();
  const t = useMemo(() => tally(s.athletes), [s.athletes]);
  const left = (
    <>
      <Section title="Saison de cross" footer="Résultats publiés par AB Timing. Une équipe de relais compte pour un départ.">
        <div className="card">
          <Tiles items={[{ label: 'Athlètes', value: t.athletes }, { label: 'Départs', value: t.starts }, { label: 'Podiums', value: t.podiums, sub: plural(t.wins, 'victoire') }]} />
        </div>
      </Section>
      <Section title="Le club en chiffres">
        <div className="list">
          <Row icon="users" title="Athlètes" sub="Par catégorie, avec leurs résultats" value={s.athletes.length} chevron onClick={() => navigate('/athletes')} />
          <Row icon="trophy" title="Records du club" sub="Des benjamins aux masters" value={s.records.length || undefined} chevron onClick={() => navigate('/records')} />
          {!s.demo && <Row icon="qr" title="Inviter une famille" sub="Lien ou QR code d’invitation" chevron onClick={() => openInvite()} />}
        </div>
      </Section>
      <Trainings />
    </>
  );
  const right = (
    <>
      {s.news.length > 0 && (
        <Section title="Nouvelles du club">
          <div className="list">
            {s.news.slice(0, 6).map((n) => (
              <Row key={n.url} title={n.title} href={n.url} external />
            ))}
          </div>
        </Section>
      )}
      {s.club && (
        <Section title="Secrétariat" footer={s.club.officeNote}>
          <div className="list">
            {s.club.office.map((o) => (
              <Row key={o.when} title={o.when} value={o.time} />
            ))}
            <Row icon="call" title={CLUB.phone} href={`tel:${CLUB.phone.replace(/\s/g, '')}`} />
          </div>
        </Section>
      )}
      <Section title="Adresse et liens" footer={CLUB.sections.join(' · ')}>
        <div className="list">
          <Row icon="pin" title={CLUB.address} sub="Piste du Bois de l’Abbaye" href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(CLUB.address)}`} external />
          <Row title="Site du club" href={CLUB.website} external />
          <Row title="S’inscrire au club" sub="Cotisations et essais gratuits" href={CLUB.signup} external />
          <Row title="Facebook" href={CLUB.facebook} external />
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
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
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
            <Empty level={2} icon="search" title="Aucun athlète" text="La liste réunit les athlètes qui ont au moins un résultat cette saison." />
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
  const [sex, setSex] = useState<'W' | 'M'>('W');
  const [cat, setCat] = useState('BEN');
  const [q, setQ] = useState('');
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
