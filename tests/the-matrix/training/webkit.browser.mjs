// Loads training chapters in WebKit as an iPhone, in both orientations, and taps through a set piece.
//   npx playwright-core install webkit && node tests/the-matrix/training/webkit.browser.mjs [--q min] [--shots dir]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!existsSync(pw.webkit.executablePath())) { console.log('webkit: skipped (playwright-core install webkit)'); process.exit(0); }
const shots = arg('shots'); if (shots) mkdirSync(shots, { recursive: true });
const srv = await serve(0), browser = await pw.webkit.launch();
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
try {
  for (const [name, dev] of [['iphone', 'iPhone 14'], ['iphone-wide', 'iPhone 14 landscape']]) {
    const ctx = await browser.newContext({ ...pw.devices[dev], deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
    p.setDefaultTimeout(120000);
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|404|AudioContext/.test(m.text())) errs.push(m.text()); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    await p.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${arg('q', 'min')}`);
    await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
    for (const [ch, beat, kind] of name === 'iphone' ? [['pod', 0, 'struggle'], ['dojo', 1, 'timing'], ['sentinel', 1, 'land'], ['cypher', 0, 'readcode']] : [['pod', 0, 'struggle'], ['dojo', 1, 'timing']]) {
      await p.evaluate(([ch, beat]) => { __MX__.play(ch, beat); }, [ch, beat]);
      await p.waitForFunction(([ch, beat]) => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.beat === beat && !__MX__.g.loading && __MX__.g.realTime > 0.05, [ch, beat]);
      const got = await p.evaluate(async kind => { const g = __MX__.g; g.auto = true; for (let i = 0; i < 4000 && g.ui.activity?.kind !== kind; i++) { await g.advance(1, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); } g.auto = false; g.input.clear(); return g.ui.activity?.kind; }, kind);
      await p.waitForSelector('[data-act=attack]'); await p.waitForTimeout(600);
      const st = await p.evaluate(() => { const o = document.getElementById('overlay'), d = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n++; return { n, dev: __MX__.g.input.device, warn: __MX__.g.errors, faults: __MX__.V.faults }; });
      ok(got === kind && st.n > 50 && st.dev === 'touch' && !st.warn.length && !st.faults.length, `${name}: ${ch} ${kind} draws its HUD ${st.warn.concat(st.faults).join('; ')}`);
      if (shots) await p.screenshot({ path: `${shots}/${name}-${kind}.jpg`, type: 'jpeg', quality: 80 });
      if (kind === 'struggle') {
        for (let i = 0; i < 80 && await p.evaluate(() => __MX__.g.ui.activity?.kind === 'struggle'); i++) await p.locator('[data-act=attack]').tap({ force: true, timeout: 3000 }).catch(() => {});
        ok(await p.evaluate(() => __MX__.g.ui.activity?.kind !== 'struggle'), `${name}: tapping Act breaks the membrane`);
      }
    }
    ok(!errs.length, `${name}: no page errors ${[...new Set(errs)].join(' | ').slice(0, 600)}`);
    await ctx.close();
  }
} catch (e) { ok(false, e.message); }
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
