// Render every scene in a real browser and report errors. Optionally keep stills.
//   node tests/spaceballs/tools/sweep.mjs <chapter|act|all> [--q min] [--out dir] [--size 640x360] [--hud]
// Each scene is shown at its first line of dialogue and a moment into each set piece.
import './fresh.mjs';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
import { CHAPTERS, loadChapter } from '../../../games/spaceballs/js/core/content.js';

const av = process.argv.slice(2), opt = (k, d) => (av.includes('--' + k) ? av[av.indexOf('--' + k) + 1] : d);
const which = av[0] && !av[0].startsWith('--') ? av[0].split(',') : ['all'], out = opt('out'), [w, h] = opt('size', '480x270').split('x').map(Number);
if (out) mkdirSync(out, { recursive: true });
const srv = await serve(0), b = await launch();
let bad = 0, where = '';
const fail = m => { bad++; console.log(`FAIL ${where}: ${String(m).slice(0, 500)}`); };
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => fail(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /^prop /.test(m.text()))) fail(m.text()); });
  p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) fail(`${r.status()} ${r.url()}`); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${opt('q', 'min')}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  for (const c of CHAPTERS.filter(c => which.includes('all') || which.includes(c.id) || which.includes(c.act))) {
    const { ch } = await loadChapter(c.id);
    for (let i = 0; i < ch.scenes.length; i++) {
      where = `${c.id}/${ch.scenes[i].id}`;
      await p.evaluate(o => window.__CAP__.open(o), { ch: c.id, scene: i, hud: av.includes('--hud') });
      const seen = [];
      for (let n = 0; n < 8; n++) {
        const r = await p.evaluate(async ([i, n]) => {
          const C = window.__CAP__, g = C.g, live = () => g.sceneI === i && !g.done && !g.leaving;
          const want = n === 0 ? `(g.sceneI !== ${i} || g.leaving || (g.line && g.t > 1) || g.activity || g.t > 6)` : `(g.sceneI !== ${i} || g.leaving || g.activity || g.choice)`;
          await C.until(want, 240);
          if (!live()) return null;
          const kind = g.activity?.def.id || (g.choice ? 'choice' : 'talk');
          await C.skip(g.activity ? 1.5 : 0.6); await C.step(1 / 30, 2);
          return { kind, ...C.info() };
        }, [i, n]);
        if (!r) break;
        for (const e of r.errors) fail(e);
        seen.push(r.kind);
        if (out) await p.screenshot({ path: `${out}/${String(c.i + 1).padStart(2, '0')}-${c.id}-${i}-${n}-${r.kind}.jpg`, type: 'jpeg', quality: 80 });
        // let the moment pass before looking for the next
        await p.evaluate(i => window.__CAP__.until(`g.sceneI !== ${i} || g.leaving || (!g.activity && !g.choice)`, 200), i);
      }
      console.log(`${where}: ${seen.join(' ')}`);
    }
  }
  const ve = await p.evaluate(() => window.__CAP__.V.errors || 0); if (ve) fail(`${ve} view errors`);
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
