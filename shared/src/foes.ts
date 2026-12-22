export type FoeType = 'corbeau' | 'vautour' | 'boss';
export interface FoeSpec {
  nom: string; hp: number; speed: number; turn: number; rate: number; burst: number; dmg: number; cd: number;
  /** Secondes entre deux missiles ; absent si l'ennemi n'en tire pas */
  missile?: number;
  scale: number; pts: number;
}
export const FOES: Record<FoeType, FoeSpec> = {
  corbeau: { nom: 'Corbeau-drone', hp: 24, speed: 27, turn: 1.0, rate: 4, burst: 3, dmg: 3, cd: 2.8, scale: 2.4, pts: 100 },
  vautour: { nom: 'Vautour blindé', hp: 90, speed: 23, turn: 0.8, rate: 5, burst: 6, dmg: 3.5, cd: 3, missile: 8, scale: 3.6, pts: 300 },
  boss: { nom: 'As ennemi', hp: 230, speed: 38, turn: 1.35, rate: 8, burst: 8, dmg: 3, cd: 2.2, missile: 7, scale: 2.9, pts: 1000 },
};
