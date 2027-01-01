# Seraing Athlétisme — consignes

PWA React + TypeScript + Vite, sans serveur ni compte. Textes, commentaires, commits et documentation en français simple. Voir README.md pour le fonctionnement.

## Une seule branche : `main`
Le travail se fait sur le PC et dans le cloud : GitHub garde la version de référence, et chacun repart toujours de la plus récente.
- **Avant de commencer** : `git fetch origin`, se placer sur `main`, puis `git pull --ff-only`. Dans le cloud aussi, même si la session s'ouvre sur une branche `claude/…`.
- **Dès qu'un travail est fini et vérifié** : commit sur `main`, `git pull --rebase origin main`, tests à nouveau si du nouveau est arrivé, puis `git push origin HEAD:main`. Rien ne reste seulement sur le PC ou dans le cloud.
- Ni autre branche ni pull request, sauf demande. Jamais de `push --force` : en cas de conflit, garder le travail des deux côtés. Une modification locale non enregistrée n'est jamais écrasée.
- Un push sur `main` publie le site.

## Règles à ne jamais enfreindre
- **Aucun nom d'athlète en clair** dans le dépôt, les commits, les tests, les captures ou les journaux d'Actions. Tests et démo : noms fictifs.
- **La clé du club** (`.cle-club`, ignorée par Git) n'apparaît jamais dans un fichier suivi, un commit ou une capture.
- Résultats et records : toujours chiffrés avec `seal` avant d'être écrits dans `public/data/`.
- AB Timing : 10 secondes entre deux requêtes, source citée et lien vers la page officielle, aucun usage commercial.
- Notifications : les messages contiennent des prénoms ; jamais dans un journal, et chiffrés entre deux étapes du workflow.
- Pas de photo d'enfants dans le dépôt.

## Identité
- Rouge `#db0000`, noir, blanc. Le **coureur du club est toujours noir** (`brand/coureur.svg`, `src/components/runner.ts`), posé sur du rouge. L'application s'appelle « SER Athlétisme », le club « Seraing Athlétisme ». Lettrage des pulls, sans accent : `brand/lettrage.svg`, `src/components/lettering.ts` ; icônes : `npm run icons`.
- Barlow et Barlow Condensed ; rubalise rouge et blanche sous les en-têtes. Thème foncé par défaut. Même niveau de finition qu'ESN Compétition : comparer les écrans côte à côte.

## Repères
- `scripts/abtiming.mjs`, `scripts/siteclub.mjs` : lecture des pages (fonctions pures, testées). `scripts/releve.mjs` : robot. `scripts/coffre.mjs` : clés.
- iPhone : aucun élément fixe ne doit toucher le haut de l'écran sans dépasser 125 vh et avoir un contenu, sinon iOS fige sa couleur sous l'heure (voir `.sheet-backdrop`).
- Tailles de texte en `rem` (12 à 25 px) : elles suivent le réglage de l'iPhone, lu dans `index.html`, jusqu'à 135 %. Vérifier 320 px à 135 % après un changement d'écran.
- `src/lib/model.ts` : athlètes, places, relais, adversaires. Un athlète est reconnu par les mots de son nom, triés et sans accents (les relais écrivent « Nom Prénom »).
- `src/lib/insights.ts` : progression, objectifs, bilan de saison, podiums (testé). Un recul d'un enfant ne s'affiche jamais en négatif. `src/components/Replay.tsx` : course rejouée à allure régulière, toujours annoncée comme une simulation ; la position en course (`rankAt`) est une estimation d'après les temps finaux et le dit.
- `src/lib/courses.ts` : parcours officiels redessinés d'après les plans des organisateurs (Seraing et Spa 2026) ; WACO et Hautes-Fagnes 2026, minimes, relevés par GPS (`gps: true` : la forme seule, jamais les coordonnées, l'heure ni l'allure). Un nouveau plan se recopie point par point et s'ajoute à `PLANS` ; le test vérifie l'échelle.
- `scripts/plans.mjs`, `src/plans/`, `src/lib/sites.ts`, `src/components/Ground.tsx` : vrai plan (OpenStreetMap, source citée) sous un parcours, dessiné une fois sur le PC et livré avec l'application. Seraing et Spa : parcours officiels calés par `marks`, repères reconnus sur les deux plans ; écart moyen sous 3 m et distances officielles retrouvées (testé). Francorchamps (Hautes-Fagnes) et Waremme (WACO) : le plan seul, car la forme relevée n'a pas de position sûre. Une trace GPS qui tient dans un de ces lieux y est posée par le téléphone lui-même (`siteOf`). Un lieu s'ajoute d'après l'adresse publique d'un cross, jamais d'après une trace.
- `src/screens/Performance.tsx` : une course d'un athlète, pour tous, d'après les seuls résultats officiels (`aroundOf`, `binsOf`, `clubmatesOf` dans `insights.ts`). Aucune valeur inventée.
- `src/lib/photo.ts` : photo d'un athlète, gardée sur le téléphone, jamais envoyée.
- `src/lib/activity.ts` (lecture GPX/TCX et calculs, testé), `src/lib/activities.ts` (mémoire du téléphone) : traces GPS d'enfants, jamais envoyées, jamais dans le dépôt ; pas de fond de carte en ligne, qui révélerait le lieu.
- `src/lib/strava.ts` : lien Strava collé → téléchargement du GPX dans le navigateur, sans l'API de Strava (payante, et données montrables au seul titulaire). Garder la double barre de `gpxUrl` : sans elle, l'iPhone ouvre l'application Strava.
- `src/store.ts` : état, lecture et déchiffrement. `src/screens/` : écrans. `src/styles/global.css` : tout le style.
- `public/data/club.json` : calendrier, horaires, contacts, tenus à la main avec leurs sources. Cross du challenge, adresses et heures de départ (`crossTimes`, `times`) : comité provincial de Liège. `trainingsUntil` : fin de validité des horaires.
- Carte : `src/lib/maps.ts`, Plans ou Google Maps au choix sur iPhone, Google Maps ailleurs. Chaque rendez-vous de `club.json` a son `address` avec code postal (testé).
- `src/lib/kept.ts` : onglet, catégorie et recherche retrouvés au retour. `src/sw-template.js` : hors connexion ; une copie rendue faute de réseau porte l'en-tête `x-copie`. `index.json` garde le compte des lignes (`counts`) : le robot refuse une page nettement plus pauvre.
- Notifications : `src/lib/messages.ts` (textes et destinataires, testé), `src/lib/push.ts` (téléphone), `scripts/prevenir.mjs` (envoi), `supabase/` (base partagée avec d'autres applications : ne toucher qu'aux objets `sa_`).
- Ouverture : `openCopies` (`src/store.ts`) affiche d'abord les copies du téléphone, puis `refresh` lit le réseau (testé).
- Un test ne lance jamais `prevenir.mjs envoyer` dans le dossier du projet : pendant une relève, `envoi.bin` contient de vrais messages.
- `.github/workflows/site.yml` : relève, tests, publication, envoi des notifications. `relais.yml`, `scripts/relais.mjs` : la veille et le jour d'un cross, lance `site.yml` à l'heure, car GitHub saute ou retarde les passages programmés (testé).

## Avant de livrer
`npm test`, `npm run build`, puis un coup d'œil à 320 px, 390 px et sur ordinateur, thèmes clair et foncé.
