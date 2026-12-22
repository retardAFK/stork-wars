import { tone } from '../effects/audio';
import { fwd, tmpA, tmpB } from '../engine/math';
import { S, foes, type Foe } from './state';

export function cycleTarget() {
  const list = foes.filter(f => f.pos.distanceTo(S.pos) < 900).sort((a, b) => angleTo(a) - angleTo(b));
  if (!list.length) return;
  S.target = list[(list.indexOf(S.target!) + 1) % list.length]; S.lock = 0;
}
const angleTo = (f: Foe) => fwd(S.yaw, S.pitch, tmpA).angleTo(tmpB.copy(f.pos).sub(S.pos));
export function updateTarget(dt: number) {
  let t = S.target;
  if (t && (t.dead || t.pos.distanceTo(S.pos) > 900 || angleTo(t) > 0.85)) t = null;
  if (!t || S.lock < 0.3) {
    let bestScore = 0.55;
    for (const f of foes) { const d = f.pos.distanceTo(S.pos); if (d > 750) continue; const sc = angleTo(f) + d / 4000; if (sc < bestScore) { bestScore = sc; t = f; } }
    if (t !== S.target) S.lock = 0;
  }
  S.target = t;
  const before = S.lock;
  S.lock = t && angleTo(t) < 0.45 ? Math.min(1, S.lock + dt / 0.7) : Math.max(0, S.lock - dt * 2);
  if (before < 1 && S.lock >= 1) tone(1500, 0.1, 0.08);
}
