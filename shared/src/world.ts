// Règles de vol et de combat, sans affichage : le même code sert au jeu solo, aux bots, aux parties simulées et au serveur.
// Le monde annonce ce qui s'y passe par `emit` ; l'affichage et les sons s'y accrochent.
import { type BirdKind } from './birds.ts';
import { type Brain, think } from './brain.ts';
import { MOVES, MOVE_TIME, TURBO, movePose, newCharges, newTurbo, stepCharges, stepTurbo, type Charges, type MoveKind, type Turbo } from './moves.ts';
import { type HeightAt } from './terrain.ts';
import { add, angle, angleDiff, clamp, copy, damp, dist, heading, len, scale, sub, sweeps, unit, vec, yawTo, type Vec } from './vec.ts';

/** Ce que le combat doit savoir d'une machine, oiseau jouable ou drone */
export interface FighterSpec {
  nom: string; hp: number; cruise: number; turn: number; gunRate: number; gunDmg: number; missiles: number; salvo: number; radius: number;
  /** Pouvoir : recharge et durée */
  cd: number; dur: number;
  /** 3 leurres et 2 charges de figure, sauf mention contraire */
  decoys?: number; figures?: number;
  /** Armes des drones : tirs et missiles plus lents, qu'un joueur peut voir venir */
  arms?: keyof typeof ARMS;
  /** Pour les bots : plumes par rafale, repos entre deux rafales et entre deux missiles, en secondes */
  burst?: number; rest?: number; missileRest?: number;
}
export const ARMS = {
  oiseau: { bullet: 320, life: 1.7, range: 480, claw: 55, missile: { start: 90, max: 190, push: 160, turn: 3.6, life: 6, dmg: 42 } },
  drone: { bullet: 200, life: 2.4, range: 420, claw: 38, missile: { start: 55, max: 82, push: 60, turn: 1.15, life: 8, dmg: 20 } },
};
export const STOCK = { decoys: 3, missileTime: 5.5, decoyTime: 11 };
export const CROW = { reach: 380, heal: 0.18, mates: 0.12, daze: 2 };
export const CLAW_REACH = 320;
const CEILING = 650;

export interface Fighter {
  id: number; team: number; spec: FighterSpec;
  /** Oiseau jouable, qui donne le pouvoir ; null pour un drone */
  kind: BirdKind | null;
  pos: Vec; vel: Vec; yaw: number; pitch: number; roll: number; speed: number;
  /** Hauteur du sol dessous, et le plus haut obstacle devant */
  ground: number; ahead: number | null;
  hp: number; max: number; radius: number; dead: boolean;
  missiles: number; decoys: number; misT: number; decT: number; gunT: number; side: number;
  spCd: number; spOn: number; turbo: Turbo; charges: Charges; boost: boolean;
  move: { kind: MoveKind; t: number; pitch: number; roll: number; up: boolean; side: number } | null;
  dash: { target: Fighter; t: number } | null;
  /** Secondes intouchable, secondes désorienté */
  safe: number; daze: number;
  target: Fighter | null; lock: number;
  /** Dernier coup reçu */
  hitAt: number; hitBy: Fighter | null;
  brain?: Brain;
  /** En ligne : retard, en pas de jeu, de ce que ce joueur voit des autres */
  lag?: number;
}
export interface Decoy { p: Vec; v: Vec; life: number }
export interface Bullet { p: Vec; v: Vec; life: number; dmg: number; by: Fighter; /** Retard du tireur au moment du tir */ lag?: number }
export interface Missile {
  id: number; p: Vec; v: Vec; life: number; by: Fighter; dmg: number; target: Fighter | Decoy | null;
  /** Trompé par une figure, un leurre ou un pouvoir : il ne touchera plus personne */
  lost: boolean;
}
export interface Command {
  turn: number; climb: number; boost: boolean; dive: boolean; slow: boolean;
  fire?: boolean; missile?: boolean; decoy?: boolean; power?: boolean; move?: MoveKind | null;
  /** Point visé par un bot ; un joueur vise la trajectoire de sa cible */
  aim?: Vec;
  /** Angle dans lequel le tir se corrige vers le point visé ; celui des bots par défaut */
  cone?: number;
}
export type GameEvent =
  | { type: 'shot'; by: Fighter; at: Vec } | { type: 'launch'; by: Fighter; target: Missile['target'] }
  | { type: 'decoy'; by: Fighter; decoy: Decoy } | { type: 'power'; by: Fighter; lost: number }
  | { type: 'move'; by: Fighter; dodged: number }
  | { type: 'hit'; who: Fighter; by: Fighter; dmg: number; at: Vec } | { type: 'kill'; who: Fighter; by: Fighter }
  | { type: 'claw'; by: Fighter; who: Fighter } | { type: 'boom'; at: Vec } | { type: 'ground'; at: Vec };
