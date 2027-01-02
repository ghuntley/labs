import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack } from '../runtime/core/pack.js';
import { install, plan, RECIPES, Catalog, matches, TUNING, xformCollider } from '../runtime/build/index.js';
import { polygon, inside } from '../runtime/build/plan.js';
import { fitTextures } from '../runtime/build/scene.js';
import { flamesCovered } from '../runtime/build/fixtures.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets');
const assets = {
  pack: f => readPack(fs.readFileSync(path.join(ROOT, f))),
  async texture(f) { assert.ok(fs.existsSync(path.join(ROOT, f)), `missing ${f}`); const t = new THREE.Texture({ width: 64, height: 64 }); t.name = f; return t; },
  trim() {},
};
registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ color: new THREE.Color(...(p.color || [1, 1, 1])) }));
registerMaterial('gl', 'unlit', () => new THREE.MeshBasicMaterial());
async function setup(tier = 'high', impl) {
  const engine = new Engine({ tier, impl, fixedStep: true }); engine.assets = assets;
  return { engine, build: await install(engine, { base: 'build/' }) };
}

// A synthetic catalogue wide enough to exercise every layer of the solver.
const E = (id, role, size, o = {}) => ({ id, role, theme: 'domestic', themes: ['domestic'], era: ['modern'], tags: [], mount: 'floor', size, tris: [1000], solid: true,
  bounds: o.mount === 'wall' ? [-size[0] / 2, -size[1] / 2, 0, size[0] / 2, size[1] / 2, size[2]] : o.mount === 'ceiling' ? [-size[0] / 2, -size[1], -size[2] / 2, size[0] / 2, 0, size[2] / 2] : [-size[0] / 2, 0, -size[2] / 2, size[0] / 2, size[1], size[2] / 2], ...o });
const top = (w, d, y, clear = 9) => ({ y, rect: [-w / 2, -d / 2, w / 2, d / 2], clear });
const CAT = [
  E('sofa', 'sofa', [2, 0.8, 0.9]), E('arm', 'seat', [0.8, 0.9, 0.8], { tags: ['armchair'] }), E('chair', 'seat', [0.45, 0.9, 0.45], { tags: ['chair'] }),
  E('ct', 'coffee_table', [1.1, 0.4, 0.6], { tops: [top(1, 0.5, 0.4)] }), E('st', 'side_table', [0.5, 0.6, 0.5], { tops: [top(0.45, 0.45, 0.6)] }),
  E('desk', 'desk', [1.4, 0.75, 0.7], { tops: [top(1.3, 0.6, 0.75)] }), E('cab', 'cabinet', [1.5, 0.8, 0.45], { tops: [top(1.4, 0.4, 0.8)] }),
  E('shelf', 'shelf', [1.2, 2, 0.35], { tops: [0.1, 0.5, 0.9, 1.3].map(y => top(1.1, 0.3, y, 0.35)) }),
  E('rug', 'rug', [2.6, 0.01, 1.8], { solid: false }), E('flamp', 'lamp_floor', [0.4, 1.6, 0.4]), E('plant', 'plant', [0.5, 1.2, 0.5]),
  E('lamp', 'lamp', [0.25, 0.45, 0.25], { mount: 'surface' }), E('mug', 'vessel', [0.1, 0.1, 0.1], { mount: 'surface' }), E('book', 'book', [0.2, 0.04, 0.15], { mount: 'surface' }),
  E('row', 'book', [0.35, 0.25, 0.2], { mount: 'surface', tags: ['books'] }), E('paper', 'paper', [0.21, 0.01, 0.3], { mount: 'surface', solid: false }),
  E('art1', 'art', [0.9, 0.7, 0.04], { mount: 'wall' }), E('art2', 'art', [0.6, 0.7, 0.04], { mount: 'wall' }), E('ceil', 'lamp_ceiling', [0.4, 0.6, 0.4], { mount: 'ceiling' }),
  E('hidden', 'sofa', [2, 0.8, 0.9], { manual: true }),
];
const ROOM = { recipe: 'living_room', seed: 'a', footprint: [-3.5, -3, 3.5, 3], height: 3, openings: [{ kind: 'door', at: [3.5, 1.5], w: 1 }, { kind: 'window', at: [0, -3], w: 1.4, h: 1.6, sill: 0.9 }], marks: { start: [-1, 0, 1] } };

