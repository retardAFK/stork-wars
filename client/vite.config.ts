import { defineConfig } from 'vite';
import { VERSION } from '../tools/version.mjs';

export default defineConfig({
  define: { __VERSION__: JSON.stringify(VERSION) },
  // `npm run dev:server` lance le serveur de jeu à côté
  server: { proxy: { '/jeu': { target: 'http://127.0.0.1:2567', ws: true, rewrite: p => p.replace(/^\/jeu/, '') } } },
  preview: { proxy: { '/jeu': { target: 'http://127.0.0.1:2567', ws: true, rewrite: p => p.replace(/^\/jeu/, '') } } },
  base: './',                                   // jouable à la racine d'un domaine comme dans un sous-dossier
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
