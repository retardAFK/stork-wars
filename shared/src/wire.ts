// Ce qui circule entre le serveur et les joueurs : listes de petits entiers, bien plus courtes que des objets
import { BIRDS, type BirdKind } from './birds.ts';
import { FOES, foeSpec, type FoeType } from './foes.ts';
import { type MoveKind } from './moves.ts';
import { clamp, copy, vec, type Vec } from './vec.ts';
import { type Command, type Fighter, type GameEvent, type Missile, type Decoy, isFighter } from './world.ts';

/** Le serveur et les joueurs avancent par pas égaux, en secondes ; une photo du monde part tous les `SNAP` pas */
export const STEP = 1 / 30, SNAP = 2;

// ---- Commandes ----

export interface NetCommand extends Command { seq: number; /** Pas du serveur affiché à l'écran du joueur */ view: number; /** Machine visée, ou 0 */ target: number }
const KINDS: MoveKind[] = ['left', 'right', 'loop', 'turn'];
const FLAGS = ['boost', 'dive', 'slow', 'fire', 'missile', 'decoy', 'power'] as const;
export const packCommand = (c: NetCommand): number[] => [c.seq, Math.round(c.view * 20), Math.round(c.turn * 100), Math.round(c.climb * 100),
  FLAGS.reduce((n, k, i) => n | (c[k] ? 1 << i : 0), 0), c.move ? KINDS.indexOf(c.move) + 1 : 0, c.target, Math.round((c.cone ?? 0) * 100)];
/** Relit une commande venue du réseau ; null si elle est mal formée */
export function readCommand(a: unknown): NetCommand | null {
  if (!Array.isArray(a) || a.length !== 8 || !a.every(Number.isSafeInteger) || a[0] < 1) return null;
  const c = { seq: a[0], view: a[1] / 20, turn: clamp(a[2] / 100, -1, 1), climb: clamp(a[3] / 100, -1, 1), move: KINDS[a[5] - 1] ?? null, target: a[6], cone: clamp(a[7] / 100, 0, 0.35) } as NetCommand;
  FLAGS.forEach((k, i) => { c[k] = !!(a[4] & 1 << i); });
  return c;
}

// ---- Machines ----

const SPECIES = ['cigogne', 'faucon', 'chouette', 'coq', 'corbeau', 'vautour'] as const;
type SpeciesName = typeof SPECIES[number];
/** Ce que les autres joueurs voient d'une machine */
export interface Sight {
  id: number; species: SpeciesName; team: number; pos: Vec; yaw: number; pitch: number; roll: number; speed: number; hp: number;
  boost: boolean; dash: boolean; power: boolean; move: boolean; /** Conduite par le pilote automatique */ auto: boolean; /** Abattue, en attente d'un allié */ down: boolean; /** Hors combat jusqu'à la fin de la vague */ out: boolean; /** As ennemi : un oiseau jouable armé comme un drone */ ace: boolean;
}
const MARKS = ['boost', 'dash', 'power', 'move', 'auto', 'down', 'out', 'ace'] as const;
type Marks = Pick<Sight, typeof MARKS[number]>;
const turnOf = (a: number) => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 1000);
const D = 20;                                                // positions à 5 cm
const point = (p: Vec) => [Math.round(p.x * D), Math.round(p.y * D), Math.round(p.z * D)];
const readPoint = (a: number[], i: number) => vec(a[i] / D, a[i + 1] / D, a[i + 2] / D);
export function packSight(f: Fighter, species: SpeciesName, marks: Partial<Marks> = {}): number[] {
  const m: Partial<Marks> = { boost: f.boost, dash: !!f.dash, power: f.spOn > 0, move: !!f.move, ace: !!f.kind && !!f.spec.arms, ...marks };
  return [f.id, SPECIES.indexOf(species), f.team, ...point(f.pos), turnOf(f.yaw), turnOf(f.pitch), turnOf(f.roll), Math.round(f.speed * 10), Math.ceil(f.hp * 10), MARKS.reduce((n, k, i) => n | (m[k] ? 1 << i : 0), 0)];
}
export function readSight(a: number[]): Sight {
  const s = { id: a[0], species: SPECIES[a[1]], team: a[2], pos: readPoint(a, 3), yaw: a[6] / 1000, pitch: a[7] / 1000, roll: a[8] / 1000, speed: a[9] / 10, hp: a[10] / 10 } as Sight;
  MARKS.forEach((k, i) => { s[k] = !!(a[11] & 1 << i); });
  return s;
}
export const foeTypeOf = (s: SpeciesName): FoeType => s in FOES ? s as FoeType : 'boss';
export const specOf = (s: Pick<Sight, 'species' | 'ace'>) => s.ace || !(s.species in BIRDS) ? foeSpec(foeTypeOf(s.species), s.species as BirdKind) : BIRDS[s.species as BirdKind];
export const kindOf = (s: Pick<Sight, 'species'>) => s.species in BIRDS ? s.species as BirdKind : null;

