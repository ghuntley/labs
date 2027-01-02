// node --test tests/dark-city/fx/fx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import { createFx, NAMES, TUNING } from '../../../games/dark-city/js/fx/index.js';
import { World } from '../../../games/dark-city/js/fx/physics.js';
import { glassPattern, stonePattern, brickPattern, woodPattern, area } from '../../../games/dark-city/js/fx/fracture.js';
import { makeRng } from '../../../games/dark-city/js/fx/util.js';
import { FX, EMITTERS } from '../../../games/dark-city/js/core/vocab.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';

async function make(q = 'min', settings = { shake: 1, flash: 1, motion: 1 }) {
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 2000);
  scene.add(world); camera.position.set(0, 1.7, 6); camera.lookAt(0, 1, 0);
  const R = { THREE, scene, world, camera, q: { ...tier(q), level: 0 }, settings, capture: true, shared: {}, material: () => new THREE.MeshStandardMaterial() };
  return { R, fx: await createFx(R) };
}
async function deep(q) {
  const { R } = await make(), warn = console.warn; console.warn = () => {};
  try { return { R, fx: await createFx({ ...R, q: tier(q), assets: { tex: async () => { throw new Error('offline'); } } }) }; } finally { console.warn = warn; }
}
const run = (fx, s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) fx.update(dt); };
const box = (R, w, h, d, x = 0, y = h / 2, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial()); m.position.set(x, y, z); R.world.add(m); return m; };

test('every shared name exists', () => {
  for (const n of FX) assert.ok(NAMES.bursts.includes(n), n);
  for (const n of EMITTERS) assert.ok(NAMES.emitters.includes(n), n);
});

test('bursts run at any scale and die away', async () => {
  const { fx } = await make();
  for (const n of NAMES.bursts) for (const scale of [0.4, 1, 12]) assert.ok(fx.burst(n, { pos: [0, 1, 0], scale }));
  fx.burst('pulse', { pos: [0, 1, 0], to: [5, 1, 0] }); fx.burst('shockwave', { pos: [0, 1, 0], dir: [1, 0, 0] });
  run(fx, 0.5);
  for (const p of fx._fx.P.live) assert.ok(Number.isFinite(p.x + p.y + p.z + p.s1));
  run(fx, 22, 0.05);
  assert.equal(fx.stats().particles, 0); assert.equal(fx.stats().debris, 0);
  assert.equal(fx._fx.P.free.length, fx._fx.P.max);
});

test('particles spawned by ending particles survive', async () => {
  const { fx } = await make(); const P = fx._fx.P;
  const p = P.spawn(0, 0, 0, 0, 0.01, 1); p.onEnd = () => P.spawn(0, 0, 0, 0, 5, 1);
  run(fx, 0.1);
  assert.equal(P.count, 1); assert.equal(P.free.length, P.max - 1);
});

test('emitters, beams, auras and weather start and stop', async () => {
  const { R, fx } = await make();
  const hs = NAMES.emitters.map(n => fx.emit(n, { pos: [0, 1, 0], size: 9, rate: 2 }));
  for (const kind of NAMES.beams) hs.push(fx.beam({ from: [0, 1.6, 3], to: [0, 1.6, -40], kind, power: 1, clash: 0.4 }));
  for (const kind of NAMES.auras) hs.push(fx.aura(box(R, 1, 1, 1), { kind }));
  hs.push(fx.aura(null, { pos: [0, 1, 0] }), fx.emit('nonsense'));
  fx.weather('rain', 1); run(fx, 1); fx.weather('mist', 0.5); run(fx, 0.5); fx.weather(null, 0);
  for (const h of hs) { h.set({ power: 0.5, rate: 1 }); h.stop(); }
  run(fx, 1.5);
  const s = fx.stats(); assert.equal(s.emitters + s.beams + s.auras, 0);
});

test('capture is repeatable', async () => {
  const once = async () => { const { fx } = await make(); fx.burst('rubble', { pos: [0, 2, 0] }); fx.emit('fire', { pos: [1, 0, 0] }); run(fx, 1); return fx._fx.P.live.slice(0, 20).map(p => p.x.toFixed(5)).join(); };
  assert.equal(await once(), await once());
});

test('bodies fall, bounce, rest and sleep', () => {
  const W = new World(4, TUNING), b = W.take(); W.shape(b, 0.1, 0.1, 0.1); W.place(b, 0, 2, 0); b.vx = 2;
  let hits = 0; W.onHit = () => hits++;
  for (let i = 0; i < 600; i++) W.update(1 / 60);
  assert.ok(hits > 0 && b.sleep); assert.ok(Math.abs(b.y - 0.1) < 0.02); assert.ok(b.x > 0.5 && b.x < 4);
});

