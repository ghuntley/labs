import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import * as THREE from '../runtime/three.js';
import { ShaderLib } from '../runtime/three.gl.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack, parsePack } from '../runtime/core/pack.js';
import { makeSample } from '../runtime/core/lighting.js';
import { TIERS as KIT_TIERS } from '../runtime/core/quality.js';
import { install } from '../runtime/surface/index.js';
import { CATALOG } from '../runtime/surface/catalog.js';
import { KINDS, SPECIAL } from '../runtime/surface/kinds.js';
import { ALIASES } from '../runtime/surface/aliases.js';
import { find, standin } from '../runtime/surface/find.js';
import { resolveParams, reachOf, rgb } from '../runtime/surface/params.js';
import { TIERS, TUNE } from '../runtime/surface/tuning.js';
import { prepareGeometry, boxUv, hasCut, RELIEF } from '../runtime/surface/geometry.js';
import { fullPars, litePars, vertexPars, vertexMain, NM } from '../runtime/surface/gl/glsl.js';
import { writePack, preparePack } from '../tools/surface/prepare.mjs';

registerMaterial('gl', 'standard', () => new THREE.MeshStandardMaterial());
registerMaterial('gpu', 'standard', () => new THREE.MeshStandardMaterial());
const dir = new URL('../assets/surface/', import.meta.url);
const file = p => new URL(p.replace(/^surface\//, ''), dir);
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const info = id => ({ ...CATALOG[id], id });

async function setup(o = {}, opts = {}) {
  const e = new Engine({ tier: 'high', fixedStep: true, ...o });
  const asked = [];
  e.assets = {
    pack: async p => readPack(fs.readFileSync(file(p))),
    image: async (p, max) => { assert.ok(fs.existsSync(file(p)), p); asked.push(p); return { width: Math.min(256, max), height: Math.min(256, max) }; },
  };
  return { e, asked, S: await install(e, opts) };
}
const compile = m => {
  const sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh); return sh;
};

// ------------------------------------------------------------------ catalogue
test('catalogue entries are complete and plausible', () => {
  const ids = Object.keys(CATALOG);
  assert.ok(ids.length >= 150);
  const impacts = new Set('stone metal wood dirt sand grass snow ice cloth flesh glass'.split(' '));
  for (const id of ids) {
    const s = CATALOG[id];
    assert.match(id, /^[a-z0-9_]+$/);
    assert.ok(KINDS[s.kind], `${id} kind ${s.kind}`);
    assert.ok(impacts.has(s.impact), `${id} impact ${s.impact}`);
    assert.ok(s.sizeM > 0.1 && s.sizeM < 50, id);
    assert.ok(s.depthM >= 0 && s.depthM <= TUNE.maxDepthM, id);
    assert.ok(s.avg.length === 3 && s.avg.every(v => v >= 0 && v <= 1), id);
    assert.ok(s.rough >= 0 && s.rough <= 1 && s.metal >= 0 && s.metal <= 1, id);
    assert.ok(['none', 'hex', 'shift', 'bays', 'courses'].includes(s.tile), `${id} tile ${s.tile}`);
    if (!s.ready) continue;
    assert.ok(s.hq.every((v, i) => v >= 0 && v <= 1 && (!i || v >= s.hq[i - 1])), id);
    assert.ok(['metal', 'cavity'].includes(s.aux), id);
    if (s.metal < 0.5) { const l = 0.2126 * s.avg[0] + 0.7152 * s.avg[1] + 0.0722 * s.avg[2]; assert.ok(l > 0.02 && l < 0.92, `${id} albedo ${l}`); }
    if (s.tile === 'bays') assert.ok(s.bays[0] >= 2);
    if (s.tile === 'courses') assert.ok(s.courses.length === 4 && s.courses[0] >= 2);
  }
});

test('ids shipped in the first drop stay available', () => {
  for (const id of 'brick_red stone_grey concrete_wall concrete_worn concrete_floor plaster_white marble_white wood_oak planks_floor planks_weathered cobble_grey paving_slabs asphalt soil grass sand snow rock_grey bark_pine metal_steel metal_brushed metal_painted metal_rusted scifi_wall hull_panel'.split(' '))
    assert.ok(CATALOG[id]?.ready, id);
  for (const id of ['glass_clear', 'emit_panel', 'emit_strip']) assert.ok(SPECIAL[id]);
});

test('runtime and python catalogues agree and every built surface is credited', () => {
  const py = JSON.parse(fs.readFileSync(new URL('../py/surface/catalog.json', import.meta.url))).items;
  const credits = fs.readFileSync(new URL('../runtime/surface/CREDITS.md', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(py), Object.keys(CATALOG));
  for (const id in py) {
    assert.equal(py[id].sizeM, CATALOG[id].sizeM); assert.equal(py[id].ready, CATALOG[id].ready);
    if (py[id].ready) { assert.ok(credits.includes(`| ${id} |`), id); assert.match(py[id].credit.licence, /CC0|CC-BY|MIT|public/i); }
  }
});

test('names map onto ids', () => {
  for (const id of [...Object.values(ALIASES.exact), ...ALIASES.prefer]) assert.ok(CATALOG[id], id);
  assert.equal(find(CATALOG, 'brick'), 'brick_red');
  assert.match(find(CATALOG, 'Wall_Brick_Red_01'), /^brick/);
  assert.equal(find(CATALOG, 'cobblestones'), 'cobble_grey');
  assert.equal(CATALOG[find(CATALOG, ['metal', 'brushed'])].kind, 'metal');
  assert.equal(find(CATALOG, 'xqzv'), null);
  assert.ok(CATALOG[find(CATALOG, 'xqzv', { metal: 1, rough: 0.3 })].metal > 0.5);
  const have = { brick_red: CATALOG.brick_red, soil: CATALOG.soil, metal_steel: CATALOG.metal_steel };
  const other = Object.keys(CATALOG).find(i => i.startsWith('brick_') && i !== 'brick_red');
  assert.equal(standin(CATALOG, have, other), 'brick_red');
  assert.equal(standin(CATALOG, have, 'xqzv'), 'brick_red');
  assert.equal(standin(CATALOG, {}, 'brick_red'), null);
});

// ------------------------------------------------------------------ parameters
test('overrides resolve', () => {
  const b = info('brick_red'), p = resolveParams(b);
  near(p.uvScale[0], 1 / b.sizeM); assert.equal(p.depth, b.depthM);
  near(resolveParams(b, { scale: 2 }).uvScale[0], 0.5 / b.sizeM);
  near(resolveParams(b, { sizeM: 3 }).uvScale[1], 1 / 3);
  assert.deepEqual(resolveParams(b, { uv: 'tile' }).uvScale, [1, 1]);
  assert.deepEqual(resolveParams(b, { uv: 'tile', flipV: true }).uvScale, [1, -1]);
  const off = resolveParams(b, { relief: 0 }); assert.equal(off.depth, 0); assert.equal(off.nominal, b.depthM);
  const clean = resolveParams(b, { age: 0 }); assert.equal(clean.wear + clean.dirt + clean.streak + clean.dust + clean.imperfect, 0);
  assert.equal(resolveParams(b, { age: 0, dirt: 0.7 }).dirt, 0.7);
  resolveParams(b, { recolor: [0.2, 0.3, 0.1] }).avg.forEach((v, i) => near(v, [0.2, 0.3, 0.1][i]));
  near(resolveParams(b, { rough: 0.5 }).roughShift, 0.5 - b.rough);
  assert.deepEqual(resolveParams(b, { under: { color: [0.1, 0.2, 0.3], rough: 0.4, metal: 1 } }).under, [0.1, 0.2, 0.3, 0.4, 1]);
  assert.deepEqual(resolveParams(b, { emissive: 2, emissiveIntensity: 0.5 }).emissive, [1, 1, 1]);
  assert.equal(resolveParams(b, { layer: { id: 'soil', by: 'mask' } }).maskB, 3);
  assert.equal(resolveParams(b, { moss: 0.5 }).maskB, 1);
  assert.equal(resolveParams(b, { tiling: false }).tiling, 'none');
  assert.equal(p.tiling, 'courses'); assert.equal(resolveParams(b, { tiling: true }).tiling, 'courses');
  assert.equal(p.courses[0] % 2, 0, 'running bond needs an even number of courses');
  assert.equal(resolveParams(b, { triplanar: true }).triplanar, 'world');
  assert.deepEqual(rgb('#ffffff'), [1, 1, 1]); assert.deepEqual(rgb(0.5), [0.5, 0.5, 0.5]);
});

test('tiers scale monotonically', () => {
  assert.deepEqual(Object.keys(TIERS), [...KIT_TIERS]);
  const T = KIT_TIERS.map(t => TIERS[t]);
  for (let i = 1; i < T.length; i++) {
    assert.ok(T[i].level > T[i - 1].level && T[i].texPx >= T[i - 1].texPx && T[i].dataPx >= T[i - 1].dataPx);
    assert.ok(reachOf(0.02, T[i]) >= reachOf(0.02, T[i - 1]));
    if (T[i - 1].steps) assert.ok(T[i].steps[1] >= T[i - 1].steps[1] && T[i].shadowSteps >= T[i - 1].shadowSteps);
  }
  assert.equal(reachOf(0.05, TIERS.min), 0); assert.equal(reachOf(0, TIERS.ultra), 0);
});

test('every shader variant generates with balanced braces and in-range uniforms', () => {
  const bal = (s, a, b) => s.split(a).length === s.split(b).length;
  for (const [name, T] of Object.entries(TIERS)) for (let bits = 0; bits < 256; bits++) {
    const on = i => !!(bits & (1 << i));
    const o = { lite: !T.steps, vcol: on(0), tri: on(1), kit: on(2) };
    if (!o.lite) Object.assign(o, { local: on(3), pom: on(4), stoch: on(5) && T.stochastic > 0, courses: !on(5) && on(1), alpha: on(6) && on(7), emit: on(6), layer: on(7), cut: on(4) && on(3), flank: on(4) && T.level >= 3 });
    else if (bits > 7) break;
    const f = o.lite ? litePars(o) : fullPars(T, TUNE, o), v = vertexPars(o) + vertexMain(o);
    for (const s of [f, v]) { assert.ok(bal(s, '{', '}') && bal(s, '(', ')'), `${name} ${bits}`); assert.ok(!/undefined|NaN|\$\{/.test(s), `${name} ${bits}`); }
    for (const m of f.matchAll(/(?<!vec4 )sfM\[(\d+)\]/g)) assert.ok(+m[1] < NM);
  }
});

// ------------------------------------------------------------------ geometry
test('a box gets edge distances and cuttable edges', () => {
  const g = new THREE.BoxGeometry(2, 1, 1);
  g.setAttribute('mask', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(200), 4, true));
  const p = prepareGeometry(g, { depth: 0.02 });
  assert.notEqual(p, g); assert.ok(p.userData.relief.cut && hasCut(p));
  assert.ok(p.index.count >= g.index.count);
  for (const k of RELIEF) { assert.equal(p.attributes[k].itemSize, 4); assert.ok(p.attributes[k].array.every(Number.isFinite)); }
  assert.ok(p.attributes.mask.normalized && p.attributes.mask.array[0] === 200);
  assert.equal(p.groups.length, g.groups.length);
  const r0 = p.attributes.relief0, r2 = p.attributes.relief2;
  for (let i = 0; i < r0.count; i++) {
    assert.ok(r2.getW(i) > 0);
    const d = [r0.getX(i), r0.getY(i), r0.getZ(i), r0.getW(i)];
    assert.ok(Math.min(...d) < 0.01 && Math.min(...d) > -0.01, `corner lies on an edge: ${d}`);
  }
  assert.equal(prepareGeometry(p), p);
  assert.ok(!hasCut(prepareGeometry(new THREE.BoxGeometry(2, 1, 1), { cut: false })));
});

test('a cylinder gets its curvature', () => {
  const p = prepareGeometry(new THREE.CylinderGeometry(0.5, 0.5, 2, 48, 4), { depth: 0.02 });
  const r1 = p.attributes.relief1, r2 = p.attributes.relief2; let n = 0;
  for (let i = 0; i < r2.count; i++) if (r2.getW(i) < 0) { n++; near(r1.getW(i), 2, 0.15); }
  assert.ok(n > 100);
});

test('scaled geometry keeps lengths in object units', () => {
  const p = prepareGeometry(new THREE.BoxGeometry(100, 100, 100), { depth: 0.02, scale: 0.01 });
  const r0 = p.attributes.relief0.array; let far = 0;
  for (const d of r0) if (d > 1 && d < 2900 && d !== 30) far = Math.max(far, d);
  near(far, 100, 1);
});

test('lower LODs survive preparation', () => {
  const g = new THREE.BoxGeometry(1, 1, 1), I = Array.from(g.index.array);
  g.setIndex([...I, ...I.slice(0, 6)]); g.userData.lods = [[0, I.length], [I.length, 6]];
  const p = prepareGeometry(g);
  assert.equal(p.index.count, I.length + 6);
  const a = new THREE.Vector3().fromBufferAttribute(p.attributes.position, p.index.getX(I.length + 1));
  const b = new THREE.Vector3().fromBufferAttribute(g.attributes.position, I[1]);
  assert.ok(a.distanceTo(b) < 1e-6);
});

test('box UVs are metric with v running down walls', () => {
  const g = boxUv(new THREE.BoxGeometry(4, 2, 1).translate(0, 1, 0)), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) if (N.getZ(i) > 0.9) { near(U.getX(i), P.getX(i)); near(U.getY(i), -P.getY(i)); }
});

test('offline preparation round-trips a pack', () => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const r = preparePack({ meta: { kind: 'mesh' }, arrays: { pos: g.attributes.position.array, nrm: g.attributes.normal.array, uv: g.attributes.uv.array, idx: g.index.array }, stride: { pos: 3, nrm: 3, uv: 2, idx: 1 } });
  const b = zlib.inflateSync(writePack(r.meta, r.arrays, r.stride));
  const q = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.ok(q.meta.relief.cut);
  assert.equal(q.arrays.relief0.length / 4, q.arrays.pos.length / 3); assert.equal(q.arrays.uv.length / 2, q.arrays.pos.length / 3);
  assert.throws(() => preparePack({ meta: { codec: 'x' }, arrays: {}, stride: {} }));
});

