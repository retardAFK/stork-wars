import { tiles } from './city';
import { camera, fog, renderer } from './scene';
import { $ } from '../ui/dom';

// [erreur écran visée, densité de pixels, distance de brume, mémoire cache en Mo]
type Quality = 'low' | 'mid' | 'high';
const QUALITY: Record<Quality, [number, number, number, number]> = { low: [19, 1, 9000, 700], mid: [11, 1.25, 12000, 1200], high: [7, 1.5, 15000, 1700] };
export let baseError = 11;
tiles.loadSiblings = false;
function setQuality(name: Quality) {
  const [err, dpr, far, mb] = QUALITY[name];
  tiles.errorTarget = baseError = err;
  tiles.lruCache.maxBytesSize = mb * 1e6;
  tiles.lruCache.minBytesSize = mb * 0.65e6;
  renderer.setPixelRatio(Math.min(devicePixelRatio, dpr));
  fog.far = far; fog.near = far * 0.08;
  resize();
}
export const ov = $<HTMLCanvasElement>('ov'), ox = ov.getContext('2d')!;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  tiles.setResolution(camera, innerWidth, innerHeight);
  const d = Math.min(devicePixelRatio, 2); ov.width = innerWidth * d; ov.height = innerHeight * d; ox.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', resize);
setQuality('mid');
const quality = $<HTMLSelectElement>('quality');
quality.onchange = () => setQuality(quality.value as Quality);
