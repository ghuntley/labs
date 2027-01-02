import test from 'node:test';
import assert from 'node:assert/strict';
import { mod } from './harness.mjs';
const { Governor, lighter } = await mod('core/governor.js');
const { T } = await mod('core/tuning.js');
const run = (g, sec, fps) => { for (let t = 0; t < sec;) { const dt = 1 / fps(g.scale); g.feed(dt); t += dt; } };

test('a slow GPU gets fewer pixels and then a lighter level', () => {
  const g = new Governor(); run(g, 40, s => 25 * 0.8 / s + 0); assert.ok(g.scale < 1);
  const h = new Governor(); run(h, 60, () => 12); assert.equal(h.scale, T.govMinScale); assert.ok(h.down); assert.equal(lighter('high'), 'medium'); assert.equal(lighter('low'), 'low');
  run(g, 120, () => 60); assert.equal(g.scale, 1);
});
test('a display held at 30 keeps its pixels', () => {
  const g = new Governor(); run(g, 60, () => 30); assert.equal(g.scale, 1); assert.ok(!g.down);
  const p = new Governor(true); run(p, 60, () => 30); assert.equal(p.scale, 1);
});
test('scaling starts from the capped size', () => {
  const g = new Governor(); g.scale = 0.8; assert.ok(Math.abs(g.factor(2, 1, 1080, 1080) * 2 * 1080 - 864) < 1e-6); assert.equal(g.factor(1, 1, 720, 1080), 0.8);
});
