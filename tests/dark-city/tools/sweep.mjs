// Loads every scene in the browser and reports errors, warnings and cost.
//   Q=min node tests/dark-city/tools/sweep.mjs [chapter...]
// Env: Q SIZE SECS=3 OUT=dir (keeps a still of each scene) SETS=1 (one scene per set and look) FRAMES=8 PART=i/n (a share of the scenes)
// FULL=1 plays every scene to its end with the HUD running, drawing only now and then.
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
let bad = 0; const all = new Map(), done = new Set(), [part, parts] = (process.env.PART || '0/1').split('/').map(Number); let nth = 0;
for (const ch of ids) {
  const n = ch === 'shift' ? 1 : story[ch].scenes.length;
  for (let i = 0; i < n; i++) {
    if (process.env.SETS && ch !== 'shift') { const s = story[ch].scenes[i], key = `${s.set}/${s.look || ''}`; if (done.has(key)) continue; done.add(key); }
    if (nth++ % parts !== part) continue;
    seen = [];
    try {
      if (process.env.FULL) {
        const r = await p.evaluate(async ([ch, i]) => {
          const A = window.__TRAILER__, R = A.R, draw = R.render, t0 = performance.now();
          await A.scene(ch, i, { mute: true, hud: true, bars: true }); const g = A.game;
          let n = 0, beat = -1, held = 0; const limit = ch === 'shift' ? 400 : 9000;
          try {
            while (!g.leaving && n < limit) {
              A.hurry = !!g.line && g.line.t > 0.4; if (A.hurry && g.line.over) g.line.t = Math.max(g.line.t, g.line.dur);
              const fresh = g.bi !== beat; if (fresh) { beat = g.bi; held = 0; } held++;
              R.render = held === 6 || n % 150 === 0 ? draw : () => {};
              A.step(0.1); n++;
              if (!R.camera.position.toArray().every(Number.isFinite)) throw new Error('camera is not finite');
            }
          } catch (e) { throw new Error(`beat ${g.bi} ${g.task?.b.k}: ${e.stack || e.message}`); } finally { R.render = draw; }
          return { secs: n / 10, done: !!g.leaving || ch === 'shift', beat: g.bi, ms: performance.now() - t0 };
        }, [ch, i]);
        console.log(`${ch}:${i} played ${r.secs.toFixed(0)}s in ${(r.ms / 1000).toFixed(1)}s${r.done ? '' : ` STUCK at beat ${r.beat}`}`);
        if (!r.done) bad++;
      } else {
      const r = await p.evaluate(async ([ch, i, secs, keep, N]) => {
        const A = window.__TRAILER__, t0 = performance.now();
        await A.scene(ch, i, { mute: true }); const load = performance.now() - t0;
        A.skip(secs); A.step(1 / 30); A.frame(); const t1 = performance.now();
        for (let k = 0; k < N; k++) A.step(1 / 30);
        const d = A.frame('image/jpeg', 0.8), ms = (performance.now() - t1) / N;
        return { load, ms, st: A.R.stats?.() || {}, d: keep ? d : null };
      }, [ch, i, +(process.env.SECS || 3), !!out, +(process.env.FRAMES || 8)]);
      if (out) fs.writeFileSync(`${out}/${ch}_${i}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
      console.log(`${ch}:${i} load ${(r.load / 1000).toFixed(1)}s frame ${r.ms.toFixed(0)}ms calls ${r.st.calls} tris ${r.st.tris}`);
      }
    } catch (e) { bad++; console.log(`FAILED ${ch}:${i} ${e.message.split('\n').slice(0, 4).join(' | ')}`); }
    for (const m of new Set(seen)) { if (/pageerror|Shader Error|VALIDATE_STATUS/.test(m)) bad++; if (!all.has(m)) all.set(m, `${ch}:${i}`); }
  }
}
for (const [m, at] of all) console.log(`! ${at} ${m}`);
await b.close(); s.stop();
process.exitCode = bad ? 1 : 0;
