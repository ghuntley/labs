// Blending, weight and planted feet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCast, spawn, play, finite } from '../beasts/harness.mjs';
import { MT } from '../../../games/shrek-the-third/motion/tuning.js';
import { C } from '../../../games/shrek-the-third/beasts/rt/pose.js';

const K = await makeCast(0), dt = 1 / 60;
const toggle = on => { MT.on.blend = MT.on.plant = on; };

// Distance the feet travel while on the floor, and the sharpest change in hand speed.
function measure(id, T, script, o) {
  const s = spawn(K, id, o); s.step(0.5, dt);
  const rest = s.f.S.rest[s.f.S.i('footL')].y + 0.012 * s.f.height, hand = s.f.S.wp[s.f.S.i('handR')];
  const prev = [s.at('footL'), s.at('footR')]; let slide = 0, jerk = 0, pv = 0, ph = hand.clone(), n = 0;
  for (let t = 0; t < T; t += dt, n++) {
    script(s, t, n); s.step(dt, dt);
    ['footL', 'footR'].forEach((b, i) => { const p = s.at(b); if (p.y < rest && prev[i].y < rest) slide += Math.hypot(p.x - prev[i].x, p.z - prev[i].z); prev[i] = p; });
    const v = hand.distanceTo(ph); if (n > 1) jerk = Math.max(jerk, Math.abs(v - pv)); pv = v; ph = hand.clone();
  }
  assert.ok(finite(s.f) && !s.f.moOff);
  return { slide, jerk, s };
}
const both = (...a) => { toggle(false); const x = measure(...a); toggle(true); return [x, measure(...a)]; };
const go = (v, end) => (s, t) => { const d = (t > 0.2 && t < end ? v : 0) - s.a.speed; s.a.speed += Math.sign(d) * Math.min(Math.abs(d), 40 * dt); s.a.pos[2] += s.a.speed * dt; };

test('feet stay planted through starts, stops, turns and changes of stance', () => {
  for (const [name, T, f, k] of [
    ['run', 2.2, go(5, 1.2), 0.4],
    ['walk', 2.6, go(1.8, 1.6), 0.7],
    ['turn', 1.8, (s, t) => { if (t > 0.2 && s.a.yaw < 2.5) s.a.yaw += 7 * dt; }, 0.5],
    ['stance', 2.4, (s, t) => { s.a.base = t < 0.3 ? 'idle' : t < 1.3 ? 'fight_idle' : 'idle'; }, 0.3],
  ]) {
    const [a, b] = both('artie', T, f);
    assert.ok(b.slide < a.slide * k, `${name}: ${b.slide.toFixed(2)} m against ${a.slide.toFixed(2)} m`);
    // and end up under the body
    for (const n of ['footL', 'footR']) { const p = b.s.f.S.wp[b.s.f.S.i(n)]; assert.ok(Math.hypot(p.x, p.z) < b.s.f.rig.L * 0.7, `${name}: ${n} left behind`); }
  }
});

test('interrupted clips blend without a pop', () => {
  const [a, b] = both('fiona', 2, (s, t, n) => { if (n === 10) play(s.a, 'wave'); if (n === 40) play(s.a, 'shrug'); if (n === 70) s.a.act = null; });
  assert.ok(b.jerk < a.jerk * 0.8, `${b.jerk} against ${a.jerk}`);
});

test('a blend arrives at the new pose', () => {
  const at = on => { toggle(on); const s = spawn(K, 'townsman'); s.step(0.5); s.a.base = 'hands_up'; s.step(1); return s.f.P[C.ayL]; };
  assert.ok(Math.abs(at(false) - at(true)) < 0.02);
});

test('stopping carries weight and settles', () => {
  toggle(true); const s = spawn(K, 'shrek', { speed: 5 });
  for (let i = 0; i < 60; i++) { s.a.pos[2] += 5 * dt; s.step(dt, dt); }
  s.a.speed = 0; let low = 0; for (let i = 0; i < 30; i++) { s.step(dt, dt); low = Math.min(low, s.f.mo.bl.dip); }
  assert.ok(low < -0.02, 'the body dips'); s.step(2, dt); assert.ok(Math.abs(s.f.mo.bl.dip) < 0.005 && Math.abs(s.f.mo.bl.lean) < 0.005);
});

test('treadmills, teleports and coarse steps are safe', () => {
  toggle(true); const s = spawn(K, 'townsman', { speed: 3 }); s.step(1);
  assert.ok(Math.abs(s.f.P[C.fzL]) < 1.2, 'a treadmill keeps stepping in place');
  s.a.pos[0] += 30; s.step(); s.f.teleport(); s.step();
  for (let i = 0; i < 40; i++) { s.a.speed = i % 10 < 5 ? 4 : 0; s.a.pos[2] += s.a.speed * 0.1; s.a.yaw += 0.4; if (i % 7 === 0) play(s.a, ['jab', 'wave', 'knockdown', 'get_up', 'kick', 'roll'][(i / 7) % 6]); s.a.base = i % 12 < 6 ? 'idle' : 'fight_idle'; s.step(0.1, 0.1); assert.ok(finite(s.f) && !s.f.moOff); }
});
