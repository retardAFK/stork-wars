// Intelligence des bots. Un bot ne sait que ce qu'il voit : cône de vision, bâtiments qui cachent, mémoire qui s'efface.
// Il rend une commande, comme un joueur, et subit les mêmes règles de vol et de combat.
import { MOVES } from './moves.ts';
import { type HeightAt } from './terrain.ts';
import { add, angle, angleDiff, clamp, copy, damp, dist, flat, heading, scale, sub, unit, vec, yawTo, type Vec } from './vec.ts';
import { CLAW_REACH, armsOf, beyond, foesOf, hidden, impactIn, type Command, type Fighter, type Missile, type World } from './world.ts';

export type Level = 'facile' | 'normal' | 'difficile';
export interface Skill {
  nom: string;
  /** Temps de réaction, en secondes */
  react: number;
  /** Erreur de visée, en mètres par mètre de distance */
  aim: number;
  /** Agressivité, de 0 à 1 : raccourcit le repos entre deux attaques */
  nerve: number;
  /** Chance de bien réagir à un missile */
  dodge: number;
  /** Bots qui attaquent la même cible en même temps ; les autres tournent autour en attendant */
  pack: number;
}
export const SKILLS: Record<Level, Skill> = {
  facile: { nom: 'Facile', react: 0.6, aim: 0.06, nerve: 0.35, dodge: 0.45, pack: 2 },
  normal: { nom: 'Normal', react: 0.35, aim: 0.035, nerve: 0.65, dodge: 0.75, pack: 2 },
  difficile: { nom: 'Difficile', react: 0.2, aim: 0.025, nerve: 0.9, dodge: 0.95, pack: 3 },
};
/** Vision : portée, demi-angle, distance où l'on entend voler derrière soi, secondes de mémoire */
export const SIGHT = { range: 900, cone: 1.25, near: 50, memory: 9 };
const THINK = 0.1;                                           // secondes entre deux réflexions

interface Memory { who: Fighter; pos: Vec; vel: Vec; /** Vu sans interruption depuis, et vu pour la dernière fois */ since: number; last: number; seen: boolean }
type Mode = 'cherche' | 'attaque' | 'dégage' | 'couvert';
export interface Brain {
  skill: Skill; mode: Mode;
  /** De face, sur le flanc, ou en attente d'une place */
  role: 'face' | 'flanc' | 'attente';
  foe: Fighter | null; memory: Map<number, Memory>; goal: Vec;
  modeEnd: number; thinkAt: number;
  /** Erreur de visée, qui dérive lentement */
  err: Vec; errTo: Vec; errAt: number;
  burst: number; restEnd: number; missileAt: number; retreatAt: number; moveAt: number; patrolEnd: number;
  /** Ce que le bot compte faire de chaque missile qui le vise, et quand */
  threats: Map<Missile, { from: number; plan: 'figure' | 'leurre' | 'rien' }>;
  orbit: number;
}
export const newBrain = (skill: Skill, random: () => number = Math.random): Brain => ({
  skill, mode: 'cherche', role: 'attente', foe: null, memory: new Map(), goal: vec(), modeEnd: 0, thinkAt: 0, err: vec(), errTo: vec(), errAt: 0,
  burst: 0, restEnd: 0, missileAt: 0, retreatAt: 0, moveAt: 0, patrolEnd: 0, threats: new Map(), orbit: random() < 0.5 ? -1 : 1,
});

/** Aucun bâtiment entre deux points */
export function clearLine(height: HeightAt, a: Vec, b: Vec) {
  const n = Math.ceil(dist(a, b) / 10);
  for (let i = 1; i < n; i++) {
    const k = i / n, h = height(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k);
    if (h !== null && a.y + (b.y - a.y) * k < h) return false;
  }
  return true;
}
/** Le bot voit-il cet ennemi en ce moment ? */
export function sees(w: World, f: Fighter, e: Fighter) {
  if (hidden(e)) return false;
  const d = dist(f.pos, e.pos);
  if (d > SIGHT.range || (d > SIGHT.near && angle(heading(f.yaw, f.move ? 0 : f.pitch), sub(e.pos, f.pos)) > SIGHT.cone)) return false;
  return clearLine(w.height, f.pos, e.pos);
}