test('fracture patterns cover their slab', () => {
  const r = makeRng(3), sum = ps => ps.reduce((s, p) => s + Math.abs(area(p)), 0);
  assert.ok(Math.abs(sum(glassPattern(2, 1.5, 0.2, 0.1, 40, r)) - 3) < 0.05);
  assert.ok(Math.abs(sum(stonePattern(2, 1.5, 0, 0, 20, r)) - 3) < 0.01);
  assert.ok(Math.abs(brickPattern(2, 1.5, 40, r).reduce((s, c) => s + c.w * c.h, 0) - 3) < 0.01);
  assert.ok(Math.abs(sum(woodPattern(2, 1.5, 0, 0, 12, r).map(p => p.poly)) - 3) < 0.05);
});

test('shatter takes the object and breaks it', async () => {
  const { R, fx } = await make('high');
  for (const kind of NAMES.debris) {
    const g = new THREE.Group(); g.add(box(R, 2, 1.5, 0.2)); R.world.add(g);
    const h = fx.shatter(g, { kind, point: [0, 0.7, 0], force: 1.5 });
    assert.equal(g.parent, null); assert.ok(h.pieces > 2, kind);
    run(fx, 0.5); h.remove();
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({ vertexColors: true }));
  ball.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.geometry.attributes.position.count * 3).fill(0.5), 3));
  R.world.add(ball); assert.ok(fx.shatter(ball, { kind: 'stone' }).pieces > 2);
  assert.equal(fx._fx.debris.batches.at(-1).g.attributes.color.getX(5), 0.5);
  fx.clear(); assert.equal(fx.stats().debris, 0);
});

test('effects aimed inside a building come out to its face', async () => {
  const { fx } = await make();
  fx.setGround((x, z, y) => (Math.abs(x) < 8 && z < -10 && z > -26 && y > 29 ? 30 : 0));
  const o = fx._fx.unbury([0, 3, -18], [0, 1.7, 6]);
  assert.ok(o && Math.abs(o.p[2] + 9.65) < 0.3 && o.n[2] > 0.8);
  assert.equal(fx._fx.unbury([0, 1, 0], [0, 1.7, 6]), null);
});

test('water follows level and knows its extent', async () => {
  const { fx } = await make();
  for (const kind of NAMES.water) {
    const w = fx.water({ kind, pos: [0, 0, 0], size: [10, 20], surge: false });
    assert.ok(w.contains(4, 9) && !w.contains(6, 0));
    w.set({ level: 1, agitation: 1, flow: [1, 0] }); w.ripple([0, 0, 0], 1); run(fx, 3);
    assert.ok(Math.abs(fx.waterAt(0, 0) - 1) < 0.05); w.remove(); assert.equal(fx.waterAt(0, 0), null);
  }
});

test('flashes respect the comfort setting', async () => {
  const { fx } = await make('min', { shake: 0, flash: 0, motion: 0 });
  assert.ok(fx._fx.flashK() < 0.1);
  fx.burst('shockwave', { pos: [0, 1, 3] }); run(fx, 0.1); assert.equal(fx.impulse.shake, 0);
});

test('a heavy splash inside a barrier breaks along its face', async () => {
  const { fx } = await make();
  fx.setGround((x, z, y) => (Math.abs(x) < 10 && z < -10 && z > -15 && y > 7 ? 8 : -6));
  fx.water({ kind: 'canal', pos: [0, 0, -20], size: [30, 80] });
  fx.burst('splash', { pos: [0, 0, -12.5], scale: 3 }); run(fx, 0.5);
  const live = fx._fx.P.live.filter(p => p.t >= 0);
  assert.ok(live.length > 5);
  assert.ok(live.filter(p => p.z > -10.2).length > live.length * 0.7);
});

test('heavy debris let go overhead falls in a stagger', async () => {
  const { fx } = await make();
  fx.setGround(0);
  fx.debris({ pos: [0, 20, 0], count: 6, kind: 'stone', size: 1, spread: 1.5 });
  const B = fx._fx.debris.world.bodies.filter(b => b.on);
  assert.ok(B.some(b => b.delay > 0));
  run(fx, 4);
  assert.ok(B.every(b => !b.on || b.y < 4));
});

test('a large held aura gathers where the beam lands', async () => {
  const { R, fx } = await make();
  const m = box(R, 20, 12, 10, 0, 6, -20);
  fx.aura(m, { kind: 'held' }); fx.beam({ from: [0, 1.6, 0], to: [4, 3, -15] }); run(fx, 0.6);
  const f = fx._fx.auras.list[0].mat.uniforms.aFocus.value;
  assert.ok(f.w > 0.9 && Math.abs(f.x - 4) < 0.01);
});

