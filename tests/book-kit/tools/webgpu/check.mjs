#!/usr/bin/env node
// Builds and draws every gpu material family of a module and reports errors.
//   node tools/webgpu/check.mjs [module] [--family a,b] [--params '{"color":[1,0,0]}'] [--tiers low,high] [--bake] [--out shot.jpg]
// Without a module it checks the built-in families. Exit code 1 when a family fails.
import fs from 'node:fs'; import path from 'node:path';
import { KIT, args, serve, launch, saveDataURL } from './browser.mjs';
import { openHarness, grab } from './shoot.mjs';

const a = args(), mod = a.pos[0], q = new URLSearchParams({ gpuKeep: '' });
if (mod && mod !== 'webgpu') {
  const has = [['index', 'index.js'], ['gpu', 'gpu/index.js']].filter(([, f]) => fs.existsSync(path.join(KIT, 'runtime', mod, f))).map(([k]) => k);
  if (!has.length) { console.error(`no runtime/${mod}/index.js or runtime/${mod}/gpu/index.js`); process.exit(1); }
  q.set('module', mod); q.set('has', has.join(','));
}
if (a.opt.family) q.set('family', a.opt.family);
if (a.opt.params) q.set('params', a.opt.params);
if (a.opt.bake) q.set('bake', '');
const srv = await serve(), b = await launch(); let bad = 0;
try {
  for (const tier of String(a.get('tiers', 'low,high')).split(',')) {
    const { p, log } = await openHarness(b, srv, { scene: './webgpu-materials.js', tier, W: 480, H: 270, query: q.toString(), quiet: true });
    const info = await p.evaluate(() => ({ backend: KIT.engine.backend, module: KIT.demo.module }));
    if (info.backend !== 'gpu') throw new Error('gpu backend did not start');
    const res = await p.evaluate(() => KIT.demo.check());
    if (info.module && !info.module.ready) console.log(`${mod}: runtime/${mod}/index.js does not export gpuReady = true, so auto stays on gl`);
    if (!Object.keys(res).length) { console.log(`${tier}: ${mod} registered no gpu families`); bad++; }
    for (const [n, r] of Object.entries(res)) { console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${tier} ${n}`); if (!r.ok) { bad++; console.log('     ' + r.error.split('\n').slice(0, 25).join('\n     ')); } }
    for (const e of log.errors.filter(e => e.startsWith('PAGEERR'))) { bad++; console.log(e); }
    if (a.opt.out) { const f = a.opt.out.replace(/(\.\w+)$/, `-${tier}$1`); saveDataURL(f, (await grab(p, null, 1, 4)).d); console.log(f); }
    await p.close();
  }
} catch (e) { console.error(e.message); bad++; } finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