// ------------------------------------------------------------------ service
test('materials are shared, described and editable', async () => {
  const { e, S } = await setup();
  assert.equal(e.services.surface, S); assert.equal(await install(e), S);
  await S.load(['brick_red']);
  assert.ok(S.textures('brick_red').a && S.has('brick_red') && !S.has('snow'));
  const m = S.material('brick_red', { wear: 0.5 });
  assert.equal(S.material('brick_red', { wear: 0.5 }), m);
  assert.notEqual(S.material('brick_red', { wear: 0.5, unique: true }), m);
  assert.equal(m.userData.surface.impact, 'stone'); assert.equal(m.userData.family, 'surface');
  assert.deepEqual(m.userData.avg, S.info('brick_red').avg);
  const k = m.userData.kit;
  assert.equal(k.get('wear'), 0.5);
  k.set('wet', 0.8); assert.equal(k.get('wet'), 0.8);
  k.set('recolor', [0.1, 0.2, 0.3]); near(m.userData.avg[2], 0.3);
  k.setLight(makeSample()); k.setLight(null);
  const sh = compile(m);
  assert.ok(sh.fragmentShader.includes('sfEval(') && sh.vertexShader.includes('relief0') && sh.uniforms.sfM);
  assert.ok(sh.uniforms.sfM.value.every(Number.isFinite));
  assert.deepEqual(m.defaultAttributeValues.mask, [0, 0, 0, 1]);
  S.dispose(); assert.equal(e.services.surface, undefined); assert.equal(e.systems.length, 0);
});

