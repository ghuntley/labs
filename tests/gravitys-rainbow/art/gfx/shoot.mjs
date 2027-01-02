// Batch capture for the renderer bench. Several jobs share one browser.
//   node shoot.mjs out_dir "set=demo&q=high#a,b" "bench=street#a" ... [--size 960x540] [--steps 16] [--gfx webgpu] [--eval js] [--root dir]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.GR_HOME || '/tmp/gr') + '/x.js')('playwright-core');
const args = process.argv.slice(2), pos = [], O = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) O[args[i].slice(2)] = args[++i]; else pos.push(args[i]);
const [out, ...jobs] = pos, [W, H] = (O.size || '960x540').split('x').map(Number), gfx = O.gfx || 'webgl';
const root = O.root || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = u.startsWith('/tmp/') ? u : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const flags = gfx === 'webgpu' ? (process.env.GPUFLAGS ? process.env.GPUFLAGS.split(' ') : ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist']) : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const exe = [process.env.CHROME_BIN, '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', ...flags] });
let code = 0; fs.mkdirSync(out, { recursive: true });
for (const job of jobs) {
  let [query, list] = job.split('#');
  const Q = new URLSearchParams(query), name = Q.get('name') || Q.get('bench') || Q.get('real') || Q.get('set') || 'x';
  if (!Q.has('scene')) query += '&scene=/tests/gravitys-rainbow/art/gfx/bench.js';
  if (!Q.has('mods')) query += '&mods=';
  const p = await b.newPage({ viewport: { width: W, height: H } }); const seen = new Set();
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => {
    const t = m.text(); if (/favicon|404 \(Not Found\)|GPU stall|ReadPixels/.test(t) || seen.has(t)) return; seen.add(t);
    if (m.type() === 'error') code = 1;
    if (m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE || t.startsWith('[bench]')) console.error(m.type(), t.slice(0, +(process.env.LOGLEN || 2500)));
  });
  p.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.error(r.status(), r.url()); });
  try {
    const t0 = Date.now();
    await p.goto(`http://localhost:${srv.address().port}/tests/gravitys-rainbow/harness/index.html?gfx=${gfx}&${query}`);
    await p.waitForFunction(() => window.H?.ready || window.H?.error, null, { timeout: 300000 });
    const err = await p.evaluate(() => H.error); if (err) throw new Error(err);
    console.log(name, 'loaded', ((Date.now() - t0) / 1000).toFixed(1) + 's');
    if (O.eval) console.log(await p.evaluate(O.eval));
    const shots = list === '-' ? [] : list ? list.split(',') : await p.evaluate(() => Object.keys(H.shots));
    for (const s of shots) {
      const t = Date.now();
      const d = await p.evaluate(async ([s, n]) => { await H.shot(s); H.step(n); return [await H.engine.capture(), H.engine.stats()]; }, [s, +(O.steps || 16)]);
      fs.writeFileSync(path.join(out, `${name}-${s}.jpg`), Buffer.from(d[0].split(',')[1], 'base64'));
      console.log(' ', s, JSON.stringify(d[1]), ((Date.now() - t) / 1000).toFixed(1) + 's');
    }
  } catch (e) { console.error(name, e.message); code = 1; }
  await p.close();
}
await b.close(); srv.close(); process.exit(code);
