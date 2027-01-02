// Contact frames through a chapter: node tests/trainspotting/review.mjs <chapter> <outdir> [--every 12] [--max 8] [--q low] [--size 640x360] [--scene id]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { serve } from './serve.mjs';
const req = createRequire(import.meta.url);
let PW; for (const p of [process.env.PLAYWRIGHT, 'playwright-core', '/tmp/pw/node_modules/playwright-core/index.mjs', `${process.env.HOME}/work/node_modules/playwright-core/index.mjs`].filter(Boolean)) { try { PW = await import(p.startsWith('/') ? p : req.resolve(p, { paths: [process.cwd(), ...(process.env.NODE_PATH || '').split(':')] })); break; } catch { /* next */ } }
const chromium = PW.chromium || PW.default.chromium;
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [ch, out] = args, [w, h] = opt('size', '640x360').split('x').map(Number), every = +opt('every', 12), max = +opt('max', 8);
fs.mkdirSync(out, { recursive: true });
const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const srv = await serve(0), b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.setDefaultTimeout(300000);
const errs = new Set(); const err = m => { if (!errs.has(m)) { errs.add(m); console.log('ERR', m.slice(0, 600)); } };
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver|swiftshader|Automatic fallback|status of 404/i.test(m.text())) err(m.text()); });
page.on('pageerror', e => err(e.stack || e.message));
page.on('response', r => { if (r.status() >= 400 && !/realtime|favicon/.test(r.url())) err(`HTTP ${r.status()} ${r.url()}`); });
await page.goto(`http://localhost:${srv.address().port}/games/trainspotting/?trailer=1&q=${opt('q', 'low')}&size=${w}x${h}`);
await page.waitForFunction(() => window.trailer?.ready);
const scenes = await page.evaluate(async ch => (await trailer.api.CHAPTERS.find(c => c.id === ch).load()).default.scenes.map(s => s.id), ch);
for (const [i, id] of scenes.entries()) {
  if (opt('scene') && opt('scene') !== id) continue;
  let plan;
  try { plan = await page.evaluate(async ([ch, i, every, max]) => {
    // a dry run finds the moments worth seeing; talk is hurried, but not so fast that short scenes vanish
    const A = trailer.api, C = (await A.CHAPTERS.find(c => c.id === ch).load()).default, L = await A.layoutsFor(C);
    const d = new A.Director(C, { load: (s, go) => { if (d.si === i) go(); } }, { games: A.GAMES, layouts: L }); d.start(i);
    const marks = []; let t = 0, last = '', since = 0; const drive = g => g.talk ? { act: g.talk.t > Math.min(1.6, g.talk.dur) } : A.autopilot(g);
    while (d.mode === 'play' && t < 900) { d.update(1 / 20, drive(d)); if (d.mode === 'fail') d.pass(); t += 1 / 20; since += 1 / 20;
      const k = d.game ? 'g' + d.game.name : d.roam ? 'r' : d.talk ? 't' : 'c';
      if (k !== last) { last = k; since = 0; marks.push({ t: t + (k[0] === 'g' ? 3 : 1.2), k, w: k[0] === 'g' ? 3 : k === 'r' ? 2 : 1 }); }
      else if (since > (k[0] === 'g' ? every : every * 0.6)) { since = 0; marks.push({ t, k, w: k[0] === 'g' ? 1.5 : 0.8 }); } }
    const ok = marks.filter(m => m.t < t - 0.2); const pick = []; if (!ok.length && t > 0.3) ok.push({ t: t / 2, w: 1 });
    const n = Math.min(max, ok.length); for (let j = 0; j < n; j++) { const seg = ok.slice(Math.floor(j * ok.length / n), Math.floor((j + 1) * ok.length / n)); if (seg.length) pick.push(seg.sort((a, b) => b.w - a.w)[0].t); }
    await trailer.load(ch, i, { skip: 0 }); trailer.script = drive; return pick;
  }, [ch, i, every, max]); } catch (e) { err(`${id}: ${e.message}`); continue; }
  for (let k = 0; k < plan.length; k++) {
    const info = await page.evaluate(([sec]) => {
      const g = trailer.game; trailer.dry = true;
      // hurry through talk, linger on play
      while (g.time < sec - 0.5 && g.mode === 'play') { g.update(1 / 20, trailer.script(g)); if (g.mode === 'fail') g.pass(); }
      while (g.time < sec && g.mode === 'play') trailer.frame(1 / 20);
      for (let n = 0; n < 40 && g.fadeV > 0.3 && g.mode === 'play'; n++) trailer.frame(1 / 20);
      trailer.dry = false; if (g.mode !== 'play') return null;
      trailer.frame(1 / 30);
      const s = g.talk || g.voice; return `${g.time.toFixed(0)}s ${g.game ? 'game:' + g.game.name : g.talk ? 'talk' : g.choice ? 'choose' : g.roam ? 'roam' : 'cut'} ${s ? s.line.id : ''}`;
    }, [plan[k]]).catch(e => { err(`${id}: ${e.message}`); return null; });
    if (!info) break;
    const f = `${out}/${String(i).padStart(2, '0')}-${id}-${k}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); console.log(f, info);
  }
}
await b.close(); srv.close();