test('a clash lifts debris, splits the ground and lets both go', async () => {
  const { fx } = await deep('medium');
  const F = fx._fx; fx.setGround(0);
  const b = fx.beam({ from: [-4, 1.6, 0], to: [4, 1.6, 0], kind: 'clash', clash: 0.5 });
  run(fx, 2);
  const held = F.debris.world.bodies.filter(b => b.on && b.lift);
  assert.ok(held.length > 3); assert.ok(held.some(b => b.y > 0.4));
  const crack = F.F.live.find(f => f.held); assert.ok(crack && crack.phase > 0.5);
  b.stop(); run(fx, 3);
  assert.ok(!F.debris.world.bodies.some(b => b.on && b.lift));
  assert.ok(F.F.live.includes(crack) && !crack.held);
  run(fx, 30, 0.1); assert.equal(F.F.live.length, 0);
});

test('every effect runs with depth-projected fields', async () => {
  const { R, fx } = await deep('medium');
  for (const n of NAMES.bursts) fx.burst(n, { pos: [0, 1, 0], scale: 2 });
  fx.burst('shockwave', { pos: [0, 1, 0], dir: [1, 0, 0] }); fx.burst('crack', { pos: [0, 0, 0] });
  for (const kind of NAMES.beams) fx.beam({ from: [0, 1.6, 3], to: [0, 1.6, -6], kind });
  fx.burst('arc', { pos: [0, 1.6, -6], to: [0, 1.6, -1] });
  for (const kind of NAMES.auras) { fx.aura(box(R, 1, 1, 1), { kind }); fx.aura(null, { kind, pos: [2, 1, 0] }); }
  for (const n of NAMES.emitters) fx.emit(n, { pos: [0, 1, 0] });
  run(fx, 1);
  for (const p of fx._fx.P.live) assert.ok(Number.isFinite(p.x + p.y + p.z + p.s1));
  fx.clear(); assert.equal(fx._fx.F.live.length, 0); assert.equal(fx.stats().debris, 0);
});

test('the goal mark draws every kind of move', async () => {
  const { fx } = await make();
  const m = fx.goalMark(), b = { x: 0, y: 0, z: -20, w: 12, h: 10, d: 10, yaw: 0.3 };
  for (const [key, to] of [['h', 20], ['h', 0], ['h', 4], ['z', -10], ['x', 8], ['yaw', 1]]) {
    const h = { b, key, spec: { to }, ok: false };
    for (let i = 0; i < 10; i++) m.userData.show(h, i / 30, i > 5);
    h.ok = true; m.userData.show(h, 0.4, true);
    const n = m.geometry.drawRange.count, P = m.geometry.attributes.position.array;
    assert.ok(n > 0 && n < 6000, key);
    for (let i = 0; i < n * 3; i++) assert.ok(Number.isFinite(P[i]));
  }
  m.material.dispose();
});

test('missiles fly, end and survive a change of scene', async () => {
  for (const { R, fx } of [await make(), await deep('medium')]) {
    await fx.load({ game: { scene: { beats: [{ k: 'duel' }] } } });
    const M = fx.missiles(); fx.setGround(0);
    const o = { id: 1, foe: true, wait: 0.5, size: 0.6 }, rock = M.rock(o), bolt = M.bolt(), ring = M.ring(), mote = M.mote();
    const w = { p: [0, 1.2, -8], r: 0, warn: 0.3 };
    R.world.add(rock, bolt, ring, mote); rock.position.set(0, 1.5, -10); bolt.position.set(1, 1.5, -10);
    for (let i = 0; i < 40; i++) {
      o.wait -= 1 / 30; if (o.wait < 0) rock.position.z += 0.4; if (i === 30) o.held = true;
      bolt.position.z += 0.4; w.warn -= 1 / 30; if (w.warn < 0) w.r += 0.4;
      M.moveRock(rock, o, 1 / 30, i / 30); ring.position.set(...w.p); M.moveRing(ring, w, i / 30, false); fx.update(1 / 30);
    }
    assert.equal(M.live.size, 4);
    for (const g of [rock, bolt, ring, mote]) { M.drop(g); assert.equal(g.parent, null); }
    assert.ok(fx.stats().particles > 0);
    const r2 = M.ring(); R.world.add(r2); M.moveRing(r2, { p: [0, 50, 0], r: 20, warn: 0 }, 1, true); fx.update(1 / 30);
    fx.clear(); assert.equal(M.live.size, 0); M.drop(r2);
    assert.equal(fx.missiles(), M);
    fx.dispose();
  }
});