export interface World {
  time: number; flip: boolean; fighters: Fighter[]; bullets: Bullet[]; missiles: Missile[]; decoys: Decoy[];
  arena: { x: number; z: number; r: number };
  /** Battle royale : cercle où les bots doivent rester, et bonus à ramasser */
  bounds?: { x: number; z: number; r: number }; bonus?: { kind: 'coque' | 'armes' | 'turbo' | 'pouvoir'; pos: Vec }[];
  /** Distance à partir de laquelle un bot laisse un ennemi tranquille, sauf s'il vient de lui tirer dessus */
  wary?: number;
  height: HeightAt; random: () => number; emit: (e: GameEvent) => void;
  /** Serveur : où se trouvait une machine il y a `lag` pas, pour juger un tir d'après ce que voyait le tireur */
  past?: (f: Fighter, lag: number) => Vec;
  /** Copie affichée par un joueur en ligne : les dégâts viennent du serveur */
  replica?: boolean;
}
export const newWorld = (w: Pick<World, 'arena' | 'height'> & Partial<World>): World =>
  ({ time: 0, flip: false, fighters: [], bullets: [], missiles: [], decoys: [], random: Math.random, emit: () => {}, ...w });

let ids = 0;
export function newFighter(spec: FighterSpec, kind: BirdKind | null, team: number, pos: Vec, yaw = 0): Fighter {
  const f = { id: ++ids, team, pos, vel: vec(), yaw, ground: 0 } as Fighter; outfit(f, spec, kind); return f;
}
/** Remet une machine à neuf : coque, munitions, jauges */
export function outfit(f: Fighter, spec: FighterSpec, kind: BirdKind | null) {
  Object.assign(f, { spec, kind, hp: spec.hp, max: spec.hp, radius: spec.radius, dead: false, pitch: 0, roll: 0, speed: spec.cruise, ahead: null, missiles: spec.missiles, decoys: spec.decoys ?? STOCK.decoys,
    misT: 0, decT: 0, gunT: 0, side: 1, spCd: 0, spOn: 0, turbo: newTurbo(), charges: newCharges(spec.figures), boost: false, move: null, dash: null, safe: 0, daze: 0, target: null, lock: 0, hitAt: -99, hitBy: null });
}
export const armsOf = (f: Fighter) => ARMS[f.spec.arms ?? 'oiseau'];
/** Éclipse de la chouette : ni vue, ni visée */
export const hidden = (f: Fighter) => f.kind === 'chouette' && f.spOn > 0;
export const foesOf = (w: World, f: Fighter) => w.fighters.filter(o => o.team !== f.team && !o.dead);
export const isFighter = (t: Fighter | Decoy): t is Fighter => 'hp' in t;
/** Position de `t` telle que `f` la voit */
const seenAt = (w: World, f: { lag?: number }, t: Fighter) => f.lag && w.past ? w.past(t, f.lag) : t.pos;
const jolt = (w: World, s: number) => vec((w.random() - 0.5) * s, (w.random() - 0.5) * s, (w.random() - 0.5) * s);
const rightOf = (f: Fighter) => vec(Math.cos(f.yaw), 0, Math.sin(f.yaw));

// ---- Vol ----

