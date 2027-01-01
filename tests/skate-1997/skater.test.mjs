import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../games/skate-1997/js/world.js';
import { Skater, noInput } from '../../games/skate-1997/js/skater.js';
import { T, F, gravity, ollieSpeed } from '../../games/skate-1997/js/tuning.js';
import { TRICKS, TRICK, pickFlip, pickGrab } from '../../games/skate-1997/js/tricks.js';
import { N_TRICKS } from '../../games/skate-1997/js/rules.js';
import { ChaseCam } from '../../games/skate-1997/js/camera.js';

const dt = T.stepSec;
const inp = o => Object.assign(noInput(), o);
function run(s, sec, f = {}) {
  const ev = [];
  for (let i = 0, n = Math.round(sec / dt); i < n; i++) { s.step(dt, inp(typeof f === 'function' ? f(i, s) : f)); ev.push(...s.events.splice(0)); }
  return ev;
}
const one = (s, o) => run(s, dt, o);
const rolling = (w = new World(), v = 8) => { const s = new Skater(w); s.vz = v; one(s); return s; };

test('every trick fits the wire format and has points', () => {
  assert.ok(TRICKS.length <= N_TRICKS);
  for (const t of TRICKS) assert.ok(t.pts > 0 && TRICK[t.id] === t);
  for (let n = 0; n < 12; n++) for (const [x, y] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) for (const big of [0, 1]) {
    assert.equal(TRICK[pickFlip(x, y, n, big)].kind, 'flip'); assert.equal(TRICK[pickGrab(x, y, n, big)].kind, 'grab');
  }
});

test('pushing responds on the first step and tops out', () => {
  const s = new Skater(new World());
  one(s, { y: 1 }); assert.ok(s.speed > 2);
  run(s, 5, { y: 1 }); assert.ok(Math.abs(s.speed - T.pushTopSpeed) < 0.3);
  run(s, 1.3, { y: -1 }); assert.ok(s.speed < 0.5);
});

test('steering right turns toward -x when facing +z', () => {
  const s = rolling(); run(s, 0.5, { x: 1, y: 1 }); assert.ok(s.x < -0.5 && s.yaw < 0);
});

test('ollie reaches its designed height and a tap is lower', () => {
  assert.ok(Math.abs(ollieSpeed() ** 2 / (2 * gravity()) - T.ollieHeightM) < 1e-9);
  const peak = hold => { const s = rolling(); let m = 0; run(s, 1.2, (i, k) => { m = Math.max(m, k.y); return { jumpP: i === 0, jump: i * dt < hold }; }); return m; };
  assert.ok(Math.abs(peak(1) - T.ollieHeightM) < 0.06);
  assert.ok(peak(0) < T.ollieHeightM * 0.8);
});

function ledge() { const w = new World(); w.box(-5, -20, 5, 0, 3); const s = new Skater(w); s.reset(0, -1, 0); s.vz = 8; while (s.mode === 'ride') one(s); return s; }

test('coyote time: just inside jumps, just outside does not', () => {
  for (const [ms, ok] of [[T.coyoteMs - 25, true], [T.coyoteMs + 25, false]]) {
    const s = ledge(); run(s, ms / 1000);
    assert.equal(one(s, { jumpP: true, jump: true }).some(e => e.type === 'ollie'), ok, `${ms}ms`);
  }
});
test('coyote time is spent by jumping', () => {
  const s = ledge(); one(s, { jumpP: true, jump: true });
  assert.ok(!one(s, { jumpP: true, jump: true }).some(e => e.type === 'ollie'));
});

test('jump buffer: an early press fires on landing, a stale one does not', () => {
  for (const [ms, ok] of [[T.jumpBufferMs - 30, true], [T.jumpBufferMs + 40, false]]) {
    const s = rolling(); one(s, { jumpP: true, jump: true });
    while (!(s.vy < 0 && s.timeToLand() <= ms / 1000)) one(s, { jump: true });
    const ev = run(s, 0.4, i => ({ jumpP: i === 0 }));
    assert.equal(ev.some(e => e.type === 'ollie'), ok, `${ms}ms`);
  }
});
test('clearing input (pause) and bailing drop buffered presses', () => {
  const s = rolling(); one(s, { jumpP: true, jump: true });
  while (!(s.vy < 0 && s.timeToLand() <= 0.05)) one(s, { jump: true });
  one(s, { jumpP: true, manualP: true }); s.clearInput(); assert.equal(s.manualBuf, 0);
  assert.ok(!run(s, 0.3).some(e => e.type === 'ollie'));
  const b = rolling(); b.jumpBuf = b.time; b.bail('wall'); assert.equal(b.jumpBuf, -1);
  assert.ok(!run(b, T.bailSec + 0.2).some(e => e.type === 'ollie')); assert.equal(b.mode, 'ride'); assert.ok(b.mercy > 0);
});

test('every neutral flip from the ground lands cleanly', () => {
  const s = rolling();
  for (let i = 0; i < 8; i++) { s.vz = 8; const ev = run(s, 1, k => ({ flipP: k === 0 })); assert.ok(ev.some(e => e.type === 'land'), 'landed'); assert.ok(!ev.some(e => e.type === 'bail')); }
});

