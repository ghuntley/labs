// Bodies struck down fall over, come to rest on the floor and stay out of walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Ragdoll, fallPlan, setFalls, FALLS, P_ } from '../../games/electric-sheep-fps/js/gfx/ragdoll.js';
import { Level } from '../../games/electric-sheep-fps/core/world.js';
import { shared } from '../../games/electric-sheep-fps/core/levels.js';
import { STORY } from '../../games/electric-sheep-fps/core/story.js';
import { T } from '../../games/electric-sheep-fps/core/tuning.js';
import { rng } from '../../games/electric-sheep-fps/core/util.js';

function pack(f) {
  const raw = inflateSync(readFileSync(new URL(`../../games/electric-sheep-fps/assets/${f}`, import.meta.url))), n = raw.readUInt32LE(4);
  return { meta: JSON.parse(raw.subarray(8, 8 + n).toString()), i16: ([o, len]) => Int16Array.from({ length: len }, (_, i) => raw.readInt16LE(8 + n + o + i * 2)) };
}
const A = pack('anim.bin'), NB = A.meta.bones.length;
const Q = Float32Array.from(A.i16(A.meta.q), v => v / 32767), H = Float32Array.from(A.i16(A.meta.h), v => v / 32767 * 4);
const rig = name => ({ bones: A.meta.bones, par: A.meta.par, J: Float32Array.from(pack(`cast/${name}.bin`).meta.J) });
const pose = (c, t = 0) => { const C = A.meta.clips[c], i = C.o + Math.min(C.n - 1, Math.round(t / C.d * (C.n - 1))); return { q: Q.slice(i * NB * 4, (i + 1) * NB * 4), h: H.slice(i * 3, i * 3 + 3) }; };
const blank = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const ROY = rig('roy'), HER = rig('rachael');
const room = (s = 10) => { const L = new Level('t'); L.room(-s, -s, s, s, { h: 3 }); return L; };
const FP = pack('falls.bin');
setFalls({ bones: FP.meta.bones, clips: FP.meta.clips, q: Float32Array.from(FP.i16(FP.meta.q), v => v / 32767), h: Float32Array.from(FP.i16(FP.meta.h), v => v / 32767 * 4) });
const at = (r, i) => [r.x[i * 3], r.x[i * 3 + 1], r.x[i * 3 + 2]];
const fall = (L, o = {}, body = ROY, clip = 'idle') => {
  const x = o.x || 0, z = o.z || 0, yaw = o.yaw || 0, s = o.s || 1;
  const plan = fallPlan(L, x, z, yaw, o.dx ?? 0, o.dz ?? -1, { k: s, seed: o.seed || 1, push: o.push || 1, ...o.plan });
  return new Ragdoll(body, pose(clip, 0.2), { x, y: L.floorAt(x, z), z, yaw, s }, { ...plan, L, ...o.more });
};
const same = (a, b, tol) => {
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.h[i] - b.h[i]) < tol, `hips ${a.h} vs ${b.h}`);
  for (let i = 0; i < NB; i++) { const d = [0, 1, 2, 3].reduce((s, k) => s + a.q[i * 4 + k] * b.q[i * 4 + k], 0); assert.ok(Math.abs(d) > 0.999, A.meta.bones[i]); }
};
const UP = { back: 1, reel: 1, knock: 1, crumple: 1, twist: -1, front: -1, knees: -1 };

test('the falls fit this rig', () => {
  assert.deepEqual(FP.meta.bones, A.meta.bones);
  assert.deepEqual(Object.keys(FALLS.by).sort(), Object.keys(UP).sort());
});

test('the fall starts from the pose the body was in', () => {
  const r = fall(room().build(), { x: 2, z: -1, yaw: 0.7, s: 1.1, plan: { turn: 0.4 } }, ROY, 'run');
  same(r.write(blank()), pose('run', 0.2), 1e-3);
});

test('every fall ends lying on the floor, promptly and without jumps', () => {
  const L = room().build();
  for (const F of FALLS.list) for (const body of [ROY, HER]) for (const clip of ['idle', 'aim', 'run', 'stun']) {
    const r = fall(L, { plan: { style: F.name, mirror: F.mirror, turn: 0.3 } }, body, clip), what = `${F.name}${F.mirror ? ' mirrored' : ''} from ${clip}`;
    assert.ok(r.dur < 1.4, what);
    let prev = Array.from(r.x);
    for (let t = 1 / 60; t < r.end; t += 1 / 60) {
      r.advance(t);
      for (let i = 0; i < 17; i++) { const d = Math.hypot(r.x[i * 3] - prev[i * 3], r.x[i * 3 + 1] - prev[i * 3 + 1], r.x[i * 3 + 2] - prev[i * 3 + 2]); assert.ok(d < 0.3, `${what}: point ${i} jumps ${d} at ${t}`); }
      prev = Array.from(r.x);
    }
    r.advance(r.end + 0.1);
    assert.ok(r.asleep && r.free < 0 && r.landed > 0, what);
    for (const i of [P_.PEL, P_.CHE, P_.TOP, P_.HL, P_.HR, P_.FL, P_.FR]) assert.ok(at(r, i)[1] < 0.35 && at(r, i)[1] > -0.03, `${what}: point ${i} at ${at(r, i)[1]}`);
    assert.ok(r.face([0, 0, 0], true)[1] * UP[F.name] > 0.7, `${what}: the right way up`);
    const out = r.write(blank()); assert.ok([...out.q, ...out.h].every(Number.isFinite));
  }
});

