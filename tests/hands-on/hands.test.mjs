import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/skyspine/vendor/three.module.min.js';
import { pack, def, G, DT, actor } from './rig.mjs';
import { Arm, CH, DIGITS, digitFK, fkBuf, newPose } from '../../games/hands-on/js/rig.js';
import { fieldFor, frameMatrix, digitClearance, padPoint, LIMITS } from '../../games/hands-on/js/grip.js';
import { POSES, padFingers, stickPoint, trigPoint, FACE_DIRS } from '../../games/hands-on/js/grasps.js';
import { PAD, padSDF, mugSDF, ballSDF, pullSDF } from '../../games/hands-on/js/shapes.js';
import { judgeCatch, OBJECTS } from '../../games/hands-on/js/actor.js';
import { Bot } from '../../games/hands-on/js/bot.js';
import { T, FX } from '../../games/hands-on/js/tuning.js';
import { BODY, TABLE_Y } from '../../games/hands-on/js/layout.js';
import { rng, minJerk, Spring, damp, mulXf, xf } from '../../games/hands-on/js/motion.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

test('the arm is a skinned mesh on a fully jointed skeleton', () => {
  assert.equal(def.digits.length, 5);
  for (const d of DIGITS) for (let j = 0; j < 3; j++) assert.ok(def.bone(d + j), d + j);
  for (const name of ['arm', 'armLo']) {
    const g = pack.geometry(name), w = g.attributes.skinWeight, idx = g.attributes.skinIndex;
    assert.ok(g.attributes.position.count > 1000);
    for (let i = 0; i < w.count; i += 7) {
      const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
      assert.ok(Math.abs(sum - 1) < 0.03, `weights sum ${sum}`);
      assert.ok(idx.getX(i) < def.bones.length);
    }
  }
});

test('curling a finger folds it toward the palm', () => {
  const fk = fkBuf();
  const flat = digitFK(def, 2, POSES.flat, fk.pos, fk.quat)[3].clone();
  const fist = digitFK(def, 2, POSES.fist, fk.pos, fk.quat)[3].clone();
  assert.ok(flat.z < -0.15 && fist.z > flat.z + 0.06);
});

test('two-bone IK keeps the wrist on target and bone lengths fixed', () => {
  for (const side of [1, -1]) {
    const arm = new Arm(def, new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), side);
    for (const p of [[0.15, 0.77, -0.22], [0.05, 0.95, -0.35], [0.3, 1.1, -0.3], [0.1, 0.9, -0.9]]) {
      arm.setShoulder(V(BODY.shoulder[0] * side, BODY.shoulder[1], BODY.shoulder[2]));
      arm.setHand(V(p[0] * side, p[1], p[2]), new THREE.Quaternion());
      arm.update();
      assert.ok(arm.wrist.distanceTo(V(...p)) < 1e-9);
      assert.ok(Math.abs(arm.shoulder.distanceTo(arm.elbow) - def.upperLen) < 1e-6);
      assert.ok(Math.abs(arm.elbow.distanceTo(arm.wrist) - def.foreLen) < 1e-6);
      for (const b of arm.bones) assert.ok(b.matrix.elements.every(Number.isFinite));
    }
  }
});

test('fingers conform to each object without sinking through it', () => {
  for (const [name, sdf] of [['pad', padSDF], ['mug', mugSDF], ['ball', ballSDF], ['pull', pullSDF]]) {
    const g = G[name], field = fieldFor(sdf, frameMatrix(g.frame));
    let touching = 0;
    for (let d = 0; d < 5; d++) {
      const c = digitClearance(def, d, g.pose, field);
      assert.ok(c > -0.005, `${name} digit ${d} sinks ${c}`);
      if (c < 0.006) touching++;
      for (let k = 0; k < CH; k++) {
        const v = g.pose[d * CH + k], [lo, hi] = LIMITS[d][k];
        assert.ok(v > lo - 0.2 && v < hi + 0.2, `${name} digit ${d} channel ${k} = ${v}`);
      }
    }
    assert.ok(touching >= 3, `${name}: only ${touching} digits touch`);
    for (const err of Object.values(g.err)) assert.ok(err < 0.005);
  }
});

test('thumb follows the stick and face buttons, index follows the trigger', () => {
  const m = frameMatrix(G.pad.frame), out = newPose();
  const at = d => padPoint(def, d, out).applyMatrix4(m);
  for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, -0.6], [-0.3, 0.9]]) {
    padFingers(G.pad, out, x, y, 0);
    assert.ok(at(0).distanceTo(stickPoint(x, y)) < 0.008, `stick ${x},${y}`);
  }
  for (const t of [0, 0.25, 0.5, 1]) {
    padFingers(G.pad, out, 0, 0, t);
    assert.ok(at(1).distanceTo(trigPoint(t)) < 0.008, `trigger ${t}`);
  }
  FACE_DIRS.forEach(([dx, dz], i) => {
    padFingers(G.pad, out, 0, 0, 0, i, 1, 1);
    const b = V(PAD.face[0] + dx * PAD.faceGap, PAD.face[1] + 0.002, PAD.face[2] + dz * PAD.faceGap);
    assert.ok(at(0).distanceTo(b) < 0.01, `button ${i}`);
  });
});

