import { BIRDS, type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { makeBird, type Bird } from '../birds/factory';
import { scene } from '../engine/scene';
import { castShadow } from '../engine/shadow';
import { S } from './state';

type Player = Bird & { mats: THREE.Material[] };
export let player: Player, playerShield: THREE.Mesh | null = null;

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
  if (player) scene.remove(player.group);
  if (playerShield) { scene.remove(playerShield); playerShield = null; }
  player = { ...makeBird(kind), mats: [] }; player.group.scale.setScalar(1.6); scene.add(player.group);
  // matériaux propres au joueur, pour pouvoir les rendre translucides (Éclipse)
  const clones = new Map<THREE.Material, THREE.Material>();
  player.group.traverse(o => { if (o instanceof THREE.Mesh) { if (!clones.has(o.material)) clones.set(o.material, o.material.clone()); o.material = clones.get(o.material); } });
  castShadow(player.group);
  player.mats = [...clones.values()];
  document.querySelectorAll<HTMLElement>('#birds button').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
}
