import { GRID, gridHeights, type HeightAt } from '@stork-wars/shared';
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
// Relevé de la zone de combat (tools/bake-heights.mjs) : les bots connaissent ainsi tous les bâtiments, même pas encore chargés
let grid: HeightAt | null = null, wanted = -1;
export async function loadGrid(arena: number, x: number, z: number) {
  grid = null; wanted = arena;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}heights/${arena}.bin`); if (!r.ok) throw new Error(String(r.status));
    const cells = new Uint8Array(await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (cells.length !== GRID.n ** 2) throw new Error('taille inattendue');
    if (wanted === arena) grid = gridHeights(cells, x, z);
  } catch (e) { console.warn('Relevé des hauteurs indisponible, mesures au fil du vol', e); }
}
// Ailleurs, cache grossier (mailles de 20 m) : une mesure par image
export const hcache = new Map<string, { h: number; t: number }>(), hqueue = new Set<string>();

/** Relevé seul, le même que celui du serveur de jeu */
export const gridAt: HeightAt = (x, z) => grid?.(x, z) ?? null;
export function heightAt(x: number, z: number) {
  const known = grid?.(x, z); if (known != null) return known;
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
