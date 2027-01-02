// Surveys the look of every stage through the cameras the chapters really use.
//   node tests/shrek-2/gfx/survey.mjs [all|act|stage|chapter...] [--q medium] [--size 800x450] [--at 4] [--out /tmp/survey] [--built] [--each]
// One frame per stage and variant (per scene with --each). --built skips stages that still show a blockout.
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
    const r = await B.page.evaluate(async ({ j, at }) => {
      const T = window.__TRAILER__, R = T.V.R;
      await T.load(j.ch, j.i, { hud: false });
      await T.skip(at, 0.3);
      // wait out fades
      for (let k = 0; k < 20 && T.app.g.post.fade > 0.05; k++) await T.skip(0.5);
      await T.step(1 / 30, 1);
      const cv = R.renderer.domElement, c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const x = c.getContext('2d'); x.drawImage(cv, 0, 0, 160, 90);
      const d = x.getImageData(0, 0, 160, 90).data, L = []; let s = 0; const rgb = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { for (let k = 0; k < 3; k++) rgb[k] += d[i + k]; L.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); s += mx ? (mx - mn) / mx : 0; }
      const n = L.length; L.sort((a, b) => a - b);
      const st = T.state();
      return { ...st, luma: Math.round(L.reduce((a, b) => a + b) / n), p10: Math.round(L[n * 0.1 | 0]), p90: Math.round(L[n * 0.9 | 0]), rgb: rgb.map(v => Math.round(v / n)), sat: +(s / n).toFixed(2), interior: R.look?.interior, img: cv.toDataURL('image/jpeg', 0.85) };
    }, { j, at: +(A.at || 4) });
    writeFileSync(`${out}/${j.key}.jpg`, Buffer.from(r.img.split(',')[1], 'base64')); delete r.img;
    const ref = GRADE[r.lighting];
    const row = { ...j, ...r, now: r.stage, stage: j.stage, ms: Date.now() - t0, ref: ref && { luma: ref.luma, sat: ref.sat, rgb: ref.rgb }, errors: B.errors.slice(before).map(e => e.slice(0, 300)) };
    rows.push(row);
    console.log(`${j.key.padEnd(26)} ${String(r.lighting).padEnd(14)} luma ${String(r.luma).padStart(3)} (${ref?.luma ?? '-'}) sat ${r.sat} (${ref?.sat ?? '-'}) calls ${r.calls} tris ${Math.round(r.tris / 1000)}k lights ${r.lights} ${row.ms}ms`, r.warnings?.length ? r.warnings.slice(0, 3).join('; ') : '', r.faults?.length ? r.faults.join('; ') : '', row.errors.join(' | '));
  } catch (e) { console.log(j.key, 'FAILED', e.message.slice(0, 300)); rows.push({ ...j, failed: e.message.slice(0, 300) }); }
  writeFileSync(`${out}/survey.json`, JSON.stringify(rows, null, 1));
}
await B.close();
