// Contact-sheet survey of scenes in the browser.
// node tests/shrek-2/ball/survey.mjs <ch/scene@sec | ch/scene?expr+sec>... [--out dir] [--q low] [--size 640x360] [--hud] [--touch]
// With a bare chapter id, every scene is sampled at a few moments.
import { mkdirSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';

const A = args(), [w, h] = (A.size || '640x360').split('x').map(Number), out = A.out || '/tmp/survey';
mkdirSync(out, { recursive: true });
const jobs = [];
for (const j of A._) {
  if (!j.includes('/')) { const ch = await loadChapter(j); ch.scenes.forEach((s, i) => jobs.push({ ch: j, i, shots: String(A.at || '3,12,25').split(',').map(t => ({ t: +t })) })); continue; }
  const m = /^([^/]+)\/(\d+)(?:\?(.+?))?(?:@([\d.,]+))?$/.exec(j);
  jobs.push({ ch: m[1], i: +m[2], until: m[3], shots: (m[4] || '1').split(',').map(t => ({ t: +t })) });
}
const B = await open({ w, h, touch: !!A.touch, query: `trailer=1&q=${A.q || 'low'}` });
let bad = 0;
for (const [n, j] of jobs.entries()) {
  await B.page.evaluate(async ([ch, i, hud, touch]) => { const T = window.__TRAILER__; await T.load(ch, i, { hud }); if (touch) T.touch(true); }, [j.ch, j.i, !!(A.hud || A.touch), !!A.touch]);
  if (j.until) { const r = await B.page.evaluate(u => window.__TRAILER__.until(new Function('g', `return (${u})`), 200), j.until); if (r < 0) console.log('never reached', j.until); }
  let now = 0;
  for (const s of j.shots) {
    const st = await B.page.evaluate(async d => { const T = window.__TRAILER__; await T.skip(Math.max(0.05, d), Math.min(0.4, Math.max(0.05, d))); await T.step(1 / 30, 1); return T.state(); }, s.t - now);
    now = s.t;
    if (st.scene !== j.i && !A.follow) break;
    const f = `${out}/${j.ch}-${String(j.i).padStart(2, '0')}-${j.until ? 'q' + String(n).padStart(2, '0') + '-' : ''}${String(s.t).padStart(3, '0')}.jpg`;
    await B.page.screenshot({ path: f, type: 'jpeg', quality: 80, timeout: 240000 });
    if (st.faults.length || st.error || st.warnings.length) { bad++; console.log(f, JSON.stringify(st)); }
    else if (A.v) console.log(f, st.calls, st.tris);
  }
}
await B.close(); process.exit(bad || B.errors.length ? 1 : 0);
