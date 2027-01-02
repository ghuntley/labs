// Authored two-person moves from the animation library's metadata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { CLIPS } from '../../../games/the-matrix/core/vocab.js';
import { rootAt } from '../../../games/the-matrix/combat/body.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';
import { TUNE, MOVES } from '../../../games/the-matrix/combat/tuning.js';
import { windup, paced, paceCap } from '../../../games/the-matrix/combat/pace.js';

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

// The later library: counters that end standing and throws to the side and behind.
function wider() {
  const L = library(), path = (dur, last, x, z) => Array.from({ length: 12 }, (_, i) => { const u = Math.min(1, Math.max(0, (dur * (i + 1) / 12 - last) / 0.5)); return [x * u, 0, z * u]; }).flat();
  for (const id of ['counter_a', 'counter_b', 'counter_c']) {
    const c = L[id], dur = c.hits[0] + 0.95;
    L[id] = { ...c, pair: { ...c.pair, stand: id + '_up_v' } };
    L[id + '_up_v'] = { dur, loop: false, hold: false, upper: false, root: false, hits: [], kind: 'paired', move: 0.7, path: path(dur, c.hits[0], 0, -0.7) };
  }
  L.throw_hip = { ...L.throw_hip, dir: 0, throws: ['throw_side', 'throw_shoulder'] };
  for (const [id, dir, x, z] of [['throw_side', Math.PI / 2, -2.8, 0], ['throw_shoulder', Math.PI, 0, 3.2]]) {
    const c = CLIPS.throw_hip, dur = c.dur + 0.4;
    L[id] = { ...c, dir, pair: { clip: id + '_v', dist: 0.8, yaw: Math.PI } };
    L[id + '_v'] = { dur, loop: false, hold: true, upper: false, root: false, hits: [], kind: 'paired', move: Math.hypot(x, z), path: path(dur, c.hits[0], x, z) };
  }
  return L;
}
async function widerArena(o) { const h = await arena(o); h.g.env.clips = wider(); return h; }

test('a countered duelist reels through the standing half and keeps the usual stun', async () => {
  const h = await widerArena(); const e = h.dummy({ type: 'master', hp: 900 });
  e.f.guard = e.f.guardMax = 200;
  const mv = ML.doCounter(h.c, h.p, [e], false), id = h.p.act.clip;
  assert.equal(e.act.clip, id + '_up_v');
  await h.until(() => mv.hi > 0, 2);
  assert.equal(e.f.state, 'hurt'); assert.equal(e.act.clip, id + '_up_v'); assert.equal(e.f.dur, h.c.tune.melee.heavyStunSec);
  assert.ok(Math.abs((e.act.dur - e.act.t) / e.act.speed - e.f.dur) < 0.05);
  assert.ok(e.f.open > 0);
  const d0 = gap(h.p, e); await h.run(e.f.dur); assert.ok(gap(h.p, e) > d0 + 0.2);
  await h.run(0.5); assert.notEqual(e.f.state, 'hurt');
});

test('a standing counter gives way to a guard break or a killing blow', async () => {
  let h = await widerArena(); let e = h.dummy({ type: 'master', hp: 900 });
  e.f.guard = 10; let mv = ML.doCounter(h.c, h.p, [e], false);
  await h.until(() => mv.hi > 0, 2);
  assert.equal(e.f.state, 'broken'); assert.equal(e.act.clip, 'guard_break');
  h = await widerArena(); e = h.dummy({ type: 'master', hp: 900 }); e.f.guard = e.f.guardMax = 200; e.hp = 2; e.f.phases = null;
  mv = ML.doCounter(h.c, h.p, [e], false); const id = h.p.act.clip;
  await h.until(() => mv.hi > 0, 2);
  assert.ok(!e.alive); assert.equal(e.act.clip, id + '_v'); assert.ok(e.act.hold);
});

test('throws pick the authored move nearest the wanted direction', async () => {
  for (const [rel, clip, flip] of [[0.2, 'throw_hip', false], [1.4, 'throw_side', false], [-1.8, 'throw_side', true], [3.0, 'throw_shoulder', false]]) {
    const h = await widerArena(); const e = h.dummy();
    const to = [Math.sin(rel), 0, Math.cos(rel)];
    ML.startThrow(h.c, h.p, e, to);
    assert.equal(h.p.act.clip, clip); assert.equal(e.act.clip, clip + '_v');
    assert.equal(!!h.p.act.mirror, flip); assert.equal(!!e.act.mirror, flip);
    await h.run(1.4); assert.equal(e.f.state, 'down');
    const dx = e.pos[0] - h.p.pos[0], dz = e.pos[2] - h.p.pos[2], d = Math.hypot(dx, dz);
    assert.ok(d > 2, `${clip} travels ${d}`); assert.ok((dx * to[0] + dz * to[2]) / d > 0.95, `${clip} lands along ${rel}`);
  }
  const h = await arena(); assert.equal(ML.throwFor(h.g, 1.5), null);
});

