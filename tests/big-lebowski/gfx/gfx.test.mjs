// The renderer's build of three.js, temporal antialiasing and shot lighting.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/big-lebowski/js/gfx/three.js';
import { adaptShadowReads, TEMPORAL_PARS, TEMPORAL, MARKS, markOf, markShader } from '../../../games/big-lebowski/js/gfx/hooks.js';
import { kernel, packScatter, unpackScatter, diffused } from '../../../games/big-lebowski/js/gfx/scatter.js';
import { sceneLit } from '../../../games/big-lebowski/js/gfx/scenelight.js';
import { jitter, phasesFor, jumped, temporalShader } from '../../../games/big-lebowski/js/gfx/taa.js';
import { velocityShader, wrapVertex, declarations, reactive, spins, moved } from '../../../games/big-lebowski/js/gfx/velocity.js';
import { rigShader } from '../../../games/big-lebowski/js/gfx/rigshader.js';
import { LIGHT_BASE, LIGHT_PRESETS, LIGHT_PLACES, normLight, mergeLight, framing, chooseSide, keyAngle, keyHeight, balanceFill, hue, lum, flicker, fromLegacy } from '../../../games/big-lebowski/js/gfx/lightset.js';
import { windowsOf, joinWindows, blocked } from '../../../games/big-lebowski/js/gfx/sources.js';
import { switches, QUALITY } from '../../../games/big-lebowski/js/gfx/view.js';
import { patch, LIGHTS_BEGIN } from '../../../games/big-lebowski/js/gfx/materials.js';

const compiled = m => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(sh); return sh; };
const DITHER = 'float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));';

test('three.js r188 keeps the interface the game is written against', () => {
  assert.equal(THREE.REVISION, '188');
  assert.ok(THREE.HOOKS && 'compile' in THREE.HOOKS && 'draw' in THREE.HOOKS);
  const C = THREE.ShaderChunk;
  for (const line of ['reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'vec3 clearcoatSpecularDirect', 'void RE_Direct_Physical(']) assert.ok(C.lights_physical_pars_fragment.includes(line), line);
  assert.ok(C.lights_fragment_begin.includes('vec3 iblIrradiance'));
  assert.ok(C.envmap_common_pars_fragment.includes('textureCubeUV'));
  assert.ok(C.color_pars_fragment.includes('varying vec3 vColor'));
});

test('hand-written matrices are still picked up', () => {
  const o = new THREE.Object3D(); o.matrixAutoUpdate = false; o.updateMatrixWorld();
  o.matrix.makeTranslation(1, 2, 3); o.updateWorldMatrix(false, false);
  assert.equal(o.matrixWorld.elements[13], 2);
});

test('old shadow lookups read the comparison sampler', () => {
  const out = adaptShadowReads('uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];\nfloat f(vec4 c){ return step(c.z - 0.0005, unpackRGBAToDepth(textureLod(directionalShadowMap[0], c.xy, 0.0))); }');
  assert.ok(!out.includes('unpackRGBAToDepth') && out.includes('sampler2DShadow') && out.includes('gfxSunVis(c.xy, c.z - 0.0005)'));
  assert.equal(adaptShadowReads('void main(){}'), 'void main(){}');
});

test('jitter covers the pixel evenly', () => {
  let x = 0, y = 0; const n = 16, seen = new Set();
  for (let i = 0; i < n; i++) { const [a, b] = jitter(i, n); assert.ok(Math.abs(a) <= 0.5 && Math.abs(b) <= 0.5); x += a; y += b; seen.add(`${a},${b}`); }
  assert.equal(seen.size, n); assert.ok(Math.abs(x / n) < 0.06 && Math.abs(y / n) < 0.06);
  assert.deepEqual(jitter(3, 8), jitter(11, 8));
  assert.equal(phasesFor(1), 8); assert.ok(phasesFor(1.5) > 8 && phasesFor(4) <= 32);
});

test('a camera that jumps has cut', () => {
  const a = new THREE.Matrix4(), b = new THREE.Matrix4().makeTranslation(0.1, 0, 0), c = new THREE.Matrix4().makeTranslation(10, 0, 0), d = new THREE.Matrix4().makeRotationY(1.5);
  assert.ok(!jumped(a, b, 2, 2)); assert.ok(jumped(a, c, 2, 2)); assert.ok(jumped(a, d, 2, 2)); assert.ok(jumped(a, a, 2, 3));
});

test('fixed dither moves under temporal antialiasing', () => {
  const fs = temporalShader(compiled(patch(new THREE.MeshStandardMaterial(), { frag: DITHER })).fragmentShader);
  assert.ok(fs.includes('gfxDither(gl_FragCoord.xy)'));
  assert.equal(fs.split('52.9829189').length - 1, 1, 'only the shared dither remains');
  const cov = temporalShader(THREE.ShaderLib.physical.fragmentShader, { cover: true });
  assert.ok(!cov.includes('#include <alphatest_fragment>') && cov.includes(TEMPORAL_PARS));
});

test('motion shaders follow skinning and authored deformation', () => {
  const s = velocityShader(THREE.ShaderLib.depth.vertexShader, 'void main(){ }', { prev: 'transformed.y -= 1.0;' });
  assert.ok(s.vs.indexOf('vec3 gvRest') < s.vs.indexOf('#include <skinning_vertex>'));
  assert.ok(s.vs.includes('GV_OLD_POS gvPrev') && s.fs.includes('gvInner();'));
  assert.equal(velocityShader('void main(){}', 'void main(){}'), null);
  const w = wrapVertex('uniform float uT, uK; attribute vec4 iA; uniform sampler2D t; void main(){ vec4 q = iA; gl_Position = projectionMatrix * vec4(position * uT + q.xyz + iA.xyz, 1.0); }', ['uT', 'iA']);
  assert.ok(w.includes('uniform float gvO_uT') && w.includes('attribute vec4 gvO_iA') && w.includes('uniform float uK;'));
  assert.ok(w.includes('position * gvC_uT') && w.includes('gvC_iA.xyz'));
  assert.deepEqual(declarations('uniform vec3 a, b[2];').map(d => [d.name, d.array]), [['a', false], ['b', true]]);
  assert.ok(moved(new Array(16).fill(0), new Array(16).fill(1)));
});

test('effects shed history and glass keeps it', () => {
  const o = new THREE.Mesh();
  assert.equal(reactive(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), o), 0);
  assert.equal(reactive(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true }), o), 0);
  assert.equal(reactive(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }), o), 1);
  const p = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false }), 4);
  assert.equal(reactive(p.material, p), 2); p.count = 0; assert.equal(reactive(p.material, p), 0);
  p.count = 2; p.userData.reactive = false; assert.equal(reactive(p.material, p), 0);
});

