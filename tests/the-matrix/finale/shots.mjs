// Batch capture for reviewing finale sets. Reads a JSON (or .mjs default export) list of shots:
//   [{ out, set, variant, cast, ch, beat, at, cam:[x,y,z,lx,ly,lz,fov], eval, hud, settle }]
// node tests/the-matrix/finale/shots.mjs list.json [--q high] [--size 1280x720] [--dir /tmp/s] [--only substr]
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
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0; const seen = new Set();
const log = (...a) => { const s = a.join(' ').slice(0, 600); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errs++; log(`[${m.type()}]`, m.text()); } });
page.on('pageerror', e => { errs++; log('[pageerror]', e.stack || e); });
page.on('response', r => { if (r.status() >= 400) log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 60000 });
let cur = '', now = 0;
for (const s of list) {
  const key = JSON.stringify([s.set, s.variant, s.cast, s.ch, s.beat, s.setup, s.manual]);
  const t0 = Date.now();
  try {
    if (key !== cur || (s.at ?? 0) < now) {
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
      if (d > 0) await T.skip(d);
      if (s.until) { const f = new Function('g', `return (${s.until})`); for (let i = 0; i < 9000 && !f(g); i++) { await g.advance(1, 1 / 30); if (g.loading) await g.loading; if (i % 15 === 0) { g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); V.frame(g, 0.5, 0.5, true); } }
      await T.skip(s.after || 0.05, Math.min(0.5, s.after || 0)); }
      for (let i = 0; i < 100 && [...g.props.values()].some(p => p.model && !V.props.has(p.id)); i++) { await new Promise(r => setTimeout(r, 50)); V.frame(g, 0, 0, true); }
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50);
      await T.step(1 / 30, s.settle ?? 2);
    }, { s, d });
    if (s.until) cur = '';
    const f = `${dir}/${s.out}.jpg`; mkdirSync(dirname(f), { recursive: true });
    await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 });
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(f, Date.now() - t0, 'ms', `calls=${st.calls} tris=${st.tris}`, st.set, 'beat', st.beat, st.state, st.warnings?.join(';') || '', st.error || '');
  } catch (e) { errs++; console.log('FAILED', s.out, e.message); cur = ''; }
}
await browser.close(); srv.close(); process.exit(errs && A.strict ? 1 : 0);
