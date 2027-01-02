#!/usr/bin/env node
// Runs stock three r188 WebGPU features one by one and reports whether they work and what they cost.
//   node tools/webgpu/probe.mjs [feature,feature] [--size 480x270] [--out /tmp/kit/work/probe] [--gl] [--timeout 180]
// --gl runs the same list on WebGPURenderer with forceWebGL.
import fs from 'node:fs'; import path from 'node:path';
import { args, serve, launch, watch, saveDataURL } from './browser.mjs';

const a = args(), [W, H] = a.get('size', '480x270').split('x').map(Number), out = a.get('out', '/tmp/kit/work/probe'), gl = !!a.opt.gl;
const html = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/tests/book-kit/tools/webgpu/probe-page.js"></script>`;
const srv = await serve({ pages: { '/probe.html': html } });
let b = await launch({ gfx: gl ? 'webgl' : 'webgpu' });
const open = async () => { const p = await b.newPage(); const log = watch(p, { quiet: true }); await p.goto(srv.url + '/probe.html'); await p.waitForFunction(() => window.run, null, { timeout: 60000 }); return { p, log }; };
let { p, log } = await open();
const list = a.pos[0] ? a.pos[0].split(',') : await p.evaluate(() => window.features);
fs.mkdirSync(out, { recursive: true });
const results = [];
for (const name of list) {
  log.errors.length = log.warnings.length = 0;
  let res, timer;
  try {
    res = await Promise.race([p.evaluate(([n, w, h, g]) => window.run(n, w, h, g), [name, W, H, gl]), new Promise((_, rej) => timer = setTimeout(() => rej(new Error('timeout')), +a.get('timeout', 180) * 1000))]);
    saveDataURL(path.join(out, name + '.jpg'), res.png); delete res.png;
    res.errors.push(...log.errors.slice(0, 3)); res.ok = !res.errors.length && res.sd > 1;
  } catch (e) {
    res = { name, ok: false, errors: [String(e.message).slice(0, 600), ...log.errors.slice(0, 2)] };
    await b.close().catch(() => {}); b = await launch({ gfx: gl ? 'webgl' : 'webgpu' }); ({ p, log } = await open());
  } finally { clearTimeout(timer); }
  res.warnings = log.warnings.slice(0, 3).map(w => w.slice(0, 300));
  results.push(res); console.log(JSON.stringify(res));
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
}
await b.close(); srv.close();
