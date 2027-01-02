import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor } from '../../games/three-body-problem/js/governor.js';

const feed = (g, sec, dt) => { const out = []; for (let t = 0; t < sec; t += dt(g)) { const r = g.sample(dt(g)); if (r) out.push(r); } return out; };

test('slow frames lower resolution, then the preset', () => {
  const g = new Governor(); assert.deepEqual(feed(g, 20, () => 1 / 60), []);
  feed(g, 7, () => 1 / 20); assert.ok(g.dyn < 1);
  assert.ok(feed(g, 40, () => 1 / 20).includes('lower'));
  feed(g, 7, () => 1 / 20); feed(g, 120, () => 1 / 60); assert.equal(g.dyn, 1);
});
test('a 30 fps battery-saver cap is left alone', () => {
  const g = new Governor(); feed(g, 60, () => 1 / 30); assert.ok(g.capped); assert.equal(g.dyn, 1);
  const h = new Governor(); feed(h, 7, h => (h.dyn < 1 ? 1 / 45 : 1 / 30)); assert.ok(!h.capped);
});
