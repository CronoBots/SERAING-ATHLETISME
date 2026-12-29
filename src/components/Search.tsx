import { useMemo, useState } from 'react';
import { fold } from '../lib/format';
import { navigate } from '../router';
import { useStore } from '../store';
import { Icon } from './Icon';
import { athleteSub, compSub } from './bits';
import { Avatar, Empty, SheetLayout, overlay } from './ui';

export function SearchField({ value, onChange, label, autoFocus }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean }) {
  return (
    <div className="search-field">
      <Icon name="search" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} autoFocus={autoFocus} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" />
    </div>
  );
}

/** Tous les mots cherchés sont présents, dans n'importe quel ordre. */
export const matches = (q: string, ...texts: string[]) => {
  const hay = fold(texts.join(' '));
  return fold(q)
    .split(/\s+/)
    .every((w) => hay.includes(w));
};

function SearchSheet({ close }: { close: () => void }) {
  const { athletes, index, comps } = useStore();
  const [q, setQ] = useState('');
  const found = useMemo(() => {
    if (q.trim().length < 2) return null;
    return {
      athletes: athletes.filter((a) => matches(q, a.name)).slice(0, 12),
      comps: (index?.comps ?? []).filter((c) => comps.has(c.id) && matches(q, c.title, c.place, c.organizer)).slice(0, 8),
    };
  }, [q, athletes, index, comps]);
  const go = (to: string) => {
    close();
    navigate(to);
  };
  return (
    <SheetLayout title="Rechercher" onCancel={close} cancelLabel="Fermer">
      <div className="sheet-search">
        <SearchField value={q} onChange={setQ} label="Athlète ou compétition" autoFocus />
      </div>
      {!found ? (
        <p className="section-foot">Tapez au moins deux lettres d’un prénom, d’un nom ou d’une compétition.</p>
      ) : found.athletes.length + found.comps.length === 0 ? (
        <Empty icon="search" title="Aucun résultat" text="Vérifiez l’orthographe ou essayez une partie du nom." />
      ) : (
        <div className="list">
          {found.athletes.map((a) => (
            <button key={a.id} type="button" className="row" onClick={() => go(`/athlete/${a.id}`)}>
              <Avatar athlete={a} size={34} />
              <span className="row-body">
                <span className="row-title">{a.name}</span>
                <span className="row-sub">{athleteSub(a)}</span>
              </span>
            </button>
          ))}
          {found.comps.map((c) => (
            <button key={c.id} type="button" className="row" onClick={() => go(`/competition/${c.id}`)}>
              <span className="row-icon">
                <Icon name="flag" />
              </span>
              <span className="row-body">
                <span className="row-title">{c.title}</span>
                <span className="row-sub">{compSub(c)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </SheetLayout>
  );
}
export const openSearch = () => {
  overlay.sheet((close) => <SearchSheet close={close} />);
};
