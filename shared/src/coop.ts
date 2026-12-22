// Une partie en Coop, sans réseau ni affichage : le serveur la fait avancer et l'annonce aux joueurs
import { BIRDS, type BirdKind } from './birds.ts';
import { SKILLS, newBrain, type Level } from './brain.ts';
import { FOES, foeSpec, type FoeType } from './foes.ts';
import { type HeightAt } from './terrain.ts';
import { clamp, copy, damp, dist, vec, type Vec } from './vec.ts';
import { enemyStart, waveList, waveSkill } from './waves.ts';
import { STEP, packEvent, packMate, packMissile, packOwn, packShot, packSight, type CoopEvent, type NetCommand, type NetEvent, type Packed, type Snapshot } from './wire.ts';
import { newFighter, newWorld, pilot, sense, stepBots, stepShots, type Command, type Fighter, type World } from './world.ts';

export const COOP = {
  min: 2, max: 4,
  /** Relever un allié : rester à moins de `reach` mètres pendant `hold` secondes, avant qu'il soit hors combat */
  reach: 55, hold: 3, bleed: 30,
  /** Part de coque rendue à un oiseau relevé, et secondes intouchable */
  hp: 0.5, safe: 2.5,
  pause: 6,
};
/** Sans nouvelle d'un joueur : on attend, puis il file droit, puis le pilote automatique prend la main. En pas. */
const WAIT = 8, AUTO = 45;
const PAST = 16;                                             // positions gardées, en pas
const NEUTRAL: Command = { turn: 0, climb: 0, boost: false, dive: false, slow: false };
const KINDS = Object.keys(BIRDS) as BirdKind[];

export interface Player {
  id: string; f: Fighter; kind: BirdKind; queue: NetCommand[]; ack: number; kills: number; saves: number;
  /** Pas de jeu auxquels le joueur a droit : envoyer plus de commandes ne fait pas voler plus vite */
  credit: number; silent: number;
  down: { bleed: number; save: number; out: boolean } | null;
}
export class Coop {
  readonly world: World;
  readonly players = new Map<string, Player>();
  tick = 0; wave = 0; score = 0; over = false;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null = 4;
  private species = new Map<number, 'corbeau' | 'vautour' | BirdKind>();
  private trace = new Map<number, Vec[]>();
  private events: Packed[] = [];
  readonly level: Level;

  constructor(o: { arena: { x: number; z: number; r: number }; height: HeightAt; level: Level; random?: () => number }) {
    this.level = o.level;
    this.world = newWorld({ arena: o.arena, height: o.height, random: o.random ?? Math.random, emit: e => this.on(e), past: (f, lag) => this.past(f, lag) });
  }

