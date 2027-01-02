// The baked sets and the courses: complete assets, and scenes that build and run without a GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../games/neuromancer/js/story/index.js';
import { walk, calls } from '../../games/neuromancer/core/script.js';
import { T } from '../../games/neuromancer/core/tuning.js';
import { WHEELS, PHONES, splitWheels, splitHandset } from '../../games/neuromancer/js/gfx/world/parts.js';
import { LAYOUTS } from '../../games/neuromancer/core/layouts.js';
import { Course, COURSES, coursePilot } from '../../games/neuromancer/core/course.js';
import { MOODS } from '../../games/neuromancer/js/synth.js';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';
import { parsePack } from '../../games/neuromancer/js/gfx/assets.js';
import { makeNoise, LITE } from '../../games/neuromancer/js/gfx/materials.js';
import { QUALITY, TIERS } from '../../games/neuromancer/js/gfx/quality.js';
import { BUILT } from '../../games/neuromancer/js/gfx/world/index.js';
import { BUDGET, fileOf, hasWorld } from '../../games/neuromancer/js/gfx/world/world.js';
import { buildWorldSet } from '../../games/neuromancer/js/gfx/world/set.js';
import { decodeGeo, decodeLight, decodeSH, encHdr, HDR } from '../../games/neuromancer/js/gfx/world/codec.js';
import { gradeFigure, makeLight } from '../../games/neuromancer/js/gfx/world/light.js';
import { Renderer } from '../../games/neuromancer/js/gfx/renderer.js';
import { Fx } from '../../games/neuromancer/js/gfx/fx.js';
import { CourseView } from '../../games/neuromancer/js/gfx/course.js';
import { THEMES } from '../../games/neuromancer/js/gfx/course/matrix.js';

const root = new URL('../../games/neuromancer/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const has = f => existsSync(new URL('assets/' + f, root));
const list = d => readdirSync(new URL('assets/' + d, root));
const packs = new Map();
const pack = f => { if (!packs.has(f)) { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); packs.set(f, parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return packs.get(f); };
const scenes = CHAPTERS.flatMap(c => c.scenes);

// A browser just real enough for the loaders.
const missing = [];
globalThis.fetch = async url => {
  const f = fileURLToPath(String(url).split('?')[0]);
  if (!existsSync(f)) { missing.push(f); return new Response('', { status: 404 }); }
  return new Response(readFileSync(f));
};
globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} });
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
makeNoise();

function stub(tier = 'min') {
  const R = Object.create(Renderer.prototype), q = { ...QUALITY[tier] };
  LITE.on = !!q.lite;
  const r = { capabilities: { getMaxAnisotropy: () => 4 }, autoClear: true, coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, setRenderTarget() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, render() {}, clear() {}, shadowMap: {} };
  Object.assign(R, { tier, q, r, post: { type: THREE.HalfFloatType, env: null }, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1500), sun: new THREE.DirectionalLight(), lights: [],
    grade: {}, fx: {}, sunDir: new THREE.Vector3(0, 1, 0), lamps: [], extra: [], env: async () => null });
  return R;
}

function checkTex(table, where) {
  for (const [n, e] of Object.entries(table)) {
    assert.ok(has(`world/tex/${n}.webp`), `${where}: ${n}`);
    if (!e.flat) assert.ok(has(`world/tex/${n}_n.webp`), `${where}: ${n}_n`);
    if (e.d || e.mm) assert.ok(has(`world/tex/${n}_x.webp`), `${where}: ${n}_x`);
  }
}

test('every place in the story is baked', () => {
  const want = new Set(scenes.map(s => fileOf(s.set, s.variant || '')));
  for (const f of want) assert.ok(BUILT.has(f), `${f} is not baked`);
  for (const f of BUILT) assert.ok(want.has(f) || f.startsWith('t_'), `${f} is unused`);
  assert.deepEqual(list('world/set').filter(f => f.endsWith('.lit.bin')).map(f => f.slice(0, -8)).sort(), [...BUILT].sort());
  assert.ok(hasWorld('ninsei', ''));
});

