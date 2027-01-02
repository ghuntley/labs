// Authored two-person moves from the animation library's metadata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { CLIPS } from '../../../games/the-matrix/core/vocab.js';
import { rootAt } from '../../../games/the-matrix/combat/body.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';

// Stand-in metadata in the shape anim/meta.js publishes.
function library() {
  const L = { ...CLIPS };
  for (const [id, dist, travel, stay] of [['counter_a', 1, 1.2], ['counter_b', 1.15, 1.2], ['counter_c', 1, 0.8], ['throw_hip', 0.8, 2.2], ['disarm', 0.9, 0, true], ['finisher_a', 1, 2.5], ['finisher_b', 1.2, 2.2], ['finisher_c', 0.95, 0]]) {
    const c = CLIPS[id], dur = c.dur + 0.8, last = c.hits[c.hits.length - 1], path = [];
    for (let k = 1; k <= 12; k++) path.push(0, 0, -travel * Math.min(1, Math.max(0, (dur * k / 12 - last) / 0.6)));
    L[id] = { ...c, pair: { clip: id + '_v', dist, yaw: Math.PI } };
    L[id + '_v'] = { dur, loop: false, hold: !stay, upper: false, root: false, hits: [], kind: 'paired', ...(travel ? { move: travel, path } : {}) };
  }
  return L;
}
async function arena(o = {}) {
  const h = await setup({ fight: open(), ...o });
  h.g.env.clips = library();
  return h;
}
const gap = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);

test('root travel is sampled along the clip', () => {
  const m = { dur: 1, path: Array.from({ length: 12 }, (_, i) => [0, 0, (i + 1) / 12]).flat() };
  assert.ok(Math.abs(rootAt(m, 0.5)[2] - 0.5) < 1e-6); assert.equal(rootAt(m, 5)[2], 1); assert.deepEqual(rootAt({}, 1), [0, 0, 0]);
});

test('a counter plays both halves in step and leaves the victim down', async () => {
  const h = await arena(); const e = h.dummy({ at: [0, 0, 1.6] });
  h.c.command(e, 'cross'); await h.until(() => e.f.tele.left < 0.4, 3);
  await h.tap('counter');
  const id = h.p.act.clip; assert.equal(e.act.clip, id + '_v');
  await h.run(0.15);
  assert.ok(Math.abs(e.act.t - h.p.act.t) < 0.08, 'clocks agree');
  assert.ok(Math.abs(gap(h.p, e) - h.g.env.clips[id].pair.dist) < 0.2, 'spacing');
  await h.run(0.6);
  assert.equal(e.f.state, 'down'); assert.equal(e.act.clip, id + '_v'); assert.ok(gap(h.p, e) > 1.5);
  await h.run(3); assert.notEqual(e.f.state, 'down'); assert.ok(!e.f.ghost);
});

test('a lethal finisher keeps the authored fall', async () => {
  const h = await arena(); const e = h.dummy({ hp: 100 }); e.hp = 10;
  ML.startFinisher(h.c, h.p, e, 'finisher_a');
  await h.until(() => !e.alive, 4);
  assert.equal(e.act.clip, 'finisher_a_v');
  const z = e.pos[2]; await h.run(2); assert.ok(e.pos[2] - z > 1.5);
});

test('an authored throw carries the victim onward and slams walls', async () => {
  let h = await arena(); let e = h.dummy();
  await h.tap('interact'); assert.equal(e.act.clip, 'throw_hip_v');
  await h.run(1.5); assert.equal(e.f.state, 'down'); assert.ok(e.pos[2] > 3);
  h = await arena({ set: { colliders: [{ box: [0, 2, 3, 10, 4, 0.5] }] } }); e = h.dummy();
  await h.tap('interact', 1.5); assert.equal(h.of('wallSlam').length, 1);
});

test('pairs stay in step in bullet time, and disarm recovers', async () => {
  const h = await arena(); const e = h.dummy({ type: 'cop' });
  h.c.focus = 1; h.c.setFocus(true); await h.run(0.5);
  ML.startDisarm(h.c, h.p, e); await h.run(0.25);
  assert.equal(e.act.clip, 'disarm_v'); assert.ok(Math.abs(e.act.t - h.p.act.t) < 0.08);
  await h.run(6); assert.equal(h.c.counts.disarm, 1); assert.notEqual(e.f.state, 'held');
});

test('interrupting a pair frees the victim', async () => {
  const h = await arena(); const e = h.dummy();
  ML.startThrow(h.c, h.p, e, [0, 0, 1]); await h.run(0.1);
  h.c.interrupt(h.p);
  assert.equal(e.f.state, 'idle'); assert.equal(e.act, null); assert.ok(!e.f.ghost);
});

test('a foe killed on the floor stays down', async () => {
  const h = await arena(); const e = h.dummy();
  ML.knockDown(h.c, e); await h.run(0.8); h.c.kill(e, h.p);
  assert.equal(e.act.clip, 'knockdown'); assert.ok(e.act.t >= e.act.dur - 1e-6);
});
