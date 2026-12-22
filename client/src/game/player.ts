import { BIRDS, type BirdKind, type Fighter } from '@stork-wars/shared';
import * as THREE from 'three';
import { disposeBird, makeBird, type Bird } from '../birds/factory';
import { scene } from '../engine/scene';
import { castShadow } from '../engine/shadow';
import { S } from './state';

export let player: Bird, playerShield: THREE.Mesh | null = null;

/** Bouclier de la cigogne, créé au premier vol */
export function getShield() {
  return playerShield ??= newShield(0xffc46b, 4.6);
}
export function newShield(color: number, size: number) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(m); return m;
}
export function spinShield(m: THREE.Mesh, f: Fighter, dt: number) {
  m.visible = f.spOn > 0; m.position.set(f.pos.x, f.pos.y, f.pos.z); m.rotation.y += dt * 1.5; m.rotation.x += dt * 0.7;
}
export function pickBird(kind: BirdKind) {
  S.kind = kind; S.spec = BIRDS[kind];
  if (player) disposeBird(player);
  if (playerShield) { scene.remove(playerShield); playerShield = null; }
  const bird = player = makeBird(kind); bird.group.scale.setScalar(1.6); scene.add(bird.group);
  castShadow(bird.group); bird.onReady = () => castShadow(bird.group);
  document.querySelectorAll<HTMLElement>('#birds button').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
}