function look(w: World, f: Fighter, b: Brain, dt: number) {
  const { react } = b.skill;
  for (const e of foesOf(w, f)) {
    let m = b.memory.get(e.id);
    if (!sees(w, f, e)) { if (m) m.seen = false; continue; }
    if (!m) b.memory.set(e.id, m = { who: e, pos: copy(vec(), e.pos), vel: vec(), since: w.time, last: -99, seen: false });
    if (!m.seen && w.time - m.last > 1) m.since = w.time;    // il faut le temps de réaction pour le remarquer de nouveau
    m.seen = true;
    if (w.time - m.since < react) continue;
    // une manœuvre de la cible met le temps de réaction à se voir dans la visée
    const k = m.last < 0 ? 1 : 1 - Math.exp(-dt / react);
    copy(m.pos, e.pos); m.vel.x += (e.vel.x - m.vel.x) * k; m.vel.y += (e.vel.y - m.vel.y) * k; m.vel.z += (e.vel.z - m.vel.z) * k;
    m.last = w.time;
  }
  // un coup reçu indique à peu près d'où il vient
  const h = f.hitBy;
  if (h && !h.dead && !hidden(h) && w.time - f.hitAt < dt * 1.5 && !b.memory.has(h.id)) {
    const off = dist(h.pos, f.pos) * 0.25, at = copy(vec(), h.pos); at.x += (w.random() - 0.5) * off; at.z += (w.random() - 0.5) * off;
    b.memory.set(h.id, { who: h, pos: at, vel: vec(), since: w.time, last: w.time, seen: false });
  }
  // les équipiers se signalent les ennemis qu'ils voient
  for (const o of w.fighters) if (o !== f && o.team === f.team && o.brain) for (const [id, m] of o.brain.memory) {
    const mine = b.memory.get(id);
    if (m.last > 0 && w.time - m.last > react && (!mine || mine.last < m.last - 1.5) && !m.who.dead) b.memory.set(id, { ...m, pos: copy(vec(), m.pos), vel: copy(vec(), m.vel), seen: false, since: w.time });
  }
  for (const [id, m] of b.memory) if (m.who.dead || (!m.seen && w.time - m.last > SIGHT.memory)) b.memory.delete(id);
}
/** Où le bot croit que l'ennemi se trouve : le long de sa trajectoire, pendant une seconde et demie au plus */
const guess = (w: World, m: Memory) => add(copy(vec(), m.pos), m.vel, clamp(w.time - m.last, 0, 1.5));

const mates = (w: World, f: Fighter, foe: Fighter) => w.fighters.filter(o => o !== f && o.team === f.team && o.brain?.foe === foe && o.brain.role !== 'attente');
function choose(w: World, f: Fighter, b: Brain) {
  let best: Memory | null = null, score = Infinity;
  for (const m of b.memory.values()) if (m.last > 0) {
    if (w.wary && dist(m.pos, f.pos) > w.wary && !(m.who === f.hitBy && w.time - f.hitAt < 6)) continue;
    const s = dist(m.pos, f.pos) + angle(heading(f.yaw, 0), sub(m.pos, f.pos)) * 90 + (w.time - m.last) * 60
      + (mates(w, f, m.who).length >= b.skill.pack ? 260 : 0) - (m.who === b.foe ? 180 : 0);
    if (s < score) { score = s; best = m; }
  }
  if (best?.who !== b.foe) b.role = 'attente';
  b.foe = best?.who ?? null;
  if (!b.foe) return;
  const others = mates(w, f, b.foe), count = (r: Brain['role']) => others.filter(o => o.brain!.role === r).length;
  if (b.role === 'attente' && others.length < b.skill.pack) b.role = count('face') <= count('flanc') ? 'face' : 'flanc';
}
/** Cercle où rester : la zone de combat, ou celle du battle royale */
const homeOf = (w: World) => w.bounds ?? w.arena;
/** Bonus utile assez proche pour faire le détour, sinon null */
function bonusNear(w: World, f: Fighter, reach: number) {
  let best: Vec | null = null, near = reach;
  for (const o of w.bonus ?? []) {
    if (o.kind === 'coque' ? f.hp > f.max * 0.75 : o.kind === 'armes' ? f.missiles > f.spec.missiles / 2 : o.kind === 'pouvoir' ? f.spCd < 6 : f.turbo.charge > 40) continue;
    const d = dist(o.pos, f.pos); if (d < near && beyond({ arena: homeOf(w) }, o.pos) < -10) { near = d; best = o.pos; }
  }
  return best;
}
/** Un point bas, à l'abri du regard d'un ennemi derrière un bâtiment, et sinon loin de lui */
function cover(w: World, f: Fighter, threat: Vec) {
  let best = vec(), score = -Infinity;
  for (let i = 0; i < 18; i++) {
    const a = f.yaw + (i / 18 + w.random() / 18) * Math.PI * 2, r = 90 + w.random() * 190, p = vec(f.pos.x + Math.sin(a) * r, 0, f.pos.z - Math.cos(a) * r);
    p.y = (w.height(p.x, p.z) ?? 0) + 14;
    const s = (clearLine(w.height, threat, p) ? 0 : 320) + dist(p, threat) * 0.5 - r * 0.4 - p.y * 0.8 - Math.abs(angleDiff(a, f.yaw)) * 45 - Math.max(0, beyond({ arena: homeOf(w) }, p) + 60) * 5;
    if (s > score) { score = s; best = p; }
  }
  return best;
}
function enter(w: World, b: Brain, mode: Mode, seconds: number) { b.mode = mode; b.modeEnd = w.time + seconds; }

