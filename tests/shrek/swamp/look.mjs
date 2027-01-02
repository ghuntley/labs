// Review renders in one browser session.
// node tests/shrek/swamp/look.mjs shots.json [--q high] [--size 960x540] [--out /tmp/look]
// shots.json: [{ name, set, variant, cast, light, cams: [[x,y,z,lx,ly,lz,fov], ...], setup }]
//          or [{ name, ch, scene, at: [t...] | until: 'expr', cam, hud, after }]
// `steps: [{ do, until, wait, cam }]` runs code or waits before each frame; `probe` prints an expression's value.
import { readFileSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';
const A = { q: 'high', size: '960x540', out: '/tmp/look' }, av = process.argv.slice(2);
for (let i = 1; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const shots = av[0].startsWith('[') || av[0].startsWith('{') ? [].concat(JSON.parse(av[0])) : JSON.parse(readFileSync(av[0], 'utf8'));
const [width, height] = A.size.split('x').map(Number);
mkdirSync(A.out, { recursive: true });
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width, height } });
const seen = new Set();
page.on('console', m => { if (/error|warning/.test(m.type())) { const t = m.text().slice(0, 400); if (!seen.has(t)) { seen.add(t); console.log(`[${m.type()}]`, t); } } });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
for (const s of shots) {
  const t0 = Date.now();
  try {
    await page.evaluate(async s => {
      const T = window.__TRAILER__;
      if (s.set) { await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast ?? 'shrek,donkey', auto: true }); if (s.light) T.app.g.light(s.light); }
      else await T.load(s.ch, s.scene || 0, { hud: !!s.hud, auto: !s.manual, bars: !s.nobars });
      T.hud(!!s.hud);
      if (s.setup) await new Function('g', 'V', 'T', `return (async()=>{${s.setup}})()`)(T.app.g, T.V, T);
    }, s);
    if (s.probe) console.log(s.name, JSON.stringify(await page.evaluate(async src => new Function('g', 'V', 'T', `return (async()=>{${src}})()`)(window.__TRAILER__.app.g, window.__TRAILER__.V, window.__TRAILER__), s.probe)));
    if (s.probe && !s.steps && !s.cams) continue;
    const frames = s.steps ? s.steps.map(f => ({ cam: s.cam, ...f, step: true })) : s.cams ? s.cams.map(c => ({ cam: c })) : s.until ? [].concat(s.until).map(u => ({ until: u, cam: s.cam })) : [].concat(s.at ?? 0.5).map(t => ({ t, cam: s.cam }));
    let now = 0, i = 0;
    for (const f of frames) {
      await page.evaluate(async ({ f, d, warm, after }) => {
        const T = window.__TRAILER__;
        if (f.do) await new Function('g', 'V', 'T', `return (async()=>{${f.do}})()`)(T.app.g, T.V, T);
        if (f.until) { const r = await T.until(new Function('g', `return (${f.until})`), 400); if (r < 0) console.warn('until timed out: ' + f.until); const w = f.wait ?? after; if (w) await T.skip(w, Math.min(w, 0.6)); }
        else if (f.step) { const w = f.wait ?? 0.8; await T.skip(w, Math.min(w, 0.8)); }
        else if (d > 0) await T.skip(d, Math.min(d, warm));
        if (f.cam) T.camera(f.cam.slice(0, 3), f.cam.slice(3, 6), f.cam[6] || 50); else T.camera(null);
        await T.settle(); await T.step(1 / 60, 2);
      }, { f, d: f.t !== undefined ? f.t - now : (i ? 0 : 0.3), warm: +(s.warm || 0), after: s.after || 0 });
      if (f.t !== undefined) now = f.t;
      const file = `${A.out}/${s.name}${frames.length > 1 ? '-' + (frames.length > 10 ? String(i).padStart(2, '0') : i) : ''}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 240000 }); i++;
    }
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(s.name, `${Date.now() - t0}ms`, JSON.stringify({ calls: st.calls, tris: st.tris, set: st.set, w: st.warnings, f: st.faults, e: st.error }));
  } catch (e) { console.log(s.name, 'FAILED', e.message.slice(0, 500)); }
}
await browser.close(); srv.close(); process.exit(0);
