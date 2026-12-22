import { hidden, stepLock } from '@stork-wars/shared';
import { tone } from '../effects/audio';
import { device } from './bindings';
import { fwd, tmpA, tmpB } from '../engine/math';
import { T } from '../engine/time';
import { S, foes, world, type Foe } from './state';

/** Jusqu'à cet instant, la visée ne reprend pas la cible la plus proche */
let chosen = 0;
export function cycleTarget() {
  const list = foes.filter(f => !hidden(f) && f.pos.distanceTo(S.pos) < 900).sort((a, b) => angleTo(a) - angleTo(b));
  if (!list.length) return;
  S.target = list[(list.indexOf(S.target!) + 1) % list.length]; S.lock = 0; chosen = T + 0.6;
}
const angleTo = (f: Foe) => fwd(S.yaw, S.pitch, tmpA).angleTo(tmpB.copy(f.pos).sub(S.pos));
/** Garde la cible, ou choisit la plus proche du viseur */
export function pickTarget() {
  if (S.move && S.target && !S.target.dead && !hidden(S.target)) return;            // le verrouillage tient pendant une figure
  let t = S.target;
  if (t && (t.dead || hidden(t) || t.pos.distanceTo(S.pos) > 900 || angleTo(t) > 0.85)) t = null;
  if (!t || (S.lock < 0.3 && T > chosen)) {
    let bestScore = 0.55;
    for (const f of foes) { const d = f.pos.distanceTo(S.pos); if (d > 750 || hidden(f)) continue; const sc = angleTo(f) + d / 4000; if (sc < bestScore) { bestScore = sc; t = f; } }
    if (t !== S.target) S.lock = 0;
  }
  S.target = t;
}
export function updateTarget(dt: number) {
  pickTarget();
  const before = S.lock;
  stepLock(world, S, dt);
  if (before < 1 && S.lock >= 1) tone(1500, 0.1, 0.08);
}
/** Demi-angle où les plumes se corrigent vers la cible : plus large sans souris */
export const aimCone = () => ({ keys: 0.19, pad: 0.24, touch: 0.34 })[device];
/** La cible est à portée et dans le viseur : le tir automatique peut partir */
export const aimed = () => !!S.target && !S.move && S.target.pos.distanceTo(S.pos) < 480 && angleTo(S.target) < aimCone() * 0.9;
