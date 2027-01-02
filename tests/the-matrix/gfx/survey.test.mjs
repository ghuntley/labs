// Behaviour found by surveying every set: authored sun shading, home looks, sets whose library
// textures alone exceed the budget, lights left out of the estimate for effects, and crowded
// lights under fixed exposure.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createLights, fxLamps, fxShareOf } from '../../../games/the-matrix/gfx/lights.js';
import { createGlobals, carrySunPatch } from '../../../games/the-matrix/gfx/hook.js';
import { G, installChunks } from '../../../games/the-matrix/gfx/shaders.js';
import { QUALITY, qualityFor } from '../../../games/the-matrix/gfx/tiers.js';
import { resolveLook, LOOK_DEFS } from '../../../games/the-matrix/gfx/looks.js';
import { shrinkPixels, planSqueeze, texBytes } from '../../../games/the-matrix/gfx/residency.js';
import { createMaterials } from '../../../games/the-matrix/gfx/materials.js';

function rig(tier) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 200);
  camera.position.set(0, 1.6, 8); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  const g = createGlobals(), R = { scene, q: qualityFor(tier), settings: {} }, L = createLights(R, g);
  scene.add(L.group);
  const step = () => L.update(camera, 0.016, 0, new Map());
  return { L, step, g };
}

test('sun shading added by a material reaches the renderer sun only', () => {
  installChunks();
  const src = THREE.ShaderChunk.lights_fragment_begin, dl = 'getDirectionalLightInfo( directionalLight, directLight );';
  assert.equal(carrySunPatch(src), src);
  const out = carrySunPatch(src.replace(dl, dl + ' directLight.color *= shade;'));
  assert.ok(out.startsWith('#define MX_SUNPATCH'));
  assert.equal(out.split('directLight.color *= shade;').length - 1, 1 + src.split('/*mxsun*/').length - 1);
  const lamp = out.indexOf('directLight.color = B.rgb * att;');
  assert.ok(lamp > 0 && !out.slice(lamp).includes('shade'));
  const other = src.replace(dl, dl + ' directLight.color *= directionalLight.color;');
  assert.equal(carrySunPatch(other), other, 'code tied to the stock light is left alone');
  const both = src.replace(dl, dl + ' directLight.color *= shade;').replace(/directLight\.color = MX_SUNC\.rgb;/g, 'directLight.color = MX_SUNC.rgb * shade;');
  assert.equal(carrySunPatch(both), both, 'shading written for the renderer sun is applied once');
});

test('a set built for code or construct keeps its exposure settings', () => {
  const env = { autoExposure: false, exposure: 1, fog: 0.5 };
  assert.deepEqual(resolveLook('code', { ...env, look: 'code' }).ev, [0, 0]);
  assert.equal(resolveLook('code', { ...env, look: 'code' }).exposure, 1);
  assert.deepEqual(resolveLook('code', { ...env, look: 'lobby' }).ev, LOOK_DEFS.code.ev);
  assert.notEqual(resolveLook('code', { ...env, look: 'code' }).fog.density, 0.5);
  assert.equal(resolveLook('construct', { look: 'construct', sun: { intensity: 7 } }).sun.intensity, 7);
});

test('squeezing gives up the least visible detail first', () => {
  const px = new Uint8Array([0, 0, 0, 255, 100, 100, 100, 255, 100, 100, 100, 255, 200, 200, 200, 255]);
  assert.deepEqual([...shrinkPixels(px, 2, 2, 1, 1)], [100, 100, 100, 255]);
  const maps = [{ slot: 'c', size: 768, weight: 9 }, { slot: 'c', size: 768, weight: 1 }, { slot: 'n', size: 512 }, { slot: 'o', size: 512 }];
  const total = maps.reduce((s, m) => s + texBytes(m.size, m.size), 0);
  assert.deepEqual(planSqueeze(maps, total), [768, 768, 512, 512]);
  assert.deepEqual(planSqueeze(maps, total - 1), [768, 512, 512, 512]);
  assert.deepEqual(planSqueeze(maps, 0), [512, 512, 256, 256]);
});