test('unknown and missing ids fall back', async () => {
  const { e, S } = await setup();
  const m = S.material('brick_yellow');
  assert.equal(m.userData.surface.asked, 'brick_yellow'); assert.ok(S.has(m.userData.surface.id));
  assert.ok(S.material('xqzv').isMaterial);
  assert.ok(S.info('snow').standIn); assert.equal(S.info('snow').ready, false);
  assert.ok(S.list('brick').includes('brick_red') && S.list('*', { all: true }).length > 150);
  assert.equal(e.material('surface', { id: 'brick_red' }).userData.surface.id, 'brick_red');
  assert.ok(e.material('surface', { color: 0x808080, roughness: 0.4 }).isMaterial);
  assert.ok(S.material('glass_clear').transparent);
  assert.ok(S.material('emit_panel').userData.emit[0] > 1);
  const lamp = S.material('emit_panel'), glow = S.material('brick_red', { emissive: 2 }), sign = S.emissive({ vertexColors: true, intensity: 2 });
  S.set({ emissive: 0.5 });
  near(lamp.emissiveIntensity, 2); near(compile(glow).uniforms.sfM.value[48], 1); near(sign.color.r, 1);
  S.set({ emissive: 1 });
  assert.ok(S.decal('crack').isObject3D);
  S.dispose();
});

