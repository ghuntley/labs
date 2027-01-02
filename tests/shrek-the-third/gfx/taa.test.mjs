import test from 'node:test';
import assert from 'node:assert/strict';
const G = '../../../games/shrek-the-third/';
const { TAA, BLUR, jitter, phasesFor, jumped, shutterFor, splitSize } = await import(G + 'gfx/tuning.js');
const { TIERS, GOV } = await import(G + 'gfx/quality.js');
const { reactive } = await import(G + 'gfx/taa.js');
const { velocityVertex } = await import(G + 'gfx/velocity.js');
const { patch, setShadeQuality, followDither, biasTextures, lateHook } = await import(G + 'gfx/shade.js');
const THREE = await import(G + 'vendor/three.module.min.js');

const compile = m => { const L = THREE.ShaderLib.physical, sh = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, defines: {} }; m.onBeforeCompile(sh, null); return sh; };

test('jitter covers the pixel evenly', () => {
  for (const n of [8, 12, 32]) {
    const q = [0, 0, 0, 0]; let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { const [x, y] = jitter(i, n); assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5); sx += x; sy += y; q[(x > 0) + 2 * (y > 0)]++; }
    assert.ok(Math.abs(sx / n) < 0.1 && Math.abs(sy / n) < 0.1);
    assert.ok(q.every(c => c >= 1));
  }
  assert.deepEqual(jitter(3, 8), jitter(11, 8));
  assert.equal(phasesFor(1), 8); assert.ok(phasesFor(1.5) > 8 && phasesFor(4) <= 32);
});

test('cuts are told from ordinary motion', () => {
  const at = (x, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, 0).elements;
  assert.equal(jumped(at(0), at(0.3, 0.05)), false);
  assert.equal(jumped(at(0), at(TAA.jumpM + 1)), true);
  assert.equal(jumped(at(0), at(0, 1.5)), true);
  assert.equal(jumped(at(0), at(0), 2, 1), true);
});

test('motion blur obeys settings.motion and holds across frame rates', () => {
  assert.equal(shutterFor(1 / 60, 0), 0); assert.equal(shutterFor(0, 1), 0);
  assert.equal(shutterFor(1 / 60, 1), BLUR.shutter);
  assert.equal(shutterFor(1 / 60, 0.5), BLUR.shutter / 2);
  assert.ok(Math.abs(shutterFor(1 / 30, 1) * 2 - shutterFor(1 / 60, 1)) < 1e-9);
  assert.ok(BLUR.shutter <= 0.5 && BLUR.maxFrac <= 0.03, 'restrained');
});

test('upscaling keeps the output size', () => {
  assert.deepEqual(splitSize(1000, 500, 1, 0.6, true), { out: [1000, 500], inner: [600, 300] });
  assert.deepEqual(splitSize(1000, 500, 1, 0.6, false), { out: [600, 300], inner: [600, 300] });
  assert.ok(TAA.minScale <= GOV.minScale);
});

test('tiers', () => {
  assert.ok(!TIERS.min.taa && !TIERS.low.taa && !TIERS.min.mblur && !TIERS.low.mblur);
  assert.ok(TIERS.low.fxaa && TIERS.high.msaa > 0, 'a fallback remains');
  assert.ok(TIERS.medium.taa && TIERS.high.taa && TIERS.high.mblur);
});

test('effects shed history, still layers do not', () => {
  const mesh = (m, u = {}) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(), m); Object.assign(o.userData, u); return o; };
  const T = { transparent: true, depthWrite: false };
  const is = (o, f = 0) => reactive(o.material, o, f);
  assert.equal(is(mesh(new THREE.MeshStandardMaterial(T))), false);
  assert.equal(is(mesh(new THREE.ShaderMaterial({ ...T, uniforms: { uT: { value: 0 } } }))), true);
  assert.equal(is(mesh(new THREE.ShaderMaterial({ ...T, uniforms: { map: { value: null } } }))), false);
  assert.equal(is(mesh(new THREE.SpriteMaterial(T))), true);
  assert.equal(is(mesh(new THREE.SpriteMaterial(T), { reactive: false })), false);
  const blob = mesh(new THREE.MeshBasicMaterial(T));
  assert.equal(is(blob, 0), false); assert.equal(is(blob, 50), false);
  blob.position.x = 1; blob.updateMatrixWorld(); assert.equal(is(blob, 51), true); assert.equal(is(blob, 200), false);
  assert.equal(is(mesh(new THREE.MeshBasicMaterial(T)), 100), true, 'something new mid-shot');
});

test('shader hooks for dithering, texture detail and motion', () => {
  setShadeQuality({ ...TIERS.high, taa: true });
  const m = patch(new THREE.MeshStandardMaterial(), { key: 't', fHead: 'uniform sampler2D tMine; uniform highp sampler2DShadow tSh;', fMap: 'diffuseColor = texture(tMine, vW.xy) * texture(tSh, vW);' });
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < .5) discard;'); };
  lateHook(m); const once = m.onBeforeCompile; lateHook(m); assert.equal(m.onBeforeCompile, once);
  const sh = compile(m), f = sh.fragmentShader;
  assert.match(f, /#define S3_TAA/); assert.match(f, /\(gDither = max\(gDither, \.5\), s3Dither\(\)\)/);
  assert.match(f, /s3Tex\(tMine,/); assert.match(f, /texture\(tSh,/); assert.match(f, /float ign\(vec2 p\)\{ return fract/);
  assert.equal(f.match(/uniform vec4 uTaa;/g).length, 1);
  assert.match(followDither('vec2 fc = gl_FragCoord.xy + 3.; if (c < fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))))) discard;'), /gDither = 1\./);
  assert.equal(biasTextures('void main(){}'), 'void main(){}');
  const k = m.customProgramCacheKey(); m.userData.dither = true; assert.notEqual(m.customProgramCacheKey(), k);
  assert.match(compile(m).fragmentShader, /float gDither = 1\.;/);
  m.onBeforeCompile = function (s, r) { once.call(this, s, r); }; lateHook(m);
  assert.equal(compile(m).fragmentShader.match(/#define texture2D s3Tex/g).length, 1, 'wrapping later does not apply twice');

  const v = velocityVertex(sh.vertexShader);
  assert.match(v, /vec3 velRest = transformed;\n#include <skinning_vertex>/); assert.match(v, /vVel0 = velOld \* velThen/);
  assert.match(velocityVertex(sh.vertexShader, 'transformed.x -= 1.;'), /#define VEL_PREV/);
  assert.equal(velocityVertex('void main(){}'), null);

  setShadeQuality({ ...TIERS.low, taa: false });
  const g = compile(m).fragmentShader;
  assert.doesNotMatch(g, /S3_TAA|s3Tex\(/); assert.match(g, /if \(a < \.5\) discard;/);
});
