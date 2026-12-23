// Liaison avec le serveur de jeu, sous /jeu à la même adresse que le site
import { type JoinOptions } from './types';
import type { GameId } from '@stork-wars/shared';
import type { Room } from '@colyseus/sdk';

declare const __VERSION__: string;
const BASE = new URL('jeu', document.baseURI);
export type { Room };

/** Le serveur répond-il, et parle-t-il la même version que cette page ? */
export async function serverState(): Promise<'ok' | 'absent' | 'version'> {
  try {
    const r = await fetch(`${BASE}/etat`, { cache: 'no-store', signal: AbortSignal.timeout(6000) }); if (!r.ok) return 'absent';
    const s = await r.json(); return s.version === __VERSION__ && s.ouvert ? 'ok' : typeof s.version === 'string' ? 'version' : 'absent';
  } catch { return 'absent'; }
}
const connect = async () => new (await import('@colyseus/sdk')).Client(BASE.href);
export async function joinQuick(mode: GameId, o: JoinOptions): Promise<Room> { return (await connect()).joinOrCreate(mode, { ...o, open: true, v: __VERSION__ }); }
export async function createPrivate(mode: GameId, o: JoinOptions): Promise<Room> { return (await connect()).create(mode, { ...o, open: false, v: __VERSION__ }); }
export async function joinCode(code: string, o: JoinOptions): Promise<Room> { return (await connect()).joinById(code, { ...o, v: __VERSION__ }); }
/** Raison d'un refus, en clair */
export function explain(e: unknown) {
  const m = String((e as Error)?.message ?? e);
  if (/not found|is locked|already full/i.test(m)) return 'Ce salon n’existe plus, ou il est complet.';
  if (/version|maj/.test(m)) return 'Le jeu vient d’être mis à jour. À l’accueil, appuie sur « Mettre à jour », ou réessaie dans quelques minutes.';
  if (/complet/.test(m)) return 'Le serveur est plein. Réessaie dans quelques minutes.';
  return 'Connexion impossible. Vérifie ta connexion et réessaie.';
}
