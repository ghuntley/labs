#!/usr/bin/env node
// Captures harness stills.  node tools/shoot.mjs <scene.js relative to harness/> <out.jpg|outdir> [--tier high] [--gfx webgl|webgpu] [--size 1280x720] [--shots a,b] [--steps 10] [--query k=v]
// Needs playwright-core in $KIT_NODE (default /tmp/kit/node_modules); tools/setup.sh installs it.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
const { chromium } = req('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [scene, out] = args; const [W, H] = opt('size', '1280x720').split('x').map(Number); const gfx = opt('gfx', 'webgl');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const mounts = { '/lib/': process.env.KIT_LIB || '/tmp/kit/lib' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u);
  for (const [m, d] of Object.entries(mounts)) if (u.startsWith(m)) f = path.join(d, u.slice(m.length));
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...flags] });
let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE) console.error(m.type(), m.text().slice(0, 2000)); });
  await p.goto(`http://localhost:${srv.address().port}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(scene)}&tier=${opt('tier', 'high')}&gfx=${gfx}&${opt('query', '')}`);
  await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 300000 });
  const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  console.log('backend', await p.evaluate(() => window.KIT.engine.backend));
  const shots = opt('shots', '').split(',').filter(Boolean);
  if (shots.length) fs.mkdirSync(out, { recursive: true });
  for (const s of shots.length ? shots : [null]) {
    const d = await p.evaluate(async ([s, n]) => { if (s) await KIT.shot(s); KIT.step(n); return KIT.capture(); }, [s, +opt('steps', 2)]);
    fs.writeFileSync(s ? path.join(out, s + '.jpg') : out, Buffer.from(d.split(',')[1], 'base64'));
  }
} catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
process.exit(code);
