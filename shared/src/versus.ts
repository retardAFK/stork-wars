// Joueurs contre joueurs : des bots tiennent les places libres, et reprennent celle d'un joueur qui s'en va
import { BIRDS, type BirdKind } from './birds.ts';
import { KINDS, Match, type MatchOptions, type Player } from './match.ts';
import { vec } from './vec.ts';
import { packScore, packSight, type Line, type Snapshot } from './wire.ts';
import { outfit, sense, type Fighter } from './world.ts';

export const BOT_NAMES = ['Bretzel', 'Kougelhopf', 'Knack', 'Hopla', 'Maennele', 'Munster', 'Spaetzle', 'Riesling', 'Bredele', 'Winstub', 'Krutenau', 'Choucroute', 'Gewurz', 'Baeckeoffe', 'Gallia', 'Neudorf', 'Flammekueche', 'Meinau'];
export interface Rival extends Player {
  /** Nom du bot qui tient la place */
  nom: string; deaths: number;
  /** Secondes avant son retour ; null en vol */
  back: number | null;
  /** Place finale en battle royale, 0 tant qu'il est en course */
  place: number;
}
export abstract class Versus extends Match<Rival> {
  /** Combien d'oiseaux en jeu, joueurs et bots */
  abstract readonly size: number;
  private names: string[];
  constructor(o: MatchOptions) { super(o); this.names = this.shuffle(BOT_NAMES); }
  protected shuffle<T>(l: readonly T[]): T[] { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.world.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /** Ajoute un concurrent, pas encore en vol */
  protected add(id: string, kind: BirdKind, team: number, human: boolean): Rival {
    const p: Rival = { ...this.seat(id, kind, team, vec()), human, nom: this.names[this.players.size % this.names.length], deaths: 0, back: 0, place: 0 };
    p.f.dead = true; this.players.set(id, p); return p;
  }
  protected addBot(team: number) { return this.add(`bot ${this.players.size}`, KINDS[Math.floor(this.world.random() * KINDS.length)], team, false); }
  leave(id: string) { const p = this.players.get(id); if (p) { p.human = false; p.queue = []; p.f.brain = undefined; } }

  /** Met un oiseau neuf en vol, tourné vers le centre */
  protected fly(p: Rival, x: number, z: number, safe: number) {
    const { f } = p, w = this.world; outfit(f, BIRDS[p.kind], p.kind); f.brain = undefined; f.safe = safe;
    Object.assign(f.pos, { x, y: Math.max(150, (w.height(x, z) ?? 0) + 60), z }); f.yaw = Math.atan2(w.arena.x - x, z - w.arena.z); f.vel = vec(); sense(f, w.height);
    p.queue = []; p.silent = 0; p.back = null; w.fighters.push(f);
  }
  protected killed(who: Fighter, by: Fighter) {
    const prey = this.of(who)!, killer = by === who ? null : this.of(by); prey.deaths++; prey.queue = []; who.brain = undefined; if (killer) killer.kills++;
    this.fell(prey, killer);
  }
  protected abstract fell(prey: Rival, killer: Rival | null): void;

  protected abstract state(): number[];
  snapshot(): Snapshot {
    const all = [...this.players.values()];
    return { ...this.base(), sights: all.filter(p => !p.f.dead).map(p => packSight(p.f, p.kind, { auto: !!p.f.brain })), rows: all.map(p => packScore({ ...p, id: p.f.id })), game: this.state() };
  }
  /** Le bilan ; `nameOf` donne le pseudo d'un joueur */
  lines(nameOf: (id: string) => string | undefined): Line[] {
    return [...this.players.values()].map(p => ({ id: p.f.id, nom: p.human ? nameOf(p.id) ?? p.nom : p.nom, team: p.f.team, kills: p.kills, deaths: p.deaths, place: p.place, human: p.human }));
  }
}
