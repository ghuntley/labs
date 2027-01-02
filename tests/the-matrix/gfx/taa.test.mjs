// Pure parts of temporal antialiasing and motion vectors.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { halton, jitter, phasesFor, jumped } from '../../../games/the-matrix/gfx/taa.js';
import { velocityShader, reactive, moved, createVelocity } from '../../../games/the-matrix/gfx/velocity.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';

test('jitter covers the pixel evenly', () => {
  assert.equal(halton(1, 2), 0.5); assert.equal(halton(3, 2), 0.75);
  let sx = 0, sy = 0; const seen = new Set();
  for (let i = 0; i < 16; i++) { const [x, y] = jitter(i, 16); assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5); sx += x; sy += y; seen.add(x + ',' + y); }
  assert.equal(seen.size, 16); assert.ok(Math.abs(sx / 16) < 0.06 && Math.abs(sy / 16) < 0.06);
  assert.deepEqual(jitter(16, 16), jitter(0, 16));
  assert.equal(phasesFor(1), 8); assert.ok(phasesFor(1.5) > 8 && phasesFor(4) === 32);
});

test('camera jumps count as cuts', () => {
  const a = new THREE.Matrix4(), b = new THREE.Matrix4().makeTranslation(0.2, 0, 0);
  assert.equal(jumped(a, b, 2, 2), false);
  assert.equal(jumped(a, new THREE.Matrix4().makeTranslation(20, 0, 0), 2, 2), true);
  assert.equal(jumped(a, new THREE.Matrix4().makeRotationY(2), 2, 2), true);
  assert.equal(jumped(a, a, 2, 3), true);
});

test('temporal antialiasing is for desktops', () => {
  assert.ok(qualityFor('high').taa && qualityFor('medium').taa);
  assert.ok(!qualityFor('low').taa && !qualityFor('min').taa);
  assert.ok(!qualityFor('high', undefined, { mobile: true }).taa);
  assert.ok(!qualityFor('high', { hdr: false, samples: 0 }).taa);
});

test('velocity shaders and tracking', () => {
  const s = velocityShader(THREE.ShaderLib.depth.vertexShader, 'void main(){}', { prev: 'transformed.y -= 1.0;' });
  assert.ok(s.vs.includes('vec3 mxRest') && s.vs.includes('MX_OLD_POS') && s.fs.includes('mxInner();'));
  assert.equal(velocityShader('void main(){}', 'void main(){}'), null);
  const o = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  assert.equal(reactive(o.material, o), false);
  assert.equal(reactive(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), o), true);
  assert.equal(reactive(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), o), false);
  o.userData.reactive = true; assert.equal(reactive(o.material, o), true); delete o.userData.reactive;
  assert.ok(!moved(o.matrix.elements, o.matrixWorld.elements));
  const V = createVelocity({ renderer: { setRenderTarget() {}, clear() {}, render() {} } }), M = new THREE.Matrix4();
  const frame = () => { V.begin(true); o.updateMatrixWorld(); V.note(o.geometry, o.material, o, null); V.render(null, null, M, M, null); return V.count; };
  assert.equal(frame(), 0); assert.equal(frame(), 0);
  o.position.x = 0.1; assert.equal(frame(), 1); assert.equal(frame(), 0);
  V.reset(); o.position.x = 0.5; assert.equal(frame(), 0, 'nothing moves across a cut');
});
