// Browser test of backend selection, startup and runtime fallback, and a smoke render on gpu.
// Skipped where Chrome or playwright-core is missing (run tools/setup.sh gpu).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, watch, NODE } from '../tools/webgpu/browser.mjs';

const skip = !fs.existsSync(path.join(NODE, 'playwright-core')) || !fs.existsSync(process.env.CHROME_BIN || '/usr/local/bin/google-chrome') ? 'needs tools/setup.sh gpu' : false;
const PAGE = `<!doctype html><body style="margin:0"><canvas id="scene" class="view" data-quality="x" width="160" height="90"></canvas><script type="module">
import * as THREE from '/tests/book-kit/runtime/three.js';
import { createEngine } from '/tests/book-kit/runtime/core/engine.js';
import { lastDecision, rememberedFailure } from '/tests/book-kit/runtime/webgpu/select.js';
const mean = async e => { const { data } = await e.impl.readPixels({ settle: 1 }); let s = 0; for (let i = 0; i < data.length; i += 4) s += data[i] + data[i + 1] + data[i + 2]; return s / (data.length / 4) / 3; };
const build = e => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), e.material('standard', { color: [0.8, 0.3, 0.2] })); m.castShadow = true; e.scene.add(m); return m; };
window.run = async (sim, extra = {}) => {
  if (extra.ownCanvas) extra = { ...extra, replaceCanvas: () => document.createElement('canvas') };
  const canvas = document.getElementById('scene'), r = { rebuilt: 0, events: [] }; let fell;
  const done = new Promise(res => { fell = res; });
  const e = await createEngine({ canvas, tier: 'low', fixedStep: true, backend: 'gpu', gpu: { simulate: sim, remember: true }, onFallback: (reason, next, old) => fell({ reason, next, old }), ...extra });
  r.backend = e.backend; r.decision = lastDecision(); r.sameCanvas = document.getElementById('scene') === canvas;
  e.resize(160, 90, 1); e.camera.position.set(0, 1, 5); e.camera.lookAt(0, 0, 0);
  e.setEnvironment('studio'); e.setLook('reference'); const l = e.addLight({ pos: [1, 2, 3], intensity: 5 }); l.intensity = 7;
  let mesh = build(e);
  const probe = e.addProbe({ pos: [0, 1, 0] }); e.addProbe({ pos: [1, 1, 0] }).remove();
  const sys = e.add({ rebuild(next) { r.rebuilt++; mesh.removeFromParent(); mesh = build(next); } }); e.services.sys = sys;
  e.services.idle = e.add({ update() {} });
  e.on('contextlost', () => r.events.push('contextlost'));
  if (e.backend !== 'gpu' || !sim) { e.render(1 / 60); r.mean = await mean(e); r.stats = e.stats(); r.remembered = rememberedFailure()?.reason || null; return r; }
  for (let i = 0; i < 5; i++) e.render(1 / 60);
  const f = await Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error('no fallback')), 30000))]);
  const c = document.getElementById('scene');
  Object.assign(r, { reason: f.reason, next: f.next.backend, old: f.old === e, swapped: c !== canvas && f.next.renderer.domElement === c, cls: c.className, data: c.dataset.quality,
    lights: f.next.impl.lights().map(h => h.intensity), report: [f.next.fallback.rebuilt, f.next.fallback.notRebuilt], linked: f.next.fallback.handle(probe) !== probe, env: f.next.impl.environment.preset, remembered: rememberedFailure()?.reason || null, after: lastDecision().reason });
  l.intensity = 8; r.linkedLight = f.next.impl.lights()[0].intensity; r.items = [...e.journal.items].length;
  f.next.render(1 / 60); r.mean = await mean(f.next);
  return r;
};
window.live = async () => {
  const canvas = document.getElementById('scene');
  const e = await createEngine({ canvas, tier: 'medium', backend: 'gpu', governor: true, env: 'day' });
  e.resize(160, 90, 1); e.camera.position.set(0, 1, 5); e.camera.lookAt(0, 0, 0); build(e);
  for (let i = 0; i < 12; i++) { e.render(1 / 30); await new Promise(r => setTimeout(r, 120)); }
  await new Promise(r => setTimeout(r, 500));
  const d = canvas.getContext('2d').getImageData(80, 45, 1, 1).data;
  const metered = e.impl._owner.expo.ready;
  e.impl.setScale(0.75); e.render(1 / 30); e.setTier('low'); e.render(1 / 30);
  const r = { shown: d[0] + d[1] + d[2], metered, errors: e.impl.errors, backend: e.backend, tier: e.stats().tier };
  e.dispose(); return r;
};
window.families = async () => {
  const e = await createEngine({ canvas: document.getElementById('scene'), tier: 'low', fixedStep: true, backend: 'gpu', gpu: { warn: false } });
  const seen = []; e.on('familyfallback', f => seen.push(f.family));
  e.material('standard'); e.material('skin'); e.material('skin'); e.material('nonsense');
  e.impl.lit({}, { key: 'old', surface: 's.rough = 1.0;' }); e.addPass({ name: 'echo', glsl: 'vec3 kitPass(vec3 c, vec2 uv){ return c; }' });
  const m = new THREE.ShaderMaterial(); m.name = 'legacy'; e.scene.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); e.resize(64, 36); e.render(0); e.render(0);
  const r = { fellBack: e.impl.families().fellBack, names: e.stats().fallbackFamilies, seen }; e.dispose(); return r;
};
window.stale = async () => {
  const e = await createEngine({ canvas: document.getElementById('scene'), tier: 'low', fixedStep: true, backend: 'gpu' });
  e.resize(160, 90, 1); e.camera.position.set(0, 1, 5); e.camera.lookAt(0, 0, 0); e.setEnvironment({ preset: 'day', sun: false, gi: false }); e.setLook('reference'); build(e);
  e.render(1 / 60); const a = await mean(e);
  const l = e.addLight({ pos: [0, 1, 3], intensity: 40 }); e.render(1 / 60); const b = await mean(e);
  l.remove(); e.render(1 / 60); const c = await mean(e); e.dispose(); return [a, b, c];
};
window.character = async () => {
  const e = await createEngine({ canvas: document.getElementById('scene'), tier: 'high', fixedStep: true, backend: 'gpu', gpu: { warn: false, health: false } });
  const { growStrands } = await import('/tests/book-kit/runtime/webgpu/lighting.js');
  e.resize(160, 120, 1); e.camera.fov = 30; e.camera.near = 0.05; e.camera.position.set(0, 0, 0.8); e.camera.lookAt(0, 0, 0); e.camera.updateProjectionMatrix();
  e.setEnvironment({ preset: 'day', gi: false }); e.setLook('reference');
  e.addLight({ type: 'spot', pos: [1, 1, 1], target: [0, 0, 0], intensity: 10, shadow: true });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), e.material('skin', { color: [0.6, 0.4, 0.3] })); head.castShadow = true; e.scene.add(head);
  // two eyeballs in one skinned mesh, as cast builds them
  const g = new THREE.SphereGeometry(0.012, 24, 16), p = g.attributes.position, uv = g.attributes.uv, n = p.count;
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize(), a = Math.acos(v.z) / 2.3 * 0.5, l = Math.hypot(v.x, v.y) || 1; uv.setXY(i, 0.5 + v.x / l * a, 0.5 - v.y / l * a); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
  const bone = new THREE.Bone(); bone.name = 'head'; const eye = new THREE.SkinnedMesh(g, e.material('eye', {})); eye.add(bone); eye.bind(new THREE.Skeleton([bone])); eye.position.set(0.03, 0.02, 0.1); e.scene.add(eye);
  const guides = new Float32Array(20 * 6 * 3); for (let i = 0; i < 20; i++) for (let k = 0; k < 6; k++) guides.set([(i - 10) * 0.005, 0.1 - k * 0.004, k * 0.01], (i * 6 + k) * 3);
  const hair = e.impl.strands({ points: growStrands(guides, 6, { perGuide: 4 }), segments: 6, color: 'auburn', grey: 0.2 }); e.scene.add(hair.object);
  e.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), e.material('hair', { color: 'blonde' })));
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), e.material('cloth', { fabric: 'knit', color: [0.2, 0.2, 0.3] })); cloth.position.y = -0.15; e.scene.add(cloth);
  head.material.userData.kit.set('wet', 0.5); hair.set('grey', 0.5);
  e.render(1 / 60); e.render(1 / 60); const m = await mean(e);
  const O = e.impl._owner, r = { mean: m, errors: e.impl.errors.slice(0, 3), sss: !!O.frame.pSSS, gi: !!O.frame.pGI, inset: !!O.G.shadows.inset, fitted: !!g.attributes.tangent, strands: hair.count };
  hair.dispose(); e.dispose(); return r;
};
window.ready = true;
</script>`;

