// Géodésie : repère local x = est, y = haut, z = sud, centré sur la cathédrale
import { ARENES } from './arenas.ts';
import { vec, type Vec } from './vec.ts';

export const ORIGIN = { lat: 48.5819, lon: 7.7510, h: 188 };
export const D2R = Math.PI / 180;
const A = 6378137, E2 = 6.69437999014e-3;
/** Position par rapport au centre de la Terre */
export function ecef(lat: number, lon: number, h: number): Vec {
  const p = lat * D2R, l = lon * D2R, N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2);
  return vec((N + h) * Math.cos(p) * Math.cos(l), (N + h) * Math.cos(p) * Math.sin(l), (N * (1 - E2) + h) * Math.sin(p));
}
const O = ecef(ORIGIN.lat, ORIGIN.lon, ORIGIN.h);
const sp = Math.sin(ORIGIN.lat * D2R), cp = Math.cos(ORIGIN.lat * D2R), sl = Math.sin(ORIGIN.lon * D2R), cl = Math.cos(ORIGIN.lon * D2R);
/** Point du repère local, à l'altitude y */
export function localOf(lat: number, lon: number, y = 0): Vec {
  const p = ecef(lat, lon, ORIGIN.h), x = p.x - O.x, v = p.y - O.y, z = p.z - O.z;
  return vec(-sl * x + cl * v, y, sp * cl * x + sp * sl * v - cp * z);
}
/** Centre d'une zone de combat */
export const arenaAt = (i: number) => localOf(ARENES[i][1], ARENES[i][2]);
