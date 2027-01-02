// Capture the showrooms in gallery.js, or any list of jobs, and report what each frame cost.
//   node tests/spaceballs/gfx/shoot.mjs [--only hangar,cabin] [--q high] [--out /tmp/g] [--size 1280x720] [--jobs file.json] [--bench]
import '../tools/fresh.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from './browser.mjs';

const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/g';
mkdirSync(out, { recursive: true });

const room = (name, cam, o = {}) => ({ name: o.as || name, room: name, cam, ...o });
const SHOTS = [
  room('swatches', [8, 2.5, -9, 8, 1.2, 0, 60], { cast: [] }),
  room('swatches', [0, 6, -1, 0, 0.5, 8, 75], { cast: [], as: 'swatches-2' }),
  room('swatches', [0, 6, 6, 0, 0.5, 15, 75], { cast: [], as: 'swatches-3' }),
  room('swatches', [0, 6, 13, 0, 0.5, 22, 75], { cast: [], as: 'swatches-4' }),
  room('relief', [-9, 2.2, -7, 0, 1.6, 0, 55], { cast: [] }),
  room('relief', [-3.5, 3.3, -4.2, -4.8, 2.7, 0, 50], { cast: [], as: 'relief-near' }),
  room('relief', [3.5, 3.3, -4.2, 3.2, 2.7, 0, 50], { cast: [], as: 'relief-near-2' }),
  room('relief', [19.5, 1.35, -3.2, 16, 1.1, 0, 40], { cast: [], as: 'relief-dune' }),
  room('decals', [0, 6.8, -2, 0, 6.8, 15, 42], { cast: [] }),
  room('hangar', [5, 3.2, -9, -1, 1.8, 6, 62]),
  room('hangar', [5, 3.2, -9, -1, 1.8, 6, 62], { look: 'alarm', as: 'hangar-alarm' }),
  room('hangar', [5, 3.2, -9, -1, 1.8, 6, 62], { look: 'prison', as: 'hangar-prison' }),
  room('cabin', [0.3, 1.6, -3.6, 0, 1.1, 4, 65]),
  room('hall', [2, 2.6, -11, 0, 3, 10, 62]),
  room('hall', [2, 2.6, -11, 0, 3, 10, 62], { look: 'palace', as: 'hall-palace' }),
  room('suite', [3.5, 2.2, -5.5, -0.5, 1.4, 4, 62]),
  room('suite', [3.5, 2.2, -5.5, -0.5, 1.4, 4, 62], { look: 'control', as: 'suite-control' }),
  room('crypt', [1.5, 2.2, -9.5, 0, 2.5, 8, 62]),
  room('diner', [-1, 1.9, -5.6, 0.5, 1.4, 5, 65]),
  room('street', [3, 2.2, -12, 0, 3, 10, 62]),
  room('dunes', [4, 2.2, -8, 0, 2.5, 20, 60]),
  room('dunes', [4, 2.2, -8, 0, 2.5, 20, 60], { look: 'night', as: 'dunes-night' }),
  room('dunes', [4, 2.2, -8, 0, 2.5, 20, 60], { look: 'desertHarsh', as: 'dunes-harsh' }),
  room('dunes', [4, 2.2, -8, 0, 2.5, 20, 60], { look: 'dusk', as: 'dunes-dusk' }),
  room('dunes', [4, 2.2, -8, 0, 2.5, 20, 60], { look: 'golden', as: 'dunes-golden' }),
];

let jobs = A.jobs ? JSON.parse(readFileSync(A.jobs, 'utf8')) : SHOTS;
if (A.only) { const o = A.only.split(','); jobs = jobs.filter(j => o.some(k => j.name === k || (k.endsWith('*') && j.name.startsWith(k.slice(0, -1))))); }

const srv = await serve(0), port = srv.address().port, b = await launch();
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) { if (m.type() === 'error') bad++; console.log(m.type().toUpperCase(), m.text().slice(0, 1500)); } });
  await p.goto(`http://127.0.0.1:${port}/games/spaceballs/?capture=1&q=${A.q || 'high'}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  let opened = null;
  for (const j of jobs) {
    const t0 = Date.now(), key = j.ch ? `${j.ch}:${j.scene}` : j.query || 'set=studio';
    if (key !== opened || j.ch || j.fresh) { await p.evaluate(o => window.__CAP__.open(o), { ch: j.ch, scene: j.scene, query: j.ch ? undefined : key }); opened = key; }
    if (j.room) await p.evaluate(async j => { const C = window.__CAP__, G = await import('/tests/spaceballs/gfx/gallery.js'); await G.show(C.g, C.V, j.room, { look: j.look, cast: j.cast, env: j.env }); await C.ready(); }, j);
    if (j.until) await p.evaluate(e => window.__CAP__.until(e), j.until);
    if (j.cam) await p.evaluate(c => window.__CAP__.cam(c), j.cam);
    if (j.pre) await p.evaluate(d => window.__CAP__.skip(d), j.pre);
    if (j.eval) await p.evaluate(e => window.__CAP__.eval(e), j.eval);
    let now = 0; const times = String(j.at ?? 0.3).split(',').map(Number);
    for (const t of times) {
      const r = await p.evaluate(async ([d, bench]) => {
        const C = window.__CAP__, R = C.V.R, info = R.r.info;
        if (d > 0) await C.skip(d);
        await C.step(1 / 30, 1);
        info.autoReset = false; info.reset(); await C.step(1 / 30, 1); const calls = info.render.calls, tris = info.render.triangles; info.autoReset = true;
        let ms = 0;
        if (bench) { const gl = R.gl, px = new Uint8Array(4), s = performance.now(); for (let i = 0; i < 5; i++) { C.V.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } ms = Math.round((performance.now() - s) / 5); }
        return { ...C.info(), calls, tris, ms, progs: info.programs.length };
      }, [t - now, !!A.bench]); now = t;
      const f = `${out}/${j.name}${times.length > 1 ? '-' + t : ''}.jpg`;
      await p.screenshot({ path: f, type: 'jpeg', quality: 88 });
      if (r.errors.length || r.viewErrors) bad++;
      console.log(f, `calls=${r.calls} tris=${r.tris} progs=${r.progs}${r.ms ? ` frame=${r.ms}ms` : ''} ${r.errors.join(';')} ${Date.now() - t0}ms`);
    }
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
