// node --test tests/the-matrix/fx/wreck.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFx, DEF } from './harness.mjs';
import { CarveField, damagePlan, readSlabs, interiorOf } from '../../../games/the-matrix/fx/craters.js';
import { wreckConfig } from '../../../games/the-matrix/fx/wreck.js';
import { STONE_N, STONE_H, STONE_B } from '../../../games/the-matrix/fx/stonemap.js';

const finite = (a, what) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail(`${what}[${i}] = ${a[i]}`); };

test('craters deepen, merge and stay inside their limit', () => {
  assert.equal(atob(STONE_H).length, STONE_N * STONE_N); assert.equal(atob(STONE_B).length, STONE_N * STONE_N);
  const F = new CarveField({ size: [1.3, 3.3, 1.3], depth: 0.17, cell: 0.03, seed: 3 });
  const p = [0, 1.5, 0.65];
  assert.ok(F.carve(p, 0.2, 0.08) > 0);
  const d1 = F.depthAt(p); assert.ok(d1 > 0.02);
  F.carve(p, 0.2, 0.08); assert.ok(F.depthAt(p) > d1);
  for (let i = 0; i < 30; i++) F.carve(p, 0.25, 0.12);
  assert.ok(F.depthAt(p) <= 0.17 + 1e-6);
  // a blow on a corner takes from both faces
  F.carve([0.65, 2.4, 0.65], 0.2, 0.1);
  assert.ok(F.depthAt([0.6, 2.4, 0.65]) > 0 && F.depthAt([0.65, 2.4, 0.6]) > 0);
  const o = [0, 0, 0];
  for (let j = 0; j < F.nv; j++) for (let i = 0; i < F.nu; i++) { F.place(i, j, F.d[j * F.nu + i], o); assert.ok(Math.abs(o[0]) <= 0.65 + 1e-6 && Math.abs(o[2]) <= 0.65 + 1e-6); }
  F.reset(); assert.equal(F.coverage, 0);
});

test('damage plans are repeatable and grow with the level', () => {
  for (const shape of ['box', 'wall']) {
    const F = new CarveField({ shape, size: shape === 'box' ? [1.3, 3.3, 1.3] : [3, 2.4, 0.1], cell: 0.04 });
    const a = damagePlan(F, 9, { facing: [1, 0] }); assert.deepEqual(a, damagePlan(F, 9, { facing: [1, 0] }));
    let last = 0;
    for (const lv of [0.3, 0.6, 1]) { F.reset(); for (const c of a) if (c.at <= lv) F.carve(c.p, c.r, c.d, c); assert.ok(F.coverage > last, shape); last = F.coverage; }
    assert.ok(last > 0.05 && last < 0.6, `${shape} ${last}`);
  }
  const c = interiorOf('stone', [0.05, 0.06, 0.05]); assert.ok(c[1] > 0.15 && c[1] >= c[0]);
});

test('fx.craters carves, follows hits and cleans up', async () => {
  const { fx, run, THREE } = await makeFx();
  const h = fx.craters({ pos: [0, 0, 0], size: [1.2, 3, 1.2], surface: 'stone', persist: true });
  run(0.05); const t0 = h.block.tris;
  assert.ok(h.hit([0, 1.5, 0.6], { radius: 0.25 }) > 0); run(0.2, 1 / 30);
  assert.ok(h.depthAt([0, 1.5, 0.6]) > 0.03 && h.block.tris > t0 && fx.stats().dust > 0);
  fx.spawn('impact', { pos: [0.6, 1, 0], normal: [1, 0, 0], surface: 'stone' });
  assert.ok(h.depthAt([0.6, 1, 0]) > 0); assert.equal(fx.stats().decals, 0, 'no decal floats over a carved block');
  fx.spawn('crater', { pos: [-0.6, 2, 0], normal: [-1, 0, 0], radius: 0.2 }); assert.ok(h.depthAt([-0.6, 2, 0]) > 0);
  h.set(1); run(0.2, 1 / 30); assert.equal(h.level, 1);
  finite(h.object.geometry.attributes.position.array, 'pos'); finite(h.object.geometry.attributes.normal.array, 'normal');
  h.set(0.2); h.reset(); run(0.2, 1 / 30); assert.equal(h.block.tris, t0);
  const w = fx.craters({ pos: [5, 1.5, 0], size: [3, 2.5, 0.1], shape: 'wall', yaw: Math.PI / 2, seams: [1, 1.2], material: new THREE.MeshStandardMaterial(), level: 0.8 });
  run(0.1); assert.ok(w.block.F.coverage > 0);
  fx.clear(); assert.ok(h.object.parent && !w.object.parent);
  h.remove(); assert.ok(!h.object.parent); assert.equal(fx.ctx.wreck.craters.blocks.length, 0);
  fx.dispose();
});

test('slabs are read off a cladding mesh', async () => {
  const { THREE, fx, R } = await makeFx();
  const g = new THREE.BoxGeometry(1, 3, 1).translate(0, 1.5, 0), F = new CarveField({ size: [1, 3, 1], cell: 1 });
  const L = readSlabs(g, F); assert.equal(L.slabs.length, 4); assert.ok(L.slabs.every(s => s.length === 1));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); m.position.set(2, 0, 1); R.scene.add(m);
  const h = fx.craters({ pos: [2, 0, 1], size: [1, 3, 1], from: m });
  assert.ok(!m.visible && h.block.o.layout); h.remove(); assert.ok(m.visible);
});

