// Rendering rules for act 1: physically based surfaces, dressing, light and depth of field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { sets } from '../../../games/the-matrix/acts/awakening/index.js';
import { DRESSING } from '../../../games/the-matrix/acts/awakening/sets/dressing.js';
import { SURFACES } from '../../../games/the-matrix/acts/awakening/view/surfacelist.js';
import { dressModel, paperMaterial } from '../../../games/the-matrix/acts/awakening/view/surfaces.js';
import { model, shafts, lampCone, byTier } from '../../../games/the-matrix/acts/awakening/view/kit.js';
import { shot, softLens } from '../../../games/the-matrix/acts/awakening/lib.js';
import { aperture, KINDS } from '../../../games/the-matrix/acts/awakening/cine.js';
import { resolveLook, LOOK_DEFS } from '../../../games/the-matrix/gfx/looks.js';
import { chooseHdri } from '../../../games/the-matrix/gfx/hdri.js';
import { lensBlur } from '../../../games/the-matrix/gfx/frame.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';
import { strands } from '../../../games/the-matrix/acts/awakening/view/mirrors.js';
import { patchSkin, calm, DRY, navelDent } from '../../../games/the-matrix/acts/awakening/view/skin.js';
import { castMaterial, makeFx } from '../../../games/the-matrix/cast/shaders.js';
import { resolve as resolveDress } from '../../../games/the-matrix/dress/config.js';
import { propIds, decalIds } from '../../../games/the-matrix/dress/catalog.js';
import { keepOut } from '../../../games/the-matrix/dress/safety.js';
import { stage } from './gallery.mjs';