test('a fast-spinning ball is followed by its travel', () => {
  const a = new THREE.Matrix4().elements, b = new THREE.Matrix4().makeRotationX(0.5).elements, c = new THREE.Matrix4().makeRotationX(0.02).elements;
  assert.ok(spins(a, b, new THREE.SphereGeometry(0.1))); assert.ok(!spins(a, c, new THREE.SphereGeometry(0.1))); assert.ok(!spins(a, b, new THREE.BoxGeometry(0.05, 1, 0.05)));
});

test('light settings take every documented form', () => {
  assert.equal(normLight(null), null); assert.equal(normLight(undefined), null);
  assert.deepEqual(normLight(false), { off: true }); assert.deepEqual(normLight('off'), { off: true });
  assert.deepEqual(normLight(true), {}); assert.deepEqual(normLight(1.5), { strength: 1.5 }); assert.deepEqual(normLight('moody'), { preset: 'moody' });
  const n = normLight({ color: '#fff', rimColor: 'red', elevation: 10, angle: -60, shadow: false });
  assert.equal(n.colour, '#fff'); assert.equal(n.rimColour, 'red'); assert.equal(n.height, 10); assert.equal(n.side, 'left'); assert.equal(n.angle, 60); assert.equal(n.shadow, 0);
  assert.equal(normLight({ key: '#f00' }).colour, '#f00');
  const m = mergeLight(LIGHT_BASE, 'hard', { fill: 0.5 });
  assert.equal(m.fill, 0.5); assert.equal(m.soft, LIGHT_PRESETS.hard.soft);
  assert.ok(mergeLight(LIGHT_BASE, false).off); assert.ok(!mergeLight(LIGHT_BASE, false, {}).off);
  assert.equal(mergeLight({ ...LIGHT_BASE, sun: true }, 'side').sun, false);
  for (const p of Object.values(LIGHT_PLACES)) { const c = { ...LIGHT_BASE, ...p }; assert.ok(c.range[0] <= c.angle && c.angle <= c.range[1]); }
});

