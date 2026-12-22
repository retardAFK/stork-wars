// Parties simulées sans affichage, pour équilibrer les bots et vérifier qu'elles se terminent
import { BIRDS, type BirdKind } from './birds.ts';
import { SKILLS, newBrain, type Level } from './brain.ts';
import { foeSpec } from './foes.ts';
import { type HeightAt } from './terrain.ts';
import { seeded, vec } from './vec.ts';
import { enemyStart, waveList, waveSkill } from './waves.ts';
import { beyond, newFighter, newWorld, stepWorld, type GameEvent, type World } from './world.ts';

const DT = 1 / 30, KINDS = Object.keys(BIRDS) as BirdKind[];
export interface Tally { seconds: number; launched: number; missileHits: number; dodged: number; decoyed: number; moves: number; powers: number; shots: number; hits: number; maxOut: number; broken: boolean }
const tally = (): Tally => ({ seconds: 0, launched: 0, missileHits: 0, dodged: 0, decoyed: 0, moves: 0, powers: 0, shots: 0, hits: 0, maxOut: 0, broken: false });
function count(t: Tally, e: GameEvent, w: World) {
  if (e.type === 'launch') t.launched += Math.max(1, e.by.spec.salvo);
  if (e.type === 'shot') t.shots++;
  if (e.type === 'hit') e.dmg > 15 ? t.missileHits++ : t.hits++;
  if (e.type === 'move') { t.moves++; t.dodged += e.dodged; }
  if (e.type === 'decoy') t.decoyed += w.missiles.filter(m => m.target === e.decoy).length;
  if (e.type === 'power') t.powers++;
}
function check(t: Tally, w: World) {
  t.seconds += DT;
  for (const f of w.fighters) { t.maxOut = Math.max(t.maxOut, beyond(w, f.pos)); if (!Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.yaw + f.speed)) t.broken = true; }
}
function arena(height: HeightAt, seed: number, t: Tally): World {
  const w = newWorld({ arena: { x: 0, z: 0, r: 900 }, height, random: seeded(seed), emit: e => count(t, e, w) }); return w;
}
export interface Side { level: Level; birds: BirdKind[] }
/** Deux équipes d'oiseaux jouables ; `winner` vaut null si le temps s'écoule */
export function duel(height: HeightAt, a: Side, b: Side, seed: number, limit = 300) {
  const t = tally(), w = arena(height, seed, t);
  [a, b].forEach((side, team) => side.birds.forEach((kind, i) => {
    const north = team === seed % 2;                         // chaque équipe part une fois sur deux du nord
    const f = newFighter(BIRDS[kind], kind, team, vec((i - side.birds.length / 2) * 50, 150, north ? -350 : 350), north ? Math.PI : 0);
    f.brain = newBrain(SKILLS[side.level], w.random); w.fighters.push(f);
  }));
  const alive = (team: number) => w.fighters.filter(f => f.team === team).length;
  while (t.seconds < limit && alive(0) && alive(1) && !t.broken) { stepWorld(w, DT); check(t, w); }
  return { ...t, winner: alive(0) && alive(1) ? null : alive(0) ? 0 : 1 };
}
/** Une Survie jouée par un bot : combien de vagues repousse-t-il ? */
export function survival(height: HeightAt, level: Level, kind: BirdKind, seed: number, pilot: Level = 'normal', last = 20) {
  const t = tally(), w = arena(height, seed, t), waves: number[] = [];
  const p = newFighter(BIRDS[kind], kind, 0, vec(0, 150, 420)); p.brain = newBrain(SKILLS[pilot], w.random); w.fighters.push(p);
  for (let n = 1; n <= last; n++) {
    for (const type of waveList(n)) {
      const ace = KINDS[Math.floor(w.random() * 4)], at = enemyStart(w, p), f = newFighter(foeSpec(type, ace), type === 'boss' ? ace : null, 1, at, Math.atan2(p.pos.x - at.x, at.z - p.pos.z));
      f.brain = newBrain(waveSkill(SKILLS[level], n), w.random); w.fighters.push(f);
    }
    const start = t.seconds;
    while (!p.dead && w.fighters.length > 1 && t.seconds - start < 400 && !t.broken) { stepWorld(w, DT); check(t, w); }
    if (p.dead || w.fighters.length > 1 || t.broken) return { ...t, waves: n - 1, times: waves, stuck: !p.dead };
    waves.push(t.seconds - start);
    p.hp = Math.min(p.max, p.hp + p.max * 0.25); p.missiles = p.spec.missiles; p.decoys = 3;
  }
  return { ...t, waves: last, times: waves, stuck: false };
}
