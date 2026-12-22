import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMUNES } from './communes.ts';
import { PLACES, communeAt } from './places.ts';

test('chaque mairie est dans le contour de sa commune', () => {
  assert.equal(COMMUNES.length, 33);
  for (const c of COMMUNES) assert.equal(communeAt(c.lat, c.lon)?.nom, c.nom);
});
test('les 14 lieux sont dans l’Eurométropole', () => {
  assert.equal(PLACES.length, 14);
  for (const [, nom, lat, lon] of PLACES) assert.ok(communeAt(lat, lon), nom);
});