test('baked sets are complete and consistent', () => {
  const synth = src('js/synth.js'), dress = new Set([...src('js/gfx/world/dress.js').matchAll(/case '(\w+)'/g)].map(m => m[1]));
  const geos = new Set(), kit = new Set();
  for (const f of BUILT) {
    const pk = pack(`world/set/${f}.lit.bin`), L = pk.meta, m = L.meta;
    geos.add(L.geo);
    for (const k of ['lm', 'ls']) if (L[k]) assert.ok(has(`world/set/${f}_${k}.webp`), `${f} ${k}`);
    if (L.lm) assert.ok(has(`world/set/${f}_ld.webp`), `${f} ld`);
    if (L.sky) assert.ok(has(L.sky.f ? `world/sky/${L.sky.f}.webp` : `world/set/${f}_sky.webp`), `${f} sky`);
    if (m.look.sky?.land) assert.ok(has(`world/sky/${m.look.sky.land}.webp`));
    const gp = pack(`world/set/${L.geo}.bin`), G = gp.meta;
    checkTex(G.tex, f); for (const k of G.kit) kit.add(k);
    const inst = G.inst[1] ? gp.f32(G.inst) : new Float32Array(0), n = inst.length / 13;
    assert.equal(L.ik.length, n, f);
    let s = 0, p = 0;
    for (let i = 0; i < n; i++) { const K = pack(`world/kit/${G.kit[inst[i * 13]]}.bin`).meta; if (L.ik[i] === 's') s += K.np; else p++; }
    assert.equal(decodeLight(pk, L.is)?.n || 0, s, `${f}: samples`); assert.equal(decodeSH(pk, L.ip)?.n || 0, p, `${f}: probes`);
    if (G.vl) assert.equal(decodeLight(pk, L.vl).n, G.vl.np, f);
    assert.equal(decodeSH(pk, L.vol.ind).n, L.vol.n[0] * L.vol.n[1] * L.vol.n[2], f);
    for (const k of L.keys || []) assert.ok([...k.p, ...k.c, k.r].every(Number.isFinite), f);
    for (const e of m.fx || []) assert.ok(dress.has(e.k), `${f}: ${e.k}`);
    if (f.startsWith('t_')) { assert.ok(m.wrap > 0); continue; }
    assert.ok(MOODS[m.music], `${f}: music ${m.music}`);
    assert.match(synth, new RegExp(`\\b${m.amb}: \\(\\) =>`), `${f}: ambience ${m.amb}`);
    assert.ok(m.vista?.pos?.length === 3 && m.vista.at.length === 3, `${f}: vista`);
  }
  for (const g of list('world/set')) if (!g.endsWith('.lit.bin') && g.endsWith('.bin')) assert.ok(geos.has(g.slice(0, -4)), `unused ${g}`);
  const code = ['js/gfx/course.js', ...readdirSync(new URL('js/gfx/course/', root)).map(f => 'js/gfx/course/' + f)].map(src).join('\n');
  for (const k of list('world/kit').map(f => f.slice(0, -4))) {
    checkTex(pack(`world/kit/${k}.bin`).meta.tex, k);
    assert.ok(kit.has(k) || k.startsWith('c_'), `unused piece ${k}`);
    if (!kit.has(k) && !Object.values(COURSES).some(c => 'c_' + c.craft === k)) assert.ok(code.includes(`'${k}'`), `unused piece ${k}`);
  }
  for (const [, k] of code.matchAll(/'(c_\w+)'/g)) assert.ok(has(`world/kit/${k}.bin`), k);
});

test('geometry decodes to sane triangles', () => {
  for (const f of ['world/kit/c_kuang.bin', 'world/kit/c_cart.bin']) {
    const pk = pack(f), g = decodeGeo(pk, pk.meta);
    assert.ok(g.P.every(Number.isFinite) && g.N.every(Number.isFinite));
    for (const I of g.lods) for (const i of I) if (i >= g.n) assert.fail(f);
    assert.ok(g.lods.at(-1).length < g.lods[0].length / 2);
  }
  const pk = pack('world/set/chat.bin'), g = decodeGeo(pk, pk.meta.lm);
  assert.equal(g.lm.length, g.n * 2);
  for (const v of [0.01, 0.5, 3, 20]) assert.ok(Math.abs(HDR[encHdr(v)] - v) / v < 0.06);
});

