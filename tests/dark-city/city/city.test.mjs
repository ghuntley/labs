// The city's logic without a GPU: planning, motion, streets, traffic, and the public calls on a stub renderer.
//   node --test tests/dark-city/city/city.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const G = '../../../games/dark-city/js/';
const THREE = await import(G + 'vendor/three.js');
const { City, Building } = await import(G + 'core/city.js');
const { STYLES: VOCAB } = await import(G + 'core/vocab.js');
const { tier } = await import(G + 'core/quality.js');
const { unpack } = await import(G + 'core/assets.js');
const { TUNE } = await import(G + 'city/tuning.js');
const { STYLES } = await import(G + 'city/styles.js');
const { plan, emit, fit, CROWNS, styleOf } = await import(G + 'city/arch.js');
const { formOf, FORMS } = await import(G + 'city/forms.js');
const { Facades } = await import(G + 'city/builder.js');
const { facadeTable } = await import(G + 'city/batch.js');
const { KIT, buildKit } = await import(G + 'city/kit.js');
const { STRIDE, V_TOP, V_SHAFT } = await import(G + 'city/layout.js');
const { SignAtlas, cleanText, FONTS } = await import(G + 'city/signs.js');
const { Motion, Courses, spring } = await import(G + 'city/motion.js');
const { planStreets, stretches, footprint } = await import(G + 'city/streetplan.js');
const { buildNetwork, Traffic, aspect, lanePoint, parking, RED, GREEN } = await import(G + 'city/roads.js');
const { placeFurniture, FOOT } = await import(G + 'city/kerbside.js');
const C = await import(G + 'city/view.js');

// Assets come off the disk.
globalThis.fetch = async u => {
  try { return new Response(readFileSync(fileURLToPath(String(u).split('?')[0]))); } catch { return new Response('', { status: 404 }); }
};
const ASSETS = new URL('../../../games/dark-city/assets/city/', import.meta.url);
const load = f => { const b = readFileSync(new URL(f, ASSETS)); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

const bld = (o = {}) => new Building({ id: 'a', w: 20, d: 18, h: 40, seed: 5, ...o }, 0);
const ctx = (o = {}) => ({ lod: 1, storeys: 12, facades: new Facades(facadeTable()), signs: new SignAtlas(null, 4), ...o });
const each = (pc, fn) => { for (const p of pc.parts) for (let i = 0; i < p.n; i++) fn(p.tpl, p.data.subarray(i * STRIDE, (i + 1) * STRIDE)); };
const run = (secs, fn, hz = 60) => { for (let i = 0; i < Math.round(secs * hz); i++) fn(1 / hz); };

function stub(q = 'min') {
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 3000);
  scene.add(world); camera.position.set(0, 2, 30); camera.lookAt(0, 8, 0); camera.updateMatrixWorld();
  const lights = new Set();
  return { THREE, scene, world, camera, q: tier(q), settings: { shake: 1, flash: 1, motion: 1 }, capture: true, shared: { uTime: { value: 0 } }, set: {}, lights,
    material: () => new THREE.MeshStandardMaterial(),
    light(o) { const h = { o, set(p) { Object.assign(o, p); }, remove() { lights.delete(h); } }; lights.add(h); return h; } };
}

// ---------------------------------------------------------------- architecture

test('every shared style has a recipe', () => {
  for (const s of VOCAB) assert.ok(STYLES[s], s);
  assert.equal(styleOf('nonsense'), 'tenement');
});

test('kit templates are sound', () => {
  const kit = buildKit(m => m);
  for (const [name, t] of Object.entries(kit)) {
    const m = t.geo;
    assert.ok(t.tris > 0, name);
    assert.ok(m.p.every(Number.isFinite) && m.n.every(Number.isFinite) && m.c.every(Number.isFinite), `${name} has a bad vertex`);
    assert.ok(m.i.every(i => i >= 0 && i < m.nv), `${name} indexes past its vertices`);
  }
});

function sound(pc, what) {
  assert.ok(pc.count > 0, `${what} is empty`);
  each(pc, (tpl, r) => {
    assert.ok(KIT[tpl], `${what}: no template ${tpl}`);
    for (let i = 0; i < STRIDE; i++) if (!Number.isFinite(r[i])) assert.fail(`${what}: ${tpl}[${i}] = ${r[i]}`);
    assert.ok(r[8] < 2 ** 24 && r[9] < 2 ** 24, `${what}: ${tpl} overflows a float`);
  });
  for (const l of pc.lights) assert.ok([l.x, l.y, l.z, l.k].every(Number.isFinite), `${what}: bad light`);
}

