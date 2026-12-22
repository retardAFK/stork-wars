import { BIRDS, type BirdKind } from './birds.ts';
import { type FighterSpec } from './world.ts';

export type FoeType = 'corbeau' | 'vautour' | 'boss';
/** Les drones de la Survie. Leur force ne dépend ni du niveau ni de la vague : seule l'adresse du pilote change. */
export const FOES: Record<FoeType, { scale: number; pts: number }> = {
  corbeau: { scale: 2.4, pts: 100 }, vautour: { scale: 3.6, pts: 300 }, boss: { scale: 2.9, pts: 1000 },
};
const DRONES: Record<'corbeau' | 'vautour', FighterSpec> = {
  corbeau: { nom: 'Corbeau-drone', arms: 'drone', hp: 24, cruise: 27, turn: 1.15, gunRate: 4, gunDmg: 3, burst: 4, rest: 2.8, missiles: 0, decoys: 0, figures: 1, salvo: 1, cd: 0, dur: 0, radius: 4.5 },
  vautour: { nom: 'Vautour blindé', arms: 'drone', hp: 90, cruise: 23, turn: 0.95, gunRate: 5, gunDmg: 3.5, burst: 7, rest: 2.4, missiles: 2, missileRest: 7, decoys: 2, figures: 1, salvo: 1, cd: 0, dur: 0, radius: 6.4 },
};
/** L'as est un vrai oiseau jouable, avec ses figures, ses leurres et son pouvoir, mais armé comme les drones */
export const foeSpec = (type: FoeType, ace: BirdKind): FighterSpec => type !== 'boss' ? DRONES[type]
  : { ...BIRDS[ace], nom: `As ${BIRDS[ace].nom}`, arms: 'drone', gunRate: 8, gunDmg: 3.2, burst: 9, rest: 1.6, missiles: 2, salvo: 1, missileRest: 6, radius: 5.3 };
