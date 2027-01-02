// Loads every scene in the browser and reports errors, warnings and cost.
//   Q=min node tests/dark-city/tools/sweep.mjs [chapter...]
// Env: Q SIZE SECS=3 OUT=dir (keeps a still of each scene)
import fs from 'node:fs';
import { launch, serve, open } from './browser.mjs';
import { story } from '../../../games/dark-city/js/story/content.js';

const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...Object.keys(story), 'shift'];
const [w, h] = (process.env.SIZE || '480x270').split('x').map(Number), out = process.env.OUT;
if (out) fs.mkdirSync(out, { recursive: true });
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'min'}`, { w, h });
p.setDefaultTimeout(300000);
let seen = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') seen.push(m.text().slice(0, 200)); });
p.on('pageerror', e => seen.push('pageerror: ' + e.message));
await p.waitForFunction(() => window.__TRAILER__);
let bad = 0; const all = new Map();
for (const ch of ids) {
  const n = ch === 'shift' ? 1 : story[ch].scenes.length;
  for (let i = 0; i < n; i++) {
    seen = [];
    try {
      const r = await p.evaluate(async ([ch, i, secs, keep]) => {
        const A = window.__TRAILER__, t0 = performance.now();
        await A.scene(ch, i, { mute: true }); const load = performance.now() - t0;
        A.skip(secs); A.step(1 / 30); A.frame(); const t1 = performance.now();
        for (let k = 0; k < 8; k++) A.step(1 / 30);
        const d = A.frame('image/jpeg', 0.8), ms = (performance.now() - t1) / 8;
        return { load, ms, st: A.R.stats?.() || {}, d: keep ? d : null };
      }, [ch, i, +(process.env.SECS || 3), !!out]);
      if (out) fs.writeFileSync(`${out}/${ch}_${i}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
      console.log(`${ch}:${i} load ${(r.load / 1000).toFixed(1)}s frame ${r.ms.toFixed(0)}ms calls ${r.st.calls} tris ${r.st.tris}`);
    } catch (e) { bad++; console.log(`FAILED ${ch}:${i} ${e.message.split('\n')[0]}`); }
    for (const m of new Set(seen)) { if (/pageerror|Shader Error|VALIDATE_STATUS/.test(m)) bad++; if (!all.has(m)) all.set(m, `${ch}:${i}`); }
  }
}
for (const [m, at] of all) console.log(`! ${at} ${m}`);
await b.close(); s.stop();
process.exitCode = bad ? 1 : 0;