export const packMissile = (m: Missile): number[] => [m.id, m.by.id, m.target && isFighter(m.target) ? m.target.id : 0, ...point(m.p), ...point(m.v)];
export const readMissile = (a: number[]) => ({ id: a[0], by: a[1], target: a[2], p: readPoint(a, 3), v: readPoint(a, 6) });

/** Tout ce dont un joueur a besoin pour prédire son propre vol à partir de l'état du serveur */
const OWN = ['yaw', 'pitch', 'roll', 'speed', 'ground', 'ahead', 'hp', 'missiles', 'decoys', 'misT', 'decT', 'gunT', 'side', 'spCd', 'spOn', 'boost', 'safe', 'daze', 'lock'] as const;
export type Own = Pick<Fighter, typeof OWN[number] | 'pos' | 'vel' | 'turbo' | 'charges' | 'move'> & { target: number; dash: [number, number] | null };
export function packOwn(f: Fighter): Own {
  const o = Object.fromEntries(OWN.map(k => [k, f[k]])) as unknown as Own;
  return Object.assign(o, { pos: copy(vec(), f.pos), vel: copy(vec(), f.vel), turbo: { ...f.turbo }, charges: { ...f.charges }, move: f.move && { ...f.move }, target: f.target?.id ?? 0, dash: f.dash && [f.dash.target.id, f.dash.t] as [number, number] });
}
export function applyOwn(f: Fighter, o: Own, find: (id: number) => Fighter | null) {
  for (const k of OWN) (f as unknown as Record<string, unknown>)[k] = o[k];
  copy(f.pos, o.pos); copy(f.vel, o.vel); f.turbo = { ...o.turbo }; f.charges = { ...o.charges }; f.move = o.move && { ...o.move };
  f.target = find(o.target); const prey = o.dash && find(o.dash[0]); f.dash = prey ? { target: prey, t: o.dash![1] } : null;
}

// ---- Évènements ----

/** Ce qui rythme une partie en Coop, en plus des évènements du combat */
export type CoopEvent = { type: 'wave'; n: number; aces: number } | { type: 'cleared'; n: number; points: number }
  | { type: 'down'; who: Fighter } | { type: 'saved'; who: Fighter; by: Fighter } | { type: 'out'; who: Fighter } | { type: 'back'; who: Fighter };
/** En Versus : un bonus ramassé */
export type VersusEvent = { type: 'bonus'; who: Fighter; kind: BonusKind };
/** Un joueur montre une machine à son équipe */
export interface PingEvent { type: 'ping'; by: Fighter; who: Fighter }
export type NetEvent = GameEvent | CoopEvent | VersusEvent | PingEvent;
/** Bonus du battle royale : réparation, munitions, turbo et figures, pouvoir prêt */
export const BONUS = ['coque', 'armes', 'turbo', 'pouvoir'] as const;
export type BonusKind = typeof BONUS[number];
export interface Bonus { id: number; kind: BonusKind; pos: Vec }
export const packBonus = (b: Bonus) => [b.id, BONUS.indexOf(b.kind), ...point(b.pos)];
export const readBonus = (a: number[]): Bonus => ({ id: a[0], kind: BONUS[a[1]], pos: readPoint(a, 2) });
export type Packed = (string | number)[];
export function packEvent(e: NetEvent): Packed | null {
  switch (e.type) {
    case 'launch': return ['launch', e.by.id, e.target && isFighter(e.target) ? e.target.id : 0];
    case 'decoy': return ['decoy', e.by.id, ...point(e.decoy.p), ...point(e.decoy.v)];
    case 'power': return ['power', e.by.id, e.lost];
    case 'move': return ['move', e.by.id, e.dodged];
    case 'hit': return ['hit', e.who.id, e.by.id, Math.round(e.dmg * 10), ...point(e.at)];
    case 'kill': return ['kill', e.who.id, e.by.id];
    case 'claw': return ['claw', e.by.id, e.who.id];
    case 'boom': return ['boom', ...point(e.at)];
    case 'wave': return ['wave', e.n, e.aces];
    case 'cleared': return ['cleared', e.n, e.points];
    case 'saved': return ['saved', e.who.id, e.by.id];
    case 'bonus': return ['bonus', e.who.id, BONUS.indexOf(e.kind)];
    case 'ping': return ['ping', e.by.id, e.who.id];
    case 'down': case 'out': case 'back': return [e.type, e.who.id];
    default: return null;                                    // plumes : packShot ; impacts au sol : chacun les voit chez soi
  }
}
export const packShot = (b: { p: Vec; v: Vec; by: Fighter }): Packed => ['shot', b.by.id, ...point(b.p), ...point(b.v)];
export type Shot = { type: 'shot'; by: Fighter; at: Vec; v?: Vec };
/** Relit un évènement ; null s'il concerne une machine inconnue */
export function readEvent(a: Packed, find: (id: number) => Fighter | null): NetEvent | Shot | null {
  const [type, x, y, z] = a as [string, number, number, number], n = a as unknown as number[], f = find(x), g = find(y);
  switch (type) {
    case 'shot': return f && { type, by: f, at: readPoint(n, 2), v: readPoint(n, 5) };
    case 'launch': return f && { type, by: f, target: g };
    case 'decoy': return f && { type, by: f, decoy: { p: readPoint(n, 2), v: readPoint(n, 5), life: 4 } as Decoy };
    case 'power': return f && { type, by: f, lost: y };
    case 'move': return f && { type, by: f, dodged: y };
    case 'hit': return f && g && { type, who: f, by: g, dmg: z / 10, at: readPoint(n, 4) };
    case 'kill': case 'saved': return f && { type, who: f, by: g ?? f };
    case 'claw': return f && g && { type, by: f, who: g };
    case 'boom': return { type, at: readPoint(n, 1) };
    case 'wave': return { type, n: x, aces: y };
    case 'cleared': return { type, n: x, points: y };
    case 'bonus': return f && { type, who: f, kind: BONUS[y] };
    case 'ping': return f && g && { type, by: f, who: g };
    case 'down': case 'out': case 'back': return f && { type, who: f };
    default: return null;
  }
}

