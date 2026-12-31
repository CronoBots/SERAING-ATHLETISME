# Seraing Athlétisme

L'application gratuite des athlètes de **Seraing Athlétisme** et de leurs familles : résultats des cross, progression, records du club et calendrier. Elle s'installe sur le téléphone (PWA) et reste lisible hors ligne. Même esprit que l'application ESN Compétition des nageurs.

- **Accueil** : à ne pas manquer, prochain cross avec le compte à rebours, derniers résultats, fiches des athlètes suivis.
- **Agenda** : calendrier du mois, cross et compétitions en salle, entraînements du groupe suivi, sac à préparer, export vers le calendrier du téléphone.
- **Résultats** : ceux des athlètes suivis ou de tout le club ; classement complet de chaque course, par catégorie, avec recherche.
- **Course d'un athlète** : place, allure, écarts, arrivée, répartition des temps, autres courses, image à partager, d'après les résultats officiels.
- **Athlète** : chiffres clés, palmarès, progression, objectifs en secondes, course rejouée (simulation, sur le vrai parcours quand l'organisateur publie son plan, et sur une vraie carte à Seraing et à Spa), bilan de saison à partager en image, adversaires réguliers. Activités GPS importées de Strava ou d'une montre (GPX, TCX ; un lien Strava collé mène droit au téléchargement) : trace, allure, tronçons, meilleurs efforts. Une trace courue à Seraing, Spa, Francorchamps ou Waremme s'affiche sur la carte du lieu, livrée avec l'application. La photo et les traces restent sur le téléphone.
- **Club** : bilan et podiums de la saison, athlètes, records, secrétariat, liens.

## Mise en service

1. Dans **Settings › Pages**, choisir **Source : GitHub Actions**.
2. Dans **Actions › Résultats et site**, lancer **Run workflow**. L'application est ensuite à l'adresse `https://cronobots.github.io/SERAING-ATHLETISME/`.
3. Donner aux familles le lien d'invitation du club (Réglages › Inviter une famille). La démonstration, avec des athlètes fictifs, s'ouvre sans clé.

## D'où viennent les données

| Donnée | Source | Mise à jour |
| --- | --- | --- |
| Résultats | [AB Timing](https://results.abtiming.be/public/) | week-end : toutes les 10 minutes en journée ; sinon toutes les heures en journée |
| Records et nouvelles | [seraingathle.com](https://www.seraingathle.com) | chaque matin |
| Cross du challenge : dates, adresses, heures de départ | [Comité provincial de Liège](https://cpliegelbfa.wordpress.com/challenge-cross/), recopié dans `public/data/club.json` | à la main |
| Compétitions en salle, horaires, congés scolaires, contacts | site du club et LBFA, recopiés dans `public/data/club.json` | à la main |

Le robot respecte le `robots.txt` d'AB Timing : une requête toutes les 10 secondes au plus, et une seule quand rien n'a changé. L'application cite sa source et renvoie vers la page officielle, qui seule fait foi.

L'historique commence en octobre 2026, avec les plus anciennes compétitions publiées par AB Timing.

## Quand la relève échoue

Une page tronquée ou dont la forme a changé ne remplace jamais des résultats déjà publiés. Matin et soir, un échec rend le passage rouge dans Actions, et GitHub envoie un e-mail au propriétaire du dépôt. Après une correction du code, ou si l'organisateur a vraiment retiré des résultats : **Actions › Résultats et site › Run workflow**, cocher « Tout relire ».

## Notifications

À activer dans Réglages › Notifications : résultats des athlètes suivis (tous ou podiums), rappel la veille d'un cross, nouvelles du club, rappel des entraînements. Sur iPhone, l'application doit d'abord être installée sur l'écran d'accueil (iOS 16.4 ou plus récent).

- Les abonnements sont dans un projet Supabase partagé avec d'autres applications : tables et fonctions `sa_…` (`supabase/migrations`), sans toucher au reste.
- Le robot (`scripts/prevenir.mjs`) envoie une fois le site publié. Aucun secret dans GitHub : il s'identifie avec le jeton que GitHub signe pour ce workflow, vérifié par la fonction `sa-robot` (`supabase/functions`). **Renommer le dépôt ou `site.yml` demande de modifier cette fonction.**
- Un message ne part qu'une fois. Les horaires dépendent de GitHub, qui lance parfois les passages en retard.
- Les rappels partent au premier passage entre 7 h et 11 h (jour même) ou entre 19 h et 22 h (lendemain) : un passage sauté est rattrapé par le suivant.
- GitHub saute ou retarde souvent les passages programmés, parfois de plusieurs heures. La veille et le jour d'un cross du calendrier, un relais (`.github/workflows/relais.yml`, `scripts/relais.mjs`) reste donc actif et lance lui-même le rappel et les relèves. S'il n'apparaît pas la veille à midi : **Actions › Relais des jours de cross › Run workflow**. Les rappels d'entraînement n'en profitent pas et peuvent manquer.
- Rappel de la veille pas arrivé vers 21 h 30 : **Actions › Résultats et site › Run workflow**, cocher « Envoyer les rappels de demain ». Le même soir, avant minuit ; sans risque de doublon.
- **Chaque mois d'août**, dans `public/data/club.json` : nouveaux horaires et leur fin de validité (`trainingsUntil`), congés, calendrier et heures de départ (`crossTimes`). Après `trainingsUntil`, les rappels d'entraînement s'arrêtent et l'application dit que les horaires sont à confirmer.
- Congés scolaires (`holidays` dans `club.json`) : à compléter chaque année, sinon les rappels de l'école des jeunes partent aussi pendant les congés.

## Confidentialité

Le dépôt et le site sont publics, et beaucoup d'athlètes sont mineurs. Les résultats et les records sont donc publiés **chiffrés** (`public/data/c/*.bin`, `records.bin`). Le robot chiffre avec une clé publique et ne peut rien relire ; seule la clé du club, contenue dans le lien d'invitation, ouvre les fichiers. Elle n'est jamais dans le dépôt.

Pour les notifications, le téléphone n'envoie que son adresse de notification, une empreinte par athlète suivi, les catégories et les types choisis : ni nom, ni e-mail.

Clé divulguée : `npm run coffre -- creer --remplacer`, puis `npm run releve -- --tout`, et un nouveau lien aux familles. Les anciens fichiers restent lisibles avec l'ancienne clé dans l'historique Git.

## Développement

Node 22.18 ou plus récent.

```sh
npm ci
npm run dev            # application en local (démonstration : /#/?demo=1)
npm test
npm run build
npm run releve         # relève les nouveautés (-- --club, -- --tout)
npm run coffre -- verifier   # contrôle que la clé locale .cle-club ouvre les données
```

Lettrage « SERAING ATHLETISME » (`brand/lettrage.svg`) : tracé d'après la police Anton (licence libre SIL OFL 1.1), aux proportions des pulls du club.
