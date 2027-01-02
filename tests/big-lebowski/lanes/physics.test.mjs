import test from 'node:test';
import assert from 'node:assert/strict';
import { LANE, SPOTS, SPEC, ALLPINS, maskOf } from '../../../games/big-lebowski/js/bowl/lane.js';
import { Sim, simulate, trace, PHYS, friction, pinRadius } from '../../../games/big-lebowski/js/bowl/physics.js';
import { aimAt, throwFor, pack, unpack, quant, hookTo } from '../../../games/big-lebowski/js/bowl/aim.js';
import { entries, forced, cpuThrow, Search, wanted } from '../../../games/big-lebowski/js/bowl/plan.js';
import { dsin, dcos, datan2 } from '../../../games/big-lebowski/js/bowl/dmath.js';
import { mulberry } from '../../../games/big-lebowski/js/core/world.js';

const dry = (L, pins) => simulate(L, pins, { record: false });
// A ball arriving at the head pin at x with the given entry angle.
const entry = (x, deg, v = 7.4) => { const a = -deg * Math.PI / 180, z = 17.2; return { x: x - Math.tan(a) * (LANE.length - z), z, a, v, rev: 600, rot: 0, tilt: 0 }; };

test('regulation dimensions', () => {
  assert.ok(Math.abs(LANE.width - 41.5 * 0.0254) < 0.002);
  assert.ok(Math.abs(LANE.length - 60 * 0.3048) < 0.001);
  assert.ok(Math.abs(Math.hypot(SPOTS[1][0] - SPOTS[0][0], SPOTS[1][1] - SPOTS[0][1]) - 0.3048) < 1e-6);
  assert.equal(SPEC.boards, 39);
  assert.ok(Math.abs(pinRadius(0.1143) * 2 - 0.121) < 0.002);
});