// ---- Photo du monde ----

/** Un équipier : machine, secondes avant d'être hors combat, part de sauvetage accomplie, ennemis abattus */
export interface Mate { id: number; bleed: number; save: number; kills: number }
export interface Snapshot {
  tick: number; sights: number[][]; missiles: number[][]; events: Packed[];
  /** Une ligne par joueur et l'état de la partie : chaque mode a son format, `readMate` et `readCoop`, ou `readScore`, `readTeams` et `readRoyale` */
  rows: number[][]; game: number[];
  /** Bonus à ramasser, envoyés seulement de temps en temps et quand ils changent */
  bonus?: number[][];
  /** Propre au destinataire : sa machine, son équipe, sa dernière commande prise en compte, son état exact */
  you: number; team: number; ack: number; own: Own | null;
}
/** Vague, secondes avant la suivante (null pendant une vague), ennemis restants, points */
export const readCoop = ([wave, next, left, score]: number[]) => ({ wave, next: next < 0 ? null : next / 10, left, score });
export const packMate = (m: Mate) => [m.id, Math.ceil(m.bleed), Math.round(m.save * 100), m.kills];
export const readMate = (a: number[]): Mate => ({ id: a[0], bleed: a[1], save: a[2] / 100, kills: a[3] });

/** Un concurrent en Versus : éliminations, chutes, secondes avant son retour (null en vol), place finale en battle royale (0 en course) */
export interface Score { id: number; kills: number; deaths: number; back: number | null; place: number; human: boolean }
export const packScore = (s: Score) => [s.id, s.kills, s.deaths, s.back === null ? -1 : Math.ceil(s.back), s.place, s.human ? 1 : 0];
export const readScore = (a: number[]): Score => ({ id: a[0], kills: a[1], deaths: a[2], back: a[3] < 0 ? null : a[3], place: a[4], human: !!a[5] });
/** Éliminations des deux équipes, secondes restantes */
export const readTeams = ([a, b, left]: number[]) => ({ score: [a, b], left });
/** Oiseaux en course, étape de la zone, secondes avant le prochain changement, zone actuelle et zone suivante */
export interface Circle { x: number; z: number; r: number }
export const readRoyale = ([alive, phase, closing, left, x, z, r, x2, z2, r2]: number[]) => ({ alive, phase, closing: !!closing, left, zone: { x, z, r } as Circle, next: { x: x2, z: z2, r: r2 } as Circle });

// ---- Salon ----

/** Modes en ligne : joueurs, secondes avant le départ d'une partie rapide, et quand le salon est plein */
export const GAMES = {
  coop: { min: 2, max: 4, countdown: 12, full: 4 },
  equipes: { min: 1, max: 12, countdown: 20, full: 5 },
  royale: { min: 1, max: 16, countdown: 25, full: 5 },
};
export type GameId = keyof typeof GAMES;

export interface Seat { id: string; nom: string; kind: BirdKind; ready: boolean; away: boolean; /** Équipe choisie, pour le match par équipes */ team: number; /** Machine en jeu, ou 0 */ fighter: number }
export interface Lobby {
  mode: GameId; code: string; open: boolean; playing: boolean; host: string; arena: number; level: string; seats: Seat[];
  /** Secondes avant le départ, ou null */
  start: number | null;
  /** Noms des bots en jeu, par machine */
  bots: [number, string][];
}
export type Line = Omit<Score, 'back'> & { nom: string; team: number };
export type Result = { level: string } & (
  | { mode: 'coop'; wave: number; score: number; team: { nom: string; kills: number; saves: number }[] }
  /** `winner` : équipe gagnante, ou null en cas d'égalité */
  | { mode: 'equipes'; score: number[]; winner: number | null; lines: Line[] }
  | { mode: 'royale'; lines: Line[] });
/** Pseudo affichable : sans caractère invisible, 14 signes au plus */
export const cleanName = (s: unknown) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, 14).join('').trim();
/** Lettres d'un code de salon, sans celles qui se confondent */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE_SIZE = 4;
