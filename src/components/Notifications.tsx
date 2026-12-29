import { useEffect, useRef, useState } from 'react';
import { PushError, type PushPrefs, type PushState, disablePush, enablePush, permissionGranted, pushAdvice, pushHelpSteps, pushPrefs, pushState, refreshPush, reportPushProblem, savePushPrefs, watchPermission } from '../lib/push';
import { navigate } from '../router';
import { followed, getState, useStore } from '../store';
import { Icon } from './Icon';
import { Avatar, Section, Segmented, SheetLayout, Toggle, overlay } from './ui';

function HelpSheet({ close, onGranted }: { close: () => void; onGranted: () => void }) {
  useEffect(
    () =>
      watchPermission(() => {
        if (!permissionGranted()) return;
        close();
        onGranted();
      }),
    [close, onGranted],
  );
  return (
    <SheetLayout title="Autoriser les notifications" onCancel={close} cancelLabel="Fermer">
      <p className="muted">Le téléphone n’a pas donné son accord. Après un refus, il ne repose plus la question&nbsp;: il faut passer par ses réglages.</p>
      <ol className="card pad steps">
        {pushHelpSteps().map((s) => (
          <li key={s.title}>
            {s.title}
            {s.note && <span className="row-sub">{s.note}</span>}
          </li>
        ))}
      </ol>
    </SheetLayout>
  );
}

const BLOCKED: Partial<Record<PushState, string>> = { inapp: 'Ouvrez l’application dans le navigateur', install: 'Installez d’abord l’application', unsupported: 'Notifications indisponibles ici' };