test('deterministic maths', () => {
  for (let a = -7; a < 7; a += 0.37) { assert.ok(Math.abs(dsin(a) - Math.sin(a)) < 1e-9); assert.ok(Math.abs(dcos(a) - Math.cos(a)) < 1e-9); assert.ok(Math.abs(datan2(Math.sin(a), Math.cos(a)) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-6); }
});

test('the same throw gives the same result, bit for bit', () => {
  const L = throwFor(ALLPINS, { dx: 0.05 });
  const a = simulate(L), b = simulate(unpack(pack(L)));
  assert.deepEqual(a.left, b.left); assert.equal(a.dur, b.dur);
  assert.deepEqual(a.rec.buf, b.rec.buf);
});

test('the ball skids, hooks and rolls', () => {
  const L = aimAt(SPEC.pocket, { x: -0.05, v: 8.2, ...hookTo(0.8) }), r = trace(L);
  assert.ok(friction(0, 3) < friction(0, 17) / 4, 'oil up front, dry at the back');
  assert.ok(r.hook > 8 && r.hook < 16, `hook starts at ${r.hook}`);
  assert.ok(r.roll > r.hook && r.roll < LANE.length, `roll starts at ${r.roll}`);
  assert.ok(r.brk.x > L.x + 0.15 && r.brk.z > 9, 'swings out to a breakpoint');
  const deg = -r.angle * 180 / Math.PI; assert.ok(deg > 4 && deg < 8, `entry angle ${deg}`);
  assert.ok(Math.abs(r.x - SPEC.pocket) < 0.005);
  // more revs and less speed both mean more hook; a straight ball holds its line
  const base = { x: 0, a: 0.02, v: 8, rev: 300, rot: 45 };
  const end = o => trace({ ...base, ...o }).x;
  assert.ok(end({ rev: 400 }) < end({})); assert.ok(end({ v: 7 }) < end({})); assert.ok(end({ rot: 65 }) < end({ rot: 25 }));
  assert.ok(Math.abs(trace({ x: 0, a: 0, v: 8, rev: 300, rot: 0 }).x) < 1e-6);
  assert.ok(trace({ ...base, a: -0.02, rot: -45 }).angle > 0, 'left-handers hook right');
});

test('pocket hits strike far more often than light hits', () => {
  const r = mulberry(11); let pocket = 0, light = 0, pc = 0, lc = 0; const N = 30;
  for (let i = 0; i < N; i++) {
    const v = 7 + r() * 1.2, p = dry(entry(0.05 + r() * 0.035, 5 + r() * 2, v)), l = dry(entry(0.16 + r() * 0.1, 1 + r() * 3, v));
    pocket += p.count === 10; light += l.count === 10; pc += p.count; lc += l.count;
  }
  assert.ok(pocket >= N * 0.6, `pocket strikes ${pocket}/${N}`);
  assert.ok(light <= N * 0.2 && pocket > light * 3, `light strikes ${light}/${N}`);
  assert.ok(pc > lc + N);
});

test('gutter balls score nothing', () => {
  for (const s of [1, -1]) {
    const o = dry({ x: 0.3 * s, a: 0.05 * s, v: 8, rev: 200, rot: 0 });
    assert.ok(o.gutter); assert.equal(o.count, 0); assert.equal(o.left.length, 10);
  }
});

test('well-known leaves occur', () => {
  const seen = new Set(entries().map(e => e.left.join('-')));
  for (const k of ['10', '7', '4', '6-10', '4-7', '1-2-4']) assert.ok(seen.has(k), `leave ${k}`);
  assert.ok(['7-10', '4-6', '5-7', '5-10', '4-10', '6-7', '8-10', '7-9', '4-9'].filter(k => seen.has(k)).length >= 2, 'splits');
});

test('the table of throws still matches the simulation', () => {
  const E = entries(); assert.ok(E.length > 100);
  for (let i = 0; i < E.length; i += Math.ceil(E.length / 12)) assert.equal(dry(unpack(E[i].q)).mask, E[i].mask, 'rebuild with tests/big-lebowski/lanes/table.mjs');
});

test('pins fly, rebound and settle within a few seconds', () => {
  const s = new Sim({ launch: entry(0.065, 6) }); let maxV = 0;
  while (!s.done) { s.step(); for (const p of s.pins) { maxV = Math.max(maxV, Math.hypot(p.vx, p.vy, p.vz)); assert.ok(Number.isFinite(p.x + p.y + p.z + p.qw)); assert.ok(Math.abs(p.x) < SPEC.kick + 0.05 || p.z < SPEC.kickFrom, 'inside the kickbacks'); assert.ok(p.y > -SPEC.pit - 0.1); } }
  assert.ok(s.t - s.hitT <= PHYS.settleMax + 0.01);
  assert.ok(maxV / PHYS.hz < 0.04, 'no tunnelling');
  assert.ok(s.pins.filter(p => p.z > SPEC.deck).length >= 5, 'most pins reach the pit');
  assert.ok(s.events.some(e => e.k === 'pin'));
});

test('some pins wobble and drop late', () => {
  let late = 0; const E = entries();
  for (let i = 0; i < E.length && !late; i += 7) { const o = simulate(unpack(E[i].q)); if (o.fell.some(f => f - o.hitT > 1.0)) late++; }
  assert.ok(late > 0);
});

test('single pins and common spares can be made', () => {
  for (const p of [[10], [7], [1], [2, 4, 5], [3, 6, 10], [1, 2, 4]]) assert.deepEqual(dry(throwFor(p), p).left, [], p.join('-'));
});

test('cost per step', () => {
  dry(entry(0.06, 5));
  const s = new Sim({ launch: entry(0.06, 5) }); while (!s.deck) s.step();
  const t0 = performance.now(); let n = 0; while (!s.done) { s.step(); n++; }
  const ms = performance.now() - t0;
  console.log(`  ${(ms / n * 1000).toFixed(1)} µs per substep, ${ms.toFixed(1)} ms per throw, ${(ms / n * PHYS.hz / 60).toFixed(2)} ms per 60 Hz frame`);
  assert.ok(ms / n < 0.25);
});

test('scripted outcomes', () => {
  const r = mulberry(3);
  assert.equal(forced('strike', ALLPINS, { r }).count, 10);
  assert.ok(forced('gutter', ALLPINS, { r }).gutter);
  for (const n of [1, 4, 8, 9]) assert.equal(forced(n, ALLPINS, { r }).count, n);
  for (const l of [[10], [7, 10], [4, 6, 7, 10], [1]]) assert.deepEqual(forced(l, ALLPINS, { r }).left, l);
  assert.deepEqual(forced('strike', [7, 10], { r }).left, []);
  assert.deepEqual(forced([6], [3, 6, 10], { r }).left, [6]);
  assert.equal(forced(2, [2, 4, 5, 8], { r }).count, 2);
  assert.equal(wanted(undefined, ALLPINS), null);
  const near = quant({ x: 0.2, a: 0.06, v: 8, rev: 200, rot: 0 });
  assert.equal(new Search(wanted('strike', ALLPINS), ALLPINS, { r, near }).work().count, 10);
});

test('better bowlers knock down more', () => {
  const avg = k => { const r = mulberry(8); let s = 0; for (let i = 0; i < 24; i++) s += dry(cpuThrow(ALLPINS, k, r)).count; return s / 24; };
  const lo = avg(0.1), hi = avg(0.95); assert.ok(hi > lo + 1, `${lo} vs ${hi}`);
  assert.equal(maskOf([1, 10]), 513);
});
