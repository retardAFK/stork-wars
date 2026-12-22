// Battle royale : une seule vie, une zone qui se referme sur la ville et des bonus à ramasser
import { type BirdKind } from './birds.ts';
import { type MatchOptions } from './match.ts';
import { dist, vec, type Vec } from './vec.ts';
import { Versus, type Rival } from './versus.ts';
import { BONUS, STEP, packBonus, type Bonus, type BonusKind, type Circle, type Snapshot } from './wire.ts';
import { TURBO } from './moves.ts';
import { STOCK, kill, type Fighter } from './world.ts';

export const ROYALE = {
  size: 16, safe: 4,
  /** Les bots s'en prennent seulement aux oiseaux proches : sans cela, la moitié tombe dans la première minute */
  wary: 160,
  /** Étapes : attente, fermeture (en secondes), rayon atteint, part de coque perdue par seconde hors de la zone */
  phases: [[30, 25, 620, 0.02], [25, 25, 400, 0.03], [20, 20, 240, 0.05], [15, 20, 120, 0.08], [15, 25, 0, 0.12]],
  /** Bonus présents au départ, secondes entre deux nouveaux, distance pour les prendre, part de coque réparée */
  bonus: { start: 14, every: 7, reach: 20, heal: 0.5 },
};
const inside = (c: Circle, p: Vec) => Math.hypot(p.x - c.x, p.z - c.z) < c.r;
export class Royale extends Versus {
  readonly size = ROYALE.size;
  zone: Circle; next: Circle; private from: Circle;
  phase = 0; closing = false; left = ROYALE.phases[0][0];
  bonus: Bonus[] = []; private ids = 0; private more = ROYALE.bonus.every; private changed = true;
  constructor(o: MatchOptions) { super(o); this.zone = this.from = { ...o.arena }; this.next = this.pick(); this.world.wary = ROYALE.wary; }

  join(id: string, kind: BirdKind): Rival { if (this.players.size >= this.size || this.tick) throw new Error('complet'); return this.add(id, kind, this.players.size, true); }
  /** Complète avec des bots et lance la partie : tout le monde part du bord, à égale distance */
  fill() {
    while (this.players.size < this.size) this.addBot(this.players.size);
    const w = this.world, turn = w.random() * Math.PI * 2;
    this.shuffle([...this.players.values()]).forEach((p, i) => { const a = turn + i / this.size * Math.PI * 2, r = w.arena.r * 0.85; this.fly(p, w.arena.x + Math.sin(a) * r, w.arena.z - Math.cos(a) * r, ROYALE.safe); });
    for (let i = 0; i < ROYALE.bonus.start; i++) this.drop(); this.guide();
  }
  get alive() { return [...this.players.values()].filter(p => !p.f.dead); }

  /** Zone suivante, entière dans celle d'aujourd'hui */
  private pick(): Circle {
    const r = ROYALE.phases[this.phase][2], { random } = this.world, a = random() * Math.PI * 2, d = Math.sqrt(random()) * (this.zone.r - r) * 0.7;
    return { x: this.zone.x + Math.sin(a) * d, z: this.zone.z + Math.cos(a) * d, r };
  }
  private shrink() {
    const [, time] = ROYALE.phases[this.phase]; this.left -= STEP;
    if (this.closing) { const k = Math.min(1, 1 - this.left / time), { from, next } = this; this.zone = { x: from.x + (next.x - from.x) * k, z: from.z + (next.z - from.z) * k, r: from.r + (next.r - from.r) * k }; }
    if (this.left <= 0) {
      if (!this.closing) { this.closing = true; this.left = time; this.from = { ...this.zone }; }
      else if (this.phase < ROYALE.phases.length - 1) { this.closing = false; this.phase++; this.left = ROYALE.phases[this.phase][0]; this.next = this.pick(); }
      else this.left = 0;
    }
    this.guide();
  }
  /** Les bots gagnent la zone suivante un peu avant qu'elle ne se ferme */
  private guide() { this.world.bounds = this.closing || this.left < 8 ? this.next : this.zone; this.world.bonus = this.bonus; }

