import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { BIRDS, type BirdKind } from './birds.ts';
import { SIGHT, SKILLS, newBrain, sees, type Level } from './brain.ts';
import { duel, survival } from './duel.ts';
import { gridHeights } from './terrain.ts';
import { seeded, vec } from './vec.ts';
import { fireMissiles, newFighter, newWorld, stepWorld, type HeightAt } from './index.ts';

const city = gridHeights(gunzipSync(readFileSync(new URL('../../client/public/heights/0.bin', import.meta.url))), 0, 0), flatLand: HeightAt = () => 0;
const kinds = Object.keys(BIRDS) as BirdKind[], DT = 1 / 60;
const scene = (height = flatLand, seed = 1) => {
  const w = newWorld({ arena: { x: 0, z: 0, r: 900 }, height, random: seeded(seed) });
  const add = (kind: BirdKind, team: number, x: number, z: number, yaw = 0, level?: Level) => { const f = newFighter(BIRDS[kind], kind, team, vec(x, 120, z), yaw); if (level) f.brain = newBrain(SKILLS[level], w.random); w.fighters.push(f); return f; };
  return { w, add, run: (s: number) => { for (let i = 0; i < s / DT; i++) stepWorld(w, DT); } };
};

test('le relevé de la ville connaît la cathédrale', () => {
  let top = 0; for (let x = -80; x < 80; x += 4) for (let z = -80; z < 80; z += 4) top = Math.max(top, city(x, z) ?? 0);
  assert.ok(top > 125 && top < 150, `${top} m`);
});
test('un bot ne voit ni derrière lui, ni à travers un bâtiment, ni une chouette en éclipse', () => {
  const wall: HeightAt = (_, z) => Math.abs(z) < 20 ? 200 : 0;
  const { w, add } = scene(), bot = add('coq', 0, 0, 200), owl = add('chouette', 1, 0, -200);
  assert.ok(sees(w, bot, owl));
  w.height = wall; assert.ok(!sees(w, bot, owl)); w.height = flatLand;
  bot.yaw = Math.PI; assert.ok(!sees(w, bot, owl)); bot.yaw = 0;
  owl.spOn = 5; assert.ok(!sees(w, bot, owl));
});
test('un ennemi caché finit par être oublié', () => {
  const { w, add, run } = scene(), bot = add('coq', 0, 0, 300, 0, 'normal'), owl = add('chouette', 1, 0, -300);
  run(1); assert.equal(bot.brain!.foe, owl);
  owl.spOn = 60; run(SIGHT.memory + 1);
  assert.equal(bot.brain!.foe, null); assert.equal(bot.target, null); assert.equal(w.fighters.length, 2);
});
test('le temps de réaction suit le niveau', () => {
  for (const level of ['facile', 'normal', 'difficile'] as Level[]) {
    const { w, add } = scene(), bot = add('coq', 0, 0, 300, 0, level); add('coq', 1, 0, -300);
    while (!bot.brain!.foe && w.time < 3) stepWorld(w, DT);
    assert.ok(w.time >= SKILLS[level].react && w.time < SKILLS[level].react + 0.4, `${level} : ${w.time} s`);
  }
});
test('les bots esquivent les missiles, de mieux en mieux selon le niveau', () => {
  const dodged = (level: Level) => {
    let ok = 0;
    for (let s = 1; s <= 80; s++) {
      const { w, add, run } = scene(flatLand, s), bot = add('coq', 0, 0, 0, s, level), hunter = add('coq', 1, 0, 330);
      bot.spCd = 99; hunter.target = bot; hunter.lock = 1; fireMissiles(w, hunter); run(6);
      if (bot.hp === bot.max) ok++;
    }
    return ok / 80;
  };
  const [easy, normal, hard] = (['facile', 'normal', 'difficile'] as Level[]).map(dodged);
  assert.ok(easy < normal && normal < hard, `${easy} ${normal} ${hard}`);
  assert.ok(easy > 0.2 && hard > 0.85, `${easy} ${hard}`);
});
test('deux bots attaquent ensemble, un de face et un sur le flanc', () => {
  const { add, run } = scene(), bots = [-60, 0, 60].map(x => add('coq', 0, x, 350, 0, 'normal')), prey = add('cigogne', 1, 0, -250); prey.hp = prey.max = 1e6;
  run(2);
  assert.deepEqual(bots.map(b => b.brain!.role).sort(), ['attente', 'face', 'flanc']);
});
test('parties bots contre bots : elles finissent, restent dans la zone, et le meilleur niveau gagne', () => {
  let wins = 0;
  for (let s = 1; s <= 12; s++) {
    const r = duel(city, { level: 'difficile', birds: kinds }, { level: 'facile', birds: kinds }, s);
    assert.ok(!r.broken && r.winner !== null && r.maxOut < 150, JSON.stringify(r)); if (r.winner === 0) wins++;
  }
  assert.ok(wins >= 10, `${wins} sur 12`);
});
test('la Survie est plus dure à chaque niveau, sans vague interminable', () => {
  const mean = (level: Level) => { let n = 0; for (let s = 1; s <= 8; s++) { const r = survival(city, level, kinds[s % 4], s); assert.ok(!r.stuck && !r.broken, JSON.stringify(r)); n += r.waves; } return n / 8; };
  const [easy, normal, hard] = (['facile', 'normal', 'difficile'] as Level[]).map(mean);
  assert.ok(easy > normal && normal > hard && hard >= 1, `${easy} ${normal} ${hard}`);
});
