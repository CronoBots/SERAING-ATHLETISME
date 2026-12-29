/**
 * Icônes de l'application, dessinées à partir de brand/coureur.svg : coureur noir sur le rouge du club.
 * Usage : npm run icons (demande Playwright et son Chromium sur la machine, hors des dépendances du projet).
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const svg = readFileSync('brand/coureur.svg', 'utf8').replace(/^<\?xml[^>]*\?>/, '');
mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
// [fichier, taille, part de l'icône occupée par le coureur, arrondi]
for (const [name, size, part, round] of [
  ['favicon-64', 64, 0.86, 0.22],
  ['icon-192', 192, 0.76, 0.22],
  ['icon-512', 512, 0.76, 0.22],
  ['maskable-512', 512, 0.6, 0],
  ['apple-touch-icon', 180, 0.76, 0],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0;background:none}div{width:${size}px;height:${size}px;display:grid;place-items:center;background:#db0000;border-radius:${round * 100}%}svg{width:${part * 100}%;height:${part * 100}%}</style><div>${svg}</div>`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
  await page.close();
}
// Pastille des notifications Android : silhouette blanche sur fond transparent
const badge = await browser.newPage({ viewport: { width: 96, height: 96 } });
await badge.setContent(`<style>body{margin:0;background:none}svg{width:96px;height:96px;filter:brightness(0) invert(1)}</style>${svg}`);
await badge.screenshot({ path: 'public/icons/badge-96.png', omitBackground: true });
await browser.close();
