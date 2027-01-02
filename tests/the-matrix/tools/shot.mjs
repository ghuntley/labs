// Capture stills through ?trailer=1.
//   npm i --prefix /tmp/pw playwright-core   (once)   NODE_PATH or PW=/tmp/pw/node_modules/playwright-core
// node tests/the-matrix/tools/shot.mjs --ch dojo --beat 0 --at 1,3,5 --out /tmp/shots/dojo [--q high] [--size 1280x720] [--hud] [--touch]
// node tests/the-matrix/tools/shot.mjs --set hotel --variant day --cam 0,1.6,-5,0,1.2,0,50 --out /tmp/shots/hotel
// --eval "<js run in page with (g, V, T)>" before capture; --each "<js body (g, dt)>".
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from './serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const A = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const [w, h] = (A.size || '1280x720').split('x').map(Number);
// Mesa llvmpipe is several times faster than SwiftShader where it is installed.
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: [...GL, '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, ...(A.touch ? { hasTouch: true, isMobile: true } : {}) });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { errs.push(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 500)); } });
let booted = false;
page.on('pageerror', e => { errs.push(String(e)); console.log('[pageerror]', e.stack || e); if (!booted) process.exit(1); });
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready || document.body.dataset.screen === 'error', null, { timeout: 120000 });
booted = true;
const out = A.out || '/tmp/shot'; mkdirSync(dirname(out), { recursive: true });
const t0 = Date.now();
await page.evaluate(async A => { const T = window.__TRAILER__; if (A.touch) A.hud = true; if (A.set) await T.sandbox(A.set, { variant: A.variant || '', cast: A.cast, hud: !!A.hud }); else await T.load(A.ch || 'trace', +(A.beat || 0), { hud: !!A.hud, auto: !A.manual }); if (A.touch) T.touch(true); if (A.each) T.each(new Function('g', 'dt', A.each)); }, A);
console.log('loaded in', Date.now() - t0, 'ms');
let now = 0; const times = String(A.at || '0.5').split(',').map(Number);
for (const t of times) {
  await page.evaluate(async ({ d, A }) => { const T = window.__TRAILER__, g = T.app.g, V = T.app.V; if (d > 0) await T.skip(d); if (A.eval) await new Function('g', 'V', 'T', `return (async()=>{${A.eval}})()`)(g, V, T); if (A.cam) { const c = A.cam.split(',').map(Number); T.camera(c.slice(0, 3), c.slice(3, 6), c[6] || 50); } await T.step(1 / 60, +(A.settle || 2)); }, { d: t - now, A });
  now = t; const f = times.length > 1 ? `${out}-${t}.png` : `${out}.png`;
  const s = Date.now(); await page.screenshot({ path: f, timeout: 180000 }); console.log(f, Date.now() - s, 'ms', JSON.stringify(await page.evaluate(() => window.__TRAILER__.state())));
}
await browser.close(); srv.close(); process.exit(errs.length && A.strict ? 1 : 0);
