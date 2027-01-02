// node --test tests/shrek-2/gfx/gfx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const G = '../../../games/shrek-2/';
const { MATERIALS, LIGHTING, SURFACES } = await import(G + 'core/ids.js');
const EXTRA = await import(G + 'gfx/extra.js');
const { LIBRARY, ALIASES } = await import(G + 'gfx/library.js');
const { TEX } = await import(G + 'gfx/texdata.js');
const { HDRI } = await import(G + 'gfx/hdridata.js');
const { GRADE } = await import(G + 'gfx/gradedata.js');
const { PRESETS } = await import(G + 'gfx/presets.js');
const { resolve, blend, tone, untone, seen, toneRGB, srgb } = await import(G + 'gfx/look.js');
const { TIERS, LEVELS, Governor, pickTier, GFX_TUNE } = await import(G + 'gfx/tiers.js');
const { mask, band, boundsOf } = await import(G + 'gfx/shapes.js');
const asset = p => existsSync(new URL(G + 'assets/gfx/' + p, import.meta.url));

test('every material has a definition and textures', () => {
  for (const id of MATERIALS) { assert.ok(LIBRARY[id], id); assert.ok(TEX[LIBRARY[id].tex], id); }
  for (const s of SURFACES) assert.ok(LIBRARY[s] || LIBRARY[ALIASES[s]], s);
  for (const t in TEX) for (const e of ['', '_n', '_m']) assert.ok(asset(`tex/${t}${e}.webp`), t + e);
  const dump = JSON.parse(readFileSync(new URL('./lib.json', import.meta.url)));
  for (const id in LIBRARY) assert.equal(dump[id]?.size, LIBRARY[id].size, `${id}: rerun dump.mjs`);
});

const finite = (o, at) => { for (const k in o) { const v = o[k]; if (typeof v === 'number') assert.ok(Number.isFinite(v), `${at}.${k}`); else if (Array.isArray(v)) assert.ok(v.every(Number.isFinite), `${at}.${k}`); } };

test('every lighting preset resolves', () => {
  for (const id of [...LIGHTING, ...EXTRA.LIGHTING]) {
    assert.ok(PRESETS[id], id); assert.ok(HDRI[PRESETS[id].hdri] && asset(`hdri/${PRESETS[id].hdri}.webp`), id);
    const L = resolve(id); finite(L, id); assert.equal(L.id, id); assert.ok(L.dir[1] > 0.1, id);
    if (LIGHTING.includes(id) && id !== 'neutral') assert.ok(GRADE[id], `grade for ${id}`);
  }
  for (const id in PRESETS) assert.ok(LIGHTING.includes(id) || EXTRA.LIGHTING.includes(id), `${id} missing from extra.js`);
});

test('overrides and loose spellings', () => {
  const L = resolve('day', { sun: { dir: [0, 1, 1] }, wind: [0, 0, 2], interior: false }, { sun: { intensity: 1 }, fog: 0.01, exposure: 2, sky: '#ff0000' });
  assert.ok(Math.abs(L.dir[2] - Math.SQRT1_2) < 1e-6); assert.equal(L.fogD, 0.01); assert.equal(L.exposure, 2); assert.equal(L.windZ, 2);
  assert.ok(L.hor[0] > L.hor[2]);
  assert.equal(resolve('day', {}, { fog: false }).fogD, 0);
  assert.ok(resolve('day', {}, { sky: false }).skyOff);
  assert.ok(resolve('palace', {}, { sky: 'night' }).stars > 0);
  assert.equal(resolve('nonsense').id, 'day');
  finite(resolve('day', { fog: { near: 10, far: 100, color: 0x8899aa }, ambient: 0.4, sun: { color: [255, 200, 100] } }), 'loose');
});

test('blending', () => {
  const a = resolve('day'), b = resolve('night'), m = blend(a, b, 0.5);
  finite(m, 'mid'); assert.equal(blend(a, b, 0), a); assert.equal(blend(a, b, 1), b);
  assert.ok(Math.abs(m.fogD - (a.fogD + b.fogD) / 2) < 1e-9); assert.ok(Math.abs(Math.hypot(...m.dir) - 1) < 1e-6);
});

test('tone curve inverts', () => {
  for (const y of [0.02, 0.2, 0.5, 0.8]) assert.ok(Math.abs(tone(untone(y)) - y) < 1e-3);
  const back = toneRGB(seen('#4080c0')).map(v => 1.055 * v ** (1 / 2.4) - 0.055);
  srgb('#4080c0').forEach((v, i) => assert.ok(Math.abs(v - back[i]) < 0.01));
});