const GAME = new URL('../../../games/the-matrix/', import.meta.url);
const file = p => new URL(p, GAME);
const VIEWS = readdirSync(file('acts/awakening/view/')).filter(f => f.endsWith('.js'));
const source = f => readFileSync(file('acts/awakening/view/' + f), 'utf8');
const KINDS_OK = 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split(' ');
const glb = f => { const b = readFileSync(file('assets/awakening/' + f)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const MODELS = Object.fromEntries(readdirSync(file('assets/awakening/')).filter(f => f.endsWith('.glb')).map(f => [f.slice(0, -4), glb(f)]));
// Every set and variant with its merged environment.
const PLACES = Object.values(sets).filter(d => d.id !== 'awk-code').flatMap(d => ['', ...Object.keys(d.variants || {})].map(v => ({ key: `${d.id}:${v}`, d, v, look: d.variants?.[v]?.look || d.look, env: { ...d.env, ...d.variants?.[v]?.env } })));

const tex = () => new THREE.Texture({ width: 64, height: 64 });
const renderer = (q = { detail: 2 }) => ({ q, assets: { texture: async () => tex() } });
function scene() {
  const root = new THREE.Group(), add = (name, userData = {}) => { const m = new THREE.MeshStandardMaterial({ name }); Object.assign(m.userData, userData); const o = new THREE.Mesh(new THREE.BoxGeometry(), m); o.castShadow = true; root.add(o); return o; };
  return { root, wall: add('dado', { surf: 'panelling' }), trim: add('trim', { surf: 'paint', finish: '{"wear":0.8}' }), drape: add('drape', { surf: 'velvet' }), mark: add('decals', { surf: 'decals' }), sign: add('signs', { surf: 'signs' }), pal: add('pal') };
}

test('views shade physical surfaces with standard materials only', () => {
  for (const f of VIEWS) {
    const s = source(f);
    assert.ok(!/Mesh(Lambert|Phong|Toon|Matcap)Material/.test(s), f);
    if (f !== 'kit.js') assert.ok(!/R\.loadModel\(/.test(s), `${f} loads a model without its surfaces`);
  }
});

test('every surface has its maps and every model that names one carries UVs', () => {
  for (const [n, S] of Object.entries(SURFACES)) {
    for (const k of 'cno') assert.ok(existsSync(file(`assets/awakening/tex/${n}_${k}.webp`)), `${n}_${k}`);
    if (S.kind) assert.ok(KINDS_OK.includes(S.kind), `${n}: ${S.kind}`);
    if (S.pom) assert.ok(S.pom >= 0.002 && S.pom <= 0.05 && !S.decal, `${n}: depth ${S.pom}`);
  }
  assert.ok(existsSync(file('assets/awakening/tex/detail.webp')));
  for (const [name, j] of Object.entries(MODELS)) for (const mesh of j.meshes) for (const p of mesh.primitives) {
    const m = j.materials[p.material], e = m.extras || {};
    if (e.surf) { assert.ok(SURFACES[e.surf], `${name}: ${e.surf}`); assert.ok(p.attributes.TEXCOORD_0 !== undefined, `${name}/${m.name} has UVs`); }
    if (e.finish) { const f = JSON.parse(e.finish); if (f.kind) assert.ok(KINDS_OK.includes(f.kind), `${name}/${m.name}`); for (const k of ['imperfect', 'weather', 'wear', 'sss']) if (f[k] !== undefined) assert.ok(f[k] >= 0 && f[k] <= 1); }
    // Only light sources keep a bare colour texture. Palettes get a detail map at load.
    if (!/^(lib_|pal2?$)/.test(m.name) && m.pbrMetallicRoughness?.baseColorTexture) assert.ok(m.emissiveTexture, `${name}/${m.name} has colour but no normal or roughness map`);
  }
});

test('every set model has decals and clutter that cheaper tiers leave out', () => {
  for (const [name, j] of Object.entries(MODELS)) {
    if (['vehicles', 'street_corp', 'street_laf'].includes(name)) continue;
    assert.ok(j.materials.some(m => m.extras?.surf === 'decals'), `${name} has decals`);
    if (name === 'interrogation') continue;
    const extra = j.nodes.filter(n => n.extras?.mx_detail);
    assert.ok(extra.length, `${name} has clutter`);
    for (const n of extra) assert.ok((n.extras.noshadow || n.extras.awk_rich) && n.extras.nogi, `${name}/${n.name}`);
  }
});

test('surfaces keep normal and roughness maps on every tier but min', async () => {
  for (const q of [{ detail: 1 }, { detail: 2 }, { detail: 2, handheld: true }, { detail: 4 }]) {
    const s = scene(); await dressModel(renderer(q), s.root);
    for (const o of [s.wall, s.trim, s.drape, s.mark, s.sign]) { assert.ok(o.material.map && o.material.normalMap && o.material.roughnessMap, o.material.name); }
    assert.ok(s.wall.material.aoMap && s.sign.material.metalnessMap && s.pal.material.normalMap);
    assert.equal(s.wall.material.userData.pom.depth, SURFACES.panelling.pom);
    assert.deepEqual(s.trim.material.userData.finish, { kind: 'painted', wear: 0.8 });
    assert.ok(s.drape.material.userData.finish.sss > 0, 'curtains scatter light');
    assert.equal(s.trim.material.userData.pom.depth > 0, q.detail > 1, 'shallow relief rests on low');
    assert.ok(s.trim.material.userData.pom, 'packed normals are still decoded');
    assert.ok(s.mark.material.transparent && !s.mark.material.depthWrite && !s.mark.castShadow);
    assert.deepEqual(s.wall.material.clone().userData.pom, s.wall.material.userData.pom);
  }
  const s = scene(); await dressModel(renderer({ detail: 0 }), s.root);
  assert.ok(s.wall.material.map && !s.wall.material.normalMap && !s.pal.material.normalMap);
  assert.ok(paperMaterial(renderer(), tex()).normalMap);
});

test('a missing surface map falls back to its average colour', async () => {
  const s = scene(), warn = console.warn; console.warn = () => {};
  try { await dressModel({ q: { detail: 2 }, assets: { texture: async () => { throw new Error('gone'); } } }, s.root); } finally { console.warn = warn; }
  assert.ok(s.wall.material.color.r < 0.5 && !s.mark.material.visible);
});

test('clutter is dropped below its tier and shafts thin out with it', async () => {
  const build = detail => { const root = new THREE.Group(), x = new THREE.Group(); x.userData.mx_detail = 2; root.add(x); return model({ ...renderer({ detail }), loadModel: async () => root }, 'x'); };
  assert.equal((await build(1)).children.length, 0);
  assert.equal((await build(2)).children.length, 1);
  const list = Array.from({ length: 20 }, (_, i) => lampCone(i, 6, 0));
  const count = detail => shafts({ q: { detail }, root: new THREE.Group(), R: { fxAddLight() {}, setEnv() {}, addVolume: d => ({ ...d }) } }, list).length;
  assert.equal(count(0), 0);
  for (let d = 1; d <= 4; d++) assert.ok(count(d) > count(d - 1));
  assert.ok(byTier({ detail: 3, handheld: true }, [0, 1, 2, 3, 4]) < 3);
  for (const f of ['street', 'roofs', 'booth', 'apartment', 'club', 'office', 'interrogation', 'bridge', 'lafayette', 'hotel303']) assert.ok(/shafts?\(|fixedShafts\(|addVolume\(/.test(source(f + '.js')), `${f} has light shafts`);
});

test('every set keeps the renderer\'s light on and states its finish and environment', () => {
  for (const { key, d, look, env } of PLACES) {
    for (const k of ['fog', 'gi', 'ao', 'vol', 'fill', 'dof', 'bloom', 'contact', 'grounding']) assert.ok(env[k] !== false && env[k] !== 0, `${key} switches off ${k}`);
    assert.ok(env.bloom === undefined || env.bloom <= 0.15, `${key}: bloom stays subtle`);
    for (const k of ['imperfect', 'weather', 'wear']) assert.ok(env.finish?.[k] > 0 && env.finish[k] <= 1.5, `${key}: finish.${k}`);
    const h = chooseHdri(resolveLook(look, { ...env, look }), LOOK_DEFS[look]);
    assert.ok(h, `${key} has an environment`);
    assert.equal(h.kind, env.interior ? 'room' : 'sky', key);
  }
  assert.ok(sets['awk-interrogation'].env.finish.weather < sets['awk-booth'].env.finish.weather);
});

test('shared dressing supplements each set within a budget and off the staged ground', () => {
  for (const k of Object.keys(DRESSING)) { const [id, v] = k.split(':'); assert.ok(sets[id] && (!v || sets[id].variants[v]), k); }
  for (const { key, env } of PLACES) {
    const c = env.dress; assert.ok(c !== undefined, key); if (c === false) continue;
    assert.ok(c.theme && c.density <= 1, key);
    if (c.clutter !== false) assert.ok(c.budget > 0 && c.budget <= 12000, `${key} caps clutter`);
    assert.ok(c.keepOut.length, key);
    for (const o of c.keepOut) {
      const b = Array.isArray(o) ? o : o.box;
      if (b) assert.ok(b.length === 6 && b[0] < b[3] && b[1] < b[4] && b[2] < b[5], key);
      else assert.ok((o.path?.length > 1 || o.at?.length === 3) && o.r > 0, key);
    }
  }
});

test('cinematic shots, wide ones included, get depth of field', async () => {
  const blur = (ap, d, fov) => lensBlur({ aperture: ap, focus: d, tanY: Math.tan(fov * Math.PI / 360), h: 1080, T: TUNE });
  for (const [k, [h, fov, , soft]] of Object.entries(KINDS)) { const d = h / 2 / Math.tan(fov * Math.PI / 360); assert.ok(blur(aperture(soft, d, fov), d, fov), k); }
  const g = await stage();
  for (const [d, fov] of [[3, 65], [8, 50], [20, 42], [25, 50]]) {
    shot(g, [0, 2, 0], [0, 2, d], { fov, aperture: 'wide' });
    assert.ok(blur(g.cam.aperture, d, fov), `wide at ${d} m`);
    const c = { pos: [0, 2, 0], look: [0, 2, d], fov }; softLens(c); assert.ok(blur(c.aperture, d, fov));
  }
});

test('the shared dressing understands every theme, keep-out and exclusion', () => {
  for (const { key, d, v, env } of PLACES) {
    const c = resolveDress({ ...d, ...d.variants?.[v], env }, v, [], { baseEnv: d.env.dress ?? null });
    if (env.dress === false) { assert.ok(!c, key); continue; }
    assert.ok(c?.recipe, `${key}: theme`);
    for (const k of c.keepOut) assert.ok(keepOut(k, d.anchors), `${key}: keep-out`);
    for (const z of [c, ...c.zones]) for (const a of z.avoid || []) assert.ok(propIds(a).length || propIds('#' + a).length || decalIds(a).length, `${key}: ${a}`);
  }
});

test('liquid metal runs from a broad foot on the glass to the fingertip and thins before it snaps', () => {
  const U = Object.fromEntries(['map', 'win', 'size', 'k', 'lit', 'time'].map(k => [k, { value: 0 }]));
  const web = strands({ root: new THREE.Group() }, { U, local: (p, o) => o.copy(p) });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), s = web.list[0];
  const spread = (len, k = 1) => {
    web.set(0, V(0, 0, 0), V(0, 0, 1), V(0.03, 0, len), V(-0.3, 0, -1).normalize(), 0.008, k, 2);
    const P = s.geometry.attributes.position, box = new THREE.Box3().setFromBufferAttribute(P);
    assert.ok(P.array.every(Number.isFinite) && s.geometry.attributes.normal.array.every(Number.isFinite));
    assert.ok(box.max.z > len, 'reaches the finger');
    let r = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) - len * 0.6) < len * 0.05) r = Math.max(r, Math.abs(P.getY(i)));
    return { r, foot: box.max.y };
  };
  const far = spread(0.18), weak = spread(0.18, 0.2);
  assert.ok(far.r > 0.002 && weak.r < far.r, `${far.r} -> ${weak.r}`);
  assert.ok(far.foot > far.r * 4, 'flares over the glass');
  web.set(0, V(0, 0, 0), V(0, 0, 1), V(0, 0, 0.1), V(0, 0, -1), 0.008, 0);
  assert.ok(!s.visible, 'snaps');
});

test('additions to the skin still find their place in the cast shader', () => {
  const compile = m => { const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; m.onBeforeCompile(sh); return sh; };
  const m = castMaterial('body', { fx: makeFx(1.8, 1, null) }), key = m.customProgramCacheKey();
  assert.ok(patchSkin(m, 'probe', { body: '// in', after: '// after', swap: calm(0.5) }));
  const src = compile(m).fragmentShader;
  assert.ok(src.includes('// in') && src.includes('// after') && m.customProgramCacheKey() !== key);
  for (const [, b] of calm(0.5)) assert.ok(src.includes(b), b);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.13, 0.1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0.25, 0.228], 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
  const bone = new THREE.Bone(), body = new THREE.SkinnedMesh(g, castMaterial('body', { fx: makeFx(1.8, 1, null) })); body.add(bone); body.bind(new THREE.Skeleton([bone]));
  const w = navelDent({ bodyMesh: body }); assert.ok(w);
  w.set(0.5, 1); const ws = compile(body.material); assert.equal(ws.uniforms.awkDent.value.w, 0.5);
  assert.ok(src.includes(DRY[0]) && ws.fragmentShader.includes(DRY[1]), 'sweat stays off the bare torso');
  assert.ok(Math.abs(w.at(new THREE.Vector3()).y - 1.13) < 1e-4);
});
