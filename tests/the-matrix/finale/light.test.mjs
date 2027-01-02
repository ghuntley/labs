// Lighting choices the renderer survey turned up.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { sets } from '../../../games/the-matrix/acts/finale/index.js';
import { sunless } from '../../../games/the-matrix/acts/finale/sets/fin-city.view.js';
import { clearGlow, splice } from '../../../games/the-matrix/acts/finale/view/portrait.js';
import { carrySunPatch } from '../../../games/the-matrix/gfx/hook.js';
import { installChunks } from '../../../games/the-matrix/gfx/shaders.js';
import { resolveLook } from '../../../games/the-matrix/gfx/looks.js';

test('the baked city shade reaches every sun path of the renderer once', () => {
  installChunks();
  const src = THREE.ShaderChunk.lights_fragment_begin, paths = src.split('/*mxsun*/').length - 1, out = carrySunPatch(sunless(src));
  assert.ok(paths > 0);
  assert.equal(out.split('cSun').length - 1, paths + 1);
});

test('a shadowless sun keeps its shadow maps off', () => {
  for (const d of Object.values(sets)) for (const v of [{}, ...Object.values(d.variants || {})]) {
    const L = resolveLook(v.look || d.look, { ...d.env, ...v.env });
    if (L.sun?.shadow === false && L.vol?.density > 0) assert.equal(L.vol.sun, 0, d.id);
  }
});

test('beats on the ship leave the dimming of the set alone', async () => {
  for (const [id, beat] of [['the-one', 'awake'], ['the-one', 'emp'], ['fire-escape', 'breach'], ['fire-escape', 'swarm'], ['chase', 'alarm']]) {
    const i = (await loadChapter(id)).beats.findIndex(b => b.id === beat), seen = new Set();
    await autoplay(id, { beat: i, single: true, quick: true, limit: 60, each(g) {
      if (g.setId !== 'neb-core' || g.beat !== i) return;
      seen.add(g.lookId);
      assert.equal(g.lookOver?.dim, undefined, `${id}/${beat}`); assert.equal(g.lookOver?.exposure, undefined, `${id}/${beat}`);
    } });
    assert.deepEqual([...seen], ['real-world'], `${id}/${beat}`);
  }
});

test('the console glow steps aside only while a staged camera is inside it', () => {
  const root = new THREE.Group(), glow = new THREE.Sprite(), small = new THREE.Sprite();
  glow.position.set(0, 2, -6.5); glow.scale.setScalar(5); small.position.copy(glow.position); root.add(glow, small);
  const V = { root, R: { camera: new THREE.PerspectiveCamera() } }, g = { gen: 1, fin: { gen: 1 }, setId: 'neb-core', cam: { mode: 'shot' } };
  V.R.camera.position.set(0.6, 1.7, -6.75); clearGlow(V, g);
  assert.equal(glow.visible, false); assert.equal(small.visible, true);
  V.R.camera.position.set(-2.6, 2.1, -3.6); clearGlow(V, g); assert.equal(glow.visible, true);
  V.R.camera.position.set(0.6, 1.7, -6.75); clearGlow(V, g); g.cam.mode = 'follow'; clearGlow(V, g); assert.equal(glow.visible, true);
});

test('no set switches off the renderer\'s lighting or post, and chosen panoramas exist', async () => {
  const { HDRIS } = await import('../../../games/the-matrix/gfx/hdrimanifest.js');
  for (const d of Object.values(sets)) for (const v of [{}, ...Object.values(d.variants || {})]) {
    const env = { ...d.env, ...v.env }, L = resolveLook(v.look || d.look, env);
    for (const k of ['ao', 'vol', 'bloom', 'dof', 'fog', 'fill', 'contact', 'hdri']) assert.ok(env[k] !== false && env[k] !== 0, `${d.id} ${k}`);
    assert.ok(HDRIS[typeof L.hdri === 'string' ? L.hdri : L.hdri?.id], `${d.id} hdri`);
  }
  // out among the towers, whose shade is baked, contact shadows ease off and grounding stays
  const c = sets['fin-city']; assert.equal(resolveLook(c.look, c.env).hdri.id, 'clear');
  assert.equal(resolveLook(c.variants.roof.look, { ...c.env, ...c.variants.roof.env }).hdri.id, 'haze');
  const up = resolveLook(c.look, c.env, c.aloft); assert.ok(up.contact > 0 && up.contact < 1); assert.equal(up.grounding, 1);
});

test('portrait lighting eases the renderer\'s rim ahead of the lights', () => {
  installChunks();
  assert.match(THREE.ShaderChunk.lights_pars_begin, /#define MX_RIM2 /); assert.match(THREE.ShaderChunk.lights_fragment_maps, /MX_RIM2/);
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; splice(sh);
  const f = sh.fragmentShader, at = f.indexOf('#define MX_RIM2 finRim');
  assert.ok(at > f.indexOf('#include <lights_pars_begin>') && at < f.indexOf('#include <lights_fragment_maps>'));
  assert.ok('finP5' in sh.uniforms);
});

test('portrait lighting finds the skin scattering helpers of the characters', async () => {
  const { SKIN_PARS } = await import('../../../games/the-matrix/cast/skinlight.js');
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader.replace('#include <common>', '#include <common>\nfloat cAO = 1.0; float cSSS = 0.0;\n' + SKIN_PARS) };
  splice(sh); assert.match(sh.fragmentShader, /#define FIN_SSS/);
  const plain = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; splice(plain); assert.doesNotMatch(plain.fragmentShader, /#define FIN_SSS/);
});