/** Choix du but, dix fois par seconde */
function decide(w: World, f: Fighter, b: Brain) {
  choose(w, f, b);
  const m = b.foe && b.memory.get(b.foe.id);
  f.target = m?.seen && m.last > 0 ? b.foe : null;
  if (f.daze > 0 && b.mode !== 'dégage') breakOff(w, f, b, 2.2);
  if (!m) {
    const gift = b.mode === 'cherche' && bonusNear(w, f, 450); if (gift) { b.goal = copy(vec(), gift); b.patrolEnd = w.time + 1; return; }
    if (b.mode === 'attaque' || b.mode === 'cherche') {
      if (b.mode !== 'cherche') { b.mode = 'cherche'; b.patrolEnd = w.time + 6; }   // d'abord là où l'ennemi a disparu
      if (w.time > b.patrolEnd || flat(f.pos, b.goal) < 70) {
        const a = w.random() * Math.PI * 2, home = homeOf(w), r = Math.sqrt(w.random()) * home.r * 0.7;
        b.goal = vec(home.x + Math.sin(a) * r, 0, home.z + Math.cos(a) * r); b.goal.y = (w.height(b.goal.x, b.goal.z) ?? 0) + 60 + w.random() * 60; b.patrolEnd = w.time + 14;
      }
    } else if (w.time > b.modeEnd) enter(w, b, 'cherche', 0);
    return;
  }
  const at = guess(w, m), d = dist(at, f.pos);
  if (b.mode === 'cherche') b.mode = 'attaque';
  if (b.mode !== 'attaque' && w.time > b.modeEnd) b.mode = 'attaque';
  // coque basse : on rompt, une fois de temps en temps, pour se cacher
  if (f.hp < f.max * 0.35 && w.time > b.retreatAt && d < 450) { b.retreatAt = w.time + 20; b.goal = cover(w, f, at); enter(w, b, 'couvert', 5.5); }
  const gift = b.mode === 'couvert' && bonusNear(w, f, 350); if (gift) b.goal = copy(vec(), gift);
  else if (b.mode === 'couvert' && flat(f.pos, b.goal) < 45) b.goal = cover(w, f, at);
  if (b.mode === 'attaque') {
    if (d < 58) return breakOff(w, f, b, 1.8 + (1 - b.skill.nerve) * 1.8);
    b.goal = approach(w, f, b, m, at, d);
  }
}
/** Après une passe : on s'écarte de côté en montant, avant de revenir */
function breakOff(w: World, f: Fighter, b: Brain, seconds: number) {
  const a = f.yaw + b.orbit * (0.7 + w.random() * 0.6); b.orbit = -b.orbit;
  b.goal = vec(f.pos.x + Math.sin(a) * 260, f.pos.y + 25 + w.random() * 50, f.pos.z - Math.cos(a) * 260); enter(w, b, 'dégage', seconds);
}
function approach(w: World, f: Fighter, b: Brain, m: Memory, at: Vec, d: number): Vec {
  if (b.role === 'attente') {                                // cercle au-dessus de la cible, hors de portée
    const a = yawTo(at, f.pos) + b.orbit * 0.5; return vec(at.x + Math.sin(a) * 340, at.y + 55, at.z - Math.cos(a) * 340);
  }
  if (b.role === 'flanc' && d > 190) {                       // travers de la cible, d'un peu plus haut, avant de se rabattre
    const v = m.vel, l = Math.hypot(v.x, v.z) || 1, rx = -v.z / l, rz = v.x / l, s = Math.sign((f.pos.x - at.x) * rx + (f.pos.z - at.z) * rz) || b.orbit;
    const p = vec(at.x + rx * s * 150, at.y + 40, at.z + rz * s * 150);
    if (dist(p, f.pos) > 90) return p;
  }
  return aimPoint(f, b, m, at);
}
/** Point à viser pour que la plume et la cible s'y croisent, avec l'erreur du pilote */
function aimPoint(f: Fighter, b: Brain, m: Memory, at: Vec) {
  const arms = armsOf(f), speed = arms.bullet + (f.spec.arms ? 0 : f.speed); let p = at;
  for (let i = 0; i < 2; i++) p = add(copy(vec(), at), m.vel, dist(p, f.pos) / speed);
  return add(p, b.err, dist(at, f.pos) * b.skill.aim);
}

