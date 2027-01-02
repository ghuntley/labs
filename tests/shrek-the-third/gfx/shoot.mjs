// Batch screenshots of showcase scenes in one browser.
//   node tests/shrek-the-third/gfx/shoot.mjs <scenes.mjs> [names,comma,separated|all] [--q high] [--size 1280x720] [--out /tmp/shots]
// The module exports `scenes`: { name: async (C, H) => [{ name, t, cam:[x,y,z,lx,ly,lz], fov, run(g, C) }] }.
import { mkdirSync } from 'node:fs';
import { basename, dirname, resolve, join } from 'node:path';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), file = resolve(a._[0]), out = resolve(a.out || '/tmp/shots'); mkdirSync(out, { recursive: true });
const here = dirname(new URL(import.meta.url).pathname);
const srv = await serve(0, { '/__s/': dirname(file), '/__h/': here }), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: a.size, verbose: a.v });
let code = 0;
try {
  await p.waitForFunction(() => window.capture?.ready || document.body.dataset.screen === 'error');
  const names = await p.evaluate(async u => { window.__S = (await import(u)).scenes; window.__H = await import('/__h/stage.mjs'); return Object.keys(window.__S); }, `/__s/${basename(file)}`);
  const want = !a._[1] || a._[1] === 'all' ? names : a._[1].split(',');
  for (const n of want) {
    const t0 = Date.now();
    try {
      const count = await p.evaluate(async n => { window.__shots = (await window.__S[n](window.capture, window.__H)) || [{}]; return window.__shots.length; }, n);
      for (let i = 0; i < count; i++) {
        const r = await p.evaluate(async i => {
          const C = window.capture, s = window.__shots[i];
          if (s.cam) C.g.cam.shot({ pos: s.cam.slice(0, 3), look: s.cam.slice(3, 6), fov: s.fov || 50, aperture: s.aperture || 0 });
          await s.run?.(C.g, C);
          await C.V.R.ready?.();
          const t = s.t ?? 0.2; if (t > 0.05) await C.seek(t - 1 / 30, Math.min(t, 4));
          await C.step(1 / 30); await C.V.R.ready?.(); await C.step(1 / 60);
          const info = C.info(); await C.settle?.();
          return { name: s.name, info };
        }, i);
        const f = join(out, `${n}${r.name ? '-' + r.name : count > 1 ? '-' + i : ''}.jpg`);
        await p.screenshot({ path: f, quality: 88 });
        const st = r.info.stats; console.log(`${f}  calls=${st.calls} tris=${st.tris} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        if (r.info.error || r.info.faults.length || r.info.warnings.length) { console.log(JSON.stringify({ e: r.info.error, f: r.info.faults, w: r.info.warnings })); if (r.info.error || r.info.faults.length) code = 1; }
      }
    } catch (e) { console.error(n, e.message); code = 1; }
  }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
