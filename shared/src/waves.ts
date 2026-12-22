// Composition des vagues : elles grossissent sans fin, et les as y sont de plus en plus nombreux
import { type FoeType } from './foes.ts';
import { type Skill } from './brain.ts';
import { heading, vec } from './vec.ts';
import { type Fighter, type World } from './world.ts';

/** Ennemis d'une vague. À plusieurs joueurs ils sont plus nombreux, sans suivre tout à fait : l'entraide compte aussi. */
export function waveList(n: number, players = 1): FoeType[] {
  const k = 1 + (players - 1) * 0.75, some = (type: FoeType, count: number) => Array<FoeType>(Math.floor(Math.floor(count) * k + 0.01)).fill(type);
  const list = n <= 2 ? some('corbeau', n * 2 + 1)
    : n % 3 === 0 ? [...some('boss', Math.min(1 + n / 9, 4)), ...some('corbeau', Math.min(1 + n / 3, 6))]
    : [...some('vautour', Math.min((n - 1) / 3, 4)), ...some('corbeau', Math.min(2 + n / 2, 8))];
  return list.slice(0, MOST);
}
/** Au plus, pour que les téléphones suivent */
const MOST = 20;
/** Au fil des vagues, les pilotes deviennent plus pressants sans dépasser le niveau « Difficile » en agressivité */
export const waveSkill = (s: Skill, n: number): Skill => ({ ...s, nerve: Math.min(1, s.nerve + 0.03 * (n - 1)) });
/** Arrivée des ennemis d'une vague devant un joueur */
export function enemyStart(w: World, player: Fighter) {
  const a = player.yaw + (w.random() - 0.5) * 2.2, d = 420 + w.random() * 260, n = heading(a, 0);
  const p = vec(player.pos.x + n.x * d, 0, player.pos.z + n.z * d), out = Math.hypot(p.x - w.arena.x, p.z - w.arena.z);
  if (out > w.arena.r) { p.x = w.arena.x + (p.x - w.arena.x) * w.arena.r / out; p.z = w.arena.z + (p.z - w.arena.z) * w.arena.r / out; }
  p.y = Math.max(70, (w.height(p.x, p.z) ?? 0) + 30, player.pos.y + w.random() * 90 - 25);
  return p;
}
