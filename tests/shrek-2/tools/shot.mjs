// node tests/shrek-2/tools/shot.mjs --ch dinner --scene 0 --at 1,4 --out /tmp/s/dinner [--q high] [--size 1280x720] [--hud] [--touch]
// node tests/shrek-2/tools/shot.mjs --stage tavern --variant night --cast shrek,donkey --cam 0,2,-6,0,1,0,50 --out /tmp/s/tavern
// --eval "js(g,V,T)" before each capture, --until "expr over g" to fast-forward, --each "js(g,dt)".
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { open, args } from './browser.mjs';
const A = args(), [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/shot';
mkdirSync(dirname(out), { recursive: true });
const B = await open({ w, h, touch: !!A.touch, query: `trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}` });
const t0 = Date.now();
await B.page.evaluate(async A => {
  const T = window.__TRAILER__, hud = !!(A.hud || A.touch);
  if (A.stage) await T.sandbox(A.stage, { variant: A.variant || '', cast: A.cast, hud }); else await T.load(A.ch || 'trial', +(A.scene || 0), { hud, auto: !A.manual });
  if (A.touch) T.touch(true); if (A.each) T.each(new Function('g', 'dt', A.each));
  if (A.until) console.log('until', await T.until(new Function('g', `return (${A.until})`), +(A.max || 300)));
}, A);
console.log('loaded in', Date.now() - t0, 'ms');
const times = String(A.at || '0.5').split(',').map(Number); let now = 0;
for (const t of times) {
  await B.page.evaluate(async ({ d, A }) => {
    const T = window.__TRAILER__, g = T.app.g; if (d > 0) await T.skip(d, Math.min(d, +(A.warm || 0)));
    if (A.eval) { await new Function('g', 'V', 'T', `return (async()=>{${A.eval}})()`)(g, T.V, T); await T.settle(); }
    if (A.cam) { const c = A.cam.split(',').map(Number); T.camera(c.slice(0, 3), c.slice(3, 6), c[6] || 50); }
    await T.step(1 / 60, +(A.settle || 2));
  }, { d: t - now, A });
  now = t; const f = times.length > 1 ? `${out}-${t}.png` : `${out}.png`;
  await B.page.screenshot({ path: f, timeout: 240000 }); console.log(f, JSON.stringify(await B.page.evaluate(() => window.__TRAILER__.state())));
}
await B.close(); process.exit(B.errors.length && A.strict ? 1 : 0);
