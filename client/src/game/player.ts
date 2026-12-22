import { BIRDS, type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { disposeBird, makeBird, type Bird } from '../birds/factory';
import { scene } from '../engine/scene';
import { castShadow } from '../engine/shadow';
import { S } from './state';

export let player: Bird, playerShield: THREE.Mesh | null = null;

/** Bouclier de la cigogne, créé au premier vol */
export function getShield() {
  if (!playerShield) {
    playerShield = new THREE.Mesh(new THREE.IcosahedronGeometry(4.6, 1), new THREE.MeshBasicMaterial({ color: 0xffc46b, wireframe: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    scene.add(playerShield);
  }
  return playerShield;
}
export function pickBird(kind: BirdKind) {
  S.kind = kind; S.spec = BIRDS[kind];
  if (player) disposeBird(player);
  if (playerShield) { scene.remove(playerShield); playerShield = null; }
  const bird = player = makeBird(kind); bird.group.scale.setScalar(1.6); scene.add(bird.group);
  castShadow(bird.group); bird.onReady = () => castShadow(bird.group);
  document.querySelectorAll<HTMLElement>('#birds button').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
}
