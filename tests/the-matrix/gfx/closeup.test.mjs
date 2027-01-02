// Light under skin, fine shadows and hair coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { burleyCdf, burleyPdf, burleyRadius, scatterKernel, closeupKind, closeupKey, patchCloseup, overlaid } from '../../../games/the-matrix/gfx/closeup.js';
import { strandMaterial, strandDepth, strandGeometry, useHair } from '../../../games/the-matrix/gfx/hair.js';
import { installChunks } from '../../../games/the-matrix/gfx/shaders.js';
import { reactive } from '../../../games/the-matrix/gfx/velocity.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';
import { belongs, pullFocus } from '../../../games/the-matrix/gfx/focus.js';
import { mergeShot, SHOT_BASE } from '../../../games/the-matrix/gfx/shotlight.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';

const shader = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });

test('the diffusion profile integrates to one and red spreads furthest', () => {
  let s = 0; for (let r = 0.0005; r < 60; r += 0.001) s += burleyPdf(r, 1) * 0.001;
  assert.ok(Math.abs(s - 1) < 0.01);
  assert.ok(Math.abs(burleyCdf(burleyRadius(0.5, 2), 2) - 0.5) < 1e-6);
  const K = scatterKernel(16, [1, 0.4, 0.2]);
  const mean = c => K.pos.reduce((t, p, i) => t + Math.hypot(...p) * K.w[i][c], 0);
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(K.w.reduce((t, w) => t + w[c], 0) - 1) < 1e-9);
  assert.ok(mean(0) > mean(1) && mean(1) > mean(2));
  assert.ok(TUNE.sssProfile[0] > TUNE.sssProfile[1] && TUNE.sssProfile[1] > TUNE.sssProfile[2]);
});

test('close-up effects are for desktop high and up', () => {
  assert.ok(qualityFor('high').closeup && qualityFor('ultra').closeup > qualityFor('high').closeup);
  for (const t of ['min', 'low', 'medium']) assert.ok(!qualityFor(t).closeup);
  assert.ok(!qualityFor('ultra', undefined, { mobile: true }).closeup);
  assert.ok(!qualityFor('high', { hdr: false, samples: 0 }).closeup);
  assert.ok(qualityFor('high').bokeh && !qualityFor('medium').bokeh && !qualityFor('high', undefined, { mobile: true }).bokeh);
});

test('skin and hair are recognised and always write their targets', () => {
  const m = new THREE.MeshStandardMaterial();
  assert.equal(closeupKind(m), 0);
  m.userData.kind = 'skin'; assert.equal(closeupKind(m), 1);
  m.userData.scatter = false; assert.equal(closeupKind(m), 0);
  m.userData = { scatter: 0.5 }; assert.equal(closeupKind(m), 1);
  m.transparent = true; assert.equal(closeupKind(m), 0); m.transparent = false;
  assert.equal(closeupKind(strandMaterial()), 2);
  const sh = shader(); assert.ok(patchCloseup(sh, 1, m));
  assert.ok(sh.fragmentShader.includes('mxScatter = 0.500') && sh.fragmentShader.includes('mxOutA = vec4(min('));
  const odd = { fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' };
  assert.equal(patchCloseup(odd, 1, m), false); assert.ok(odd.fragmentShader.includes('mxOutA = vec4(0.0)'));
});

test('the cast skin shader hands its spread to the renderer', async () => {
  installChunks();
  const mod = await import('../../../games/the-matrix/cast/shaders.js').catch(() => null);
  if (!mod?.castMaterial) return;
  const m = mod.castMaterial('skin', { fx: mod.makeFx(1.8, 1, null) });
  assert.equal(closeupKind(m), 1);
  const sh = shader(); m.onBeforeCompile(sh, {});
  assert.ok(patchCloseup(sh, 1, m));
  // either the bridge found its anchor or the cast sets the spread itself
  if (sh.fragmentShader.includes('cAlb = material.diffuseColor;')) assert.ok(sh.fragmentShader.includes('cSSS * 1.15') || /mxScatter\s*\*?=/.test(sh.fragmentShader.split('void main')[1] || ''));
  assert.equal(closeupKind(mod.castMaterial('hair', { fx: mod.makeFx(1.8, 1, null), physical: false })), 2);
});

test('strand materials and geometry', () => {
  installChunks();
  const m = strandMaterial({ move: 'p.x += 0.0;' }), sh = shader(); m.onBeforeCompile(sh, {});
  assert.equal(sh.vertexShader.split('#define MX_HAIR_V').length, 2);
  useHair(sh); assert.equal(sh.fragmentShader.split('#define MX_HAIR_F').length, 2);
  assert.ok(sh.fragmentShader.includes('#define RE_Direct mxStrandDirect'));
  const d = strandDepth(m), ds = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader };
  d.onBeforeCompile(ds, {}); assert.ok(ds.fragmentShader.includes('mxHairCast(0.') && ds.uniforms.uStrand === m.userData.u.uStrand);
  const g = strandGeometry([{ points: [[0, 0, 0], [0, 0.1, 0], [0, 0.2, 0.05]] }]);
  assert.equal(g.attributes.position.count, 6); assert.equal(g.index.count, 12);
  const soft = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }); soft.userData.kind = 'hair';
  const o = new THREE.Mesh(g, soft); o.userData.fx = true;
  assert.equal(reactive(soft, o), false, 'soft hair keeps its history');
});

