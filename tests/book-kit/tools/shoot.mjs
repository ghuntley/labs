#!/usr/bin/env node
// Captures harness stills.
//   node tools/shoot.mjs <scene.js relative to harness/> <out.jpg|outdir> [--tier high] [--gfx webgl|webgpu] [--size 1280x720]
//        [--shots a,b] [--steps 2] [--settle n] [--query k=v] [--stats] [--eval js] [--timeout 300]
// Needs playwright-core in $KIT_NODE (default /tmp/kit/node_modules); tools/setup.sh installs it.
// Importable: const s = await open({ scene, tier, size }); await s.shot(name, file); await s.close();
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

export async function serve(mounts = {}) {
  mounts = { '/lib/': process.env.KIT_LIB || '/tmp/kit/lib', ...mounts };
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u);
    for (const [m, d] of Object.entries(mounts)) if (u.startsWith(m)) f = path.join(d, u.slice(m.length));
    if (u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
  }).listen(0);
  await new Promise(r => srv.once('listening', r));
  return { url: `http://localhost:${srv.address().port}`, close: () => srv.close() };
}
export function launch(gfx = 'webgl') {
  const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
  const { chromium } = req('playwright-core');
  const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
  return chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...flags] });
}

export async function open({ scene = './demo.js', tier = 'high', gfx = 'webgl', size = '1280x720', query = '', timeout = 300, browser, server, quiet } = {}) {
  const [W, H] = String(size).split('x').map(Number);
  const srv = server || await serve(), b = browser || await launch(gfx), errors = [];
  const close = async () => { await p.close().catch(() => {}); if (!browser) await b.close(); if (!server) srv.close(); };
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const seen = new Set();
  p.on('pageerror', e => { errors.push(e.message); console.error('PAGEERR', e.message); });
  p.on('console', m => {
    const t = m.type(), x = m.text();
    if (t === 'error' && /Shader Error|VALIDATE_STATUS/.test(x)) errors.push(x);
    if ((t === 'error' || t === 'warning' || process.env.VERBOSE) && !quiet && !seen.has(x)) { seen.add(x); if (seen.size < 40) console.error(t, x.slice(0, 3000)); }
  });
  try {
    await p.goto(`${srv.url}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(scene)}&tier=${tier}&gfx=${gfx}&${query}`);
    await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: timeout * 1000 });
    const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  } catch (e) { await close(); throw e; }
  return {
    page: p, errors, close, eval: (f, a) => p.evaluate(f, a),
    async shot(name, file, { steps = 2, settle } = {}) {
      const type = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
      const d = await p.evaluate(async ([s, n, type, settle]) => { if (s) await KIT.shot(s); KIT.step(n); return KIT.capture(type, settle === undefined ? {} : { settle }); }, [name, steps, type, settle]);
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64'));
      return file;
    },
    stats: () => p.evaluate(() => (KIT.engine.stats ? KIT.engine.stats() : KIT.engine.impl.stats?.())),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
  const [scene, out] = args; let code = 0, s;
  try {
    s = await open({ scene, tier: opt('tier', 'high'), gfx: opt('gfx', 'webgl'), size: opt('size', '1280x720'), query: opt('query', ''), timeout: +opt('timeout', 300) });
    console.log('backend', await s.eval(() => window.KIT.engine.backend));
    if (opt('eval')) console.log(JSON.stringify(await s.page.evaluate(opt('eval'))));
    const shots = opt('shots', '').split(',').filter(Boolean), ext = opt('ext', 'jpg');
    for (const n of shots.length ? shots : [null]) {
      await s.shot(n, n ? path.join(out, `${n}.${ext}`) : out, { steps: +opt('steps', 2), settle: opt('settle') === undefined ? undefined : +opt('settle') });
      if (args.includes('--stats')) console.log(n || 'stats', JSON.stringify(await s.stats()));
    }
  } catch (e) { console.error(e.message); code = 1; } finally { if (s?.errors.length) code = 1; await s?.close(); }
  process.exit(code);
}
