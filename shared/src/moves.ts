// Turbo et figures : règles pures, sans affichage, pour servir aussi au serveur et aux bots

export const TURBO = { max: 100, use: 30, regen: 12, wait: 1.5, mult: 1.8, kill: 25 };
export interface Turbo {
  charge: number;
  /** Secondes écoulées depuis la dernière poussée */
  rest: number;
  /** Vrai après une jauge vidée, jusqu'à ce que la commande soit relâchée */
  empty: boolean;
}
export const newTurbo = (): Turbo => ({ charge: TURBO.max, rest: TURBO.wait, empty: false });
/** Fait avancer la jauge et dit si le turbo pousse pendant ce pas */
export function stepTurbo(t: Turbo, want: boolean, dt: number): boolean {
  if (!want) t.empty = false;
  if (want && !t.empty && t.charge > 0) {
    t.charge = Math.max(0, t.charge - TURBO.use * dt); t.rest = 0;
    if (t.charge === 0) t.empty = true;
    return true;
  }
  t.rest += dt;
  if (t.rest >= TURBO.wait) t.charge = Math.min(TURBO.max, t.charge + TURBO.regen * dt);
  return false;
}

export type MoveKind = 'left' | 'right' | 'loop' | 'turn';
export const MOVES = { charges: 2, recharge: 4, safe: 0.5, shift: 14, back: 30, dodge: 0.8 };   // back : recul du looping, en mètres, pour ressortir derrière le poursuivant
export const MOVE_TIME: Record<MoveKind, number> = { left: 0.6, right: 0.6, loop: 2, turn: 1.5 };
export interface Charges { n: number; t: number }
export const newCharges = (n = MOVES.charges): Charges => ({ n, t: 0 });
/** Chaque charge demande son propre délai de recharge, l'une après l'autre */
export function stepCharges(c: Charges, dt: number, max = MOVES.charges) {
  if (c.n >= max) { c.t = 0; return; }
  c.t += dt;
  if (c.t >= MOVES.recharge) { c.t -= MOVES.recharge; c.n++; }
}

const ease = (x: number) => x * x * (3 - 2 * x);
const part = (p: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (p - a) / (b - a))));
/**
 * Attitude pendant une figure, p allant de 0 à 1. `pitch` et `roll` s'ajoutent à l'assiette de départ,
 * `side` et `back` sont les parts de décalage latéral et de recul déjà parcourues. `up` : demi-tour par le haut, faute de place en dessous.
 */
export function movePose(kind: MoveKind, p: number, up = false): { pitch: number; roll: number; side: number; back: number } {
  if (kind === 'loop') return { pitch: Math.PI * 2 * p, roll: 0, side: 0, back: ease(p) };
  if (kind === 'turn') return up
    ? { pitch: Math.PI * part(p, 0, 0.75), roll: Math.PI * part(p, 0.65, 1), side: 0, back: 0 }
    : { pitch: -Math.PI * part(p, 0.25, 1), roll: Math.PI * part(p, 0, 0.35), side: 0, back: 0 };
  const s = kind === 'left' ? -1 : 1;
  return { pitch: 0, roll: -s * Math.PI * 2 * ease(p), side: s * ease(p), back: 0 };
}
