// The renderer's pure parts: quality budgets, surfaces, edges, light probes, decals and set dressing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const G = '../../games/the-dark-forest/';
const file = f => new URL(G + f, import.meta.url);
const has = f => existsSync(file('assets/' + f));
const src = f => readFileSync(file(f), 'utf8');

// Assets come off the disk; images are never decoded here.
const missing = [];
globalThis.fetch = async u => {
  const f = new URL(String(u)); f.search = '';
  if (!existsSync(f)) { missing.push(f.pathname); return new Response(null, { status: 404 }); }
  return new Response(f.pathname.endsWith('.webp') ? new Uint8Array(4) : readFileSync(f));
};
globalThis.Image = class { width = 4; height = 4; set src(v) { queueMicrotask(() => this.onload()); } };

const THREE = await import(G + 'js/gfx/three.js');
const { QUALITY, LEVELS, tier } = await import(G + 'js/quality.js');
const mat = await import(G + 'js/gfx/materials.js');
const { ALBEDO, SKIES } = await import(G + 'js/gfx/baked.js');
const { probe, pack } = await import(G + 'js/gfx/assets.js');
const { edgeField, FAR, CURVED } = await import(G + 'js/gfx/edges.js');
const { box, cylinder, withEdges } = await import(G + 'js/gfx/shapes.js');
const { decalMesh } = await import(G + 'js/gfx/decals.js');
const { model, Batch, kitPath } = await import(G + 'js/gfx/kit.js');
const { BASE } = await import(G + 'js/manifest.js');
const AREA = await import(G + 'js/areas/index.js');
const AREA_MODELS = (await import(G + 'js/areas/models.js')).ALL;
const GFX = await import(G + 'js/areas/gfx.js');
mat.defineSurfaces(GFX.SURFACES);
const { Post } = await import(G + 'js/gfx/post.js');
const { terrain } = await import(G + 'js/gfx/ground.js');
const { dropletGeometry } = await import(G + 'js/gfx/props.js');
const { formation, ARMADA } = await import(G + 'js/gfx/armada.js');
const { spaceModels } = await import(G + 'js/gfx/space.js');
const { EXTRA_MODELS } = await import(G + 'js/gfx/extras.js');
Object.assign(EXTRA_MODELS, GFX.MODELS);
const { DECALS, Layout } = await import(G + 'js/world.js');
const { buildLayout } = await import(G + 'js/places.js');
const { MODELS } = await import(G + 'js/manifest.js');
const { BEATS } = await import(G + 'js/campaign.js');
const { Game } = await import(G + 'js/sim.js');
const { SURVEY_BEAT, TITLE_BEAT } = await import(G + 'js/modes/index.js');

mat.settings.pom = QUALITY.high.pom;
const compile = m => { const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; m.onBeforeCompile(sh); return sh; };
const layouts = []; { const seen = new Set(); for (const b of BEATS) { const k = JSON.stringify([b.set, b.mode, b.o]); if (!seen.has(k)) { seen.add(k); layouts.push(buildLayout(b)); } } }

test('every rendering technique is on at high quality and costs less on phones', () => {
  for (const k of ['ao', 'gi', 'vol', 'dof', 'pom', 'bloom', 'shadow', 'density', 'grass', 'lights']) {
    assert.ok(QUALITY.high[k] > 0, k);
    for (let i = 1; i < LEVELS.length; i++) assert.ok(QUALITY[LEVELS[i]][k] >= QUALITY[LEVELS[i - 1]][k], `${k} grows with ${LEVELS[i]}`);
    for (const l of LEVELS) assert.ok(tier(l, true)[k] <= QUALITY[l][k], k);
  }
  for (const l of ['low', 'medium', 'high']) { const q = tier(l, true); for (const k of ['ao', 'vol', 'dof', 'bloom', 'shadow', 'density']) assert.ok(q[k] > 0, `phones keep ${k}`); assert.ok(q.pom >= 2, 'phones keep cut silhouettes'); }
  assert.ok(tier('ultra', true).vol < QUALITY.ultra.vol && tier('ultra', true).pom < QUALITY.ultra.pom);
  assert.deepEqual(tier('high'), QUALITY.high);
});