test('every style builds at every level of detail and size', () => {
  const c = ctx();
  for (const s of VOCAB) for (const [w, d, h] of [[22, 20, 60], [10, 12, 14], [6, 6, 4], [40, 30, 110]]) for (const seed of [1, 2, 3]) {
    const P = plan(bld({ style: s, w, d, h, seed, sign: seed === 2 ? 'HOTEL' : '' }), s);
    for (const lod of [0, 1, 2]) sound(emit(P, { ...c, lod, storeys: 8 }), `${s} ${w}x${h} lod ${lod}`);
    sound(emit(P, { ...c, lod: seed === 1 ? 0 : 1, live: true, bent: true, damage: true, storeys: 6 }), `${s} ${w}x${h} moving`);
  }
});

test('every crown builds', () => {
  const c = ctx();
  for (const crown of CROWNS) for (const lod of [0, 1, 2]) {
    const pc = emit(plan(bld({ style: 'deco', crown, sign: 'BAR' }), 'deco'), { ...c, lod, storeys: 4 });
    if (crown === 'none') each(pc, (tpl, r) => assert.notEqual(r[8] & 7, V_TOP, `crown none still has ${tpl}`));
    else sound(pc, crown);
  }
});

test('the same building is always drawn the same', () => {
  const a = emit(plan(bld(), 'tenement'), ctx({ lod: 0 })), b = emit(plan(bld(), 'tenement'), ctx({ lod: 0 }));
  assert.deepEqual(a.parts.map(p => [p.tpl, [...p.data]]), b.parts.map(p => [p.tpl, [...p.data]]));
});

test('detail falls with distance', () => {
  const kit = buildKit(() => null), P = plan(bld({ style: 'victorian' }), 'victorian');
  const tris = lod => emit(P, ctx({ lod })).parts.reduce((n, p) => n + p.n * kit[p.tpl].tris, 0);
  assert.ok(tris(0) > tris(1) && tris(1) > tris(2));
});

test('walkable roofs are flat, plumb and clear in the middle', () => {
  for (const s of VOCAB.filter(s => !STYLES[s].special)) for (const seed of [1, 2, 3, 4]) {
    const P = plan(bld({ style: s, w: 18, d: 18, h: 30, walk: true, seed }), s);
    assert.equal(P.tiers.length, 1); assert.equal(P.crown, 'flat'); assert.deepEqual(P.skew.map(Math.abs), [0, 0]); assert.equal(Math.abs(P.taper), 0);
    each(emit(P, ctx({ lod: 0 })), (tpl, r) => {
      const vm = r[8] & 7;
      if (vm === V_TOP) assert.ok(Math.hypot(r[0], r[2]) > 5, `${s}: ${tpl} stands in the middle of the roof`);
      if (vm === V_SHAFT && tpl !== 'parapet' && Math.abs(r[0]) < 7 && Math.abs(r[2]) < 7) assert.ok(r[1] + r[5] <= 0.01, `${s}: ${tpl} rises through the roof`);
    });
  }
});

test('cornices leave the roof they ring uncovered', () => {
  const kit = buildKit(m => m);
  for (const k of ['cornice', 'corniceS', 'corniceL', 'ledge']) {
    const m = kit[k].geo, at = i => [0, 1, 2].map(a => m.p[i * 3 + a] * (a === 1 ? 1 : 20) + m.c[i * 3 + a]);
    for (let i = 0; i < m.i.length; i += 3) {
      const v = [0, 1, 2].map(j => at(m.i[i + j])), cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
      assert.ok(Math.max(Math.abs(cx), Math.abs(cz)) > 9, `${k} covers the roof`);
    }
  }
});

