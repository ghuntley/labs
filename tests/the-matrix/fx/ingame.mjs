// Captures effects inside the real game: plays a beat until a named effect fires, then takes stills.
//   node tests/the-matrix/fx/ingame.mjs --ch lobby --beat 6 --on explosion --at 0.3,1,2 --out /tmp/g/blast [--q high] [--size 960x540] [--max 120]
// `--set <id> [--variant v] [--cast neo,smith]` loads a set instead; `--eval "<js with g, V, T>"` runs before the stills.
// `--on bullets` waits for simulated rounds. Without `--on`, `--at` counts from the start of the beat.
// `--nobars 1` drops the letterbox. `--skip <sec>` fast-forwards first.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch, legacyDevice } from './shoot.mjs';

const A = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[++i];
const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/ingame/shot'; mkdirSync(dirname(out), { recursive: true });
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0;
if (A.legacy) await page.addInitScript(legacyDevice);
page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /^fx:|Shader|WebGL/.test(t)) { errs++; console.log(`[${m.type()}]`, t.slice(0, 600)); } });
page.on('pageerror', e => { errs++; console.log('[pageerror]', e.stack || e); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
const found = await page.evaluate(async A => {
  const T = window.__TRAILER__; if (A.set) await T.sandbox(A.set, { variant: A.variant || '', cast: A.cast, hud: false, bars: !A.nobars }); else await T.load(A.ch, +(A.beat || 0), { hud: false, auto: true, bars: !A.nobars });
  if (A.skip) await T.skip(+A.skip);
  const g = T.app.g, V = T.app.V, dt = 1 / 30; let hit = !A.on, skip = +(A.nth || 0);
  const tap = g.tap; g.tap = e => { tap?.(e); if (e.type === 'fx' && e.name === A.on && skip-- <= 0) hit = true; };
  // Draw now and then so the renderer's exposure adapts as it does in play.
  let idle = 0, live = false, set = g.setId, settle = 0;
  const drawNow = () => { const c = g.cam; V.R.render({ dt: idle, rdt: idle, time: g.time, realTime: g.realTime, post: g.post, focus: c.focus, aperture: c.aperture, cut: false, g }); idle = 0; };
  window.__adv = async sec => { for (let t = 0; t < sec - 1e-6; t += dt) {
    await g.advance(1, dt); V.frame(g, g.dt ?? dt, dt, true); idle += dt;
    if (g.setId !== set) { set = g.setId; settle = 0.4; }
    if (settle > 0 && (settle -= dt) <= 0 && !hit) { drawNow(); drawNow(); }
    else if (live && idle > 0.5 && t + dt < sec - 1e-6) drawNow();
  } };
  for (let t = 0; !hit && t < +(A.max || 150) && g.state === 'play'; t += dt) { await window.__adv(dt); if (A.on === 'bullets' && g.combat?.bullets.length >= +(A.count || 1)) hit = true; }
  live = true; idle = 0;
  if (A.cam) { const c = A.cam.split(',').map(Number); T.camera(c.slice(0, 3), c.slice(3, 6), c[6] || 50); await window.__adv(dt); }
  if (A.eval) await new Function('g', 'V', 'T', `return (async()=>{${A.eval}})()`)(g, V, T);
  return hit ? g.realTime : -1;
}, A);
if (found < 0) { console.log('never saw', A.on); errs++; }
else {
  console.log('at', found.toFixed(1), 's'); let now = 0;
  for (const t of String(A.at || '0.5').split(',').map(Number)) {
    const [url, stats] = await page.evaluate(async d => { await window.__adv(d); const T = window.__TRAILER__; T.draw(); return [document.querySelector('canvas').toDataURL('image/jpeg', 0.88), T.app.V.fx.stats()]; }, t - now);
    now = t; writeFileSync(`${out}-${t}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(`${out}-${t}.jpg`, JSON.stringify(stats));
  }
}
await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
