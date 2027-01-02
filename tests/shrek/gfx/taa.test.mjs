import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { jitter, phasesFor, phaseOf, jumped, shutter, scales } from '../../../games/shrek/gfx/taa.js';
import { velocityShader, crowdMotion, reactive, differs } from '../../../games/shrek/gfx/velocity.js';
import { bridgeTemporal, ditherOf } from '../../../games/shrek/gfx/lighting.js';
import { TUNE } from '../../../games/shrek/gfx/tune.js';

test('jitter covers the pixel evenly', () => {
  let x = 0, y = 0;
  for (let i = 0; i < 16; i++) { const [a, b] = jitter(i, 16); assert.ok(Math.abs(a) <= .5 && Math.abs(b) <= .5); x += a / 16; y += b / 16; }
  assert.ok(Math.abs(x) < .05 && Math.abs(y) < .05);
  assert.equal(phasesFor(1), 8); assert.ok(phasesFor(1.5) > 8);
  const p = Array.from({ length: 8 }, (_, i) => phaseOf(i)).sort(); for (let i = 1; i < 8; i++) assert.ok(p[i] - p[i - 1] > .05);
});

test('camera jumps drop history', () => {
  const a = new THREE.Matrix4().elements, b = new THREE.Matrix4().makeTranslation(.2, 0, 0).elements;
  assert.equal(jumped(a, b, 2, 2), false);
  assert.equal(jumped(a, new THREE.Matrix4().makeTranslation(20, 0, 0).elements, 2, 2), true);
  assert.equal(jumped(a, new THREE.Matrix4().makeRotationY(2).elements, 2, 2), true);
  assert.equal(jumped(a, a, 2, 4), true);
});

test('motion blur keeps a fixed exposure and honours the motion setting', () => {
  assert.ok(Math.abs(shutter(1 / 60) - TUNE.motionBlurSec * 60) < 1e-9);
  assert.ok(Math.abs(shutter(1 / 30) * 2 - shutter(1 / 60)) < 1e-9);
  assert.equal(shutter(1 / 60, 0), 0); assert.equal(shutter(0), 0); assert.equal(shutter(1), 0);
  assert.ok(shutter(1 / 60, .5) < shutter(1 / 60));
});

test('lower internal resolution keeps the output size', () => {
  const q = { scale: 1, maxPixels: 2.4e6 };
  assert.deepEqual(scales(1280, 720, 1, q, 1), { out: 1, inner: 1 });
  const s = scales(1280, 720, 1, q, .7); assert.equal(s.out, 1); assert.ok(Math.abs(s.inner - .7) < 1e-9);
  assert.equal(scales(1280, 720, 1, q, .1).inner, TUNE.taaMinScale);
});

test('velocity shaders and reactive draws', () => {
  const v = velocityShader(THREE.ShaderLib.depth.vertexShader, { prev: 'transformed.y -= 1.;' });
  assert.ok(v.indexOf('gvRest = transformed') < v.indexOf('<skinning_vertex>') && v.includes('GV_OLD_POS'));
  assert.equal(velocityShader('void main(){}'), null);
  const c = crowdMotion('mat4 cBoneM(float b) {\n return mat4(texelFetch(uCrowd, ivec2(0), 0));\n}\nvoid cSkin() {\n cSkinM = cBoneM(1.);\n}\n', { uCrowd: {} });
  assert.ok(c.pars.includes('gvOldRig') && !c.pars.includes('uCrowd'));
  assert.equal(reactive(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), {}), false);
  assert.equal(reactive(new THREE.ShaderMaterial({ transparent: true }), { userData: { reactive: true } }), true);
  assert.equal(differs([0, 1], [0, 1], 2), false);
});

test('older cut-outs join the temporal resolve', () => {
  assert.equal(bridgeTemporal('float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));'), 'float d = gDither(gl_FragCoord.xy);');
  assert.match(bridgeTemporal('if (cAlpha < 0.4) discard;'), /gSoftCut/);
  assert.equal(ditherOf({ alphaTest: .5, userData: { dither: false } }), 0);
  assert.ok(ditherOf({ alphaTest: .5, userData: {} }, true) > 0);
});
