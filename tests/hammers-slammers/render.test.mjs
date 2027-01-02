// Model data, material assembly, quality tiers and procedural dressing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../games/hammers-slammers/js/gfx/three.js';
import { models, cfg } from '../../games/hammers-slammers/js/gfx/assets.js';
import { hullMaterial, Rig, layer } from '../../games/hammers-slammers/js/gfx/models.js';
import { POM_TIERS, pomCode, glf } from '../../games/hammers-slammers/js/gfx/shade.js';
import { SCREEN_TIERS } from '../../games/hammers-slammers/js/gfx/post.js';
import { QUALITY, LOOKS, autoQuality } from '../../games/hammers-slammers/js/gfx/render.js';
import { scatterClutter } from '../../games/hammers-slammers/js/gfx/scenery.js';
import { World, BIOMES } from '../../games/hammers-slammers/core/world.js';
import { rng } from '../../games/hammers-slammers/core/util.js';

globalThis.fetch = async url => new Response(readFileSync(fileURLToPath(url)));
const V = await models('models/vehicles.bin'), P = await models('models/props.bin');
const src = f => readFileSync(new URL(`../../games/hammers-slammers/js/gfx/${f}`, import.meta.url), 'utf8');
const compile = m => { const L = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader }; m.onBeforeCompile(sh); return sh; };
const tier = (pom, lean = false) => Object.assign(cfg, { pom, lean });
const count = (g, name, f) => { const a = g.attributes[name], n = a.itemSize; let c = 0; for (let i = 0; i < a.count; i++) if (f(a.array.subarray(i * n, i * n + n))) c++; return c; };

test('models decode into valid meshes with known surfaces', () => {
  const kinds = readFileSync(new URL('./art/kit.py', import.meta.url), 'utf8').match(/= range\((\d+)\)/)[1];
  const table = [...src('models.js').match(/const KINDS = \[([\s\S]*?)\n\];/)[1].matchAll(/\['(\w+)'/g)].map(m => m[1]);
  assert.equal(table.length, +kinds); for (const t of table) assert.ok(layer(t) >= 0, t);
  for (const lib of [V, P]) for (const [k, g] of Object.entries(lib.geo)) {
    const n = g.attributes.position.count;
    assert.ok(g.index.array.every(i => i < n) && g.index.count % 3 === 0, k);
    assert.ok(g.attributes.position.array.every(Number.isFinite) && g.boundingSphere.radius > 0.1, k);
    assert.equal(count(g, 'surf', s => s[0] >= table.length), 0, k);
  }
});

test('models carry occlusion, edge wear, relief frames and markings', () => {
  const hull = V.geo['m2.hull'], turret = V.geo['m2.turret'], house = P.geo.house0;
  assert.ok(count(hull, 'surf', s => s[1] < 0.7) > 100, 'baked occlusion');
  assert.ok(count(hull, 'aux', x => x[0] > 0.3) > 100, 'edge wear');
  assert.ok(count(hull, 'face', f => Math.abs(f[2]) > 0.01) > 50, 'face rectangles');
  assert.ok(count(hull, 'aux', x => x[1] > 0 && x[1] < 1) + count(turret, 'aux', x => x[1] > 0 && x[1] < 1) > 0, 'decals');
  assert.ok(count(house, 'face', f => f[2] > 0.01) > 20, 'clippable faces');
  assert.ok(count(P.geo.silo, 'aux', x => x[3] > 0.02) > 20, 'curvature');
});

test('rigs assemble and aim', () => {
  for (const name of Object.keys(V.rigs)) {
    const R = V.rigs[name]; for (const part of ['hull', 'turret', 'gun']) if (R[part]) assert.ok(V.geo[R[part]], R[part]);
    const r = new Rig(V, name, 'standard'); r.pose(0.5, 0.2, 1); const m = r.muzzle(new THREE.Vector3());
    assert.ok(Number.isFinite(m.x + m.y + m.z), name); r.dispose();
  }
  const r = new Rig(V, 'm2', 'standard'); assert.ok(r.muzzle(new THREE.Vector3()).z < -4, 'guns point forward');
});

test('materials take every lighting hook on every tier', () => {
  const keys = new Set();
  for (const q of Object.values(QUALITY)) for (const prop of [false, true]) {
    tier(q.pom, q === QUALITY.min);
    const m = hullMaterial('desert', { prop }), sh = compile(m), f = sh.fragmentShader;
    keys.add(m.customProgramCacheKey());
    assert.match(f, /applyFog\(gl_FragColor/); assert.match(f, /roughnessFactor=clamp/); assert.match(f, /metalnessFactor=met/); assert.match(f, /normal=bumpN/); assert.match(f, /uBounce/);
    assert.ok(!f.includes('#include <fog_fragment>') && sh.vertexShader.includes('vW=(modelMatrix'));
    assert.equal(f.includes('directLight.color*=gSun'), !cfg.lean); assert.equal(f.includes('uRim*(fr'), !cfg.lean);
    assert.equal(f.includes('pomMarch(fp'), q.pom > (prop ? 0 : 1));
    assert.doesNotMatch(f, /undefined|NaN/);
    assert.ok(sh.uniforms.tSA && sh.uniforms.uC0);
  }
  assert.equal(keys.size, 8);
  tier(0);
});

test('cheaper tiers do less work, and phones start on a lighter one', () => {
  const L = Object.values(QUALITY);
  for (let i = 1; i < L.length; i++) for (const k of ['maxPx', 'shadow', 'tex', 'fx', 'grass', 'trees', 'lights', 'pom', 'screen']) assert.ok(L[i][k] >= L[i - 1][k], k);
  for (const q of L) { assert.ok(POM_TIERS[q.pom]); assert.ok(q.screen in SCREEN_TIERS); }
  assert.ok(QUALITY.low.pom > 0 && QUALITY.low.screen > 0 && QUALITY.low.bloom);
  for (const [k, l] of Object.entries(LOOKS)) assert.ok(l.vol > 0 && l.fog > 0, k);
  tier(3); assert.match(pomCode('1.0'), /i<24/); tier(1); assert.doesNotMatch(pomCode('1.0'), /occ=max/); tier(0);
  assert.equal(glf(2), '2.0'); assert.equal(glf(0.25), '0.25');
  const gl = n => ({ getExtension: () => null, getParameter: () => n });
  globalThis.matchMedia = () => ({ matches: false });
  assert.equal(autoQuality(gl('ANGLE (NVIDIA GeForce RTX 4070)')), 'high'); assert.equal(autoQuality(gl('SwiftShader')), 'min');
  globalThis.matchMedia = () => ({ matches: true });
  assert.equal(autoQuality(gl('Mali-G57')), 'low'); assert.equal(autoQuality(gl('Apple GPU')), 'medium');
});

test('every battlefield is dressed with clutter that exists', () => {
  for (const b of Object.keys(BIOMES)) {
    const W = new World(3, b, 5, {}), lay = q => { const out = []; scatterClutter(W, rng(1), q, (n, o) => out.push([n, o])); return out; };
    const full = lay(QUALITY.high), lean = lay(QUALITY.min);
    for (const [n, o] of full) assert.ok(P.geo[n] && Number.isFinite(o.x + o.y + o.z), `${b}: ${n}`);
    if (b !== 'delta') assert.ok(full.length > 20, `${b}: ${full.length}`);
    assert.ok(lean.length <= full.length);
  }
});
