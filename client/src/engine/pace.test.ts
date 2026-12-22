import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, newPace, stepPace } from './pace.ts';

const run = (p: ReturnType<typeof newPace>, dt: number, frames: number) => { for (let i = 0; i < frames; i++) stepPace(p, dt); };

test('un jeu fluide garde la meilleure qualité', () => { const p = newPace(); run(p, 1 / 60, 5000); assert.equal(p.level, 0); });
test('un jeu lent descend palier par palier jusqu’au dernier', () => {
  const p = newPace(); run(p, 1 / 25, 60); assert.equal(p.level, 1); run(p, 1 / 25, 5000); assert.equal(p.level, LEVELS.length - 1);
});
test('la qualité remonte quand le jeu redevient fluide, puis attend plus longtemps', () => {
  const p = newPace(); run(p, 1 / 25, 60); run(p, 1 / 60, 60 * 6); assert.equal(p.level, 0); assert.equal(p.wait, 12);
});
test('un accroc isolé et les longues pauses ne changent rien', () => {
  const p = newPace(); for (let i = 0; i < 1200; i++) stepPace(p, i % 20 ? 1 / 60 : 0.12); stepPace(p, 3); assert.equal(p.level, 0);
});
