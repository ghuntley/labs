// Batch capture in one browser session.
// node tests/the-matrix/betrayal/shots.mjs <list.json> <outdir> [--q medium] [--size 960x540] [--hud] [--touch]
// list: [{name, set, variant, cast, cam:[x,y,z,lx,ly,lz,fov], eval} | {name, ch, beat, at:[s,...], until, hud}
//        | {name, ch, beat, survey: maxShots, every}]  (survey grabs each new camera setup and activity in the beat)
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
const [list, out, ...rest] = process.argv.slice(2), A = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) A[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true;
const [w, h] = (A.size || '960x540').split('x').map(Number); mkdirSync(out, { recursive: true });
const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errs = 0; const seen = new Set();
const log = m => { m = String(m).slice(0, 4000); if (seen.has(m)) return; seen.add(m); errs++; console.log(m); };
page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) log(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => log('[pageerror] ' + (e.stack || e)));
page.on('response', r => { if (r.status() >= 400) log(`[http ${r.status()}] ${r.url()}`); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'medium'}${A.args ? '&' + A.args : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '';
for (const s of JSON.parse(readFileSync(list, 'utf8'))) {
  const key = s.set ? `${s.set}/${s.variant || ''}/${s.cast || ''}` : Math.random() + '';
  if (key !== cur) { cur = key; await page.evaluate(async ([s, hud, touch]) => { const T = window.__TRAILER__; if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast ?? '' }); else await T.load(s.ch, s.beat || 0, { hud: s.hud ?? hud }); if (touch) T.touch(true); }, [s, !!A.hud, !!A.touch]); }
  if (s.survey) {
    await page.evaluate(s => { window.__sv = { beat: window.__TRAILER__.app.g.beat, key: '', n: 0, last: -9, seen: new Set(), t: 0 }; }, s);
    for (;;) {
      const r = await page.evaluate(async s => {
        const T = window.__TRAILER__, g = T.app.g, S = window.__sv, dt = 1 / 30;
        const keyOf = () => { const u = g.ui; if (u.activity) return 'act-' + u.activity.kind + (u.activity.text || ''); if (u.screen && u.screen.kind !== 'btr-stealth') return 'scr-' + u.screen.kind; if (g.cam.mode === 'follow') return 'follow-' + g.setId + (g.combat?.enc ? '-fight' : ''); return 'cut' + g.cam.cuts + (g.cam.mode === 'custom' ? 'c' : ''); };
        for (let i = 0; i < 9000; i++) {
          if (g.loading) await g.loading;
          await g.advance(1, dt); S.t += dt;
          if (g.loading) { await g.loading; T.V.frame(g, 0, 0, true); }
          g.events = g.events.filter(e => !/^(sfx|shake|score)$/.test(e.type) && !(e.type === 'fx' && S.t - S.last < 0));
          if (g.beat !== S.beat || g.state !== 'play') return { end: g.state, err: g.error?.stack || g.failReason };
          const k = keyOf();
          if (k !== S.key) { S.key = k; S.since = S.t; if (g.events.length > 400) g.events = g.events.filter(e => e.type !== 'fx'); }
          const wait = k.startsWith('act') ? (s.actWait ?? 1.0) : k.startsWith('follow') ? 1.5 : 0.7;
          if (!S.seen.has(k) && S.t - S.since > wait && g.post.fade < 0.5) {
            S.seen.add(k);
            const imp = !k.startsWith('cut');
            if (!imp && (S.t - S.last < (s.every ?? 0) || S.n >= s.survey)) continue;
            S.n++; S.last = S.t;
            g.events = g.events.filter((e, i, a) => e.type !== 'fx' || e.t > g.time - 0.5);
            for (let j = 0; j < 6; j++) { if (g.loading) await g.loading; await g.advance(1, dt); T.V.frame(g, g.dt, dt, true); }
            await new Promise(r => setTimeout(r, 60)); if (g.loading) await g.loading;
            T.V.frame(g, 0, 0, true); T.draw(); await new Promise(r => setTimeout(r, 30)); T.draw();
            return { k: k.slice(0, 30), t: S.t.toFixed(1), line: g.line?.id || '', set: g.setId };
          }
        }
        return { end: 'timeout' };
      }, s);
      if (r.end) { if (r.err) { errs++; console.log(s.name, r.end, r.err); } break; }
      const f = `${out}/${s.name}-${String(r.t).padStart(5, '0')}-${(r.line || r.k).replace(/[^\w.-]+/g, '_')}.jpg`;
      await page.screenshot({ path: f, type: 'jpeg', quality: 80, timeout: 180000 });
      console.log(f, r.set);
    }
    continue;
  }
  let now = 0; const times = [].concat(s.at ?? 0.2);
  for (const t of times) {
    await page.evaluate(async ([s, d]) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.app.V;
      if (s.until) { const f = new Function('g', `return ${s.until}`); for (let i = 0; i < 6000 && !f(g); i++) { await g.advance(2, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); } }
      if (d > 0) await T.skip(d, Math.min(d, 0.3));
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 55);
      await T.step(1 / 30, 2);
    }, [s, t - now]);
    now = t; const f = `${out}/${s.name}${times.length > 1 ? '-' + t : ''}.jpg`;
    await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 180000 });
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(f, st.set, `calls=${st.calls} tris=${st.tris}`, st.warnings?.length ? st.warnings.join(';') : '', st.error || '');
    if (st.error || st.warnings?.length) errs++;
  }
}
await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