/** Munitions, pouvoir et jauges */
export function stepStocks(f: Fighter, cmd: Command, dt: number) {
  const { spec } = f;
  f.gunT -= dt; f.spOn = Math.max(0, f.spOn - dt); f.spCd = Math.max(0, f.spCd - dt); f.safe = Math.max(0, f.safe - dt); f.daze = Math.max(0, f.daze - dt);
  if (f.missiles < spec.missiles && (f.misT += dt) > STOCK.missileTime) { f.misT = 0; f.missiles++; }
  if (f.decoys < (spec.decoys ?? STOCK.decoys) && (f.decT += dt) > STOCK.decoyTime) { f.decT = 0; f.decoys++; }
  stepCharges(f.charges, dt, spec.figures);
  f.boost = stepTurbo(f.turbo, cmd.boost && !f.dash, dt);
}
/** Assiette, vitesse et déplacement pendant un pas. `cruise` : autre allure de croisière, comme la migration. */
export function steer(w: World, f: Fighter, cmd: Command, dt: number, cruise = f.spec.cruise) {
  const { spec } = f, fast = spec.cruise * TURBO.mult, low = f.pos.y < f.ground + 9;
  if (f.dash) flyDash(w, f, fast, dt);
  else if (!flyMove(f, dt)) {
    f.yaw += cmd.turn * spec.turn * (cmd.slow ? 1.35 : 1) * dt;
    f.pitch = damp(f.pitch, cmd.dive ? -0.75 : cmd.climb * 0.7, 3.5, dt);
    const target = f.boost ? fast : cmd.dive && !low ? fast + 10 : cmd.slow ? 14 : cruise;
    f.speed = damp(f.speed, Math.max(9, target - Math.sin(f.pitch) * 12), f.boost ? 2.2 : cmd.dive ? 1.4 : 1.1, dt);
  }
  if (!f.move) f.roll = damp(f.roll, -cmd.turn * 0.75, 4, dt);
  add(f.pos, copy(f.vel, scale(heading(f.yaw, f.pitch), f.speed)), dt);
}
/** Mesure le terrain sous l'oiseau et devant lui */
export function sense(f: Fighter, height: HeightAt) {
  f.ground = height(f.pos.x, f.pos.z) ?? f.ground;
  const hits = [0.3, 0.7, 1.15].map(k => height(f.pos.x + f.vel.x * k, f.pos.z + f.vel.z * k)).filter(v => v !== null);
  f.ahead = hits.length ? Math.max(...hits) : null;
}
/** L'oiseau saute les obstacles au lieu de s'écraser */
export function clearGround(f: Fighter, dt: number) {
  if (!f.dash && f.ahead !== null && f.ahead + 5 > f.pos.y) f.pos.y += Math.min(f.ahead + 5 - f.pos.y, 55 * dt);
  if (f.pos.y < f.ground + 4) f.pos.y = damp(f.pos.y, f.ground + 4, 10, dt);
  f.pos.y = Math.min(f.pos.y, CEILING);
}
/** Mètres parcourus hors de la zone de combat */
export const beyond = (w: Pick<World, 'arena'>, p: Vec) => Math.hypot(p.x - w.arena.x, p.z - w.arena.z) - w.arena.r;
/** Ramène doucement vers `home` un oiseau sorti de sa zone de `off` mètres */
export function turnBack(f: Fighter, off: number, home: { x: number; z: number }, dt: number) {
  if (off > 0 && !f.dash && !f.move) f.yaw += clamp(angleDiff(yawTo(f.pos, vec(home.x, 0, home.z)), f.yaw), -1, 1) * clamp(off / 150, 0.3, 1.6) * dt;
}

