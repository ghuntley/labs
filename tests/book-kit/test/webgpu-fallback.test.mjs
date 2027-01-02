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
  const canvas = document.getElementById('scene'), r = { rebuilt: 0, events: [] }; let fell;
  const done = new Promise(res => { fell = res; });
  const e = await createEngine({ canvas, tier: 'low', fixedStep: true, backend: 'gpu', gpu: { simulate: sim, remember: true }, onFallback: (reason, next, old) => fell({ reason, next, old }), ...extra });
  r.backend = e.backend; r.decision = lastDecision(); r.sameCanvas = document.getElementById('scene') === canvas;
  e.resize(160, 90, 1); e.camera.position.set(0, 1, 5); e.camera.lookAt(0, 0, 0);
  e.setEnvironment('studio'); e.setLook('reference'); const l = e.addLight({ pos: [1, 2, 3], intensity: 5 }); l.intensity = 7;
  let mesh = build(e);
  e.add({ rebuild(next) { r.rebuilt++; mesh.removeFromParent(); mesh = build(next); } });
  e.on('contextlost', () => r.events.push('contextlost'));
  if (e.backend !== 'gpu' || !sim) { e.render(1 / 60); r.mean = await mean(e); r.stats = e.stats(); r.remembered = rememberedFailure()?.reason || null; return r; }
  for (let i = 0; i < 5; i++) e.render(1 / 60);
  const f = await Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error('no fallback')), 30000))]);
  const c = document.getElementById('scene');
  Object.assign(r, { reason: f.reason, next: f.next.backend, old: f.old === e, swapped: c !== canvas && f.next.renderer.domElement === c, cls: c.className, data: c.dataset.quality,
    lights: f.next.impl.lights().map(h => h.intensity), env: f.next.impl.environment.preset, remembered: rememberedFailure()?.reason || null, after: lastDecision().reason });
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
window.ready = true;
</script>`;

let srv, b;
test.before(async () => { if (skip) return; srv = await serve({ pages: { '/t.html': PAGE } }); b = await launch(); });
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
  const r = await run(null, { backend: 'auto', tier: 'medium' }); assert.equal(r.backend, 'gl'); assert.equal(r.decision.reason, 'software-adapter'); assert.ok(r.sameCanvas);
});
test('?gfx=webgl wins', { skip }, async () => { assert.equal((await run(null, {}, '?gfx=webgl')).backend, 'gl'); });
for (const [sim, reason] of [['init', 'init-failed'], ['validation', 'validation']]) test(`startup ${sim} failure falls back on the same canvas`, { skip }, async () => {
  const r = await run(sim); assert.equal(r.backend, 'gl'); assert.equal(r.decision.reason, reason); assert.equal(r.remembered, reason); assert.ok(r.sameCanvas); assert.ok(r.mean > 20);
});
for (const [sim, reason] of [['lost', 'device-lost'], ['error', 'render-error'], ['health', 'health']]) test(`runtime ${sim} failure swaps to gl and replays the scene`, { skip }, async () => {
  const r = await run(sim, { gpu: { simulate: sim, remember: true, offscreen: false } });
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