  private drop(at?: Vec, kind: BonusKind = BONUS[Math.floor(this.world.random() * BONUS.length)]) {
    const { random, height } = this.world, c = this.next.r > 60 ? this.next : this.zone, a = random() * Math.PI * 2, r = Math.sqrt(random()) * (random() < 0.5 ? c.r : this.zone.r) * 0.9;
    const x = at?.x ?? c.x + Math.sin(a) * r, z = at?.z ?? c.z + Math.cos(a) * r;
    this.bonus.push({ id: ++this.ids, kind, pos: vec(x, Math.max((height(x, z) ?? 0) + 24, at?.y ?? 0), z) }); this.changed = true;
  }
  private take(b: Bonus) {
    const p = this.alive.find(p => dist(p.f.pos, b.pos) < ROYALE.bonus.reach && useful(p.f, b.kind)); if (!p) return true;
    give(p.f, b.kind); this.tell({ type: 'bonus', who: p.f, kind: b.kind }); this.changed = true; return false;
  }

  protected fell(prey: Rival, _killer: Rival | null) {
    prey.back = 0; prey.place = this.alive.length + 1;
    if (this.tick) this.drop(prey.f.pos, 'coque');
    const alive = this.alive; if (alive.length <= 1) { if (alive[0]) alive[0].place = 1; this.over = true; }
  }
  protected rules() {
    if (this.over) return;
    const w = this.world; this.shrink();
    const burn = ROYALE.phases[this.phase][3];
    for (const { f } of this.alive) if (!this.over && !f.safe && !inside(this.zone, f.pos)) {
      f.hp -= f.max * burn * STEP;
      if (f.hp <= 0) kill(w, f, f.hitBy && w.time - f.hitAt < 8 ? f.hitBy : f);
      else if (this.tick % 30 === 0) w.emit({ type: 'hit', who: f, by: f, dmg: f.max * burn, at: f.pos });
    }
    if ((this.more -= STEP) <= 0) { this.more = ROYALE.bonus.every; if (this.bonus.length < ROYALE.bonus.start) this.drop(); }
    const n = this.bonus.length; this.bonus = this.bonus.filter(b => inside(this.zone, b.pos) && this.take(b)); if (this.bonus.length !== n) this.changed = true;
    if (!this.humans.some(p => !p.f.dead)) this.over = true;   // plus que des bots : inutile de faire attendre
  }
  protected state() {
    const { zone, next } = this, m = (c: Circle) => [Math.round(c.x), Math.round(c.z), Math.round(c.r)];
    return [this.alive.length, this.phase, this.closing ? 1 : 0, Math.ceil(this.left), ...m(zone), ...m(next)];
  }
  snapshot(): Snapshot {
    const s = super.snapshot(); if (this.changed || this.tick % 30 === 0) { s.bonus = this.bonus.map(packBonus); this.changed = false; }
    return s;
  }
}
/** Un bonus qui ne servirait à rien reste pour les autres */
export function useful(f: Fighter, kind: BonusKind) {
  if (kind === 'coque') return f.hp < f.max * 0.98;
  if (kind === 'armes') return f.missiles < f.spec.missiles || f.decoys < STOCK.decoys;
  if (kind === 'turbo') return f.turbo.charge < TURBO.max * 0.9 || f.charges.n < 2;
  return f.spCd > 0;
}
export function give(f: Fighter, kind: BonusKind) {
  if (kind === 'coque') f.hp = Math.min(f.max, f.hp + f.max * ROYALE.bonus.heal);
  else if (kind === 'armes') { f.missiles = f.spec.missiles; f.decoys = STOCK.decoys; }
  else if (kind === 'turbo') { f.turbo.charge = TURBO.max; f.turbo.empty = false; f.charges.n = 2; }
  else f.spCd = 0;
}
