/**
 * Clé du club. Commandes (jamais dans un journal public : la clé est écrite dans .cle-club, ignoré par git) :
 *   node scripts/coffre.mjs creer      nouvelle clé du club et nouveau coffre (public/data/coffre.json) ;
 *                                      relancer ensuite « npm run releve -- --tout » pour rechiffrer les résultats
 *   node scripts/coffre.mjs verifier   relit tous les fichiers chiffrés avec la clé
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createCoffre, newClubKey, openCoffre, unseal } from '../src/lib/coffre.ts';

const DATA = new URL('../public/data/', import.meta.url);
const KEY = new URL('../.cle-club', import.meta.url);
const clubKey = () => process.env.CLE_CLUB?.trim() || (existsSync(KEY) ? readFileSync(KEY, 'utf8').trim() : '');

const cmd = process.argv[2];
if (cmd === 'creer') {
  const file = new URL('coffre.json', DATA);
  if (existsSync(file) && process.argv[3] !== '--remplacer') {
    console.error('Un coffre existe déjà : le remplacer rend les liens d’invitation et les fichiers actuels illisibles. Ajouter --remplacer pour confirmer.');
    process.exit(1);
  }
  const key = newClubKey();
  writeFileSync(file, `${JSON.stringify(await createCoffre(key), null, 1)}\n`);
  writeFileSync(KEY, `${key}\n`, { mode: 0o600 });
  console.log('Coffre créé. Clé du club écrite dans .cle-club (à garder en lieu sûr, hors du dépôt).');
} else if (cmd === 'verifier') {
  const priv = await openCoffre(JSON.parse(readFileSync(new URL('coffre.json', DATA), 'utf8')), clubKey());
  const files = readdirSync(DATA, { recursive: true }).filter((f) => String(f).endsWith('.bin'));
  for (const f of files) {
    const v = await unseal(priv, new Uint8Array(readFileSync(new URL(String(f), DATA))));
    console.log(`${f} : ${Array.isArray(v) ? `${v.length} lignes` : `${v.events?.length ?? 0} épreuves`}`);
  }
} else {
  console.error('Usage : node scripts/coffre.mjs creer | verifier');
  process.exit(1);
}
