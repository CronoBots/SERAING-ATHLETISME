import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Génère un service worker minimal (sw.js) avec la liste complète des fichiers
 * à mettre en cache (précache). Pas de dépendance externe : l'app fonctionne
 * hors-ligne dès la première visite.
 */
function serviceWorkerPlugin(): Plugin {
  return {
    name: 'sa-service-worker',
    apply: (_config, env) => env.command === 'build' && !env.isSsrBuild,
    generateBundle(_options, bundle) {
      const publicDir = join(process.cwd(), 'public');
      const publicFiles: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else publicFiles.push(relative(publicDir, full).split('\\').join('/'));
        }
      };
      try {
        walk(publicDir);
      } catch {
        /* pas de dossier public */
      }
      const files = ['./', ...Object.keys(bundle), ...publicFiles]
        // Polices .woff : doublons des .woff2 (lus par tous les navigateurs actuels).
        // Données du club (data/) : lues par l'application quand elles changent, pas à chaque mise à jour du code.
        .filter((f) => !f.endsWith('.map') && f !== 'sw.js' && !/\.woff$/.test(f) && !/^data\//.test(f))
        .map((f) => (f === './' ? f : `./${f}`));
      const hash = createHash('sha256');
      for (const [name, chunk] of Object.entries(bundle)) {
        hash.update(name);
        hash.update(chunk.type === 'chunk' ? chunk.code : String(chunk.source));
      }
      // Une nouvelle version des données (data/) ne force pas le retéléchargement de toute l'application
      for (const f of publicFiles) if (!/^data\//.test(f)) hash.update(readFileSync(join(publicDir, f)));
      // La page et le service worker aussi : sinon un changement d'eux seuls n'arrivait pas hors connexion
      for (const f of ['index.html', 'src/sw-template.js']) hash.update(readFileSync(join(process.cwd(), f)));
      const version = hash.digest('hex').slice(0, 12);
      const template = readFileSync(join(process.cwd(), 'src', 'sw-template.js'), 'utf8');
      const source = template
        .replace('__CACHE_VERSION__', version)
        .replace('__PRECACHE_FILES__', JSON.stringify(Array.from(new Set(files))));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * Polices du premier écran annoncées dans la page (preload) : téléchargées en même temps que le code, au lieu
 * d'attendre qu'il démarre. L'application les attend sous l'écran d'ouverture : le texte ne se décale pas ensuite.
 */
function fontPreloadPlugin(): Plugin {
  return {
    name: 'sa-font-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const fonts = Object.keys(ctx.bundle ?? {}).filter((f) => f.endsWith('.woff2'));
        return {
          html,
          tags: fonts.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `./${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' as const })),
        };
      },
    },
  };
}

/** Date du dernier changement publié : reconstruire sans rien changer ne crée pas une nouvelle version sur les téléphones. */
function changed() {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', '.', ':!public/data'], { encoding: 'utf8' }).trim() || new Date().toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export default defineConfig({
  base: './',
  // Date de la version (bas des Réglages) : pour vérifier qu'un téléphone a bien la dernière
  define: { __BUILD_TIME__: JSON.stringify(changed()) },
  plugins: [react(), fontPreloadPlugin(), serviceWorkerPlugin()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
} as never);
