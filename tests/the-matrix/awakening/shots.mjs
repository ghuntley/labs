// Batch stills for act 1 in one browser session.
//   node tests/the-matrix/awakening/shots.mjs shots.json outDir [--q high] [--size 960x540] [--only name] [--touch]
// shots.json: [{ name, set, variant, cast, cam:[x,y,z,lx,ly,lz,fov], ch, beat, at, hud, eval, ref }]
// MX_GFX=<file> swaps in another renderer module and MX_EXTRA=<dir> serves /ph/ (local look development).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { extname, resolve, join } from 'node:path';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { } }
const root = resolve(import.meta.dirname, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const srv = createServer(async (rq, rs) => {
  const p = decodeURIComponent(new URL(rq.url, 'http://x').pathname);
  let f = resolve(root, (p.startsWith('/games/') ? '.' : 'srv') + p);
  if (process.env.MX_GFX && p.endsWith('/the-matrix/gfx/index.js')) f = process.env.MX_GFX;
  if (process.env.MX_EXTRA && p.startsWith('/ph/')) f = join(process.env.MX_EXTRA, p.slice(4));
  try { if ((await stat(f)).isDirectory()) f += '/index.html'; rs.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(await readFile(f)); } catch { rs.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const touch = av.includes('--touch'), [w, h] = opt('size', '960x540').split('x').map(Number), out = av[1] || '/tmp/shots'; mkdirSync(out, { recursive: true });
let list = JSON.parse(readFileSync(av[0], 'utf8')); const only = opt('only'); if (only) list = list.filter(s => new RegExp(only).test(s.name));
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0;
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|Automatic fallback/.test(m.text())) { if (m.type() === 'error') errs++; console.log(`[${m.type()}]`, m.text().slice(0, 400)); } });
page.on('pageerror', e => { errs++; console.log('[pageerror]', e.stack || e); });
page.on('response', r => { if (r.status() >= 400 && r.url().includes('/games/')) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${opt('q', 'high')}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '', now = 0;
for (const s of list) {
  const key = s.set ? `s:${s.set}:${s.variant || ''}:${s.cast || ''}` : `c:${s.ch}:${s.beat || 0}`;
  const t0 = Date.now();
  try {
    const st = await page.evaluate(async ({ s, fresh, now, touch }) => {
      const T = window.__TRAILER__;
      if (fresh) { if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast || 'neo', hud: !!s.hud }); else await T.load(s.ch, s.beat || 0, { hud: !!s.hud, auto: !s.manual }); now = 0; }
      const g = T.app.g, V = T.app.V;
      if (touch) T.touch(true);
      while (window.__pend > 0) await new Promise(r => setTimeout(r, 50));
      if (s.set && !s.cast) for (const a of g.actors.values()) a.show(false);
      for (let i = 0; i < 100 && [...g.props.values()].some(p => p.model && !V.props.has(p.id)); i++) { await new Promise(r => setTimeout(r, 50)); T.draw(); }
      if (s.at > now) await T.skip(s.at - now, Math.min(0.3, s.at - now));
      if (s.until) { const f = new Function('g', 'return ' + s.until); for (let i = 0; i < 5400 && !f(g); i++) { await g.advance(1, 1 / 30); if (i % 30 === 0) g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); } await T.skip(s.after || 0.3, 0.3); }
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50);
      await T.step(1 / 60, 1);
      while (window.__pend > 0) await new Promise(r => setTimeout(r, 50));
      await V.cast?.ready?.();
      await T.step(1 / 60, s.settle || 2);
      return T.state();
    }, { s, fresh: key !== cur || (s.at || 0) < now || !!s.until, now, touch });
    cur = key; now = s.at || 0;
    await page.screenshot({ path: `${out}/${s.name}.jpg`, type: 'jpeg', quality: 88, timeout: 180000 });
    console.log(s.name, Date.now() - t0, 'ms', `calls=${st.calls} tris=${st.tris}`, st.warnings?.join('; ') || '', st.error || '');
    if (st.error || st.warnings?.length) errs++;
  } catch (e) { errs++; cur = ''; console.log('FAIL', s.name, e.message.slice(0, 500)); await page.reload(); await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 }); }
}
await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