test('geometry in the scene is prepared and given the matching variant', async () => {
  const { e, S } = await setup();
  const base = S.material('brick_red'), mesh = new THREE.Mesh(boxUv(new THREE.BoxGeometry(2, 2, 2)), base);
  const skip = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), base); skip.userData.relief = false;
  e.scene.add(mesh, skip); await S.settle();
  assert.ok(mesh.geometry.attributes.relief0 && !skip.geometry.attributes.relief0);
  assert.notEqual(mesh.material, base); assert.equal(mesh.material.userData.kit, base.userData.kit);
  assert.ok(compile(mesh.material).fragmentShader.includes('sfGone'));
  const bare = new THREE.BoxGeometry(1, 1, 1); bare.deleteAttribute('uv');
  assert.ok(compile(S.mesh(bare, 'concrete_wall').material).fragmentShader.includes('uvB'));
  assert.equal(S.stats().prepared, 2);
  S.dispose();
});

test('apply replaces host materials and undoes', async () => {
  const { S } = await setup();
  const root = new THREE.Group(), a = new THREE.MeshStandardMaterial({ name: 'Facade' }), b = new THREE.MeshStandardMaterial({ name: 'Cobblestone_Floor' });
  const A = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), a), B = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4), b); root.add(A, B);
  const r = S.apply(root, { Facade: ['brick_red', { dirt: 0.6 }] }, { auto: true });
  await r.ready;
  assert.equal(A.material.name, 'brick_red'); assert.equal(B.material.name, 'cobble_grey'); assert.ok(A.geometry.userData.boxUv);
  r.undo(); assert.equal(A.material, a);
  S.dispose();
});