test('both hands pick up the controller, work it and put it back', () => {
  const a = actor();
  assert.ok(a.use('pad'));
  a.run(DT * 3);
  assert.ok(a.R.moving, 'the reach starts at once');
  // fingers pre-shape before contact
  const before = a.R.pose.slice();
  a.run(0.3);
  assert.ok(a.R.pose.some((v, i) => Math.abs(v - before[i]) > 0.05));
  assert.equal(a.saw('grab').length, 0);
  assert.ok(a.until(x => x.ready, 3));
  assert.ok(a.padProp.xf.pos.y > TABLE_Y + 0.15);
  assert.equal(a.drone.state, 'flying');
  for (const [h, g] of [[a.R, a.gripR], [a.L, a.gripL]]) assert.ok(h.base.pos.distanceTo(mulXf(xf(), a.padProp.xf, g).pos) < 1e-6);
  const rest = a.R.pose.slice();
  Object.assign(a.input, { rx: 1, rt: 1 });
  a.run(0.4);
  assert.ok(a.pad.rx > 0.95 && a.pad.rt === 1);
  assert.notDeepEqual([...a.R.pose.slice(0, 10)], [...rest.slice(0, 10)]);
  assert.equal(a.saw('trigger').length, 1);
  assert.ok(a.primary());
  a.run(0.5);
  assert.equal(a.saw('button')[0].id, 2);
  assert.equal(a.saw('flip').length, 1);
  assert.ok(a.putDown());
  assert.ok(a.until(x => !x.task, 4));
  assert.ok(a.padProp.base.pos.distanceTo(a.padProp.home.pos) < 1e-9);
  assert.ok(a.until(x => x.drone.state === 'docked', 6));
});

test('the mug empties sip by sip, refuses when dry and refills on the table', () => {
  const a = actor().hold('mug');
  for (let i = 0; i < T.sipsPerMug; i++) { a.primary(); a.run(0.1); a.until(x => x.ready); }
  assert.equal(a.coffee, 0);
  a.primary(); a.run(0.6);
  assert.equal(a.saw('refuse')[0].why, 'empty');
  a.putDown(); a.until(x => !x.task);
  a.run(T.refillSec + 0.1);
  assert.equal(a.coffee, T.sipsPerMug);
});

test('drawer and lamp toggle', () => {
  const a = actor();
  a.use('drawer'); a.until(x => !x.task);
  assert.ok(a.drawerOpen && a.drawer === 1);
  a.use('drawer'); a.until(x => !x.task);
  assert.ok(!a.drawerOpen && a.drawer === 0);
  a.use('lamp'); a.until(x => !x.task);
  assert.ok(a.lampOn && a.lamp === 1);
  a.use('lamp'); a.until(x => !x.task);
  assert.ok(!a.lampOn && a.lamp === 0);
});

test('catch timing windows hold just inside and just outside', () => {
  const e = 0.001;
  assert.equal(judgeCatch(0), 'perfect');
  assert.equal(judgeCatch(T.catchPerfectSec - e), 'perfect');
  assert.equal(judgeCatch(-T.catchPerfectSec + e), 'perfect');
  assert.equal(judgeCatch(T.catchPerfectSec + e), 'good');
  assert.equal(judgeCatch(T.catchWindowSec - e), 'good');
  assert.equal(judgeCatch(T.catchWindowSec + e), null);
  assert.equal(judgeCatch(-T.catchLateSec + e), 'good');
  assert.equal(judgeCatch(-T.catchLateSec - e), null);
});

function tossAndPress(a, ...leads) {
  a.log.length = 0;
  a.primary();
  assert.ok(a.until(x => x.ballState === 'air', 2));
  for (const lead of leads) { a.until(x => x.tossHit - x.tossT <= lead, 3); a.primary(); }
  a.until(x => x.ready || !x.task, 8);
  return a.saw('catch')[0]?.grade ?? (a.saw('miss').length ? 'miss' : 'none');
}

test('tossing and catching: perfect, good, late, early and missed', () => {
  const a = actor().hold('ball');
  assert.equal(tossAndPress(a, 0.02), 'perfect');
  assert.equal(tossAndPress(a, T.catchWindowSec - 0.03), 'good');
  assert.equal(tossAndPress(a, -T.catchLateSec + 0.02), 'good');
  assert.equal(a.streak, 3);
  assert.equal(tossAndPress(a, T.catchWindowSec + 0.1, 0.02), 'good', 'mashing never earns a perfect');
  assert.equal(a.saw('early').length, 1);
  assert.equal(tossAndPress(a), 'miss');
  assert.equal(a.streak, 0);
  assert.equal(a.ballState, 'rest');
  assert.ok(a.ball.base.pos.distanceTo(a.ball.home.pos) < 1e-9);
});

