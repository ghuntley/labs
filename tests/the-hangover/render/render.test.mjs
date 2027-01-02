// node --test tests/the-hangover/render/render.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as C from '../../../games/the-hangover/js/core/catalog.js';
import { SURF, KINDS, ALIAS } from '../../../games/the-hangover/js/render/surfaces.js';
import { LOOK, BASE, resolveLook, sunDir } from '../../../games/the-hangover/js/render/looks.js';
import { META } from '../../../games/the-hangover/js/render/meta.js';
import { TIERS, QUALITY, tierFor } from '../../../games/the-hangover/js/render/tiers.js';
import { solve, pack, sample } from '../../../games/the-hangover/js/render/bounce.js';
import { DECALS } from '../../../games/the-hangover/js/render/decals.js';
import { THEMES, CLUTTER_PIECES } from '../../../games/the-hangover/js/render/clutter.js';
import { prepare } from '../../../games/the-hangover/js/render/edges.js';
import * as geo from '../../../games/the-hangover/js/render/geo.js';
import * as THREE from '../../../games/the-hangover/vendor/three.js';
import { block, room } from '../../../games/the-hangover/js/core/layout.js';

const asset = p => existsSync(new URL(`../../../games/the-hangover/assets/render/${p}`, import.meta.url));

test('every catalog surface exists with its textures', () => {
  for (const id of C.SURFACES) assert.ok(SURF[id], id);
  for (const [id, s] of Object.entries(SURF)) {
    assert.ok(META.tex[s.tex], `${id}: ${s.tex}`); assert.ok(KINDS[s.kind], `${id}: ${s.kind}`);
    for (const x of ['', '_n', '_h']) assert.ok(asset(`tex/${s.tex}${x}.webp`), s.tex + x);
  }
  for (const [a, id] of Object.entries(ALIAS)) assert.ok(SURF[id], a);
});

test('every look is complete', () => {
  for (const id of C.LOOKS) {
    const L = LOOK[id]; assert.ok(L, id);
    for (const k in BASE) assert.notEqual(L[k], undefined, `${id}.${k}`);
    for (const s of [L.sky, L.hdri]) if (s) assert.ok(META.sky[s] && asset(`sky/${s}.webp`), `${id}: ${s}`);
  }
});

test('env overrides looks', () => {
  const L = resolveLook('vegas_night', { interior: true, wetness: 0.5, fog: 0.01, shafts: [{}], sun: { az: 90, el: 0 }, looks: { night: { exposure: 1 } } }, { sat: 0.5 });
  assert.equal(L.indoor, true); assert.equal(L.wet, 0.5); assert.equal(L.fog.density, 0.01); assert.equal(L.exposure, 1); assert.equal(L.sat, 0.5);
  assert.equal(typeof L.shafts, 'number');
  assert.ok(sunDir(L.sun)[0] > 0.99);
  const F = resolveLook('flashback', {}, {}, LOOK.casino);
  assert.equal(F.mono, 1); assert.equal(F.ambient, LOOK.casino.ambient);
});

test('tiers', () => {
  for (const t of TIERS) for (const k of ['scale', 'maxPixels', 'shadows', 'tex', 'lights', 'particles', 'detail', 'post']) assert.notEqual(QUALITY[t][k], undefined);
  assert.equal(tierFor('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'min');
  assert.equal(tierFor('Apple GPU', { touch: true, ua: 'iPhone', px: 390 }), 'low');
  assert.equal(tierFor('ANGLE (NVIDIA GeForce RTX 4070)'), 'high');
});

test('decals and clutter are consistent', () => {
  for (const k in DECALS) assert.notEqual(META.decals[k], undefined, k);
  for (const [t, T] of Object.entries(THEMES)) {
    for (const p in { ...T.items, ...T.big }) assert.ok(CLUTTER_PIECES.includes(p), `${t}: ${p}`);
    for (const d in T.decals || {}) assert.ok(DECALS[d], `${t}: ${d}`);
  }
});

test('bounce light gathers near a lamp', () => {
  const v = solve({ lo: [-6, 0, -3], hi: [6, 3, 3], solids: [...room(-6, -3, 6, 3, 3), block(0, 0, 0.2, 3, 6)], indoor: true, ceil: 3, lamps: [{ p: [-3, 2.5, 0], c: [20, 15, 10], r: 12 }] });
  const a = sample(v, -3, 1, 0), b = sample(v, 4, 1, 0);
  assert.ok(a[0] > 0.01 && a[0] > b[0] * 3, `${a} ${b}`);
  assert.ok(pack(v).bytes.length === v.n[0] * v.n[1] * 2 * v.n[2] * 4);
});

test('geometry helpers and edge analysis', () => {
  const all = [geo.box(1, 2, 3), geo.cyl(0.3, 1), geo.sphere(0.5), geo.torus(0.5, 0.1), geo.plane(2, 1), geo.extrude(geo.roundRect(1, 1, 0.2), 0.2), geo.trim(2, 'crown'), geo.frame(1, 1),
    geo.panel(2, 1), geo.slab(2, 2), geo.tube([[0, 0, 0], [1, 1, 0], [2, 0, 0]], 0.05), geo.stairs(1, 1, 2), geo.arch(3, 3, 0.3), geo.column(0.3, 3), geo.drape(1, 2)];
  for (const g of all) { const p = g.attributes.position.array; assert.ok(p.length && p.every(Number.isFinite)); assert.ok(g.attributes.uv.array.every(Number.isFinite)); }
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1)); m.updateMatrixWorld();
  const d = prepare(m, m.geometry, { mapping: 'auto', edges: true, prep: 'x' });
  assert.ok(d.attributes.hgAux.getX(0) > 0, 'box edges clip');
  assert.ok(Math.max(...d.attributes.uv.array) - Math.min(...d.attributes.uv.array) >= 1.99, 'metre UVs');
});