  join(id: string, kind: BirdKind): Player {
    const { arena } = this.world, side = [0, -1, 1, 2][this.players.size % 4] * 30;
    const f = newFighter(BIRDS[kind], kind, 0, vec(arena.x + side, 150, arena.z + 420)); f.safe = COOP.safe;
    const p: Player = { id, f, kind, queue: [], ack: 0, kills: 0, saves: 0, credit: 0, silent: 0, down: null };
    this.world.fighters.push(f); this.players.set(id, p); return p;
  }
  leave(id: string) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id); p.f.dead = true; this.world.fighters = this.world.fighters.filter(f => f !== p.f);
    this.checkOver();
  }
  command(id: string, c: NetCommand) {
    const p = this.players.get(id); if (!p || p.down || c.seq <= (p.queue.at(-1)?.seq ?? p.ack)) return;
    p.queue.push(c); if (p.queue.length > 20) p.queue.shift();
  }
  get flying() { return [...this.players.values()].filter(p => !p.down); }

  step() {
    if (this.over) return;
    const w = this.world; this.tick++;
    for (const p of this.players.values()) if (!p.down) this.drive(p);
    stepBots(w, STEP);
    this.remember();
    stepShots(w, STEP);
    for (const p of this.players.values()) if (p.down) this.rescue(p);
    this.checkOver(); if (!this.over) this.waves();
  }
  private drive(p: Player) {
    const { f } = p; p.credit = Math.min(10, p.credit + 1.02);  // un peu plus d'un : les horloges ne battent pas toutes pareil
    if (p.queue.length) { p.silent = 0; f.brain = undefined; }
    else if (++p.silent > AUTO) f.brain ??= newBrain(SKILLS.normal, this.world.random);
    if (f.brain) { f.lag = 0; return; }                       // stepBots le conduit
    for (let n = 0; n < 3 && p.credit >= 1 && p.queue.length && !p.down; n++) {
      const c = p.queue.shift()!; p.ack = c.seq; p.credit--;
      f.lag = clamp(this.tick - c.view, 0, PAST - 2); aimAt(f, this.world.fighters.find(o => o.id === c.target && o.team !== f.team) ?? null);
      pilot(this.world, f, c, STEP);
    }
    if (p.silent > WAIT && p.credit >= 1) { p.credit--; pilot(this.world, f, NEUTRAL, STEP); }
  }
  private remember() {
    const alive = new Set<number>();
    for (const f of this.world.fighters) {
      alive.add(f.id); let t = this.trace.get(f.id); if (!t) this.trace.set(f.id, t = []);
      t.unshift(copy(vec(), f.pos)); if (t.length > PAST) t.pop();
    }
    for (const id of this.trace.keys()) if (!alive.has(id)) this.trace.delete(id);
    this.seen = this.tick;
  }
  private seen = 0;
  private past(f: Fighter, lag: number): Vec {
    const t = this.trace.get(f.id), k = lag - (this.tick - this.seen); if (!t || k <= 0) return f.pos;   // le pas en cours n'est peut-être pas encore noté
    const i = Math.min(Math.floor(k), t.length - 1), a = t[i], b = t[Math.min(i + 1, t.length - 1)], u = Math.min(1, k - i);
    return vec(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
  }
  /** Oiseau abattu : il plane jusqu'au sol, et un allié qui reste près de lui le relève */
  private rescue(p: Player) {
    const { f } = p, d = p.down!, w = this.world;
    if (d.out) return;
    f.speed = damp(f.speed, 0, 1.2, STEP); f.pitch = damp(f.pitch, 0, 3, STEP); f.roll = damp(f.roll, 0.5, 3, STEP);
    f.pos.x += Math.sin(f.yaw) * f.speed * STEP; f.pos.z -= Math.cos(f.yaw) * f.speed * STEP; sense(f, w.height);
    const rest = f.ground + 12; f.pos.y = f.pos.y > rest ? Math.max(rest, f.pos.y - 14 * STEP) : damp(f.pos.y, rest, 4, STEP);
    const near = this.flying.filter(o => dist(o.f.pos, f.pos) < COOP.reach);
    if (near.length) d.save += near.length * STEP / COOP.hold;
    else { d.save = Math.max(0, d.save - STEP / COOP.hold / 2); d.bleed -= STEP; }   // le temps s'arrête pendant un sauvetage
    if (d.save >= 1) { for (const o of near) o.saves++; this.raise(p); this.tell({ type: 'saved', who: f, by: near[0].f }); }
    else if (d.bleed <= 0) { d.out = true; this.tell({ type: 'out', who: f }); }
  }
  private raise(p: Player) {
    const { f } = p; p.down = null; p.queue = []; p.silent = 0;
    Object.assign(f, { dead: false, hp: f.max * COOP.hp, safe: COOP.safe, speed: f.spec.cruise, pitch: 0.35, roll: 0, move: null, dash: null, target: null, lock: 0, daze: 0, spOn: 0, brain: undefined });
    f.missiles = Math.max(f.missiles, 2); f.decoys = Math.max(f.decoys, 1); this.world.fighters.push(f);
  }
  private waves() {
    const w = this.world; if (w.fighters.some(f => f.team)) return;
    if (this.next === null) {                                  // vague terminée : tout le monde est réparé, et les absents reviennent
      this.next = COOP.pause; this.score += 250 * this.wave; this.tell({ type: 'cleared', n: this.wave, points: 250 * this.wave });
      for (const p of this.players.values()) {
        if (p.down) { const { out } = p.down, a = this.flying[0]; if (out && a) copy(p.f.pos, vec(a.f.pos.x + 25, a.f.pos.y + 10, a.f.pos.z + 25)); this.raise(p); this.tell({ type: 'back', who: p.f }); }
        else p.f.hp = Math.min(p.f.max, p.f.hp + p.f.max * 0.25);
        p.f.missiles = p.f.spec.missiles; p.f.decoys = 3;
      }
    }
    this.next -= STEP; if (this.next > 0) return;
    this.next = null; const list = waveList(++this.wave, this.players.size);
    for (const type of list) this.spawn(type);
    this.tell({ type: 'wave', n: this.wave, aces: list.filter(t => t === 'boss').length });
  }
  private spawn(type: FoeType) {
    const w = this.world, any = <T>(l: T[]) => l[Math.floor(w.random() * l.length)], prey = any(this.flying).f, ace = any(KINDS), at = enemyStart(w, prey);
    const f = newFighter(foeSpec(type, ace), type === 'boss' ? ace : null, 1, at, Math.atan2(prey.pos.x - at.x, at.z - prey.pos.z));
    f.brain = newBrain(waveSkill(SKILLS[this.level], this.wave), w.random); this.species.set(f.id, type === 'boss' ? ace : type); w.fighters.push(f);
  }
  private checkOver() { if (this.players.size && !this.flying.length) this.over = true; }

  private tell(e: CoopEvent) { this.push(packEvent(e)); }
  private push(e: Packed | null) { if (e) this.events.push(e); }
  private on(e: NetEvent) {
    if (e.type === 'shot') { const b = this.world.bullets.at(-1)!; return this.push(packShot(b)); }
    this.push(packEvent(e)); if (e.type !== 'kill') return;
    const killer = [...this.players.values()].find(p => p.f === e.by), prey = [...this.players.values()].find(p => p.f === e.who);
    if (prey) { prey.down = { bleed: COOP.bleed, save: 0, out: false }; prey.queue = []; prey.f.brain = undefined; return this.tell({ type: 'down', who: prey.f }); }
    const s = this.species.get(e.who.id)!; this.species.delete(e.who.id);
    this.score += FOES[s in FOES ? s as FoeType : 'boss'].pts; if (killer) killer.kills++;
  }

  /** Photo commune à tous, à compléter par `own` pour chaque joueur. À prendre tous les SNAP pas : elle emporte les évènements. */
  snapshot(): Snapshot {
    const w = this.world, all = [...this.players.values()], { events } = this; this.events = [];
    return {
      tick: this.tick, events, missiles: w.missiles.map(packMissile),
      sights: [...all.map(p => packSight(p.f, p.kind, { auto: !!p.f.brain, down: !!p.down, out: !!p.down?.out })), ...w.fighters.filter(f => f.team).map(f => packSight(f, this.species.get(f.id)!))],
      mates: all.map(p => packMate({ id: p.f.id, bleed: p.down?.bleed ?? 0, save: p.down?.save ?? 0, kills: p.kills })),
      game: [this.wave, this.next === null ? -1 : Math.ceil(this.next * 10), w.fighters.filter(f => f.team).length, this.score], you: 0, ack: 0, own: null,
    };
  }
  own(id: string): Pick<Snapshot, 'you' | 'ack' | 'own'> {
    const p = this.players.get(id); return p ? { you: p.f.id, ack: p.ack, own: p.down ? null : packOwn(p.f) } : { you: 0, ack: 0, own: null };
  }
}
/** Change de cible : le verrouillage repart de zéro */
export function aimAt(f: Fighter, t: Fighter | null) { if (f.target !== t) { f.target = t; f.lock = 0; } }
