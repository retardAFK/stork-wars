import { BIRDS, newFighter, newWorld, hidden, type BirdKind, type BirdSpec, type Fighter, type FoeType, type Level } from '@stork-wars/shared';
import * as THREE from 'three';
import { type Bird } from '../birds/factory';
import { type newTrail } from '../effects/trails';
import { V } from '../engine/math';

export interface Foe extends Fighter {
  type: FoeType; bird: Bird; name: string; scale: number; pts: number;
  pos: THREE.Vector3; vel: THREE.Vector3;
  /** Secondes d'éclat blanc après un coup reçu */
  hit: number;
  /** Traînées du bout des ailes, pour les as */
  trails: ReturnType<typeof newTrail>[];
  /** Point rouge qui le signale au loin */
  eye: THREE.Sprite;
  /** Bouclier d'un as Cigogne, créé quand il sert */
  shield: THREE.Mesh | null;
}
/** Le joueur : une machine comme les autres, plus ce qui ne concerne que l'affichage et la partie en cours */
interface State extends Fighter {
  mode: 'menu' | 'play' | 'pause' | 'over'; game: 'survie' | 'balade'; kind: BirdKind; spec: BirdSpec; level: Level;
  pos: THREE.Vector3; vel: THREE.Vector3; target: Foe | null;
  view: number; hurt: number; shake: number; score: number; wave: number; kills: number;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null;
  arena: THREE.Vector3;
  /** Vol de migration : croisière rapide de la Balade */
  migration: boolean;
  /** Posé, ou en train de se poser (Balade) */
  perch: { down: boolean } | null;
}
export const S = Object.assign(newFighter(BIRDS.cigogne, 'cigogne', 0, V(0, 140, 400)), {
  mode: 'menu', game: 'survie', level: 'normal', vel: V(), view: 0, hurt: 0, shake: 0, score: 0, wave: 0, kills: 0, next: 0, arena: V(), migration: false, perch: null,
}) as State;

/** Le combat en cours. `height` est branché par engine/heights.ts et `emit` par game/events.ts. */
export const world = newWorld({ arena: { x: 0, z: 0, r: 900 }, height: () => null });
export const foes: Foe[] = [];
export const stealth = () => hidden(S);