test('weather reaches the shader and tiers switch live', async () => {
  const { e, S, asked } = await setup({ tier: 'min' });
  await S.load('brick_red');
  assert.ok(asked.every(p => p.endsWith('_a.webp')));
  const m = S.material('brick_red'), k0 = m.customProgramCacheKey();
  e.env.wet = 0.7; S.set({ dirt: 2 }); e.update(0.016);
  const G = compile(m).uniforms.sfG.value; near(G[8], 0.7); near(G[5], 2);
  e.setTier('high'); await S.settle(); await new Promise(r => setTimeout(r, 10));
  assert.notEqual(m.customProgramCacheKey(), k0);
  assert.ok(S.textures('brick_red').n && compile(m).fragmentShader.includes('sfMarch'));
  S.trim([]); assert.equal(S.stats().surfaces, 0);
  S.dispose();
});

test('the kit lighting adapter and the fallback backend build', async () => {
  const STATE = Symbol('s'), calls = [];
  const impl = { lit(m, h) {
    if (!m.isMaterial) m = new THREE.MeshStandardMaterial(m);
    m[STATE] = { hooks: { ...h }, hash: 'h' };
    m.userData.kit = { setLight: s => calls.push('light'), setBake: () => calls.push('bake'), set: n => calls.push(n) };
    return m;
  } };
  const { S } = await setup({ impl });
  const m = S.material('brick_red', { bake: { map: null } });
  assert.ok(m[STATE].hooks.bake && m[STATE].hooks.pars.includes('sfKitSurface'));
  assert.ok(m[STATE].hooks.pars.includes('sfDeal'));
  assert.equal(m[STATE].hooks.cutaway, true); assert.equal(S.material('brick_red', { cutaway: false })[STATE].hooks.cutaway, false);
  m.userData.kit.setLight(makeSample()); m.userData.kit.set('somethingOfRender', 1); m.userData.kit.set('tiling', 'hex');
  assert.deepEqual(calls.slice(0, 2), ['light', 'somethingOfRender']); assert.ok(m[STATE].hooks.pars.includes('sfHex'));
  S.dispose();
  const g = await setup({ backend: 'gpu' });
  await g.S.load('brick_red'); assert.ok(g.S.material('brick_red').map);
  g.S.dispose();
});

