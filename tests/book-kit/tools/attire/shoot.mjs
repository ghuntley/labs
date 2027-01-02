#!/usr/bin/env node
// Renders a batch of attire review shots in one browser session.
//   node tools/attire/shoot.mjs <out dir> [--tier high] [--size 640x800] <spec> ...
// spec: "name:body=m,wear=casual_jacket,hair=crop@front,back.walk,close"
//   or  @file.json  with [{ name, spec:{...}, shots:[...] }]
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
const { chromium } = req('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const tier = opt('tier', 'high'), [W, H] = opt('size', '640x800').split('x').map(Number), gfx = opt('gfx', 'webgl'), evalJs = opt('eval', ''), query = opt('query', ''), settle = opt('settle', '');
const [out, ...specs] = args;
const jobs = specs.flatMap(s => {
  if (s.startsWith('@')) return JSON.parse(fs.readFileSync(s.slice(1), 'utf8'));
  const m = s.match(/^(?:([\w-]+):)?([^@]*)@?(.*)$/); const spec = Object.fromEntries((m[2] || '').split(',').filter(Boolean).map(kv => kv.split('=')));
  return [{ name: m[1] || spec.wear || spec.hair || 'shot', spec, shots: (m[3] || 'q3').split(',') }];
});
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm' };
const lib = process.env.KIT_LIB || '/tmp/kit/lib';
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/lib/') ? path.join(lib, u.slice(5)) : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...flags] });
let code = 0;
fs.mkdirSync(out, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const seen = new Set();
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => { const t = m.text(); if (/Shader Error|VALIDATE_STATUS/.test(t)) code = 1; if ((m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE) && !seen.has(t) && !/404/.test(t)) { seen.add(t); console.error(m.type(), t.slice(0, 3000)); } });
  await p.goto(`http://localhost:${srv.address().port}/tests/book-kit/harness/index.html?fixed&scene=./attire.js&tier=${tier}&gfx=${gfx}&${query}`);
  await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 300000 });
  const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  const stats = {};
  for (const j of jobs) for (const s of j.shots) {
    const t0 = Date.now();
    const r = await p.evaluate(async ([spec, s, ev, settle]) => {
      await KIT.demo.show(spec, s); if (ev) await (0, eval)(`(async()=>{${ev}})()`);
      KIT.engine.render(0); const img = await KIT.capture('image/jpeg', settle ? { settle: +settle } : {}); return [img, KIT.demo.stats()];
    }, [j.spec, s, evalJs, settle]);
    fs.writeFileSync(path.join(out, `${j.name}_${s}.jpg`), Buffer.from(r[0].split(',')[1], 'base64'));
    stats[j.name] = r[1];
    if (process.env.VERBOSE) console.log(j.name, s, Date.now() - t0, 'ms');
  }
  fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify(stats, null, 1));
} catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
process.exit(code);
