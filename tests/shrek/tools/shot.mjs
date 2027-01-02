// Render stills.
// node tests/shrek/tools/shot.mjs --ch arena --scene 0 --at 2,5 --out /tmp/s/a [--q high] [--size 1280x720] [--hud] [--touch]
// node tests/shrek/tools/shot.mjs --set meadow --cast shrek,fiona --cam 0,2,-8,0,1,0,50 --out /tmp/s/b
// --eval "js using g, V, T"   --each "js using g, dt"   --until "js expr using g"   --args "light=sunset"
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
const A = {}, av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] !== undefined && !av[i + 1].startsWith('--') ? av[++i] : true;
const [width, height] = (A.size || '1280x720').split('x').map(Number);
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width, height }, ...(A.touch ? { hasTouch: true, isMobile: true } : {}) });
let errors = 0, up = false;
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errors++; console.log(`[${m.type()}]`, m.text().slice(0, 600)); } });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.stack || e); if (!up) process.exit(1); });
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 }); up = true;
const out = A.out || '/tmp/shot'; mkdirSync(dirname(out), { recursive: true });
const t0 = Date.now();
await page.evaluate(async A => {
  const T = window.__TRAILER__, o = { hud: !!(A.hud || A.touch), auto: !A.manual, bars: !A.nobars };
  if (A.set) await T.sandbox(A.set, { ...o, variant: A.variant || '', cast: A.cast === true ? '' : A.cast }); else await T.load(A.ch || 'storybook', +(A.scene || 0), o);
  if (A.touch) T.touch(); if (A.each) T.each(new Function('g', 'dt', A.each));
  if (A.until) await T.until(new Function('g', `return (${A.until})`), 300);
  if (A.setup) await new Function('g', 'V', 'T', `return (async()=>{${A.setup}})()`)(T.app.g, T.V, T);
}, A);
console.log(`loaded in ${Date.now() - t0} ms`);
const times = String(A.at || '0.5').split(',').map(Number); let now = 0;
for (const t of times) {
  const s = Date.now();
  await page.evaluate(async ({ d, A }) => {
    const T = window.__TRAILER__; if (d > 0) await T.skip(d, Math.min(d, +(A.warm || 0)));
    if (A.eval) await new Function('g', 'V', 'T', `return (async()=>{${A.eval}})()`)(T.app.g, T.V, T);
    if (A.cam) { const c = A.cam.split(',').map(Number); T.camera(c.slice(0, 3), c.slice(3, 6), c[6] || 50); }
    await T.settle(); await T.step(1 / 60, +(A.frames || 2)); await T.converge();
  }, { d: t - now, A });
  now = t; const f = times.length > 1 ? `${out}-${t}.png` : `${out}.png`;
  await page.screenshot({ path: f, timeout: 240000 });
  console.log(f, `${Date.now() - s} ms`, JSON.stringify(await page.evaluate(() => window.__TRAILER__.state())));
}
await browser.close(); srv.close(); process.exit(errors && A.strict ? 1 : 0);
