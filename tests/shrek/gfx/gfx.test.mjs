import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { LIGHTS, MATERIALS } from '../../../games/shrek/engine/vocab.js';
import { collider } from '../../../games/shrek/engine/world.js';
import { MOODS } from '../../../games/shrek/gfx/moods.js';
import { resolveLook, blendLook, tame, mag, CLOUDS } from '../../../games/shrek/gfx/look.js';
import { coverMap } from '../../../games/shrek/gfx/cover.js';
import { setAlbedo } from '../../../games/shrek/gfx/bounce.js';
import { LIBRARY } from '../../../games/shrek/gfx/library.js';
import { HDRIS } from '../../../games/shrek/gfx/sky.js';
import { hook, STATE } from '../../../games/shrek/gfx/lighting.js';

const asset = p => existsSync(new URL(`../../../games/shrek/assets/gfx/${p}`, import.meta.url));
const sound = (L, what) => { for (const [k, v] of Object.entries(L)) for (const x of [].concat(v)) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${what}.${k}`); };

test('every mood and material exists with its assets', () => {
  for (const id of LIGHTS) { assert.ok(MOODS[id], id); assert.ok(HDRIS.includes(MOODS[id].hdri), id); }
  for (const id of MATERIALS) assert.ok(LIBRARY[id] || ['emissive', 'mirror_glass'].includes(id), id);
  for (const id of Object.keys(LIBRARY)) assert.ok(asset(`tex/${id}.webp`) && asset(`tex/${id}_n.webp`), id);
  for (const id of HDRIS) assert.ok(asset(`hdri/${id}.webp`), id);
  for (const id of Object.keys(CLOUDS)) assert.ok(asset(`sky_${id}.webp`), id);
});

test('moods resolve and blend to finite values', () => {
  const looks = LIGHTS.map(id => resolveLook(id));
  looks.forEach((L, i) => {
    sound(L, L.id);
    assert.deepEqual(Object.keys(L).sort(), Object.keys(looks[0]).sort(), L.id);
    sound(blendLook(L, looks[(i + 7) % looks.length], .4), `${L.id} blend`);
  });
});

test('env overrides apply', () => {
  const L = resolveLook('meadow_day', { fit: false, sun: { elevation: 30, azimuth: 90, intensity: 2 }, fog: { density: .01, start: 5 }, lamps: { intensity: .5, reach: .7 }, beams: { intensity: 2, hard: 1 }, rig: { level: 1.2 }, canopy: .6, gaps: .5, shafts: .4, emit: .5, sky: { cloudType: 'storm' } });
  assert.ok(L.dir[0] > .8 && Math.abs(L.dir[1] - .5) < 1e-6);
  assert.deepEqual([L.sunI, L.fogD, L.fogStart, L.lampK, L.lampReach, L.beam, L.beamHard, L.rig, L.rigLevel, L.canopy, L.leaf, L.shaftK, L.emit, L.cloudKind], [2, .01, 5, .5, .7, 2, 1, 1, 1.2, .6, 1, .4, .5, 'storm']);
  assert.equal(resolveLook('lair', { rig: false }).rig, 0);
  assert.equal(resolveLook('lair', { ambient: 1, balance: false }).ambI, 1);
  assert.ok(resolveLook('lair', { ambient: 1 }).ambI < 1);
  assert.equal(resolveLook('lava', { ember: false }).ember, 0);
  assert.equal(resolveLook('nonsense').id, 'neutral');
});

test('a rig fades in without changing colour', () => {
  const a = resolveLook('golden'), b = resolveLook('moonlit'), m = blendLook(a, b, .5);
  assert.equal(m.rig, .5); assert.deepEqual(m.rigTint, b.rigTint);
});

test('added glow stays in range', () => {
  assert.deepEqual(tame([.5, .2, .1], 1), [.5, .2, .1]);
  const t = tame([40, 10, 1], 1.5); assert.ok(t[0] < 3 && Math.abs(t[1] / t[0] - .25) < 1e-9);
  assert.ok(mag([1, 0, 0]) > .5);
});

test('floors over a pit keep its glow out', () => {
  const at = (M, x, z) => { const k = (Math.floor((z - M.z0) / M.d * M.nz) * M.nx + Math.floor((x - M.x0) / M.w * M.nx)) * 4; return { open: M.data[k] / 255, y: M.y + M.data[k + 1] / 255 * M.span, cov: M.data[k + 2] }; };
  const box = [-30, -30, 30, 30];
  assert.equal(coverMap([], -20, box), null);
  const M = coverMap([{ box: [0, -1, 0, 20, 2, 20] }].map(collider), -20, box);
  assert.equal(at(M, 20, 0).open, 1); assert.equal(at(M, 20, 0).cov, 0);
  assert.equal(at(M, 0, 0).open, 0); assert.ok(Math.abs(at(M, 0, 0).y) < .2);
  assert.ok(at(M, 8.5, 0).open > .2);
  const W = coverMap([{ box: [0, -1, 0, 20, 2, 20] }, { box: [10, 3, 0, 1, 6, 20] }].map(collider), -20, box);
  assert.ok(at(W, 8, 0).open < at(M, 8, 0).open);
});

test('set albedo follows the bulk of the surfaces', () => {
  const root = new THREE.Group(), add = (s, c) => root.add(new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ color: new THREE.Color(c, c, c) })));
  assert.equal(setAlbedo(root), null);
  add(40, .02); add(2, .9);
  const a = setAlbedo(root); assert.ok(a > .019 && a < .025, a);
});

test('wrapped and borrowed shader hooks are not doubled', () => {
  const m = new THREE.MeshStandardMaterial(); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'own';
  const s = hook(m), inner = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { inner.call(this, sh, r); }; m.customProgramCacheKey = () => 'own|' + key();
  assert.equal(hook(m), s); assert.equal(m.customProgramCacheKey().split('g3|').length, 2);
  const c = m.clone(); c.onBeforeCompile = inner; c.customProgramCacheKey = key;
  hook(c); assert.equal(c.onBeforeCompile, inner); assert.ok(STATE.get(c).hooked);
});

test('adapt can be switched off per set', () => {
  assert.ok(resolveLook('lava').adapt > 0);
  assert.equal(resolveLook('lava', {}, { adapt: false }).adapt, 0);
  assert.equal(resolveLook('lair', { adapt: .05 }).adapt, .05);
});
