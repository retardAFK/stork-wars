import * as THREE from 'three';
import { burst } from '../effects/audio';
import { glowSprite } from '../effects/glow';
import { endTrail, newTrail } from '../effects/trails';
import { HOT } from '../engine/post';
import { scene } from '../engine/scene';
import { bullets, missiles, type Missile } from './state';

function boltMesh(color: number, max: number) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 4.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(HOT), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), max);
  m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
}
export const myBolts = boltMesh(0xffe9a8, 220), foeBolts = boltMesh(0xff3a24, 320);
export function shoot(from: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number, mine: boolean) {
  bullets.push({ p: from.clone(), v: dir.clone().multiplyScalar(speed), life: mine ? 1.7 : 2.4, dmg, mine });
}
const shell = new THREE.MeshBasicMaterial({ color: 0xffc83d, fog: false }), foeShell = new THREE.MeshBasicMaterial({ color: 0xe33a22, fog: false });
const missileGeo = new THREE.ConeGeometry(0.28, 2.2, 8); missileGeo.rotateX(Math.PI / 2);
export function launch(from: THREE.Vector3, dir: THREE.Vector3, target: Missile['target'], mine: boolean, dmg: number) {
  const mesh = new THREE.Mesh(missileGeo, mine ? shell : foeShell);
  const glow = glowSprite(mine ? 0xffd27a : 0xff4020, 3.2); glow.position.z = -1.4; mesh.add(glow);
  mesh.position.copy(from); scene.add(mesh);
  missiles.push({ mesh, v: dir.clone().multiplyScalar(mine ? 90 : 55), target, mine, dmg, life: mine ? 6 : 8, trail: newTrail(mine ? 0xffc873 : 0xff5a34, 0.13, 0.5) });
  burst(900, 0.7, mine ? 0.35 : 0.2, 'bandpass', 200);
}
export function removeMissile(i: number) { endTrail(missiles[i].trail); scene.remove(missiles[i].mesh); (missiles[i].mesh.children[0] as THREE.Sprite).material.dispose(); missiles.splice(i, 1); }