test('a backward throw slams a wall behind the thrower', async () => {
  const h = await widerArena({ set: { colliders: [{ box: [0, 2, -1.8, 10, 4, 0.5] }] } }); const e = h.dummy();
  ML.startThrow(h.c, h.p, e, [0, 0, -1]); assert.equal(h.p.act.clip, 'throw_shoulder');
  await h.run(1.5); assert.equal(h.of('wallSlam').length, 1);
});

// ---------------------------------------------------------------- the shipped library and playback pacing


test('a wind-up too long for its window shortens held poses before skipping', () => {
  const w = windup('crane_kick', 1.1, 0.55, 1.4);
  assert.ok(w.keys && w.from < 0.05);
  assert.ok(Math.abs(paced(w.keys, 0.55)[0] - 1.1) < 1e-6);
  assert.ok(Math.abs(paced(w.keys, 0.54)[1] - 1.4) < 1e-6, 'the blow itself arrives at the capped rate');
  const s = windup('kick_spin', 0.42, 0.2, 1.5); assert.equal(s.rate, 1.5); assert.ok(Math.abs(s.from - 0.12) < 1e-6);
  assert.equal(windup('jab', 0.12, 0.1, 1.8).keys, null);
});

test('wide strikes play at a readable rate and keep their rhythm', async () => {
  const h = await setup({ fight: open() }); if (!h.g.env.clips?.jab?.limb) return;
  const M = TUNE.melee;
  for (const id of ['kick_spin', 'kick_axe', 'kick_low', 'jump_kick', 'superman', 'crane_kick', 'charge_punch', 'counter_b', 'flurry']) {
    TUNE.on.pacing = false; const was = ML.startMove(h.c, h.p, id); h.c.interrupt(h.p); TUNE.on.pacing = true;
    const mv = ML.startMove(h.c, h.p, id), act = h.p.act, hit = h.g.clip(MOVES[id].clip).hits[0];
    assert.ok(act.speed <= paceCap(MOVES[id].clip, MOVES[id]) + 1e-6, `${id} at ${act.speed}`);
    assert.ok(mv.hits[0] - was.hits[0] <= M.paceBorrowSec + 1e-6, `${id} lands late`);
    assert.ok(mv.cancel - was.cancel <= 0.045, `${id} recovers late`);
    let at = null;
    await h.until(() => { if (mv.hi && at === null) at = act.t; return mv.hi > 0; }, 2);
    assert.ok(at >= hit - 0.02 && at < hit + 0.06, `${id} shows ${at} at contact ${hit}`);
    await h.until(() => mv.hi >= mv.hits.length, 2);
    assert.ok(act.speed <= M.recoverClipSpeed + 1e-6, `${id} recovers at ${act.speed}`);
    h.c.interrupt(h.p);
  }
  // light punches are untouched
  const mv = ML.startMove(h.c, h.p, 'jab'); assert.ok(Math.abs(mv.hits[0] - M.lightContactSec) < 1e-6);
});

test('the shipped library stages every counter and throw in simulation', async () => {
  let h = await setup({ fight: open() }); if (!h.g.env.clips?.throw_hip?.throws) return;
  for (const n of [0, 1, 2]) {
    h = await setup({ fight: open() }); const e = h.dummy({ type: 'boss_smith', hp: 5000 }); e.f.guard = e.f.guardMax = 300; h.p.f.ctrN = n;
    const mv = ML.doCounter(h.c, h.p, [e], false), id = h.p.act.clip;
    assert.equal(e.act.clip, h.g.clip(id).pair.stand); assert.ok(h.p.act.speed <= TUNE.melee.pairStandSpeedMax + 1e-6);
    await h.until(() => mv.hi > 0, 2);
    assert.equal(e.f.state, 'hurt'); assert.ok(Math.abs(e.f.dur - TUNE.melee.heavyStunSec * 0.7) < 1e-6);
    assert.ok(e.act.speed <= TUNE.melee.pairReelSpeedMax + 1e-6);
  }
  for (let k = 0; k < 16; k++) {
    const rel = k / 16 * Math.PI * 2, to = [Math.sin(rel), 0, Math.cos(rel)];
    h = await setup({ fight: open() }); const e = h.dummy({ at: [0, 0, 1.5] });
    ML.startThrow(h.c, h.p, e, to); assert.ok(e.f.pair, `throw at ${rel} is staged`);
    let from = null; await h.until(() => { from = [...e.pos]; return h.c.counts.throw > 0; }, 2);
    await h.run(1);
    const dx = e.pos[0] - from[0], dz = e.pos[2] - from[2], d = Math.hypot(dx, dz);
    assert.ok(d > 2.5 && (dx * to[0] + dz * to[2]) / d > 0.99, `throw at ${rel.toFixed(2)} went ${dx.toFixed(2)}, ${dz.toFixed(2)}`);
  }
});
