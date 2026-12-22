import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOVES, TURBO, movePose, newCharges, newTurbo, stepCharges, stepTurbo } from './moves.ts';

const DT = 1 / 60;
const run = (s: number, f: () => void) => { for (let i = 0; i < Math.round(s / DT); i++) f(); };

test('le turbo tient un peu plus de 3 secondes puis attend que la touche soit relâchée', () => {
  const t = newTurbo(); let on = 0;
  run(20, () => { if (stepTurbo(t, true, DT)) on += DT; });
  assert.ok(Math.abs(on - TURBO.max / TURBO.use) < 0.05, `${on} s`);
  assert.ok(t.charge > 0);
  stepTurbo(t, false, DT);
  assert.equal(stepTurbo(t, true, DT), true);
});
test('le turbo ne se recharge qu’après 1,5 s de repos', () => {
  const t = newTurbo();
  run(2, () => stepTurbo(t, true, DT));
  const left = t.charge;
  run(1.4, () => stepTurbo(t, false, DT)); assert.equal(t.charge, left);
  run(1.1, () => stepTurbo(t, false, DT)); assert.ok(Math.abs(t.charge - left - TURBO.regen) < 0.5);
});
test('deux charges de figure reviennent en 4 s chacune', () => {
  const c = newCharges(); c.n = 0;
  run(3.9, () => stepCharges(c, DT)); assert.equal(c.n, 0);
  run(0.2, () => stepCharges(c, DT)); assert.equal(c.n, 1);
  run(4, () => stepCharges(c, DT)); assert.equal(c.n, 2);
  run(10, () => stepCharges(c, DT)); assert.equal(c.n, MOVES.charges);
});
test('les figures finissent droites', () => {
  const upright = (a: { pitch: number; roll: number }) => Math.cos(a.pitch) * Math.cos(a.roll);
  for (const k of ['left', 'right', 'loop', 'turn'] as const) for (const up of [false, true])
    assert.ok(upright(movePose(k, 1, up)) > 0.999, k);
  assert.equal(movePose('left', 1).side, -1);
});
