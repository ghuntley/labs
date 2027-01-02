// Batch capture for reviewing the rescue sets. Takes a JSON file or .mjs default export listing shots:
//   [{ out, set, variant, cast, ch, beat, at, until, after, warm, cam:[x,y,z,lx,ly,lz,fov], setup, eval, hud, keep, next }]
// keep: leave the run going after an `until` shot; next: continue that run.
// node tests/the-matrix/rescue/shots.mjs list.json [--q high] [--size 1280x720] [--dir /tmp/s] [--only substr]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const A = {}; const av = process.argv.slice(2); for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = av[0].endsWith('.json') ? JSON.parse(readFileSync(av[0], 'utf8')) : (await import(pathToFileURL(resolve(av[0])))).default;
if (A.only) list = list.filter(s => s.out.includes(A.only));
const [w, h] = (A.size || '1280x720').split('x').map(Number), dir = A.dir || '/tmp/s';
const srv = await serve(0), port = srv.address().port;
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0; const seen = new Set();
const log = (...a) => { const s = a.join(" ").slice(0, 3000); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errs++; log(`[${m.type()}]`, m.text()); } });
page.on('pageerror', e => { errs++; log('[pageerror]', e.stack || e); });
page.on('response', r => { if (r.status() >= 400) log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '', now = 0;
for (const s of list) {
  const key = JSON.stringify([s.set, s.variant, s.cast, s.ch, s.beat, s.setup, s.manual]);
  const t0 = Date.now();
  try {
    if (key !== cur || (!s.next && (s.at ?? 0) < now)) {
      cur = key; now = 0;
      await page.evaluate(async s => {
        const T = window.__TRAILER__;
        if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast || 'neo', hud: !!s.hud }); else await T.load(s.ch, s.beat || 0, { hud: !!s.hud, auto: !s.manual });
        const g = T.app.g, V = T.app.V;
        if (s.set && !s.cast) for (const a of g.actors.values()) a.visible = false;
        if (s.setup) await new Function('g', 'V', 'T', `return (async()=>{${s.setup}})()`)(g, V, T);
      }, s);
    }
    const d = (s.at ?? 0) - now; now = Math.max(now, s.at ?? 0);
    await page.evaluate(async ({ s, d }) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.app.V;
      T.hud(!!s.hud);
      const dt = 1 / 30; let n = 0;
      const tick = async warm => { await g.advance(1, dt); g.events = g.events.filter(e => !/^(sfx|shake|hit|score)$/.test(e.type) && (warm || e.type !== 'fx' || /explosion|fireball|shatter|shockwave/.test(e.name))); if (warm || ++n % 6 === 0) V.frame(g, warm ? g.dt : g.dt * 6, warm ? dt : dt * 6, true); };
      const run = async (sec, warm = 0) => { for (let t = 0; t < sec - 1e-6; t += dt) await tick(t >= sec - warm); };
      if (d > 0) await run(d, s.warm || 0);
      if (s.until) { const f = new Function('g', `return (${s.until})`); let i = 0; for (; i < 5400 && !f(g); i++) await tick(false); if (i >= 5400) throw new Error('timed out waiting for ' + s.until); }
      if (s.after) await run(s.after, s.warm ?? Math.min(s.after, 0.5));
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50);
      for (let i = 1; i < (s.settle ?? 2); i++) await tick(true);
        // Undrawn frames swallow camera cuts, so reset the renderer's history and let it settle.
        V.cuts = -1; V.frame(g, 0, 0); for (let i = 0; i < (s.draws ?? 3); i++) await T.step(dt / 2, 1);
    }, { s, d });
    if (s.until && !s.keep) cur = '';
    const f = `${dir}/${s.out}.jpg`; mkdirSync(dirname(f), { recursive: true });
    await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 });
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(f, Date.now() - t0, 'ms', `calls=${st.calls} tris=${st.tris}`, st.set, 'beat', st.beat, st.state, st.warnings?.join(';') || '', st.error || '');
  } catch (e) { errs++; console.log('FAILED', s.out, e.message); cur = ''; }
}
await browser.close(); srv.close(); process.exit(errs && A.strict ? 1 : 0);
