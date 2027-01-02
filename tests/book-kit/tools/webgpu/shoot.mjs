#!/usr/bin/env node
// Captures harness stills on the gpu backend and prints stats.
//   node tools/webgpu/shoot.mjs <scene.js relative to harness/> <out.jpg|outdir> [--tier high] [--size 1280x720]
//        [--shots a,b] [--steps 4] [--settle 16] [--query k=v] [--gfx webgpu|webgl] [--eval "js"] [--strict]
import fs from 'node:fs'; import path from 'node:path';
import { args, serve, launch, watch, saveDataURL } from './browser.mjs';

export async function openHarness(b, srv, { scene, tier = 'high', gfx = 'webgpu', W = 1280, H = 720, query = '', quiet = false, timeout = 300000 }) {
  const p = await b.newPage({ viewport: { width: W, height: H } }); const log = watch(p, { quiet });
  await p.goto(`${srv.url}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(scene)}&tier=${tier}&gfx=${gfx}&${query}`);
  await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout, polling: 200 });
  const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  return { p, log };
}
export const grab = (p, shot, steps, settle, type = 'image/jpeg') => p.evaluate(async ([s, n, k, t]) => {
  if (s) await KIT.shot(s); const t0 = performance.now(); KIT.step(n);
  const d = await (KIT.engine.impl.capture ? KIT.engine.impl.capture(t, k == null ? {} : { settle: k }) : KIT.capture(t));
  return { d, ms: performance.now() - t0, stats: KIT.engine.impl.stats?.() || null, errors: KIT.engine.impl.errors || [] };
}, [shot, steps, settle, type]);

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('webgpu/shoot.mjs')) {
  const a = args(), [scene = './webgpu.js', out = '/tmp/webgpu.jpg'] = a.pos, [W, H] = a.get('size', '1280x720').split('x').map(Number), gfx = a.get('gfx', 'webgpu');
  const srv = await serve(), b = await launch({ gfx: gfx === 'webgl' ? 'webgl' : 'webgpu' }); let code = 0;
  try {
    const t0 = Date.now();
    const { p, log } = await openHarness(b, srv, { scene, tier: a.get('tier', 'high'), gfx, W, H, query: a.get('query', '') });
    const backend = await p.evaluate(() => KIT.engine.backend);
    console.log(`backend ${backend}, ready in ${Date.now() - t0} ms`);
    if (gfx === 'webgpu' && backend !== 'gpu') { console.error('fell back to', backend, JSON.stringify(await p.evaluate(async () => (await import('/tests/book-kit/runtime/webgpu/select.js')).lastDecision()))); code = 1; }
    if (a.opt.eval) console.log(JSON.stringify(await p.evaluate(a.opt.eval), null, 1));
    const shots = String(a.get('shots', '')).split(',').filter(Boolean); if (shots.length) fs.mkdirSync(out, { recursive: true });
    for (const s of shots.length ? shots : [null]) {
      const file = s ? path.join(out, s + '.jpg') : out;
      const r = await grab(p, s, +a.get('steps', 2), a.opt.settle === undefined ? null : +a.opt.settle, file.endsWith('.png') ? 'image/png' : 'image/jpeg');
      saveDataURL(file, r.d); console.log(file, Math.round(r.ms) + ' ms', JSON.stringify(r.stats));
      if (r.errors.length) { console.error(r.errors.slice(0, 5).join('\n')); code = 1; }
    }
    if (log.errors.length && a.opt.strict) code = 1;
  } catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
  process.exit(code);
}
