// Measure what a frame costs on each quality tier, split into scene, post chain and effects.
//   node tests/spaceballs/gfx/cost.mjs [--q min,low,medium,high] [--size 1280x720] [--out /tmp/cost] [--frames 8]
import '../tools/fresh.mjs';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from './browser.mjs';

const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/cost', N = +A.frames || 8;
mkdirSync(out, { recursive: true });

// A burst of effects in front of the camera, the same everywhere.
const FX = `const C = g.cam, d = Math.hypot(C.at.x - C.pos.x, C.at.y - C.pos.y, C.at.z - C.pos.z) || 1, k = Math.max(0.5, d / 8);
  const at = (o = 0) => ({ x: C.at.x + o * k, y: C.at.y, z: C.at.z });
  g.emitter('fire', at(1), { scale: k }); g.emitter('smoke', at(-1), { scale: k }); g.emitter('sparks', at(0.5), { scale: k, steady: true }); g.emitter('schwartzGold', at(-2), { to: at(2), scale: k });
  g.fx('explode', { at: at(0), scale: k }); g.fx('confetti', { at: at(0), scale: k }); g.fx('debris', { at: at(0), scale: k });`;
const JOBS = [
  { name: 'bridge', ch: 'arrival', scene: 3, at: 3 },
  { name: 'hall', query: 'set=innerhall&cast=starr,barf' },
  { name: 'desert', ch: 'crash', scene: 2, at: 4 },
  { name: 'space', query: 'model=eagle5' },
  { name: 'hangar', room: 'hangar', cam: [5, 3.2, -9, -1, 1.8, 6, 62] },
];

const srv = await serve(0), b = await launch();
let bad = 0; const rows = [];
try {
  for (const q of (A.q || 'min,low,medium,high').split(',')) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
    p.on('console', m => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 800)); } });
    await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${q}`);
    await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
    for (const j of JOBS) {
      const t0 = Date.now();
      await p.evaluate(o => window.__CAP__.open(o), { ch: j.ch, scene: j.scene, query: j.room ? 'set=studio' : j.query });
      if (j.room) await p.evaluate(async j => { const C = window.__CAP__, G = await import('/tests/spaceballs/gfx/gallery.js'); await G.show(C.g, C.V, j.room); C.cam(j.cam); await C.ready(); }, j);
      const load = Date.now() - t0;
      await p.evaluate(d => window.__CAP__.skip(d), j.at || 0.5);
      const r = await p.evaluate(async ([N, FX]) => {
        const C = window.__CAP__, V = C.V, R = V.R, gl = R.gl, px = new Uint8Array(4), info = R.r.info;
        const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const time = fn => { fn(); sync(); const l = []; for (let i = 0; i < N; i++) { const s = performance.now(); fn(); sync(); l.push(performance.now() - s); } return l.sort((a, b) => a - b)[N >> 1]; };
        const count = () => { info.autoReset = false; info.reset(); V.render(0); const c = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true; return c; };
        const base = count(), frame = time(() => R.render(0, V.focus)), post = time(() => R.post.render(R.cam));
        await C.eval(FX); await C.skip(0.3);
        const more = count(); let cpu = 0;
        const withFx = time(() => { const s = performance.now(); V.fx.update(1 / 240, C.g); cpu += (performance.now() - s) / (N + 1); R.render(0, V.focus); });
        return { px: `${R.w}x${R.h}`, ...base, frame, post, fx: Math.max(0, withFx - frame), cpu, fxCalls: more.calls - base.calls, progs: info.programs.length };
      }, [N, FX]);
      await p.screenshot({ path: `${out}/${j.name}-${q}.jpg`, type: 'jpeg', quality: 85 });
      rows.push({ q, scene: j.name, load, ...r });
      console.log(`${q.padEnd(6)} ${j.name.padEnd(7)} ${r.px.padEnd(9)} calls ${String(r.calls).padStart(4)}  ktris ${String(Math.round(r.tris / 1000)).padStart(4)}  frame ${r.frame.toFixed(0).padStart(5)}ms  post ${r.post.toFixed(0).padStart(4)}ms  fx +${r.fx.toFixed(0)}ms +${r.fxCalls} calls cpu ${r.cpu.toFixed(2)}ms  load ${load}ms`);
    }
    await p.close();
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
