// Petits outils de calcul. tmpA, tmpB et tmpC sont des vecteurs de travail réutilisés partout.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const rv = (s: number) => V((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);

export const fwd = (yaw: number, pitch: number, out = V()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
export const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export const Z = V(0, 0, 1);
export const dummy = new THREE.Object3D();

export const tmpA = V(), tmpB = V(), tmpC = V();

export function segmentHit(p0: THREE.Vector3, p1: THREE.Vector3, c: THREE.Vector3, r: number) {
  const d = tmpA.copy(p1).sub(p0), l2 = d.lengthSq();
  const t = l2 ? clamp(tmpB.copy(c).sub(p0).dot(d) / l2, 0, 1) : 0;
  return tmpB.copy(p0).addScaledVector(d, t).distanceToSquared(c) < r * r;
}
