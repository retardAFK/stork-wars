import { tiles } from './city';
import { phone } from './device';
import { camera, fog, renderer } from './scene';
import { sizeHatching } from '../birds/toon';
import { LEVELS, newPace, stepPace } from './pace';
import { setHalo, setInk } from './post';
import { $ } from '../ui/dom';

// [erreur écran visée, densité de pixels, distance de brume, mémoire cache en Mo]
type Quality = 'phone' | 'low' | 'mid' | 'high';
const QUALITY: Record<Quality, [number, number, number, number]> = {
  phone: [16, 1, 7000, 300], low: [19, 1, 9000, 700], mid: [8, 1.25, 12000, 1300], high: [5, 1.5, 15000, 2000],
};
export let baseError = 8;
tiles.loadSiblings = false; tiles.errorFalloffDensity = 0.0015;
// Qualité automatique, par-dessus le réglage choisi
let auto = newPace(), density = 1, rich = false;
function applyPace() {
  const [halo, ink, share] = LEVELS[auto.level];
  setHalo(halo && rich); setInk(ink && rich, density * share); renderer.setPixelRatio(density * share); sizeHatching();
}
export function pace(dt: number) { if (stepPace(auto, dt)) applyPace(); }
function setQuality(name: Quality) {
  const [err, dpr, far, mb] = QUALITY[name];
  tiles.errorTarget = baseError = err;
  tiles.errorFalloff = err * 2.5;                            // moins de détail au loin : la mémoire va aux façades proches
  tiles.lruCache.maxBytesSize = mb * 1e6;
  tiles.lruCache.minBytesSize = mb * 0.65e6;
  fog.far = far; fog.near = far * 0.08;
  density = Math.min(devicePixelRatio, dpr); rich = name === 'mid' || name === 'high';
  auto = newPace(); applyPace(); resize();
}
export const ov = $<HTMLCanvasElement>('ov'), ox = ov.getContext('2d')!;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  tiles.setResolution(camera, innerWidth, innerHeight);
  const d = Math.min(devicePixelRatio, 2); ov.width = innerWidth * d; ov.height = innerHeight * d; ox.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', resize);
const quality = $<HTMLSelectElement>('quality');
if (phone) {                                                 // peu de mémoire : moins de tuiles gardées, et moins à la fois
  if (!quality.querySelector('[value=phone]')) quality.prepend(new Option('Téléphone', 'phone'));
  quality.value = 'phone'; tiles.downloadQueue.maxJobsPerOrigin = 4; tiles.parseQueue.maxJobs = 2;
}
setQuality(quality.value as Quality);
quality.onchange = () => setQuality(quality.value as Quality);
