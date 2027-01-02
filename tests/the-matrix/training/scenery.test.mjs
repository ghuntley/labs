// Generated scenery for the training sets: budgets, clearances and baked light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCity, bakeLight, HEROES, AVENUE, MAP } from '../../../games/the-matrix/acts/training/city.js';
import { scatter, opening, fieldPath, laneX, laneY, uAt, SPAN, LEN, HERO_SAC, HARVESTERS } from '../../../games/the-matrix/acts/training/fields.js';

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

test('the flight through the fields stays clear of the crop and the machinery', () => {
  const end = opening(1), start = fieldPath(0);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(end.pos[i] - start[i]) < 1e-6, 'the opening move ends on the lane');
  const near = opening(0).pos; assert.ok(Math.hypot(near[0] - HERO_SAC[0], near[2] - HERO_SAC[2]) > 1);
  for (const detail of [0, 1, 2, 3]) {
    const L = scatter(detail), off = p => Math.abs(p[0] - laneX(p[2]));
    assert.ok(L.colA.length + L.colB.length > 40 && L.bed.length > 100);
    for (const c of [...L.colA, ...L.colB]) assert.ok(off(c.p) > SPAN[0] + 2, `column ${off(c.p)} m from the lane`);
    for (const c of [...L.rack, ...L.pump]) assert.ok(off(c.p) > SPAN[0] + 6);
    for (const c of L.tender) assert.ok(off(c.p) > SPAN[0] + 1.5);
    for (const b of L.bed) if (off(b.p) < SPAN[0] + 1.5) {
      // The tallest stalk on a bed reaches 3.75 m.
      const top = b.p[1] + 3.75 * b.s[1];
      for (const dz of [-4, 0, 4]) assert.ok(laneY(uAt(b.p[2] + dz)) - SPAN[1] > top, `stalks reach the flight at z ${b.p[2]}`);
    }
  }
  for (const [u, dx, y, , s] of HARVESTERS) assert.ok(Math.abs(dx) > SPAN[0] + 8 * s || (u - 1) * LEN > 8 * s + 10, 'harvester crowds the lane');
});
