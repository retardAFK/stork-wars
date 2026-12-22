// Plan IGN en tuiles et projection Web Mercator, partagés par le radar et la carte
import { ignTileURL } from '../config';
import { D2R } from '../engine/geo';

export const mx = (lon: number) => (lon + 180) / 360;
export const my = (lat: number) => (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
export const lonOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / D2R;
const cache = new Map<string, HTMLImageElement>();
/** Tuile prête à dessiner, ou null tant qu'elle n'est pas arrivée */
export function ignTile(z: number, x: number, y: number) {
  const k = `${z}/${x}/${y}`;
  let img = cache.get(k);
  if (img) { cache.delete(k); cache.set(k, img); }             // garde les plus récentes en fin de liste
  else {
    img = new Image(); cache.set(k, img); img.onerror = () => setTimeout(() => cache.delete(k), 5000); img.src = ignTileURL(z, x, y);
    if (cache.size > 220) cache.delete(cache.keys().next().value!);
  }
  return img.complete && img.naturalWidth ? img : null;
}
