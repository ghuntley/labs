// Screenshots through the capture hook.
//   node tests/the-hangover/tools/shot.mjs --ch wake-up --scene 1 --at 2,8 --out /tmp/s/wake
//   node tests/the-hangover/tools/shot.mjs --place villa --variant wrecked --cast stu:rough,phil --props classic --cam 0,1.7,6,0,1.2,0,50
//   --game drive --spec '{"distance":300}'   --size 390x844 --hud --touch   --q low   --eval "g.me.play('wave')"   --until "g.ui.game"
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from './serve.mjs';
import { launch } from './chrome.mjs';

const A = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); A[k] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; }
const [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/shot/shot';
mkdirSync(dirname(out), { recursive: true });
const server = await serve(0), port = server.address().port, browser = await launch();
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +(A.dpr || 1) });
  page.on('pageerror', e => { console.log('page error:', e.message); code = 1; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || A.v) console.log(m.type() + ':', m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${port}/games/the-hangover/?capture&q=${A.q || 'medium'}${A.extra ? '&' + A.extra : ''}`);
  await page.waitForFunction(() => window.__capture?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 });
  const params = Object.fromEntries(['place', 'variant', 'cast', 'props', 'game', 'spec', 'look', 'pose', 'mark'].filter(k => A[k]).map(k => [k === 'mark' ? 'at' : k, A[k]]));
  await page.evaluate(async ({ A, params }) => {
    const c = window.__capture, o = { hud: !!A.hud, touch: !!A.touch, scene: +(A.scene || 0) };
    if (A.ch) await c.open(A.ch, o); else await c.sandbox(params, o);
    if (A.cam) { const v = A.cam.split(',').map(Number); c.camera(v.slice(0, 3), v.slice(3, 6), v[6] || 45, v[7] || 0); }
  }, { A, params });
  if (A.until) await page.evaluate(u => window.__capture.skipTo(600, new Function('g', `return (${u})`)), A.until);
  if (A.eval) await page.evaluate(src => { const c = window.__capture; new Function('g', 'view', 'c', src)(c.g, c.view, c); }, A.eval);
  let t = 0; const times = String(A.at || '1').split(',').map(Number);
  for (const at of times) {
    const st = await page.evaluate(async ({ d, warm }) => { const c = window.__capture; if (d > 0.2) await c.skipTo(d - 0.2); const s = await c.step(1 / 30, warm); return c.view.R.settleFrames || c.view.R.grab ? c.still(1) : s; }, { d: at - t, warm: +(A.warm || 6) });
    t = at; const f = times.length > 1 ? `${out}-${at}.png` : `${out}.png`;
    await page.screenshot({ path: f, timeout: 180000 });
    console.log(f, JSON.stringify(st));
    if (st.error || st.faults.length) code = 1;
  }
} finally { await browser.close(); server.close(); }
process.exit(code);