/** Tonneau, looping ou demi-tour. Consomme une charge ; faux s'il n'y en a plus. */
export function startMove(w: World, f: Fighter, kind: MoveKind) {
  if (f.move || f.dash || f.charges.n <= 0) return false;
  f.charges.n--;
  // le demi-tour passe par le haut s'il n'y a pas la place de plonger
  const need = 2 * f.speed * MOVE_TIME.turn / Math.PI + 14;
  const ground = Math.max(f.ground, w.height(f.pos.x + Math.sin(f.yaw) * 20, f.pos.z - Math.cos(f.yaw) * 20) ?? 0);
  const side = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
  f.move = { kind, t: 0, pitch: f.pitch, roll: f.roll, up: kind === 'turn' && f.pos.y - ground < need, side };
  if (side) f.safe = MOVES.safe;
  let dodged = 0;
  for (const m of w.missiles) if (m.target === f && impactIn(m, f) < MOVES.dodge) { m.target = null; m.lost = true; dodged++; }
  w.emit({ type: 'move', by: f, dodged });
  return true;
}
/** Secondes avant l'impact, à l'allure actuelle */
export const impactIn = (m: Missile, f: Fighter) => dist(m.p, f.pos) / Math.max(20, dist(m.v, f.vel));
/** Fait avancer la figure en cours ; vrai si elle prend la place des commandes */
function flyMove(f: Fighter, dt: number) {
  const m = f.move; if (!m) return false;
  const time = MOVE_TIME[m.kind], before = movePose(m.kind, m.t / time, m.up);
  m.t = Math.min(time, m.t + dt);
  const p = m.t / time, pose = movePose(m.kind, p, m.up), start = 1 - Math.min(1, p * 2), { cruise } = f.spec;
  f.roll = m.roll * start + pose.roll;
  if (!m.side) f.pitch = m.pitch * start + pose.pitch;
  add(add(f.pos, rightOf(f), (pose.side - before.side) * MOVES.shift), heading(f.yaw, 0), (before.back - pose.back) * MOVES.back);
  if (m.kind === 'turn') f.speed += (m.up ? 0 : cruise * 0.45 / time) * dt;   // le plongeon fait gagner de la vitesse
  else if (m.kind === 'loop') f.speed += (cruise * 1.15 - f.speed) * Math.min(1, 3 * dt);
  if (p >= 1) {
    if (m.kind === 'turn') f.yaw += Math.PI;
    if (!m.side) f.pitch = 0;
    f.roll = 0; f.move = null;
  }
  return !m.side;                                            // pendant un tonneau, on garde la main
}
/** Serres du faucon : fond sur la cible */
function flyDash(w: World, f: Fighter, fast: number, dt: number) {
  const { target: t } = f.dash!; f.dash!.t += dt;
  const d = sub(add(copy(vec(), seenAt(w, f, t)), t.vel, 0.12), f.pos), l = len(d);
  f.yaw = Math.atan2(d.x, -d.z); f.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); f.speed = 135;
  if (l < t.radius + 6) {
    f.dash = null; f.spOn = 0; f.speed = fast; f.pitch = 0.35;
    w.emit({ type: 'claw', by: f, who: t }); damage(w, t, armsOf(f).claw, f, t.pos);
  } else if (t.dead || hidden(t) || f.dash!.t > 2.8) { f.dash = null; f.spOn = 0; }
}

// ---- Armes ----