test('small masses moved by the player take deliberate forms', () => {
  assert.equal(formOf(bld({ style: 'industrial', w: 8, d: 8, h: 3, walk: true })), 'lift');
  assert.equal(formOf(bld({ style: 'tenement', w: 6, d: 6, h: 0, tunable: true })), 'lift');
  assert.equal(formOf(bld({ style: 'industrial', w: 5, d: 12.4, h: 6, walk: true })), 'span');
  assert.equal(formOf(bld({ style: 'gothic', w: 22, d: 6, h: 0, walk: true, fixed: true })), 'wall');
  assert.equal(formOf(bld({ style: 'tenement', w: 16, d: 14, h: 30, walk: true })), null);
  assert.equal(formOf(bld({ w: 8, d: 8, h: 3 })), null, 'scenery stays scenery');
  assert.equal(formOf(bld({ w: 8, d: 8, h: 3, walk: true, form: 'building' })), null);
  assert.equal(formOf(bld({ form: 'span' })), 'span');
  for (const form of FORMS) for (const style of ['industrial', 'gothic', 'tenement']) for (const lod of [0, 1, 2])
    sound(emit(plan(bld({ form, style, w: form === 'lift' ? 8 : 20, d: 6, h: 10 }), style), ctx({ lod, live: lod === 0 })), `${form} ${style}`);
  assert.ok(plan(bld({ h: 4, fixed: true, max: 120, style: 'deco' }), 'deco').dormant);
});

test('storeys fill the height they are given', () => {
  for (let len = 6; len < 80; len += 1.7) {
    const f = fit(len, 3.4); assert.ok(Math.abs(f.n * f.S + f.rest - len) < 1e-9);
    const c = new Courses(4.5, 3.4, 0.8); c.reset(len + 5.3);
    const n = (len) / c.S - (c.G - 4.5) / c.S;
    assert.ok(Math.abs(n - Math.round(n)) < 0.02, `ragged storeys at ${len}`);
  }
});

// ---------------------------------------------------------------- lettering

test('signs are set from the baked glyphs', async () => {
  assert.equal(cleanText('  Café – “bar” '), 'CAFE - BAR');
  const A = new SignAtlas(await load('glyphs.bin'), 1024);
  for (const font of FONTS) {
    const g = A.get('HOTEL 24', { font }); assert.ok(g && !g.blank && g.aspect > 2, font);
    assert.equal(A.get('hotel 24', { font }), g);
  }
  assert.ok(A.get('HOTEL', { vertical: true }).aspect < 0.5);
  assert.equal(A.get(''), null);
  assert.ok(A.data.some(v => v > 200));
  for (let i = 0; i < 400; i++) assert.ok(A.get('OVERFLOWING SIGN ' + i).aspect > 0);
});

// ---------------------------------------------------------------- motion

test('a moving building wakes at once and settles afterwards', () => {
  const b = bld(), m = new Motion(b);
  assert.equal(m.step(1 / 60), false);
  b.h += 0.05; m.step(1 / 60);
  assert.ok(m.started && m.active);
  run(1, dt => { b.h += 4 * dt; m.step(dt); });
  assert.ok(m.energy > 0.8 && m.tele > 0.8 && m.works > 0.5);
  let stops = 0; run(0.2, dt => { m.step(dt); stops += m.stopped; }); assert.equal(stops, 0);
  run(0.1, dt => { m.step(dt); stops += m.stopped; }); assert.equal(stops, 1);
  run(8, dt => { m.step(dt); stops += m.stopped; });
  assert.equal(stops, 1); assert.equal(m.active, false); assert.equal(m.energy, 0);
});

test('a jump is a cut, not motion', () => {
  const b = bld(), m = new Motion(b); b.x += 100; m.step(1 / 60);
  assert.ok(m.cut && !m.active && m.energy === 0);
});

test('motion is alike at 30, 60 and 144 frames a second', () => {
  const at = hz => {
    const b = bld(), m = new Motion(b); let peak = 0;
    run(1, dt => { b.x += 5 * dt; b.h += 3 * dt; m.step(dt); peak = Math.max(peak, Math.abs(m.sx.x)); }, hz);
    const e = m.energy; run(0.5, dt => m.step(dt), hz);
    const s = { x: 1, v: 0 }; run(0.5, dt => spring(s, 0, 1.1, 0.28, dt), hz);
    return [e, m.energy, peak, s.x];
  };
  const ref = at(144);
  for (const hz of [30, 60]) at(hz).forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 0.08 + Math.abs(ref[i]) * 0.2, `${hz} Hz: ${i} is ${v}, not ${ref[i]}`));
});

test('grip shows within a tenth of a second', () => {
  const b = bld(), m = new Motion(b); b.strain = 1; b.glow = 1;
  run(0.1, dt => m.step(dt));
  assert.ok(m.strain > 0.7 && m.glow > 0.6);
});

