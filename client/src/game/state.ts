import { BIRDS, type BirdKind, type BirdSpec, type FoeSpec, type FoeType } from '@stork-wars/shared';
import * as THREE from 'three';
import { type Bird } from '../birds/factory';
import { V } from '../engine/math';

export interface Decoy { p: THREE.Vector3; v: THREE.Vector3; life: number }
interface Bullet { p: THREE.Vector3; v: THREE.Vector3; life: number; dmg: number; mine: boolean }
export interface Missile { mesh: THREE.Mesh; v: THREE.Vector3; target: Foe | Decoy | 'player' | null; mine: boolean; dmg: number; life: number }
export interface Foe {
  type: FoeType; def: FoeSpec; bird: Bird; name: string;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number;
  hp: number; max: number; radius: number; hit: number; dead: boolean;
  state: 'attack' | 'break' | 'search'; stT: number; goal: THREE.Vector3; flank: THREE.Vector3;
  cd: number; burst: number; shotT: number; mcd: number;
}
interface State {
  mode: 'menu' | 'play' | 'pause' | 'over'; kind: BirdKind; spec: BirdSpec;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number; ground: number; hp: number;
  missiles: number; decoys: number; misT: number; decT: number; spCd: number; spOn: number; gunT: number; view: number; hurt: number;
  target: Foe | null; lock: number; dash: { target: Foe; t: number } | null; side: number;
  score: number; wave: number;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null;
  arena: THREE.Vector3; boost: boolean; shake: number;
}
export const S: State = { mode: 'menu', kind: 'cigogne', spec: BIRDS.cigogne, pos: V(0, 140, 400), vel: V(), yaw: 0, pitch: 0, roll: 0, speed: 28, ground: 0, hp: 100,
  missiles: 0, decoys: 3, misT: 0, decT: 0, spCd: 0, spOn: 0, gunT: 0, view: 0, hurt: 0, target: null, lock: 0, dash: null,
  score: 0, wave: 0, next: 0, arena: V(), boost: false, shake: 0, side: 1 };

export const foes: Foe[] = [];
export const bullets: Bullet[] = [];
export const missiles: Missile[] = [];
export const decoys: Decoy[] = [];

export const stealth = () => S.kind === 'chouette' && S.spOn > 0;
