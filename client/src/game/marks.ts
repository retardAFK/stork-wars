// Marqueurs de dégâts : ce que le joueur vient de toucher, dessiné par ui/overlay.ts
import { type Fighter } from '@stork-wars/shared';
import { type Vector3 } from 'three';
import { V } from '../engine/math';
import { T } from '../engine/time';

/** Au-delà, c'est un missile ou des serres, pas une plume */
export const HEAVY = 15;
/** Durée de la croix sur le réticule, et d'un chiffre après le dernier coup */
export const CROSS = 0.22, CROSS_KILL = 0.5, NUMBER = 0.9;
export interface Mark { who: Fighter; at: Vector3; radius: number; total: number; since: number; heavy: boolean; shielded: boolean; dead: boolean }
/** Un chiffre par cible : les coups rapprochés s'additionnent */
export const marks: Mark[] = [];
/** Dernier coup porté : sa croix sur le réticule */
export const cross = { at: -9, heavy: false, dead: false };

const alive = (m: Mark) => T - m.since < NUMBER;
export function markHit(who: Fighter, dmg: number) {
  for (let i = marks.length; i--;) if (!alive(marks[i])) marks.splice(i, 1);
  let m = marks.find(m => m.who === who && !m.dead);
  if (!m) marks.push(m = { who, at: V(), radius: who.radius, total: 0, since: T, heavy: false, shielded: false, dead: false });
  m.total += dmg; m.since = T; m.heavy = dmg > HEAVY; m.shielded = who.kind === 'cigogne' && who.spOn > 0; m.at.set(who.pos.x, who.pos.y, who.pos.z);
  if (cross.dead && T - cross.at < CROSS_KILL) return;        // la croix d'un ennemi abattu reste visible
  Object.assign(cross, { at: T, heavy: m.heavy, dead: false });
}
export function markKill(who: Fighter) {
  const m = marks.find(m => m.who === who && !m.dead); if (m) { m.dead = true; m.since = T; }
  Object.assign(cross, { at: T, heavy: true, dead: true });
}
/** Chiffres encore à l'écran ; ils suivent leur cible tant qu'elle vole */
export function liveMarks() {
  return marks.filter(m => { if (!alive(m)) return false; if (!m.dead && !m.who.dead) m.at.set(m.who.pos.x, m.who.pos.y, m.who.pos.z); return true; });
}
export function clearMarks() { marks.length = 0; cross.at = -9; }
