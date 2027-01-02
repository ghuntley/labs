// node --test tests/dark-city/perform/contact.test.mjs
// Gaps and penetration between bodies and what they touch, in metres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, THREE } from './harness.mjs';
import { measure } from './measure.mjs';
import { TUNE } from '../../../games/dark-city/js/perform/tuning.js';
import { World, solid } from '../../../games/dark-city/js/core/world.js';

const H = await harness();
const FLOOR = [20, 0.1, 20, 0, -0.05, 0];
const chair = (h, d = 0.44, z = 0) => [[0.46, 0.05, d, 0, h - 0.025, z], [0.46, 0.45, 0.04, 0, h + 0.22, z - d / 2 - 0.02]];
const table = (h, edge, d = 0.8) => [[1.2, 0.04, d, 0, h - 0.02, edge + d / 2]];
const finite = (f, what) => { for (const b of f.bones) assert.ok(b.quaternion.toArray().every(Number.isFinite) && b.position.toArray().every(Number.isFinite), `${what}: ${b.name}`); };
const look = (r) => measure(r.fig, H.perform.surfaces().patch(r.a.p[0], r.a.p[1] + 0.8, r.a.p[2], 1.3, 1.5, 1.3));
const without = async fn => { TUNE.autoFit = 0; TUNE.footLock = 0; try { return await fn(); } finally { TUNE.autoFit = 1; TUNE.footLock = 1; } };
const one = async (boxes, id, s, fn, at = [0, 0, 0]) => { const W = await H.set([FLOOR, ...boxes]); const r = await W.put(id, at, 0, s); W.step(0.6); finite(r.fig, id); try { return await fn(r, W); } finally { W.done(); } };

test('sitters meet seats of any usual height with their feet on the floor', async () => {
  for (const h of [0.36, 0.45, 0.55, 0.62]) for (const id of ['john', 'emma']) {
    await one(chair(h), id, { pose: 'sit' }, r => {
      const m = look(r);
      assert.ok(Math.abs(m.seat) < 0.05, `${id} on ${h}: seat gap ${m.seat}`);
      for (const g of m.feet) assert.ok(g > -0.04 && g < (h > 0.6 ? 0.2 : 0.1), `${id} on ${h}: foot gap ${g}`);
    });
  }
  const before = await without(() => one(chair(0.6), 'john', { pose: 'sit' }, r => look(r).seat));
  assert.ok(before < -0.1, 'the measure sees a body sunk into its seat');
});

test('hands rest on the table before a sitter', async () => {
  for (const [id, h, edge] of [['john', 0.76, 0.3], ['emma', 0.76, 0.3], ['bumstead', 0.76, 0.42], ['jane', 0.78, 0.25], ['cop', 0.82, 0.32]]) {
    await one([...chair(0.46), ...table(h, edge)], id, { pose: 'sitTable' }, r => {
      for (const b of ['handL', 'handR']) { const p = r.fig.bone(b); assert.ok(p.y - h > -0.005 && p.y - h < 0.05 && p.z > edge, `${id} ${b} ${(p.y - h).toFixed(3)} over, ${(p.z - edge).toFixed(2)} in`); }
      // a gesture lifts off the table and comes back to it
      r.base.gest = 'offer'; H.run(r.fig, { ...r.s, gest: 'offer' }, 0.6);
      assert.ok(r.fig.bone('handR').y > h + 0.03, 'gestures above the table');
    });
  }
  await one([...chair(0.45), ...table(0.92, 0.33)], 'clerk', { pose: 'sitSlump' }, r => {
    for (const b of ['handL', 'handR']) assert.ok(r.fig.bone(b).y > 0.9, 'arms over a high counter');
    assert.ok(r.fig.bone('head').y > 0.98, 'head over it too');
  });
});