test('combos: grace window, variety over repetition, banking', () => {
  const a = rolling(), b = rolling();
  for (const id of ['kickflip', 'kickflip', 'kickflip']) a.addTrick(id);
  for (const id of ['kickflip', 'indy', 'fifty']) b.addTrick(id);
  assert.ok(b.comboValue > a.comboValue * 2);
  run(b, T.comboGraceSec - 0.05); assert.ok(b.combo.list.length);
  const ev = run(b, 0.1); const bank = ev.find(e => e.type === 'bank');
  assert.ok(bank && bank.value % 10 === 0 && b.score === bank.value);
  a.bail('flip'); assert.equal(a.score, 0); assert.equal(a.combo.list.length, 0);
});

test('grinding snaps on, scores and releases at the end', () => {
  const w = new World(); w.rail([0, 0.5, 5], [0, 0.5, 20]);
  const s = rolling(w); s.x = 0.4;
  const ev = run(s, 4, (i, k) => ({ jumpP: !k.j && k.z > 3.5 && (k.j = true), jump: true }));
  assert.ok(ev.some(e => e.type === 'grind')); assert.ok(s.stats.grindM > 10); assert.equal(s.mode, 'ride');
});

test('linked rails carry a grind around a corner', () => {
  const w = new World(); const r1 = w.rail([0, 0.5, 0], [0, 0.5, 6]), r2 = w.rail([0, 0.5, 6], [2, 0.5, 14]); r1.next = r2; r2.prev = r1;
  const s = rolling(w); s.z = 0; run(s, 1.2, i => ({ jumpP: i === 0, jump: true }));
  assert.equal(s.rail, r2);
});

test('manuals hold a combo open', () => {
  const s = rolling(new World(), 10); one(s, { manualP: true }); assert.equal(s.manual, 1);
  run(s, 1.5); assert.ok(s.combo.list.length === 1);
});

test('a manual pressed just before touchdown starts on landing', () => {
  const land = early => {
    const s = rolling(new World(), 10); one(s, { jumpP: true, jump: true });
    let pressed = false;
    run(s, 1.5, (i, k) => { const go = !pressed && k.mode === 'air' && early(k); if (go) pressed = true; return { jump: true, manualP: go }; });
    assert.ok(pressed); return s.manual;
  };
  assert.equal(land(k => k.vy < 0 && k.y < 0.4), 1);
  assert.equal(land(k => k.vy > 0), 0);
});

test('fizz boost drains and refuses when empty', () => {
  const s = rolling(); s.fizz = 50; run(s, 1, i => ({ boost: true, boostP: i === 0 }));
  assert.ok(s.speed > T.pushTopSpeed + 3 && s.fizz < 25);
  s.fizz = 0; assert.ok(one(s, { boostP: true, boost: true }).some(e => e.type === 'refuse'));
});

test('walls stop the skater; only very fast head-on hits bail', () => {
  const w = new World(); w.box(-10, 5, 10, 8, 5);
  const slow = rolling(w, 8); assert.ok(!run(slow, 1.5).some(e => e.type === 'bail')); assert.ok(slow.z < 5);
  const fast = rolling(w, 16); assert.ok(run(fast, 1).some(e => e.type === 'bail'));
});

test('quarter pipes throw the skater up and back', () => {
  const w = new World(); w.ramp(-5, 10, 5, 13.5, 0, 3, 's', { shape: 'quarter' }); w.box(-5, 13.5, 5, 16, 3);
  const s = rolling(w, 10); const ev = run(s, 4);
  const l = ev.find(e => e.type === 'land'); assert.ok(l && l.airT > 1.2); assert.ok(s.vz < 0);
});

test('skitching follows the car and releases with a boost', () => {
  const s = rolling(); const car = { x: 0, y: 0, z: 4, yaw: 0, speed: 12, hl: 2.3, hw: 0.9 };
  s.startSkitch(car);
  for (let i = 0; i < 240; i++) { car.z += car.speed * dt; s.step(dt, inp()); }
  assert.ok(Math.abs(s.z - (car.z - car.hl - T.skitchGapM)) < 0.01);
  one(s, { actP: true }); assert.equal(s.mode, 'ride'); assert.ok(s.speed > 12);
});

test('same input, same result; feel switches exist', () => {
  const go = () => { const s = rolling(); run(s, 6, i => ({ y: 1, x: Math.sin(i / 50), flipP: i % 100 === 0 })); return [s.x, s.z, s.score]; };
  assert.deepEqual(go(), go());
  for (const k of ['coyote', 'buffer', 'varJump', 'autoGrind', 'hitStop', 'slowMo']) assert.equal(typeof F[k], 'boolean');
});

test('chase camera is frame-rate independent and stays out of walls', () => {
  const at = hz => { const w = new World(), c = new ChaseCam(w), s = rolling(w); c.reset(s); c.update(s, 1 / hz); s.yaw = 1; s.vx = Math.sin(1) * 8; s.vz = Math.cos(1) * 8; for (let i = 0; i < hz / 2; i++) c.update(s, 1 / hz); return c.yaw; };
  assert.ok(Math.abs(at(30) - at(144)) < 0.02);
  const w = new World(); w.box(-5, -4, 5, -2, 10); const c = new ChaseCam(w), s = new Skater(w); c.reset(s); c.update(s, 0.016);
  assert.ok(c.pos.z > -2);
});
