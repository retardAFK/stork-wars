// Des joueurs simulés derrière une connexion lente et irrégulière, pour les essais
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SKILLS, newBrain, think, type Brain } from '../src/brain.ts';
import { arenaAt } from '../src/geo.ts';
import { type Match } from '../src/match.ts';
import { Replica } from '../src/replica.ts';
import { gridHeights } from '../src/terrain.ts';
import { dist, seeded } from '../src/vec.ts';
import { SNAP, STEP, readCommand, type Snapshot } from '../src/wire.ts';
import { newWorld } from '../src/world.ts';

const c = arenaAt(0);
export const arena = { x: c.x, z: c.z, r: 900 };
export const city = gridHeights(gunzipSync(readFileSync(new URL('../../client/public/heights/0.bin', import.meta.url))), c.x, c.z);

/** Fait jouer `players` personnes : chacune ne connaît que ce que montre sa copie du monde. `ready` lance la partie une fois tout le monde arrivé. */
export function online<G extends Match>(g: G, o: { seed: number; players: number; delay: number; jitter: number; seconds: number; ready?: () => void; watch?: () => void }) {
  const random = seeded(o.seed + 99), mail: { at: number; run: () => void }[] = []; let t = 0;
  const lanes = new Map<string, number>();                    // une connexion garde l'ordre des messages
  const post = (lane: string, run: () => void) => { const at = Math.max(lanes.get(lane) ?? 0, t + o.delay + random() * o.jitter); lanes.set(lane, at); mail.push({ at, run }); };
  const errors: number[] = [], kills = { seen: 0 }; let maxGap = 0;
  const players = Array.from({ length: o.players }, (_, i) => {
    const id = `j${i}`; g.join(id, (['cigogne', 'faucon', 'chouette', 'coq'] as const)[i % 4]);
    const r = new Replica({ kind: g.players.get(id)!.kind, arena, height: city, emit: e => { if (e.type === 'kill' && e.who.team) kills.seen++; } });
    return { id, r, brain: newBrain(SKILLS.difficile, random) as Brain };
  });
  o.ready?.();
  for (let n = 0; t < o.seconds && !g.over; n++) {
    t = n * STEP; mail.sort((a, b) => a.at - b.at); while (mail.length && mail[0].at <= t) mail.shift()!.run();
    g.step(); o.watch?.();
    if (n % SNAP === 0) { const s = g.snapshot(); for (const p of players) { const mine: Snapshot = structuredClone({ ...s, ...g.own(p.id) }); post(`${p.id}<`, () => { p.r.receive(mine); if (!p.r.driven) errors.push(p.r.error); }); } }
    for (const p of players) {
      p.r.advance(STEP);
      if (!p.r.ready || p.r.me.dead) continue;
      const w = newWorld({ arena, height: city, random }); w.time = t; w.fighters = [p.r.me, ...p.r.others.values()].filter(f => !f.dead); w.missiles = p.r.missiles;
      const a = think(w, p.r.me, p.brain, STEP), msg = p.r.step({ ...a, aim: undefined, cone: 0.34, target: p.brain.foe?.id ?? 0 });
      post(`${p.id}>`, () => g.command(p.id, readCommand(msg)!));
      for (const f of p.r.others.values()) { const real = g.world.fighters.find(x => x.id === f.id); if (real && t > 3) maxGap = Math.max(maxGap, dist(real.pos, f.pos)); }
    }
  }
  errors.sort((a, b) => a - b);
  return { g, players, errors, kills, maxGap, t, p: (q: number) => errors[Math.floor(errors.length * q)] ?? 0 };
}
