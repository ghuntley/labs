// Quick look-development captures in a sandbox set.
//   node tests/the-matrix/machines/look.mjs <script.mjs> [--dir /tmp/look] [--q high] [--size 960x540] [--args gfx=handheld]
// The script exports default [{out, set, variant, setup, eval, cam:[x,y,z,lx,ly,lz,fov], wait, strip, gap}].
// Consecutive shots with the same set and setup share one load.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const av = process.argv.slice(2), A = {}; for (let i = 1; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
let list = (await import(pathToFileURL(resolve(av[0])))).default; if (A.only) list = list.filter(s => new RegExp(A.only).test(s.out));
const [w, h] = (A.size || '960x540').split('x').map(Number), dir = A.dir || '/tmp/look'; mkdirSync(dir, { recursive: true });
const srv = await serve(0);
const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
if (A.args?.includes('gpu=1')) gl.push('--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader');
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', ...gl] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0; const seen = new Set();
const log = s => { s = s.slice(0, 3000); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', m => { if (m.type() === 'error') { errs++; log('[error] ' + m.text()); } else if (m.type() === 'warning' || m.text().startsWith('look:')) log(`[${m.type()}] ` + m.text()); });
page.on('pageerror', e => { errs++; log('[pageerror] ' + (e.stack || e)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '';
for (const s of list) {
  const key = JSON.stringify([s.set, s.variant, s.setup]), fresh = key !== cur; cur = key; const t0 = Date.now();
  try {
    const r = await page.evaluate(async ([s, fresh]) => {
      const T = window.__TRAILER__, run = (src, g) => new Function('g', 'V', 'T', 'S', `return (async()=>{${src}})()`)(g, T.V, T, window.__S);
      if (fresh) {
        await T.sandbox(s.set || 'sewer', { variant: s.variant || '', bars: false }); const g = T.app.g; window.__S = {};
        for (const a of g.actors.values()) a.visible = false;
        if (s.setup) await run(s.setup, g);
        await T.step(1 / 30, 1, true); await T.settle();
      }
      const g = T.app.g;
      if (s.cam) { const c = s.cam; T.lens(() => ({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6] || 45, aperture: 0, roll: 0 })); }
      const info = s.eval ? await run(s.eval, g) : undefined;
      const n = Math.round((s.wait ?? 1) * 30); if (n) await T.step(1 / 30, n, true);
      await T.settle(); await T.step(1 / 30, s.settle ?? 3);
      const src = document.getElementById('scene'), N = s.strip || 1, cols = Math.min(N, 3), rows = Math.ceil(N / cols), k = N > 1 ? 0.5 : 1;
      const c = document.createElement('canvas'); c.width = src.width * k * cols; c.height = src.height * k * rows; const one = document.createElement('canvas'); one.width = src.width; one.height = src.height;
      for (let i = 0; i < N; i++) { if (i) { await T.step(1 / 30, Math.max(1, Math.round((s.gap || 0.2) * 30) - 1), true); await T.step(1 / 30, 1); } await T.grab(one); c.getContext('2d').drawImage(one, (i % cols) * src.width * k, Math.floor(i / cols) * src.height * k, src.width * k, src.height * k); }
      const st = T.state(); return { img: c.toDataURL('image/jpeg', 0.9), info, calls: st.calls, tris: st.tris, faults: st.faults };
    }, [s, fresh]);
    writeFileSync(`${dir}/${s.out}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
    console.log(s.out, Date.now() - t0, 'ms', `calls=${r.calls} tris=${r.tris}`, r.info !== undefined ? JSON.stringify(r.info) : '', r.faults?.length ? r.faults.join(';') : '');
  } catch (e) { errs++; console.log('FAIL', s.out, e.message.slice(0, 800)); cur = ''; }
}
await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
