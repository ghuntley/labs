// The renderer's pure parts: quality budgets, relief and light decoding, materials and set dressing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const G = '../../games/rendezvous-with-rama/';
const file = f => new URL(G + f, import.meta.url);
const has = f => existsSync(file('assets/' + f));
const src = f => readFileSync(file(f), 'utf8');
globalThis.fetch = async u => new Response(readFileSync(new URL(String(u))));
console.warn = () => {};

const THREE = await import(G + 'js/gfx/three.js');
const { QUALITY, LEVELS, tier } = await import(G + 'js/quality.js');
const { LAYER, slice, bakeNormals, pom } = await import(G + 'js/gfx/relief.js');
const { decodeHDR, turnTo } = await import(G + 'js/gfx/hdri.js');
const { BRDF } = await import(G + 'js/gfx/glsl.js');
const { E } = await import(G + 'js/gfx/env.js');
const mat = await import(G + 'js/gfx/mat.js');
const { models, loadModels } = await import(G + 'js/gfx/assets.js');
const { DECAL, Decals, clutter, contactFor } = await import(G + 'js/gfx/dress.js');
const { Batch, SB } = await import(G + 'js/gfx/kit.js');
const { livery } = await import(G + 'js/gfx/actors.js');
const { buildInside } = await import(G + 'js/gfx/sets.js');
const { spread, clearance, WORKS } = await import(G + 'js/layout.js');
const { buildLevel, collide } = await import(G + 'js/levels.js');
const { BEATS } = await import(G + 'js/campaign.js');

for (const f of ['ships', 'craft', 'props', 'suit']) await loadModels(f + '.bin');
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
for (const n in mat.GROUND) { mat.TX[n] = blank; mat.TX[n + 'R'] = blank; }
mat.TX.decals = mat.TX.decalsN = blank;
mat.TX.relief = mat.TX.reliefM = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
mat.setMatQuality(QUALITY.high);

const COST = ['ao', 'contact', 'gi', 'vol', 'dof', 'pom', 'pomShadow', 'sil', 'relief', 'clutter'];
const compile = m => {
  const lib = m.isMeshPhysicalMaterial ? THREE.ShaderLib.physical : THREE.ShaderLib.standard;
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(sh); return sh;
};

test('every rendering technique is on at high quality and costs less on phones', () => {
  for (const k of COST) {
    assert.ok(QUALITY.high[k] > 0, k);
    for (let i = 1; i < LEVELS.length; i++) assert.ok(QUALITY[LEVELS[i]][k] >= QUALITY[LEVELS[i - 1]][k], `${k} grows with ${LEVELS[i]}`);
    for (const l of LEVELS) assert.ok(tier(l, true)[k] <= QUALITY[l][k], k);
  }
  const phone = tier('medium', true);
  for (const k of ['ao', 'contact', 'vol', 'dof', 'pom', 'sil', 'clutter']) assert.ok(phone[k] > 0, `phones keep ${k}`);
  assert.ok(phone.pom < QUALITY.medium.pom && tier('ultra', true).pom <= phone.pom);
  assert.ok(QUALITY.low.pom > 0 && QUALITY.low.ao > 0 && QUALITY.low.bloom > 0);
  assert.deepEqual(tier('high'), QUALITY.high);
});

