// node --test tests/shrek-2/anim/motion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { BANK, MSIZE, meanOf, at, frameBuf } from '../../../games/shrek-2/anim/motion.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { C } from '../../../games/shrek-2/anim/body.js';
import { styleOf } from '../../../games/shrek-2/anim/style.js';
import { CHARACTERS } from '../../../games/shrek-2/core/ids.js';
import { nodeStage } from './node.mjs';

const { S } = await nodeStage(['shrek', 'shrek:human', 'puss', 'charming', 'fiona', 'guard']);
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.step(1 / 30, 5); return a; };
const run = (sec, dt = 1 / 60) => S.step(dt, Math.round(sec / dt));
// Player-like driving.
function drive(a) {
  const st = { v: 0, goal: 0, yaw: 0 };
  a.driver = (q, dt) => { const r = (st.goal > st.v ? 46 : 66) * q.k * dt; st.v += Math.max(-r, Math.min(r, st.goal - st.v)); q.yaw = st.yaw; q.speed = st.v; q.pos[0] += Math.sin(st.yaw) * st.v * dt; q.pos[2] += Math.cos(st.yaw) * st.v * dt; };
  return st;
}

test('the motion bank loads, fits its budget and is credited', () => {
  assert.ok(BANK.ready);
  const dir = new URL('../../../games/shrek-2/assets/anim/', import.meta.url);
  assert.ok(statSync(new URL('motion.bin', dir)).size < 10 * 2 ** 20);
  const credits = readFileSync(new URL('CREDITS.md', dir), 'utf8');
  for (const k of ['Rocketbox', '100STYLE', 'mocap.cs.cmu.edu', 'ACCAD']) assert.ok(credits.includes(k), k);
  const m = frameBuf();
  for (const c of Object.values(BANK.clips)) {
    assert.ok(c.n >= 2 && c.dur > 0.1, c.name);
    assert.ok(meanOf(c).every(Number.isFinite) && at(c, c.dur * 0.37, m).every(Number.isFinite) && m.length === MSIZE, c.name);
  }
});

test('every biped has its own captured walk and run', () => {
  const sets = new Set();
  for (const [id, d] of Object.entries(CHARACTERS)) if (d.rig === 'biped') for (const look of d.looks) {
    const g = styleOf(id, look).gait; sets.add(g);
    assert.ok(BANK.clips[`g_${g}_walk`] && BANK.clips[`g_${g}_run`], `${id}:${look} ${g}`);
  }
  assert.ok(sets.size >= 12);
});

test('gait cycles loop without a seam', () => {
  const a = frameBuf(), b = frameBuf();
  for (const c of Object.values(BANK.clips)) if (c.gait) {
    at(c, 0, a); at(c, c.dur * 0.999, b);
    for (let i = 0; i < 19; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.08, `${c.name} ch ${i}`);
  }
});

test('planted feet hold through a curving walk', () => {
  const a = one('charming'), st = drive(a); st.goal = 1.7; run(1);
  const f = S.driver(a).steps.f[0]; let slip = 0, n = 0, prev = null;
  for (let i = 0; i < 180; i++) {
    st.yaw += 0.6 / 60; S.step(1 / 60); const p = S.at(a, 'foot_l');
    if (f.lock && prev) { slip += Math.hypot(p.x - prev.x, p.z - prev.z) * 60; n++; }
    prev = f.lock ? p : null;
  }
  assert.ok(n > 20 && slip / n < 0.25, `slip ${(slip / n).toFixed(2)} over ${n}`);
});

for (const hz of [30, 60, 144]) test(`starting and stopping read in the body at ${hz} Hz`, () => {
  const a = one('shrek:human'), d = S.driver(a), st = drive(a), dt = 1 / hz;
  const y0 = S.at(a, 'hips').y;
  st.goal = 4.6; run(0.1, dt);
  assert.ok(d.moving > 0.5, 'responds within 100 ms');
  run(0.15, dt); assert.ok(d.P.v[C.bend] > 0.15, 'leans into the start');
  run(1, dt); st.goal = 0;
  let low = 9; for (let i = 0; i < hz * 0.5; i++) { S.step(dt); low = Math.min(low, S.at(a, 'hips').y); }
  assert.ok(low < y0 - 0.02, 'absorbs the stop');
  run(1.5, dt);
  const l = S.at(a, 'foot_l'), r = S.at(a, 'foot_r');
  assert.ok(Math.abs(l.z - r.z) < 0.25 && Math.abs(l.z - a.pos[2]) < 0.25, 'feet settle under the body');
  assert.ok(Math.abs(S.at(a, 'hips').y - y0) < 0.05);
});

test('turning on the spot takes steps', () => {
  const a = one('charming'), d = S.driver(a); run(0.3);
  a.turn(2.2); let steps = 0, was = [false, false], lift = 0;
  for (let i = 0; i < 90; i++) {
    S.step(1 / 60);
    d.steps.f.forEach((f, k) => { const s = f.t >= 0; if (s && !was[k]) steps++; was[k] = s; lift = Math.max(lift, f.my - d.B.ankle.y); });
  }
  assert.ok(steps >= 2 && lift > 0.02, `${steps} steps`);
  assert.ok(Math.abs(d.steps.lag) < 0.05);
});

test('idles shift weight while the feet stay put', () => {
  const a = one('guard'); run(0.5); S.driver(a).nextFidget = 1e9;
  const f0 = S.at(a, 'foot_l'); let lo = 9, hi = -9;
  for (let i = 0; i < 100; i++) { S.step(0.1); const x = S.at(a, 'hips').x; lo = Math.min(lo, x); hi = Math.max(hi, x); }
  assert.ok(hi - lo > 0.01, `sway ${hi - lo}`);
  assert.ok(S.at(a, 'foot_l').distanceTo(f0) < 0.02);
});

test('motion can be baked for crowds and switched off', () => {
  const a = one('guard'), fig = S.fig(a);
  for (const n of ['walk', 'run', 'idle_m1', 'cheer_loop']) {
    const b = S.anim.bake(fig, n, { frames: 8 });
    assert.equal(b.frames.length, 8); assert.ok(b.frames.every(f => f.q.every(Number.isFinite)), n);
  }
  assert.ok(S.anim.clips('g_').length > 20);
  ANIM.on.mocap = false;
  try { const st = drive(a); st.goal = 3; run(0.5); assert.equal(S.driver(a).gait.ca, null); } finally { ANIM.on.mocap = true; }
});