test('automatic catching needs no second press', () => {
  const a = actor().hold('ball'); a.assist = true;
  assert.equal(tossAndPress(a), 'good');
});

test('inputs given mid-motion are buffered', () => {
  const a = actor();
  a.use('mug'); a.run(0.3);
  assert.ok(a.primary());
  assert.ok(a.until(x => x.phase === 'sip', 3), 'a press during pickup carries into the hold');
  a.until(x => x.ready);
  a.primary(); a.until(x => x.phase === 'sip' && x.coffee === T.sipsPerMug - 2, 3);
  // too early to buffer
  a.primary(); a.run(0.05); a.until(x => x.ready); a.run(0.05);
  assert.equal(a.phase, 'hold');
  // switching objects puts the first one down
  a.use('ball');
  assert.ok(a.until(x => x.holding === 'ball' && x.ready, 6));
  assert.ok(a.mug.base.pos.distanceTo(a.mug.home.pos) < 1e-9);
  a.clearInput();
  assert.equal(a.use('kettle'), false);
  const b = actor();
  assert.equal(b.primary(), false); assert.equal(b.putDown(), false); assert.equal(b.press(1), false);
});

test('a buffered press inside the window chains into another toss', () => {
  const a = actor().hold('ball'); a.assist = true;
  a.primary();
  a.until(x => x.saw('catch').length, 3);
  a.primary();
  assert.ok(a.until(x => x.saw('toss').length === 2, 2));
  a.until(x => x.saw('catch').length === 2, 3);
  assert.equal(a.streak, 2);
});

test('no pops: hands move continuously through every interaction', () => {
  const a = actor(); a.pov = true;
  const plan = [{ obj: 'pad', sec: 4 }, { obj: 'mug', count: 1 }, { obj: 'ball', count: 2 }, { obj: 'drawer', count: 2 }, { obj: 'lamp', count: 2 }, { obj: 'wave' }, { obj: 'cheer' }];
  const bot = new Bot(a, { plan, rand: rng(2), gap: [0.1, 0.2], delay: 0 });
  const prev = [a.R, a.L].map(h => ({ p: h.out.pos.clone(), q: h.out.quat.clone(), f: h.shown.slice() }));
  const seen = new Set();
  for (let i = 0; i < 40 / DT && bot.i < plan.length; i++) {
    bot.update(DT); a.update(DT);
    for (const e of a.events) { bot.onEvent(e); if (e.type === 'start') seen.add(e.obj); }
    a.events.length = 0;
    [a.R, a.L].forEach((h, k) => {
      const P = prev[k], where = `${a.current}:${a.phase}`;
      assert.ok(P.p.distanceTo(h.out.pos) / DT < 2.5, `position jump in ${where}`);
      assert.ok(P.q.angleTo(h.out.quat) / DT < 20, `rotation jump in ${where}`);
      for (let j = 0; j < P.f.length; j++) assert.ok(Math.abs(P.f[j] - h.shown[j]) / DT < 20, `finger jump in ${where}`);
      assert.ok(h.out.pos.y > TABLE_Y - 0.01, `hand under the table in ${where}`);
      P.p.copy(h.out.pos); P.q.copy(h.out.quat); P.f.set(h.shown);
    });
  }
  for (const o of [...OBJECTS, 'wave', 'cheer']) assert.ok(seen.has(o), o);
});

test('idle hands breathe and fidget, and an action interrupts cleanly', () => {
  const a = actor(); a.noFidget = false;
  const p = a.R.out.pos.clone(); a.run(1);
  assert.ok(p.distanceTo(a.R.out.pos) > 1e-4);
  assert.ok(a.until(x => x.fid, T.fidgetAfterSec + 1));
  a.run(0.5);
  a.use('pad');
  assert.ok(a.until(x => x.ready, 3));
  assert.equal(a.fid, null);
});

test('feel layers can be switched off', () => {
  const saved = { ...FX };
  for (const k in FX) FX[k] = false;
  try {
    const a = actor(); const p = a.R.out.pos.clone(); a.run(1);
    assert.equal(p.distanceTo(a.R.out.pos), 0);
    a.hold('mug');
    assert.equal(a.mug.off.v.length(), 0);
  } finally { Object.assign(FX, saved); }
});

test('motion helpers are frame-rate independent', () => {
  assert.equal(minJerk(0), 0); assert.equal(minJerk(1), 1); assert.ok(Math.abs(minJerk(0.5) - 0.5) < 1e-9);
  const run = hz => { let v = 0; const s = new Spring(T.holdSpringHz, T.holdDamping); s.v = 1; for (let i = 0; i < hz / 2; i++) { v = damp(v, 1, 5, 1 / hz); s.step(1 / hz); } return [v, s.x]; };
  const [a, b] = [run(60), run(144)];
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 0.005);
});
