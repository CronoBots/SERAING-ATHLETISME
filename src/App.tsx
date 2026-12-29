import { type CSSProperties, useEffect, useState } from 'react';
import { APP_NAME } from './club';
import { runRefresh } from './components/bits';
import { Icon, type IconName } from './components/Icon';
import { openInvite } from './components/Invite';
import { openSearch } from './components/Search';
import { UiHost, overlay } from './components/ui';
import { refreshPush } from './lib/push';
import { smooth } from './lib/motion';
import { syncThemeColor } from './lib/theme';
import { navigate, useRoute } from './router';
import { Agenda } from './screens/Agenda';
import { ActivityScreen } from './screens/Activity';
import { AthleteScreen, AthleteTab } from './screens/Athlete';
import { AthletesScreen, ClubScreen, RecordsScreen } from './screens/Club';
import { Home } from './screens/Home';
import { PerformanceScreen } from './screens/Performance';
import { CompetitionScreen, RaceScreen, Results } from './screens/Results';
import { Settings } from './screens/Settings';
import { Welcome } from './screens/Welcome';
import { followed, getState, isRaceDay, openWith, startDemo, stopDemo, useStore } from './store';

const TABS: { id: string; path: string; label: string; icon: IconName }[] = [
  { id: 'home', path: '/', label: 'Accueil', icon: 'home' },
  { id: 'agenda', path: '/agenda', label: 'Agenda', icon: 'calendar' },
  { id: 'results', path: '/resultats', label: 'Résultats', icon: 'trophy' },
  { id: 'athlete', path: '/athlete', label: 'Athlète', icon: 'person' },
  { id: 'club', path: '/club', label: 'Club', icon: 'users' },
];

/** Une fiche ouverte depuis un onglet garde cet onglet en surbrillance. */
let lastTab = 'home';
function activeTab(path: string[]): string {
  const tab = { '': 'home', agenda: 'agenda', resultats: 'results', club: 'club', records: 'club', reglages: 'settings' }[path[0] ?? ''];
  if (tab) return (lastTab = tab);
  if (path[0] === 'athlete' && !path[1]) return (lastTab = 'athlete');
  return lastTab === 'settings' ? 'home' : lastTab;
}

function Screen({ path }: { path: string[] }) {
  const [a, b, c, d] = path;
  switch (a) {
    case 'agenda':
      return <Agenda />;
    case 'resultats':
      return <Results />;
    case 'competition':
      return <CompetitionScreen key={b} id={b} />;
    case 'course':
      return <RaceScreen key={c} comp={b} id={c} />;
    case 'athlete':
      return b ? <AthleteScreen key={b} id={b} /> : <AthleteTab />;
    case 'activite':
      return <ActivityScreen key={c} athlete={b} id={c} />;
    case 'performance':
      return <PerformanceScreen key={`${b}/${c}/${d}`} athlete={b} comp={c} event={d} />;
    case 'athletes':
      return <AthletesScreen />;
    case 'club':
      return <ClubScreen />;
    case 'records':
      return <RecordsScreen />;
    case 'reglages':
      return <Settings />;
    default:
      return <Home />;
  }
}