test('the post chain carries occlusion, bounce, volumetric light, bloom, focus, fog and ACES', () => {
  const drawn = [], r = { setRenderTarget() {}, render: m => drawn.push(m.material), setClearColor() {}, clear() {} };
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 1000), full = new Post(r, QUALITY.high);
  full.setSize(640, 400); full.render(cam);
  for (const k of ['ao', 'gi', 'vol', 'down', 'up', 'comp']) assert.ok(drawn.includes(full[k]), k);
  assert.ok(full.grade.uDof && full.grade.uFog && full.grade.uBloom && full.ao.uniforms.uKey);
  assert.match(full.comp.fragmentShader, /c=aces\(c\)/);
  drawn.length = 0; const lean = new Post(r, QUALITY.min); lean.setSize(320, 200); lean.render(cam);
  assert.deepEqual(drawn, [lean.comp]);
});

test('every surface has its maps', async () => {
  const maps = (s, n) => { for (const k of ['map', 'nrm', 'orm', 'emit']) if (s[k]) assert.ok(has(s[k]), `${n}: ${s[k]}`); if (s.kind === 'custom') assert.ok(GFX.SURFACES[n], `${n} has no builder`); };
  for (const [n, s] of Object.entries(AREA.SURFACES)) maps(s, n);
  for (const k of AREA.EXTRAS) assert.ok(GFX.BUILD[k], `extra ${k} has no builder`);
  for (const n in ALBEDO) { const f = mat.texPath(n); assert.ok(has(`${f}.webp`) && has(`${f}_n.webp`), n); if (mat.hasRelief(n)) assert.ok(has(`${f}_h.webp`), n); }
  for (const n in SKIES) assert.ok(has(SKIES[n].file || `tex/sky_${n}.webp`), n);
  for (const n of ['grime', 'decals', 'carving', 'stars', 'cloud', 'puffs', 'foliage']) assert.ok(has(`tex/${n}.webp`), n);
  const used = new Set();
  for (const L of layouts) {
    for (const it of L.items) if (it.prim) used.add(it.m);
    for (const e of L.extras) if (e.mat) used.add(e.mat);
    if (L.terrain) for (const k of ['a', 'b', 'rock']) { const f = mat.texPath(L.terrain[k]); assert.ok(has(`${f}.webp`) && has(`${f}_n.webp`), `${L.id}: ${L.terrain[k]}`); if (k !== 'rock') assert.ok(has(`${f}_h.webp`), `${L.id}: ${L.terrain[k]} has no relief`); }
    for (const f of [L.field, L.env.field]) { const p = typeof f === 'string' ? f : f?.file; if (p) assert.ok(has(p), `${L.id}: ${p}`); }
  }
  for (const f of readdirSync(file('assets/kit'), { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name)) {
    const pk = await pack('kit/' + f);
    for (const [name, m] of Object.entries(pk.models)) { assert.equal(BASE[name]?.[0], f.replace('.bin', ''), name); for (const [mn] of m.g) used.add(mn); }
  }
  const owner = {};
  for (const [a, A] of Object.entries(AREA_MODELS)) for (const name in A.MODELS) { assert.ok(!owner[name], `${name} is built by both ${owner[name]} and ${a}`); owner[name] = a; }
  for (const [name, [kit, , , , , , , lod]] of Object.entries(MODELS)) {
    const pk = await pack(kitPath(kit)); assert.ok(pk.models[name], name);
    if (lod) assert.ok(MODELS[lod], `${name}: ${lod}`);
    for (const [mn, s] of Object.entries(pk.mats || {})) { maps(s, mn); mat.defineSurface(mn, s); }
    for (const [mn] of pk.models[name].g) used.add(mn);
  }
  const known = src('js/gfx/materials.js');
  for (const n of used) assert.ok(mat.known(n) || n.startsWith('scan') || n === 'plain' || known.includes(`case '${n}'`), `unknown surface ${n}`);
  for (const n of used) if (!['fieldstone', 'rooftile'].includes(n) && !GFX.SURFACES[n]) await mat.material(n);
  assert.deepEqual(missing, []);
});

test('surfaces carry relief, cut silhouettes, wear, seams, scattering, bounce and rim', async () => {
  const sh = compile(await mat.material('brick')), f = sh.fragmentShader, u = sh.uniforms;
  assert.ok(sh.vertexShader.includes('attribute vec4 edge'));
  for (const k of ['i < 32', 'if (dot(-g, V) < .05) discard', 'gSelf = 1.', 'directLight.color *= gSelf', 'float grime', 'float worn', 'float smudge', 'float seam', 'float bev', 'RE_Direct_Scatter', 'irradiance += uBounce', 'uRimW * rimF']) assert.ok(f.includes(k), k);
  assert.ok(u.uS.value.x > 0 && u.uS.value.y > 0 && u.uS.value.z > 0 && u.uS.value.w > 0);
  assert.ok(compile(await mat.material('concrete')).uniforms.uS2.value.x > 0, 'panel seams');
  assert.ok(compile(await mat.material('snow')).uniforms.uSSS.value.z > 0, 'light passes through snow');
  assert.ok(compile(await mat.material('leaf')).fragmentShader.includes('gSSS = vec3'));
  assert.ok((await mat.material('hull')).metalness > 0);
  // the same surface built for a lesser tier
  mat.settings.pom = 2; assert.ok(compile(await mat.material('fieldstone')).fragmentShader.includes('i < 20'));
  mat.settings.pom = 0; assert.ok(!compile(await mat.material('rooftile')).fragmentShader.includes('fadeR'));
  mat.settings.pom = 3;
  const ground = await terrain({ height: () => 0, n: 16 }); assert.ok(compile(ground.material).fragmentShader.includes('RE_Direct_Scatter'));
  assert.ok(/gSSS = vec3\(1\., \.32, \.18\)|RE_Direct_Skin/.test(src('js/gfx/actors.js')), 'skin scatters light');
});

test('every place is lit by a photographed sky or probe over a high dynamic range', async () => {
  for (const L of layouts) assert.ok(SKIES[L.env.sky] || AREA.SKIES[L.env.sky] || (L.env.env && has(L.env.env.includes('/') ? `${L.env.env}.bin` : `env/${L.env.env}.bin`)), `${L.id}.${L.lookName} has no light probe`);
  for (const f of readdirSync(file('assets/env'))) {
    const t = await probe(f.replace('.bin', '')), d = t.image.data; let sum = 0, top = 0;
    for (let i = 0; i < d.length; i += 4) { const v = (THREE.DataUtils.fromHalfFloat(d[i]) + THREE.DataUtils.fromHalfFloat(d[i + 1]) + THREE.DataUtils.fromHalfFloat(d[i + 2])) / 3; sum += v; top = Math.max(top, v); }
    const mean = sum / (d.length / 4); assert.ok(mean > 0.3 && mean < 3 && top > 4, `${f}: ${mean} ${top}`);
  }
});

test('solids know their edges and face outward', () => {
  const g = new THREE.BoxGeometry(2, 1, 4), e = edgeField(g.attributes.position.array, g.attributes.normal.array, g.index.array);
  const widths = new Set(); for (let i = 0; i < e.length; i += 4) { widths.add(+(e[i] + e[i + 1]).toFixed(3)); widths.add(+(e[i + 2] + e[i + 3]).toFixed(3)); }
  assert.deepEqual([...widths].sort(), [1, 2, 4]);
  const open = new THREE.PlaneGeometry(1, 1); assert.ok(edgeField(open.attributes.position.array, open.attributes.normal.array, open.index.array).every(v => v === FAR), 'an open sheet has no corner');
  assert.equal(withEdges(new THREE.SphereGeometry(1)).attributes.edge.array[0], CURVED);
  assert.equal(cylinder(1, 1, 2).attributes.edge.array[0], CURVED);
  for (const bevel of [0, 0.05]) {
    const b = box(2, 1, 3, { bevel }), P = b.attributes.position, I = b.index.array, [p, q, r] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < I.length; i += 3) { p.fromBufferAttribute(P, I[i]); q.fromBufferAttribute(P, I[i + 1]); r.fromBufferAttribute(P, I[i + 2]); assert.ok(q.sub(p).cross(r.sub(p)).dot(p) > 0); }
    assert.equal(P.count > 24, bevel > 0);
  }
});