test('the key comes from the side of its source', () => {
  assert.equal(chooseSide('left', 1, 1), -1); assert.equal(chooseSide('right', -1, -1), 1); assert.equal(chooseSide(-1, 1, 0), -1);
  assert.equal(chooseSide('auto', 0.8, 0), 1); assert.equal(chooseSide('auto', -0.8, 0.2), -1);
  assert.equal(chooseSide('auto', 0, 0.6), 1); assert.equal(chooseSide('broad', 0, 0.6), -1); assert.equal(chooseSide('short', -1, 0.6), 1);
  assert.equal(chooseSide('auto', 0, 0, 0, -1), -1);
  const c = { angle: 60, range: [45, 85], height: 20, heights: [10, 40] };
  assert.ok(keyAngle(c, 85) > 60 && keyAngle(c, 85) <= 85); assert.ok(keyAngle(c, 0) < 60);
  assert.equal(keyAngle({ angle: 33, range: [33, 33] }, 90, 40), 33);
  assert.ok(keyAngle(c, 85, -40) <= 45.001, 'stays on a face turned away');
  assert.ok(keyHeight(c, 60) > 20 && keyHeight(c, 60) <= 40);
  assert.equal(framing(1), 1); assert.equal(framing(10), 0);
});

test('fill lands where it is asked', () => {
  for (const [want, have] of [[0.2, 1], [0.2, 0.05], [0.1, 0]]) { const b = balanceFill(want, have); assert.ok(Math.abs(have * b.keep + b.add - want) < 1e-9); }
  const h = hue([1, 0.3, 0.05], 1); assert.ok(Math.max(...h) - Math.min(...h) <= 1.0001); assert.ok(Math.abs(lum(hue([0.2, 0.4, 0.8], 9)) - 1) < 1e-9);
  for (let t = 0; t < 5; t += 0.1) { const f = flicker('fire', t); assert.ok(f > 0.7 && f < 1.1); }
  assert.equal(flicker(null, 1), 1);
});

test('older camera fills are read sensibly', () => {
  assert.equal(fromLegacy(null), null); assert.equal(fromLegacy({ i: 0 }), null);
  const a = fromLegacy({ i: 0.2, c: '#ffc890' }); assert.ok(Math.abs(a.strength - 1) < 1e-6 && a.side === 0);
  assert.ok(fromLegacy({ i: 5 }).strength <= 1.2); assert.equal(fromLegacy({ i: 0.2, side: -1 }).side, 1);
});

test('the rig reaches light loops however they were patched', () => {
  const plain = compiled(patch(new THREE.MeshStandardMaterial(), {})).fragmentShader;
  const inlined = plain.replace('#include <lights_fragment_begin>', () => LIGHTS_BEGIN()).replace('#include <lights_fragment_end>', () => THREE.ShaderChunk.lights_fragment_end);
  for (const fs of [plain, inlined]) {
    const out = rigShader(fs, 8);
    assert.ok(out); assert.ok(out.includes('gfxRig[7].x') && out.includes('gfxRig[7].y') && out.includes('gfxRig[7].z') && out.includes('gfxRig[11].w'));
  }
  assert.ok(rigShader(THREE.ShaderLib.physical.fragmentShader, 0));
  assert.equal(rigShader('void main(){}'), null);
});

test('windows and obstructions are found in set geometry', () => {
  const quad = x => ({ m: 'pane', pos: new Float32Array([x, 1, 0, x + 1.4, 1, 0, x + 1.4, 2.4, 0, x, 2.4, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) });
  const cells = windowsOf([quad(0), quad(1.5), quad(20), { ...quad(40), m: 'wood' }]);
  const W = joinWindows(cells); assert.equal(W.length, 2); assert.ok(Math.abs(W[0].area - 2 * 1.96) < 1e-3);
  const root = new THREE.Group(), wall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.2)); wall.castShadow = true; wall.position.z = 5; root.add(wall); root.updateMatrixWorld(true);
  assert.ok(blocked(root, new THREE.Vector3(), new THREE.Vector3(0, 0, 1))); assert.ok(!blocked(root, new THREE.Vector3(), new THREE.Vector3(0, 0, -1))); assert.ok(!blocked(root, new THREE.Vector3(), new THREE.Vector3(0, 0, 1), 3));
});

test('tiers and switches', () => {
  assert.ok(QUALITY.high.taa && QUALITY.ultra.taa && !QUALITY.low.taa && QUALITY.low.fxaa && !QUALITY.min.post);
  assert.deepEqual(switches('?taa=0&upscale=0.7&q=high'), { taa: 0, upscale: 0.7 });
});

test('pasted temporal declarations survive the rewrite', () => {
  const fs = temporalShader(TEMPORAL_PARS + THREE.ShaderLib.physical.fragmentShader);
  assert.equal(fs.split('#define GFX_TEMPORAL').length - 1, 1);
  assert.ok(!fs.includes('return gfxDither(p)'));
  for (const k of ['on', 'frame', 'age', 'jitter', 'scale', 'still']) assert.ok(k in TEMPORAL);
});

