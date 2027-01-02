import test from 'node:test';
import assert from 'node:assert/strict';
import { halton, jitter, phasesFor, jumped, shutterFor } from '../../../games/dark-city/js/gfx/taamath.js';

test('jitter covers the pixel evenly', () => {
  assert.equal(halton(1, 2), 0.5);
  let x = 0, y = 0;
  for (let i = 0; i < 16; i++) { const j = jitter(i, 16); assert.ok(Math.abs(j[0]) <= 0.5 && Math.abs(j[1]) <= 0.5); x += j[0]; y += j[1]; }
  assert.ok(Math.abs(x / 16) < 0.06 && Math.abs(y / 16) < 0.06);
  assert.equal(phasesFor(1), 8); assert.ok(phasesFor(1.5) > 8 && phasesFor(10) === 32);
});
test('camera jumps are told from motion', () => {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], at = x => { const m = I.slice(); m[12] = x; return m; };
  assert.ok(!jumped(I, at(0.5), 2, 2)); assert.ok(jumped(I, at(20), 2, 2)); assert.ok(jumped(I, I, 2, 4));
});
test('motion blur keeps its length across frame rates', () => {
  assert.equal(shutterFor(0.4, 0), 0);
  assert.ok(Math.abs(shutterFor(0.4, 1 / 30) * 2 - shutterFor(0.4, 1 / 60)) < 1e-9);
});
