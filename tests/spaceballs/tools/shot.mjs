// Capture stills.
//   node tests/spaceballs/tools/shot.mjs --ch arrival --scene 1 --at 2,6 --out /tmp/s/a
//   node tests/spaceballs/tools/shot.mjs --query "set=bridge&cast=helmet,sandurz" --out /tmp/s/b
// Options: --q high --size 1280x720 --cam x,y,z,ax,ay,az,fov | --cam '{json}' --eval 'js' --until 'expr' --hud --png
import './fresh.mjs';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/shot';
mkdirSync(dirname(out), { recursive: true });
const srv = await serve(0), port = srv.address().port, b = await launch();
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) { if (m.type() === 'error') bad++; console.log(m.type().toUpperCase(), m.text().slice(0, 600)); } });
  await p.goto(`http://127.0.0.1:${port}/games/spaceballs/?capture=1&q=${A.q || 'high'}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  const jobs = A.batch ? JSON.parse((await import('node:fs')).readFileSync(A.batch, 'utf8')) : [{ ch: A.ch, scene: +A.scene || 0, query: A.query, at: A.at, cam: A.cam, eval: A.eval, until: A.until, hud: !!A.hud, out }];
  for (const j of jobs) {
    const t0 = Date.now();
    const info = await p.evaluate(o => window.__CAP__.open(o), { ch: j.ch, scene: j.scene, query: j.query, hud: j.hud });
    if (j.until) await p.evaluate(e => window.__CAP__.until(e), j.until);
    if (j.eval) await p.evaluate(e => window.__CAP__.eval(e), j.eval);
    if (j.cam) await p.evaluate(c => window.__CAP__.cam(c), typeof j.cam !== 'string' ? j.cam : j.cam[0] === '{' ? JSON.parse(j.cam) : j.cam.split(',').map(Number));
    let now = 0; const times = String(j.at ?? 0.5).split(',').map(Number);
    for (const t of times) {
      const r = await p.evaluate(async d => { const C = window.__CAP__; if (d > 0) await C.skip(d); await C.step(1 / 30, 2); return C.info(); }, t - now); now = t;
      const f = `${j.out || out}${times.length > 1 ? '-' + t : ''}.${A.png ? 'png' : 'jpg'}`;
      await p.screenshot({ path: f, ...(A.png ? {} : { type: 'jpeg', quality: 88 }) });
      console.log(f, JSON.stringify(r), `${Date.now() - t0}ms`);
    }
    if (A.list) console.log(info.scenes.join(' '));
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
