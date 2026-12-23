// Qualité automatique : si le jeu ralentit, coupe le halo, baisse la résolution puis retire les traits d'encre ; remonte quand il y a de la marge.

export interface PaceState { level: number; times: number[]; good: number; wait: number }
/** Paliers, du plus beau au plus léger : [halo, traits d'encre, part de la résolution] */
export const LEVELS: [boolean, boolean, number][] = [[true, true, 1], [false, true, 1], [false, true, 0.85], [false, false, 0.7], [false, false, 0.55]];
const WINDOW = 60, SLOW = 1 / 42, FAST = 1 / 56, PATIENCE = 6;
export const newPace = (): PaceState => ({ level: 0, times: [], good: 0, wait: PATIENCE });

/** À appeler à chaque image, avec sa durée en secondes. Vrai si le palier change. */
export function stepPace(p: PaceState, dt: number) {
  if (dt > 0.25) { p.times.length = 0; return false; }        // onglet masqué ou chargement
  p.times.push(dt); if (p.times.length < WINDOW) return false;
  const median = p.times.sort((a, b) => a - b)[WINDOW / 2]; p.times.length = 0;
  if (median > SLOW) {
    p.good = 0; if (p.level === LEVELS.length - 1) return false;
    p.level++; return true;
  }
  p.good = median < FAST * 1.02 ? p.good + 1 : 0;
  if (p.good < p.wait || !p.level) return false;
  p.level--; p.good = 0; p.wait = Math.min(p.wait * 2, 240); return true;   // de plus en plus prudent, pour ne pas osciller
}