/** Missiles, tirs reçus et pouvoirs : ce qui n'attend pas la prochaine réflexion */
function react(w: World, f: Fighter, b: Brain, cmd: Command) {
  const { skill } = b, now = w.time;
  for (const m of b.threats.keys()) if (m.target !== f || !w.missiles.includes(m)) b.threats.delete(m);
  let soon = Infinity;
  for (const m of w.missiles) if (m.target === f) {
    let t = b.threats.get(m);
    if (!t) b.threats.set(m, t = { from: now + skill.react, plan: w.random() > skill.dodge ? 'rien' : f.decoys > 0 && (f.charges.n < 1 || w.random() < 0.35) ? 'leurre' : 'figure' });
    if (now < t.from || t.plan === 'rien') continue;
    const tti = impactIn(m, f); soon = Math.min(soon, tti);
    if (t.plan === 'figure' && tti < MOVES.dodge * 0.8) {
      if (f.charges.n > 0 && !f.move && !f.dash) cmd.move = w.random() < 0.5 ? 'left' : 'right';
      else t.plan = 'leurre';
    }
    if (t.plan === 'leurre' && tti < 2) { if (f.decoys > 0) cmd.decoy = true; t.plan = 'figure'; }
  }
  // touché par derrière : une figure pour décrocher
  const h = f.hitBy, since = now - f.hitAt;
  if (h && !h.dead && since > skill.react * 0.5 && since < skill.react + 0.5 && now > b.moveAt && !cmd.move && !f.move && !f.dash && f.charges.n > 0) {
    b.moveAt = now + 5 - skill.nerve * 3;
    const m = b.memory.get(h.id), d = m ? dist(m.pos, f.pos) : 999, behind = m && angle(heading(f.yaw, 0), sub(m.pos, f.pos)) > 1.8;
    if (w.random() < skill.dodge) cmd.move = behind && d < 90 ? 'loop' : behind && d < 220 && w.random() < 0.5 ? 'turn' : w.random() < 0.5 ? 'left' : 'right';
  }
  if (!f.kind || f.spCd > 0 || f.daze > 0) return;
  const hp = f.hp / f.max, hot = since > skill.react && since < 1.5, t = f.target, d = t ? dist(t.pos, f.pos) : 999;
  if (f.kind === 'cigogne') cmd.power = soon < 1 && !f.charges.n || hot && hp < 0.8;
  if (f.kind === 'chouette') cmd.power = soon < 1 && !f.charges.n || hot && hp < 0.75;
  if (f.kind === 'coq') cmd.power = hp < 0.68 && (hot || hp < 0.4) || soon < 1 && !f.charges.n;
  if (f.kind === 'faucon') cmd.power = !!t && b.mode === 'attaque' && b.role !== 'attente' && d < CLAW_REACH * 0.8 && d > 70 && f.lock >= 1 && w.random() < 0.03 * skill.nerve;
}
function shoot(w: World, f: Fighter, b: Brain, cmd: Command) {
  const m = b.foe && b.memory.get(b.foe.id), { spec } = f, { nerve } = b.skill;
  if (!m?.seen || m.last < 0 || b.mode === 'couvert' || b.role === 'attente' || f.move && !f.move.side) return;
  const d = dist(m.pos, f.pos), nose = heading(f.yaw, f.pitch); if (d > armsOf(f).range) return;
  const aim = aimPoint(f, b, m, m.pos), off = angle(nose, sub(aim, f.pos));
  if (b.burst <= 0 && w.time > b.restEnd && off < 0.2) b.burst = spec.burst ?? 14;
  if (b.burst > 0 && off < 0.24) {
    cmd.fire = true; cmd.aim = aim;
    if (f.gunT <= 0 && --b.burst <= 0) b.restEnd = w.time + (spec.rest ?? 0.9) * (1.6 - nerve) + w.random() * 0.6;
  }
  if (f.missiles > 0 && f.lock >= 1 && w.time > b.missileAt && d > 110 && off < 0.4) {
    cmd.missile = true; b.missileAt = w.time + (spec.missileRest ?? 4.5) * (1.7 - 0.7 * nerve) + w.random() * 3;
  }
}
/** Vole vers le but en évitant les bâtiments et les équipiers */
function flyTo(w: World, f: Fighter, b: Brain, cmd: Command) {
  const goal = copy(vec(), b.goal);
  for (const o of w.fighters) if (o !== f && o.team === f.team) { const s = sub(f.pos, o.pos), l = dist(f.pos, o.pos); if (l < 40 && l > 0.01) add(goal, s, (40 - l) / l * 4); }
  const home = homeOf(w), out = Math.hypot(goal.x - home.x, goal.z - home.z), max = Math.max(home.r - 60, home.r * 0.6);
  if (out > max) { goal.x = home.x + (goal.x - home.x) * max / out; goal.z = home.z + (goal.z - home.z) * max / out; }
  goal.y = Math.max(goal.y, (w.height(goal.x, goal.z) ?? 0) + 8);
  const d = dist(goal, f.pos), diff = angleDiff(yawTo(f.pos, goal), f.yaw), rise = Math.atan2(goal.y - f.pos.y, Math.max(1, flat(goal, f.pos)));
  cmd.turn = clamp(diff / 0.3, -1, 1); cmd.climb = clamp(rise / 0.7, -1, 1);
  // relief : on monte, ou on contourne ce qui est trop haut
  const top = (yaw: number) => { let h = -99; for (const t of [0.5, 1, 1.6, 2.3]) h = Math.max(h, w.height(f.pos.x + Math.sin(yaw) * f.speed * t, f.pos.z - Math.cos(yaw) * f.speed * t) ?? -99); return h; };
  const need = top(f.yaw) + 12 - f.pos.y;
  if (need > 0) {
    cmd.climb = clamp(need / 14, 0.35, 1);
    if (need > f.speed) { const l = top(f.yaw - 0.6), r = top(f.yaw + 0.6); if (Math.min(l, r) < f.pos.y + need - 24) cmd.turn = l < r ? -1 : 1; }
  }
  const run = b.mode === 'couvert' || b.mode === 'dégage' || (b.mode === 'attaque' && d > 420);
  cmd.boost = run && Math.abs(diff) < 0.9 && (f.boost || f.turbo.charge > 35);
  cmd.dive = need < -40 && rise < -0.62 && Math.abs(diff) < 0.8;
  // derrière une cible plus lente : ne pas la dépasser
  const t = f.target;
  cmd.slow = !!t && b.mode === 'attaque' && b.role !== 'attente' && d < 120 && Math.abs(angleDiff(t.yaw, f.yaw)) < 0.8 && f.speed > t.speed;
}

export function think(w: World, f: Fighter, b: Brain, dt: number): Command {
  const cmd: Command = { turn: 0, climb: 0, boost: false, dive: false, slow: false };
  if (w.time >= b.thinkAt) { look(w, f, b, THINK); decide(w, f, b); b.thinkAt = w.time + THINK * (0.8 + w.random() * 0.4); }
  if (w.time > b.errAt) { b.errAt = w.time + 0.5 + w.random() * 0.7; b.errTo = scale(unit(vec(w.random() - 0.5, (w.random() - 0.5) * 0.7, w.random() - 0.5)), 0.4 + w.random()); }
  for (const k of ['x', 'y', 'z'] as const) b.err[k] = damp(b.err[k], b.errTo[k], 2.5, dt);
  flyTo(w, f, b, cmd);
  react(w, f, b, cmd);
  shoot(w, f, b, cmd);
  return cmd;
}