/** Une plume, si l'arme est prête. Le tir se corrige vers le point visé s'il est à moins de `cone` du nez. */
export function fireGuns(w: World, f: Fighter, cone: number, aim?: Vec) {
  if (f.gunT > 0 || f.daze > 0) return;
  f.gunT = 1 / f.spec.gunRate;
  const nose = heading(f.yaw, f.pitch), arms = armsOf(f), t = f.target, at = t && seenAt(w, f, t);
  const point = aim ?? (t && at && add(copy(vec(), at), t.vel, dist(at, f.pos) / arms.bullet));
  const to = point && unit(sub(point, f.pos)), dir = to && angle(nose, to) < cone ? to : nose;
  f.side = -f.side;
  const from = add(add(copy(vec(), f.pos), rightOf(f), f.side * 2.1), nose, 1.5);
  // convergence des deux ailes vers le point visé
  const end = add(copy(vec(), f.pos), dir, point ? dist(point, f.pos) : 220);
  const v = unit(add(unit(sub(end, from)), jolt(w, 0.012)));
  w.bullets.push({ p: from, v: scale(v, arms.bullet + (f.spec.arms ? 0 : f.speed)), life: arms.life, dmg: f.spec.gunDmg, by: f, lag: f.lag });
  w.emit({ type: 'shot', by: f, at: from });
}
/** Lance une salve, guidée si la cible est verrouillée ; faux sans munitions */
export function fireMissiles(w: World, f: Fighter) {
  if (f.missiles <= 0) return false;
  const n = Math.min(f.spec.salvo, f.missiles), target = f.lock >= 1 && f.target && !hidden(f.target) ? f.target : null, right = rightOf(f), { missile } = armsOf(f);
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : i ? 1 : -1, dir = unit(add(heading(f.yaw, f.pitch), right, s * 0.18));
    w.missiles.push({ id: ++ids, p: add(copy(vec(), f.pos), right, s * 2), v: scale(dir, missile.start), life: missile.life, by: f, dmg: missile.dmg, target, lost: false });
  }
  f.missiles -= n; w.emit({ type: 'launch', by: f, target });
  return true;
}
export function dropDecoys(w: World, f: Fighter) {
  if (f.decoys <= 0) return false;
  f.decoys--;
  const back = scale(heading(f.yaw, f.pitch), -1), v = scale(copy(vec(), back), 14); v.y -= 6;
  const decoy: Decoy = { p: add(copy(vec(), f.pos), back, 8), v, life: 4 };
  w.decoys.push(decoy);
  for (const m of w.missiles) if (m.target === f && dist(m.p, f.pos) < 320) m.target = decoy;
  w.emit({ type: 'decoy', by: f, decoy });
  return true;
}
/** Déclenche le pouvoir de l'oiseau ; faux s'il n'est pas prêt, ou s'il manque une cible au faucon */
export function usePower(w: World, f: Fighter) {
  if (!f.kind || f.spCd > 0) return false;
  let lost = 0;
  const shake = (m: Missile) => { if (m.target) lost++; m.target = null; m.lost = true; };
  if (f.kind === 'faucon') {
    const t = f.target;
    if (f.move || !t || hidden(t) || dist(seenAt(w, f, t), f.pos) > CLAW_REACH) return false;
    f.dash = { target: t, t: 0 };
  }
  f.spOn = f.spec.dur; f.spCd = f.spec.cd;
  if (f.kind === 'chouette') for (const m of w.missiles) if (m.target === f) shake(m);
  if (f.kind === 'coq') {                                    // le chant répare, dérègle les missiles et désoriente les ennemis proches
    const near = (p: Vec) => dist(p, f.pos) < CROW.reach;
    for (const m of w.missiles) if (m.by.team !== f.team && near(m.p)) { shake(m); add(m.v, jolt(w, 50)); }
    for (const o of w.fighters) if (near(o.pos)) {
      if (o.team === f.team) o.hp = Math.min(o.max, o.hp + o.max * (o === f ? CROW.heal : CROW.mates));
      else if (o.brain) o.daze = CROW.daze;
      else o.lock = 0;
    }
  }
  w.emit({ type: 'power', by: f, lost });
  return true;
}
export function damage(w: World, f: Fighter, dmg: number, by: Fighter, at: Vec) {
  if (w.replica || f.dead || f.dash || f.safe > 0) return;
  if (f.kind === 'cigogne' && f.spOn > 0) dmg *= 0.2;
  f.hp -= dmg; f.hitAt = w.time; f.hitBy = by;
  w.emit({ type: 'hit', who: f, by, dmg, at });
  if (f.hp <= 0) kill(w, f, by);
}
/** Abat une machine ; `by` est elle-même si personne n'y est pour rien */
export function kill(w: World, f: Fighter, by: Fighter) {
  f.hp = 0; f.dead = true;
  const i = w.fighters.indexOf(f); if (i >= 0) w.fighters.splice(i, 1);
  by.turbo.charge = Math.min(TURBO.max, by.turbo.charge + TURBO.kill);
  w.emit({ type: 'kill', who: f, by });
}
/** Verrouillage : 0,7 s avec la cible devant soi */
export function stepLock(w: World, f: Fighter, dt: number) {
  const t = f.target;
  f.lock = t && angle(heading(f.yaw, f.pitch), sub(seenAt(w, f, t), f.pos)) < 0.45 ? Math.min(1, f.lock + dt / 0.7) : Math.max(0, f.lock - dt * 2);
}

