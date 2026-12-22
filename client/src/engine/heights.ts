import * as THREE from 'three';
import { tiles } from './city';
import { T } from './time';

const ray = Object.assign(new THREE.Raycaster(), { firstHitOnly: true });   // lu par 3d-tiles-renderer
const DOWN = new THREE.Vector3(0, -1, 0), rayFrom = new THREE.Vector3();
export function surfaceAt(x: number, z: number) {
  ray.set(rayFrom.set(x, 700, z), DOWN);
  const hit = ray.intersectObject(tiles.group, true)[0];
  return hit ? Math.min(hit.point.y, 200) : null;
}
// Cache grossier (mailles de 20 m) pour les ennemis et les projectiles : une mesure par image
export const hcache = new Map<string, { h: number; t: number }>(), hqueue = new Set<string>();

export function heightAt(x: number, z: number) {
  const k = Math.round(x / 20) + ',' + Math.round(z / 20), e = hcache.get(k);
  if (!e || T - e.t > 15) { if (hqueue.size < 60) hqueue.add(k); }
  return e ? e.h : null;
}
export function pumpHeights() {
  for (const k of hqueue) {
    hqueue.delete(k);
    const [i, j] = k.split(',').map(Number), h = surfaceAt(i * 20, j * 20);
    if (h !== null) hcache.set(k, { h, t: T });
    break;
  }
  if (hcache.size > 6000) hcache.clear();
}
