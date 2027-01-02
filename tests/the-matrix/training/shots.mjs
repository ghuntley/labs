// Batch captures in one browser session.
// node tests/the-matrix/training/shots.mjs list.json outdir [--q medium] [--size 960x540] [--touch]
// list: [{name, set, variant, cast, cam:[x,y,z,lx,ly,lz,fov]} | {name, ch, beat, at, when, hud, cam, eval}]
// `when` is a JS expression over g; the capture waits for it (up to 120 s), then advances `at` seconds.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const [list, out = '/tmp/s'] = process.argv.slice(2);
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const [w, h] = arg('size', '960x540').split('x').map(Number);
mkdirSync(out, { recursive: true });
const shots = JSON.parse(list.startsWith('[') ? list : readFileSync(list, 'utf8'));
const srv = await serve(0);
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });
const touch = process.argv.includes('--touch');
const page = await browser.newPage({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
const errs = new Set();
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !errs.has(m.text())) { errs.add(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 600)); } });
page.on('pageerror', e => { console.log('[pageerror]', e.stack || e); errs.add(String(e)); });
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${arg('q', 'medium')}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
let cur = '', now = 0;
for (const s of shots) {
  const key = s.set ? `${s.set}/${s.variant || ''}/${s.cast || ''}` : `${s.ch}/${s.beat || 0}/${s.hud ? 1 : 0}`;
  const t0 = Date.now();
  try {
    if (key !== cur || s.when || (s.at || 0) < now) {
      await page.evaluate(async s => { const T = window.__TRAILER__; if (s.set) await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast }); else { await T.load(s.ch, s.beat || 0, { hud: !!s.hud, auto: !s.manual }); if (s.touch) T.touch(true); } const o = document.getElementById('overlay'); o?.getContext('2d').clearRect(-1e5, -1e5, 2e5, 2e5); }, { ...s, touch: touch || s.touch });
      cur = key; now = 0;
    }
    const st = await page.evaluate(async ({ s, d }) => {
      const T = window.__TRAILER__, g = T.app.g, V = T.V || T.app.V;
      if (s.when) {
        const f = new Function('g', `return (${s.when})`);
        for (let i = 0; i < 3600 && !f(g); i++) { await g.advance(1, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); }
        if (!f(g)) console.warn('condition never met: ' + s.when);
      }
      if (d > 0) await T.skip(d, Math.min(d, s.warm ?? 0.2));
      if (s.eval) await new Function('g', 'V', 'T', `return (async()=>{${s.eval}})()`)(g, V, T);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50);
      await T.step(1 / 60, 1);
      return T.state();
    }, { s, d: (s.at ?? 0.3) - now });
    now = s.at ?? 0.3;
    for (const w of st.warnings || []) errs.add(w); if (st.error) errs.add(st.error);
    await page.screenshot({ path: `${out}/${s.name}.jpg`, type: 'jpeg', quality: 85, timeout: 180000 });
    console.log(s.name, Date.now() - t0, 'ms', JSON.stringify(st));
  } catch (e) { console.log(s.name, 'FAILED', e.message.slice(0, 500)); errs.add(s.name); cur = ''; }
}
await browser.close(); srv.close(); process.exit(errs.size ? 1 : 0);