test('sets provide what the scripted effects need', () => {
  const need = { screen: 'screen', shatter: 'screen', kickcrab: '@crab', headshow: 'head', phones: 'phones', holo: 'holo', cabaret: 'stage', jarre: 'window', spot: 'spot', strike: '#glider', crash: '#glider', crabdrop: '#crab', drone: '#drone', cart: '#cart', bathchair: '#bathchair' };
  for (const s of scenes) {
    const L = pack(`world/set/${fileOf(s.set, s.variant || '')}.lit.bin`).meta, G = pack(`world/set/${L.geo}.bin`).meta;
    const tags = new Set([...Object.keys(L.meta.spots), ...Object.values(G.ix).map(x => x.tag).filter(Boolean)]);
    if (s.id === '20.2' || s.id === '15.3') assert.ok(tags.has('#drone'), s.id);
    walk(s.steps, st => {
      if (st.t !== 'do' || st.cmd !== 'fx') return;
      const k = need[st.args[0]]; if (!k || (st.args[0] === 'shatter' && s.set !== 'suite')) return;
      assert.ok(tags.has(k), `${s.id}: ${st.args[0]} needs ${k}`);
    });
  }
});

test('budgets grow with the tier and stay small on phones', () => {
  for (let i = 1; i < TIERS.length; i++) {
    const a = BUDGET[TIERS[i - 1]], b = BUDGET[TIERS[i]];
    for (const k of ['size', 'mb', 'probe', 'probes', 'lights', 'lm']) assert.ok(b[k] >= a[k], k);
    assert.ok(b.lod <= a.lod);
  }
  assert.ok(BUDGET.low.mb <= 64 && !BUDGET.low.pom && BUDGET.medium.pom >= 6 && BUDGET.medium.pom < BUDGET.high.pom);
  assert.ok(!QUALITY.low.vol && !QUALITY.low.refl && !QUALITY.low.dof && QUALITY.high.vol && QUALITY.high.dof);
  assert.ok(QUALITY.medium.vol && QUALITY.medium.dof && QUALITY.medium.dof < QUALITY.high.dof);
});

test('faces stay readable in dark and in hot light', () => {
  const at = v => { const L = makeLight(); L.sh.fill(v, 0, 3); L.level = v; return gradeFigure(L, { floor: 0.3, ceil: 1.4 }); };
  assert.ok(at(0.01).level >= 0.3); assert.ok(at(20).level < 7); assert.ok(Math.abs(at(1).level - 1) < 1e-6);
});

test('a baked set loads, lights people and cleans up', async () => {
  for (const [id, v] of [['chat', ''], ['beach', 'dusk'], ['core', '']]) {
    const R = stub(), K = await buildWorldSet(R, id, v);
    R.scene.add(K.group); await R.setLook(K.look); K.attach();
    const [x, z] = LAYOUTS[id].marks.start || Object.values(LAYOUTS[id].marks)[0];
    const y = K.floorAt(x, z); assert.ok(Number.isFinite(y));
    const L = K.figure(x, y + 1.2, z, { talk: true, toward: [0, 0, 1] });
    assert.ok(L.level > 0.1 && L.sh.every(Number.isFinite), id);
    for (const f of K.ticks) f(1, 0.016, R.cam.position);
    R.focus(new THREE.Vector3(x, y, z));
    assert.ok(K.W.tris > 1000 && K.W.tris < 400000, `${id}: ${K.W.tris}`);
    K.dispose(); assert.equal(R.scene.children.length, 0);
  }
  assert.deepEqual(missing, []);
});

