import { MOVES, MOVE_TIME, movePose, type MoveKind } from '@stork-wars/shared';
import { burst, tone } from '../effects/audio';
import { shout } from '../effects/comic';
import { fire } from '../effects/particles';
import { surfaceAt } from '../engine/heights';
import { V, fwd, rv, tmpA } from '../engine/math';
import { S, missiles } from './state';
import { toast } from '../ui/toast';

/** Tonneau, looping ou demi-tour. Consomme une charge. */
export function startMove(kind: MoveKind) {
  if (S.mode !== 'play' || S.move || S.dash || S.perch) return;
  if (S.charges.n <= 0) { tone(180, 0.12, 0.08); return toast('Figures en recharge', 700); }
  S.charges.n--;
  // le demi-tour passe par le haut s'il n'y a pas la place de plonger
  const need = 2 * S.speed * MOVE_TIME.turn / Math.PI + 14;
  const ground = Math.max(S.ground, surfaceAt(S.pos.x + Math.sin(S.yaw) * 20, S.pos.z - Math.cos(S.yaw) * 20) ?? 0);
  const side = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
  S.move = { kind, t: 0, pitch: S.pitch, roll: S.roll, up: kind === 'turn' && S.pos.y - ground < need, side };
  if (side) S.safe = MOVES.safe;
  burst(700, 0.5, 0.22, 'bandpass', 2200);
  let dodged = 0;
  for (const m of missiles) if (!m.mine && m.target === 'player') {
    const closing = Math.max(20, tmpA.copy(m.v).sub(S.vel).length());
    if (m.mesh.position.distanceTo(S.pos) / closing < MOVES.dodge) { m.target = null; dodged++; }
  }
  if (dodged) { toast('Missile esquivé !', 1100); shout(tmpA.copy(S.pos).setY(S.pos.y + 4), 'ZIP !', 5); tone(700, 0.25, 0.12, 'sine', 0, 1400); }
}
/** Fait avancer la figure en cours ; vrai si elle prend la place des commandes */
export function flyMove(dt: number) {
  const m = S.move; if (!m) return false;
  const time = MOVE_TIME[m.kind], before = movePose(m.kind, m.t / time, m.up);
  m.t = Math.min(time, m.t + dt);
  const p = m.t / time, pose = movePose(m.kind, p, m.up);
  const start = 1 - Math.min(1, p * 2);
  S.roll = m.roll * start + pose.roll;
  if (!m.side) S.pitch = m.pitch * start + pose.pitch;
  const right = V(Math.cos(S.yaw), 0, Math.sin(S.yaw));
  S.pos.addScaledVector(right, (pose.side - before.side) * MOVES.shift).addScaledVector(fwd(S.yaw, 0, tmpA), (before.back - pose.back) * MOVES.back);
  const cruise = S.spec.cruise;
  if (m.kind === 'turn') S.speed += (m.up ? 0 : cruise * 0.45 / time) * dt;   // le plongeon fait gagner de la vitesse
  else if (m.kind === 'loop') S.speed += (cruise * 1.15 - S.speed) * Math.min(1, 3 * dt);
  for (const s of [-1, 1]) fire.spawn(S.pos.clone().addScaledVector(right, s * 3 * Math.cos(S.roll)).add(V(0, s * -3 * Math.sin(S.roll), 0)), rv(1), 0xdff1ff, 0.55, 0.55, { a: 0.55 });
  if (p >= 1) {
    if (m.kind === 'turn') S.yaw += Math.PI;
    if (!m.side) S.pitch = 0;
    S.roll = 0; S.move = null;
  }
  return !m.side;                                            // pendant un tonneau, on garde la main
}
