import test from 'node:test';
import assert from 'node:assert/strict';
import { stage, slab, THREE, figure } from './rig.mjs';
import { SCENES, play } from './scenes.mjs';
import { mod } from '../harness.mjs';

const { PAIRS } = await mod('cast/move/pairs.js');
const { surface, spot } = await mod('cast/move/body.js');
const { palmAt, toWorld } = await mod('cast/move/ik.js');
const { M } = await mod('cast/move/tuning.js');
const palm = (f, s) => toWorld(f, palmAt(f, s));
const held = f => ['L', 'R'].flatMap(s => [f.touching[s], f.touching['p' + s]]).filter(h => h?.w > 0);

test('a hand finds each part of another body', async () => {
  const S = await stage({ me: ['renton', [0, 0, 0]], cast: { b: ['tommy', [0, 0.6, Math.PI]] } }), A = S.d.me, B = S.d.who('b'), f = S.f('me'), o = S.f('b');
  for (const part of ['shoulderL', 'chest', 'face', 'cheekL', 'armL', 'handL', 'waist', 'head']) {
    A.touch('R', { on: B, part }); S.step(0.8);
    assert.ok(f.touching.R.gap < 0.03, `${part}: ${(f.touching.R.gap * 100).toFixed(1)} cm short`);
    const d = surface(o).distance(palm(f, 'R'));
    assert.ok(d > -0.07 && d < 0.1, `${part}: palm ${d.toFixed(3)} from the body`);
  }
  A.touch('R', null); S.step(0.6);
  assert.equal(f.touching.R.w, 0);
  assert.ok(palm(f, 'R').y < 1.05, 'the hand comes down again');
});

test('hands meet points in the world and props', async () => {
  const S = await stage({ me: ['renton', [0, 0, 0]] }), A = S.d.me, f = S.f('me');
  for (const p of [[-0.2, 1.2, 0.4], [-0.1, 0.9, 0.45], [-0.15, 0.5, 0.5], [-0.5, 1.3, 0.2]]) {
    A.touch('R', p); S.step(1);
    assert.ok(palm(f, 'R').distanceTo(new THREE.Vector3(...p)) < 0.04, `${p}: ${palm(f, 'R').distanceTo(new THREE.Vector3(...p))}`);
  }
  const P = S.d.prop('pint', [0.1, 0, 0.45, 0], { y: 1 }); S.step(0.1);
  A.touch('R', null); A.touch('L', { prop: P }); S.step(1);
  const q = palm(f, 'L'); assert.ok(Math.hypot(q.x - 0.1, q.z - 0.45) < 0.07 && q.y > 1 && q.y < 1.15, q.toArray().join());
  // out of reach, the hand stays down
  A.touch('L', [0, 1, 5]); S.step(0.6); assert.equal(f.touching.L.w, 0);
});

for (const kind of 'embrace hold restrain drag carry handshake headlock grapple armround lean'.split(' ')) assert.ok(PAIRS[kind], kind);

for (const name in SCENES) test(`${name}: hands land and bodies stay apart`, async () => {
  const { S, A, fa, fb } = await play(name);
  for (const f of [fa, fb]) {
    assert.ok(f.bones.every(b => Number.isFinite(b.matrixWorld.elements[12] + b.matrixWorld.elements[13])), 'finite');
    for (const h of held(f)) assert.ok(h.gap < 0.06, `hand ${(h.gap * 100).toFixed(1)} cm short`);
  }
  if (A.paired) {
    assert.ok(held(fa).length + held(fb).length > 0);
    for (const b of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']) {
      const d = surface(fb).distance(fa.bonePos(b), ['torso', 'head']);
      assert.ok(d > 0.06, `${b} is ${d.toFixed(2)} m from the other body`);
    }
    A.pair(null); S.step(0.8);
    assert.equal(fa.touching.pair, null); assert.equal(fb.body.position.length(), 0);
  }
});

test('a handshake joins right hands', async () => {
  const { fa, fb } = await play('handshake');
  assert.ok(palm(fa, 'R').distanceTo(palm(fb, 'R')) < 0.06);
});

test('seatY sets the height of the hips', async () => {
  for (const y of [0.35, 0.46, 0.75]) {
    const S = await stage({ me: ['renton', [0, 0, 0], 'sit', { seatY: y }] }); S.step(0.5);
    const f = S.f('me'), h = f.bonePos('hips').y - M.seatUnderM;
    assert.ok(Math.abs(h - y) < 0.03, `${h} on a seat at ${y}`);
    assert.ok(f.bonePos('footL').y > 0.05, 'feet above the floor');
  }
  const S = await stage({ me: ['renton', [0, 0, 0], 'lie', { seatY: 0.5 }] }); S.step(0.5);
  assert.ok(Math.abs(S.f('me').bonePos('hips').y - 0.62) < 0.05);
});

test('seats and beds are found by themselves', async () => {
  const was = M.autoSeat; M.autoSeat = true;
  try {
    let S = await stage({ me: ['renton', [0, 0, 0], 'sit'], tris: Float32Array.from([...slab(0, 0, 0, 6, 6), ...slab(0, 0.36, 0, 0.5, 0.5)]) }); S.step(0.5);
    assert.ok(Math.abs(S.f('me').bonePos('hips').y - M.seatUnderM - 0.36) < 0.03);
    S = await stage({ me: ['renton', [0, 0, 0], 'lie'], tris: Float32Array.from(slab(0, 0.17, 0, 1, 2)) }); S.step(0.5);
    assert.ok(Math.abs(S.f('me').bonePos('hips').y - 0.29) < 0.04);
    S = await stage({ me: ['renton', [0, 0, 0], 'sit'], tris: Float32Array.from(slab(0, 0, 0, 6, 6)) }); S.step(0.5);
    assert.equal(S.f('me').touching.seat, 0);
  } finally { M.autoSeat = was; }
});

test('bodies have a surface even without a measured one', async () => {
  const f = await figure('renton'); f.update(0.1);
  const real = spot(f, 'chest').point.clone(); f.shape = null;
  assert.ok(spot(f, 'chest').point.distanceTo(real) < 0.08);
  assert.ok(surface(f).distance(f.bonePos('chest')) < 0);
});

test('figures driven without a person are untouched', async () => {
  const f = await figure('man'); f.move(0); f.speed = 1.3;
  for (let i = 0; i < 10; i++) f.update(0.05);
  f.play('talk', 0); f.t = 0; f.update(0.1);
  assert.equal(f.touching, undefined);
});