test('crowns unfold on a building that rises from nothing', () => {
  const city = new City({ buildings: [{ id: 'a', h: 0 }] }), b = city.get('a'), m = new Motion(b);
  city.to('a', { h: 30 }, 4);
  run(0.5, dt => { city.update(dt); m.step(dt); }); assert.equal(m.sprout, 0);
  run(4 + TUNE.sproutS, dt => { city.update(dt); m.step(dt); }); assert.equal(m.sprout, 1);
});

test('switches in the tuning file turn effects off', () => {
  const b = bld(), m = new Motion(b); Object.assign(TUNE.on, { telescope: false, slide: false, wobble: false });
  try { run(1, dt => { b.h += 4 * dt; b.x += 4 * dt; m.step(dt); }); assert.equal(m.tele + m.slide + m.sx.x, 0); }
  finally { Object.assign(TUNE.on, { telescope: true, slide: true, wobble: true }); }
  assert.ok(TUNE.flickerMaxHz <= 3);
});

// ---------------------------------------------------------------- streets

const grid = () => new City({ seed: 3, grid: { cols: 3, rows: 3 } });
const inside = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

test('a grid gets a pavement per block and roads between', () => {
  const city = grid(), P = planStreets(city);
  assert.equal(P.blocks.length, 9); assert.equal(P.roads.length, 8);
  for (const r of P.roads) { assert.equal(r.cross.length, 4); assert.equal(stretches(r).length, 5); }
  for (const b of city.list) assert.ok(P.blocks.some(k => inside(k, b.x, b.z)));
});

test('hand-placed rows get a road down the middle', () => {
  const L = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) L.push({ x: s * 18, z: i * 16, w: 16, d: 14, h: 20, yaw: -s * Math.PI / 2 });
  const P = planStreets(new City({ buildings: L }));
  assert.equal(P.blocks.length, 2); assert.equal(P.roads.length, 1);
  assert.equal(P.roads[0].axis, 'z'); assert.ok(Math.abs(P.roads[0].at) < 1e-6);
  const f = footprint({ x: 0, z: 0, w: 10, d: 4, yaw: Math.PI / 2 }); assert.ok(Math.abs(f[2] - 2) < 1e-9);
  const Q = planStreets(new City({}), { roads: [{ from: [-50, 0], to: [50, 0], width: 12 }, { from: [0, 0, -50], to: [0, 0, 50] }] });
  assert.equal(Q.roads[0].cross.length, 1);
  assert.equal(planStreets(new City({})).roads.length, 0);
});

test('signals never show green both ways', () => {
  let green = 0;
  for (let t = -30; t < 60; t += 0.25) { const a = aspect(40, -70, 'x', t), b = aspect(40, -70, 'z', t); assert.ok(a === RED || b === RED); green += a === GREEN; }
  assert.ok(green > 0);
});

test('traffic keeps to the right', () => {
  const net = buildNetwork(planStreets(grid()));
  for (const L of net.links) for (const dir of [1, -1]) {
    const [x, z] = lanePoint(L, dir, L.len / 2), mx = (L.a.x + L.b.x) / 2, mz = (L.a.z + L.b.z) / 2;
    const fx = L.dx * dir, fz = L.dz * dir; // right of (fx, fz) is (-fz, fx)
    assert.ok((x - mx) * -fz + (z - mz) * fx > 0);
  }
});

const traffic = (o = {}) => { const t = new Traffic(buildNetwork(planStreets(grid()), o), { seed: 4 }); t.populate(12); return t; };

test('traffic flows, stays on the roads and repeats exactly', () => {
  const P = planStreets(grid()), a = traffic(), b = traffic();
  assert.equal(a.count, 12);
  const onRoad = (x, z) => P.roads.some(r => Math.abs((r.axis === 'x' ? z : x) - r.at) < r.width / 2 + 4);
  run(60, dt => { a.update(dt); for (const c of a.cars) assert.ok(Number.isFinite(c.x + c.z + c.yaw + c.v) && c.v >= 0 && onRoad(c.x, c.z)); }, 30);
  run(60, dt => b.update(dt), 30);
  assert.deepEqual(a.cars.map(c => [c.x, c.z]), b.cars.map(c => [c.x, c.z]));
  const mean = a.cars.reduce((s, c) => s + c.dist, 0) / a.count;
  assert.ok(mean > 120, `traffic crawled ${mean.toFixed(0)} m in a minute`);
});

