import { BIRDS, newCharges, newTurbo, type BirdKind, type BirdSpec, type Charges, type FoeSpec, type FoeType, type MoveKind, type Turbo } from '@stork-wars/shared';
import * as THREE from 'three';
import { type Bird } from '../birds/factory';
import { type newTrail } from '../effects/trails';
import { V } from '../engine/math';

export interface Decoy { p: THREE.Vector3; v: THREE.Vector3; life: number }
interface Bullet { p: THREE.Vector3; v: THREE.Vector3; life: number; dmg: number; mine: boolean }
export interface Missile { mesh: THREE.Mesh; v: THREE.Vector3; target: Foe | Decoy | 'player' | null; mine: boolean; dmg: number; life: number; trail: ReturnType<typeof newTrail> }
export interface Foe {
  type: FoeType; def: FoeSpec; bird: Bird; name: string;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number;
  hp: number; max: number; radius: number; hit: number; dead: boolean;
  state: 'attack' | 'break' | 'search'; stT: number; goal: THREE.Vector3; flank: THREE.Vector3;
  cd: number; burst: number; shotT: number; mcd: number;
  /** Traînées du bout des ailes, pour les as */
  trails: ReturnType<typeof newTrail>[];
  /** Point rouge qui le signale au loin */
  eye: THREE.Sprite;
}
interface State {
  mode: 'menu' | 'play' | 'pause' | 'over'; game: 'survie' | 'balade'; kind: BirdKind; spec: BirdSpec;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number; ground: number; hp: number;
  missiles: number; decoys: number; misT: number; decT: number; spCd: number; spOn: number; gunT: number; view: number; hurt: number;
  target: Foe | null; lock: number; dash: { target: Foe; t: number } | null; side: number;
  score: number; wave: number;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null;
  arena: THREE.Vector3; boost: boolean; shake: number;
  turbo: Turbo; charges: Charges;
  /** Figure en cours : temps écoulé et assiette au départ */
  move: { kind: MoveKind; t: number; pitch: number; roll: number; up: boolean; side: number } | null;
  /** Vol de migration : croisière rapide de la Balade */
  migration: boolean;
  /** Posé, ou en train de se poser (Balade) */
  perch: { down: boolean } | null;
  /** Secondes pendant lesquelles l'oiseau est intouchable */
  safe: number;
}
export const S: State = { mode: 'menu', game: 'survie', kind: 'cigogne', spec: BIRDS.cigogne, pos: V(0, 140, 400), vel: V(), yaw: 0, pitch: 0, roll: 0, speed: 28, ground: 0, hp: 100,
  missiles: 0, decoys: 3, misT: 0, decT: 0, spCd: 0, spOn: 0, gunT: 0, view: 0, hurt: 0, target: null, lock: 0, dash: null,
  score: 0, wave: 0, next: 0, arena: V(), boost: false, shake: 0, side: 1,
  turbo: newTurbo(), charges: newCharges(), move: null, perch: null, migration: false, safe: 0 };

export const foes: Foe[] = [];
export const bullets: Bullet[] = [];
export const missiles: Missile[] = [];
export const decoys: Decoy[] = [];

export const stealth = () => S.kind === 'chouette' && S.spOn > 0;