test('surfaces leave marks only when they ask', () => {
  const was = { ...MARKS }; Object.assign(MARKS, { on: true, scatter: true, auto: 0, hair: 0 });
  try {
    const src = temporalShader(THREE.ShaderLib.physical.fragmentShader), m = new THREE.MeshStandardMaterial();
    assert.equal(markShader(src, m), src);
    m.userData.strand = true; assert.ok(markShader(src, m).includes('gl_FragColor.a = gfxMarkStrand'));
    delete m.userData.strand; m.userData.scatter = { strength: 0.5, mask: 'diffuseColor.r' };
    const out = markShader(src, m); assert.ok(out.includes('0.500 * clamp(float(diffuseColor.r)') && out.includes('gfxDiffuse = max(totalDiffuse'));
    const cut = new THREE.MeshStandardMaterial(); assert.ok(markShader(src.replace('void main() {', 'void main() { if (gfxCut(0.5)) discard;'), cut).includes('gfxMarkStrand(gs)'));
    const groom = new THREE.MeshStandardMaterial(); groom.userData.kind = 'hair'; groom.defines = { C_STRAND: 1 }; assert.ok(markOf(groom).strand > 0);
    groom.userData.strand = false; assert.equal(markOf(groom), null);
    const glass = new THREE.MeshStandardMaterial({ transparent: true }); glass.userData.scatter = 1; assert.equal(markOf(glass), null);
    MARKS.scatter = false; assert.equal(markShader(src, m), src);
  } finally { Object.assign(MARKS, was); }
});

test('scatter marks survive a half float and the kernel keeps its energy', () => {
  for (const k of [0.1, 0.5, 1]) for (const s of [0, 0.3, 1]) for (const a of [0.05, 0.3, 0.9]) {
    const p = packScatter(k, s, a), back = THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(p));
    assert.equal(back, p);
    const [k2, s2, a2] = unpackScatter(back);
    assert.ok(Math.abs(k2 - k) < 0.04 && Math.abs(s2 - s) < 0.02 && Math.abs(a2 - a) < 0.07, `${[k, s, a]} -> ${[k2, s2, a2]}`);
  }
  assert.equal(packScatter(0, 1, 1), 1); assert.equal(unpackScatter(1)[0], 0); assert.equal(unpackScatter(2.5)[0], 0);
  for (const n of [11, 17]) {
    const K = kernel(n);
    for (let c = 1; c <= 3; c++) assert.ok(Math.abs(K.reduce((s, k) => s + k[c], 0) - 1) < 1e-9);
    const mid = K[(n - 1) >> 1]; assert.equal(mid[0], 0); assert.ok(mid[1] < mid[2] && mid[2] < mid[3], 'red travels furthest');
  }
  assert.ok(diffused(0, 1) === 0 && diffused(100, 1) > 0.999);
});

test('strand geometry can say where it was', () => {
  const s = velocityShader(THREE.ShaderLib.depth.vertexShader, 'void main(){ }', { now: 'transformed.x += 1.0;', prev: 'transformed.x -= 0.5;' });
  assert.ok(s.vs.indexOf('transformed.x += 1.0') < s.vs.indexOf('vec3 gvRest') && s.vs.indexOf('vec3 gvPrev') < s.vs.indexOf('#include <skinning_vertex>'));
  assert.ok(wrapVertex('void main(){ gl_Position = projectionMatrix * vec4(position, 1.0); }').includes('gfxThen = true;'));
  // code written for a lit material finds the skinning matrix in a depth shader too
  const f = velocityShader(THREE.ShaderLib.depth.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec3 t = mat3(skinMatrix) * position; }'), 'void main(){ }');
  assert.ok(!f.vs.includes('#ifdef USE_DISPLACEMENTMAP') && f.vs.includes('#include <skinnormal_vertex>') && f.vs.includes('#include <normal_pars_vertex>'));
  assert.ok(s.vs.includes('#ifdef USE_DISPLACEMENTMAP'));
});

test('any standard material can take the light of the set', () => {
  const L = THREE.ShaderLib.physical, s = sceneLit(L.vertexShader, L.fragmentShader);
  assert.ok(s.vs.includes('vGfxE = uBake') && s.fs.includes('vec3 gE = vGfxE'));
  assert.ok(rigShader(s.fs, 12).includes('gfxRig[12].w'));
  const own = compiled(patch(new THREE.MeshStandardMaterial(), {})); assert.equal(sceneLit(own.vertexShader, own.fragmentShader), null);
});