test('relief, decal and light maps exist for everything that asks for them', () => {
  for (const n in mat.GROUND) assert.ok(has(n + '.webp') && has(n + '_h.webp'), n);
  for (const f of ['relief', 'reliefm', 'wear', 'decals', 'decals_n']) assert.ok(has(f + '.webp'), f);
  for (const n of ['day', 'dusk', 'cloud', 'moonlab', 'hangar', 'space', 'bridge', 'cabin', 'cabin2', 'lab', 'scope', 'council', 'lock']) assert.ok(has(`hdri_${n}.webp`), n);
  const all = readdirSync(file('js/gfx')).map(f => src('js/gfx/' + f)).join('\n');
  for (const [, n] of all.matchAll(/\b(?:SB?|surfMat)\('(\w+)'/g)) assert.ok(mat.GROUND[n], n);
  for (const [, n] of all.matchAll(/tex: '(\w+)'/g)) assert.ok(mat.GROUND[n], n);
  for (const [, n] of all.matchAll(/\b(?:D|Dc)\.(?:add|floor|trail)\('(\w+)'/g)) assert.ok(n in DECAL, n);
  for (const [, list] of all.matchAll(/kinds: \[([^\]]*)\]/g)) for (const [, k] of list.matchAll(/'(\w+)'/g)) assert.ok(models[k], k);
  for (const k in WORKS) assert.ok(models[k], k);
  const py = readFileSync(new URL('./art/relief.py', import.meta.url), 'utf8');
  assert.deepEqual(py.match(/^LAYERS = \[(.*)\]/m)[1].split(', ').map(s => s.slice(2)), Object.keys(LAYER));
  assert.equal(Object.keys(DECAL).length, 16);
});

test('normals follow the slope of the height field', () => {
  const n = 16, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([128 + 100 * Math.sin(x / n * Math.PI * 2), 77, 0, 255], (y * n + x) * 4);
  const o = bakeNormals(d, n, 0.1);
  // rising toward +x leans the normal toward -x
  assert.ok(o[0] < 110 && o[8 * 4] > 145);
  assert.ok(Math.abs(o[1] - 128) <= 1); assert.equal(o[3], 77);
  const e = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) e[(y * n + x) * 4] = 128 + 100 * Math.sin(y / n * Math.PI * 2);
  const p = bakeNormals(e, n, 0.1), last = (n - 1) * n * 4;
  // rising down the image leans the normal up the image, which is +v once flipped
  assert.ok(p[last + 1] > 145); assert.equal(p[last + 2], e[0]);
  const sheet = new Uint8Array(8 * 8 * 4); sheet[0] = 9; sheet[(1 * 8 + 2) * 4] = 7;
  const s = slice(sheet, 8);
  assert.equal(s[2 * 4], 9); assert.equal(s[4 * 4], 7);
});

test('stored light decodes over a high dynamic range', () => {
  assert.equal(decodeHDR(0), 0); assert.ok(decodeHDR(255) > 200);
  for (let i = 1; i < 256; i++) assert.ok(decodeHDR(i) > decodeHDR(i - 1));
  assert.ok(Math.abs(turnTo({ x: 0, z: 1 }) - Math.PI / 2) < 1e-9);
});

test('materials carry relief, scattering, bounce, rim and fog, and shed cost with quality', () => {
  assert.ok(BRDF.includes('ggx') && BRDF.includes('envBrdf'));
  assert.ok(pom('H', 12, 4).includes('i < 12') && !pom('H', 12, 0).includes('float over'));
  const ground = compile(mat.surfMat('rock', { clip: { hole: [0, 0, 5] } })).fragmentShader;
  for (const k of ['pomTrace(', 'pomShade(', 'uClip.z) discard', 'RE_Direct_Rama', 'directLight.color *= gShade', 'uBounce.rgb', 'uRim.rgb', 'depthFog(gl_FragColor']) assert.ok(ground.includes(k), k);
  const model = compile(mat.modelMat({ scale: 1.5 }));
  assert.ok(model.vertexShader.includes('aEdge') && model.fragmentShader.includes('sampler2DArray') && model.fragmentShader.includes('discard'));
  assert.ok(mat.filmMat().isMeshPhysicalMaterial);
  mat.setMatQuality(QUALITY.min);
  assert.equal(E.uPom.value.x, 0, 'materials already built stop marching');
  assert.ok(!compile(mat.surfMat('rock')).fragmentShader.includes('pomTrace'));
  assert.ok(!compile(mat.modelMat({ scale: 1.7 })).fragmentShader.includes('sampler2DArray'));
  mat.setMatQuality(QUALITY.high); mat.clearMatCache();
});

