// Generated scenery for the training sets: budgets, clearances and baked light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCity, bakeLight, HEROES, AVENUE, MAP } from '../../../games/the-matrix/acts/training/city.js';

test('the jump city stays in budget and clear of the towers and the avenue', () => {
  const low = makeCity({ detail: 1 }), mid = makeCity({ detail: 2 });
  assert.ok(makeCity({ detail: 0, radius: 600 }).tris < 30000);
  assert.ok(low.tris < 110000, `low ${low.tris}`); assert.ok(mid.tris < 220000, `medium ${mid.tris}`);
  for (const t of mid.towers) {
    assert.ok(t.z1 <= AVENUE[0] || t.z0 >= AVENUE[1], 'tower in the avenue');
    for (const [x0, z0, x1, z1] of HEROES) assert.ok(t.x1 < x0 - 5 || t.x0 > x1 + 5 || t.z1 < z0 - 5 || t.z0 > z1 + 5, 'tower crowds a hero roof');
    if (Math.hypot((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2 - 10) < 120) assert.ok(t.top < -10, `neighbour at ${t.top} overtops the drop`);
  }
  for (const c of mid.chunks) { assert.ok(c.pos.every(Number.isFinite), c.id); for (const i of c.idx) assert.ok(i < c.n); }
});

test('baked city shadows fall away from the sun', () => {
  const N = 128, cell = MAP.size / N, L = bakeLight([[-20, 0, 20, 40, 100]], [[-1, 1, 0]], N);
  const at = (x, z) => L.shade[0][Math.floor((z - MAP.z0) / cell) * N + Math.floor((x - MAP.x0) / cell)];
  assert.ok(Math.abs(at(65, 20) - 55) < 15, `downwind ${at(65, 20)}`);
  assert.equal(at(-60, 20), 0); assert.equal(at(200, 20), 0);
});
