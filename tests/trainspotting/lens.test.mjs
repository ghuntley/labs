import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/trainspotting/js/gfx/three.js';
import { SHOTS, aimFor, across, fitFrame, composeSingle, composeOver, composeGroup, handheld, chooseShot, fovFor, distFor } from '../../games/trainspotting/js/core/lens.js';

const A = 16 / 9;
const seen = (s, p) => { const c = new THREE.PerspectiveCamera(s.fov, A, 0.05, 100); c.position.set(s.pos.x, s.pos.y, s.pos.z); c.lookAt(s.at.x, s.at.y, s.at.z); c.updateMatrixWorld(); return new THREE.Vector3(p.x, p.y, p.z).project(c); };
const open = { aspect: A, room: (b, d) => d, clear: () => 1, floor: () => 0 };
const S = { head: { x: 1, y: 1.65, z: 2 }, face: 0.4, foot: 0, scale: 1 };

test('aiming puts a point where it was asked for', () => {
  const pos = { x: 3, y: 2.2, z: 5 }, p = { x: 0, y: 1.5, z: 0 };
  const q = seen({ pos, at: aimFor(pos, p, 35, A, 0.3, 0.25), fov: 35 }, p);
  assert.ok(Math.abs(q.x - 0.3) < 0.03 && Math.abs(q.y - 0.25) < 0.03, `${q.x} ${q.y}`);
});

test('every kind of single keeps the eyes in frame and leaves room ahead of the face', () => {
  for (const kind of Object.keys(SHOTS)) for (const side of [-0.6, 0.6]) {
    const s = composeSingle(kind, S, open, { side }), q = seen(s, S.head);
    assert.ok(Math.abs(q.x) < 0.6 && Math.abs(q.y) < 0.8 && q.z < 1, `${kind}: ${q.x} ${q.y}`);
    assert.ok(s.fov > 8 && s.fov < 90 && s.pos.y > 0.1, kind);
    if (SHOTS[kind].lead > 0.15) assert.ok(q.x * across(S.face, s.bear) < 0, `${kind} crowds the look`);
  }
});

test('a full shot holds the whole body', () => {
  const s = composeSingle('full', S, open, { side: 0.3 });
  assert.ok(seen(s, { ...S.head, y: 0 }).y > -1 && seen(s, { ...S.head, y: 1.8 }).y < 1);
});

test('crowded by walls, the lens opens to keep the frame', () => {
  const F = fitFrame(0.8, 28, 1.1);
  assert.equal(F.dist, 1.1); assert.ok(Math.abs(F.size - 0.8) < 1e-6);
  assert.ok(Math.abs(distFor(1, fovFor(1, 3)) - 3) < 1e-9);
  // a wall on the asked side sends the camera elsewhere
  const s = composeSingle('mcu', S, { ...open, room: (b, d) => (Math.abs(b - 0.9) < 0.3 ? 0.4 : d) }, { bear: 0.9 });
  assert.ok(Math.abs(s.bear - 0.9) >= 0.3);
});

test('over the shoulder: the near head at one edge, the subject on the other side', () => {
  const from = { x: 0, y: 1.6, z: 0 }, to = { x: 0, y: 1.6, z: 1.6 };
  for (const sgn of [1, -1]) {
    const s = composeOver(to, from, sgn, open), a = seen(s, to), b = seen(s, from);
    assert.ok(a.x * sgn > 0.1 && b.x * sgn < -0.5 && Math.abs(b.x) < 1.4, `${a.x} ${b.x}`);
  }
  assert.equal(composeOver(to, from, 1, { ...open, clear: () => 0.5 }), null);
});

test('a group shot holds everyone', () => {
  const H = [{ x: -1, y: 1.6, z: 0 }, { x: 0.2, y: 1.3, z: 0.5 }, { x: 1.4, y: 1.7, z: -0.3 }];
  for (const k of ['two', 'mid', 'wide']) { const s = composeGroup(k, H, 0.3, open); for (const h of H) { const q = seen(s, h); assert.ok(Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.95, k); } }
});

test('coverage follows feeling and never asks for a partner who is not there', () => {
  assert.equal(chooseShot({ n: 0 }, 'furious').kind, 'tight');
  assert.ok(chooseShot({ n: 0 }, 'panic').handheld > chooseShot({ n: 0 }, 'calm').handheld);
  const kinds = new Set();
  for (let n = 0; n < 16; n++) for (const m of ['calm', 'sad', 'joy', 'grief']) {
    assert.ok(!['ots', 'two'].includes(chooseShot({ n }, m).kind));
    const k = chooseShot({ n }, m, { pair: true, gap: 1.5 }).kind; assert.ok(SHOTS[k]); kinds.add(k);
  }
  assert.ok(kinds.size >= 5);
  for (let t = 0; t < 20; t += 0.37) for (const v of handheld(t, 1)) assert.ok(Math.abs(v) < 0.02);
  assert.deepEqual(handheld(3, 0).map(Math.abs), [0, 0, 0]);
});
