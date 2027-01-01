/* Service worker Seraing Athlétisme — généré au build (voir vite.config.ts). */
const CACHE = 'seraing-__CACHE_VERSION__';
const PRECACHE = __PRECACHE_FILES__;
// Données du club (data/) : cache à part, gardé d'une version à l'autre (sinon chaque mise à jour
// effaçait la copie hors connexion du calendrier et des temps limites)
const DATA_CACHE = 'seraing-data';
// Ouverture : au-delà de ce délai sans réponse du réseau (signal faible), la copie en cache s'affiche
const NAV_TIMEOUT = 3000;
// Données : même principe ; la copie rendue porte l'en-tête COPY, et l'application relit un peu plus tard
const DATA_TIMEOUT = 4000;
// Un premier fichier n'a pas répondu : pendant 20 secondes, les suivants n'attendent presque plus
let slowUntil = 0;
const slow = () => (slowUntil = Date.now() + 20_000);
const COPY = 'x-copie';
// GitHub Pages annonce « Vary » : sans effet sur nos fichiers, la copie sert toujours
const ANY = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Fichiers relus sur le serveur, pas dans la copie du navigateur (gardée 10 minutes) : une nouvelle version
      // ne doit pas garder l'ancien manifeste ni l'ancienne icône
      .then((cache) => {
        const url = (u) => new URL(u, self.location).href;
        // Nom avec empreinte : le contenu ne change jamais, une copie déjà sur le téléphone est reprise (polices, plans)
        const fixed = (u) => u.startsWith('./assets/');
        return Promise.all([
          cache.addAll(PRECACHE.filter((u) => !fixed(u)).map((u) => new Request(url(u), { cache: 'reload' }))),
          ...PRECACHE.filter(fixed).map((u) => caches.match(url(u), ANY).then((have) => (have ? cache.put(url(u), have) : cache.add(url(u))))),
        ]);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('seraing-') && k !== CACHE && k !== DATA_CACHE)
            .map((k) => keepData(k).catch(() => {}).then(() => caches.delete(k))),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Copies des données rangées par une version précédente dans son propre cache : reprises dans
// le cache des données avant sa suppression (une copie plus récente déjà présente est gardée)
function keepData(name) {
  return Promise.all([caches.open(name), caches.open(DATA_CACHE)]).then(([old, data]) =>
    old.keys().then((reqs) =>
      Promise.all(
        reqs
          .filter((r) => new URL(r.url).pathname.includes('/data/'))
          .map((r) => data.match(r).then((have) => have || old.match(r).then((res) => res && data.put(r, res)))),
      ),
    ),
  );
}

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation : réseau d'abord (pour recevoir les mises à jour), cache en secours.
  // Réseau très lent (une barre de signal au bord du parcours) : la copie en cache s'affiche après NAV_TIMEOUT.
  if (req.mode === 'navigate') {
    // Lien d'accès éventuel dans l'adresse (?cle=…) : jamais envoyé au serveur, la page est la même
    const target = url.search ? `${url.origin}${url.pathname}` : req;
    const cached = () => caches.match('./', ANY);
    // Page toujours revalidée auprès du serveur (réponse 304 si elle n'a pas changé) : la copie gardée 10 minutes
    // par le navigateur pouvait encore annoncer la version précédente, dont les fichiers n'existent plus après une
    // mise à jour (écran d'ouverture figé jusqu'à 10 minutes). Navigateur qui refuserait l'option : requête simple.
    const network = fetch(target, { cache: 'no-cache' })
      .catch(() => fetch(target));
    // La page reçue n'est pas rangée ici : elle peut annoncer les fichiers d'une version pas encore téléchargée. Chaque
    // version range sa page avec ses fichiers, à l'installation
    event.respondWith(
      new Promise((resolve) => {
        const timer = setTimeout(() => {
          slow();
          cached().then((r) => resolve(r || network.catch(cached)));
        }, NAV_TIMEOUT);
        network.then(
          (res) => {
            clearTimeout(timer);
            // Page d'erreur de l'hébergeur (panne) : la copie, si elle existe
            if (res.ok) resolve(res);
            else cached().then((r) => resolve(r || res));
          },
          () => {
            clearTimeout(timer);
            resolve(cached());
          },
        );
      }),
    );
    return;
  }

  // Manifeste (nom, identité, icônes de l'application installée) : réseau d'abord, copie en secours hors connexion
  if (url.pathname.endsWith('.webmanifest')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, ANY)),
    );
    return;
  }

  // Données du club (liste, historique) : réseau d'abord (requête conditionnelle, 304 si inchangées),
  // dernière copie en secours hors connexion, dans le cache des données (gardé lors des mises à jour).
  if (url.pathname.includes('/data/')) {
    // Toujours revalidé (le calendrier annoncé dans la page arrive sans consigne de cache)
    const network = fetch(req, { cache: 'no-cache', signal: AbortSignal.timeout(25_000) })
      .catch((e) => (e.name === 'TimeoutError' ? Promise.reject(e) : fetch(req)))
      .then(async (res) => {
        if (res.ok) await (await caches.open(DATA_CACHE)).put(req, res.clone()).catch(() => {});
        return res;
      });
    const copy = () =>
      caches.match(req, ANY).then((r) => {
        if (!r) return null;
        const headers = new Headers(r.headers);
        headers.set(COPY, '1');
        return new Response(r.body, { status: r.status, headers });
      });
    // Réseau trop lent, coupé ou en panne : la copie. La réponse tardive la remplace pour la lecture suivante
    event.waitUntil(network.catch(() => {}));
    event.respondWith(
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => {
            slow();
            copy().then((r) => r && resolve(r));
          },
          Date.now() < slowUntil ? 400 : DATA_TIMEOUT,
        );
        network.then(
          (res) => {
            clearTimeout(timer);
            if (res.ok) resolve(res);
            else copy().then((r) => resolve(r || res));
          },
          (e) => {
            clearTimeout(timer);
            copy().then((r) => (r ? resolve(r) : reject(e)));
          },
        );
      }),
    );
    return;
  }

  // Fichiers statiques : cache d'abord.
  event.respondWith(
    caches.match(req, ANY).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

// Notifications (scripts/prevenir.mjs) : toucher ouvre la course dans l'application, ou l'article du club
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    /* message illisible : titre seul */
  }
  event.waitUntil(
    self.registration.showNotification(d.title || 'SER Athlétisme', {
      body: d.body || '',
      tag: d.tag,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      data: { url: d.url || './' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  if (!url.startsWith(self.registration.scope)) {
    event.waitUntil(self.clients.openWindow(url));
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope) && 'focus' in c);
      if (!open) return self.clients.openWindow(url);
      // L'application déjà ouverte change de page et relit les résultats
      open.postMessage({ ouvrir: url.slice(url.indexOf('#') + 1 || url.length) });
      return open.focus();
    }),
  );
});