test('workers work on the bench and leaners lean on the rail and the wall', async () => {
  await one(table(0.92, 0.25), 'stranger', { pose: 'work' }, (r, W) => {
    let sum = 0; for (let i = 0; i < 20; i++) { W.step(0.2); for (const b of ['handL', 'handR']) { const y = r.fig.bone(b).y - 0.92; assert.ok(y > 0, `hand ${y} into the bench`); sum += y / 40; } }
    assert.ok(sum < 0.2, `hands ${sum} over the bench`);
  });
  await one([[2, 0.05, 0.08, 0, 1.05, 0.57]], 'anna', { pose: 'leanRail' }, r => {
    assert.ok(Math.abs(r.fig.bone('hips').z - 0.15) < 0.05, 'steps up to the rail');
    for (const b of ['handL', 'handR']) { const p = r.fig.bone(b); assert.ok(p.y > 1.06 && p.y < 1.2 && p.z > 0.5, `${b} at ${p.toArray()}`); }
  });
  await one([[3, 3, 0.2, 0, 1.5, -0.5]], 'may', { pose: 'leanWall' }, r => {
    r.fig.proxy.space = 'world'; const z = r.fig.proxy.at('back').z; assert.ok(z > -0.46 && z < -0.28, `back at ${z}`);
  });
});

test('the lying lie on what is under them', async () => {
  await one([[1, 0.2, 2.2, 0, 0.1, 0]], 'john', { pose: 'lie' }, r => { const m = look(r); assert.ok(Math.abs(m.rest) < 0.06, `rest ${m.rest}`); });
});

test('staging can turn fitting off or overrule part of it', async () => {
  const boxes = [...chair(0.6), ...table(0.85, 0.3)];
  await one(boxes, 'john', { pose: 'sitTable', touch: 'off' }, r => assert.ok(r.fig.bone('hips').y < 0.6));
  await one(boxes, 'john', { pose: 'sitTable', touch: { R: [-0.3, 1.3, 0.3] } }, r => {
    assert.ok(r.fig.bone('handR').distanceTo(new THREE.Vector3(-0.3, 1.3, 0.3)) < 0.05); assert.ok(Math.abs(r.fig.bone('handL').y - 0.86) < 0.05);
  });
});

test('acts find what they are done to', async () => {
  await one([[3, 3, 0.2, 0, 1.5, 0.75]], 'john', {}, (r, W) => {
    r.fig.act('knock'); W.step(0.5); let z = 0; for (let i = 0; i < 15; i++) { W.step(1 / 30); z = Math.max(z, r.fig.bone('handR').z); } assert.ok(z > 0.53 && z < 0.67, `knocked at ${z}`);
  });
  await one(table(0.8, 0.3), 'bumstead', {}, (r, W) => {
    r.fig.act('smash'); W.step(0.6); const y = r.fig.bone('handR').y; assert.ok(Math.abs(y - 0.83) < 0.07, `pounded at ${y}`);
  });
  await one([], 'john', {}, (r, W) => {
    r.fig.act('reach', { at: [0, 0.05, 0.6] }); W.step(0.85); assert.equal(r.fig.acting.name, 'pickUp'); assert.ok(r.fig.bone('handR').y < 0.35);
  });
  await one([], 'john', {}, (r, W) => {
    r.fig.act('reach', { at: [0, 1.2, 0.85] }); W.step(0.7); const d = r.fig.bone('handR').distanceTo(new THREE.Vector3(0, 1.2, 0.85)); assert.ok(d < 0.12, `stepped in, ${d} short`);
  });
});

test('partners hold each other', async () => {
  const W = await H.set([FLOOR]);
  const a = await W.put('john', [0, 0, 0], 0, { pose: 'embrace' }), b = await W.put('emma', [0, 0, 0.45], Math.PI, { pose: 'embrace' });
  W.step(1); finite(a.fig, 'embrace');
  for (const [x, y] of [[a, b], [b, a]]) for (const h of ['handL', 'handR']) { y.fig.proxy.space = 'world'; const d = y.fig.proxy.distance(x.fig.bone(h), 'torso'); assert.ok(d > -0.03 && d < 0.08, `${x.a.id} ${h} ${d}`); }
  W.done();
  const X = await H.set([FLOOR]);
  const c = await X.put('stranger', [0, 0, 0], 0, { pose: 'carryBody' }), d = await X.put('man', [0, 0, 0], 0, { pose: 'carried' });
  X.step(1); finite(c.fig, 'carry');
  for (const h of ['handL', 'handR']) { d.fig.proxy.space = 'world'; const g = d.fig.proxy.distance(c.fig.bone(h)); assert.ok(g < 0.1, `carrier ${h} ${g}`); }
  X.done();
});