test('traffic covers the same ground at any frame rate', () => {
  const go = hz => { const t = new Traffic(buildNetwork(planStreets(new City({}), { roads: [{ from: [0, -2000], to: [0, 2000], width: 10 }] })), { seed: 2 }); t.populate(1); run(20, dt => t.update(dt), hz); return t.cars[0].dist; };
  assert.ok(Math.abs(go(30) - go(144)) < go(144) * 0.03);
});

test('traffic stops when the city freezes and moves off again', () => {
  const t = traffic(); run(5, dt => t.update(dt));
  run(0.3, dt => t.update(dt, true)); assert.ok(t.cars.some(c => c.v > 0), 'cars should coast to a halt');
  run(TUNE.freezeS * 1.3 + 3, dt => t.update(dt, true));
  assert.ok(t.cars.every(c => c.v === 0));
  const at = t.cars.map(c => [c.x, c.z]), clock = t.time;
  run(5, dt => t.update(dt, true));
  assert.deepEqual(t.cars.map(c => [c.x, c.z]), at); assert.equal(t.time, clock);
  run(10, dt => t.update(dt, false));
  assert.ok(t.cars.some(c => c.v > 1));
  t.snap(true); assert.ok(t.cars.every(c => c.v === 0));
});

test('drivers stop for someone in the road', () => {
  const t = new Traffic(buildNetwork(planStreets(new City({}), { roads: [{ from: [0, -500], to: [0, 500], width: 10 }] })), { seed: 2 });
  t.populate(1); const c = t.cars[0], p = t.ahead(c, 40, [0, 0, 0]); t.obstacles = [[p[0], p[1], 0.8]];
  run(20, dt => t.update(dt));
  const d = Math.hypot(c.x - p[0], c.z - p[1]);
  assert.ok(c.v < 0.2 && d > c.len / 2 && d < 12, `stopped ${d} m away at ${c.v}`);
});

test('parked cars stand at the kerb of wide roads only', () => {
  assert.equal(parking(buildNetwork(planStreets(grid()))).length, 0);
  const net = buildNetwork(planStreets(new City({}), { roads: [{ from: [0, -100], to: [0, 100], width: 14 }] }));
  const cars = parking(net, { density: 1 }); assert.ok(cars.length > 10);
  for (const c of cars) assert.ok(Math.abs(c.x) > 5 && Math.abs(c.x) < 7);
});

test('furniture keeps to the pavement and out of the way', () => {
  const city = grid(), P = planStreets(city), avoid = [[-40, -40, 40, 40]];
  const L = placeFurniture(P, city.list, { seed: 3, avoid });
  assert.deepEqual(L, placeFurniture(P, city.list, { seed: 3, avoid }));
  assert.ok(L.filter(p => p.kind === 'lamp').length > 10 && new Set(L.map(p => p.kind)).size > 4);
  for (const p of L) {
    assert.ok(FOOT[p.kind] && C.STREET_PROPS.includes(p.kind), p.kind);
    assert.ok(P.blocks.some(b => inside(b, p.x, p.z)), `${p.kind} off the pavement`);
    assert.ok(!inside(avoid[0], p.x, p.z));
    assert.ok(!city.list.some(b => b.contains(p.x, p.z)));
  }
  assert.ok(placeFurniture(P, city.list, { only: ['lamp'] }).every(p => p.kind === 'lamp'));
});

// ---------------------------------------------------------------- the public calls