test('clones are independent and keep their variant', async () => {
  const { S } = await setup();
  const mesh = S.mesh(boxUv(new THREE.BoxGeometry(2, 2, 2)), 'brick_red', { dirt: 0.6 }), c = mesh.material.clone();
  assert.equal(c.customProgramCacheKey(), mesh.material.customProgramCacheKey());
  assert.equal(c.userData.surface.id, 'brick_red'); assert.equal(c.userData.kit.get('dirt'), 0.6);
  c.userData.kit.set('dirt', 0.1);
  assert.equal(mesh.material.userData.kit.get('dirt'), 0.6);
  S.dispose();
});

test('texture arrays pack several surfaces', async () => {
  const { S } = await setup();
  for (const id of ['brick_red', 'cobble_grey']) { await S.load(id); for (const k of ['a', 'n', 'h']) S.textures(id)[k].image = { width: 1, height: 1, data: [10, 20, 30, 255] }; }
  const A = await S.array(['brick_red', 'cobble_grey', 'brick_red'], { size: 4 });
  assert.deepEqual(A.layers, { brick_red: 0, cobble_grey: 1 });
  assert.equal(A.a.image.depth, 2); assert.equal(A.h.image.data[4 * 16 + 1], 20);
  assert.deepEqual(S.trimUv('trim_wood', 'rail'), [0, 1]);
  A.dispose(); S.dispose();
});

test('the webgpu stand-in backend is used and follows scene settings', async () => {
  const seen = [];
  const impl = { surfaceBackend: () => ({ make(rec) { seen.push(rec.p.wet); return (rec.mat = new THREE.MeshStandardMaterial()); }, update(rec) { seen.push(rec.p.wet); } }) };
  const { S } = await setup({ backend: 'gpu', impl });
  await S.load('brick_red');
  const mesh = S.mesh(new THREE.BoxGeometry(1, 1, 1), 'brick_red');
  S.set({ wet: 0.5 });
  assert.deepEqual(seen, [0, 0.5]); assert.equal(mesh.material.userData.kit.get('wet'), 0);
  assert.ok(!mesh.geometry.attributes.relief0);
  S.dispose();
});
