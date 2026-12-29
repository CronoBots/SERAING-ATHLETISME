# Seraing Athlétisme

L'application gratuite des athlètes de **Seraing Athlétisme** et de leurs familles : résultats des cross, progression, records du club et calendrier. Elle s'installe sur le téléphone (PWA) et reste lisible hors ligne. Même esprit que l'application ESN Compétition des nageurs.

- **Accueil** : derniers résultats des athlètes suivis, bilan du club à la dernière compétition, prochains rendez-vous, nouvelles.
- **Agenda** : cross et compétitions en salle, entraînements, sac à préparer, export vers le calendrier du téléphone.
- **Résultats** : ceux des athlètes suivis ou de tout le club ; classement complet de chaque course, par catégorie, avec recherche.
- **Athlète** : chiffres de la saison, progression, adversaires réguliers.
- **Club** : bilan de la saison, athlètes, records, secrétariat, liens.

## Mise en service

1. Dans **Settings › Pages**, choisir **Source : GitHub Actions**.
2. Dans **Actions › Résultats et site**, lancer **Run workflow**. L'application est ensuite à l'adresse `https://cronobots.github.io/SERAING-ATHLETISME/`.
3. Donner aux familles le lien d'invitation du club (Réglages › Inviter une famille). La démonstration, avec des athlètes fictifs, s'ouvre sans clé.

## D'où viennent les données

| Donnée | Source | Mise à jour |
| --- | --- | --- |
| Résultats | [AB Timing](https://results.abtiming.be/public/) | week-end : toutes les 10 minutes en journée ; sinon chaque soir et chaque nuit |
| Records et nouvelles | [seraingathle.com](https://www.seraingathle.com) | chaque nuit |
| Calendrier, horaires, contacts | `public/data/club.json` | à la main |

Le robot respecte le `robots.txt` d'AB Timing : une requête toutes les 10 secondes au plus, et une seule quand rien n'a changé. L'application cite sa source et renvoie vers la page officielle, qui seule fait foi.

L'historique commence en octobre 2026, avec les plus anciennes compétitions publiées par AB Timing.

## Confidentialité

Le dépôt et le site sont publics, et beaucoup d'athlètes sont mineurs. Les résultats et les records sont donc publiés **chiffrés** (`public/data/c/*.bin`, `records.bin`). Le robot chiffre avec une clé publique et ne peut rien relire ; seule la clé du club, contenue dans le lien d'invitation, ouvre les fichiers. Elle n'est jamais dans le dépôt.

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
