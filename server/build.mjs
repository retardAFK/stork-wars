// Serveur en un seul fichier, sans node_modules à installer. À lancer après la construction du site : il va dans le même dossier.
import { build } from 'esbuild';
import { VERSION } from '../tools/version.mjs';

const { metafile } = await build({
  entryPoints: [new URL('src/main.ts', import.meta.url).pathname], outfile: new URL('../client/dist/server/server.mjs', import.meta.url).pathname,
  bundle: true, platform: 'node', format: 'esm', target: 'node24', minifySyntax: true, legalComments: 'none', metafile: true, logLevel: 'warning',
  define: { 'process.env.STORK_VERSION': JSON.stringify(VERSION), 'process.env.NODE_ENV': '"production"' },
  // les modules CommonJS réunis ici ont besoin de require
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
for (const [f, o] of Object.entries(metafile.outputs)) console.log(f, `${Math.round(o.bytes / 1024)} Ko`, 'version', VERSION);