export function NotificationsSection() {
  const s = useStore();
  const mine = followed(s);
  const [state, setState] = useState(pushState);
  const [prefs, setPrefs] = useState(pushPrefs);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  /** Activation demandée et pas encore aboutie : reprise dès que l'autorisation est donnée. */
  const wanted = useRef(false);

  const help = () => overlay.sheet((close) => <HelpSheet close={close} onGranted={() => resume.current()} />);
  const turn = async (on: boolean) => {
    wanted.current = on;
    setBusy(true);
    setProblem('');
    try {
      if (on) {
        const next = await enablePush(followed(getState()));
        if (next === 'denied') {
          reportPushProblem('refusee');
          help();
        } else {
          wanted.current = false;
          overlay.toast('Notifications activées', '🔔');
        }
      } else await disablePush();
    } catch (e) {
      const known = e instanceof PushError ? e : null;
      setProblem(known?.message ?? 'Activation impossible pour le moment. Réessayez.');
      reportPushProblem(known?.stage ?? 'inattendue', known ? known.detail : String(e));
      if (known?.stage.startsWith('autorisation')) help();
    } finally {
      setBusy(false);
      setState(pushState());
    }
  };
  const resume = useRef(() => {});
  resume.current = () => {
    const now = pushState();
    setState(now);
    if (wanted.current && !busy && now === 'off' && permissionGranted()) void turn(true);
  };
  useEffect(() => watchPermission(() => resume.current()), []);

  const blocked = pushAdvice(state);
  const tap = (on: boolean) => {
    if (s.demo) return overlay.toast('Démonstration : disponible avec le lien du club', '🔔');
    if (on && state === 'denied') {
      wanted.current = true;
      return void help();
    }
    if (on && blocked) return overlay.actions({ title: BLOCKED[state], message: blocked, actions: [], cancelLabel: 'Compris' });
    void turn(on);
  };
  const change = (p: PushPrefs) => {
    setPrefs(p);
    if (s.demo) return;
    savePushPrefs(p);
    refreshPush(followed(getState())).catch(() => overlay.toast('Choix enregistré, envoyé dès que le téléphone est en ligne', '⚠️'));
  };
  return (
    <Section title="Notifications" footer={<span role="status">{busy && !wanted.current ? 'Désactivation…' : busy ? 'Touchez « Autoriser » dans la fenêtre qui s’affiche.' : problem || blocked || 'Les résultats arrivent quelques minutes après leur publication. Rappels de la veille : vers 19 h 30 ; du jour même : le matin.'}</span>}>
      <div className="list">
        <div className="row field">
          <span className="row-title grow strong">Recevoir les notifications</span>
          <Toggle on={state === 'on' && !s.demo} onChange={tap} label="Recevoir les notifications" disabled={busy} />
        </div>
        <div className="row field wrap">
          <span className="row-title grow">Résultats</span>
          <Segmented
            value={prefs.results}
            onChange={(results) => change({ ...prefs, results })}
            ariaLabel="Résultats notifiés"
            options={[
              { id: 'all', label: 'Tous' },
              { id: 'podium', label: 'Podiums' },
              { id: 'none', label: 'Aucun' },
            ]}
          />
        </div>
        {(mine.length > 1 || mine.some((a) => prefs.muted.includes(a.id))) &&
          prefs.results !== 'none' &&
          mine.map((a) => (
            <div className="row field" key={a.id}>
              <Avatar athlete={a} size={30} />
              <span className="row-title grow">{a.name}</span>
              <Toggle on={!prefs.muted.includes(a.id)} onChange={(on) => change({ ...prefs, muted: on ? prefs.muted.filter((x) => x !== a.id) : [...prefs.muted, a.id] })} label={`Notifications pour ${a.name}`} />
            </div>
          ))}
        <div className="row field">
          <span className="row-title grow">Rappel la veille d’un cross</span>
          <Toggle on={prefs.cross} onChange={(cross) => change({ ...prefs, cross })} label="Rappel la veille d’un cross" />
        </div>
        <div className="row field">
          <span className="row-title grow">Nouvelles du club</span>
          <Toggle on={prefs.club} onChange={(club) => change({ ...prefs, club })} label="Nouvelles du club" />
        </div>
        <div className="row field wrap">
          <span className="row-body">
            <span className="row-title">Rappel des entraînements</span>
            <span className="row-sub">Horaires habituels, pour les groupes choisis</span>
          </span>
          <Segmented
            value={prefs.trainings}
            onChange={(trainings) => change({ ...prefs, trainings })}
            ariaLabel="Rappel des entraînements"
            options={[
              { id: 'eve', label: 'La veille' },
              { id: 'day', label: 'Le jour' },
              { id: 'none', label: 'Aucun' },
            ]}
          />
        </div>
        {prefs.trainings !== 'none' &&
          s.club?.trainings.map((g) => {
            const from = mine.filter((a) => g.cats.includes(a.cat) && !prefs.muted.includes(a.id)).map((a) => a.first);
            const on = from.length > 0 || g.cats.some((c) => prefs.cats.includes(c));
            return (
              <div className="row field" key={g.group}>
                <span className="row-body">
                  <span className="row-title">{g.group}</span>
                  <span className="row-sub">{from.length ? `Groupe de ${from.join(', ')}` : g.detail}</span>
                </span>
                <Toggle on={on} disabled={from.length > 0} onChange={(add) => change({ ...prefs, cats: [...prefs.cats.filter((c) => !g.cats.includes(c)), ...(add ? g.cats : [])] })} label={`Rappel pour ${g.group}`} />
              </div>
            );
          })}
      </div>
    </Section>
  );
}

const HIDDEN = 'sa-notifs-masque';
/** Accueil : propose les notifications une fois un athlète choisi, jusqu'à la réponse. */
export function PushCard() {
  const { demo } = useStore();
  const [show, setShow] = useState(() => {
    try {
      return !localStorage.getItem(HIDDEN) && ['off', 'install'].includes(pushState());
    } catch {
      return false;
    }
  });
  if (!show || demo) return null;
  const hide = () => {
    try {
      localStorage.setItem(HIDDEN, '1');
    } catch {
      /* stockage refusé */
    }
    setShow(false);
  };
  return (
    <div className="list">
      <div className="row">
        <span className="row-icon">
          <Icon name="bell" />
        </span>
        <span className="row-body">
          <span className="row-title strong">Recevoir ses résultats</span>
          <span className="row-sub">Une notification dès qu’ils sont publiés</span>
        </span>
        <button type="button" className="section-link" onClick={() => navigate('/reglages')}>
          Activer
        </button>
        <button type="button" className="follow-btn" onClick={hide} aria-label="Ne plus proposer">
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