test('models and blocks know their edges', () => {
  for (const k of ['crate', 'endeavour', 'silo', 'crab']) assert.ok(models[k].parts[0].geos.solid.attributes.aEdge, k);
  assert.ok(mat.flatten('crab').attributes.aEdge);
  const root = new THREE.Group(); new Batch().box(SB('tread'), 2, 1, 4, 0, 0, 0, 0, 0, 0, 'X').build(root);
  const g = root.children[0].geometry, P = g.attributes.position, N = g.attributes.normal, Ed = g.attributes.aEdge;
  for (let i = 0; i < P.count; i++) if (N.getY(i) > 0.5) {
    const e = [Ed.getX(i), Ed.getY(i), Ed.getZ(i), Ed.getW(i)];
    assert.ok(e.some(v => v >= 1000), 'an open side has no edge'); assert.ok(e.some(v => v === 0));
  }
  // faces wind outward
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); n.fromBufferAttribute(N, i); assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0); }
});

test('decals lie on the ground and wrap onto hulls', () => {
  const g = new Decals(x => x * 0.1).floor('crack', 10, 0, 8).geometry(), P = g.attributes.position, T = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { assert.ok(Math.abs(P.getY(i) - P.getX(i) * 0.1) < 0.1); assert.ok(T.getX(i) >= 0.75 && T.getY(i) >= 0.75); }
  for (const k of ['endeavour', 'missile', 'raft']) assert.ok(livery(k)?.attributes.position.count > 30, k);
  const c = new Decals().onto('crate', 'stencil', [0, 0.3, -0.4], [0, 0, -1], 0.5, 0.3, { depth: 0.1 }).geometry().attributes.position;
  for (let i = 0; i < c.count; i++) assert.ok(Math.abs(c.getX(i)) <= 0.26 && c.getZ(i) < -0.35 && c.getZ(i) > -0.5);
});

test('clutter is repeatable and keeps out of the way', () => {
  const L = buildLevel('camp', { props: ['camp'] }), ok = clearance(L, { paths: [[0, 8, 0, 40, 3]] });
  const o = { seed: 4, kinds: ['crate', 'barrel'], groups: 20, around: R => [R.range(-40, 40), R.range(-40, 40)], ok };
  const a = clutter(new THREE.Group(), o), b = clutter(new THREE.Group(), o);
  assert.ok(a.length > 20); assert.deepEqual(a, b);
  for (const p of a) { assert.ok(ok(p.x, p.z, p.r)); assert.ok(contactFor(p).w > 0); }
  assert.ok(spread({ ...o, size: () => 0.5, density: 0.5 }).length < spread({ ...o, size: () => 0.5 }).length);
  for (const [set, opt] of [['newyork', {}], ['london', {}], ['london', { props: ['cut'] }]]) {
    const W = buildLevel(set, opt); assert.ok(W.works.length > 10, set);
    for (const [x, z] of [[W.spawn[0], W.spawn[2]], ...Object.values(W.anchors).map(q => [q.x, q.z])]) assert.ok(!collide(W, { x, y: 0, z }, 0.4), `${set} ${x},${z}`);
  }
});

test('every walkable place inside Rama can be built and dressed', () => {
  const seen = new Set();
  for (const b of BEATS) {
    if (!['camp', 'valley', 'paris', 'london', 'shore', 'newyork', 'south', 'temple'].includes(b.set)) continue;
    const k = JSON.stringify([b.set, b.o.at, b.o.props, b.o.sea]); if (seen.has(k)) continue; seen.add(k);
    const st = buildInside(buildLevel(b.set, b.o), b.o, QUALITY.medium);
    let meshes = 0, decals = 0;
    st.root.traverse(o => { if (o.isMesh) { meshes++; if (o.geometry.attributes.aA) decals++; } });
    assert.ok(meshes > 2, k);
    if (b.o.at !== 'landing' && b.o.at !== 'far' && b.o.at !== 'fields' && b.o.at !== 'farm') assert.ok(decals > 0, k);
  }
  assert.ok(seen.size > 15);
});