test('models built in Blender load with edges and batch together', async () => {
  for (const k of ARMADA) assert.ok(MODELS[k], k);
  for (const list of Object.values(EXTRA_MODELS)) for (const k of list) assert.ok(MODELS[k], k);
  for (const b of [...BEATS, SURVEY_BEAT, TITLE_BEAT]) for (const k of spaceModels(new Game(b))) assert.ok(MODELS[k], k);
  for (const k of ['warship1', 'fighter', 'mantis']) { const m = await model(k); assert.ok(m.parts.length && m.parts.some(p => p.geo.attributes.edge || p.mat.normalMap || p.mat.map), k); }
  assert.ok(Object.keys((await model('warship1')).marks).some(k => k.startsWith('eng')));
  const crate = await model('crate'), B = new Batch(), root = new THREE.Group();
  B.add(crate, new THREE.Matrix4()); B.add(crate, new THREE.Matrix4().makeScale(2, 2, 2).setPosition(3, 0, 0));
  const out = B.build(root); assert.equal(out.length, crate.parts.length);
  assert.equal(out[0].geometry.attributes.position.count, crate.parts[0].geo.attributes.position.count * 2);
  assert.ok(out[0].geometry.attributes.edge);
});

test('decals lie on the ground and face out from walls', () => {
  assert.equal(DECALS.length, 16);
  const L = new Layout('t'); L.decal('hazard', 0, 0, 0, 2, null, { ground: true }); L.decal('scuffs', 5, 1, 0, 1, Math.PI / 2);
  const g = decalMesh([L.decals[0]], null, x => x * 0.1).geometry, P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { assert.ok(Math.abs(P.getY(i) - P.getX(i) * 0.1) < 0.1); assert.ok(U.getX(i) <= 0.25 && U.getY(i) >= 0.75); }
  const w = decalMesh([L.decals[1]]).geometry; assert.ok(Math.abs(w.attributes.normal.getX(0) - 1) < 1e-6);
  assert.equal(decalMesh([{ k: 'nothing' }]), null);
});