test('the fall suits the blow', () => {
  const L = room().build(), seen = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const p = fallPlan(L, 0, 0, 0, 0, -1, { seed }); seen.add(p.style);
    if (p.fall.kind !== 'knees') assert.ok(p.dz < 0, `${p.style} goes away from the blow`);
    assert.notEqual(p.style, 'knock');
    assert.ok(fallPlan(L, 0, 0, 0, 0, 1, { seed }).dz > 0, 'struck from behind, falls forward');
    assert.equal(fallPlan(L, 0, 0, 0, 0, -1, { seed, push: 2 }).style, 'knock');
  }
  assert.ok(seen.size >= 3, [...seen].join());
});

test('a fall is the same however the frames are cut', () => {
  for (const z of [0, -2.6]) {
    const L = room(3).build(), o = { z, plan: { style: 'back', turn: 0, mirror: false } }, a = fall(L, o), b = fall(L, o);
    for (let i = 1; i <= 90; i++) a.advance(i / 60);
    for (let i = 1; i <= 21; i++) b.advance(i / 14);
    assert.deepEqual([...a.x], [...b.x]);
  }
});

test('a body with its back to a wall falls clear of it', () => {
  const L = room(3).build();
  for (let seed = 1; seed < 12; seed++) {
    const r = fall(L, { z: -2.6, seed }); r.advance(5);
    assert.ok(r.free < 0, r.style);
    for (let i = 0; i < 17; i++) { const [x, , z] = at(r, i); assert.ok(Math.abs(x) < 3 && Math.abs(z) < 3, `point ${i} through the wall`); }
  }
});

test('a body that strikes a wall is handed to physics without a jump', () => {
  const L = room(3).build(), r = fall(L, { z: -2.2, plan: { style: 'back', turn: 0, mirror: false } });
  while (r.free < 0 && r.t < 2) r.track();
  assert.ok(r.free > 0);
  const P = r.pose(r.free), before = { q: Float32Array.from(P.q), h: Float32Array.from(P.h) };
  same(r.write(blank()), before, 1e-3);
  r.advance(6);
  assert.ok(r.asleep);
  for (let i = 0; i < 17; i++) assert.ok(at(r, i)[2] > -3, `point ${i} through the wall`);
  assert.ok(r.height < 0.5, `hips at ${r.height}`);
});

test('on a slope the body lies along the ground', () => {
  const L = new Level('t'); L.stairs(-10, -10, 10, 10, 'z', -3, 3, { h: 4 }); L.build();
  const r = fall(L, { plan: { style: 'back', turn: 0, mirror: false } }); r.advance(3);
  assert.ok(r.free < 0);
  for (const i of [P_.PEL, P_.CHE, P_.FL, P_.FR]) { const [x, y, z] = at(r, i), h = y - L.floorAt(x, z); assert.ok(h > -0.02 && h < 0.35, `point ${i} at ${h}`); }
});

test('bodies come down in every fighting place', () => {
  const seen = new Set(), R = rng(11); let n = 0, high = 0, freed = 0;
  for (const ch of STORY) for (const sc of ch.scenes) {
    const key = sc.level + ':' + sc.variant; if (!ch.n || seen.has(key)) continue; seen.add(key);
    const L = shared(sc.level, sc.variant);
    for (const pts of Object.values(L.zones)) for (const p of pts.slice(0, 3)) {
      const a = R() * 6.28, r = fall(L, { x: p.x, z: p.z, yaw: a, dx: -Math.sin(a), dz: -Math.cos(a), seed: ++n, push: R.range(0.8, 2), plan: { vx: R.range(-2, 2), vz: R.range(-2, 2) } }, n % 2 ? ROY : HER, ['idle', 'run', 'aim'][n % 3]);
      r.advance(6);
      assert.ok(r.sound, key);
      const [x, y, z] = at(r, P_.PEL);
      assert.ok(L.inside(x, z) && y > L.floorAt(x, z) - 0.1, `${key}: hips at ${x},${y},${z}`);
      if (r.height > 0.6) high++;
      if (r.free >= 0) freed++;
    }
  }
  assert.ok(n > 50); assert.ok(high <= n * 0.03, `${high} of ${n} left hanging`);
  assert.ok(freed < n * 0.25, `${freed} of ${n} struck something`);
});

test('a kneeling body falls on from its knees', () => {
  const L = room().build(), r = fall(L, { plan: { kneeling: true } }, HER, 'crouch');
  assert.equal(r.style, 'knees');
  same(r.write(blank()), pose('crouch', 0.2), 1e-3);
  for (let t = 0; t < r.end; t += 1 / 60) { r.advance(t); assert.ok(r.height < 0.65, `rises to ${r.height}`); }
  r.advance(3);
  assert.ok(r.asleep && r.height < 0.3);
});