test('a city view follows the simulation and cleans up', async () => {
  const R = stub(), city = new City({ seed: 3, grid: { cols: 3, rows: 3 }, buildings: [{ id: 'hero', x: 0, z: 300, w: 16, d: 16, h: 20, style2: 'deco' }] });
  const seen = [];
  const v = await C.createCityView(R, city, { fx: { burst: n => seen.push(n), emit: () => ({ set() {}, stop() {} }), debris() {} } });
  assert.equal(v.root.parent, R.world);
  assert.equal(v.stats().buildings, city.list.length);
  assert.ok(v.traffic.count > 0 && v.furniture.count > 0);
  const step = dt => { city.update(dt); v.update(dt, R.camera); };
  R.camera.position.set(0, 5, 340); R.camera.lookAt(0, 10, 300);
  city.to('hero', { h: 40, morph: 0.5, twist: 0.5 }, 2); run(2.5, step, 30);
  const it = v.buildings.items.get(city.get('hero'));
  assert.ok(it.B && seen.length > 0, 'morphing sheds dust');
  city.to('hero', { morph: 1 }, 0.5); run(1, step, 30);
  run(0.2, dt => { step(dt); assert.equal(it.A.style, 'deco'); assert.equal(it.B, null); });
  city.get('hero').morph = 0.5; step(1 / 30); assert.equal(it.A.style, 'tenement'); assert.equal(it.B.style, 'deco');
  city.get('hero').style = 'gothic'; city.get('hero').morph = 0; run(TUNE.restyleS + 0.5, step, 30); assert.equal(it.A.style, 'gothic');
  city.add({ id: 'late', x: 40, z: 300, h: 12 }); step(1 / 30); assert.equal(v.stats().buildings, city.list.length);
  city.list.pop(); step(1 / 30); assert.equal(v.stats().buildings, city.list.length);
  assert.ok(v.buildings.tables.b.data.every(Number.isFinite));
  v.set({ skyline: false, daylight: 1, wet: 0, traffic: 0.5, chaos: 1 }); v.sprout('hero'); v.blackout(null, 1); step(1 / 30);
  city.frozen = true; run(5, step, 30); assert.ok(v.traffic.cars.every(c => c.v === 0));
  const k = v.plan.blocks[0]; assert.ok(Math.abs(v.groundAt(k[0] + 1, k[1] + 1) - TUNE.kerbM) < 1e-9);
  v.dispose(); v.dispose(); v.update(0.1);
  assert.equal(R.world.children.length, 0); assert.equal(R.lights.size, 0);
});

test('view options switch off streets, traffic and ground', async () => {
  const R = stub(), v = await C.createCityView(R, grid(), { streets: false, traffic: false, skyline: false });
  assert.equal(v.traffic, null); assert.equal(v.furniture, null); assert.equal(v.groundAt(0, 0), 0);
  v.dispose();
  const w = await C.createCityView(R, new City({ ground: null, buildings: [{ id: 'a' }] }));
  assert.equal(w.root.getObjectByName('city:streets'), undefined); w.dispose();
});

test('a tower keeps its shape when a task takes hold of it', async () => {
  const R = stub(), city = new City({ buildings: [{ id: 'a', style: 'deco', w: 20, d: 20, h: 60 }, { id: 'b', x: 50, w: 8, d: 8, h: 2, tunable: true }] });
  city.get('a').tunable = true;
  const v = await C.createCityView(R, city, { streets: false, traffic: false }), P = id => v.buildings.items.get(city.get(id)).A.P;
  assert.equal(P('a').walk, false); assert.equal(P('b').special, 'lift');
  const was = P('a'); city.get('a').tunable = false; v.update(0.1); assert.equal(P('a'), was);
  v.dispose();
});

test('only masses driven into each other grind', async () => {
  const R = stub(), city = new City({ buildings: [{ id: 'a', x: 0, w: 10, d: 10 }, { id: 'b', x: 10.2, w: 10, d: 10 }, { id: 'c', x: -30, w: 10, d: 10 }] });
  const v = await C.createCityView(R, city, { streets: false, traffic: false }), it = id => v.buildings.items.get(city.get(id));
  const step = dt => { city.update(dt); v.update(dt, R.camera); };
  city.to('a', { h: 40 }, 2); run(1, step, 30); assert.equal(it('a').contact, null);
  city.to('c', { x: -8 }, 3); run(2.9, step, 30); assert.ok(it('c').contact);
  v.dispose();
});

test('150 buildings stay well inside the draw budget', async () => {
  const R = stub('high'); R.q.level = 0; // the cheapest materials; the count of batches is what matters below
  const city = new City({ seed: 8, grid: { cols: 7, rows: 7 } }); assert.ok(city.list.length >= 120);
  const v = await C.createCityView(R, city);
  v.buildings.level = 3; v.buildings.qk = 1; v.buildings.started = false;
  for (const b of city.list.slice(0, 20)) city.to(b, { h: b.h + 10 }, 3);
  run(1, dt => { city.update(dt); v.update(dt, R.camera); }, 10);
  let calls = 0; v.root.traverseVisible(o => { if (o.isMesh) calls++; });
  assert.ok(v.stats().near > 3); assert.ok(calls < 250, `${calls} draw calls`);
  v.dispose();
});

