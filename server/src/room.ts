// Un salon de Coop : on s'y retrouve, on joue, on y revient. Les règles du jeu sont dans shared/src/coop.ts.
import { Room, type Client } from '@colyseus/core';
import { ARENA_R, ARENES, BIRDS, CODE_LETTERS, CODE_SIZE, COOP, Coop, SKILLS, SNAP, STEP, arenaAt, cleanName, readCommand, type BirdKind, type Level, type Lobby, type Result, type Seat } from '@stork-wars/shared';
import { heights } from './heights.ts';

/** Secondes pour revenir après une coupure, et avant le départ d'une partie rapide */
const GRACE = 40, COUNTDOWN = 12, FULL = 4;
export const rooms = new Set<CoopRoom>();
export interface JoinOptions { nom?: unknown; kind?: unknown; arena?: unknown; level?: unknown; open?: unknown; v?: unknown }

const birdOf = (k: unknown): BirdKind => typeof k === 'string' && Object.hasOwn(BIRDS, k) ? k as BirdKind : 'cigogne';
const arenaOf = (i: unknown, or = 0) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < ARENES.length ? i as number : or;
const levelOf = (l: unknown, or: Level = 'normal'): Level => typeof l === 'string' && Object.hasOwn(SKILLS, l) ? l as Level : or;
function newCode() {
  const used = new Set([...rooms].map(r => r.roomId));
  for (;;) { const code = Array.from({ length: CODE_SIZE }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join(''); if (!used.has(code)) return code; }
}

export class CoopRoom extends Room {
  maxClients = COOP.max;
  patchRate = null;
  maxMessagesPerSecond = 120;
  game: Coop | null = null;
  private seats = new Map<string, Seat>();
  private open = true; private arena = 0; private level: Level = 'normal'; private host = '';
  private start: number | null = null; private last = 0; private late = 0;

  onCreate(o: JoinOptions) {
    this.roomId = newCode(); this.open = o.open === true; this.arena = arenaOf(o.arena); this.level = levelOf(o.level); rooms.add(this);
    if (!this.open) void this.setPrivate(true);
    this.onMessage('c', (client, m) => { const c = this.game && readCommand(m); if (c) this.game!.command(client.sessionId, c); });
    this.onMessage('oiseau', (client, kind) => { const s = this.seats.get(client.sessionId); if (s && !s.fighter) { s.kind = birdOf(kind); this.tellAll(); } });
    this.onMessage('reglage', (client, m) => {
      if (client.sessionId !== this.host || this.game) return;
      this.arena = arenaOf(m?.arena, this.arena); this.level = levelOf(m?.level, this.level); this.tellAll();
    });
    this.onMessage('pret', client => { const s = this.seats.get(client.sessionId); if (!s || s.ready) return; s.ready = true; if (this.game) this.enter(s); this.tellAll(); });
    this.onMessage('partir', client => { if (client.sessionId === this.host && !this.open && !this.game && this.ready.length >= COOP.min) this.launch(); });
    this.clock.setInterval(() => this.second(), 1000);
    this.last = performance.now(); this.setSimulationInterval(() => this.run(), 1000 * STEP / 2);
  }
  onDispose() { rooms.delete(this); }

  onJoin(client: Client, o: JoinOptions = {}) {
    const names = new Set([...this.seats.values()].map(s => s.nom)); let nom = cleanName(o.nom) || 'Pilote';
    for (let i = 2, base = [...nom].slice(0, 12).join(''); names.has(nom); i++) nom = `${base} ${i}`;
    const s: Seat = { id: client.sessionId, nom, kind: birdOf(o.kind), ready: true, away: false, fighter: 0 };
    this.seats.set(s.id, s); if (!this.seats.has(this.host)) this.host = s.id;
    if (this.game) this.enter(s);
    this.tellAll();
  }
  /** Connexion perdue : la place est gardée, et le pilote automatique vole en attendant */
  onDrop(client: Client) { const s = this.seats.get(client.sessionId); if (s) s.away = true; this.tellAll(); void this.allowReconnection(client, GRACE).catch(() => {}); }
  onReconnect(client: Client) { const s = this.seats.get(client.sessionId); if (s) s.away = false; this.tellAll(); }
  onLeave(client: Client) {
    this.seats.delete(client.sessionId); this.game?.leave(client.sessionId);
    if (this.host === client.sessionId) this.host = [...this.seats.values()].find(s => !s.away)?.id ?? this.seats.keys().next().value ?? '';
    if (this.game && !this.game.players.size) this.game = null;
    this.tellAll();
  }

  private get ready() { return [...this.seats.values()].filter(s => s.ready && !s.away); }
  private second() {
    if (this.game || !this.open) { this.start = null; return; }
    const n = this.ready.length, before = this.start;
    this.start = n < COOP.min ? null : Math.min((before ?? COUNTDOWN + 1) - 1, n === COOP.max ? FULL : COUNTDOWN);
    if (this.start !== null && this.start <= 0) return this.launch();
    if (this.start !== before) this.tellAll();
  }
  private launch() {
    const { x, z } = arenaAt(this.arena);
    this.start = null; this.game = new Coop({ arena: { x, z, r: ARENA_R }, height: heights(this.arena), level: this.level });
    this.late = 0; for (const s of this.ready) this.enter(s);
    this.tellAll();
  }
  private enter(s: Seat) { s.fighter = this.game!.join(s.id, s.kind).f.id; }
  private run() {
    const now = performance.now(); this.late = Math.min(this.late + (now - this.last) / 1000, 0.25); this.last = now;
    for (; this.game && this.late >= STEP; this.late -= STEP) {
      this.game.step();
      if (this.game.tick % SNAP === 0 || this.game.over) this.photo();
      if (this.game.over) this.finish();
    }
  }
  private photo() {
    const g = this.game!, shot = g.snapshot();
    for (const c of this.clients) if (this.seats.get(c.sessionId)?.fighter) c.send('s', { ...shot, ...g.own(c.sessionId) });
  }
  private finish() {
    const g = this.game!, result: Result = { wave: g.wave, score: g.score, level: this.level, team: [...g.players.values()].map(p => ({ nom: this.seats.get(p.id)?.nom ?? '?', kills: p.kills, saves: p.saves })) };
    this.game = null;
    for (const c of this.clients) if (this.seats.get(c.sessionId)?.fighter) c.send('fin', result);
    for (const s of this.seats.values()) if (s.fighter) { s.fighter = 0; s.ready = false; }   // chacun dit quand il est prêt à rejouer
    this.tellAll();
  }
  private tellAll() {
    const l: Lobby = { code: this.roomId, open: this.open, playing: !!this.game, host: this.host, arena: this.arena, level: this.level, seats: [...this.seats.values()], start: this.start };
    this.broadcast('salon', l);
  }
}
