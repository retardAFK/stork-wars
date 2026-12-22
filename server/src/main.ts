// Serveur de jeu. Il n'écoute que sur la machine elle-même : c'est Caddy qui l'expose, sous /jeu.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { ErrorCode, Server, ServerError } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ARENES } from '@stork-wars/shared';
import { heights } from './heights.ts';
import { CoopRoom, rooms, type JoinOptions } from './room.ts';

const VERSION = process.env.STORK_VERSION ?? (await import('../../tools/version.mjs' as string)).VERSION as string;
const PORT = Number(process.env.PORT) || 2567, HOST = process.env.HOST ?? '127.0.0.1', MAX_ROOMS = 25;
ARENES.forEach((_, i) => heights(i));                        // lues d'avance : le dossier change à chaque mise à jour

/** Une nouvelle version du serveur est installée : on finit les parties en cours, puis on s'arrête, et systemd lance la nouvelle */
let closing = 0;
const file = process.argv[1], code = () => { try { return readFileSync(file, 'utf8'); } catch { return null; } }, mine = code();
const players = () => [...rooms].reduce((n, r) => n + r.clients.length, 0);

class Coop extends CoopRoom {
  static async onAuth(_token: string, o: JoinOptions) {
    if (o?.v !== VERSION) throw new ServerError(ErrorCode.AUTH_FAILED, 'version');
    if (closing) throw new ServerError(ErrorCode.AUTH_FAILED, 'maj');
    return true;
  }
  onCreate(o: JoinOptions) {
    if (o?.v !== VERSION || closing) throw new ServerError(ErrorCode.MATCHMAKE_UNHANDLED, 'version');
    if (rooms.size >= MAX_ROOMS) throw new ServerError(ErrorCode.MATCHMAKE_UNHANDLED, 'complet');
    super.onCreate(o);
  }
}

const http = createServer();
const server = new Server({
  greet: false, transport: new WebSocketTransport({ server: http, maxPayload: 2048, pingInterval: 4000, pingMaxRetries: 3 }),
  express: app => { app.disable('x-powered-by'); app.get('/etat', (_, res) => { res.set('Cache-Control', 'no-store').json({ version: VERSION, ouvert: !closing, salons: rooms.size, joueurs: players() }); }); },
});
server.define('coop', Coop);
await server.listen(PORT, HOST);
console.log(`Stork Wars, serveur ${VERSION} sur ${HOST}:${PORT}`);

setInterval(() => {
  if (!closing) { const now = code(); if (mine && now && now !== mine) { closing = Date.now(); console.log('Nouvelle version installée : arrêt après les parties en cours'); } }
  if (closing && (![...rooms].some(r => r.game) || Date.now() - closing > 3600e3)) void server.gracefullyShutdown();
}, Number(process.env.WATCH_MS) || 15000).unref();
