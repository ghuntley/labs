#!/usr/bin/env node
// Captures many harness shots in one browser session.
//   node tools/cast/shoot.mjs <outdir> [--scene ./cast.js] [--query k=v] [--size 800x800] [--tier high] [--mount /lib/=/dir] name=shot ...
// A shot without "name@" is saved under its own text. --eval '<js>' prints a result after loading.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
const { chromium } = req('playwright-core');
const args = process.argv.slice(2), o = {}, shots = [], mounts = { '/lib/': process.env.KIT_LIB || '/tmp/kit/lib' };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--mount') { const [k, v] = args[++i].split('='); mounts[k] = v; }
  else if (args[i].startsWith('--')) o[args[i].slice(2)] = args[++i]; else shots.push(args[i]);
}
const out = shots.shift(), [W, H] = (o.size || '800x800').split('x').map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const pre = Object.keys(mounts).sort((a, b) => b.length - a.length);
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u);
  for (const m of pre) if (u.startsWith(m)) { f = path.join(mounts[m], u.slice(m.length)); break; }
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'] });
let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  const seen = new Set();
  p.on('console', m => { const t = m.text(); if (/Shader Error|VALIDATE_STATUS/.test(t)) code = 1; if ((m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE) && !seen.has(t) && seen.add(t).size < 30) console.error(m.type(), t.slice(0, 4000)); });
  await p.goto(`http://localhost:${srv.address().port}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(o.scene || './cast.js')}&tier=${o.tier || 'high'}&gfx=webgl&${o.query || ''}`);
  await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 300000 });
  const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  fs.mkdirSync(out, { recursive: true });
  for (const s of shots.length ? shots : ['']) {
    const at = s.indexOf('@'), name = at > 0 ? s.slice(0, at) : (s.replace(/[^\w.-]+/g, '_') || 'shot'), spec = at > 0 ? s.slice(at + 1) : s;
    const t = Date.now();
    const d = await p.evaluate(async ([s, n, k]) => { await KIT.shot(s); KIT.step(n); return KIT.capture('image/jpeg', k === undefined ? {} : { settle: k }); }, [spec, +(o.steps || 1), o.settle === undefined ? undefined : +o.settle]);
    fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(d.split(',')[1], 'base64'));
    if (process.env.VERBOSE) console.log(name, Date.now() - t, 'ms');
  }
  if (o.eval) console.log(JSON.stringify(await p.evaluate(o.eval)));
} catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
process.exit(code);
