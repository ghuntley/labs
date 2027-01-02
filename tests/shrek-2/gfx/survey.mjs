// Surveys the look of every stage through the cameras the chapters really use.
//   node tests/shrek-2/gfx/survey.mjs [all|act|stage|chapter...] [--q medium] [--size 800x450] [--at 3,8,14] [--out /tmp/survey] [--built] [--each] [--light id]
// One frame per stage and variant (per scene with --each): of the moments in --at, the one that shows most of the stage.
// --built skips stages that still show a blockout. --light tries another preset on every stage.
// Writes <out>/<stage>-<variant>.jpg and <out>/survey.json with cost, measured colour and the film's numbers.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
import { STAGES, loadChapter } from '../../../games/shrek-2/core/registry.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { GRADE } from '../../../games/shrek-2/gfx/gradedata.js';

const A = args(), [w, h] = (A.size || '800x450').split('x').map(Number), out = A.out || '/tmp/survey', want = A._.length ? A._ : ['all'];
mkdirSync(out, { recursive: true });

async function built(id) {
  const v = STAGES[id]?.view; if (!v) return false;
  const src = String(v); if (/blockout|greybox/.test(src)) return false;
  const m = /import\(\s*['"]([^'"]+)['"]/.exec(src); if (!m) return true;
  for (const act of ['arrival', 'potion', 'ball']) {
    for (const dir of ['', 'stages/']) {
      const f = new URL(`../../../games/shrek-2/acts/${act}/${dir}${m[1]}`, import.meta.url);
      if (existsSync(f)) return !/blockout/.test(readFileSync(f, 'utf8').slice(0, 300));
    }
  }
  return true;
}

const jobs = [], seen = new Set();
for (const c of CHAPTERS) {
  const ch = await loadChapter(c.id);
  for (const [i, s] of ch.scenes.entries()) {
    if (!want.some(k => k === 'all' || k === c.act || k === c.id || k === s.stage)) continue;
    const key = A.each ? `${c.id}-${i}` : `${s.stage}${s.variant ? '-' + s.variant : ''}`;
    if (seen.has(key)) continue; seen.add(key);
    if (A.built && !(await built(s.stage))) continue;
    jobs.push({ key, ch: c.id, i, stage: s.stage, variant: s.variant || '', film: s.film });
  }
}
console.log(jobs.length, 'shots');
const B = await open({ w, h, query: `trailer=1&q=${A.q || 'medium'}`, quiet: true });
const rows = [];
for (const j of jobs) {
  const t0 = Date.now(), before = B.errors.length;
  try {
    const r = await B.page.evaluate(async ({ j, at, light }) => {
      const T = window.__TRAILER__, R = T.V.R;
      await T.load(j.ch, j.i, { hud: false });
      const cv = R.renderer.domElement, c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const x = c.getContext('2d', { willReadFrequently: true });
      let best = null, now = 0;
      for (const t of at) {
        await T.skip(t - now, 0.3); now = t;
        // wait out fades
        for (let k = 0; k < 20 && T.app.g.post.fade > 0.05; k++) { await T.skip(0.5); now += 0.5; }
        if (best && (T.app.g.index !== j.i || T.app.g.stageId !== j.stage)) break;
        if (light) { R.setLighting(light, {}, 0); await R.settle(); }
        await T.step(1 / 30, 1);
        x.drawImage(cv, 0, 0, 160, 90);
        const d = x.getImageData(0, 0, 160, 90).data, L = []; let s = 0, edges = 0; const rgb = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) {
          for (let k = 0; k < 3; k++) rgb[k] += d[i + k];
          const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (L.length % 160) edges += Math.abs(l - L[L.length - 1]); L.push(l);
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); s += mx ? (mx - mn) / mx : 0;
        }
        const n = L.length; L.sort((a, b) => a - b);
        const st = T.state(), luma = L.reduce((a, b) => a + b) / n;
        // a wide, detailed view tells more than a close-up or a wall
        const score = Math.log(1 + st.calls) * 2 + edges / n / (0.3 + luma / 100) * 0.5 + Math.min(T.app.g.cam.focus || 0, 12) * 0.4;
        if (best && score <= best.score) continue;
        best = { ...st, score, luma: Math.round(luma), p10: Math.round(L[n * 0.1 | 0]), p90: Math.round(L[n * 0.9 | 0]), rgb: rgb.map(v => Math.round(v / n)), sat: +(s / n).toFixed(2), interior: R.look?.interior, img: cv.toDataURL('image/jpeg', 0.85) };
      }
      delete best.score; return best;
    }, { j, at: String(A.at || '3,8,14').split(',').map(Number), light: A.light });
    writeFileSync(`${out}/${j.key}.jpg`, Buffer.from(r.img.split(',')[1], 'base64')); delete r.img;
    const ref = GRADE[r.lighting];
    const row = { ...j, ...r, now: r.stage, stage: j.stage, ms: Date.now() - t0, ref: ref && { luma: ref.luma, sat: ref.sat, rgb: ref.rgb }, errors: B.errors.slice(before).map(e => e.slice(0, 300)) };
    rows.push(row);
    console.log(`${j.key.padEnd(26)} ${String(r.lighting).padEnd(14)} luma ${String(r.luma).padStart(3)} (${ref?.luma ?? '-'}) [${r.p10}-${r.p90}] rgb ${r.rgb} (${ref?.rgb ?? '-'}) sat ${r.sat} (${ref?.sat ?? '-'}) calls ${r.calls} tris ${Math.round(r.tris / 1000)}k lights ${r.lights} ${row.ms}ms`, r.warnings?.length ? r.warnings.slice(0, 3).join('; ') : '', r.faults?.length ? r.faults.join('; ') : '', row.errors.join(' | '));
  } catch (e) { console.log(j.key, 'FAILED', e.message.slice(0, 300)); rows.push({ ...j, failed: e.message.slice(0, 300) }); }
  writeFileSync(`${out}/survey.json`, JSON.stringify(rows, null, 1));
}
await B.close();
