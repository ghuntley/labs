import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { FACE_CHANNELS } from '../../../games/the-matrix/cast/index.js';
import { load } from './harness.mjs';

const settle = (f, s = 1) => { for (let i = 0; i < s * 30; i++) f.update(1 / 30, { dist: 1 }); };

test('fig.shape follows the dressed surface', async () => {
  const cast = await load(2), bare = cast.create('neo:shirtless'), coat = cast.create('neo:coat');
  const a = bare.shape, b = coat.shape;
  assert.equal(a.parts.length, 18);
  for (const p of b.parts) assert.ok(p.radii.every(r => r > 0.005 && r < 0.4) && p.length > 0.02, p.name);
  // a coat adds thickness over the chest
  assert.ok(b.at('chest').point.z > a.at('chest').point.z + 0.005);
  assert.ok(b.distance([0, 1.3, 0.02]) < -0.05 && b.distance([0, 1.3, 0.6]) > 0.3);
  const hit = b.raycast([0, 1.3, 1], [0, 0, -1]);
  assert.ok(hit && hit.point.z > 0.1 && hit.point.z < 0.25 && hit.normal.z > 0.7);
  const p = new THREE.Vector3(0, 1.3, 0.1); assert.ok(b.push(p, 0.03) > 0); assert.ok(Math.abs(b.distance(p) - 0.03) < 0.02);
  // it moves with the bones
  const was = b.at('palmL').point.clone();
  coat.bones.upperArmL.rotation.z = -1.3; coat.update(0.016, { dist: 1 });
  assert.ok(b.at('palmL').point.y < was.y - 0.4);
  // and takes a pose from outside
  const idx = {}, pos = [], q = [];
  b.parts.forEach((pt, i) => { idx[pt.bone] = i; const v = coat.S.jt[coat.K.bi[pt.bone]]; pos.push(v.x * coat.k + 5, v.y * coat.k, v.z * coat.k); q.push(0, 0, 0, 1); });
  b.pose(idx, pos, q); assert.ok(Math.abs(b.at('palmL').point.x - was.x - 5) < 1e-4);
  b.sync(); assert.ok(b.at('palmL').point.y < was.y - 0.4);
  for (const n of ['mouth', 'back', 'shoulderR', 'throat', 'soleL', 'crown']) assert.ok(b.at(n), n);
  bare.dispose(); coat.dispose(); cast.dispose();
});

test('every kind of body has a shape', async () => {
  const cast = await load(1);
  for (const id of ['trinity', 'oracle', 'spoonboy', 'soldier', 'morpheus:captive', 'civilianf:casual']) {
    const f = cast.create(id), s = f.shape;
    assert.ok(s.parts.length >= 17, id);
    for (const [n, m] of Object.entries(s.points)) assert.ok([...m.p, ...m.n].every(Number.isFinite), `${id} ${n}`);
    const c = s.at('crown').point.y; assert.ok(Math.abs(c - f.height) < 0.12 * f.height, `${id} crown ${c}`);
    f.dispose();
  }
  cast.dispose();
});

test('extra expressions and one-sided actions move the face', async () => {
  const cast = await load(2), f = cast.create('neo'), F = f.face, P0 = f.K.face.pos;
  const moved = () => { let l = 0, r = 0; for (let i = 0; i < f.K.face.nskin; i++) { const d = Math.hypot(F.P[i * 3] - F.base[i * 3], F.P[i * 3 + 1] - F.base[i * 3 + 1], F.P[i * 3 + 2] - F.base[i * 3 + 2]); if (P0[i * 3] > 0.02) l += d; else if (P0[i * 3] < -0.02) r += d; } return [l, r]; };
  for (const k of [...FACE_CHANNELS.expressions, ...FACE_CHANNELS.actions]) {
    f.setFace({ [k]: 1, blink: 0 }); settle(f, 0.8);
    const [l, r] = moved(); assert.ok(l + r > 0.01, `${k} does nothing`);
  }
  for (const k of ['browUp', 'smileC', 'lid', 'smile']) {
    f.setFace({ [k + 'L']: 1, blink: 0 }); settle(f, 1.2);
    const [l, r] = moved(); assert.ok(l > r * 5, `${k}L ${l} ${r}`);
  }
  f.setFace({ smile: 1, asym: -0.5, blink: 0 }); settle(f, 1.2);
  const [l, r] = moved(); assert.ok(r > l * 1.3);
  f.dispose(); cast.dispose();
});

test('speech reaches the brows', async () => {
  const cast = await load(2), f = cast.create('morpheus'), F = f.face, P0 = f.K.face.pos;
  f.setFace({ blink: 0 }); settle(f, 0.5);
  let most = 0;
  for (let i = 0; i < 90; i++) {
    f.setMouth(i % 12 < 6 ? 0.9 : 0.05, i % 12 < 6 ? 'A' : 'E'); f.update(1 / 30, { dist: 1 });
    for (let v = 0; v < f.K.face.nskin; v += 3) if (P0[v * 3 + 1] > 0.318 && P0[v * 3 + 2] > 0.09) most = Math.max(most, Math.abs(F.P[v * 3 + 1] - F.base[v * 3 + 1]));
  }
  assert.ok(most > 0.0008, `brows moved ${most}`);
  f.setMouth(0, 'sil'); settle(f, 4); assert.equal(F.sp.on, 0);
  f.dispose(); cast.dispose();
});