test('every vehicle has seats, moves and can be cloned', async () => {
  const R = stub(), size = { bus: [2.5, 3, 10], truck: [2.3, 2.8, 6.5], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] };
  for (const kind of C.VEHICLES) {
    const o = await C.vehicle(R, kind, { lod: 0, beam: true }), u = o.userData;
    assert.equal(u.kind, kind);
    assert.ok(Array.isArray(u.seats) && u.seats.length >= 2, kind);
    assert.equal(u.seats.drive, u.seats[0]); assert.equal(u.seatMap.pass, u.seats[1]);
    assert.equal(u.seatYaw.length, u.seats.length);
    for (const s of u.seats) assert.ok(Math.abs(s[0]) < u.size[0] / 2 && Math.abs(s[2]) < u.size[2] / 2 && s[1] > 0 && s[1] < u.size[1], `${kind} seat outside`);
    const want = size[kind] || [1.9, 1.6, 4.8];
    assert.ok(Math.abs(u.size[0] - want[0]) < 0.3 && Math.abs(u.size[2] - want[2]) < 0.6, `${kind} is ${u.size}`);
    run(0.5, dt => u.update(dt, { speed: 8, lights: 1, door: 1 }));
    u.set({ lights: 0, open: 0 });
    assert.ok(o.clone().userData.seats.length);
    u.dispose(); u.dispose();
  }
  const car = await C.vehicle(R, 'taxi');
  assert.equal(car.userData.kind, 'cab'); assert.ok(car.userData.seats.back2);
  assert.ok(Math.abs(car.userData.seat('drive', 0.45)[1] - (car.userData.seats[0][1] - 0.45)) < 1e-9);
  car.userData.dispose();
  assert.equal((await C.vehicle(R, 'truck', { color: 0xa01810 })).userData.model, 'fireTruck');
  assert.equal(R.lights.size, 0);
});

test('parked cars are one piece until something moves them', async () => {
  const R = stub(), op = { t: 'car', x: 5, z: 9, lod: 0, beam: true };
  const a = await C.vehicle(R, 'sedan', op); R.world.add(a); a.userData.update(0, { speed: 0, lights: 0 });
  assert.deepEqual(Object.keys(a.userData.parts), ['body']);
  const g = new THREE.Group(); g.userData.dynamic = true; R.world.add(g);
  const b = await C.vehicle(R, 'sedan', op); g.add(b);
  assert.ok(b.userData.parts.doorL && b.userData.parts.body.parent === b);
  a.userData.update(0.1, { speed: 5, door: 1 }); assert.ok(a.userData.parts.doorL);
  a.userData.dispose(); b.userData.dispose(); assert.equal(R.lights.size, 0);
});

test('every street prop loads and answers', async () => {
  const R = stub(), P = await load('streetprops.bin');
  for (const kind of C.STREET_PROPS) {
    assert.ok(P.models[kind], kind);
    const o = await C.streetProp(R, kind, { lod: 0, light: true }), u = o.userData;
    assert.equal(u.kind, kind); assert.equal(u.size.length, 3);
    u.set({ on: 0, open: 1, state: 'green' }); u.set({ on: 1 }); u.update(0.1);
    o.clone(); u.dispose();
  }
  const f = await C.streetProp(R, 'fence', { length: 10 }); assert.equal(f.children.length, 5); f.userData.dispose();
  assert.equal(R.lights.size, 0);
});

test('props left behind by an earlier set are freed', async () => {
  const R = stub(), a = await C.streetProp(R, 'lamp', { light: true }); R.world.add(a);
  const keep = await C.vehicle(R, 'sedan'); R.world.add(keep);
  assert.equal(R.lights.size, 1);
  R.world.remove(a); R.set = {};
  const b = await C.streetProp(R, 'hydrant');
  assert.equal(R.lights.size, 0); assert.equal(keep.parent, R.world);
  b.userData.dispose(); keep.userData.dispose();
});

