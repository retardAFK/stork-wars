// Dessin des plumes et des missiles en vol
import { type Bullet, type Fighter, type Missile } from '@stork-wars/shared';
import * as THREE from 'three';
import { glowSprite } from '../effects/glow';
import { fire, smoke } from '../effects/particles';
import { endTrail, newTrail, pushTrail } from '../effects/trails';
import { V, Z, dummy, rv, tmpA } from '../engine/math';
import { HOT } from '../engine/post';
import { scene } from '../engine/scene';
import { S, world } from './state';

function boltMesh(color: number, max: number) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 4.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(HOT), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), max);
  m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
}
const myBolts = boltMesh(0xffe9a8, 220), foeBolts = boltMesh(0xff3a24, 320), palBolts = boltMesh(0x7fd6ff, 220);
const shell = new THREE.MeshBasicMaterial({ color: 0xffc83d, fog: false }), foeShell = new THREE.MeshBasicMaterial({ color: 0xe33a22, fog: false }), palShell = new THREE.MeshBasicMaterial({ color: 0x57c7ff, fog: false });
/** Allié du joueur, sans être lui */
const pal = (f: Fighter) => f !== S && f.team === S.team;
const missileGeo = new THREE.ConeGeometry(0.28, 2.2, 8); missileGeo.rotateX(Math.PI / 2);
const shown = new Map<Missile, { mesh: THREE.Mesh; trail: ReturnType<typeof newTrail> }>();

function show(m: Missile) {
  const mine = m.by === S, ally = pal(m.by), mesh = new THREE.Mesh(missileGeo, mine ? shell : ally ? palShell : foeShell);
  const glow = glowSprite(mine ? 0xffd27a : ally ? 0x57c7ff : 0xff4020, 3.2); glow.position.z = -1.4; mesh.add(glow); scene.add(mesh);
  const v = { mesh, trail: newTrail(mine ? 0xffc873 : ally ? 0x57c7ff : 0xff5a34, 0.13, 0.5) }; shown.set(m, v); return v;
}
function drawBolts(m: THREE.InstancedMesh, list: Bullet[]) {
  m.count = Math.min(list.length, m.instanceMatrix.count);
  for (let i = 0; i < m.count; i++) {
    const { p, v } = list[i];
    dummy.position.set(p.x, p.y, p.z); dummy.quaternion.setFromUnitVectors(Z, tmpA.set(v.x, v.y, v.z).normalize()); dummy.scale.setScalar(1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
  }
  m.instanceMatrix.needsUpdate = true;
}
export function drawShots() {
  drawBolts(myBolts, world.bullets.filter(b => b.by === S)); drawBolts(palBolts, world.bullets.filter(b => pal(b.by))); drawBolts(foeBolts, world.bullets.filter(b => b.by.team !== S.team));
  const flying = new Set(world.missiles);
  for (const [m, { mesh, trail }] of shown) if (!flying.has(m)) { endTrail(trail); scene.remove(mesh); (mesh.children[0] as THREE.Sprite).material.dispose(); shown.delete(m); }
  for (const m of world.missiles) {
    const { mesh, trail } = shown.get(m) ?? show(m), mine = m.by === S;
    mesh.position.set(m.p.x, m.p.y, m.p.z); mesh.quaternion.setFromUnitVectors(Z, tmpA.set(m.v.x, m.v.y, m.v.z).normalize());
    smoke.spawn(mesh.position.clone(), rv(2), mine ? 0xd8d4cc : 0x6a4a46, 0.55, 0.7, { grow: 1.6, a: 0.5 });
    pushTrail(trail, mesh.position, 0.9);
    fire.spawn(mesh.position.clone(), V(), mine ? 0xffb04a : pal(m.by) ? 0x57c7ff : 0xff4020, 1.7, 0.12);
  }
}
