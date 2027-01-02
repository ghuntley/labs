// Batch capture in one browser session.
// node tests/the-matrix/betrayal/shots.mjs <list.json> <outdir> [--q medium] [--size 960x540] [--hud]
// list: [{name, set, variant, cast, cam:[x,y,z,lx,ly,lz,fov], eval} | {name, ch, beat, at:[s,...], hud}]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
const [list, out, ...rest] = process.argv.slice(2), A = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) A[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true;
const [w, h] = (A.size || '960x540').split('x').map(Number); mkdirSync(out, { recursive: true });
const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0; const seen = new Set();
const log = m => { m = String(m).slice(0, 600); if (seen.has(m)) return; seen.add(m); errs++; console.log(m); };
page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) log(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => log('[pageerror] ' + (e.stack || e)));
page.on('response', r => { if (r.status() >= 400) log(`[http ${r.status()}] ${r.url()}`); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'medium'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '';
for (const s of JSON.parse(readFileSync(list, 'utf8'))) {
  const key = s.set ? `${s.set}/${s.variant || ''}/${s.cast || ''}` : Math.random() + '';
  if (key !== cur) { cur = key; await page.evaluate(async ([s, hud]) => { const T = window.__TRAILER__; if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast ?? '' }); else await T.load(s.ch, s.beat || 0, { hud: s.hud ?? hud }); }, [s, !!A.hud]); }
  let now = 0; const times = [].concat(s.at ?? 0.2);
  for (const t of times) {
    await page.evaluate(async ([s, d]) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.app.V;
      if (s.until) { for (let i = 0; i < 3000 && !new Function('g', `return ${s.until}`)(g); i++) await g.advance(3, 1 / 30); }
      if (d > 0) await T.skip(d, Math.min(d, 0.3));
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 55);
      await T.step(1 / 30, 2);
    }, [s, t - now]);
    now = t; const f = `${out}/${s.name}${times.length > 1 ? '-' + t : ''}.jpg`;
    await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 180000 });
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(f, st.set, `calls=${st.calls} tris=${st.tris}`, st.warnings?.length ? st.warnings.join(';') : '', st.error || '');
    if (st.error || st.warnings?.length) errs++;
  }
}
await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