test('catalogue queries', () => {
  const c = new Catalog(CAT);
  assert.equal(c.list('#seat').length, 2); assert.equal(c.list('art*').length, 2); assert.equal(c.list({ role: 'seat', tag: 'chair' })[0].id, 'chair');
  assert.equal(c.pick('#art', 3).id, c.pick('#art', 3).id); assert.equal(c.pick('nope'), null);
  assert.ok(matches(CAT[0], { era: 'modern', maxSize: 3 })); assert.ok(!matches(CAT[0], { era: 'medieval' }));
});

test('footprints', () => {
  const P = polygon([[0, 0, 4, 2], [0, 2, 2, 4]]);
  assert.equal(P.length, 6); assert.ok(inside(P, 1, 3)); assert.ok(!inside(P, 3, 3));
});

test('dressing is deterministic and furnishes every layer', () => {
  const a = plan(ROOM, CAT), b = plan(ROOM, CAT);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.items, plan({ ...ROOM, seed: 'b' }, CAT).items);
  const layers = new Set(a.items.map(i => i.layer));
  for (const l of ['furniture', 'clutter', 'wall', 'ceiling']) assert.ok(layers.has(l), l);
  assert.ok(a.items.some(i => i.id === 'sofa')); assert.ok(!a.items.some(i => i.id === 'hidden'));
  assert.equal(a.items.filter(i => i.id === 'art1').length <= 1, true);
  assert.ok(a.paths.length > 0); assert.ok(a.marks.lounge);
});

test('dressing keeps doors, marks and clear zones free and stays inside', () => {
  const by = Object.fromEntries(CAT.map(e => [e.id, e]));
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = plan({ ...ROOM, seed, keepClear: [[0.5, -1, 1.5, 0]] }, CAT);
    const solids = r.items.filter(i => (i.layer === 'furniture' || i.layer === 'floor') && by[i.id].solid);
    for (const i of solids) {
      const [x, , z] = i.pos, rad = Math.min(by[i.id].size[0], by[i.id].size[2]) / 2;
      assert.ok(x > -3.5 && x < 3.5 && z > -3 && z < 3, `${i.id} inside`);
      assert.ok(Math.hypot(x + 1, z - 1) > 0.55 + rad * 0.8, `${i.id} clear of mark`);
      assert.ok(!(x > 2.6 && Math.abs(z - 1.5) < 0.5), `${i.id} clear of door`);
      assert.ok(!(x > 0.5 && x < 1.5 && z > -1 && z < 0), `${i.id} clear of zone`);
    }
    for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
      const A = solids[i], B = solids[j], ra = Math.min(by[A.id].size[0], by[A.id].size[2]) / 2, rb = Math.min(by[B.id].size[0], by[B.id].size[2]) / 2;
      assert.ok(Math.hypot(A.pos[0] - B.pos[0], A.pos[2] - B.pos[2]) > (ra + rb) * 0.75, `${A.id} overlaps ${B.id}`);
    }
    for (const i of r.items.filter(i => i.layer === 'clutter')) {
      const host = r.items[i.on]; assert.ok(host, 'clutter has a host');
      if (i.id === 'row') assert.equal(host.id, 'shelf');
      assert.ok(by[host.id].tops.some(t => Math.abs(t.y - i.pos[1]) < 1e-3));
    }
  }
});

test('anchors, layers, budgets and every recipe', () => {
  const r = plan({ ...ROOM, anchors: [{ prop: 'desk', at: [1, -2.6], yaw: 0 }], layers: { furniture: 0, wall: 0, ceiling: 0, floor: 0 } }, CAT);
  assert.deepEqual(r.items[0].pos, [1, 0, -2.6]); assert.ok(r.items.slice(1).every(i => i.layer === 'clutter')); assert.ok(r.items.length > 1);
  assert.ok(plan({ ...ROOM, budget: { items: 5 } }, CAT).items.length <= 5);
  assert.ok(!plan({ ...ROOM, avoid: ['#plant'] }, CAT).items.some(i => i.id === 'plant'));
  for (const recipe of Object.keys(RECIPES)) assert.ok(Array.isArray(plan({ ...ROOM, recipe }, CAT).items), recipe);
  const L = plan({ recipe: 'living_room', footprint: [[0, 0, 6, 3], [0, 3, 3, 6]] }, CAT); assert.ok(L.items.length > 0);
});