/** Onglet déjà affiché : la page remonte en haut. */
function openTab(path: string) {
  const here = location.hash.replace(/^#/, '').split('?')[0] || '/';
  if (here === path) window.scrollTo({ top: 0, behavior: smooth() });
  else navigate(path);
}

export function App() {
  const route = useRoute();
  const store = useStore();
  const { status, demo } = store;

  // Lien d'invitation ou démo ouvert alors que l'application tourne déjà
  const key = route.query.get('cle');
  const wantDemo = route.query.has('demo');
  useEffect(() => {
    if (!key && !wantDemo) return;
    navigate('/', { replace: true });
    if (key) void openWith(key).then((ok) => ok || overlay.toast('Ce lien n’ouvre pas l’application', '⚠️'));
    else startDemo();
  }, [key, wantDemo]);

  // Résultats relus au retour dans l'application, et chaque minute un jour de compétition
  useEffect(() => {
    let last = Date.now();
    const run = (gap: number) => {
      if (document.visibilityState !== 'visible' || Date.now() - last < gap) return;
      last = Date.now();
      void runRefresh(true);
    };
    const every = setInterval(() => run(isRaceDay() ? 60_000 : 15 * 60_000), 30_000);
    const back = () => run(30_000);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, []);

  const ready = status === 'ready';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ready && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('.sheet, .action-sheet')) openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  // Notifications : abonnement tenu à jour avec les athlètes suivis
  const mine = store.follow.join();
  useEffect(() => {
    if (ready && !demo) void refreshPush(followed(getState())).catch(() => {});
  }, [ready, demo, mine]);
  // Notification touchée alors que l'application est ouverte
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data?.ouvrir !== 'string') return;
      navigate(e.data.ouvrir || '/');
      void runRefresh(true);
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);

  // Nouvelle page : le focus passe à son titre, lu par les lecteurs d'écran
  const page = route.path.join('/');
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const h = document.querySelector<HTMLElement>('.main h1');
    h?.setAttribute('tabindex', '-1');
    h?.focus({ preventScroll: true });
  }, [page]);

  if (!ready)
    return (
      <>
        <Welcome />
        <UiHost />
      </>
    );

  const tab = activeTab(route.path);
  const at = TABS.findIndex((t) => t.id === tab);
  const pill = { '--i': Math.max(0, at) } as CSSProperties;
  return (
    <div className="app">
      <nav className="sidebar" aria-label="Navigation principale">
        <div className="side-tabs">
          <span className={`side-pill${at < 0 ? ' off' : ''}`} style={pill} aria-hidden="true" />
          {TABS.map((t) => (
            <button key={t.id} type="button" className={`side-item${tab === t.id ? ' active' : ''}`} onClick={() => openTab(t.path)} aria-current={tab === t.id ? 'page' : undefined}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className={`side-item side-settings${tab === 'settings' ? ' active' : ''}`} onClick={() => navigate('/reglages')} aria-current={tab === 'settings' ? 'page' : undefined}>
          <Icon name="gear" />
          Réglages
        </button>
        <div className="sidebar-foot">{APP_NAME}</div>
      </nav>
      <main className="main" key={page || 'home'}>
        {demo && (
          <div className="demo-bar" role="region" aria-label="Démonstration">
            <b>Démo</b>
            <span>Athlètes fictifs</span>
            <button type="button" className="round" onClick={() => openInvite(true)} aria-label="Partager la démo">
              <Icon name="share" />
            </button>
            <button type="button" onClick={stopDemo}>
              Quitter
            </button>
          </div>
        )}
        <Screen path={route.path} />
      </main>
      <div className="tabbar-fade" aria-hidden="true" />
      <nav className="tabbar" aria-label="Navigation principale">
        <span className={`tab-pill${at < 0 ? ' off' : ''}`} style={pill} aria-hidden="true" />
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => openTab(t.path)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
      <ScrollTop />
      <UiHost />
    </div>
  );
}

/** Bouton « Remonter », et couleur de la zone de l'heure selon que l'en-tête rouge est visible ou non. */
function ScrollTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setShow(window.scrollY > window.innerHeight * 0.8);
        const head = document.querySelector('.page-head');
        // Pas d'en-tête : rouge pendant l'écran d'ouverture, couleur du fond ensuite
        document.documentElement.classList.toggle('past-head', head ? head.getBoundingClientRect().bottom <= 8 : !document.getElementById('splash'));
        syncThemeColor();
      });
    };
    onScroll();
    const later = setTimeout(onScroll, 1200);
    const onRoute = () => {
      onScroll();
      setTimeout(onScroll, 450);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', onRoute);
    // Retour dans l'application après une pause : iOS peut avoir bougé la page sans prévenir
    window.addEventListener('pageshow', onScroll);
    document.addEventListener('visibilitychange', onScroll);
    return () => {
      clearTimeout(later);
      window.removeEventListener('pageshow', onScroll);
      document.removeEventListener('visibilitychange', onScroll);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('hashchange', onRoute);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <button type="button" className={`scroll-top${show ? ' show' : ''}`} aria-label="Remonter en haut de la page" aria-hidden={!show} tabIndex={show ? 0 : -1} onClick={() => window.scrollTo({ top: 0, behavior: smooth() })}>
      <Icon name="arrowUp" />
    </button>
  );
}