test('every course builds, plays and cleans up', async () => {
  for (const [id, d] of Object.entries(COURSES)) {
    if (d.kind === 'matrix') assert.ok(THEMES[d.theme], id);
    if (d.craft) assert.ok(has(`world/kit/c_${d.craft}.bin`), d.craft);
    const R = stub(), fx = new Fx(R.scene, 0.25), c = new Course(id, { lines: id === 'scooter' ? [{ t: 'say', text: 'HANIWA' }] : [] });
    const cv = await new CourseView(R, fx).load(c);
    if (d.craft || d.kind === 'matrix') assert.ok(cv.kit.has('c_' + cv.craftId), id);
    cv.update(0.016, { snap: true });
    cv.setPeers([{ id: 1, color: '#ff00ff', x: 2, y: 0, s: 10, fire: 1 }]);
    for (let i = 0; i < 240; i++) {
      c.step(1 / 20, coursePilot(c));
      for (const e of c.events.splice(0)) cv.event(e);
      cv.update(1 / 20); fx.update(1 / 20);
    }
    for (const type of ['hurt', 'bump', 'near', 'roll', 'boost', 'fury']) cv.event({ type });
    if (id === 'october') assert.ok(cv.ledge()?.isObject3D);
    cv.setPeers([]); cv.update(1 / 20);
    assert.ok(Number.isFinite(R.cam.position.x + R.cam.position.y + R.cam.position.z), id);
    let tris = 0;
    cv.group.traverseVisible(o => { if (o.isMesh && o.geometry) { const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; tris += n * (o.isInstancedMesh ? o.count : 1); } });
    assert.ok(tris < 200000, `${id}: ${tris} triangles on the lowest tier`);
    cv.dispose();
    assert.deepEqual(R.scene.children, [fx.group], id); assert.ok(!R.world && !R.post.env, id);
  }
  assert.deepEqual(missing, []);
});

test('track stays drawn under and ahead of the craft', async () => {
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  const seen = new Set();
  for (const [id, d] of Object.entries(COURSES)) {
    if (d.kind === 'matrix' || seen.has(d.theme)) continue; seen.add(d.theme);
    for (const tier of ['min', 'medium']) {
      const R = stub(tier), c = new Course(id), cv = await new CourseView(R, new Fx(R.scene, 0.25)).load(c);
      if (!cv.world) { cv.dispose(); break; }
      const W = cv.world, L = W.meta.wrap, floors = [];
      W.group.traverse(o => { if (o.isMesh && o.material.name.split('-')[2] === 'lm') floors.push(o); });
      const ground = s => { ray.set(from.set(0.7, 2, -s), down); return ray.intersectObjects(floors, false).filter(h => h.object.visible && h.object.parent.visible)[0]; };
      for (let s = 5; s < L * 1.5; s += L / 23) {
        c.s = s; cv.update(1 / 30); cv.group.updateMatrixWorld(true);
        assert.ok(cv.trackWhole(), `${id} ${tier}: track missing at ${Math.round(s)}`);
        if (d.ground) for (const o of [-8, 0, 20, 45]) {
          const h = ground(s + o);
          assert.ok(h && h.point.y > -0.05, `${id} ${tier}: no floor ${o} m from ${Math.round(s)}`);
        }
      }
      cv.dispose();
    }
  }
  assert.ok(seen.has('road') && seen.has('stray') && seen.has('axis'));
});

test('wheels come apart from road craft and roll forward', async () => {
  for (const [n, W] of Object.entries(WHEELS)) {
    const pk = pack(`world/kit/${n}.bin`), g = decodeGeo(pk, pk.meta);
    for (const I of g.lods) {
      const { rest, parts } = splitWheels(g, I, W);
      assert.equal(rest.length + parts.reduce((s, p) => s + p.length, 0), I.length);
      parts.forEach((p, i) => {
        assert.ok(p.length > 300, `${n}: wheel ${i} has ${p.length / 3} triangles`);
        let lo = 9; for (const v of p) lo = Math.min(lo, g.P[v * 3 + 1]);
        assert.ok(lo < 0.05, `${n}: wheel ${i} reaches the ground`);
      });
    }
  }
  for (const id of ['trike', 'cart']) {
    const R = stub(), c = new Course(id), cv = await new CourseView(R, new Fx(R.scene, 0.25)).load(c), W = cv.model.userData.wheels;
    assert.equal(W.length, WHEELS['c_' + cv.craftId].length);
    cv.update(0.02, { snap: true }); const a = W[0].rotation.x; cv.update(0.02);
    const turned = (a - W[0].rotation.x + Math.PI * 2) % (Math.PI * 2);
    assert.ok(turned > 0 && turned <= T.wheelSpinRadPerSec * 1.3 * 0.02 + 1e-6, `${id}: ${turned}`);
    // the top of the wheel moves the way the craft drives
    assert.ok(new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), -turned).z < 0);
    cv.dispose();
  }
});