test('props load, expose sockets and switch LOD', async () => {
  const { engine, build } = await setup();
  assert.equal(engine.services.build, build); assert.ok(build.has('mug_ceramic')); assert.equal(build.list('#seat').length, 1);
  assert.equal(build.spawn('chair_dining'), null);
  const p = await build.prop('chair_dining'); engine.scene.add(p);
  const b = p.userData.build; assert.ok(p.userData.sockets.seat); assert.ok(b.socket('seat').isObject3D);
  b.setLod(2); assert.equal(b.mesh.geometry.userData.lod, 2);
  b.setLod('auto'); engine.camera.position.set(0, 1, 1); build.refresh(); assert.equal(b.mesh.geometry.userData.lod, 0);
  engine.camera.position.set(0, 1, 60); build.refresh(); assert.equal(b.mesh.geometry.userData.lod, 2);
  const q = build.spawn('chair_dining', { tint: [1, 0, 0] }); assert.equal(q.userData.build.mesh.material.color.g, 0); assert.equal(b.mesh.material.color.g, 1);
  const held = await build.prop('mug_ceramic', { held: true }); assert.equal(held.userData.hold, 'cup'); assert.ok(Math.hypot(...held.userData.sockets.grip) < 1e-6);
  b.dispose(); q.userData.build.dispose(); held.userData.build.dispose(); assert.equal(build.stats().live, 0);
  await assert.rejects(build.prop('#nothing'));
});

test('lamps light and effects replace stand-in flames', async () => {
  const added = []; const { engine, build } = await setup('high', { addLight: d => { added.push(d); return { remove() { added.splice(added.indexOf(d), 1); } }; } });
  const fx = []; engine.services.fx = { attach: (n, o, k) => { fx.push([n, k.socket]); return { stop() {} }; } };
  const c = await build.prop('candles_few'); engine.scene.add(c); build.refresh();
  assert.equal(added.length, 1); assert.equal(fx[0][0], 'candle'); assert.equal(fx[0][1], 'flame');
  assert.ok([].concat(c.userData.build.mesh.material).some(m => !m.visible));
  c.userData.build.dispose(); assert.equal(added.length, 0);
});

test('instances', async () => {
  const { engine, build } = await setup();
  const g = build.instance('mug_ceramic', [{ pos: [0, 0, 0] }, { pos: [1, 0, 0], yaw: 1 }, { pos: [0, 0, 500] }], { tints: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] });
  engine.scene.add(g); engine.camera.position.set(0, 0, 1); await g.ready; build.refresh();
  assert.equal(g.children.reduce((n, m) => n + m.count, 0), 2);
  g.setMatrices([{ pos: [0, 0, 0] }]); assert.equal(g.children.reduce((n, m) => n + m.count, 0), 1);
  g.dispose(); assert.equal(g.parent, null);
});

test('runtime dressing populates and disposes', async () => {
  const { engine, build } = await setup();
  const h = await build.dress({ recipe: { theme: 'domestic', clutter: 'home', groups: [{ id: 't', at: 'wall', main: '#side_table', with: [{ q: '#lamp', rel: 'on', at: 'center' }, { q: '#chair', rel: 'side', n: 2 }] }] }, footprint: [-2, -2, 2, 2], seed: 2 });
  assert.ok(h.items.length >= 3); assert.ok(h.colliders.length >= 2); assert.ok(h.lights.length >= 1); assert.ok(h.root.children.length > 0);
  h.dispose(); assert.equal(h.root.parent, null); assert.equal(build.stats().live, 0);
  const host = new THREE.Group(), fl = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6)); fl.position.y = -0.05; const tb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 0.8)); tb.position.y = 0.375; host.add(fl, tb);
  const r = build.plan({ from: host, recipe: 'living_room', layers: { furniture: 0, clutter: 2, wall: 0 } });
  assert.ok(r.items.length > 0 && r.items.every(i => Math.abs(i.pos[1] - 0.75) < 0.01));
  assert.equal(engine.scene.children.length, 0);
});

test('baked scenes load on the kit path and the fallback path', async () => {
  const calls = { lights: [] };
  const impl = { setIrradiance: v => (calls.vol = v), setEnvironment: e => (calls.env = e), setLook: l => (calls.look = l), addProbe: p => ((calls.probe = p), { remove() {} }), addLight: l => (calls.lights.push(l), { remove() {} }) };
  let { engine, build } = await setup('high', impl);
  const s = await build.scene('build/scenes/sample');
  assert.ok(s.marks.start && s.cameras.main && s.layout.footprint);
  calls.vol = calls.env.gi;
  assert.equal(calls.vol.sh.length, calls.vol.dims.reduce((a, b) => a * b) * 12);
  assert.ok(calls.env.indoor && calls.env.sun.intensity > 0 && calls.probe.data.rgb.length > 0);
  assert.ok(calls.lights.length && calls.lights.every(l => l.baked));
  let n = 0; s.root.traverse(o => { if (o.isMesh) { n++; for (const m of [].concat(o.material)) assert.ok(m.isMaterial); } }); assert.ok(n >= 2);
  s.dispose(); assert.equal(calls.vol, null);
  ({ engine, build } = await setup('low'));
  const f = await build.scene('build/scenes/sample/scene.bin');
  let sun = 0; f.root.traverse(o => { if (o.isDirectionalLight) sun++; }); assert.equal(sun, 1);
  f.dispose(); assert.equal(engine.scene.children.length, 0);
});

