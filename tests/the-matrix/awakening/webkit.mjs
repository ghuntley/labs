// Loads act 1 set pieces in WebKit as an iPhone and plays them with real taps.
//   npx playwright-core install webkit && node tests/the-matrix/awakening/webkit.mjs [--q min] [--shots dir]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { } }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!pw || !existsSync(pw.webkit.executablePath())) { console.log('webkit: skipped (playwright-core install webkit)'); process.exit(0); }
const shots = arg('shots'); if (shots) mkdirSync(shots, { recursive: true });
const srv = await serve(0), browser = await pw.webkit.launch();
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const RUNS = { iphone: [['rooftops', 4, 'struggle'], ['interrogation', 1, 'spots'], ['adams-street', 3, 'hunt'], ['red-pill', 3, 'pills'], ['red-pill', 5, 'focus']], 'iphone-wide': [['metacortex', 0, 'tap'], ['white-rabbit', 0, 'keys'], ['red-pill', 6, 'struggle']] };
try {
  for (const [name, dev] of [['iphone', 'iPhone 14'], ['iphone-wide', 'iPhone 14 landscape']]) {
    const ctx = await browser.newContext({ ...pw.devices[dev], deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
    const { width: W, height: H } = p.viewportSize();
    p.setDefaultTimeout(150000);
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|404|AudioContext/.test(m.text())) errs.push(m.text()); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    await p.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${arg('q', 'min')}`);
    await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
    for (const [ch, beat, kind] of RUNS[name]) {
      await p.evaluate(([ch, beat]) => { __MX__.play(ch, beat); }, [ch, beat]);
      await p.waitForFunction(([ch, beat]) => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.beat === beat && !__MX__.g.loading && __MX__.g.realTime > 0.05, [ch, beat]);
      const got = await p.evaluate(async kind => { const g = __MX__.g; g.auto = true; for (let i = 0; i < 4000 && (g.ui.activity?.kind !== kind || g.loading || kind === 'pills' && (g.line || g.ui.activity.wait !== false)); i++) { await g.advance(1, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); } g.auto = false; g.input.clear(); return g.ui.activity?.kind; }, kind);
      await p.waitForTimeout(1200);
      const st = await p.evaluate(() => { const o = document.getElementById('overlay'), d = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n++; return { n, dev: __MX__.g.input.device, warn: __MX__.g.errors, faults: __MX__.V.faults, direct: document.body.classList.contains('awk-direct') }; });
      ok(got === kind && st.n > 50 && st.dev === 'touch' && st.direct && !st.warn.length && !st.faults.length, `${name}: ${ch} ${kind} draws and takes direct touch ${st.warn.concat(st.faults).join('; ')}`);
      if (shots) await p.screenshot({ path: `${shots}/${name}-${kind}.jpg`, type: 'jpeg', quality: 80 });
      const live = () => p.evaluate(k => __MX__.g.ui.activity?.kind === k, kind);
      if (kind === 'struggle' || kind === 'tap' || kind === 'keys') {
        for (let i = 0; i < 80 && await live(); i++) { await p.touchscreen.tap(W / 2, H * 0.45); await p.waitForTimeout(60); }
        await p.waitForTimeout(kind === 'keys' ? 1500 : 100);
        ok(!await live(), `${name}: tapping the picture completes ${kind}`);
      }
      if (kind === 'spots') {
        const [x, y] = await p.evaluate(() => { const q = __MX__.g.ui.activity.list[1]; return [innerWidth / 2 + q.xy[0] * innerWidth / 2, innerHeight / 2 - q.xy[1] * innerHeight / 2]; });
        await p.touchscreen.tap(x, y); await p.waitForTimeout(500);
        ok(await p.evaluate(() => __MX__.g.awk.page === 1), `${name}: tapping a page selects it`);
      }
    }
    ok(!errs.length, `${name}: no page errors ${[...new Set(errs)].join(' | ').slice(0, 600)}`);
    await ctx.close();
  }
} catch (e) { ok(false, e.message); }
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
