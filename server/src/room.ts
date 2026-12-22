// Un salon en ligne : on s'y retrouve, on joue, on y revient. Les règles des modes sont dans shared/src : coop.ts, teams.ts et royale.ts.
import { Room, type Client } from '@colyseus/core';
import { ARENA_R, ARENES, BIRDS, CODE_LETTERS, CODE_SIZE, Coop, GAMES, Royale, SKILLS, SNAP, STEP, TEAMS, Teams, arenaAt, cleanName, readCommand, type BirdKind, type GameId, type Level, type Lobby, type Result, type Seat } from '@stork-wars/shared';
import { heights } from './heights.ts';

/** Secondes pour revenir après une coupure */
const GRACE = 40;
export const rooms = new Set<GameRoom>();
/** Temps de calcul de toutes les parties, en millisecondes, depuis la dernière mesure */
export const work = { ms: 0 };
export interface JoinOptions { nom?: unknown; kind?: unknown; arena?: unknown; level?: unknown; open?: unknown; v?: unknown }

const birdOf = (k: unknown): BirdKind => typeof k === 'string' && Object.hasOwn(BIRDS, k) ? k as BirdKind : 'cigogne';
const arenaOf = (i: unknown, or = 0) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < ARENES.length ? i as number : or;
const levelOf = (l: unknown, or: Level = 'normal'): Level => typeof l === 'string' && Object.hasOwn(SKILLS, l) ? l as Level : or;
function newCode() {
  const used = new Set([...rooms].map(r => r.roomId));
  for (;;) { const code = Array.from({ length: CODE_SIZE }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join(''); if (!used.has(code)) return code; }
}

export class GameRoom extends Room {
  /** Fixé par server.define, pas par le joueur */
  mode: GameId = 'coop';
  patchRate = null;
  maxMessagesPerSecond = 120;
  game: Coop | Teams | Royale | null = null;
  private seats = new Map<string, Seat>();
  private open = true; private arena = 0; private level: Level = 'normal'; private host = '';
  private start: number | null = null; private last = 0; private late = 0;

  private get rule() { return GAMES[this.mode]; }

  onCreate(o: JoinOptions & { mode?: GameId }) {
    this.mode = o.mode ?? 'coop'; this.maxClients = this.rule.max;
    this.roomId = newCode(); this.open = o.open === true; this.arena = arenaOf(o.arena); this.level = levelOf(o.level); rooms.add(this);
    if (!this.open) void this.setPrivate(true);
    this.onMessage('c', (client, m) => { const c = this.game && readCommand(m); if (c) this.game!.command(client.sessionId, c); });
    this.onMessage('oiseau', (client, kind) => { const s = this.seats.get(client.sessionId); if (s && !s.fighter) { s.kind = birdOf(kind); this.tellAll(); } });
    this.onMessage('reglage', (client, m) => {
      if (client.sessionId !== this.host || this.game) return;
      this.arena = arenaOf(m?.arena, this.arena); this.level = levelOf(m?.level, this.level); this.tellAll();
    });
    this.onMessage('equipe', client => { const s = this.seats.get(client.sessionId); if (!s || s.fighter || this.mode !== 'equipes' || this.side(1 - s.team) >= TEAMS.size) return; s.team = 1 - s.team; this.tellAll(); });
    this.onMessage('vu', (client, id) => { this.game?.ping(client.sessionId, id); });
    this.onMessage('pret', client => { const s = this.seats.get(client.sessionId); if (!s || s.ready) return; s.ready = true; this.enter(s); this.tellAll(); });
    this.onMessage('partir', client => { if (client.sessionId === this.host && !this.open && !this.game && this.ready.length >= this.rule.min) this.launch(); });
    this.clock.setInterval(() => this.second(), 1000);
    this.last = performance.now(); this.setSimulationInterval(() => this.run(), 1000 * STEP / 2);
  }
  onDispose() { rooms.delete(this); }

  onJoin(client: Client, o: JoinOptions = {}) {
    const names = new Set([...this.seats.values()].map(s => s.nom)); let nom = cleanName(o.nom) || 'Pilote';
    for (let i = 2, base = [...nom].slice(0, 12).join(''); names.has(nom); i++) nom = `${base} ${i}`;
    const s: Seat = { id: client.sessionId, nom, kind: birdOf(o.kind), ready: true, away: false, team: this.side(0) <= this.side(1) ? 0 : 1, fighter: 0 };
    this.seats.set(s.id, s); if (!this.seats.has(this.host)) this.host = s.id;
    this.enter(s); this.tellAll();
  }
  private side(team: number) { return [...this.seats.values()].filter(s => s.team === team).length; }
  /** Connexion perdue : la place est gardée, et le pilote automatique vole en attendant */
  onDrop(client: Client) { const s = this.seats.get(client.sessionId); if (s) s.away = true; this.tellAll(); void this.allowReconnection(client, GRACE).catch(() => {}); }
  onReconnect(client: Client) { const s = this.seats.get(client.sessionId); if (s) s.away = false; this.tellAll(); }
  onLeave(client: Client) {
    this.seats.delete(client.sessionId); this.game?.leave(client.sessionId);
    if (this.host === client.sessionId) this.host = [...this.seats.values()].find(s => !s.away)?.id ?? this.seats.keys().next().value ?? '';
    if (this.game && !this.game.humans.length) this.end();
    this.tellAll();
  }

  private get ready() { return [...this.seats.values()].filter(s => s.ready && !s.away); }
  private second() {
    if (this.game || !this.open) { this.start = null; return; }
    const n = this.ready.length, before = this.start, { min, max, countdown, full } = this.rule;
    this.start = n < min ? null : Math.min((before ?? countdown + 1) - 1, n === max ? full : countdown);
    if (this.start !== null && this.start <= 0) return this.launch();
    if (this.start !== before) this.tellAll();
  }
  private launch() {
    const { x, z } = arenaAt(this.arena), o = { arena: { x, z, r: ARENA_R }, height: heights(this.arena), level: this.level }, { mode } = this, ready = this.ready;
    this.start = null; this.late = 0;
    const g = mode === 'coop' ? new Coop(o) : mode === 'equipes' ? new Teams(o) : new Royale(o);
    for (const s of ready) s.fighter = g.join(s.id, s.kind, s.team).f.id;
    if (g instanceof Teams || g instanceof Royale) g.fill();
    this.game = g; if (mode === 'royale' && this.open) void this.lock();   // une seule vie : les suivants vont dans un autre salon
    this.tellAll();
  }
  /** Entre dans la partie en cours, si le mode le permet ; sinon on attend la suivante */
  private enter(s: Seat) {
    if (!this.game || this.game instanceof Royale) return;
    const p = this.game.join(s.id, s.kind, s.team); s.fighter = p.f.id; s.team = p.f.team;
  }
  private end() { this.game = null; if (this.mode === 'royale' && this.open) void this.unlock(); }
  private run() {
    const now = performance.now(), { late } = this; this.late = Math.min(this.late + (now - this.last) / 1000, 0.25); this.last = now;
    for (; this.game && this.late >= STEP; this.late -= STEP) {
      this.game.step();
      if (this.game.tick % SNAP === 0 || this.game.over) this.photo();
      if (this.game.over) this.finish();
    }
    if (this.game && late !== this.late) work.ms += performance.now() - now;
  }
  private photo() {
    const g = this.game!, shot = g.snapshot();
    for (const c of this.clients) if (this.seats.get(c.sessionId)?.fighter) c.send('s', { ...shot, ...g.own(c.sessionId) });
  }
  private finish() {
    const g = this.game!, { level } = this, nom = (id: string) => this.seats.get(id)?.nom;
    const result: Result = g instanceof Coop ? { mode: 'coop', wave: g.wave, score: g.score, level, team: [...g.players.values()].map(p => ({ nom: nom(p.id) ?? '?', kills: p.kills, saves: p.saves })) }
      : g instanceof Teams ? { mode: 'equipes', level, score: g.score, winner: g.winner, lines: g.lines(nom) } : { mode: 'royale', level, lines: g.lines(nom) };
    this.end();
    for (const c of this.clients) if (this.seats.get(c.sessionId)?.fighter) c.send('fin', result);
    for (const s of this.seats.values()) if (s.fighter) { s.fighter = 0; s.ready = false; }   // chacun dit quand il est prêt à rejouer
    this.tellAll();
  }
  private tellAll() {
    const g = this.game, bots: Lobby['bots'] = !g || g instanceof Coop ? [] : [...g.players.values()].filter(p => !p.human).map(p => [p.f.id, p.nom]);
    const l: Lobby = { mode: this.mode, code: this.roomId, open: this.open, playing: !!this.game, host: this.host, arena: this.arena, level: this.level, seats: [...this.seats.values()], start: this.start, bots };
    this.broadcast('salon', l);
  }
}
