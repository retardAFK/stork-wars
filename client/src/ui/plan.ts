// Plan IGN en tuiles et projection Web Mercator, partagés par le radar et la carte
import { ignTileURL } from '../config';
import { D2R } from '../engine/geo';

export const mx = (lon: number) => (lon + 180) / 360;
export const my = (lat: number) => (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
export const lonOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / D2R;

/** Repeint une tuile IGN avec les encres du jeu : papier, bleu, vert, jaune et trait noir */
function repaint(img: HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 256, 256); const d = g.getImageData(0, 0, 256, 256), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], v = p[i + 1], b = p[i + 2], hi = Math.max(r, v, b), sat = hi - Math.min(r, v, b);
    let q = 0xffffff;
    if (hi < 125) q = 0x14121c;
    else if (sat > 14 && b === hi && v - r > 20) q = 0x57c7ff;
    else if (sat > 24 && b === hi) q = 0xf0a48f;                // bâtiments publics
    else if (sat > 14 && v === hi) q = 0xa8c47c;
    else if (sat > 60 && r === hi) q = 0xffc83d;
    else if (hi < 200) q = 0x8b8f9d;
    else if (hi < 225) q = 0xcfd2dc;
    p[i] = q >> 16; p[i + 1] = q >> 8 & 255; p[i + 2] = q & 255;
  }
  g.putImageData(d, 0, 0); return c;
}
const cache = new Map<string, { tile: HTMLCanvasElement | null }>();
/** Tuile prête à dessiner, ou null tant qu'elle n'est pas arrivée */
export function ignTile(z: number, x: number, y: number) {
  const k = `${z}/${x}/${y}`;
  let entry = cache.get(k);
  if (entry) { cache.delete(k); cache.set(k, entry); }         // garde les plus récentes en fin de liste
  else {
    const mine = entry = { tile: null as HTMLCanvasElement | null }, img = new Image(); cache.set(k, mine);
    img.crossOrigin = 'anonymous'; img.onload = () => { mine.tile = repaint(img); }; img.onerror = () => setTimeout(() => cache.delete(k), 5000); img.src = ignTileURL(z, x, y);
    if (cache.size > 220) cache.delete(cache.keys().next().value!);
  }
  return entry.tile;
}