test('rooms and open ground are dressed with clutter and wear that keep out of the way', () => {
  let rooms = 0, dressed = 0, worn = 0, littered = 0;
  for (const L of layouts) {
    const clutter = L.items.filter(i => i.clutter);
    if (L.indoor && (L.walls.length || L.dressed)) { rooms++; if (clutter.length || L.dressed) dressed++; if (L.decals.length || L.dressed) worn++; }
    else if (clutter.length || L.dressed) littered++;
    for (const c of clutter) if (c.y < L.height(c.x, c.z) + 0.3) assert.ok(!L.near(c.x, c.z, 0.5), `${L.id}: ${c.m} on a mark`);
  }
  assert.ok(rooms > 10 && dressed > rooms * 0.6 && worn > rooms * 0.6 && littered > 8, `${rooms} ${dressed} ${worn} ${littered}`);
  const make = () => new Layout('room').room(10, 8, 3.5).dress('station');
  assert.deepEqual(make().items.map(i => i.x), make().items.map(i => i.x));
});

test('the droplet is a smooth teardrop and the fleet stands in ranks', () => {
  const P = dropletGeometry().attributes.position; let front = 0, back = 0;
  for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getY(i)), z = P.getZ(i); assert.ok(Number.isFinite(r) && Math.abs(z) <= 1.001); if (z > 0.5) front = Math.max(front, r); if (z < -0.5) back = Math.max(back, r); }
  assert.ok(front > back * 1.5);
  const F = formation({ cols: 20, rows: 5 }); assert.equal(F.length, 100); assert.equal(new Set(F.map(s => s.m)).size, 3);
});
