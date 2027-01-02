// Batch capture for reviewing finale sets. Reads a JSON (or .mjs default export) list of shots:
//   [{ out, set, variant, cast, ch, beat, at, cam:[x,y,z,lx,ly,lz,fov], eval, hud, settle }]
// node tests/the-matrix/finale/shots.mjs list.json [--q high] [--size 1280x720] [--dir /tmp/s] [--only substr]
// --devices 1280x720,390x844t captures each moment at several sizes (t = touch) into dir/<size>/, with the
// real HUD shown, and reports overlay text that strays into the middle or collides with the shell HUD.
// --touch previews touch controls at a single size.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const A = {}; const av = process.argv.slice(2); for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = av[0].endsWith('.json') ? JSON.parse(readFileSync(av[0], 'utf8')) : (await import(pathToFileURL(resolve(av[0])))).default;
if (A.only) list = list.filter(s => s.out.includes(A.only));
const views = A.devices ? A.devices.split(',').map(v => { const [w, h] = v.replace('t', '').split('x').map(Number); return { v, w, h, touch: v.endsWith('t') }; }) : null;
const [w, h] = views ? [views[0].w, views[0].h] : (A.size || '1280x720').split('x').map(Number), dir = A.dir || '/tmp/s';
const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, ...(A.touch ? { hasTouch: true, isMobile: true } : {}) });
let errs = 0; const seen = new Set();
const log = (...a) => { const s = a.join(' ').slice(0, +(process.env.LOGLEN || 600)); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errs++; log(`[${m.type()}]`, m.text()); } });
page.on('pageerror', e => { errs++; log('[pageerror]', e.stack || e); });
page.on('response', r => { if (r.status() >= 400) log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 60000 });
if (views) await page.evaluate(() => {
  document.body.classList.remove('capture');
  const st = document.createElement('style'); st.textContent = '*{transition:none!important;animation:none!important}'; document.head.append(st);
  // remember where painters put text
  const P = CanvasRenderingContext2D.prototype, f = P.fillText; window.__text = [];
  P.fillText = function (s, x, y, max) {
    if (this.canvas.id === 'overlay' && !this.mxGlyphs && this.globalAlpha > 0.2 && String(s).replace(/[\s\p{P}\p{S}\u30a0-\u30ff]/gu, '').length > 1) {
      const fs = +(/(\d*\.?\d+)px/.exec(this.font)?.[1] || 10), tw = Math.min(this.measureText(s).width, max ?? 1e9), m = this.getTransform(), k = innerWidth / this.canvas.width;
      const x0 = this.textAlign === 'center' ? x - tw / 2 : /right|end/.test(this.textAlign) ? x - tw : x, y0 = this.textBaseline === 'middle' ? y - fs / 2 : this.textBaseline === 'top' ? y : y - fs * 0.8;
      window.__text.push({ s: String(s), x: (m.a * x0 + m.e) * k, y: (m.d * y0 + m.f) * k, w: tw * m.a * k, h: fs * m.d * k });
    }
    return max === undefined ? f.call(this, s, x, y) : f.call(this, s, x, y, max);
  };
});
let cur = '', now = 0, found = 0;
for (const s of list) {
  const key = JSON.stringify([s.set, s.variant, s.cast, s.ch, s.beat, s.setup, s.manual]);
  const t0 = Date.now();
  try {
    if (key !== cur || (s.at ?? 0) < now) {
      cur = key; now = 0;
      await page.evaluate(async s => {
        const T = window.__TRAILER__;
        if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast || 'neo', hud: !!s.hud }); else await T.load(s.ch, s.beat || 0, { hud: !!s.hud, auto: !s.manual });
        const g = T.app.g, V = T.app.V;
        if (s.touch) T.touch(true); g.input.namer = a => T.app.dev.label(a);
        if (s.set && !s.cast) for (const a of g.actors.values()) a.visible = false;
        if (s.setup) await new Function('g', 'V', 'T', `return (async()=>{${s.setup}})()`)(g, V, T);
      }, { ...s, touch: !!(A.touch || views?.[0].touch) });
    }
    const d = (s.at ?? 0) - now; now = Math.max(now, s.at ?? 0);
    await page.evaluate(async ({ s, d }) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.app.V;
      T.hud(!!s.hud);
      if (d > 0) await T.skip(d);
      if (s.until) { const f = new Function('g', `return (${s.until})`); for (let i = 0; i < 9000 && !f(g); i++) { await g.advance(1, 1 / 30); if (g.loading) await g.loading; if (i % 15 === 0) { g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); V.frame(g, 0.5, 0.5, true); } }
      await T.skip(s.after || 0.05, Math.min(0.5, s.after || 0)); }
      for (let i = 0; i < 100 && [...g.props.values()].some(p => p.model && !V.props.has(p.id)); i++) { await new Promise(r => setTimeout(r, 50)); V.frame(g, 0, 0, true); }
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50);
      await T.step(1 / 30, s.settle ?? 2);
    }, { s, d });
    if (s.until) cur = '';
    if (views) {
      for (const V of views) {
        await page.setViewportSize({ width: V.w, height: V.h });
        const bad = await page.evaluate(async V => {
          const T = window.__TRAILER__, g = T.app.g, { inClear } = await import('/games/the-matrix/core/layout.js');
          await new Promise(r => setTimeout(r, 60));
          T.V.resize(innerWidth, innerHeight); g.aspect = innerWidth / innerHeight;
          const { ax, ay } = g.input; T.touch(V.touch); T.hud(true, { where: '24 · ' + g.chapter.id }); g.input.ax = ax; g.input.ay = ay; g.input.namer = a => T.app.dev.label(a);
          T.draw(); await new Promise(r => setTimeout(r, 30)); g.ui.frame = null; window.__text = []; T.draw();
          if (g.ui.screen?.diegetic && g.cine) return [];
          const out = [], hit = (a, b) => a.x < b.right - 2 && a.x + a.w > b.left + 2 && a.y < b.bottom - 2 && a.y + a.h > b.top + 2;
          const shell = ['where', 'objective', 'markinfo', 'meter', 'tc', 'tr', 'bc', 'keys', 'skip', 'vitals', 'ammo'].map(id => [id, document.getElementById(id)]).concat([...document.querySelectorAll('#pads button, #stick')].map(e => [e.dataset.act || 'stick', e]))
            .filter(([, e]) => e && e.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) && e.getClientRects().length && (e.id !== 'tr' || !g.cine));
          for (const b of window.__text) {
            if (inClear(innerWidth, innerHeight, b.x, b.y + b.h * 0.15, b.w, b.h * 0.7, V.touch && !g.cine, 4)) out.push(`middle "${b.s}"`);
            if (b.h < 11.5) out.push(`small "${b.s}" ${b.h.toFixed(1)}`);
            for (const [id, e] of shell) { const r = e.getBoundingClientRect(); if (r.height && r.width && hit(b, r)) out.push(`over ${id} "${b.s}"`); }
          }
          return [...new Set(out)];
        }, V);
        const f = `${dir}/${V.v}/${s.out}.jpg`; mkdirSync(dirname(f), { recursive: true });
        await page.screenshot({ path: f, type: 'jpeg', quality: 80, timeout: 240000 });
        for (const b of bad) { found++; console.log(`  ${V.v} ${s.out}: ${b}`); }
      }
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(60);
      console.log(s.out, Date.now() - t0, 'ms'); cur = '';
      continue;
    }
    const f = `${dir}/${s.out}.jpg`; mkdirSync(dirname(f), { recursive: true });
    await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 });
    const st = await page.evaluate(() => window.__TRAILER__.state());
    console.log(f, Date.now() - t0, 'ms', `calls=${st.calls} tris=${st.tris}`, st.set, 'beat', st.beat, st.state, st.warnings?.join(';') || '', st.error || '');
  } catch (e) { errs++; console.log('FAILED', s.out, e.message); cur = ''; }
}
if (views) console.log(found ? `${found} layout problems` : 'layout clean');
await browser.close(); srv.close(); process.exit((errs || found) && A.strict ? 1 : 0);
