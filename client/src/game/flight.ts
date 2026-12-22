import { ARENA_R, TURBO, stepCharges, stepTurbo } from '@stork-wars/shared';
import * as THREE from 'three';
import { animateBird, materials, wingTip } from '../birds/factory';
import { clang } from '../effects/audio';
import { fire, sparks } from '../effects/particles';
import { newTrail, pushTrail } from '../effects/trails';
import { surfaceAt } from '../engine/heights';
import { V, angleDiff, clamp, damp, fwd, rv, tmpA } from '../engine/math';
import { T, frame } from '../engine/time';
import { damageFoe } from './foes';
import { type Input } from './input';
import { flyMove } from './moves';
import { getShield, player } from './player';
import { S, stealth } from './state';
import { flyPerch, strollEdge } from './stroll';
import { $ } from '../ui/dom';

const tips = [0, 1].map(() => newTrail(0xf4f8ff, 0.035, 0.9));  // condensation au bout des ailes
const MIGRATION = 75;                                          // m/s
let ahead: number | null = null;
export function fly(dt: number, inp: Input) {
  const spec = S.spec;
  const fast = spec.cruise * TURBO.mult, low = S.pos.y < S.ground + 9;
  stepCharges(S.charges, dt); S.safe = Math.max(0, S.safe - dt);
  S.boost = stepTurbo(S.turbo, inp.boost && !S.dash, dt);
  if (S.dash) {
    const t = S.dash.target; S.dash.t += dt;
    const d = tmpA.copy(t.pos).addScaledVector(t.vel, 0.12).sub(S.pos), l = d.length();
    S.yaw = Math.atan2(d.x, -d.z); S.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); S.speed = 135;
    if (l < t.radius + 6) {
      sparks(t.pos, 50, 70); clang(); clang(); S.shake = 0.6; S.dash = null; S.spOn = 0; S.speed = fast; S.pitch = 0.35;
      damageFoe(t, 95, t.pos);
    } else if (t.dead || S.dash.t > 2.8) { S.dash = null; S.spOn = 0; }
  } else if (!flyPerch(dt, inp) && !flyMove(dt)) {
    S.yaw += inp.turn * spec.turn * (inp.slow ? 1.35 : 1) * dt;
    S.pitch = damp(S.pitch, inp.dive ? -0.75 : inp.climb * 0.7, 3.5, dt);
    let target = S.boost ? fast : inp.dive && !low ? fast + 10 : inp.slow ? 14 : S.migration ? MIGRATION : spec.cruise;
    S.speed = damp(S.speed, Math.max(9, target - Math.sin(S.pitch) * 12), S.boost ? 2.2 : inp.dive ? 1.4 : 1.1, dt);
  }
  if (!S.move && !S.perch) S.roll = damp(S.roll, -inp.turn * 0.75, 4, dt);
  if (!S.perch) { fwd(S.yaw, S.pitch, S.vel).multiplyScalar(S.speed); S.pos.addScaledVector(S.vel, dt); }

  if (frame % 3 === 0) {
    const h = surfaceAt(S.pos.x, S.pos.z); if (h !== null) S.ground = h;
    const hits = [0.3, 0.7, 1.15].map(k => surfaceAt(S.pos.x + S.vel.x * k, S.pos.z + S.vel.z * k)).filter(v => v !== null);
    ahead = hits.length ? Math.max(...hits) : null;
  }
  // l'oiseau saute les obstacles au lieu de s'écraser
  if (!S.dash && !S.perch && ahead !== null && ahead + 5 > S.pos.y) S.pos.y += Math.min(ahead + 5 - S.pos.y, 55 * dt);
  if (!S.perch && S.pos.y < S.ground + 4) S.pos.y = damp(S.pos.y, S.ground + 4, 10, dt);
  S.pos.y = Math.min(S.pos.y, 650);

  // limites : la zone de combat, ou toute l'Eurométropole en Balade
  const stroll = S.game === 'balade';
  const edge = stroll ? strollEdge() : { off: Math.hypot(S.pos.x - S.arena.x, S.pos.z - S.arena.z) - ARENA_R, x: S.arena.x, z: S.arena.z };
  const outside = edge.off > 0;
  if (outside && !S.dash && !S.move) S.yaw += clamp(angleDiff(Math.atan2(edge.x - S.pos.x, -(edge.z - S.pos.z)), S.yaw), -1, 1) * clamp(edge.off / 150, 0.3, 1.6) * dt;
  $('warn').hidden = !outside;
  if (outside) $('warn').textContent = stroll ? "Fin de l'Eurométropole" : 'Tu quittes la zone de combat';

  const g = player.group;
  g.visible = true; g.position.copy(S.pos); g.rotation.set(S.pitch, -S.yaw, S.roll);
  const down = !!S.perch?.down;
  g.position.y += down ? Math.sin(T * 1.6) * 0.02 : 0;
  player.legs.rotation.x = damp(player.legs.rotation.x, S.perch ? Math.PI / 2 - S.pitch : 0, 6, dt);
  animateBird(player, dt, down ? 0 : S.perch ? 1 : S.boost || inp.climb > 0.3 ? 1 : 0.45 + 0.3 * Math.max(0, Math.sin(T * 0.7)), S.dash || down ? 1 : S.move ? 0.7 : inp.dive ? 0.9 : 0, S.boost || !!S.dash);
  if (S.boost || S.dash) {
    const right = V(Math.cos(S.yaw), 0, Math.sin(S.yaw));
    for (const s of [-1, 1]) fire.spawn(S.pos.clone().addScaledVector(right, s * 0.3).addScaledVector(S.vel, -1.5 / Math.max(1, S.speed)), rv(2), materials(S.kind).color, 0.7, 0.22, { a: 0.7 });
  }
  const hide = stealth();
  g.updateMatrixWorld();
  const wake = hide || S.perch ? 0 : clamp(Math.abs(S.roll) * 0.45 + (S.speed / spec.cruise - 1) * 0.6 + (S.move ? 0.6 : 0) - 0.12, 0, 0.7);
  tips.forEach((t, i) => pushTrail(t, wingTip(player, i as 0 | 1, tmpA), wake));
  for (const m of player.mats) { if (m.transparent !== hide) { m.transparent = hide; m.needsUpdate = true; } m.opacity = hide ? 0.22 : 1; m.depthWrite = !hide; }
  player.group.traverse(o => { if (o instanceof THREE.Sprite) o.visible = !hide; });
  if (S.kind === 'cigogne') {
    const shield = getShield();
    shield.visible = S.spOn > 0; shield.position.copy(S.pos); shield.rotation.y += dt * 1.5; shield.rotation.x += dt * 0.7;
  }
}