test('tiers scale cost', async () => {
  for (const k of ['lodRatio1', 'cullRatio', 'texMaxPx', 'dressTris', 'maxLights']) for (let i = 1; i < 5; i++) assert.ok(TUNING[k][i] >= TUNING[k][i - 1], k);
  const { build } = await setup('min'); const p = await build.prop('chair_dining');
  assert.equal(p.userData.build.mesh.castShadow, false); assert.equal(p.userData.build.mesh.material.normalMap, null); assert.equal(p.userData.build.mesh.geometry.userData.lod, 2);
  const c = xformCollider({ type: 'box', c: [1, 0, 0], h: [1, 1, 1] }, new THREE.Matrix4().makeRotationY(Math.PI / 2)); assert.ok(Math.abs(c.c[2] + 1) < 1e-6);
});

test('scene textures fit a memory budget and baked scenery thins on low tiers', async () => {
  const sizes = { 'a_a.webp': [2048, 2048], 'a_n.webp': [2048, 2048], 'a_o.webp': [2048, 2048], 'b_a.webp': [512, 256] };
  const caps = fitTextures(sizes, 20), mb = [...caps].reduce((s, [f, c]) => s + c * c * (Math.min(...sizes[f]) / Math.max(...sizes[f])) * 5.33, 0) / 1048576;
  assert.ok(mb <= 20); assert.ok(caps.get('a_a.webp') >= caps.get('a_n.webp')); assert.equal(caps.get('b_a.webp'), 512);
  assert.equal(fitTextures(sizes, 1000).get('a_n.webp'), 2048); assert.ok(!fitTextures(sizes, 1000, 256, true).has('a_n.webp'));
  const count = async tier => {
    const { build } = await setup(tier); const s = await build.scene('build/scenes/sample'); let n = 0;
    s.root.traverse(o => { if (o.isMesh) n += o.geometry.groups.reduce((a, g) => a + g.count, 0) / 3; }); s.dispose(); return n;
  };
  const hi = await count('high'), lo = await count('min'); assert.ok(lo > 0 && lo < hi, `${lo} < ${hi}`);
});

test('stand-in flames stay unless fx can replace every one', async () => {
  const shown = root => { let n = 0; root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.userData.prop?.flame && m.visible) n++; }); return n; };
  const { engine, build } = await setup(); const live = new Set();
  const spawn = (n, o) => { const h = { o, alive: true, stop() { live.delete(h); } }; live.add(h); return h; };
  engine.services.fx = { info: () => ({ ready: false }), attach: (n, t, o) => spawn(n, o), spawn };
  const a = await build.prop('candles_few'); engine.scene.add(a); build.refresh();
  assert.equal(live.size, 0); assert.equal(shown(a), 1); a.userData.build.dispose();
  engine.services.fx.info = () => ({ ready: true });
  const r = await build._fetch('candles_few');
  assert.ok(flamesCovered(r.geom, r.info.fx)); assert.ok(!flamesCovered(r.geom, r.info.fx.slice(1)));
  const pop = await build.populate([{ id: 'candles_few', pos: [0, 0, 0] }, { id: 'candles_few', pos: [1, 0, 0] }], engine.scene);
  assert.equal(live.size, 6); assert.equal(shown(engine.scene), 0); assert.ok([...live].every(h => h.o.light === false));
  pop.dispose(); assert.equal(live.size, 0);
  const many = await build.populate(Array.from({ length: 10 }, (_, i) => ({ id: 'candles_few', pos: [i, 0, 0] })), engine.scene);
  assert.equal(live.size, 0); assert.ok(shown(engine.scene) > 0); many.dispose();
});

test('props join the occluder fade except in a hand', async () => {
  const seen = []; const { build } = await setup('high', { lit: (o, h) => { seen.push(h.cutaway); return new THREE.MeshStandardMaterial(); } });
  await build.prop('chair_dining'); assert.ok(seen.length && seen.every(c => c === true));
  assert.equal((await build.prop('mug_ceramic', { held: true })).userData.kit.cutaway, false);
});
