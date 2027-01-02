import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { planOf, handsTaken } from '../../../games/shrek/anim/burden.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { stage } from './real.mjs';

const S = await stage();
const at = (X, b) => X.fig.bones[b].getWorldPosition(new THREE.Vector3());
const run = (sec, ...X) => { for (let t = 0; t < sec; t += 1 / 30) for (const x of X) x.tick(); for (const x of X) x.fig.root.updateMatrixWorld(true); };
const over = (s, f) => { f.a.attach(s.a, { at: [0.3, s.a.h * 0.78, 0], socket: 'shoulder', yaw: 0 }); s.a.pose('carry_shoulder'); };

test('someone slung over a shoulder lies on it and looks back', async () => {
  const s = await S.make('shrek'), f = await S.make('fiona'); run(0.2, s, f); over(s, f); run(1.5, s, f);
  const hip = at(f, 'hips'), sh = at(s, 'armR'), head = at(f, 'head');
  assert.ok(hip.distanceTo(sh) < 0.5 && hip.y > sh.y, 'hips on the right shoulder');
  assert.ok(head.z < sh.z - 0.3 && at(f, 'footL').z > sh.z + 0.2, 'head behind, feet in front');
  assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(f.fig.bones.head.getWorldQuaternion(new THREE.Quaternion())).z < -0.6);
  assert.ok(at(s, 'handR').distanceTo(at(f, 'shinR').lerp(at(f, 'footR'), 0.4)) < 0.4, 'the arm holds the legs');
  assert.ok(at(f, 'eyeL').distanceTo(new THREE.Vector3(...f.a.eye)) < 0.3, 'the camera knows where the face is');
  assert.ok(Math.cos(f.a.yaw) < -0.9); assert.equal(handsTaken(s.a), 2);
  f.a.attach(null); f.a.mode = 'walk'; f.a.place([-1.5, 0, 0]); f.an.reset(); run(0.1, s, f);
  assert.ok(at(f, 'hips').x > -1.45, 'falls from the shoulder'); run(0.6, s, f);
  assert.ok(Math.abs(at(f, 'hips').x + 1.5) < 0.2 && !planOf(f.a) && !handsTaken(s.a));
  f.drop(); s.drop();
});

test('a creature rides under the arm', async () => {
  const s = await S.make('shrek'), d = await S.make('donkey'); run(0.2, s, d);
  d.a.attach(s.a, { at: [-0.35, 1, -0.75], pose: 'ride' }); s.a.pose('carry_walk'); run(1.5, s, d);
  const mid = at(d, 'hips').lerp(at(d, 'chest'), 0.5);
  assert.ok(mid.x > s.an.S.wide && Math.abs(mid.z) < 0.4, String(mid.toArray()));
  assert.ok(at(s, 'handL').distanceTo(mid) < 0.45);
  assert.ok(at(d, 'eyeL').distanceTo(new THREE.Vector3(...d.a.eye)) < 0.35);
  d.a.attach(null); d.drop(); s.drop();
});

test('a body held overhead rests on both hands', async () => {
  const s = await S.make('shrek'), k = await S.make('knight'); run(0.2, s, k);
  k.a.attach(s.a, { at: [0, s.a.h * 0.95, 0.1], yaw: Math.PI / 2, pose: 'hoisted' }); s.a.pose('hold_up'); run(1.5, s, k);
  const hip = at(k, 'hips'), ch = at(k, 'chest2');
  assert.ok(hip.y > s.a.h);
  for (const h of ['handL', 'handR']) {
    const p = at(s, h), q = new THREE.Line3(hip, ch).closestPointToPoint(p, true, new THREE.Vector3());
    assert.ok(p.distanceTo(q) < 0.45, `${h} ${p.distanceTo(q)}`);
  }
  assert.ok(Number.isFinite(k.an.S.P[B.head].x));
  k.a.attach(null); k.drop(); s.drop();
});
