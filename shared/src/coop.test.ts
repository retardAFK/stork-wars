import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { newBrain, SKILLS, think, type Brain, type Level } from './brain.ts';
import { COOP, Coop } from './coop.ts';
import { arenaAt } from './geo.ts';
import { Replica } from './replica.ts';
import { gridHeights } from './terrain.ts';
import { dist, seeded, vec } from './vec.ts';
import { waveList } from './waves.ts';
import { SNAP, STEP, cleanName, readCommand, type NetCommand, type Snapshot } from './wire.ts';
import { damage, newWorld, type Fighter } from './world.ts';

const c = arenaAt(0), arena = { x: c.x, z: c.z, r: 900 };
const city = gridHeights(gunzipSync(readFileSync(new URL('../../client/public/heights/0.bin', import.meta.url))), c.x, c.z);
const game = (seed = 1, level: Level = 'normal') => new Coop({ arena, height: city, level, random: seeded(seed) });
const cmd = (seq: number, o: Partial<NetCommand> = {}): NetCommand => ({ seq, view: 0, turn: 0, climb: 0, boost: false, dive: false, slow: false, target: 0, ...o });

/** Des joueurs simulés derrière une connexion lente et irrégulière : chacun ne connaît que ce que montre sa copie */
function online(o: { seed: number; players: number; delay: number; jitter: number; seconds: number; level?: Level }) {
  const random = seeded(o.seed + 99), g = game(o.seed, o.level), mail: { at: number; run: () => void }[] = []; let t = 0;
  const lanes = new Map<string, number>();                    // une connexion garde l'ordre des messages
  const post = (lane: string, run: () => void) => { const at = Math.max(lanes.get(lane) ?? 0, t + o.delay + random() * o.jitter); lanes.set(lane, at); mail.push({ at, run }); };
  const errors: number[] = [], kills = { seen: 0 }; let maxGap = 0;
  const players = Array.from({ length: o.players }, (_, i) => {
    const id = `j${i}`; g.join(id, (['cigogne', 'faucon', 'chouette', 'coq'] as const)[i % 4]);
    const r = new Replica({ kind: g.players.get(id)!.kind, arena, height: city, emit: e => { if (e.type === 'kill' && e.who.team) kills.seen++; } });
    return { id, r, brain: newBrain(SKILLS.difficile, random) as Brain };
  });
  for (let n = 0; t < o.seconds && !g.over; n++) {
    t = n * STEP; mail.sort((a, b) => a.at - b.at); while (mail.length && mail[0].at <= t) mail.shift()!.run();
    g.step();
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

test('à plusieurs, les vagues grossissent sans dépasser ce que les téléphones supportent', () => {
  assert.deepEqual(waveList(4), waveList(4, 1));
  for (let n = 1; n < 40; n++) for (let k = 1; k < 4; k++) { assert.ok(waveList(n, k + 1).length >= waveList(n, k).length); assert.ok(waveList(n, 4).length <= 20); }
  assert.ok(waveList(5, 4).length > waveList(5, 2).length);
});
test('sans incident de réseau, la prédiction tombe exactement juste', () => {
  const r = online({ seed: 3, players: 2, delay: 0.05, jitter: 0, seconds: 20 });
  assert.ok(r.p(0.9) < 0.05, `écart ${r.p(0.9)}`);
});
for (const [nom, delay, jitter] of [['fibre', 0.015, 0.01], ['4G', 0.05, 0.05], ['mauvaise 4G', 0.12, 0.12]] as const)
  test(`4 joueurs en ${nom} : vol fluide, et ils repoussent des vagues`, () => {
    const r = online({ seed: 5, players: 4, delay, jitter, seconds: 150, level: 'facile' });
    assert.ok(r.p(0.5) < 0.05 && r.p(0.95) < 1.5, `corrections ${r.p(0.5)} ${r.p(0.95)}`);
    assert.ok(r.g.wave >= 3, `vague ${r.g.wave}`); assert.ok(r.kills.seen > 0);
  });
test("envoyer plus de commandes ne fait pas voler plus vite, et l'oiseau d'un absent passe en pilote automatique", () => {
  const g = game(); g.join('a', 'coq'); g.join('b', 'coq'); g.join('c', 'coq');
  const at = (id: string) => g.players.get(id)!.f, z0 = at('a').pos.z; let seq = 0;
  for (let i = 0; i < 90; i++) { g.command('a', cmd(i + 1)); for (let k = 0; k < 4; k++) g.command('b', cmd(++seq)); g.step(); }
  const a = z0 - at('a').pos.z, b = z0 - at('b').pos.z;
  assert.ok(b < a * 1.06, `${a} ${b}`); assert.ok(!at('a').brain && at('c').brain);
  g.command('c', cmd(1)); g.step(); assert.ok(!at('c').brain);
});
test('un oiseau abattu est relevé par un allié proche, sinon il attend la fin de la vague ; tous abattus, la partie finit', () => {
  const g = game(), [a, b] = [g.join('a', 'cigogne'), g.join('b', 'faucon')], foe = { team: 1, turbo: { charge: 0 } } as Fighter;
  let n = 0; const run = (s: number, near: boolean) => { for (let i = 0; i < s / STEP; i++) { n++; g.command('b', cmd(n)); g.step(); g.next = 99; b.f.safe = 9; if (near) Object.assign(b.f.pos, vec(a.f.pos.x, a.f.pos.y + 20, a.f.pos.z)); else if (dist(a.f.pos, b.f.pos) < 100) b.f.pos.x += 300; } };
  const shoot = (f: Fighter) => { f.safe = 0; damage(g.world, f, 999, foe, f.pos); };
  shoot(a.f); assert.ok(a.down && !g.world.fighters.includes(a.f));
  run(COOP.hold + 0.2, true); assert.ok(!a.down && !a.f.dead && a.f.hp === a.f.max / 2 && b.saves === 1);
  shoot(a.f); run(COOP.bleed + 1, false); assert.ok(a.down?.out); assert.ok(!g.over);
  g.next = null; g.step(); assert.ok(!a.down && dist(a.f.pos, b.f.pos) < 60);
  shoot(a.f); shoot(b.f); g.step(); assert.ok(g.over);
});
test('les messages mal formés sont refusés', () => {
  for (const bad of [null, 5, 'x', [], [1, 2], [1, 0, 0, 0, 0, 0, 0, '1'], [1, 0, NaN, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], { length: 8 }]) assert.equal(readCommand(bad), null);
  assert.equal(readCommand([1, 0, 9e6, 0, 0, 0, 0, 0])!.turn, 1);
  assert.equal(cleanName('  Léa\u200b\n  du   Port du Rhin '), 'Léa du Port du'); assert.equal(cleanName(null), '');
});
