// Stills from every scene of one or more chapters, in one browser session.
// node tests/shrek/tools/review.mjs <chapter[,chapter]|realm|all> --out /tmp/review [--per 2] [--q medium] [--size 640x360] [--hud] [--scenes 0,2]
// Writes <out>/<chapter>/<scene>-<k>.jpg and <out>/<chapter>/index.json with film spans, warnings and faults.
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';

const A = {}, av = process.argv.slice(2), sel = av[0];
for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] !== undefined && !av[i + 1].startsWith('--') ? av[++i] : true;
const ids = CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id)).map(c => c.id);
if (!ids.length) ids.push(sel);
const [width, height] = (A.size || '640x360').split('x').map(Number), per = +(A.per || 2), out = A.out || '/tmp/review';
const srv = await serve(0), browser = await launch();
let bad = 0;
async function open() {
  const page = await browser.newPage({ viewport: { width, height } }); page.log = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') page.log.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => page.log.push('[pageerror] ' + (e.stack || e)));
  page.on('response', r => { if (r.status() >= 400) page.log.push(`[http ${r.status()}] ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'medium'}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 240000 });
  return page;
}
let page = await open();
for (const id of ids) {
  const ch = await loadChapter(id), dir = `${out}/${id}`, index = []; mkdirSync(dir, { recursive: true }); page.log.length = 0;
  const only = A.scenes ? String(A.scenes).split(',').map(Number) : ch.scenes.map((_, i) => i);
  for (const i of only) {
    const sc = ch.scenes[i], r = await autoplay(ch, { scene: i, single: true, dt: 1 / 20, limit: 600 }), len = r.scenes[0]?.sec || r.time || 10;
    const row = { i, id: sc.id, title: sc.title, film: sc.film, len, shots: [] }; index.push(row);
    try {
      await page.evaluate(([id, i, hud]) => window.__TRAILER__.load(id, i, { hud }), [id, i, !!A.hud]);
      let now = 0;
      for (let k = 0; k < per; k++) {
        const t = Math.max(0.8, len * (k + 0.4) / per), u = (k + 0.4) / per;
        const st = await page.evaluate(async d => { const T = window.__TRAILER__; await T.skip(Math.max(0, d), Math.min(0.6, Math.max(0, d))); await T.step(1 / 60, 2); await T.converge(); const g = T.app.g; return { ...T.state(), goal: g.ui.goal, line: g.line?.text, cine: g.cine }; }, t - now);
        now = t; if (st.scene !== i) break;
        const file = `${String(i).padStart(2, '0')}-${sc.id}-${k}.jpg`;
        await page.screenshot({ path: `${dir}/${file}`, type: 'jpeg', quality: 85, timeout: 240000 });
        row.shots.push({ file, t, film: sc.film ? Math.round(sc.film[0] + (sc.film[1] - sc.film[0]) * u) : null, set: st.set, goal: st.goal, line: st.line, cine: st.cine, calls: st.calls, tris: st.tris ?? st.triangles });
        row.warnings = st.warnings; row.faults = st.faults; if (st.error) { row.error = st.error; bad++; }
      }
    } catch (e) { row.error = String(e); bad++; await page.close().catch(() => {}); page = await open(); }
    console.log(id, i, sc.id, `${len}s`, row.error || '', (row.warnings || []).join('; '));
  }
  writeFileSync(`${dir}/index.json`, JSON.stringify({ id, scenes: index, log: [...new Set(page.log)] }, null, 1));
  for (const l of [...new Set(page.log)].slice(0, 20)) console.log(' ', l);
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
