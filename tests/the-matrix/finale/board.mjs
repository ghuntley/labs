// Storyboard capture: plays beats on autopilot and saves one frame per camera cut, activity and objective.
// node tests/the-matrix/finale/board.mjs <chapter> [--beats 0,1|id,id] [--dir /tmp/b] [--q medium] [--size 640x360]
//   [--every 6] [--delay 0.6] [--max 40] [--hud]
import { createRequire } from 'node:module';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const A = {}; const av = process.argv.slice(2); for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const ch = await loadChapter(av[0]);
const beats = A.beats ? String(A.beats).split(',').map(b => (/\D/.test(b) ? ch.beats.findIndex(x => x.id === b) : +b)) : ch.beats.map((_, i) => i);
const [w, h] = (A.size || '640x360').split('x').map(Number), dir = A.dir || `/tmp/board/${av[0]}`;
mkdirSync(dir, { recursive: true });
const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const seen = new Set(); const log = (...a) => { const s = a.join(' ').slice(0, 700); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log(`[${m.type()}]`, m.text()); });
page.on('pageerror', e => log('[pageerror]', e.stack || e));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${A.q || 'medium'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
const index = [];
for (const b of beats) {
  await page.evaluate(async ({ id, b, hud }) => {
    const T = window.__TRAILER__; await T.load(id, b, { hud, auto: true }); T.hud(hud);
    window.__B = { b, key: '', since: 0, shot: false, last: -99, t0: T.app.g.realTime };
  }, { id: av[0], b, hud: A.hud !== '0' });
  for (let n = 0; n < +(A.max || 40); n++) {
    const r = await page.evaluate(async ({ every, delay, from }) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.app.V, B = window.__B, dt = 1 / 30;
      let acc = 0;
      for (let i = 0; i < 6000; i++) {
        await g.advance(1, dt); if (g.loading) { await g.loading; await g.advance(1, dt); }
        if (g.beat !== B.b || g.state !== 'play') return { end: g.state + (g.error ? ' ' + g.error.stack : '') + (g.failReason || '') };
        const u = g.ui, c = g.cam, t = g.realTime - B.t0;
        const key = [g.setId, c.mode === 'follow' ? 'f' : c.cuts, u.activity?.kind, u.objective, u.screen ? u.screen.t0 + (u.screen.phase || '') : '', u.qte?.label].join('|');
        if (key !== B.key) { B.key = key; B.since = 0; B.shot = false; }
        B.since += dt; acc += dt;
        const play = c.mode === 'follow' || c.mode === 'custom' || u.activity;
        const due = t >= from && ((!B.shot && B.since >= (u.qte ? 0.3 : delay)) || (play && t - B.last > every));
        const near = !B.shot || (play && t - B.last > every - 0.6);
        if (near) { V.frame(g, g.dt, dt, true); acc = 0; }
        else if (acc > 0.4) { g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); V.frame(g, acc * g.scale, acc, true); acc = 0; }
        if (due) {
          B.shot = true; B.last = t; for (let i = 0; i < 100 && [...g.props.values()].some(p => p.model && !V.props.has(p.id)); i++) { await new Promise(r => setTimeout(r, 50)); V.frame(g, 0, 0, true); } T.draw(); await T.step(dt, 1);
          return { t: +t.toFixed(1), set: g.setId, what: [g.line?.id, u.activity?.kind, u.qte?.label, u.objective, u.screen?.phase].filter(Boolean).join(' ') || c.mode, warn: g.errors.join(';') };
        }
      }
      return { end: 'timeout' };
    }, { every: +(A.every || 7), delay: +(A.delay || 0.6), from: +(A.from || 0) });
    if (r.end) { if (r.end !== 'play' && r.end !== 'done') console.log('END', ch.beats[b].id, r.end); break; }
    if (r.warn) log('warn', r.warn);
    const f = `${dir}/${String(b).padStart(2, '0')}-${String(n).padStart(2, '0')}.jpg`;
    await page.screenshot({ path: f, type: 'jpeg', quality: 85, timeout: 240000 });
    index.push({ f, beat: ch.beats[b].id, ...r }); writeFileSync(`${dir}/index.json`, JSON.stringify(index)); console.log(f.split('/').pop(), ch.beats[b].id, r.t, r.set, r.what);
  }
}
writeFileSync(`${dir}/index.json`, JSON.stringify(index));
await browser.close(); srv.close(); process.exit(0);