test('every telephone call has a handset to lift', async () => {
  for (const [n, P] of Object.entries(PHONES)) {
    const pk = pack(`world/kit/${n}.bin`), g = decodeGeo(pk, pk.meta);
    for (const I of g.lods) { const { rest, parts } = splitHandset(g, I, P); assert.ok(parts[0].length > 0 && rest.length > 0, n); }
  }
  const seen = new Set();
  for (const s of scenes) {
    if (!calls(s.steps).size || seen.has(s.set)) continue; seen.add(s.set);
    const K = await buildWorldSet(stub(), s.set, s.variant || ''), P = K.W.phone;
    assert.ok(P && P.handset.children.length && P.handset.visible, s.id);
    const [x, z] = K.call?.at || K.L.marks.phone; assert.ok(Math.hypot(P.cord.x - x, P.cord.z - z) < 2.5, s.id);
    K.dispose();
  }
  assert.ok(seen.size >= 3);
});

test('scenery in cyberspace keeps out of the flight corridor', async () => {
  const seen = new Set(), M = new THREE.Matrix4(), box = new THREE.Box3();
  for (const [id, d] of Object.entries(COURSES)) {
    if (d.kind !== 'matrix' || seen.has(d.theme)) continue; seen.add(d.theme);
    const R = stub('high'), c = new Course(id), cv = await new CourseView(R, new Fx(R.scene)).load(c);
    const lane = new THREE.Box3(new THREE.Vector3(-d.w * 0.8, -d.h * 0.8, -Math.min(c.len, 1600)), new THREE.Vector3(d.w * 0.8, d.h * 0.8, 0));
    for (const b of cv.field.b.values()) {
      if (b.mat.transparent) continue;
      if (!b.geo.boundingBox) b.geo.computeBoundingBox();
      for (const it of b.list) {
        box.copy(b.geo.boundingBox).applyMatrix4(M.fromArray(it.e));
        if (!box.intersectsBox(lane)) continue;
        // an arch may span the lane; look at its vertices
        const P = b.geo.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) if (lane.containsPoint(v.fromBufferAttribute(P, i).applyMatrix4(M))) assert.fail(`${id}: scenery in the lane at ${v.toArray().map(Math.round)}`);
      }
    }
    cv.dispose();
  }
});

test('art stays within its download budget', () => {
  const size = d => readdirSync(new URL('assets/' + d, root), { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(d + e.name + '/') : statSync(new URL(`assets/${d}${e.name}`, root)).size), 0);
  assert.ok(size('world/') + size('cast/') + size('course/') < 130e6);
});

test('steam, fire, weather and holograms build on every tier', async () => {
  const { airLight, airLevel } = await import('../../games/neuromancer/js/gfx/world/air.js');
  const { hologram } = await import('../../games/neuromancer/js/gfx/world/holo.js');
  const { rng } = await import('../../games/neuromancer/core/util.js');
  for (const [id, v, tier] of [['bunker', '', 'min'], ['alley', '', 'low'], ['garden', 'clinic', 'min']]) {
    const R = stub(tier), K = await buildWorldSet(R, id, v);
    for (const [x, y, z] of [...K.steam, ...K.fires, [0, 1, 0]]) {
      const L = airLight(K.W, x, y + 0.5, z);
      assert.ok([...L.amb, ...L.key, ...L.dir].every(c => Number.isFinite(c)) && L.amb.every(c => c >= 0), id);
    }
    assert.ok(airLevel(K.W) > 0);
    let n = 0; K.group.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) { n++; assert.ok(o.geometry.instanceCount > 0); for (const a of Object.values(o.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), id); } });
    assert.ok(n > 0, id);
    for (const f of K.ticks) f(1, 0.016, R.cam.position);
    K.dispose();
  }
  stub('min');
  for (const shape of ['fish', 'knot', 'dna', 'castle', 'city', 'ball', 'spindle', 'horror', 'ruins']) {
    const o = hologram({ shape, s: 1 }, rng(3));
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite) && o.geometry.attributes.normal.array.every(Number.isFinite), shape);
  }
  assert.deepEqual(missing, []);
});
