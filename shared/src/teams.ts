// Match à mort par équipes : 6 contre 6, première équipe à 50 éliminations
import { type BirdKind } from './birds.ts';
import { type MatchOptions } from './match.ts';
import { flat, vec } from './vec.ts';
import { Versus, type Rival } from './versus.ts';
import { STEP } from './wire.ts';

export const TEAMS = { size: 6, goal: 50, /** Durée la plus longue, en secondes */ time: 600, back: 4, safe: 2.5 };
export class Teams extends Versus {
  readonly size = TEAMS.size * 2;
  score = [0, 0]; left = TEAMS.time;
  /** Cap du camp de l'équipe 0 ; l'autre équipe est en face */
  private side: number;
  private full = false;
  constructor(o: MatchOptions) { super(o); this.side = this.world.random() * Math.PI * 2; }

  get winner() { return this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1; }
  private of2(team: number) { return [...this.players.values()].filter(p => p.f.team === team); }
  /** Prend une place libre, ou celle d'un bot quand la partie est commencée */
  join(id: string, kind: BirdKind, team?: number): Rival {
    const humans = [0, 1].map(t => this.of2(t).filter(p => p.human).length);
    let t = team === 0 || team === 1 ? team : humans[0] <= humans[1] ? 0 : 1; if (humans[t] >= TEAMS.size) t = 1 - t;
    if (!this.full) return this.add(id, kind, t, true);
    // le bot s'efface, et le joueur arrive avec un oiseau neuf une seconde plus tard : les autres ont vu le premier partir
    const p = this.of2(t).filter(p => !p.human).sort((a, b) => a.kills - b.kills)[0]; if (!p) throw new Error('complet');
    this.players.delete(p.id); this.world.fighters = this.world.fighters.filter(f => f !== p.f);
    Object.assign(p, { id, kind, human: true, kills: 0, deaths: 0, ack: 0, queue: [], back: 1 }); p.f.dead = true; p.f.brain = undefined;
    this.players.set(id, p); return p;
  }
  /** Complète avec des bots et lance la partie */
  fill() {
    for (const t of [0, 1]) while (this.of2(t).length < TEAMS.size) this.addBot(t);
    this.full = true; for (const p of this.players.values()) this.spawn(p);
  }
  /** Dans son camp, le plus loin possible des ennemis */
  private spawn(p: Rival) {
    const w = this.world, foes = w.fighters.filter(f => f.team !== p.f.team), mates = w.fighters.filter(f => f.team === p.f.team); let best = vec(), top = -Infinity;
    for (let i = 0; i < 8; i++) {
      const a = this.side + (p.f.team ? Math.PI : 0) + (w.random() - 0.5) * 1.8, r = w.arena.r * (0.62 + w.random() * 0.25), at = vec(w.arena.x + Math.sin(a) * r, 0, w.arena.z - Math.cos(a) * r);
      const far = Math.min(500, ...foes.map(f => flat(f.pos, at))) - (mates.some(f => flat(f.pos, at) < 45) ? 200 : 0); if (far > top) { top = far; best = at; }
    }
    this.fly(p, best.x, best.z, TEAMS.safe);
  }
  protected fell(prey: Rival, killer: Rival | null) { prey.back = TEAMS.back; if (killer && !this.over) this.score[killer.f.team]++; }
  protected rules() {
    this.left -= STEP;
    for (const p of this.players.values()) if (p.back !== null && (p.back -= STEP) <= 0) this.spawn(p);
    if (this.left <= 0 || Math.max(...this.score) >= TEAMS.goal) this.over = true;
  }
  protected state() { return [...this.score, Math.max(0, Math.ceil(this.left))]; }
}
