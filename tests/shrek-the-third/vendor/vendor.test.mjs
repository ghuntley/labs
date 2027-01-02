// The vendored three.js build and the interface the game's shaders rely on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';

const V = resolve(import.meta.dirname, '../../../games/shrek-the-third/vendor');

test('three.js is r188 or newer and carries its licence', () => {
  assert.ok(+THREE.REVISION >= 188);
  assert.match(readFileSync(join(V, 'three.LICENSE.txt'), 'utf8'), /MIT/);
});

test('the physical BRDF keeps the interface game shaders use', () => {
  const C = THREE.ShaderChunk;
  assert.match(C.lights_physical_pars_fragment, /vec3 diffuseColor;/);
  assert.match(C.lights_physical_pars_fragment, /vec3 BRDF_GGX\(/);
  assert.match(C.lights_fragment_begin, /vec3 iblIrradiance/);
  assert.match(C.lights_fragment_begin, /getDirectionalLightInfo\( directionalLight, directLight \);/);
  assert.match(C.lights_fragment_begin, /getShadow\( directionalShadowMap\[ i \]/);
  assert.match(C.envmap_common_pars_fragment, /textureCubeUV/);
  for (const k of Object.keys(THREE.STOCK_CHUNKS)) assert.ok(THREE.STOCK_CHUNKS[k] && THREE.STOCK_CHUNKS[k] !== C[k], k);
});

test('every shader chunk the renderer patches exists', () => {
  const { vertexShader: v, fragmentShader: f } = THREE.ShaderLib.physical;
  for (const k of ['common', 'beginnormal_vertex', 'begin_vertex', 'project_vertex']) assert.ok(v.includes(`#include <${k}>`), k);
  for (const k of ['common', 'lights_physical_pars_fragment', 'clipping_planes_pars_fragment', 'shadowmap_pars_fragment', 'map_fragment', 'color_fragment', 'alphamap_fragment',
    'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'clearcoat_normal_fragment_begin', 'emissivemap_fragment', 'lights_fragment_begin',
    'lights_fragment_maps', 'aomap_fragment', 'opaque_fragment', 'fog_fragment']) assert.ok(f.includes(`#include <${k}>`), k);
});

test('hand-written matrices are picked up', () => {
  const o = new THREE.Object3D(); o.matrixAutoUpdate = false; o.updateWorldMatrix(true, false);
  o.matrix.makeTranslation(1, 2, 3); o.updateWorldMatrix(true, false);
  assert.equal(o.matrixWorld.elements[13], 2);
});

test('addons import only vendored files', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const f of walk(join(V, 'addons'))) for (const m of readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
    if (!/^(\.|three)/.test(m[1])) continue;
    assert.ok(m[1].startsWith('.') && existsSync(resolve(dirname(f), m[1])), `${f} imports ${m[1]}`);
  }
});
