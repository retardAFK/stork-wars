import { defineConfig } from 'vite';

export default defineConfig({
  base: './',                                   // jouable à la racine d'un domaine comme dans un sous-dossier
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
