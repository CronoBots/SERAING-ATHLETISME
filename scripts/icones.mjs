/**
 * Icônes de l'application, dessinées à partir de brand/coureur.svg : coureur noir sur le rouge du club, « SERAING ATHLETISME »
 * dessous comme sur les pulls (brand/lettrage.svg). L'icône d'onglet, trop petite pour être lue, garde le coureur seul.
 * Usage : npm run icons (demande Playwright et son Chromium sur la machine, hors des dépendances du projet).
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const read = (file) => readFileSync(`brand/${file}.svg`, 'utf8').replace(/^<\?xml[^>]*\?>/, '');
const svg = read('coureur');
const words = read('lettrage');
mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
// [fichier, taille, hauteur du coureur, largeur du lettrage (0 : sans), arrondi], en part de l'icône
for (const [name, size, runner, text, round] of [
  ['favicon-64', 64, 0.86, 0, 0.22],
  ['icon-192', 192, 0.46, 0.8, 0.22],
  ['icon-512', 512, 0.46, 0.8, 0.22],
  ['maskable-512', 512, 0.36, 0.62, 0],
  ['apple-touch-icon', 180, 0.46, 0.8, 0],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0;background:none}div{box-sizing:border-box;width:${size}px;height:${size}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${size * 0.035}px;background:#db0000;border-radius:${round * 100}%}svg{display:block;height:${runner * size}px;width:auto}svg+svg{width:${text * size}px;height:auto}</style><div>${svg}${text ? words : ''}</div>`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
  await page.close();
}
// Pastille des notifications Android : silhouette blanche sur fond transparent
const badge = await browser.newPage({ viewport: { width: 96, height: 96 } });
await badge.setContent(`<style>body{margin:0;background:none}svg{width:96px;height:96px;filter:brightness(0) invert(1)}</style>${svg}`);
await badge.screenshot({ path: 'public/icons/badge-96.png', omitBackground: true });
await browser.close();
