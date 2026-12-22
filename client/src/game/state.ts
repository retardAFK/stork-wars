import { BIRDS, GAMES, newFighter, newWorld, hidden, type BirdKind, type BirdSpec, type Fighter, type FoeType, type Bonus, type GameId, type Level, type Score, type readRoyale } from '@stork-wars/shared';
import * as THREE from 'three';
import { type Bird } from '../birds/factory';
import { type newTrail } from '../effects/trails';
import { V } from '../engine/math';

/** Une machine affichée : ennemi, ou allié en ligne */
export interface Machine extends Fighter {
  bird: Bird; name: string; scale: number;
  pos: THREE.Vector3; vel: THREE.Vector3;
  /** Secondes d'éclat blanc après un coup reçu */
  hit: number;
  /** Traînées du bout des ailes, pour les as */
  trails: ReturnType<typeof newTrail>[];
  /** Point rouge qui signale un ennemi au loin */
  eye: THREE.Sprite | null;
  /** Bouclier d'une Cigogne, créé quand il sert */
  shield: THREE.Mesh | null;
}
/** `rival` : oiseau d'un autre joueur ou d'un bot, en Versus */
export interface Foe extends Machine { type: FoeType | 'rival'; pts: number }
/** Oiseau abattu en Coop : secondes avant d'être hors combat, part du sauvetage accomplie. En Versus : `out`, et secondes avant le retour. */
export interface Down { bleed: number; save: number; out: boolean }
export interface Ally extends Machine { down: Down | null; away: boolean; kills: number }
/** Le joueur : une machine comme les autres, plus ce qui ne concerne que l'affichage et la partie en cours */
interface State extends Fighter {
  mode: 'menu' | 'play' | 'pause' | 'over'; game: 'survie' | 'balade' | GameId; kind: BirdKind; spec: BirdSpec; level: Level;
  pos: THREE.Vector3; vel: THREE.Vector3; target: Foe | null;
  view: number; hurt: number; shake: number; score: number; wave: number; kills: number;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null;
  arena: THREE.Vector3;
  /** Vol de migration : croisière rapide de la Balade */
  migration: boolean;
  /** Posé, ou en train de se poser (Balade) */
  perch: { down: boolean } | null;
  /** Abattu, en ligne */
  down: Down | null;
}
export const S = Object.assign(newFighter(BIRDS.cigogne, 'cigogne', 0, V(0, 140, 400)), {
  mode: 'menu', game: 'survie', level: 'normal', vel: V(), view: 0, hurt: 0, shake: 0, score: 0, wave: 0, kills: 0, next: 0, arena: V(), migration: false, perch: null, down: null,
}) as State;

/** Le combat en cours. `height` est branché par engine/heights.ts et `emit` par game/events.ts. */
export const world = newWorld({ arena: { x: 0, z: 0, r: 900 }, height: () => null });
export const foes: Foe[] = [], allies: Ally[] = [];
/** Partie menée par le serveur */
export const online = () => S.game in GAMES;
/** Entre joueurs : match par équipes ou battle royale */
export const isVersus = () => S.game === 'equipes' || S.game === 'royale';
/** Partie en Versus. `score` : nous, eux ; `royale` : zone et survivants ; `killer` : nom de qui a abattu le joueur ; `pings` : ennemis signalés, et jusqu'à quand */
export const versus = { rows: [] as Score[], score: [0, 0], left: 0, royale: null as ReturnType<typeof readRoyale> | null, bonus: [] as Bonus[], killer: '', pings: new Map<Fighter, number>() };
export const stealth = () => hidden(S);
