import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Level } from './brain.ts';
import { ROYALE, Royale } from './royale.ts';
import { TEAMS, Teams } from './teams.ts';
import { dist, seeded } from './vec.ts';
import { STEP, readRoyale, readScore, readSight, readTeams } from './wire.ts';
import { damage, type Fighter } from './world.ts';
import { arena, city, online } from '../test/online.ts';

const o = (seed: number, level: Level = 'normal') => ({ arena, height: city, level, random: seeded(seed) });
const shoot = (g: Teams | Royale, f: Fighter, by: Fighter) => { f.safe = 0; f.dash = null; damage(g.world, f, 9999, by, f.pos); };
const run = (g: Teams | Royale, seconds: number) => { for (let i = 0; i < seconds / STEP && !g.over; i++) g.step(); };

test('match par équipes : les bots complètent à 6 contre 6, chaque camp de son côté, et la partie va au bout', () => {
  const g = new Teams(o(2)); g.join('a', 'coq', 1); g.join('b', 'faucon', 1); g.join('c', 'cigogne'); g.fill();
  const all = [...g.players.values()], of = (t: number) => all.filter(p => p.f.team === t);
  assert.equal(of(0).length, 6); assert.equal(of(1).length, 6); assert.equal(g.players.get('c')!.f.team, 0); assert.equal(g.humans.length, 3);
  assert.equal(new Set(all.map(p => p.nom)).size, 12);
  for (const p of of(0)) for (const q of of(1)) assert.ok(dist(p.f.pos, q.f.pos) > 300);
  run(g, TEAMS.time + 1);
  assert.ok(g.over); assert.equal(g.score[0] + g.score[1], all.reduce((n, p) => n + p.kills, 0)); assert.ok(Math.max(...g.score) === TEAMS.goal || g.left <= 0, String(g.score));
});
test('abattu, on revient neuf après 4 s sous le même numéro ; un joueur prend la place d’un bot en cours de partie, et la rend en partant', () => {
  const g = new Teams(o(3)), a = g.join('a', 'coq'); g.fill(); const foe = [...g.players.values()].find(p => p.f.team !== a.f.team)!, id = a.f.id;
  shoot(g, a.f, foe.f); assert.equal(g.score[foe.f.team], 1); assert.equal(a.deaths, 1); assert.ok(!g.world.fighters.includes(a.f)); assert.equal(g.own('a').own, null);
  run(g, TEAMS.back - 0.2); assert.ok(a.f.dead); run(g, 0.4); assert.ok(!a.f.dead && a.f.hp === a.f.max && a.f.id === id && a.f.safe > 2);
  const b = g.join('b', 'cigogne'); assert.equal(g.players.size, 12); assert.equal(b.f.team, 1); assert.ok(b.f.dead); run(g, 1.2); assert.ok(!b.f.dead && b.f.kind === 'cigogne');
  g.leave('b'); run(g, 0.5); assert.ok(b.f.brain && !b.human); assert.equal(g.humans.length, 1);
  const s = g.snapshot(), rows = s.rows.map(readScore); assert.equal(rows.filter(r => r.human).length, 1); assert.deepEqual(readTeams(s.game).score, g.score);
  assert.ok(s.sights.map(readSight).every(x => !x.ace));     // un rival n'est pas un as de la Survie
});
test('battle royale : 16 oiseaux loin les uns des autres, un seul vainqueur, une place chacun', () => {
  const g = new Royale(o(4)); Object.defineProperty(g, 'humans', { get: () => [{ f: { dead: false } }] }); g.join('a', 'chouette'); g.fill();
  const all = [...g.players.values()]; assert.equal(all.length, 16);
  for (const p of all) for (const q of all) if (p !== q) assert.ok(dist(p.f.pos, q.f.pos) > 200);
  const zones: number[] = []; for (let i = 0; !g.over && i < 400 / STEP; i++) { g.step(); zones.push(g.zone.r); assert.ok(Math.hypot(g.next.x - arena.x, g.next.z - arena.z) + g.next.r <= arena.r + 1); }
  assert.ok(g.over && zones.at(-1)! < arena.r); for (let i = 1; i < zones.length; i++) assert.ok(zones[i] <= zones[i - 1] + 1e-6);
  assert.deepEqual(all.map(p => p.place).sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i + 1));
});
test('la zone use la coque, un bonus sert une fois, et la partie s’arrête quand il ne reste que des bots', () => {
  const g = new Royale(o(5)), a = g.join('a', 'cigogne'); g.fill(); for (const p of g.players.values()) p.f.safe = 99;
  const b = g.bonus.find(b => b.kind === 'coque') ?? (g.bonus[0].kind = 'coque', g.bonus[0]); a.f.hp = 50; Object.assign(a.f.pos, b.pos); g.step();
  assert.ok(!g.bonus.some(x => x.id === b.id) && a.f.hp === 50 + a.f.max * ROYALE.bonus.heal, String(a.f.hp)); assert.ok(g.snapshot().events.some(e => e[0] === 'bonus'));
  g.zone = { ...g.zone, r: 1 }; a.f.safe = 0; const hp = a.f.hp; for (let i = 0; i < 30; i++) { g.zone = { ...g.zone, r: 1 }; g.step(); } assert.ok(a.f.hp < hp);
  assert.ok(!g.over); shoot(g, a.f, a.f); g.step(); assert.ok(g.over); assert.equal(a.place, 16); assert.equal(a.kills, 0);
  assert.equal(readRoyale(g.snapshot().game).alive, 15);
});
for (const [mode, make] of [['équipes', () => new Teams(o(6, 'facile'))], ['battle royale', () => new Royale(o(6, 'facile'))]] as const)
  test(`${mode}, 4 joueurs en 4G : vol fluide, chacun voit son équipe en 0 et revient après une chute`, () => {
    const g = make() as Teams | Royale; let back = false, wrong = 0;
    const r = online(g as Teams, { seed: 6, players: 4, delay: 0.05, jitter: 0.05, seconds: 90, ready: () => g.fill(), watch: () => { if (g.tick === 300 && g instanceof Teams) { const p = g.players.get('j1')!; shoot(g, p.f, [...g.players.values()].find(q => q.f.team !== p.f.team)!.f); } } });
    for (const { id, r: rep } of r.players) {
      const me = g.players.get(id)!; if (id === 'j1' && !me.f.dead && !rep.me.dead) back = true;
      for (const [n, f] of rep.others) { const real = [...g.players.values()].find(p => p.f.id === n)!.f; if ((f.team === 0) !== (real.team === me.f.team)) wrong++; }
    }
    assert.equal(wrong, 0); if (g instanceof Teams) assert.ok(back && g.players.get('j1')!.deaths > 0);
    assert.ok(r.p(0.5) < 0.05 && r.p(0.95) < 1.5, `corrections ${r.p(0.5)} ${r.p(0.95)}`);
    assert.ok(r.players[0].r.rows.length === g.size); if (g instanceof Royale) assert.ok(r.players[0].r.bonus.length > 0);
  });
test('signaler un ennemi : une fois par seconde, jamais un équipier', () => {
  const g = new Teams(o(7)), a = g.join('a', 'coq', 0); g.fill(); run(g, 1.1); g.snapshot(); const all = [...g.players.values()], foe = all.find(p => p.f.team === 1)!.f, pal = all.find(p => p.f.team === 0 && p !== a)!.f;
  const n = () => g.snapshot().events.filter(e => e[0] === 'ping').length;
  g.ping('a', pal.id); g.ping('a', 'x'); g.ping('zz', foe.id); assert.equal(n(), 0); g.ping('a', foe.id); g.ping('a', foe.id); assert.equal(n(), 1); run(g, 1.1); g.ping('a', foe.id); assert.equal(n(), 1);
});
