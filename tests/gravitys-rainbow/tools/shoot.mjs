// Captures stills from the harness (or any page of the repo).
//   node tests/gravitys-rainbow/tools/shoot.mjs "set=roof&q=high" out_dir [--shots a,b] [--size 1280x720] [--steps 12] [--gfx webgpu] [--eval "js"]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.GR_HOME || '/tmp/gr') + '/x.js')('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [query, out] = args, [W, H] = opt('size', '1280x720').split('x').map(Number), gfx = opt('gfx', 'webgl');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = u.startsWith('/tmp/') ? u : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const exe = [process.env.CHROME_BIN, '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', ...flags] });
let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => { const t = m.text(); if (/favicon|404/.test(t) && !process.env.VERBOSE) return; if (m.type() === 'error' || process.env.VERBOSE || (m.type() === 'warning' && !/GPU stall|ReadPixels/.test(t))) console.error(m.type(), t.slice(0, 3000)); });
  p.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.error(r.status(), r.url()); });
  await p.goto(`http://localhost:${srv.address().port}/tests/gravitys-rainbow/harness/index.html?gfx=${gfx}&${query}`);
  await p.waitForFunction(() => window.H?.ready || window.H?.error, null, { timeout: 600000 });
  const err = await p.evaluate(() => H.error); if (err) throw new Error(err);
  if (opt('eval')) console.log(await p.evaluate(opt('eval')));
  const shots = opt('shots') ? opt('shots').split(',') : await p.evaluate(() => Object.keys(H.shots));
  fs.mkdirSync(out, { recursive: true });
  for (const s of shots) {
    const t = Date.now();
    const d = await p.evaluate(async ([s, n]) => { await H.shot(s); H.step(n); return [await H.engine.capture(), H.engine.stats()]; }, [s, +opt('steps', 12)]);
    fs.writeFileSync(path.join(out, s + '.jpg'), Buffer.from(d[0].split(',')[1], 'base64'));
    console.log(s, JSON.stringify(d[1]), ((Date.now() - t) / 1000).toFixed(1) + 's');
  }
} catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
process.exit(code);