const buried = (w: World, p: Vec) => { const h = w.height(p.x, p.z); return (h !== null && p.y < h - 1) || p.y < -60; };
const touched = (w: World, from: Vec, to: Vec, by: Fighter, extra: number, lag = 0) => w.fighters.find(o => o.team !== by.team && sweeps(from, to, seenAt(w, { lag }, o), o.radius + extra));
/** Plumes en vol */
export function stepBullets(w: World, dt: number) {
  w.bullets = w.bullets.filter(b => {
    const from = copy(vec(), b.p); add(b.p, b.v, dt); b.life -= dt;
    if (b.life <= 0) return false;
    if (buried(w, b.p)) { w.emit({ type: 'ground', at: b.p }); return false; }
    const f = touched(w, from, b.p, b.by, 0, b.lag); if (f) damage(w, f, b.dmg, b.by, b.p);
    return !f;
  });
}
/** Tirs, missiles et leurres en vol */
export function stepShots(w: World, dt: number) {
  stepBullets(w, dt);
  w.missiles = w.missiles.filter(m => {
    m.life -= dt;
    let t = m.target;
    if (t && (isFighter(t) ? t.dead : t.life <= 0)) { t = m.target = null; m.lost = true; }
    const { missile } = armsOf(m.by), speed = Math.min(len(m.v) + missile.push * dt, missile.max), dir = unit(copy(vec(), m.v));
    if (t) {
      const want = unit(sub(isFighter(t) ? t.pos : t.p, m.p)), a = angle(dir, want);
      if (a > 0.001) { const k = Math.min(1, missile.turn * dt / a); unit(add(scale(dir, 1 - k), want, k)); }
    }
    const from = copy(vec(), m.p); copy(m.v, scale(dir, speed)); add(m.p, m.v, dt);
    let boom = m.life <= 0 || buried(w, m.p);
    if (!boom && t && !isFighter(t)) boom = sweeps(from, m.p, t.p, 7);
    if (!boom && !m.lost) { const f = touched(w, from, m.p, m.by, 2.7); if (f && f.safe <= 0) { boom = true; damage(w, f, m.dmg, m.by, m.p); } }
    if (boom) w.emit({ type: 'boom', at: m.p });
    return !boom;
  });
  w.decoys = w.decoys.filter(d => { d.life -= dt; add(d.p, d.v, dt); return d.life > 0; });
}

/** Angle dans lequel un bot peut corriger son tir vers le point qu'il vise */
export const BOT_CONE = 0.24;
/** Un pas complet pour un pilote dont on a la commande */
export function pilot(w: World, f: Fighter, cmd: Command, dt: number) {
  stepStocks(f, cmd, dt);
  if (cmd.move) startMove(w, f, cmd.move);
  if (cmd.power) usePower(w, f);
  if (cmd.decoy) dropDecoys(w, f);
  steer(w, f, cmd, dt); if (f.dead) return;
  sense(f, w.height); clearGround(f, dt); turnBack(f, beyond(w, f.pos), w.arena, dt);
  if (f.target && (f.target.dead || hidden(f.target))) f.target = null;
  stepLock(w, f, dt);
  if (cmd.missile && !f.daze) fireMissiles(w, f);
  if (cmd.fire) fireGuns(w, f, cmd.cone ?? BOT_CONE, cmd.aim);
}
export function stepBots(w: World, dt: number) {
  w.time += dt; w.flip = !w.flip;                             // un pas sur deux dans l'autre sens : agir en premier n'avantage personne
  for (const f of w.flip ? [...w.fighters] : [...w.fighters].reverse()) if (f.brain && !f.dead) pilot(w, f, think(w, f, f.brain, dt), dt);
}
/** Fait avancer les bots, puis les tirs */
export function stepWorld(w: World, dt: number) { stepBots(w, dt); stepShots(w, dt); }
