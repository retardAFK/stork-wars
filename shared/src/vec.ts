// Calcul sur des points {x, y, z}, sans bibliothèque : les Vector3 de three.js conviennent aussi. x = est, y = haut, z = sud.
export interface Vec { x: number; y: number; z: number }
export const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z });
export const copy = <T extends Vec>(out: T, a: Vec): T => { out.x = a.x; out.y = a.y; out.z = a.z; return out; };
/** out += a × k */
export const add = <T extends Vec>(out: T, a: Vec, k = 1): T => { out.x += a.x * k; out.y += a.y * k; out.z += a.z * k; return out; };
export const sub = (a: Vec, b: Vec): Vec => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = <T extends Vec>(out: T, k: number): T => { out.x *= k; out.y *= k; out.z *= k; return out; };
export const len = (a: Vec) => Math.hypot(a.x, a.y, a.z);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const flat = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const unit = <T extends Vec>(a: T): T => scale(a, 1 / (len(a) || 1));
export const angle = (a: Vec, b: Vec) => Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) / (len(a) * len(b) || 1), -1, 1));
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Direction d'un cap et d'une assiette ; cap 0 = nord */
export const heading = (yaw: number, pitch: number): Vec => vec(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
export const yawTo = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, -(b.z - a.z));
/** Distance la plus courte entre le trajet p0-p1 et un point, comparée à un rayon */
export function sweeps(p0: Vec, p1: Vec, c: Vec, r: number) {
  const d = sub(p1, p0), l2 = d.x * d.x + d.y * d.y + d.z * d.z;
  const t = l2 ? clamp(((c.x - p0.x) * d.x + (c.y - p0.y) * d.y + (c.z - p0.z) * d.z) / l2, 0, 1) : 0;
  return dist(add(copy(vec(), p0), d, t), c) < r;
}
/** Suite de nombres reproductible, entre 0 et 1 */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
