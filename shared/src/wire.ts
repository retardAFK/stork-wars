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
  boost: boolean; dash: boolean; power: boolean; move: boolean; /** Conduite par le pilote automatique */ auto: boolean; /** Abattue, en attente d'un allié */ down: boolean; /** Hors combat jusqu'à la fin de la vague */ out: boolean;
}
const MARKS = ['boost', 'dash', 'power', 'move', 'auto', 'down', 'out'] as const;
type Marks = Pick<Sight, typeof MARKS[number]>;
const turnOf = (a: number) => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 1000);
const D = 20;                                                // positions à 5 cm
const point = (p: Vec) => [Math.round(p.x * D), Math.round(p.y * D), Math.round(p.z * D)];
const readPoint = (a: number[], i: number) => vec(a[i] / D, a[i + 1] / D, a[i + 2] / D);
export function packSight(f: Fighter, species: SpeciesName, marks: Partial<Marks> = {}): number[] {
  const m: Partial<Marks> = { boost: f.boost, dash: !!f.dash, power: f.spOn > 0, move: !!f.move, ...marks };
  return [f.id, SPECIES.indexOf(species), f.team, ...point(f.pos), turnOf(f.yaw), turnOf(f.pitch), turnOf(f.roll), Math.round(f.speed * 10), Math.ceil(f.hp * 10), MARKS.reduce((n, k, i) => n | (m[k] ? 1 << i : 0), 0)];
}
export function readSight(a: number[]): Sight {
  const s = { id: a[0], species: SPECIES[a[1]], team: a[2], pos: readPoint(a, 3), yaw: a[6] / 1000, pitch: a[7] / 1000, roll: a[8] / 1000, speed: a[9] / 10, hp: a[10] / 10 } as Sight;
  MARKS.forEach((k, i) => { s[k] = !!(a[11] & 1 << i); });
  return s;
}
/** Un oiseau jouable dans l'équipe des ennemis est un as */
export const foeTypeOf = (s: SpeciesName): FoeType => s in FOES ? s as FoeType : 'boss';
export const specOf = (s: Pick<Sight, 'species' | 'team'>) => s.team ? foeSpec(foeTypeOf(s.species), s.species as BirdKind) : BIRDS[s.species as BirdKind];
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
export type NetEvent = GameEvent | CoopEvent;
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
    case 'down': case 'out': case 'back': return f && { type, who: f };
    default: return null;
  }
}

// ---- Photo du monde ----

/** Un équipier : machine, secondes avant d'être hors combat, part de sauvetage accomplie, ennemis abattus */
export interface Mate { id: number; bleed: number; save: number; kills: number }
export interface Snapshot {
  tick: number; sights: number[][]; missiles: number[][]; events: Packed[]; mates: number[][];
  /** Vague, dixièmes de seconde avant la suivante (-1 pendant une vague), ennemis restants, points */
  game: [number, number, number, number];
  /** Propre au destinataire : sa machine, sa dernière commande prise en compte, son état exact */
  you: number; ack: number; own: Own | null;
}
export const packMate = (m: Mate) => [m.id, Math.ceil(m.bleed), Math.round(m.save * 100), m.kills];
export const readMate = (a: number[]): Mate => ({ id: a[0], bleed: a[1], save: a[2] / 100, kills: a[3] });

// ---- Salon ----

export interface Seat { id: string; nom: string; kind: BirdKind; ready: boolean; away: boolean; /** Machine en jeu, ou 0 */ fighter: number }
export interface Lobby {
  code: string; open: boolean; playing: boolean; host: string; arena: number; level: string; seats: Seat[];
  /** Secondes avant le départ, ou null */
  start: number | null;
}
export interface Result { wave: number; score: number; level: string; team: { nom: string; kills: number; saves: number }[] }
/** Pseudo affichable : sans caractère invisible, 14 signes au plus */
export const cleanName = (s: unknown) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, 14).join('').trim();
/** Lettres d'un code de salon, sans celles qui se confondent */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE_SIZE = 4;