test('tiers and governor', () => {
  for (const t of LEVELS) for (const k of ['tier', 'level', 'scale', 'maxPixels', 'shadows', 'texSize', 'lights', 'particles', 'density', 'crowd', 'post']) assert.ok(k in TIERS[t], `${t}.${k}`);
  assert.equal(pickTier('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'min');
  assert.ok(['low', 'medium'].includes(pickTier('Apple GPU', { mobile: true })));
  assert.equal(pickTier('Mali-G52', { mobile: true }), 'low');
  const g = new Governor(); let r = null;
  for (let i = 0; i < 2000 && r !== 'drop'; i++) r = g.sample(0.05, true);
  assert.equal(r, 'drop');
  const h = new Governor(); for (let i = 0; i < 600; i++) h.sample(0.04, false);
  assert.ok(h.scale < 1 && h.scale >= GFX_TUNE.governorMinScale);
  const low = h.scale; for (let i = 0; i < 20000; i++) h.sample(1 / 60, false);
  assert.ok(h.scale > low);
});

test('shapes', () => {
  assert.equal(mask([0, 0, 10, 10])(5, 5), 1); assert.equal(mask([0, 0, 10, 10])(15, 5), 0);
  assert.equal(mask({ circle: [0, 0, 2], invert: true })(0, 0), 0);
  assert.equal(mask({ path: [[0, 0], [10, 0]], width: 2 })(5, 0.2), 1);
  assert.equal(mask({ poly: [[0, 0], [10, 0], [0, 10]] })(2, 2), 1);
  assert.equal(mask([[0, 0, 1], { box: [20, 0, 0, 4, 2, 4] }])(20, 0), 1);
  assert.equal(band(30, 10)(50), 1); assert.equal(band([0, 5], 1)(9), 0);
  assert.deepEqual(boundsOf([0, -1, 0, 5, 9, 6]), [0, 0, 5, 6]);
});

test('edge analysis finds the sides of a box', async () => {
  const THREE = await import(G + 'vendor/three.module.min.js');
  const { analyze, metricUv, EDGE_BIAS } = await import(G + 'gfx/geometry.js');
  const g = metricUv(new THREE.BoxGeometry(4, 2, 1));
  assert.ok(analyze(g));
  const e = g.attributes.s2Edge, d = [0, 1, 2, 3].map(k => e.getComponent(0, k) - EDGE_BIAS).sort((a, b) => a - b);
  assert.ok(Math.abs(d[0]) < 1e-4 && Math.abs(d[1]) < 1e-4 && d[3] >= 1 - 1e-4, String(d));
  const p = metricUv(new THREE.PlaneGeometry(4, 4)); analyze(p);
  assert.equal(p.attributes.s2Edge.getX(0), 0, 'open planes are not clipped');
});

test('presets called on a stage of the other sort', () => {
  const inn = { interior: true, sun: { dir: [0, 1, 1], intensity: 9 }, grade: { exposure: 2 } };
  assert.equal(resolve('moonlit', inn, {}, 'tavern').interior, false, 'stepping outside');
  assert.equal(resolve('moonlit', inn, {}, 'tavern').exposure, 1);
  assert.equal(resolve('forge', { interior: false }, {}, 'night').interior, true, 'stepping inside');
  assert.ok(resolve('forge', { interior: false }, {}, 'night').stars > 0, 'the sky outside is the stage\'s own');
  const storm = resolve('storm', { interior: true }, {}, 'storm');
  assert.ok(storm.interior && storm.wet === 0, 'weather stays outside');
  assert.equal(resolve('bedroom_night', { sky: { moonDir: [0, 0.3, -1] } }).disc, 0, 'no sun beside a placed moon');
  assert.ok(resolve('sunset', { sun: { dir: [0.5, 0.8, 0.3] } }).discDir[1] < 0.3, 'a sunset stays low');
  for (const a of Object.keys(PRESETS)) for (const b of ['day', 'tavern']) finite(resolve(a, { interior: true, sky: { moonDir: [0, 1, 0] } }, {}, b), a);
});

test('focus holds the characters in a shot', async () => {
  const { chooseFocus } = await import(G + 'gfx/focus.js');
  const fig = (z, h = 1.8, off = 0) => ({ z, h, w: h / z * (1.2 - off) });
  const sharp = (F, z) => z >= F.aim - F.front && z <= F.aim + F.behind;
  // a shot down a corridor, aimed past everyone in it
  const hall = chooseFocus([fig(2, 0.72, 0.6), fig(10, 2), fig(10.2)], 18);
  for (const z of [2, 10, 10.2]) assert.ok(sharp(hall, z), `corridor ${z}`);
  assert.ok(sharp(chooseFocus([fig(10, 2)], 18), 10));
  // a close-up keeps its subject and lets the background go
  const close = chooseFocus([fig(1.2), fig(6)], 1.25, { blur: 0.6 });
  assert.ok(sharp(close, 1.2) && !sharp(close, 6));
  // over the shoulder
  const ots = chooseFocus([fig(1.3, 1.8, 0.7), fig(4)], 4, { blur: 0.6 });
  assert.ok(sharp(ots, 4) && !sharp(ots, 1.3));
  // a pinned focus and a close insert stay where they were put
  assert.equal(chooseFocus([fig(10)], 18, { fixed: true }).aim, 18);
  assert.equal(chooseFocus([fig(12)], 1.5).aim, 1.5);
  assert.ok(chooseFocus([], 40).ease < 1 && chooseFocus([], 3).ease === 1);
});

test('shape, canopy gaps and indoor shadows', async () => {
  const flat = resolve('day', {}, { shape: 0 }), crisp = resolve('day', {}, { shape: 0.4 });
  assert.ok(crisp.sun[1] > flat.sun[1] && crisp.amb[1] < flat.amb[1]);
  assert.ok(resolve('forest').gaps > 0 && resolve('golden', {}, {}, 'forest').gaps > 0);
  assert.equal(resolve('day').gaps, 0); assert.equal(resolve('tavern', {}, { gaps: 1 }).gaps, 0);

  const THREE = await import(G + 'vendor/three.module.min.js');
  const { SunShadows, LightPool } = await import(G + 'gfx/lights.js');
  const { Collide, walls, block } = await import(G + 'core/collide.js');
  const S = new SunShadows(new THREE.Scene()); S.setTier(TIERS.high);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 2, 6); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  const L = resolve('tavern'), dir = new THREE.Vector3(...L.dir), at = new THREE.Vector3(0, 1, 0);
  S.update(cam, dir, L, at, 1, true, { floor: 0, ceiling: 4 });
  const depth = y => new THREE.Vector3(0, y, 0).project(S.sun.shadow.camera).z;
  assert.ok(depth(1) > -1 && depth(1) < 1, 'furniture casts'); assert.ok(depth(3.8) < -1, 'the ceiling does not');
  S.update(cam, dir, resolve('day'), at, 1, true);
  assert.ok(depth(3.8) > -1, 'outdoors everything casts');

  const P = new LightPool(new THREE.Scene()); P.setTier(TIERS.high);
  P.world = new Collide({ solids: [...walls(-5, -5, 5, 8), block(2, 0, 1, 0.9, 1)] }); P.eye = at;
  const inside = P.add({ pos: [3, 2, 0] }), outside = P.add({ pos: [-8, 2, 0] });
  P.update(0.1, 0, cam, at, true);
  assert.ok(!inside.hidden && outside.hidden); assert.ok(outside.out < inside.out);
});

test('temporal antialiasing', async () => {
  for (const t of LEVELS) assert.equal(!!TIERS[t].taa, TIERS[t].level >= 2, t);
  const THREE = await import(G + 'vendor/three.module.min.js');
  const { Temporal, JITTER, Motion } = await import(G + 'gfx/taa.js');
  const mean = [0, 1].map(k => JITTER.reduce((s, j) => s + j[k], 0) / JITTER.length);
  assert.ok(JITTER.every(j => j.every(v => Math.abs(v) <= 0.5)) && mean.every(v => Math.abs(v) < 0.08));
  const post = { q: TIERS.high, common: {}, g: { uPx: { value: new THREE.Vector2() } }, ldr: { texture: null }, scene: { depthTexture: null }, draw() {} };
  const A = new Temporal(post, { P: (f, uniforms) => ({ uniforms }), T: () => new THREE.WebGLRenderTarget(4, 4), DEPTH: '', hdr: {} });
  A.setSize(100, 50);
  const cam = new THREE.PerspectiveCamera(50, 2, 0.1, 100); cam.updateMatrixWorld();
  const P0 = cam.projectionMatrix.clone();
  const frame = (o = {}) => { A.begin(cam, o); const j = cam.projectionMatrix.elements[8]; A.run(null, null, null, 1); A.end(cam); assert.ok(cam.projectionMatrix.equals(P0)); return j; };
  frame(); assert.equal(A.resolve.uniforms.uT.value.y, 1, 'no history at first');
  assert.notEqual(frame(), 0, 'the projection is jittered'); assert.equal(A.resolve.uniforms.uT.value.y, 0);
  cam.position.x = 0.1; frame();
  // a point ahead of the camera was further right before the camera moved right
  const q = new THREE.Vector4(0, 0, -5, 1).applyMatrix4(A.U.uReproj.value); assert.ok(q.x / q.w > 0);
  assert.ok(A.shutter > 0); frame({ motion: 0 }); assert.equal(A.shutter, 0, 'settings.motion silences blur');
  cam.position.x = 50; frame(); assert.equal(A.resolve.uniforms.uT.value.y, 1, 'a jump resets');
  A.restart(); frame({ still: true, dt: 0 }); frame({ still: true, dt: 0 });
  assert.equal(A.resolve.uniforms.uT.value.x, 0.5, 'stills average evenly'); assert.equal(A.layer.uniforms.uB.value.x, 0);

  const r = { renderBufferDirect() {}, getRenderTarget: () => null, setRenderTarget() {}, setClearColor() {}, clear() {} };
  const scene = new THREE.Scene(), M = new Motion(r, scene, cam), box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const pass = () => { M.begin(null, null, P0, P0); r.renderBufferDirect(cam, scene, box.geometry, box.material, box, null); scene.onAfterRender(r, scene, cam); return M.count; };
  assert.equal(pass(), 0); assert.equal(pass(), 0);
  box.position.x = 0.2; box.updateMatrixWorld(); assert.equal(pass(), 1, 'movers are redrawn');
  assert.equal(pass(), 0);
  box.position.x = 40; box.updateMatrixWorld(); assert.equal(pass(), 0, 'teleports carry no motion');
  M.dispose();
});

test('shot lighting', async () => {
  const { readLight, mergeLight, chooseSubject, planLight, chooseBearing, SHOT_LIGHTS, frameOf, azOf, dirOf } = await import(G + 'gfx/shotlight.js');
  assert.ok(readLight(false).off && readLight('off').off);
  assert.equal(readLight('left').key.side, 'left'); assert.equal(readLight({ key: 2 }).key.intensity, 2); assert.equal(readLight({ fill: false }).fill.intensity, 0);
  const m = mergeLight({ contrast: 3, key: { color: '#f00', dir: [1, 0, 0] } }, { side: 'left' });
  assert.equal(m.contrast, 3); assert.equal(m.key.color, '#f00'); assert.equal(m.key.dir, undefined);
  assert.ok(!mergeLight(false, 'soft').off);
  assert.deepEqual(resolve('day', { shotLight: 'soft' }, { shotLight: { rim: 2 } }).shotLight, ['soft', { rim: 2 }]);
  assert.deepEqual(blend(resolve('day'), resolve('night', { shotLight: 'moon' }), 0.7).shotLight, ['moon']);

  const F = frameOf([0, 0, 0], [0, 0, 5]); assert.ok(Math.abs(azOf(F, [1, 0, 0]) - 90) < 1e-6, 'screen right is positive');
  assert.ok(Math.abs(azOf(F, dirOf(F, -50, 30)) + 50) < 1e-6);
  const subs = [{ id: 'a', z: 2, h: 1.8, off: 0.1, face: 1 }, { id: 'b', z: 3, h: 1.8, off: 0.4, face: 1 }];
  assert.equal(chooseSubject(subs).id, 'a'); assert.equal(chooseSubject(subs, { speaker: 'b' }).id, 'b'); assert.equal(chooseSubject(subs, { subject: 'a', speaker: 'b' }).id, 'a');
  for (const ma of [-170, -90, -10, 0, 30, 100, 175]) { const b = Math.abs(chooseBearing(ma, 1, 0)); assert.ok(b >= 40 && b <= 95, `bearing ${b} for ${ma}`); }
  assert.ok(chooseBearing(60, 1, 0) > 0 && chooseBearing(-60, 1, 0) < 0, 'the key keeps the side of its source');

  const at = [0, 1.6, 0], cam = [0, 1.6, 3], face = [0, 0, 1];
  for (const id of Object.keys(PRESETS)) for (const p of Object.keys(SHOT_LIGHTS)) {
    const r = planLight({ L: resolve(id), at, cam, face, spec: readLight(p) });
    for (const v of [r.dir, r.fillDir, r.rimDir, r.rimC, r.shade.keyC, r.lit.keyC, r.lit.fillC]) assert.ok(v.every(x => Number.isFinite(x)), `${id} ${p}`);
    assert.ok(r.shade.key >= 0 && r.lit.ambK >= 0 && r.lit.sunK >= 0);
  }
  const lamp = { id: 1, pos: [3, 2.5, 1], color: [1, 0.5, 0.2], intensity: 30, range: 12, kind: 'fire' };
  const r = planLight({ L: resolve('tavern'), at, cam, face, lamps: [lamp] });
  assert.equal(r.source, 'fire'); assert.ok(r.az > 0 && r.shade.keyC[0] > r.shade.keyC[2]);
  const L = resolve('day', { sun: { dir: [1, 0.6, 0.6] } });
  assert.ok(planLight({ L, at, cam, face }).keep > 0.8, 'a well placed sun stays the key');
  assert.ok(planLight({ L: resolve('day', { sun: { dir: [0, 0.6, 1] } }), at, cam, face }).keep < 0.2, 'a frontal sun is replaced');
  assert.ok(planLight({ L, at, cam, face, spec: readLight({ key: { from: [-5, 2, 0] } }) }).dir[0] < -0.9);
});

test('baked light', async () => {
  const { clean, pack, unpack, relight, sample, gains, signature, likeness, STRIDE, pipe } = await import(G + 'gfx/baked.js');
  const { BAKES } = await import(G + 'gfx/bakedata.js');
  const n = [6, 4, 6], N = 144, raw = new Float32Array(N * STRIDE);
  for (let i = 0; i < N; i++) {
    const x = i % 6, b = i * STRIDE;
    for (let k = 0; k < 6; k++) { raw[b + k] = 0.2 + x * 0.15; for (let c = 0; c < 3; c++) { raw[b + 6 + k * 3 + c] = 0.1; raw[b + 24 + k * 3 + c] = c ? 0.01 : 0.04; raw[b + 61 + k * 3 + c] = k === 2 ? 0.4 : 0.1; } }
    raw[b + 60] = i === 7 ? 0 : 1;
  }
  raw.fill(0, 7 * STRIDE, 8 * STRIDE);
  const { data, valid } = clean(raw, n);
  assert.ok(data[7 * STRIDE] > 0.1, 'probes inside walls are filled in');
  const L = resolve('tavern');
  const head = { key: 't', n, o: [0, 0, 0], cell: [1, 1, 1], box: [0, 0, 0, 5, 3, 5], dir: L.dir, indoor: true, power: 10 };
  const bytes = await pipe(await pipe(pack(head, data, valid), new CompressionStream('gzip')), new DecompressionStream('gzip'));
  const g = unpack(bytes), vol = relight(g, L, new Float32Array(N * 24));
  assert.ok(vol.every(Number.isFinite));
  const dark = sample(g, vol, [0, 1, 2]), open = sample(g, vol, [5, 1, 2]);
  assert.ok(dark[3] < open[3] - 0.3, 'corners are darker'); assert.ok(open[0] > open[2], 'bounce keeps its colour');
  assert.ok(vol.gains.live < 1 && vol.gains.direct > 0);
  assert.equal(gains(g, L, 0).live, 1, 'lamps switched off hand back to live light');
  const turned = { ...L, dir: [-L.dir[0], 0.2, -L.dir[2]] }; assert.ok(gains(g, turned).match < 1);
  const night = relight(g, { ...L, amb: L.amb.map(v => v * 0.5), sun: [0, 0, 0] }, new Float32Array(N * 24), 0);
  assert.ok(sample(g, night, [3, 1, 3])[0] < sample(g, vol, [3, 1, 3])[0], 'follows the current light');

  const THREE = await import(G + 'vendor/three.module.min.js');
  const room = (s = 0) => { const r = new THREE.Group(); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), new THREE.MeshStandardMaterial()); m.position.set((i * 3 + s) % 10, 1, (i * 7) % 10); r.add(m); } r.updateMatrixWorld(true); return r; };
  const box = [-1, 0, -1, 11, 4, 11], sig = signature(room(), box);
  assert.equal(likeness(sig, signature(room(), box)), 1); assert.ok(likeness(sig, signature(room(1.7), box)) < GFX_TUNE.bakeFitFull);

  for (const f of new Set(Object.values(BAKES))) {
    const b = readFileSync(new URL(G + `assets/gfx/bake/${f}.bin`, import.meta.url));
    const B = unpack(await pipe(b, new DecompressionStream('gzip'))); assert.ok(B && B.vis.length === B.count * 6, f);
  }
  assert.equal(resolve('day', { bake: false }).bakeK, 0);
  const own = gains(g, L, g.power, 0, true); assert.equal(own.live, 1, 'hand-lit sets keep their lamps live'); assert.equal(own.pool, 0);
  const out = unpack(bytes); out.indoor = false; const day = relight(out, resolve('golden'), new Float32Array(N * 24));
  assert.ok(day.every(Number.isFinite)); assert.equal(day.gains.key, 0, 'the sun outdoors is never reshaped');
});

