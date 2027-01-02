// Builds every fleet model and every shared set in a browser, drives each state channel and fails on any error.
//   node tests/spaceballs/fleet/smoke.mjs [--q low] [--only fleet|sets] [--shots dir] [--match regex]
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';
import { models } from '../../../games/spaceballs/js/fleet/index.js';
import { sets } from '../../../games/spaceballs/js/sets/index.js';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const only = opt('only'), shots = opt('shots'); if (shots) mkdirSync(shots, { recursive: true });
const jobs = [];
if (only !== 'sets') for (const [id, m] of Object.entries(models)) jobs.push({ name: id, query: `model=${id}`, st: Object.keys(m.st || {}) });
if (only !== 'fleet') for (const [id, s] of Object.entries(sets)) for (const v of ['', ...Object.keys(s.variants || {})]) jobs.push({ name: id + (v ? '-' + v : ''), query: `set=${id}${v ? '&variant=' + v : ''}`, set: true });

const srv = await serve(0), b = await launch(); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); let errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /atlas full|^prop |missing|failed/i.test(t))) errs.push(t.slice(0, 600)); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${opt('q', 'low')}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  const match = opt('match') && new RegExp(opt('match'));
  for (const j of jobs) {
    if (match && !match.test(j.name)) continue;
    errs = []; const t0 = Date.now();
    try {
      const r = await p.evaluate(async j => {
        const C = window.__CAP__; await C.open({ query: j.query }); const g = C.g, V = C.V;
        for (let i = 0; i < 200 && [...g.props.values()].some(q => q.model && !V.objs.get(q)?.inner); i++) { C.V.sync(0); await new Promise(r => setTimeout(r, 50)); }
        await C.step(1 / 30, 2);
        const out = [];
        if (!j.set) {
          const q = g.devProp; if (!V.objs.get(q)?.inner) out.push('model did not load');
          for (const k of j.st) { const v0 = q.st[k]; q.set(k, v0 ? 0 : 1); await C.frame(0.25, false); await C.step(1 / 30, 1); q.set(k, v0); }
        } else {
          if (!V.B) out.push('set did not load');
          if (g.set.shots?.feed && !V.B?.screens?.main) out.push('no main monitor');
          for (const q of g.props.values()) for (const k of Object.keys(q.st)) q.set(k, q.st[k] ? 0 : 1);
          await C.frame(0.5, false); await C.step(1 / 30, 1);
          for (const s of Object.keys(g.set.shots || {}).slice(0, 6)) { g.cam.shot(s); await C.frame(1 / 30); }
        }
        return [...out, ...g.errors.map(String), ...(V.errors ? [`${V.errors} view errors`] : [])];
      }, j);
      errs.push(...r);
      if (shots) await p.screenshot({ path: `${shots}/${j.name}.jpg`, type: 'jpeg', quality: 80 });
    } catch (e) { errs.push(e.message); }
    if (errs.length) bad++;
    console.log(`${errs.length ? 'FAIL' : 'ok  '} ${j.name} ${Date.now() - t0}ms${errs.length ? '\n  ' + [...new Set(errs)].join('\n  ') : ''}`);
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