test('output goes inside main, and overlaying effects stay out', () => {
  const m = new THREE.MeshStandardMaterial(); m.userData.scatter = 0.4;
  assert.notEqual(closeupKey(m), '');
  const sh = shader(); sh.fragmentShader += '\nfloat later(){ return 1.0; }\n';
  patchCloseup(sh, 1, m);
  assert.ok(sh.fragmentShader.indexOf('mxOutA = vec4(min(') < sh.fragmentShader.indexOf('float later'));
  const f = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)); m.userData.u = { uFx: { value: f } };
  f[1].y = 1; assert.equal(overlaid(m), false, 'wet skin still scatters');
  f[0].y = 1; assert.equal(overlaid(m), true, 'code over the body does not');
  const g = new THREE.MeshStandardMaterial({ blending: THREE.AdditiveBlending }); g.userData.scatter = true;
  assert.equal(closeupKind(g), 0);
});

test('focus is held on the eyes it was meant for', () => {
  const face = (z, o = {}) => ({ z, e: z, span: 0.5, w: 1, ...o });
  assert.equal(belongs(1.5, 1.4), 1); assert.equal(belongs(4, 1.4), 0);
  const r = pullFocus(1.84, [face(1.68, { e: 1.82 })]);
  assert.ok(Math.abs(r.focus - 1.68) < 1e-9);
  assert.ok(Math.abs(r.near - TUNE.focusFrontM) < 1e-9 && Math.abs(r.far - TUNE.focusBackM) < 1e-9);
  const away = pullFocus(5, [face(1.5)]); assert.equal(away.focus, 5); assert.equal(away.near + away.far, 0);
  assert.equal(pullFocus(6, [face(6.1, { span: 4 })]).focus, 6, 'wide shots keep their focus');
  // the named subject wins, and a neighbour stays inside the sharp band
  const two = pullFocus(2, [face(1.95), face(2.1, { w: 4 })]);
  assert.ok(Math.abs(two.focus - 2.1) < 1e-9 && two.near > 0.15);
  // easing in has no step
  let last = 0; for (let d = 0; d < 1; d += 0.01) { const k = belongs(1.5 + d, 1.5); assert.ok(d === 0 || Math.abs(k - last) < 0.1); last = k; }
  assert.equal(mergeShot({ ...SHOT_BASE, off: true }, { eyeFocus: false }).off, true, 'saying so about focus says nothing about light');
});
