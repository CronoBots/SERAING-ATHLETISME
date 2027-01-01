import { useMemo } from 'react';
import { capital, fromISO, longDate, monthYear, toISO, todayISO } from '../lib/format';
import { useKept } from '../lib/kept';
import { hour, trainingsOn } from '../lib/trainings';
import { navigate } from '../router';
import type { CalendarEvent, ClubInfo, CompInfo } from '../types';
import { openEvent } from './EventSheet';
import { Icon } from './Icon';

interface Item {
  kind: CalendarEvent['kind'] | 'training';
  title: string;
  sub: string;
  open?: () => void;
}

/** Mois en grille : compétitions passées et à venir, entraînements habituels des catégories choisies. */
export function MonthCalendar({ club, comps, cats }: { club: ClubInfo; comps: CompInfo[]; cats: Set<string> }) {
  const today = todayISO();
  const [month, setMonth] = useKept('mois', today.slice(0, 7));
  const [day, setDay] = useKept('jour', today);
  const itemsOn = useMemo(() => {
    const events = new Map<string, Item[]>();
    const add = (iso: string, item: Item) => events.set(iso, [...(events.get(iso) ?? []), item]);
    for (const c of comps) add(c.date, { kind: 'cross', title: c.title, sub: c.results ? 'Voir les résultats' : 'Résultats à venir', open: () => navigate(`/competition/${c.id}`) });
    for (const e of club.calendar as CalendarEvent[]) {
      if (comps.some((c) => c.date === e.start) && e.kind === 'cross') continue;
      for (let iso = e.start; iso <= (e.end ?? e.start); ) {
        add(iso, { kind: e.kind, title: e.name, sub: e.place, open: () => openEvent(e) });
        const d = fromISO(iso);
        d.setDate(d.getDate() + 1);
        iso = toISO(d);
      }
    }
    return (iso: string): Item[] => [
      ...(events.get(iso) ?? []),
      ...trainingsOn(club, iso)
        .filter(({ g }) => iso >= today && (!cats.size || g.cats.some((c) => cats.has(c))))
        .map(({ g, x }): Item => ({ kind: 'training', title: `Entraînement · ${hour(x.from)} – ${hour(x.to)}`, sub: g.group })),
    ];
  }, [club, comps, cats, today]);

  const first = fromISO(`${month}-01`);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return toISO(d);
  });
  const weeks = days[35].slice(0, 7) === month ? 6 : 5;
  const move = (n: number) => {
    const d = new Date(first);
    d.setMonth(d.getMonth() + n);
    const m = toISO(d).slice(0, 7);
    setMonth(m);
    setDay(m === today.slice(0, 7) ? today : `${m}-01`);
  };
  const list = itemsOn(day);
  return (
    <div className="card month">
      <div className="month-head">
        <button type="button" onClick={() => move(-1)} aria-label="Mois précédent">
          <Icon name="chevronLeft" />
        </button>
        <h2 aria-live="polite">{capital(monthYear(`${month}-01`))}</h2>
        <button type="button" onClick={() => move(1)} aria-label="Mois suivant">
          <Icon name="chevronRight" />
        </button>
      </div>
      <div className="month-grid" aria-hidden="true">
        {['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="month-grid days">
        {days.slice(0, weeks * 7).map((iso) => {
          const items = itemsOn(iso);
          const kinds = [...new Set(items.map((x) => x.kind))];
          return (
            <button
              key={iso}
              type="button"
              className={`${iso.slice(0, 7) === month ? '' : 'out'}${iso === today ? ' today' : ''}${iso === day ? ' on' : ''}${kinds.includes('cross') ? ' race' : ''}${kinds.some((k) => k !== 'training') ? ' busy' : ''}`}
              aria-pressed={iso === day}
              aria-label={`${longDate(iso)}${items.length ? ` : ${items.map((x) => x.title).join(', ')}` : ''}`}
              onClick={() => setDay(iso)}
            >
              <b>{fromISO(iso).getDate()}</b>
              <i>
                {kinds.map((k) => (
                  <span key={k} className={`dot-${k}`} />
                ))}
              </i>
            </button>
          );
        })}
      </div>
      <p className="month-key" aria-hidden="true">
        <span className="dot-cross" /> Cross <span className="dot-indoor" /> En salle <span className="dot-training" /> Entraînement
      </p>
      <div className="month-day">
        <h3>{day === today ? 'Aujourd’hui' : capital(longDate(day))}</h3>
        {list.map((x) => {
          const body = (
            <>
              <span className={`dot-${x.kind}`} aria-hidden="true" />
              <span className="row-body">
                <span className="row-title">{x.title}</span>
                <span className="row-sub">{x.sub}</span>
              </span>
              {x.open && <Icon name="chevronRight" className="chev" />}
            </>
          );
          return x.open ? (
            <button key={x.title + x.sub} type="button" className="day-item" onClick={x.open}>
              {body}
            </button>
          ) : (
            <div key={x.title + x.sub} className="day-item">
              {body}
            </div>
          );
        })}
        {!list.length && <p className="muted">Rien de prévu ce jour-là.</p>}
      </div>
    </div>
  );
}
