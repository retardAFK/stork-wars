import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client, type Room } from '@colyseus/sdk';
import { packCommand, type Lobby, type Snapshot } from '@stork-wars/shared';

const PORT = 2600 + process.pid % 300, URL_ = `http://127.0.0.1:${PORT}`;
let server: ChildProcess, v = '';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const etat = async () => (await fetch(`${URL_}/etat`)).json() as Promise<{ version: string; ouvert: boolean; salons: number; joueurs: number }>;
async function until<T>(what: () => T | Promise<T>, name: string, ms = 8000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(25)) { try { const r = await what(); if (r) return r as NonNullable<T>; } catch {} }
  throw new Error(`Trop long : ${name}`);
}
before(async () => {
  server = spawn(process.execPath, [new URL('main.ts', import.meta.url).pathname], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'inherit'] });
  v = (await until(etat, 'démarrage', 20000)).version;
});
after(() => { server.kill('SIGKILL'); });

/** Un joueur : son salon, sa dernière photo, et des commandes envoyées sans arrêt */
function follow(room: Room) {
  const p = { room, lobby: null as Lobby | null, snap: null as Snapshot | null, fin: null as unknown, bytes: 0, photos: 0, timer: undefined as ReturnType<typeof setInterval> | undefined };
  room.onMessage('salon', (l: Lobby) => { p.lobby = l; }); room.onMessage('s', (s: Snapshot) => { p.snap = s; p.photos++; }); room.onMessage('fin', (r: unknown) => { p.fin = r; });
  room.onError(() => {}); let seq = 0;
  p.timer = setInterval(() => { if (p.snap?.own && room.connection.isOpen) room.send('c', packCommand({ seq: ++seq, view: p.snap.tick - 3, turn: 0.5, climb: 0, boost: false, dive: false, slow: false, target: 0 })); }, 33);
  return p;
}
const quit = async (...l: ReturnType<typeof follow>[]) => { for (const p of l) { clearInterval(p.timer); await p.room.leave(); } };

