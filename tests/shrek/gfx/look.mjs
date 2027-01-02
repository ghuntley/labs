// Batch look-development captures in one browser session.
// node tests/shrek/gfx/look.mjs shots.mjs [--out /tmp/look] [--q high] [--size 960x540] [--only name,name]
// shots.mjs exports default [{ name, set, variant, light, cast, at:[x,y,z,yaw], cam:[x,y,z,lx,ly,lz,fov], blur, setup: async (g,V,T)=>{}, wait, frames }]
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const A = {}, av = process.argv.slice(2);
for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[++i];
const mod = await import(pathToFileURL(resolve(av[0])).href);
let shots = mod.default; if (A.only) shots = shots.filter(s => A.only.split(',').some(k => s.name.includes(k)));
const [width, height] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/look';
mkdirSync(out, { recursive: true });
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width, height } });
let errors = 0;
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errors++; console.log(`[${m.type()}]`, m.text().slice(0, +(A.long || 1500))); } });
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.stack || e); });
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'high'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 });
if (mod.init) await page.evaluate(`(${mod.init})()`);
let cur = '';
for (const s of shots) {
  const t0 = Date.now(), key = [s.set || s.def?.id, s.ch, s.scene, s.variant, s.cast, s.reload && s.name].join('|');
  try {
    const st = await page.evaluate(`(async () => {
      const T = window.__TRAILER__, s = ${JSON.stringify(s)};
      if (s.def) { const { SETS } = await import('/games/shrek/engine/registry.js'); s.set = s.def.id; SETS[s.set] = { ...s.def, view: s.def.grey ? undefined : () => import('/games/shrek/nature/lookdev.js') }; }
      if (${key !== cur}) { if (s.ch) await T.load(s.ch, s.scene || 0); else await T.sandbox(s.set, { variant: s.variant || '', cast: s.cast ?? 'shrek,donkey' }); T.camera(null); await T.skip(.3); }
      const g = T.app.g, V = T.V;
      if (s.at) { const [x, y, z, yaw = 0] = s.at; [...g.actors.values()].forEach((a, i) => { a.brain = () => true; a.place([x + Math.cos(yaw) * i * 1.6, y, z - Math.sin(yaw) * i * 1.6, yaw]); }); }
      if (s.light) V.R.setLight(s.light, s.over || {}, 0);
      if (s.cam) T.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50, { blur: s.blur ?? 0 });
      ${s.setup ? `await (${s.setup})(g, V, T);` : ''}
      if (s.wait) await T.skip(s.wait, s.warm ?? s.wait);
      await T.settle(); V.cuts = -1; await T.step(1 / 60, s.frames || 1); if (!s.live) await T.converge?.();
      return { ...T.state(), url: V.R.canvas.toDataURL('image/jpeg', .92), info: ${A.info ? `(${A.info})` : 'null'} };
    })()`);
    cur = key;
    writeFileSync(`${out}/${s.name}.jpg`, Buffer.from(st.url.split(',')[1], 'base64')); delete st.url;
    if (st.info) console.log(' ', JSON.stringify(st.info));
    console.log(s.name, `${Date.now() - t0}ms`, `calls=${st.calls} tris=${st.tris}${st.total ? ` (all passes ${st.total.calls}/${st.total.tris})` : ''}`, st.faults?.length ? st.faults : '', st.warnings?.length ? st.warnings : '');
  } catch (e) { errors++; console.log(s.name, 'FAILED', e.message.slice(0, 800)); cur = ''; }
}
await browser.close(); srv.close(); process.exit(errors ? 1 : 0);
