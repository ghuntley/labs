// Stills of the opening.
//   node tests/dark-city/act6/look.mjs out [when ...]
// when: 12.5 (seconds in), watch (middle of that shot), watch:0.8 (share of the way through), all (three of each shot),
//       bench (the fixed shots of bench.json, for compare.py) or @name (one of them)
// With none given, one still from the middle of every shot.
// Env: Q=medium SIZE=800x450 FRAMES=4 FADE=1 (keep fades) BARS=1 (keep letterbox) EVAL=js (run first, with A and g in scope)
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
import { SHOTS, SHOT } from '../../../games/dark-city/js/acts/act6/reel.js';

const [out, ...args] = process.argv.slice(2);
const BENCH = JSON.parse(fs.readFileSync(new URL('./bench.json', import.meta.url)));
const time = w => { const [id, k = '0.5'] = w.split(':'); return SHOT[id].at + SHOT[id].dur * +k; };
fs.mkdirSync(out, { recursive: true });
const list = [];
for (const a of args.length ? args : SHOTS.map(s => s.id)) {
  if (a === 'all') { for (const s of SHOTS) for (const k of [0.15, 0.5, 0.85]) list.push([`${s.id}-${k}`, s.at + s.dur * k]); continue; }
  if (a === 'bench' || a[0] === '@') { for (const [n, w] of BENCH) if (a === 'bench' || a.slice(1).split(',').includes(n)) list.push([n, time(w)]); continue; }
  const [id, k = '0.5'] = a.split(':');
  if (SHOT[id]) list.push([`${id}-${k}`, SHOT[id].at + SHOT[id].dur * +k]); else list.push([`t${a}`, +a]);
}
list.sort((a, b) => a[1] - b[1]);
const [w, h] = (process.env.SIZE || '800x450').split('x').map(Number);
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 60000 });
const t0 = Date.now();
const ms = await p.evaluate(async ([fade, ev, bars]) => {
  const A = window.__TRAILER__;
  await A.scene('waking', 'clock', { mute: true, idle: true, fade, bars });
  window.reel = await import('/games/dark-city/js/acts/act6/reel.js');
  if (ev) await new Function('A', 'g', `return (async () => { ${ev} })()`)(A, A.game);
  return A.stage.act6?.D.buildMs;
}, [!!process.env.FADE, process.env.EVAL || '', !!process.env.BARS]);
console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s, built in ${Math.round(ms)} ms`);
let n = 0;
for (const [name, t] of list) {
  const r = await p.evaluate(([t, frames]) => {
    const A = window.__TRAILER__, g = A.game;
    // run up to the moment so that bodies have settled
    const from = Math.max(0, t - 1.2 - frames / 30);
    if (g.reel.t < from || g.reel.t > t) { window.reel.seek(g, from); g.events.length = 0; }
    while (g.reel.t < t - frames / 30 - 1e-3) { A.skip(1 / 30); for (const a of g.actors.values()) A.stage.syncActor(a, 1 / 30); for (const hk of A.stage.hooks) hk.update?.(1 / 30, A.stage.time); }
    A.stage.rig.key = '';
    for (let i = 0; i < frames; i++) A.step(1 / 30);
    return { d: A.frame('image/jpeg', 0.9), st: A.R.stats?.() };
  }, [t, +(process.env.FRAMES || 4)]);
  fs.writeFileSync(`${out}/${String(n++).padStart(2, '0')}_${name}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
  console.log(name, 'calls', r.st?.calls, 'tris', r.st?.tris);
}
await b.close(); s.stop();