test('salon privé : code, réglages par l’hôte, départ, coupure et retour', async () => {
  const net = new Client(URL_), a = follow(await net.create('coop', { v, nom: 'Léa', kind: 'faucon', level: 'facile', arena: 1 }));
  await until(() => a.lobby, 'salon'); assert.match(a.lobby!.code, /^[A-Z]{4}$/); assert.equal(a.lobby!.open, false);
  a.room.send('partir'); await wait(100); assert.equal(a.lobby!.playing, false, 'on ne part pas seul');
  const b = follow(await net.joinById(a.lobby!.code, { v, nom: 'Léa', kind: 'coq' }));
  await until(() => a.lobby!.seats.length === 2, 'deux joueurs'); assert.deepEqual(a.lobby!.seats.map(s => s.nom), ['Léa', 'Léa 2']);
  b.room.send('reglage', { arena: 3 }); a.room.send('reglage', { arena: 2, level: 'nimporte' }); a.room.send('oiseau', '__proto__');
  await until(() => b.lobby?.arena === 2, 'réglage'); assert.equal(b.lobby!.level, 'facile'); assert.equal(b.lobby!.seats[0].kind, 'cigogne');
  a.room.send('partir'); await until(() => a.snap && b.snap && a.snap.ack > 20 && b.snap.ack > 20, 'vol'); assert.ok(b.lobby!.playing);
  const n = a.photos; await wait(1000); assert.ok(a.photos - n >= 12 && a.photos - n <= 18, `${a.photos - n} photos par seconde`);
  a.room.send('c', 'n’importe quoi'); a.room.send('c', [1e300, 0]);
  b.room.reconnection.minUptime = 0; b.room.connection.close(4010); await until(() => a.lobby!.seats[1]?.away, 'absence'); await until(() => a.lobby!.seats[1] && !a.lobby!.seats[1].away, 'retour');
  const t = b.photos; await until(() => b.photos > t + 5, 'photos après le retour');
  await quit(b); await until(() => a.lobby!.seats.length === 1, 'départ'); assert.equal(a.lobby!.playing, true);
  await quit(a); await until(async () => (await etat()).salons === 0, 'salon fermé');
});
test('partie rapide : les inconnus se retrouvent, sans tomber dans un salon privé', async () => {
  const net = new Client(URL_), hidden = follow(await net.create('coop', { v, open: false }));
  const a = follow(await net.joinOrCreate('coop', { v, open: true })), b = follow(await net.joinOrCreate('coop', { v, open: true }));
  assert.equal(a.room.roomId, b.room.roomId); assert.notEqual(a.room.roomId, hidden.room.roomId);
  await until(() => a.lobby?.start != null, 'compte à rebours'); await quit(a, b, hidden);
});
test('match par équipes : on choisit son camp, on part même seul, les bots complètent, et un retardataire prend la place de l’un d’eux', async () => {
  const net = new Client(URL_), a = follow(await net.create('equipes', { v, nom: 'Léa', level: 'facile' })), b = follow(await net.joinById(a.room.roomId, { v, nom: 'Tom' }));
  await until(() => a.lobby?.seats.length === 2, 'deux joueurs'); assert.equal(a.lobby!.mode, 'equipes'); assert.deepEqual(a.lobby!.seats.map(s => s.team), [0, 1]);
  b.room.send('equipe'); await until(() => a.lobby!.seats[1].team === 0, 'même équipe');
  a.room.send('partir'); await until(() => a.snap?.own && b.snap?.own, 'vol');
  assert.equal(a.snap!.rows.length, 12); assert.equal(a.lobby!.bots.length, 10); assert.equal(a.snap!.team, b.snap!.team);
  const c = follow(await net.joinById(a.room.roomId, { v })); await until(() => c.snap?.own, 'arrivée en cours'); assert.equal(c.snap!.team, 1); assert.equal(a.lobby!.bots.length, 9);
  await quit(c); await until(() => a.lobby!.bots.length === 10, 'un bot reprend la place'); await quit(a, b);
  await until(async () => (await etat()).salons === 0, 'salon fermé');
});
test('battle royale : 16 oiseaux ; en partie rapide, les suivants vont dans un autre salon', async () => {
  const net = new Client(URL_), a = follow(await net.create('royale', { v, nom: 'Léa' })), b = follow(await net.joinById(a.room.roomId, { v }));
  await until(() => a.lobby?.seats.length === 2, 'deux joueurs'); a.room.send('partir'); await until(() => a.snap?.own && b.snap?.own, 'vol');
  assert.equal(a.snap!.rows.length, 16); assert.notEqual(a.snap!.team, b.snap!.team); assert.equal(a.snap!.game.length, 10);
  const c = follow(await net.joinById(a.room.roomId, { v })); await until(() => c.lobby, 'salon'); await wait(200); assert.equal(c.snap, null, 'une seule vie : on attend la suivante');
  await quit(a, b, c); await until(async () => (await etat()).salons === 0, 'salon fermé');
});
test('un jeu d’une autre version est refusé', async () => {
  const net = new Client(URL_);
  await assert.rejects(net.joinOrCreate('coop', { v: 'ancienne', open: true })); await assert.rejects(net.joinById('ZZZZ', { v }));
});
test('mise à jour : le serveur attend la fin des parties puis s’arrête', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stork-')), file = join(dir, 'main.mjs'), port = PORT + 1;
  writeFileSync(file, `await import(${JSON.stringify(new URL('main.ts', import.meta.url).href)});`);
  const s = spawn(process.execPath, [file], { env: { ...process.env, PORT: String(port), WATCH_MS: '200' }, stdio: 'ignore' }), done = new Promise<number | null>(r => s.on('exit', r)), url = `http://127.0.0.1:${port}`;
  await until(async () => (await fetch(`${url}/etat`)).ok, 'démarrage', 20000);
  const net = new Client(url), a = follow(await net.create('coop', { v })), b = follow(await net.joinById(a.room.roomId, { v })); await until(() => a.lobby?.seats.length === 2, 'salon'); a.room.send('partir'); await until(() => a.snap, 'vol');
  copyFileSync(file, file + '.bak'); writeFileSync(file, '// nouvelle version'); await wait(700);
  assert.equal(((await (await fetch(`${url}/etat`)).json()) as { ouvert: boolean }).ouvert, false); assert.equal(s.exitCode, null);
  await assert.rejects(net.joinOrCreate('coop', { v, open: true })); a.room.reconnection.enabled = b.room.reconnection.enabled = false;
  await quit(a, b); assert.equal(await Promise.race([done, wait(8000).then(() => 'bloqué')]), 0);
});
