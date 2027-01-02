// node --test tests/the-hangover/props/weeds.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { crowd, roll, spot } from '../../../games/the-hangover/js/props/weeds.js';
import { PT } from '../../../games/the-hangover/js/props/tuning.js';

const rng = (s = 7) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const scene = pts => ({ actors: new Map(pts.map((p, i) => [i, { pos: [p[0], 0, p[1]], visible: true }])), things: new Map([['c', { vehicle: true, pos: [0, 0, 0], size: [2, 1.4, 5] }]]) });

test('tumbleweeds stay behind the stage and away from people', () => {
  const r = rng(), g = scene([[2, 1.5], [4.5, 4.5], [-1.2, 6.5], [5, 5], [10, -8]]), people = crowd(g);
  let seen = 0;
  for (let a = 0; a < 6.3; a += 0.7) {
    const fwd = [Math.sin(a), Math.cos(a)], cam = [3 - fwd[0] * 6, 1.7, 4 - fwd[1] * 6], w = { u: r(), v: 3.5, span: 70 };
    for (let i = 0; i < 600; i++) {
      if (roll(w, 0.1, cam, fwd, people, r) <= 0) continue;
      const [x, z] = spot(w); seen++;
      assert.ok(Math.hypot(x - cam[0], z - cam[2]) >= PT.weedCamClearM - 0.01);
      for (const p of people) assert.ok(Math.hypot(x - p[0], z - p[1]) >= p[2] - 0.01);
    }
  }
  assert.ok(seen > 4000, `seen ${seen}`);
});

test('a cut onto a weed or a walker in its way moves it off', () => {
  const r = rng(3), w = { u: 0.4, v: 3, span: 70 }, cam = [0, 1.7, 0], fwd = [0, -1];
  roll(w, 0.1, cam, fwd, [], r);
  let [x, z] = spot(w);
  const cam2 = [x + 2, 1.7, z + 2]; roll(w, 0.03, cam2, fwd, [], r); [x, z] = spot(w);
  assert.ok(Math.hypot(x - cam2[0], z - cam2[2]) > PT.weedCamClearM);
  const who = [[x + w.dx * 3, z + w.dz * 3, PT.weedClearM]]; let e = 1;
  for (let i = 0; i < 20; i++) e = roll(w, 0.03, cam2, fwd, who, r);
  assert.equal(e, 0);
  for (let i = 0; i < 120; i++) e = roll(w, 0.03, cam2, fwd, who, r);
  [x, z] = spot(w); assert.ok(e > 0 && Math.hypot(x - who[0][0], z - who[0][1]) > PT.weedClearM);
});
