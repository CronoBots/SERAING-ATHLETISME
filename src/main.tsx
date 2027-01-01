import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initTheme } from './lib/theme';
import { getState, keyFrom, openWith, openCopies, startDemo } from './store';
import { runRefresh } from './components/bits';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles/global.css';

initTheme();

// La clé du lien d'invitation est lue une fois, puis retirée de l'adresse (historique, captures d'écran)
const href = location.href;
const key = keyFrom(href);
const demo = /[?&]demo\b/.test(href);
if (key || demo)
  try {
    history.replaceState(null, '', `${location.pathname}#/`);
    dispatchEvent(new HashChangeEvent('hashchange'));
  } catch {
    /* adresse inchangée */
  }

const first = demo ? Promise.resolve(startDemo()) : key ? openWith(key) : openCopies().then((ready) => {
        // Déjà lu sur le téléphone : l'écran s'ouvre, le réseau met à jour ensuite
        const update = runRefresh(true);
        return ready ? undefined : update;
      });
const fonts = Promise.allSettled(['400 16px Barlow', '600 16px Barlow', '700 16px "Barlow Condensed"', '800 16px "Barlow Condensed"'].map((f) => document.fonts.load(f)));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// L'écran d'ouverture attend les données et les polices, 4 secondes au plus
void Promise.race([Promise.allSettled([first, fonts]), wait(4000)]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  const splash = document.getElementById('splash');
  setTimeout(() => {
    splash?.classList.add('hide');
    setTimeout(() => splash?.remove(), 400);
  }, Math.max(0, (getState().follow.length ? 300 : 700) - performance.now()));
});

// Morceau de l'application introuvable (version remplacée pendant qu'elle était ouverte) : elle se recharge, une fois par minute au plus
window.addEventListener('vite:preloadError', () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('sa-relance')) < 60_000) return;
    sessionStorage.setItem('sa-relance', String(Date.now()));
    location.reload();
  } catch {
    /* stockage refusé : pas de relance, pour ne pas tourner en boucle */
  }
});

if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  // Nouvelle version : la page se recharge quand l'application passe en arrière-plan, jamais sous les yeux
  const had = !!navigator.serviceWorker.controller;
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Première visite : les données lues avant l'arrivée du service worker sont redemandées, pour qu'il en garde la copie
    if (!had && !done) {
      done = true;
      const seen = new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.includes('/data/')));
      setTimeout(() => seen.forEach((u) => void fetch(u).catch(() => {})), 1500);
    }
    if (done) return;
    done = true;
    // Une fenêtre ouverte (ajout d'une course, pendant le passage chez Strava) n'est pas perdue : ce sera la fois suivante
    const reload = () => document.visibilityState === 'hidden' && !document.querySelector('.sheet, .action-sheet') && location.reload();
    document.addEventListener('visibilitychange', reload);
    reload();
  });
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void reg.update().catch(() => {})))
      .catch(() => {});
  });
}
