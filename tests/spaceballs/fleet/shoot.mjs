// Quick multi-angle captures for reviewing models and sets.
//   node tests/spaceballs/fleet/shoot.mjs jobs.json [--q high] [--size 960x540]
// jobs: [{ query | ch, scene, out, eval, until, cams: { name: [x,y,z,ax,ay,az,fov] | 'shotName' | { cam, eval, until, wait } }, wait }]
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const [w, h] = opt('size', '960x540').split('x').map(Number);
const jobs = JSON.parse(av[0].startsWith('[') ? av[0] : readFileSync(av[0], 'utf8'));
const srv = await serve(0), b = await launch();
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { const t = m.text(); if (m.type() === 'error') { bad++; console.log('ERROR', t.slice(0, 3000)); } else if (m.type() === 'warning' && !/GPU stall|WebGL|Automatic fallback/.test(t)) console.log('WARN', t.slice(0, 400)); else if (t.startsWith('>')) console.log(t); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${opt('q', 'high')}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  for (const j of jobs) {
    const t0 = Date.now();
    mkdirSync(dirname(j.out + 'x'), { recursive: true });
    await p.evaluate(o => window.__CAP__.open(o), { query: j.query, ch: j.ch, scene: j.scene });
    const settle = () => p.evaluate(async () => { const C = window.__CAP__; for (let i = 0; i < 400; i++) { C.V.sync(0); if ([...C.g.props.values()].every(q => !(q.model || q.shape || q.o.build || q.o.item) || C.V.objs.get(q)?.inner) || i > 200) break; await new Promise(r => setTimeout(r, 50)); } await C.ready(); });
    await settle();
    if (j.eval) { const r = await p.evaluate(e => window.__CAP__.eval(e), j.eval); if (r !== undefined) console.log(JSON.stringify(r)); await settle(); }
    const until = async e => { if (e && await p.evaluate(e => window.__CAP__.until(e), e) >= 120) console.log('TIMEOUT', e); };
    await until(j.until);
    await p.evaluate(s => window.__CAP__.skip(s), j.wait ?? 0.3);
    for (const [name, c0] of Object.entries(j.cams || { '': null })) {
      const c = c0 && !Array.isArray(c0) && typeof c0 === 'object' ? c0 : { cam: c0 };
      if (c.eval) { const r = await p.evaluate(e => window.__CAP__.eval(e), c.eval); if (r !== undefined) console.log(JSON.stringify(r)); await settle(); }
      await until(c.until);
      if (typeof c.cam === 'string') await p.evaluate(s => { window.__CAP__.cam(null); window.__CAP__.g.cam.shot(s); }, c.cam);
      else await p.evaluate(a => window.__CAP__.cam(a || null), c.cam);
      const info = await p.evaluate(async s => {
        const C = window.__CAP__; if (s) await C.skip(s); C.V.cuts = -1;
        const i = C.V.R.r.info; await C.step(1 / 30, 1); i.autoReset = false; i.reset(); await C.step(1 / 30, 1);
        const o = { errors: C.g.errors.map(String), viewErrors: C.V.errors || 0, calls: i.render.calls, ktris: Math.round(i.render.triangles / 1000) }; i.autoReset = true; return o;
      }, c.wait || 0);
      const f = `${j.out}${name ? '-' + name : ''}.jpg`;
      await p.screenshot({ path: f, type: 'jpeg', quality: 88 });
      if (info.errors.length || info.viewErrors) { bad++; console.log('ERRORS', f, JSON.stringify(info)); }
      console.log(f, `${Date.now() - t0}ms`, j.stats ? JSON.stringify(info) : '');
    }
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