test('damaged pillar skins of the lobby are taken over and handed back', async () => {
  const { fx, run, THREE, R, world } = await makeFx();
  const root = new THREE.Group(); root.name = 'set:gov-lobby'; R.scene.add(root);
  const props = new Map([['p0', { id: 'p0', kind: 'pillar', pos: [0, 0, 0], size: [1.3, 5, 1.3], state: 0 }], ['p1', { id: 'p1', kind: 'pillar', pos: [6, 0, 0], size: [1.3, 5, 1.3], state: 0 }], ['wreck', { id: 'wreck', state: 0.8 }]]);
  const skins = [0, 1].map(() => { const s = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 3.3, 1.3).translate(0, 1.65, 0), new THREE.MeshStandardMaterial(), 2); s.setMatrixAt(1, new THREE.Matrix4().makeTranslation(6, 0, 0)); root.add(s); return s; });
  fx.ctx.g = { props }; fx.setWorld(world, { ...DEF, id: 'gov-lobby' });
  run(0.1); const C = fx.ctx.wreck.craters;
  assert.equal(C.blocks.length, 0); assert.ok(fx.ctx.wreck.level > 0.5);
  props.get('p0').state = 0.7; run(0.1);
  assert.equal(C.blocks.length, 1); assert.equal(skins[0].instanceMatrix.array[0], 0); assert.equal(skins[0].instanceMatrix.array[16], 1);
  props.get('p0').state = 0; run(0.2, 1 / 30); assert.equal(skins[0].instanceMatrix.array[0], 1);
  props.get('p0').state = 0.7; run(0.2, 1 / 30);
  fx.ctx.g = null; fx.setWorld(world, DEF);
  assert.equal(skins[0].instanceMatrix.array[0], 1); assert.equal(C.blocks.length, 0);
});

test('sustained fire leaves haze and craters on plain walls', async () => {
  const { fx, run } = await makeFx({ def: { ...DEF, env: { fx: { craters: 0.6 } } } }); const W = fx.ctx.wreck, p = [0, 1.5, -3.8];
  for (let i = 0; i < 12; i++) { fx.spawn('impact', { pos: p, normal: [0, 0, 1], dir: [0, 0, -1], surface: 'stone' }); run(0.1, 1 / 30); }
  fx.spawn('debris', { pos: p, normal: [0, 0, 1], dir: [0, 0, 1], surface: 'stone', scale: 1.2 }); run(0.3, 1 / 30);
  const s = fx.stats(); assert.ok(s.dust > 0 && s.grit > 100 && s.debris > 0);
  assert.ok(W.trails > 0);
  const air = W.air.at([0, 1.5, -3]); assert.ok(air > 0.1);
  assert.ok(W.craters.ov.items.length > 0); finite(W.craters.ov.P, 'overlay');
  run(10, 0.1); assert.ok(W.air.at([0, 1.5, -3]) < air); assert.equal(W.trails, 0); assert.equal(fx.stats().dust, 0);
  fx.clear(); assert.equal(W.craters.ov.items.length, 0); assert.equal(W.air.total, 0); assert.equal(W.air.at([0, 1.5, -3]), 0);
  fx.spawn('debris', { kind: 'crater', pos: p, normal: [0, 0, 1] }); assert.equal(W.craters.ov.items.length, 1);
});

test('haze emitters and per-set settings', async () => {
  assert.equal(wreckConfig({ env: { fx: false } }).haze, 0);
  assert.ok(!wreckConfig({ env: { fx: { volumes: true } } }).staged);
  assert.equal(wreckConfig({ env: { fx: { follow: 'x' } } }).haze, 1);
  assert.equal(wreckConfig({ id: 'gov-lobby', env: { fx: { haze: 0.3 } } }).haze, 0.3);
  const { fx, run, world } = await makeFx({ def: { ...DEF, env: { fx: false } } }), W = fx.ctx.wreck;
  fx.spawn('impact', { pos: [0, 1.5, -3.8], normal: [0, 0, 1], surface: 'stone' }); run(0.1);
  assert.equal(W.air.field, null);
  const sum = () => W.air.field.data.reduce((s, v, i) => s + (i % 4 === 3 ? v : 0), 0);
  for (const make of [() => fx.emit('haze', { pos: [0, 2, 0], size: [8, 4, 8], density: 0.8 }), () => fx.emit('fog', { kind: 'haze' }), () => fx.haze({ density: 0.5, grit: false })]) {
    const h = make();
    run(0.6, 1 / 30); const a = sum(); assert.ok(a > 0);
    h.set({ density: 0.2 }); run(0.1); assert.ok(sum() < a);
    h.stop(); run(0.6, 1 / 30); assert.equal(sum(), 0); assert.equal(W.sources.length, 0);
  }
  const kept = fx.emit('haze', { pos: [0, 2, 0], persist: true }); run(0.5, 1 / 30);
  fx.setWorld(world, DEF); assert.ok(kept.dead); assert.equal(W.sources.length, 0);
});

test('low tiers and handhelds keep masonry cheap', async () => {
  for (const q of [{ detail: 0, particles: 0.2, debris: 0.2 }, { detail: 2, particles: 0.6, debris: 0.6, handheld: true }]) {
    const { fx, run } = await makeFx({ q, def: { ...DEF, id: 'gov-lobby', env: { fx: { level: 1, follow: null } } } });
    for (let i = 0; i < 20; i++) { fx.spawn('debris', { pos: [0, 1.5, -3.8], normal: [0, 0, 1], surface: 'stone' }); fx.spawn('impact', { pos: [0, 1.5, -3.8], normal: [0, 0, 1], surface: 'stone' }); run(0.05, 1 / 20); }
    const W = fx.ctx.wreck; assert.ok(!W.craters.taken && !W.air.marched && W.grit.max <= 6400);
    if (q.detail === 0) assert.equal(W.craters.ov, null);
    fx.trim(); fx.dispose();
  }
});
