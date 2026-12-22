// Côté joueur : son oiseau est prédit tout de suite, puis corrigé d'après le serveur ; les autres sont montrés avec un
// léger retard, entre deux photos déjà reçues, pour voler sans à-coups.
import { BIRDS, type BirdKind } from './birds.ts';
import { aimAt } from './match.ts';
import { type HeightAt } from './terrain.ts';
import { add, angleDiff, clamp, copy, dist, heading, scale, sub, vec, type Vec } from './vec.ts';
import { SNAP, STEP, applyOwn, kindOf, packCommand, readCommand, readEvent, readBonus, readMissile, readSight, specOf, type Bonus, type NetCommand, type NetEvent, type Packed, type Shot, type Sight, type Snapshot } from './wire.ts';
import { newFighter, newWorld, pilot, type Command, type Fighter, type GameEvent, type Missile, type World } from './world.ts';

interface Pose { pos: Vec; yaw: number; pitch: number; roll: number; speed: number }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k, lerpAngle = (a: number, b: number, k: number) => a + angleDiff(b, a) * k;
/** Entre deux attitudes. À la fin d'un demi-tour, la même attitude s'écrit autrement : on saute de l'une à l'autre. */
function blend<T extends Pose>(a: Pose, b: Pose, k: number, out: T): T {
  if (Math.abs(angleDiff(b.yaw, a.yaw)) > 1.5) { const o = k < 0.5 ? a : b; Object.assign(out, { yaw: o.yaw, pitch: o.pitch, roll: o.roll }); }
  else { const u = Math.min(1, k); out.yaw = lerpAngle(a.yaw, b.yaw, u); out.pitch = lerpAngle(a.pitch, b.pitch, u); out.roll = lerpAngle(a.roll, b.roll, u); }
  out.speed = lerp(a.speed, b.speed, Math.min(1, k));
  out.pos.x = lerp(a.pos.x, b.pos.x, k); out.pos.y = lerp(a.pos.y, b.pos.y, k); out.pos.z = lerp(a.pos.z, b.pos.z, k); return out;
}
const poseOf = (f: Pose): Pose => ({ pos: copy(vec(), f.pos), yaw: f.yaw, pitch: f.pitch, roll: f.roll, speed: f.speed });
interface Photo { tick: number; sights: Map<number, Sight>; missiles: Map<number, ReturnType<typeof readMissile>> }

export interface ReplicaHooks {
  /** Crée une machine qui arrive en vue ; l'affichage y accroche son modèle */
  make?: (s: Sight) => Fighter;
  /** Une machine qui n'est plus là */
  drop?: (f: Fighter) => void;
  /** Représente le joueur dans les évènements et les missiles, à la place de son oiseau prédit */
  face?: Fighter;
  /** `mine` : l'évènement vient de la prédiction, pas du serveur. `raw` : l'évènement tel que reçu, avec les numéros des machines */
  emit?: (e: NetEvent | Shot, mine: boolean, raw?: Packed) => void;
}
export class Replica {
  /** Oiseau du joueur tel que le serveur le verra une fois ses commandes reçues */
  me: Fighter;
  /** Ce qu'il faut afficher de lui */
  shown: Pose;
  others = new Map<number, Fighter>(); sights = new Map<number, Sight>(); missiles: Missile[] = [];
  /** Lignes des joueurs, état de la partie et bonus, dans le format du mode */
  rows: number[][] = []; game: number[] = []; bonus: Bonus[] = [];
  id = 0; team = 0;
  /** Le serveur conduit l'oiseau : abattu, ou pilote automatique */
  driven = true;
  /** Dernière correction, en mètres, pour les mesures */
  error = 0;
  private world: World; private hooks: ReplicaHooks;
  private photos: Photo[] = []; private later: { tick: number; e: Packed }[] = []; private gone = new Set<number>(); private flying = new Map<number, Missile>();
  private pending: NetCommand[] = []; private seq = 0; private before: Pose; private off = vec();
  private now = 0; private delays: { at: number; d: number }[] = [];
  /** Pas du serveur affiché, avec sa fraction */
  view = 0;
  /** Pas du serveur à l'instant présent, estimé d'après la photo la moins retardée */
  private present = 0;

  constructor(o: { kind: BirdKind; arena: World['arena']; height: HeightAt } & ReplicaHooks) {
    this.hooks = o; this.me = newFighter(BIRDS[o.kind], o.kind, 0, vec(o.arena.x, 150, o.arena.z + 420)); this.shown = poseOf(this.me); this.before = poseOf(this.me);
    this.world = newWorld({ arena: o.arena, height: o.height, replica: true });
  }
  find = (id: number): Fighter | null => id === this.id ? this.me : this.others.get(id) ?? null;
  /** Vrai dès la première photo reçue */
  private face = (f: Fighter | null) => f === this.me ? this.hooks.face ?? f : f;
  get ready() { return this.photos.length > 0; }
  get sight() { return this.sights.get(this.id) ?? null; }

