// Le fond commun des parties en ligne, sans réseau ni affichage : commandes des joueurs, compensation du retard, annonces.
// Chaque mode y ajoute ses règles : coop.ts, teams.ts et royale.ts.
import { BIRDS, type BirdKind } from './birds.ts';
import { SKILLS, newBrain, type Level, type Skill } from './brain.ts';
import { type HeightAt } from './terrain.ts';
import { clamp, copy, vec, type Vec } from './vec.ts';
import { STEP, packEvent, packMissile, packOwn, packShot, type NetCommand, type NetEvent, type Packed, type Snapshot } from './wire.ts';
import { hidden, newFighter, newWorld, pilot, stepBots, stepShots, type Command, type Fighter, type World } from './world.ts';

/** Sans nouvelle d'un joueur : on attend, puis il file droit, puis le pilote automatique prend la main. En pas. */
const WAIT = 8, AUTO = 45;
const PAST = 16;                                             // positions gardées, en pas
const NEUTRAL: Command = { turn: 0, climb: 0, boost: false, dive: false, slow: false };
export const KINDS = Object.keys(BIRDS) as BirdKind[];

export interface Player {
  id: string; f: Fighter; kind: BirdKind; queue: NetCommand[]; ack: number; kills: number;
  /** Pas de jeu auxquels le joueur a droit : envoyer plus de commandes ne fait pas voler plus vite */
  credit: number; silent: number;
  /** Faux pour un bot qui tient une place */
  human: boolean;
  /** Pas de son dernier signalement */
  pinged: number;
}
export interface MatchOptions { arena: { x: number; z: number; r: number }; height: HeightAt; level: Level; random?: () => number }
export abstract class Match<P extends Player = Player> {
  readonly world: World;
  readonly players = new Map<string, P>();
  readonly level: Level;
  tick = 0; over = false;
  private trace = new Map<number, Vec[]>();
  private events: Packed[] = [];
  private seen = 0;

  constructor(o: MatchOptions) {
    this.level = o.level;
    this.world = newWorld({ arena: o.arena, height: o.height, random: o.random ?? Math.random, emit: e => this.on(e), past: (f, lag) => this.past(f, lag) });
  }
  abstract join(id: string, kind: BirdKind, team?: number): P;
  abstract leave(id: string): void;
  /** Ce que le mode fait après chaque pas du monde */
  protected abstract rules(): void;
  protected abstract killed(who: Fighter, by: Fighter): void;
  /** Photo commune à tous, à compléter par `own` pour chaque joueur. À prendre tous les SNAP pas : elle emporte les évènements. */
  abstract snapshot(): Snapshot;

  protected seat(id: string, kind: BirdKind, team: number, at: Vec, yaw = 0): Player {
    return { id, f: newFighter(BIRDS[kind], kind, team, at, yaw), kind, queue: [], ack: 0, kills: 0, credit: 0, silent: 0, human: true, pinged: -99 };
  }
  get humans() { return [...this.players.values()].filter(p => p.human); }
  protected of(f: Fighter) { for (const p of this.players.values()) if (p.f === f) return p; return null; }

  command(id: string, c: NetCommand) {
    const p = this.players.get(id); if (!p || !p.human || p.f.dead || c.seq <= (p.queue.at(-1)?.seq ?? p.ack)) return;
    p.queue.push(c); if (p.queue.length > 20) p.queue.shift();
  }
  /** Montre une machine ennemie à son équipe, une fois par seconde au plus */
  ping(id: string, target: unknown) {
    const p = this.players.get(id), who = this.world.fighters.find(o => o.id === target); if (!p || p.f.dead || !who || who.team === p.f.team || hidden(who) || this.tick < p.pinged + 30) return;
    p.pinged = this.tick; this.tell({ type: 'ping', by: p.f, who });
  }
  step() {
    if (this.over) return;
    const w = this.world; this.tick++;
    for (const p of this.players.values()) if (!p.f.dead) this.drive(p);
    stepBots(w, STEP);
    this.remember();
    stepShots(w, STEP);
    this.rules();
  }
  /** Adresse du bot qui tient la place de ce joueur */
  protected skill(p: P): Skill { return p.human ? SKILLS.normal : SKILLS[this.level]; }
  private drive(p: P) {
    const { f } = p; p.credit = Math.min(10, p.credit + 1.02);  // un peu plus d'un : les horloges ne battent pas toutes pareil
    if (p.human && p.queue.length) { p.silent = 0; f.brain = undefined; }
    else if (!p.human || ++p.silent > AUTO) f.brain ??= newBrain(this.skill(p), this.world.random);
    if (f.brain) { f.lag = 0; return; }                       // stepBots le conduit
    for (let n = 0; n < 3 && p.credit >= 1 && p.queue.length && !f.dead; n++) {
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
  private past(f: Fighter, lag: number): Vec {
    const t = this.trace.get(f.id), k = lag - (this.tick - this.seen); if (!t || k <= 0) return f.pos;   // le pas en cours n'est peut-être pas encore noté
    const i = Math.min(Math.floor(k), t.length - 1), a = t[i], b = t[Math.min(i + 1, t.length - 1)], u = Math.min(1, k - i);
    return vec(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
  }

  protected tell(e: NetEvent) { const p = packEvent(e); if (p) this.events.push(p); }
  private on(e: NetEvent) {
    if (e.type === 'shot') { this.events.push(packShot(this.world.bullets.at(-1)!)); return; }
    this.tell(e); if (e.type === 'kill') this.killed(e.who, e.by);
  }
  /** Début de photo : ce que tous les modes envoient */
  protected base() {
    const { events } = this; this.events = [];
    return { tick: this.tick, events, missiles: this.world.missiles.map(packMissile), you: 0, team: 0, ack: 0, own: null };
  }
  own(id: string): Pick<Snapshot, 'you' | 'team' | 'ack' | 'own'> {
    const p = this.players.get(id); return p ? { you: p.f.id, team: p.f.team, ack: p.ack, own: p.f.dead ? null : packOwn(p.f) } : { you: 0, team: 0, ack: 0, own: null };
  }
}
/** Change de cible : le verrouillage repart de zéro */
export function aimAt(f: Fighter, t: Fighter | null) { if (f.target !== t) { f.target = t; f.lock = 0; } }
