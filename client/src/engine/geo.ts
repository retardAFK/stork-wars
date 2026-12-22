// Géodésie : repère local x=est, y=haut, z=sud
import { D2R, ORIGIN, ecef, localOf } from '@stork-wars/shared';
import * as THREE from 'three';

export { D2R };
const A = 6378137, E2 = 6.69437999014e-3;
const O = new THREE.Vector3().copy(ecef(ORIGIN.lat, ORIGIN.lon, ORIGIN.h));
const sp = Math.sin(ORIGIN.lat * D2R), cp = Math.cos(ORIGIN.lat * D2R), sl = Math.sin(ORIGIN.lon * D2R), cl = Math.cos(ORIGIN.lon * D2R);
const EAST = new THREE.Vector3(-sl, cl, 0), NORTH = new THREE.Vector3(-sp * cl, -sp * sl, cp), UPV = new THREE.Vector3(cp * cl, cp * sl, sp);
export const ECEF_TO_LOCAL = new THREE.Matrix4().set(
  EAST.x, EAST.y, EAST.z, -EAST.dot(O), UPV.x, UPV.y, UPV.z, -UPV.dot(O), -NORTH.x, -NORTH.y, -NORTH.z, NORTH.dot(O), 0, 0, 0, 1);
export const LOCAL_TO_ECEF = ECEF_TO_LOCAL.clone().invert();
export const toLocal = (lat: number, lon: number, y = 0) => new THREE.Vector3().copy(localOf(lat, lon, y));
export function toGeo(v: THREE.Vector3) {
  const p = new THREE.Vector3(v.x, 0, v.z).applyMatrix4(LOCAL_TO_ECEF), r = Math.hypot(p.x, p.y);
  let lat = Math.atan2(p.z, r * (1 - E2));
  for (let i = 0; i < 3; i++) lat = Math.atan2(p.z + E2 * (A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2)) * Math.sin(lat), r);
  return { lat: lat / D2R, lon: Math.atan2(p.y, p.x) / D2R };
}
