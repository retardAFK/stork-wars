// Traînées : rubans tournés vers la caméra, tous dessinés en un seul appel
import * as THREE from 'three';
import { V } from '../engine/math';
import { camera, scene } from '../engine/scene';

const TRAILS = 28, POINTS = 26, N = TRAILS * POINTS * 2;
interface Trail { slot: number; pts: { p: THREE.Vector3; a: number; age: number }[]; head: number; width: number; life: number; color: THREE.Color; live: boolean }
const pos = new Float32Array(N * 3), rgba = new Float32Array(N * 4), geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4).setUsage(THREE.DynamicDrawUsage));
const index: number[] = [];
for (let t = 0; t < TRAILS; t++) for (let i = 0; i < POINTS - 1; i++) { const k = (t * POINTS + i) * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
geo.setIndex(index);
const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
const list: Trail[] = [];

/** Nouveau ruban, ou null s'il n'y a plus de place */
export function newTrail(color: number, width: number, life: number): Trail | null {
  const used = new Set(list.map(t => t.slot)); let slot = 0; while (used.has(slot)) slot++;
  if (slot >= TRAILS) return null;
  const t: Trail = { slot, pts: Array.from({ length: POINTS }, () => ({ p: V(), a: 0, age: 99 })), head: -1, width, life, color: new THREE.Color(color), live: true };
  list.push(t); return t;
}
/** Avance le ruban jusqu'à `p`, avec l'opacité `a` à cet endroit */
export function pushTrail(t: Trail | null, p: THREE.Vector3, a: number) {
  if (!t) return;
  const cur = t.head < 0 ? null : t.pts[t.head], before = t.pts[(t.head + POINTS - 1) % POINTS];
  if (cur && cur.p.distanceToSquared(p) > 1600) for (const q of t.pts) { q.age = 99; q.a = 0; }    // téléportation : on ne relie pas
  // un point de plus tous les life/POINTS ; entre-temps, le dernier suit l'oiseau
  if (!cur || before.age >= t.life / (POINTS - 2)) t.head = (t.head + 1) % POINTS;
  const q = t.pts[t.head]; q.p.copy(p); q.a = a; q.age = 0;
}
/** Le ruban n'avance plus et s'efface */
export const endTrail = (t: Trail | null) => { if (t) t.live = false; };
export function clearTrails() { for (const t of list) for (const q of t.pts) q.age = 99; }

const dir = V(), side = V(), eye = V();
export function updateTrails(dt: number) {
  rgba.fill(0);
  for (let n = list.length - 1; n >= 0; n--) {
    const t = list[n]; let alive = t.live;
    for (const q of t.pts) { q.age += dt; if (q.age < t.life) alive = true; }
    if (!alive) { list.splice(n, 1); continue; }
    if (t.head < 0) continue;
    for (let i = 0; i < POINTS; i++) {
      const q = t.pts[(t.head - i + POINTS) % POINTS], next = t.pts[(t.head - Math.min(i + 1, POINTS - 1) + POINTS) % POINTS], prev = t.pts[(t.head - Math.max(i - 1, 0) + POINTS) % POINTS];
      const k = Math.max(0, 1 - q.age / t.life), v = (t.slot * POINTS + i) * 2;
      dir.copy(prev.p).sub(next.age < t.life ? next.p : q.p); side.crossVectors(dir, eye.copy(camera.position).sub(q.p)).setLength(t.width * (0.4 + 0.6 * (1 - k)) || 0);
      if (!Number.isFinite(side.x)) side.set(0, 0, 0);
      for (const s of [0, 1]) {
        const o = v + s, f = s ? 1 : -1;
        pos[o * 3] = q.p.x + side.x * f; pos[o * 3 + 1] = q.p.y + side.y * f; pos[o * 3 + 2] = q.p.z + side.z * f;
        rgba[o * 4] = t.color.r; rgba[o * 4 + 1] = t.color.g; rgba[o * 4 + 2] = t.color.b; rgba[o * 4 + 3] = q.a * k;
      }
    }
  }
  geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
}