let srv, b;
// The worked example in the README runs as written.
const readme = fs.readFileSync(new URL('../runtime/webgpu/README.md', import.meta.url), 'utf8');
const example = readme.match(/<!-- example:fallback -->\n```js\n([\s\S]*?)```/)[1].replaceAll("'./kit/", "'/tests/book-kit/runtime/")
  .replace("backend: 'auto',", "backend: 'auto', base: '/tests/book-kit/assets/',") + '\nwindow.EX = { state, get engine() { return engine; }, get world() { return world; }, get swapping() { return swapping; } };';
const EXAMPLE = `<!doctype html><body style="margin:0"><canvas id="scene" class="view" data-quality="" style="width:100vw;height:100vh"></canvas><script type="module">${example}</script>`;
test.before(async () => { if (skip) return; srv = await serve({ pages: { '/t.html': PAGE, '/ex.html': EXAMPLE } }); b = await launch(); });
test.after(async () => { await b?.close(); srv?.close(); });
async function run(sim, extra, query = '') {
  const ctx = await b.newContext({ viewport: { width: 160, height: 90 } }), p = await ctx.newPage(), log = watch(p, { quiet: true });
  try {
    await p.goto(`${srv.url}/t.html${query}`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
    return await p.evaluate(([s, x]) => window.run(s, x), [sim, extra]);
  } catch (e) { throw new Error(e.message + '\n' + log.lines.join('\n')); } finally { await ctx.close(); }
}

test('gpu renders and reads back', { skip }, async () => {
  const r = await run(null); assert.equal(r.backend, 'gpu'); assert.equal(r.stats.backend, 'gpu'); assert.ok(r.mean > 20, `mean ${r.mean}`); assert.equal(r.stats.lights, 1);
});
test('auto declines a software adapter and leaves the canvas alone', { skip }, async () => {
  const r = await run(null, { backend: 'auto', tier: 'medium', modules: ['anim'] }); assert.equal(r.backend, 'gl'); assert.equal(r.decision.reason, 'software-adapter'); assert.ok(r.sameCanvas);
});
test('auto stays on gl while a module is not ready', { skip }, async () => {
  const r = await run(null, { backend: 'auto', tier: 'medium', modules: ['anim', 'no-such-module'] });
  assert.equal(r.backend, 'gl'); assert.equal(r.decision.reason, 'modules'); assert.equal(r.decision.detail, 'no-such-module');
});
test('?gfx=webgl wins', { skip }, async () => { assert.equal((await run(null, {}, '?gfx=webgl')).backend, 'gl'); });
for (const [sim, reason] of [['init', 'init-failed'], ['validation', 'validation']]) test(`startup ${sim} failure falls back on the same canvas`, { skip }, async () => {
  const r = await run(sim); assert.equal(r.backend, 'gl'); assert.equal(r.decision.reason, reason); assert.equal(r.remembered, reason); assert.ok(r.sameCanvas); assert.ok(r.mean > 20);
});
for (const [sim, reason] of [['lost', 'device-lost'], ['error', 'render-error'], ['health', 'health']]) test(`runtime ${sim} failure swaps to gl and replays the scene`, { skip }, async () => {
  const r = await run(sim, { gpu: { simulate: sim, remember: true, offscreen: false }, ownCanvas: sim === 'error' });
  assert.deepEqual(r.report, [['sys'], ['idle']]); assert.ok(r.linked); assert.equal(r.linkedLight, 8);
  assert.equal(r.backend, 'gpu'); assert.equal(r.reason, reason); assert.equal(r.next, 'gl'); assert.ok(r.old); assert.ok(r.swapped);
  assert.equal(r.cls, 'view'); assert.equal(r.data, 'x'); assert.equal(r.rebuilt, 1); assert.deepEqual(r.lights, [7]); assert.equal(r.env, 'studio');
  assert.equal(r.remembered, reason); assert.equal(r.after, reason); assert.ok(r.mean > 20, `mean ${r.mean}`);
  if (sim === 'lost') assert.deepEqual(r.events, ['contextlost']);
});
test('live loop presents, meters and changes scale and tier', { skip }, async () => {
  const p = await b.newPage({ viewport: { width: 160, height: 90 } }); await p.goto(`${srv.url}/t.html`); await p.waitForFunction(() => window.ready);
  const r = await p.evaluate(() => window.live()); await p.close();
  assert.deepEqual(r.errors, []); assert.ok(r.shown > 30, `shown ${r.shown}`); assert.ok(r.metered); assert.equal(r.tier, 'low');
});
const call = async name => { const p = await b.newPage({ viewport: { width: 160, height: 90 } }); try { await p.goto(`${srv.url}/t.html`); await p.waitForFunction(() => window.ready); return await p.evaluate(n => window[n](), name); } finally { await p.close(); } };
test('families that fell back are reported', { skip }, async () => {
  const r = await call('families');
  assert.deepEqual(r.fellBack, [{ family: 'skin', kind: 'stand-in', count: 2 }, { family: 'nonsense', kind: 'standard', count: 1 }, { family: 'glsl:old', kind: 'glsl', count: 1 }, { family: 'pass:echo', kind: 'glsl', count: 1 }, { family: 'glsl:legacy', kind: 'glsl', count: 1 }]);
  assert.deepEqual(r.names, r.seen);
});
test('the last light leaves no trace when removed', { skip }, async () => {
  const [a, lit, c] = await call('stale'); assert.ok(lit > a + 2, `${a} ${lit}`); assert.ok(Math.abs(c - a) < 1, `${a} ${c}`);
});
test('the README example survives a device loss', { skip }, async () => {
  const p = await b.newPage({ viewport: { width: 240, height: 135 } }), log = watch(p, { quiet: true });
  try {
    await p.goto(`${srv.url}/ex.html?gfx=webgpu&gpuFail=lost&tier=low`);
    await p.waitForFunction(() => window.EX?.engine.backend === 'gl' && !EX.swapping && EX.engine.frame > 3, null, { timeout: 60000 });
    await p.mouse.click(100, 60);
    const r = await p.evaluate(() => { const e = EX.engine, c = document.getElementById('scene'); return { lights: e.impl.lights().map(l => l.enabled), on: EX.state.lampOn, cls: c.className, q: c.dataset.quality, same: c === e.renderer.domElement, anim: e.services.anim?.engine === e, report: e.fallback.notRebuilt }; });
    assert.deepEqual(r, { lights: [false], on: false, cls: 'view', q: 'low', same: true, anim: true, report: ['anim'] });
    assert.deepEqual(log.errors, []);
  } catch (e) { throw new Error(e.message + '\n' + log.lines.join('\n')); } finally { await p.close(); }
});
test('skin, eyes, strands and cloth render with close-up shadows and diffusion', { skip }, async () => {
  const r = await call('character'); assert.deepEqual(r.errors, []); assert.ok(r.mean > 20);
  assert.ok(r.sss && r.gi && r.inset && r.fitted, JSON.stringify(r)); assert.equal(r.strands, 80);
});