test('lamp shadows and contact hardening', async () => {
  const THREE = await import(G + 'vendor/three.module.min.js');
  const { SunShadows, LightPool } = await import(G + 'gfx/lights.js');
  const { LampShadows, LAMP_U, rankCasters, gather } = await import(G + 'gfx/lampshadow.js');
  const { SHADOW_U } = await import(G + 'gfx/shared.js');
  const [a, b] = gather(1, 1); assert.ok(a > 1 && b < 1 && Math.abs(a + b - 2) < 1e-6, 'moving light keeps the total');
  assert.deepEqual(gather(0, 1), [1, 1]);
  const c = [{ e: 1, d: 4, dir: [1, 0.3, 0] }, { e: 0.9, d: 4, dir: [1, 0.3, 0.05] }, { e: 0.7, d: 4, dir: [-1, 0.3, 0] }];
  assert.deepEqual(rankCasters(c, 2), [c[0], c[2]], 'a second caster comes from another side');

  const scene = new THREE.Scene(), drawn = [];
  const r = { shadowMap: { autoUpdate: true, render(l, root) { if (l.length) drawn.push(root); } } };
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 2, 6); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  const S = new LampShadows(r, scene); S.cam = cam; S.setTier(TIERS.low); assert.equal(S.n, 0);
  S.setTier(TIERS.high); assert.equal(S.n, 3);
  const P = new LightPool(scene); P.setTier(TIERS.high);
  const fire = P.add({ kind: 'fire', pos: [3, 1.5, 0] }), off = P.add({ pos: [-3, 2, 0], intensity: 60, shadow: false }), weak = P.add({ pos: [0, 3, -6], intensity: 4 });
  const at = new THREE.Vector3(0, 1, 0), L = resolve('tavern'), fig = new THREE.Group();
  const run = (look, snap = true) => { P.update(0.1, 0, cam, at, snap); S.update({ pool: P, L: look, cam, focus: at, floor: 0, dt: 0.1, snap, figs: new Map([[{}, { root: fig }]]) }); r.shadowMap.render([], scene, cam); };
  run(L);
  assert.equal(S.tiles[0].lamp, fire); assert.ok(!S.tiles.some(t => t.lamp === off));
  assert.ok(drawn.includes(scene) && drawn.some(d => d !== scene), 'set and figures are drawn');
  const q = at.clone().applyMatrix4(LAMP_U.s2LSM.value[0]); assert.ok(q.x > 0.1 && q.x < 0.9 && q.y > 0.1 && q.y < 0.9 && q.z > 0 && q.z < 1);
  assert.ok(fire.slot.l.intensity > fire.out && S.keyK < 1);
  run(resolve('tavern', { lampShadows: false })); assert.equal(LAMP_U.s2LSD.value.w, 0); assert.equal(S.keyK, 1);
  fire.remove(); weak.remove(); run(resolve('day')); assert.equal(LAMP_U.s2LSD.value.w, 0);

  const sun = new SunShadows(scene); sun.setTier(TIERS.high);
  sun.update(cam, new THREE.Vector3(0, 1, 0.2).normalize(), resolve('day'), at, 1, true);
  const day = SHADOW_U.value.y; assert.ok(day > 0 && SHADOW_U.value.w > 0);
  sun.update(cam, new THREE.Vector3(0, 1, 0.2).normalize(), resolve('overcast'), at, 1, true); assert.ok(SHADOW_U.value.y > day);
  sun.update(cam, new THREE.Vector3(0, 1, 0.2).normalize(), resolve('day', { sun: { penumbra: 0 } }), at, 1, true); assert.equal(SHADOW_U.value.w, 0);
});