test('planted feet hold their ground', async () => {
  const slide = async () => {
    const f = await H.make('emma'); f.directed = true; const dt = 1 / 60, ank = f.rest[f.B.footL].y * f.scale; let prev = null, sum = 0, n = 0;
    for (let i = 0; i < 240; i++) {
      f.root.position.z += 2.3 * dt; f.root.rotation.y = 0; f.update(dt, { speed: 2.3, gait: 'walk' });
      const p = f.bone('footL'); if (i > 60 && prev && p.y < ank + 0.006) { sum += Math.hypot(p.x - prev.x, p.z - prev.z) / dt; n++; } prev = p;
    }
    f.dispose(); return sum / n;
  };
  const off = await without(slide), on = await slide();
  assert.ok(on < off * 0.6 && on < 0.15, `slide ${on} against ${off}`);
});

test('turning on the spot, the feet step round', async () => {
  const W = await H.set([FLOOR]), r = await W.put('john'); W.step(0.5);
  const p0 = r.fig.bone('footL'); let lifted = 0, held = 0;
  for (let i = 0; i < 60; i++) {
    r.fig.root.rotation.y = r.a.yaw = Math.min(1.6, i * 0.08); W.step(1 / 60, 1 / 60);
    const p = r.fig.bone('footL'); lifted = Math.max(lifted, p.y - p0.y, r.fig.bone('footR').y - p0.y);
    if (i === 4) held = Math.hypot(p.x - p0.x, p.z - p0.z);
  }
  assert.ok(held < 0.03, `held ${held}`); assert.ok(lifted > 0.03, 'a foot lifted');
  W.step(1); finite(r.fig, 'turned');
  const l = r.fig.root.worldToLocal(r.fig.bone('footL')); assert.ok(l.x > 0, 'feet came round');
  W.done();
});

test('each foot finds its own step', async () => {
  const W = await H.set([FLOOR]); W.g.world = new World(); W.g.world.add(solid(1, 0, 0, 2, 0.18, 4));
  const r = await W.put('john', [0, 0.18, 0]); W.step(0.6);
  const L = r.fig.bone('footL').y, R = r.fig.bone('footR').y;
  assert.ok(Math.abs(L - R - 0.18) < 0.05, `feet ${L} and ${R}`);
  W.done();
});

test('large merged meshes are searched by column', async () => {
  const W = await H.set(); const g = new THREE.PlaneGeometry(60, 60, 80, 80).rotateX(-Math.PI / 2).translate(0, 0.3, 0);
  W.root.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial())); H.perform.rescan();
  const P = H.perform.surfaces().patch(3, 0.5, 4, 1, 1, 1); assert.ok(P.n > 4 && P.n < 60); assert.ok(Math.abs(P.down(3, 4, 1, 0) - 0.3) < 1e-4);
  W.done();
});

test('code in the acts that hooks apply, fingers and reachTo keeps working', async () => {
  await one([...chair(0.46), ...table(0.76, 0.3)], 'john', { pose: 'sitTable' }, (r, W) => {
    const f = r.fig, apply = f.apply, fingers = f.fingers.bind(f), at = new THREE.Vector3(-0.2, 1.2, 0.3), n = new THREE.Vector3(0, -1, 0), fw = new THREE.Vector3(0, 0, 1);
    let calls = 0; r.a.hands = { R: { at: [0, 0, 0] } };
    f.fingers = (dt, fresh) => { fingers(dt, fresh); calls++; };
    f.apply = function (dt, s, fresh) { apply.call(this, dt, s, fresh); this.reachTo('R', at, 1, fw, n); };
    W.step(0.3); assert.ok(calls > 5);
    assert.ok(f.palm('handR', new THREE.Vector3()).distanceTo(at) < 0.03);
    delete f.apply; delete f.fingers;
  });
});

