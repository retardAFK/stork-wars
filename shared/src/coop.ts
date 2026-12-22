// Une partie en Coop : tenir les vagues ensemble et relever les équipiers abattus
import { type BirdKind } from './birds.ts';
import { SKILLS, newBrain } from './brain.ts';
import { FOES, foeSpec, type FoeType } from './foes.ts';
import { KINDS, Match, type Player } from './match.ts';
import { copy, damp, dist, vec } from './vec.ts';
import { enemyStart, waveList, waveSkill } from './waves.ts';
import { STEP, packMate, packSight, type Snapshot } from './wire.ts';
import { newFighter, sense, type Fighter } from './world.ts';

export const COOP = {
  min: 2, max: 4,
  /** Relever un allié : rester à moins de `reach` mètres pendant `hold` secondes, avant qu'il soit hors combat */
  reach: 55, hold: 3, bleed: 30,
  /** Part de coque rendue à un oiseau relevé, et secondes intouchable */
  hp: 0.5, safe: 2.5,
  pause: 6,
};
export interface Pal extends Player { saves: number; down: { bleed: number; save: number; out: boolean } | null }
export class Coop extends Match<Pal> {
  wave = 0; score = 0;
  /** Secondes avant la prochaine vague ; null pendant une vague */
  next: number | null = 4;
  private species = new Map<number, 'corbeau' | 'vautour' | BirdKind>();

  join(id: string, kind: BirdKind): Pal {
    const { arena } = this.world, side = [0, -1, 1, 2][this.players.size % 4] * 30;
    const p: Pal = { ...this.seat(id, kind, 0, vec(arena.x + side, 150, arena.z + 420)), saves: 0, down: null }; p.f.safe = COOP.safe;
    this.world.fighters.push(p.f); this.players.set(id, p); return p;
  }
  leave(id: string) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id); p.f.dead = true; this.world.fighters = this.world.fighters.filter(f => f !== p.f);
    this.checkOver();
  }
  get flying() { return [...this.players.values()].filter(p => !p.down); }

  protected rules() {
    for (const p of this.players.values()) if (p.down) this.rescue(p);
    this.checkOver(); if (!this.over) this.waves();
  }
  /** Oiseau abattu : il plane jusqu'au sol, et un allié qui reste près de lui le relève */
  private rescue(p: Pal) {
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
  private raise(p: Pal) {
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

  protected killed(who: Fighter, by: Fighter) {
    const killer = this.of(by), prey = this.of(who);
    if (prey) { prey.down = { bleed: COOP.bleed, save: 0, out: false }; prey.queue = []; who.brain = undefined; return this.tell({ type: 'down', who }); }
    const s = this.species.get(who.id)!; this.species.delete(who.id);
    this.score += FOES[s in FOES ? s as FoeType : 'boss'].pts; if (killer) killer.kills++;
  }
  snapshot(): Snapshot {
    const w = this.world, all = [...this.players.values()];
    return {
      ...this.base(),
      sights: [...all.map(p => packSight(p.f, p.kind, { auto: !!p.f.brain, down: !!p.down, out: !!p.down?.out })), ...w.fighters.filter(f => f.team).map(f => packSight(f, this.species.get(f.id)!))],
      rows: all.map(p => packMate({ id: p.f.id, bleed: p.down?.bleed ?? 0, save: p.down?.save ?? 0, kills: p.kills })),
      game: [this.wave, this.next === null ? -1 : Math.ceil(this.next * 10), w.fighters.filter(f => f.team).length, this.score],
    };
  }
}
