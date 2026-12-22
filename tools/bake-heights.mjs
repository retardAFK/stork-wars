// Hauteurs de la ville autour de chaque zone de combat, tirées du photomaillage : une grille de 4 m par zone, pour les
// bots, les tirs et bientôt le serveur. À relancer si une zone est ajoutée ou déplacée : node tools/bake-heights.mjs
// Il faut Playwright et un accès au photomaillage. Écrit client/public/heights/<numéro de la zone>.bin (gzip).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { ARENES } from '../shared/src/arenas.ts';
import { GRID } from '../shared/src/terrain.ts';

const root = fileURLToPath(new URL('..', import.meta.url)), out = `${root}client/public/heights/`;
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ root: `${root}client`, configFile: `${root}client/vite.config.ts`, server: { port: 5199, hmr: false } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.error(e.message));
await page.goto('http://localhost:5199/');
await page.waitForFunction(() => window.__game);
mkdirSync(out, { recursive: true });

for (const [i, [nom, lat, lon]] of ARENES.entries()) {
  const cells = await page.evaluate(async ([lat, lon, n, step]) => {
    const THREE = await import('/@id/three'), { tiles, renderer, camera, toLocal } = window.__game;
    renderer.setAnimationLoop(null); tiles.deleteCamera(camera);
    const c = toLocal(lat, lon), half = n * step / 2, px = n * 2;                       // deux mesures par maille et par axe
    const eye = new THREE.OrthographicCamera(-half, half, half, -half, 1, 1200);
    eye.position.set(c.x, 700, c.z); eye.up.set(0, 0, -1); eye.lookAt(c.x, 0, c.z); eye.updateMatrixWorld();
    tiles.setCamera(eye); tiles.setResolution(eye, px, px); tiles.errorTarget = 2; tiles.lruCache.maxBytesSize = 3e9;
    for (let calm = 0, t = 0; calm < 20 && t < 1800; t++) {
      tiles.update(); await new Promise(r => setTimeout(r, 100));
      calm = t > 30 && tiles.loadProgress >= 1 ? calm + 1 : 0;
    }
    const scene = new THREE.Scene(), parent = tiles.group.parent, target = new THREE.WebGLRenderTarget(px, px);
    scene.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: 'varying float h; void main(){ vec4 w = modelMatrix * vec4(position, 1.); h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(clamp(floor(h + 50.5), 0., 255.) / 255., 1., 0., 1.); }' });
    scene.add(tiles.group); tiles.group.updateMatrixWorld(true);
    renderer.setRenderTarget(target); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, eye);
    const img = new Uint8Array(px * px * 4); renderer.readRenderTargetPixels(target, 0, 0, px, px, img);
    renderer.setRenderTarget(null); parent.add(tiles.group); tiles.deleteCamera(eye);
    const grid = new Array(n * n).fill(0);                                              // rangées du nord au sud
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const o = ((px - 1 - y) * px + x) * 4, k = (y >> 1) * n + (x >> 1);
      if (img[o + 1]) grid[k] = Math.max(grid[k], img[o]);
    }
    return grid;
  }, [lat, lon, GRID.n, GRID.step]);
  const data = gzipSync(Uint8Array.from(cells), { level: 9 });
  writeFileSync(`${out}${i}.bin`, data);
  const sorted = [...cells].sort((a, b) => a - b), holes = cells.filter(v => !v).length;
  console.log(`${nom} : ${(data.length / 1024).toFixed(0)} Ko, sol ${sorted[sorted.length >> 2] - GRID.zero} m, sommet ${sorted.at(-1) - GRID.zero} m, ${holes} mailles vides`);
}
await browser.close(); await server.close();