test('a sitter perched before a bench sits back onto it', async () => {
  await one([[1.4, 0.05, 0.4, 0, 0.43, -0.25]], 'woman', { pose: 'sleepSlump' }, r => assert.ok(r.fig.bone('hips').z < -0.15, `hips at ${r.fig.bone('hips').z}`));
});

test('a body the set draws up onto a stool is not lifted twice', async () => {
  await one([[0.36, 0.05, 0.36, 0, 0.7, 0]], 'bumstead', { pose: 'sit' }, (r, W) => {
    const f = r.fig; assert.ok(f.bone('hips').y > 0.75, 'lifted by fitting alone');
    for (let i = 0; i < 5; i++) { f.root.position.y = 0; W.step(1 / 30); f.root.position.y = 0.27; f.fitDrawn(); }
    assert.ok(Math.abs(look(r).seat) < 0.05, `seat gap ${look(r).seat}`);
  });
});

test('acts allow for what happens in the same moment', async () => {
  await one([], 'bumstead', {}, (r, W) => {
    r.a.held = 'crowbar'; r.fig.act('smash'); assert.notEqual(r.fig.acting.c.name, 'pound', 'a tool just handed over is swung');
    r.a.held = null; r.fig.act('smash'); assert.equal(r.fig.acting.c.name, 'pound');
  });
  await one(table(0.8, 0.7), 'john', {}, (r, W) => {
    r.fig.root.rotation.y = r.a.yaw = -2.5; r.a.faceTo = 0; r.fig.act('reach', { at: [0, 0.8, 0.8] });
    let d = 9; for (let i = 0; i < 36; i++) { r.a.yaw = Math.min(0, r.a.yaw + 5 / 30); r.fig.root.rotation.y = r.a.yaw; W.step(1 / 30); d = Math.min(d, r.fig.bone('handR').distanceTo(new THREE.Vector3(0, 0.82, 0.8))); }
    assert.ok(r.fig.acting.step > 0.1 && d < 0.2, `steps in while turning round, ${d} short`);
  });
  await one([], 'john', {}, (r, W) => { r.fig.act('reach', { at: [0, 0.1, 1.6] }); W.step(0.3); assert.equal(r.fig.acting.name, 'reach', 'no crouching far from the thing'); });
});

test('feet on stairs stand on the treads and ignore a slab beneath them', async () => {
  const run = async treads => {
    const W = await H.set([FLOOR, [3, 0.1, 8, 0, 0, 0]]);
    const slab = W.root.children[1]; slab.rotation.x = -Math.atan(0.5); slab.position.set(0, 1.5 - 0.28, 3);
    if (treads) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 0.05, 0.3), new THREE.MeshBasicMaterial(), 20); im.userData.dynamic = true; im.frustumCulled = false;
      for (let i = 0; i < 20; i++) im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, (i + 1) * 0.15 - 0.025, i * 0.3 + 0.15)); W.root.add(im); }
    H.perform.rescan(); W.g.world = new World(); W.g.world.add(solid(0, 0, 3, 3, 3, 6, { ramp: 3 }));
    const r = await W.put('john', [0, 1.5, 3]); W.step(0.5); const F = r.fig.footing, out = { treads: F.treads, drop: F.drop }; W.done(); return out;
  };
  assert.equal((await run(true)).treads, true);
  const bare = await run(false); assert.equal(bare.treads, false); assert.ok(bare.drop > -0.1, `drop ${bare.drop}`);
});

test('a hand sent to glass finds a clear pane', async () => {
  const W = await H.set([FLOOR]); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.05, depthWrite: false }));
  m.position.set(0, 1.2, 0.5); W.root.add(m); H.perform.rescan();
  const r = await W.put('john', [0, 0, 0], 0, { touch: 'glass' }); W.step(1);
  assert.ok(Math.abs(r.fig.bone('handR').z - 0.49) < 0.05, `hand at ${r.fig.bone('handR').z}`); W.done();
});

test('a push with nothing else before it goes to the person ahead', async () => {
  const W = await H.set([FLOOR]); const a = await W.put('bumstead'), b = await W.put('schreber', [0, 0, 1.25], Math.PI); W.step(0.3);
  a.fig.act('push'); W.step(0.1); assert.equal(a.fig.acting.target, b.fig); W.done();
});