test('cells fill their hull and cut meshes close up', async () => {
  const { boxHull, voronoi3, seedsIn, measure, cutMesh, capTris, brickClumps } = await import('../../../games/dark-city/js/fx/cells.js');
  const { piece } = await import('../../../games/dark-city/js/fx/pieces.js');
  const r = makeRng(5), he = [1, 0.5, 0.7], cells = voronoi3(boxHull(...he), seedsIn(he, 20, r, [0.5, 0, 0]));
  assert.ok(Math.abs(cells.reduce((s, c) => s + (c ? measure(c).vol : 0), 0) - 2.8) < 1e-3);
  const g = new THREE.SphereGeometry(1, 16, 10).toNonIndexed().attributes.position.array, T = [];
  for (let i = 0; i < g.length; i += 9) T.push([0, 3, 6].map(o => Float32Array.from([g[i + o], g[i + o + 1], g[i + o + 2]])));
  const seeds = seedsIn([0.7, 0.7, 0.7], 8, r), cut = cutMesh(T, voronoi3(boxHull(1.1, 1.1, 1.1), seeds), seeds);
  const tri = (c, h) => THREE.ShapeUtils.triangulateShape(c.map(p => new THREE.Vector2(...p)), h.map(l => l.map(p => new THREE.Vector2(...p))));
  let vol = 0;
  const add = (a, b, c) => { vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; };
  for (const C of cut) { for (const t of C.tris) add(...t); for (const c of C.caps) for (const t of capTris(c, tri).tris) add(t[0], t[1], t[2]); }
  let whole = vol; vol = 0; for (const t of T) add(...t);
  assert.ok(Math.abs(whole - vol) < vol * 0.02, `${whole} of ${vol}`);
  const area2 = brickClumps(3, 2, 0, 0, 30, r).flat().reduce((s, c) => s + c.w * c.h, 0);
  assert.ok(Math.abs(area2 - 6) < 0.01);
  for (const k of ['brick', 'stone', 'wood', 'glass', 'metal', 'facade']) for (let i = 0; i < 4; i++) { const p = piece(k, i, r, 2); assert.ok(p.soup.count > 6 && p.soup.p.every(Number.isFinite), k + i); }
});

test('destruction at full detail', async () => {
  const { R, fx } = await deep('high'); fx.setGround(0);
  for (const kind of NAMES.debris) assert.ok(fx.shatter(box(R, 2, 1.5, 0.25), { kind, force: 1.5 }).pieces > 2, kind);
  assert.ok(fx.shatter(box(R, 1.5, 1.5, 1.5), { kind: 'stone' }).pieces > 5);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 3, 20, 4), new THREE.MeshStandardMaterial()); cyl.position.y = 1.5; R.world.add(cyl);
  assert.ok(fx.shatter(cyl, { kind: 'stone' }).pieces > 5);
  const pre = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = box(R, 0.5, 0.5, 0.5, i, 1, 0); m.name = 'frag_' + i; pre.add(m); } R.world.add(pre);
  assert.equal(fx.shatter(pre, { kind: 'stone' }).pieces, 4);
  fx.debris({ pos: [0, 12, 0], count: 10, kind: 'stone', size: 1.5 });
  for (const n of ['rubble', 'collapse', 'spill', 'debris', 'riseDust', 'impact']) fx.burst(n, { pos: [0, 1, 0], scale: 1.5 });
  run(fx, 4);
  for (const b of fx._fx.debris.world.bodies) if (b.on) assert.ok(Number.isFinite(b.x + b.y + b.z));
  assert.ok(fx._fx.F.live.length > 0);
  fx.clear(); assert.equal(fx.stats().debris, 0);
});

test('set pieces answer the scene', async () => {
  const { fx } = await deep('medium'); fx.setGround(0);
  const plug = { pos: [0, 0, -7.7], lift: 1.85, v: 0, show: true }, tank = { v: 0 };
  fx.attach({ game: { setId: 'edge', things: { plug } } }); run(fx, 0.2);
  plug.v = 0.5; run(fx, 0.2); assert.ok(fx.stats().debris > 0);
  plug.v = 2; fx.burst('rubble', { pos: [-0.5, 1.8, -7.7], scale: 2 }); run(fx, 2);
  assert.ok(fx._fx.debris.world.bodies.some(b => b.on && b.z < -12));
  fx.clear();
  fx.attach({ game: { setId: 'aquarium', things: { bigTank: tank }, vista: { tip: 1 } } }); run(fx, 0.3);
  tank.v = 1; run(fx, 0.5); assert.ok(fx._fx.spills.list.length > 0 && fx.stats().debris > 5);
  fx.clear();
  const b = { x: 0, y: 0, z: -40, w: 16, d: 16, h: 50, yaw: 0, damage: 0, vel: [0, 0, 0], moving: 1, get top() { return this.h; }, local: (x, z) => [x, z + 40], world: (x, z) => [x, z - 40], anim: { t: 0, dur: 3, from: { h: 50, damage: 0 }, goal: { h: 25, damage: 1 } } };
  fx.attach({ game: { setId: 'sky' }, city: { list: [b] } });
  fx.burst('explosion', { pos: [0, 50, -40], scale: 6 }); run(fx, 2);
  assert.ok(fx.stats().debris > 5);
  fx.clear();
});
