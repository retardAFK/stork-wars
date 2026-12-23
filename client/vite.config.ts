import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VERSION } from '../tools/version.mjs';

/** Écrit sw.js avec la liste des fichiers qui suffisent à ouvrir l'accueil : la page, son code, ses styles et ses polices */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker', apply: 'build',
    writeBundle({ dir }, bundle) {
      const files = new Set<string>();
      const add = (name: string) => {
        const chunk = bundle[name]; if (files.has(name) || chunk?.type !== 'chunk') return;
        files.add(name); chunk.imports.forEach(add); chunk.viteMetadata?.importedCss.forEach(css => files.add(css));
      };
      for (const f of Object.values(bundle)) if (f.type === 'chunk' && f.isEntry) add(f.fileName);
      for (const name of Object.keys(bundle)) if (name.endsWith('.woff2')) files.add(name);
      const page = readFileSync(join(dir!, 'index.html')), code = readFileSync(new URL('sw.js', import.meta.url), 'utf8');
      const list = ['./', ...[...files].sort()], id = createHash('sha256').update(page).update(code).update(list.join()).digest('hex').slice(0, 12);
      writeFileSync(join(dir!, 'sw.js'), code.replace("'__CACHE__'", `'stork-wars-${id}'`).replace('= __FILES__', `= ${JSON.stringify(list)}`));
    },
  };
}

export default defineConfig({
  plugins: [serviceWorker()],
  // __BUILD__ : commit construit par GitHub Actions, le même que dans version.txt ; vide ailleurs
  define: { __VERSION__: JSON.stringify(VERSION), __BUILD__: JSON.stringify(process.env.GITHUB_SHA ?? '') },
  // `npm run dev:server` lance le serveur de jeu à côté
  server: { proxy: { '/jeu': { target: 'http://127.0.0.1:2567', ws: true, rewrite: p => p.replace(/^\/jeu/, '') } } },
  preview: { proxy: { '/jeu': { target: 'http://127.0.0.1:2567', ws: true, rewrite: p => p.replace(/^\/jeu/, '') } } },
  base: './',                                   // jouable à la racine d'un domaine comme dans un sous-dossier
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
