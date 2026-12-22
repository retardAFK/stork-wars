import { beyond, clearGround, sense, steer, stepStocks, turnBack, type Fighter } from '@stork-wars/shared';
import { animateBird, wingTip } from '../birds/factory';
import { fire } from '../effects/particles';
import { newTrail, pushTrail } from '../effects/trails';
import { surfaceAt } from '../engine/heights';
import { V, clamp, damp, rv, tmpA } from '../engine/math';
import { T, frame } from '../engine/time';
import { type Input } from './input';
import { getShield, player, spinShield } from './player';
import { S, stealth, world } from './state';
import { flyPerch, strollEdge } from './stroll';
import { $ } from '../ui/dom';

const tips = [0, 1].map(() => newTrail(0xf4f8ff, 0.035, 0.9));  // condensation au bout des ailes
const MIGRATION = 75;                                          // m/s
/** Filets blancs laissés par une figure */
export function movePuffs(f: Fighter) {
  if (!f.move) return;
  for (const s of [-1, 1]) fire.spawn(V(f.pos.x, f.pos.y, f.pos.z).add(V(Math.cos(f.yaw) * s * 3 * Math.cos(f.roll), s * -3 * Math.sin(f.roll), Math.sin(f.yaw) * s * 3 * Math.cos(f.roll))), rv(1), 0xdff1ff, 0.55, 0.55, { a: 0.55 });
}
export function fly(dt: number, inp: Input) {
  stepStocks(S, inp, dt); movePuffs(S);
  if (!flyPerch(dt, inp)) steer(world, S, inp, dt, S.migration ? MIGRATION : undefined);
  if (frame % 3 === 0) sense(S, surfaceAt);
  if (!S.perch) clearGround(S, dt);

  // limites : la zone de combat, ou toute l'Eurométropole en Balade
  const stroll = S.game === 'balade';
  const edge = stroll ? strollEdge() : { off: beyond(world, S.pos), x: S.arena.x, z: S.arena.z };
  turnBack(S, edge.off, edge, dt);
  $('warn').hidden = edge.off <= 0;
  if (edge.off > 0) $('warn').textContent = stroll ? "Fin de l'Eurométropole" : 'Tu quittes la zone de combat';

  drawPlayer(dt, inp);
}
/** Dessine l'oiseau du joueur, ses réacteurs et ses traînées */
export function drawPlayer(dt: number, inp: Pick<Input, 'climb' | 'dive'>) {
  const spec = S.spec, g = player.group;
  g.visible = true; g.position.copy(S.pos); g.rotation.set(S.pitch, -S.yaw, S.roll);
  const down = !!S.perch?.down;
  g.position.y += down ? Math.sin(T * 1.6) * 0.02 : 0;
  player.legs.rotation.x = damp(player.legs.rotation.x, S.perch ? Math.PI / 2 - S.pitch : 0, 6, dt);
  animateBird(player, dt, down ? 0 : S.perch ? 1 : S.boost || inp.climb > 0.3 ? 1 : 0.45 + 0.3 * Math.max(0, Math.sin(T * 0.7)), S.dash || down ? 1 : S.move ? 0.7 : inp.dive ? 0.9 : 0, S.boost || !!S.dash);
  if (S.boost || S.dash) {
    const right = V(Math.cos(S.yaw), 0, Math.sin(S.yaw));
    for (const s of [-1, 1]) fire.spawn(S.pos.clone().addScaledVector(right, s * 0.3).addScaledVector(S.vel, -1.5 / Math.max(1, S.speed)), rv(2), player.glow, 0.7, 0.22, { a: 0.7 });
  }
  const hide = stealth();
  g.updateMatrixWorld();
  const wake = hide || S.perch ? 0 : clamp(Math.abs(S.roll) * 0.45 + (S.speed / spec.cruise - 1) * 0.6 + (S.move ? 0.6 : 0) - 0.12, 0, 0.7);
  tips.forEach((t, i) => pushTrail(t, wingTip(player, i as 0 | 1, tmpA), wake));
  player.toon.setOpacity(hide ? 0.25 : 1);
  for (const j of player.jets) j.visible = !hide;
  if (S.kind === 'cigogne') spinShield(getShield(), S, dt);
}
