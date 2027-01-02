// Renders look-development shots in one browser session.
//   node tests/the-hangover/render/lookdev.mjs [--q high] [--size 1280x720] [--out /tmp/dev] [--only room,desert] [--script file.mjs]
// A script exports default [{ name, set, look, env, cast, props, cam: [x,y,z,lx,ly,lz,fov,blur], js, frames, place, ... }]
// or an async function (page, shot) for full control.
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const A = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); A[k] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; }
const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/dev';
mkdirSync(out, { recursive: true });

const ROOM = [3.5, 1.7, 3.2, -1.5, 1.1, -1.5, 60], DES = [4, 1.7, 7, -2, 1.2, -6, 55], STR = [2, 1.7, 8, -1, 2, -10, 60];
const DEFAULT = [
  { name: 'room', set: 'room', cam: ROOM },
  { name: 'room-wreck', set: 'room', look: 'villa_wreck', env: { mess: 1 }, cam: ROOM },
  { name: 'room-night', set: 'room', look: 'villa_night', cam: ROOM },
  { name: 'desert', set: 'desert', cam: DES },
  { name: 'dawn', look: 'desert_dawn', same: 1, cam: DES },
  { name: 'street', set: 'street', cam: STR, env: { wet: 0.8 } },
  { name: 'relief', set: 'relief', cast: '', cam: [2.5, 1.3, 3.5, 0, 0.7, 0, 50] },
  { name: 'swatches', set: 'swatches', cast: '', cam: [0, 4.5, 13, 0, 4.5, 0, 45] },
];

const server = await serve(0), port = server.address().port, browser = await launch();
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const seen = new Set();
  page.on('pageerror', e => { console.log('page error:', e.message, e.stack?.split('\n').slice(0, 4).join(' | ')); code = 1; });
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning' || A.v) && !seen.has(t)) { seen.add(t); console.log(m.type() + ':', t.slice(0, A.full ? 20000 : 2500)); if (/Shader Error|VALIDATE_STATUS/.test(t)) code = 1; } });
  await page.goto(`http://127.0.0.1:${port}/games/the-hangover/?capture&q=${A.q || 'medium'}`);
  await page.waitForFunction(() => window.__capture?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 });
  await page.addScriptTag({ url: '/tests/the-hangover/render/lookdev.js', type: 'module' });
  await page.waitForFunction(() => window.__dev, null, { timeout: 20000 });

  const shot = async s => {
    const t0 = Date.now();
    const st = await page.evaluate(async s => {
      const c = window.__capture, R = c.view.R;
      if (s.set) await window.__dev.open(s.set, s);
      else if (s.place) await c.sandbox({ place: s.place, variant: s.variant || '', cast: s.cast ?? 'phil', props: s.props || '', ...(s.look ? { look: s.look } : {}), ...(s.pose ? { pose: s.pose } : {}) });
      else if (s.ch) await c.open(s.ch, { scene: s.scene || 0 });
      else if (s.look) { c.g.look(s.look, s.over || {}); }
      if (s.skip) await c.skipTo(s.skip);
      if (s.cam) c.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50, s.cam[7] || 0); else if (s.cam === null) c.camera(null);
      await c.step(1 / 30, 1);
      let r;
      if (s.js) r = await new Function('g', 'view', 'R', 'c', 'THREE', `return (async () => { ${s.js} })()`)(c.g, c.view, R, c, R.THREE);
      await c.settle(); await c.step(1 / 30, 1); await c.settle();
      if (s.warm) for (let i = 0; i < s.warm; i++) { c.g.step(1 / 30); c.view.props.update(1 / 30, R.camera, c.g); }
      const st = await c.step(1 / 30, s.frames || 2);
      return { stats: st.stats, faults: st.faults, error: st.error, warnings: st.warnings, r };
    }, s);
    const f = `${out}/${s.name}.${A.png ? 'png' : 'jpg'}`;
    await page.screenshot({ path: f, timeout: 300000, ...(A.png ? {} : { type: 'jpeg', quality: 90 }) });
    console.log(f, `${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(st));
    if (st.error || st.faults?.length) code = 1;
    return st;
  };
  let list = A.script ? (await import(pathToFileURL(resolve(A.script)).href)).default : DEFAULT;
  if (typeof list === 'function') await list(page, shot);
  else { if (A.only) list = list.filter(s => A.only.split(',').includes(s.name)); for (const s of list) await shot(s); }
} finally { await browser.close(); server.close(); }
process.exit(code);