test('vistas answer to their settings and measure as documented', async () => {
  const R = stub();
  const radius = root => { const bb = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse(m => { if (m.isMesh && m.geometry) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; if (b && !b.isEmpty()) bb.union(b.clone().applyMatrix4(m.matrixWorld)); } }); return Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2; };
  for (const kind of C.VISTAS) {
    const v = await C.createVista(R, kind, { light: true });
    assert.equal(v.kind, kind); assert.equal(v.root.parent, R.world);
    if (kind === 'orbit') assert.ok(Math.abs(radius(v.root) - C.ORBIT_RADIUS) < 0.01);
    if (kind === 'model') assert.ok(Math.abs(radius(v.root) - 2) < 0.01);
    v.set({ tilt: 1, ocean: 0.5, breach: 1, dawn: 0.5, shore: 1, chaos: 1, mark: 1, markAt: [0.5, 0.5], pulse: 1 });
    run(1, dt => v.update(dt, R.camera), 10);
    if (kind === 'orbit') { assert.equal(v.state.ocean, 0.5); assert.ok(v.disc.quaternion.w < 1); assert.equal(v.anchors.breach[2], C.ORBIT_RADIUS); }
    v.dispose();
  }
  // in a set the shore waits for its own task
  const v = await C.createVista(R, 'orbit', { t: 'vista' }), land = () => v.root.getObjectByName('shore').visible;
  v.set({ ocean: 1 }); v.update(0.1); assert.equal(land(), false);
  v.set({ shore: 0.5 }); v.update(0.1); assert.equal(land(), true);
  v.dispose();
  assert.equal(R.world.children.length, 0); assert.equal(R.lights.size, 0);
});

test('assets fit the budget and the code is repeatable', () => {
  const bytes = readdirSync(ASSETS).reduce((n, f) => n + statSync(new URL(f, ASSETS)).size, 0);
  assert.ok(bytes < 8e6, `${bytes} bytes`);
  const dir = new URL(G + 'city/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/Math\.random|Date\.now|performance\.now|setTimeout|setInterval/.test(s), `${f} is not repeatable`);
  }
});

test('a set may settle choices of a building', () => {
  const P = plan(bld({ style: 'deco', w: 24, d: 24, h: 20, arch: { planH: 120, col: 0x123456, base: 'none', blade: false, crown: 'clock' } }), 'deco');
  assert.equal(P.H, 120); assert.equal(P.col, 0x123456); assert.equal(P.base, 'none'); assert.equal(P.crown, 'clock'); assert.ok(P.tiers.length > 1);
  sound(emit(P, { ...ctx(), lod: 0, storeys: 4 }), 'settled');
  assert.equal(plan(bld({ arch: { col: 1 }, arch2: { col: 2 } }), 'gothic', { salt: 1 }).col, 2);
  const Q = plan(bld({ style: 'tenement', w: 14, d: 14, h: 15, arch: { base: 'none', ground: 4.6 } }), 'tenement'), C2 = new Courses(Q.G, Q.S0, Q.top); C2.reset(15);
  assert.equal(Q.G, 4.6); assert.ok(Math.abs(C2.G - 4.6) < 1e-6);
  assert.deepEqual(planStreets({ list: [] }, { roads: [], plazas: [[0, 0, 5, 5]] }).plazas, [[0, 0, 5, 5]]);
});

test('traffic makes room for an escorted car', () => {
  const roads = [{ axis: 'z', at: 0, from: -300, to: 900, width: 14, lane: 3 }, ...[0, 100, 200, 300, 400, 500, 600].map(at => ({ axis: 'x', at, from: -120, to: 120, width: 10 }))];
  const net = buildNetwork(planStreets(new City({}), { roads }), { park: true, signalShare: 1 });
  assert.equal(net.links[0].off, 3);
  assert.ok(parking(net, { density: 1, clear: [[-8, 0, 0, 200]] }).every(c => !(c.x < 0 && c.z > 0 && c.z < 200)));
  const e = { x: -3, z: -30, yaw: 0, v: 11 }, t = new Traffic(net, { seed: 5, escort: e });
  t.populate(12, [e.x, e.z + 30]);
  assert.equal(aspect(0, 0, 'z', 15, e), GREEN); assert.equal(aspect(0, 0, 'x', 15, e), RED);
  let passed = new Set(), worst = 1e9;
  run(50, dt => {
    e.z += e.v * dt; t.focus = [e.x, e.z + 30]; t.update(dt);
    for (const c of t.cars) { worst = Math.min(worst, Math.hypot(c.x - e.x, (c.z - e.z) * 0.5)); if (Math.abs(c.z - e.z) < 3 && c.x > 0 && c.x < 6) passed.add(c.id); }
  }, 30);
  assert.ok(worst > 2.5, `came within ${worst}`); assert.ok(passed.size >= 3, `${passed.size} cars passed`);
});
