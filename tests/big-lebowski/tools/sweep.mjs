// Renders moments from every scene in a real browser and reports errors and black or blank frames.
//   node tests/big-lebowski/tools/sweep.mjs [owner|chapter,...] [--out DIR] [--per 3] [--q low] [--size 640x360] [--steps 20]
import fs from 'node:fs';
import { open } from './shot.mjs';
import { CHAPTERS } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { playOut } from '../../../games/big-lebowski/js/core/pilot.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const out = opt('out', '/tmp/sweep'), per = +opt('per', 3), q = opt('q', 'low'), steps = +opt('steps', 20), [w, h] = opt('size', '640x360').split('x').map(Number);
const only = args[0]; fs.mkdirSync(out, { recursive: true });
let S = await open({ w, h, q }), bad = 0, n = 0;
for (const meta of CHAPTERS) {
  if (only && !only.split(',').some(o => o === meta.by || o === meta.id)) continue;
  const ch = await loadChapter(meta.i);
  for (let s = 0; s < ch.scenes.length; s++) {
    const len = playOut(new Director(ch, s, await loadLayout(ch.scenes[s].set)), { pace: Infinity }).time;
    const gap = len / per, e0 = S.errors.length;
    try {
      await S.page.evaluate(([id, s, gap]) => window.__TRAILER__.scene(id, s, { skip: gap * 0.3, hud: true }), [meta.id, s, gap]);
      for (let i = 0; i < per; i++) {
        const r = await S.page.evaluate(([skip, steps]) => {
          const T = window.__TRAILER__; if (skip) T.skip(skip);
          const t0 = performance.now(); for (let k = 0; k < steps; k++) T.step(1 / 30);
          const ms = (performance.now() - t0) / steps, gl = T.view.r.getContext(), I = T.view.r.info; I.autoReset = false; I.reset(); T.step(1 / 60); I.autoReset = true;
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let a = 0, b = 0, c = 0; for (let k = 0; k < px.length; k += 64) { const l = (px[k] + px[k + 1] + px[k + 2]) / 3; a += l; b += l * l; c++; }
          const mean = a / c; return { mean: Math.round(mean), spread: Math.round(Math.sqrt(Math.max(0, b / c - mean * mean))), ms: Math.round(ms), calls: T.view.r.info.render.calls, tris: T.view.r.info.render.triangles, st: T.state() };
        }, [i ? Math.max(0, gap - steps / 30) : 0, steps]);
        const name = `${String(meta.n).padStart(2, '0')}-${meta.id}-${s}-${i}`;
        await S.page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80 });
        const odd = r.mean < 6 || r.mean > 240 || r.spread < 4; if (odd) bad++;
        console.log(`${odd ? 'ODD' : 'ok '} ${name} ${ch.scenes[s].id} mean=${r.mean} spread=${r.spread} ${r.ms}ms ${r.calls} calls ${Math.round(r.tris / 1000)}k tris ${r.st.game || r.st.ctl || ''}`);
      }
    } catch (e) { bad++; console.log(`BAD ${meta.id}/${s}: ${e.message.split('\n')[0]}`); }
    for (const e of S.errors.slice(e0, e0 + 5)) { bad++; console.log(`ERR ${meta.id}/${s}: ${e.slice(0, 400)}`); }
  }
  if (++n % 4 === 0) { await S.close(); S = await open({ w, h, q }); }
}
await S.close(); console.log(bad ? `${bad} problems` : 'clean'); process.exit(bad ? 1 : 0);