test('one heavy set is squeezed into budget and a lighter one gets detail back', async () => {
  const data = new Uint8Array(512 * 512 * 4).fill(90);
  const assets = { texture: async () => { const t = new THREE.DataTexture(data, 512, 512); t.needsUpdate = true; return t; } };
  const R = { assets, q: { ...qualityFor('medium'), texBudget: 10, texSqueeze: true }, renderer: { capabilities: { getMaxAnisotropy: () => 4 } } };
  const lib = createMaterials(R);
  const rootOf = ms => { const r = new THREE.Group(); for (const m of ms) r.add(new THREE.Mesh(new THREE.PlaneGeometry(), m)); return r; };
  lib.next();
  const ms = ['brick', 'concrete', 'asphalt'].map(id => lib.material(id)); await lib.settle();
  const full = lib.stats().texMB, held = ms[0].roughnessMap; assert.ok(full > 10);
  lib.fit([rootOf(ms)]);
  assert.ok(lib.stats().texMB <= 10, `${lib.stats().texMB}`);
  assert.equal(ms[0].map.image.width, 512, 'colour stays');
  assert.equal(held.image.width, 256); assert.equal(held.image.data[0], 90);
  lib.next();
  lib.fit([rootOf([ms[0]])]); await lib.settle();
  assert.equal(ms[0].roughnessMap, held); assert.equal(held.image.width, 512);
  assert.ok(lib.stats().texMB <= 10);
  lib.dispose();
});

test('a light\'s share of the estimate for effects can be scaled or removed', () => {
  const { L, step } = rig('medium'), out = [];
  const l = L.add({ pos: [0, 3, 0], intensity: 20, range: 10 }); step();
  const at = [0, 1, 0], full = fxLamps(L.active, at, out).loc[1];
  assert.ok(full > 0); assert.equal(out.length, 1);
  l.set({ fxShare: 0.5 }); assert.ok(Math.abs(fxLamps(L.active, at, out).loc[1] - full / 2) < 1e-9);
  assert.ok(Math.abs(out[0].color[1] - L.active[0].c[1] / 2) < 1e-9);
  assert.ok(Math.abs(fxLamps(L.active, at, out, 0.5).loc[1] - full / 4) < 1e-9);
  l.set({ fxShare: false }); assert.equal(fxLamps(L.active, at, out).loc[1], 0); assert.equal(out.length, 0);
  // acts/rescue/view/gov-lobby.view.js sets this flag on its downlights
  l.fxShare = 1; l.fxOwned = true; assert.equal(fxShareOf(l), 0);
  assert.equal(fxLamps(L.active, at, out).best, null);
  assert.equal(L.add({ fxShare: 0 }).fxShare, 0);
});

test('with fixed exposure crowded cells hold as many lights as on high', () => {
  const crowd = tier => { const r = rig(tier); for (let i = 0; i < 11; i++) r.L.add({ pos: [(i % 4) * 0.5, 2.5, (i >> 2) * 0.5], intensity: 10, range: 10 }); return r; };
  const kept = L => Math.min(...L.active.map(i => i.r / i.r0));
  for (const tier of ['low', 'medium']) {
    const { L, step, g } = crowd(tier);
    step(); assert.ok(L.cut > 0 && kept(L) < 1, `${tier} trims when metered`);
    assert.equal(g.get(G.LIGHTS)[1], Math.ceil(QUALITY[tier].perCell / 4));
    L.fixedExposure = true; step();
    assert.equal(L.cut, 0); assert.equal(kept(L), 1); assert.equal(g.get(G.LIGHTS)[1], 3);
    step(); assert.equal(g.get(G.LIGHTS)[1], 3, 'the choice holds between recomputations');
    for (let i = 0; i < 3; i++) L.add({ pos: [0.2 * i, 2, 0], intensity: 10, range: 10 });
    step(); assert.ok(L.cut > 0, 'past that, ranges are trimmed as before');
    L.fixedExposure = false; step(); assert.equal(g.get(G.LIGHTS)[1], 2);
  }
  const few = rig('medium'); few.L.fixedExposure = true; few.L.add({ pos: [0, 2, 0] }); few.step();
  assert.equal(few.g.get(G.LIGHTS)[1], 2, 'uncrowded sets are unchanged');
  const hi = crowd('high'); hi.step(); const before = hi.L.cut; hi.L.fixedExposure = true; hi.step();
  assert.equal(hi.L.cut, before); assert.equal(hi.g.get(G.LIGHTS)[1], 3);
});