  receive(s: Snapshot) {
    const last = this.photos.at(-1); if (last && s.tick <= last.tick) return;
    if (last && s.tick - last.tick > 60) this.photos = [];    // longue coupure : on repart de la photo
    // vue par le joueur, son équipe est toujours la 0
    this.id = s.you; this.team = s.team; const side = (o: Sight) => { o.team = o.team === s.team ? 0 : o.team + 1; return o; };
    this.photos.push({ tick: s.tick, sights: new Map(s.sights.map(a => [a[0], side(readSight(a))])), missiles: new Map(s.missiles.map(a => [a[0], readMissile(a)])) });
    this.rows = s.rows; this.game = s.game; if (s.bonus) this.bonus = s.bonus.map(readBonus);
    // horloge : la photo la plus rapide donne l'heure du serveur, l'écart des autres donne la marge à garder
    this.delays.push({ at: this.now, d: this.now / STEP - s.tick }); this.delays = this.delays.filter(o => this.now - o.at < 4);
    for (const e of s.events) this.urgent(e) ? this.play(e) : this.later.push({ tick: s.tick, e });
    this.correct(s);
  }
  /** Ce qui touche le joueur, ou ce qu'il touche, n'attend pas */
  private urgent(e: Packed) { return ['hit', 'kill', 'claw'].includes(e[0] as string) && (e[1] === this.id || e[2] === this.id) || ['down', 'out', 'saved', 'back', 'wave', 'cleared', 'ping'].includes(e[0] as string) || e[0] === 'bonus' && e[1] === this.id; }
  private play(e: Packed) {
    // déjà joués par la prédiction, sauf un missile esquivé que seul le serveur peut juger
    if (e[1] === this.id && (['shot', 'launch', 'power', 'decoy', 'claw'].includes(e[0] as string) || e[0] === 'move' && !e[2])) return;
    const ev = readEvent(e, id => this.face(this.find(id))); if (!ev) return;
    this.hooks.emit?.(ev, false, e);
    if (ev.type === 'kill' && ev.who.team) { this.gone.add(ev.who.id); ev.who.dead = true; this.others.delete(ev.who.id); }
  }
  private correct(s: Snapshot) {
    const mine = this.photos.at(-1)!.sights.get(this.id), driven = !s.own || !!mine?.auto && !this.pending.length;
    this.pending = driven ? [] : this.pending.filter(c => c.seq > s.ack);
    this.driven = driven; if (!s.own) { Object.assign(this.me, { hp: mine?.hp ?? 0, dead: true, move: null, dash: null, boost: false }); return; }
    const was = copy(vec(), this.me.pos), jump = this.me.dead;
    applyOwn(this.me, s.own, this.find); this.me.dead = false;
    for (const c of this.pending) { this.before = poseOf(this.me); this.apply(c, () => {}); }
    if (!this.pending.length) this.before = poseOf(this.me);
    const gap = sub(was, this.me.pos); this.error = jump || driven ? 0 : Math.hypot(gap.x, gap.y, gap.z);
    if (this.error < 60) add(this.off, gap, jump || driven ? 0 : 1);
  }
  private apply(c: NetCommand, emit: (e: GameEvent) => void) {
    // les missiles et les leurres appartiennent au serveur ; les plumes prédites ne servent qu'à l'affichage
    const w = this.world; w.fighters = [this.me, ...this.others.values()]; w.missiles = []; w.decoys = []; w.bullets = []; w.emit = emit;
    aimAt(this.me, this.others.get(c.target) ?? null); pilot(w, this.me, c, STEP);
  }
  /** Un pas de vol du joueur : prédit tout de suite, et rend la commande à envoyer */
  step(c: Command & { target: number }): number[] {
    const packed = packCommand({ ...c, seq: ++this.seq, view: Math.max(0, this.view) }), read = readCommand(packed)!;   // on prédit avec la commande telle que le serveur la lira
    this.pending.push(read); if (this.pending.length > 90) this.pending.shift();
    if (this.driven) { this.driven = false; this.off = vec(); this.before = poseOf(this.me); this.off = sub(this.shown.pos, this.me.pos); }
    this.before = poseOf(this.me);
    this.apply(read, e => { if (!('by' in e)) return; this.hooks.emit?.({ ...e, by: this.face(e.by)!, ...(e.type === 'shot' && { v: copy(vec(), this.world.bullets.at(-1)!.v) }) }, true); });
    return packed;
  }
  /** Avance l'affichage de dt secondes. `part` : fraction du prochain pas du joueur déjà écoulée. */
  advance(dt: number, part = 1) {
    this.now += dt; if (!this.photos.length) return;
    const d = this.delays.map(o => o.d), best = Math.min(...d), worst = Math.max(...d);
    this.present = this.now / STEP - best;
    const goal = this.present - clamp(SNAP + 0.5 + (worst - best), SNAP + 0.5, 12);
    this.view += dt / STEP; const late = goal - this.view; this.view = Math.abs(late) > 15 ? goal : this.view + late * Math.min(1, dt * 3);
    while (this.photos.length > 2 && this.photos[1].tick <= this.view) this.photos.shift();
    while (this.later.length && this.later[0].tick <= this.view + 0.5) this.play(this.later.shift()!.e);
    this.showOthers(); this.showMissiles(); this.showMe(dt, part);
  }
  private span() {
    const [a, b = a] = this.photos, k = b === a ? 0 : clamp((this.view - a.tick) / (b.tick - a.tick), 0, 1 + 4 / (b.tick - a.tick));   // sans nouvelles, on prolonge 4 pas au plus
    return { a, b, k };
  }
  private showOthers() {
    const { a, b, k } = this.span(); this.sights = new Map();
    for (const s of k < 1 ? a.sights.values() : b.sights.values()) {
      const to = b.sights.get(s.id); if (!to && k >= 1) continue;
      const now = blend(s === to ? a.sights.get(s.id) ?? s : s, to ?? s, to ? k : 0, { ...to ?? s, pos: vec() }); this.sights.set(s.id, now);
      if (s.id === this.id || this.gone.has(s.id)) continue;
      let f = this.others.get(s.id);
      if (!f) { f = this.hooks.make?.(now) ?? newFighter(specOf(now), kindOf(now), now.team, vec()); f.id = s.id; f.team = now.team; this.others.set(s.id, f); }
      copy(f.pos, now.pos); copy(f.vel, now.down ? vec() : scale(heading(now.yaw, now.pitch), now.speed));
      Object.assign(f, { yaw: now.yaw, pitch: now.pitch, roll: now.roll, speed: now.speed, hp: now.hp, boost: now.boost, spOn: now.power ? 1 : 0, dead: now.down,
        dash: now.dash ? f.dash ?? { target: f, t: 0 } : null, move: now.move ? f.move ?? { kind: 'left', t: 0, pitch: 0, roll: 0, up: false, side: 1 } : null });
    }
    for (const id of this.gone) if (!a.sights.has(id) && !b.sights.has(id)) this.gone.delete(id);   // il peut revenir avec le même numéro
    for (const [id, f] of this.others) if (!this.sights.has(id)) { this.others.delete(id); f.dead = true; this.hooks.drop?.(f); }
  }
  private showMissiles() {
    const { a, b, k } = this.span(), seen = new Set<number>(), list: Missile[] = [];
    for (const m of (k < 1 ? a : b).missiles.values()) {
      const to = b.missiles.get(m.id) ?? m, from = a.missiles.get(m.id) ?? m, by = this.face(this.find(m.by)); if (!by) continue;
      let o = this.flying.get(m.id); if (!o) this.flying.set(m.id, o = { id: m.id, p: vec(), v: vec(), life: 9, by, dmg: 0, target: null, lost: false });
      o.target = this.face(this.find(to.target)); seen.add(m.id);
      for (const c of ['x', 'y', 'z'] as const) { o.p[c] = lerp(from.p[c], to.p[c], k); o.v[c] = lerp(from.v[c], to.v[c], Math.min(1, k)); }
      if (to.target === this.id) add(o.p, o.v, clamp(this.present - this.view, 0, 10) * STEP * clamp(dist(o.p, this.me.pos) / 60, 0, 1));   // montré là où il est vraiment, pour esquiver au bon moment
      list.push(o);
    }
    for (const id of this.flying.keys()) if (!seen.has(id)) this.flying.delete(id);
    this.missiles = list;
  }
  private showMe(dt: number, part: number) {
    const s = this.sight;
    if (this.driven) { if (s) { Object.assign(this.shown, poseOf(s)); } this.off = vec(); return; }
    blend(this.before, this.me, clamp(part, 0, 1), this.shown);
    scale(this.off, Math.exp(-9 * dt)); add(this.shown.pos, this.off);
  }
}
