// Render fx bench scenarios to PNG, or serve the interactive bench.
//   node tests/the-matrix/fx/shoot.mjs --serve [port]
//   node tests/the-matrix/fx/shoot.mjs [scenario,...|all] [--out /tmp/fxshots] [--q high] [--size 960x540] [--at 0.2,0.5] [--eval js] [--legacy]
// WEBKIT=1 renders in Playwright's WebKit. `--legacy` hides float render targets, OffscreenCanvas and
// createImageBitmap options, as on older phones.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { extname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';

const here = import.meta.dirname, repo = resolve(here, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
export function serve(port = 0) {
  const s = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/bench.html';
    const base = p.startsWith('/games/') ? repo : here, f = resolve(base, '.' + p);
    if (!f.startsWith(base)) return res.writeHead(403).end();
    try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { res.writeHead(404).end(); }
  });
  return new Promise(r => s.listen(port, '127.0.0.1', () => r(s)));
}
// Mesa llvmpipe is several times faster than SwiftShader where it is installed.
export async function launch() {
  const req = createRequire(import.meta.url); let pw;
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
  if (!pw) throw new Error('playwright-core missing: npm i --prefix /tmp/pw playwright-core');
  if (process.env.WEBKIT) return pw.webkit.launch();
  return pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
}

// Runs in the page before anything else: takes away what older mobile browsers lack.
export function legacyDevice() {
  const hide = /color_buffer_float|color_buffer_half_float|float_blend|texture_float_linear|parallel_shader_compile/;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue; const P = C.prototype, get = P.getExtension, all = P.getSupportedExtensions;
    P.getExtension = function (n) { return hide.test(n) ? null : get.call(this, n); };
    P.getSupportedExtensions = function () { return (all.call(this) || []).filter(n => !hide.test(n)); };
  }
  delete window.OffscreenCanvas; window.OffscreenCanvas = undefined;
  const cib = window.createImageBitmap; if (cib) window.createImageBitmap = (b, o) => (o ? Promise.reject(new TypeError('unsupported option')) : cib(b));
}

if (process.argv[1] === import.meta.filename) {
  const A = {}, rest = []; const av = process.argv.slice(2);
  for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else rest.push(av[i]);
  if (A.serve) { const port = +A.serve > 1 ? +A.serve : 8410; await serve(port); console.log(`http://localhost:${port}/`); }
  else {
    const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/fxshots'; mkdirSync(out, { recursive: true });
    const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
    let errs = 0;
    if (A.legacy) await page.addInitScript(legacyDevice);
    page.on('console', m => { if (A.legacy && /EXT_color_buffer_float extension not supported/.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning') { errs++; console.log(`[${m.type()}]`, m.text().slice(0, 1500)); } });
    let up = false; page.on('pageerror', e => { errs++; console.log('[pageerror]', e.stack || e); if (!up) process.exit(1); });
    await page.goto(`http://127.0.0.1:${srv.address().port}/?cap=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
    await page.waitForFunction(() => window.bench?.ready, null, { timeout: 240000 }).catch(e => { console.log('bench failed to start'); process.exit(1); });
    up = true;
    const all = await page.evaluate(() => Object.keys(window.bench.S));
    const list = !rest[0] || rest[0] === 'all' ? all : rest[0].split(',');
    for (const name of list) {
      const t0 = Date.now();
      try {
        let times = await page.evaluate(n => window.bench.play(n), name);
        if (A.eval) await page.evaluate(A.eval);
        if (A.at) times = String(A.at).split(',').map(Number);
        let now = 0;
        for (const t of times) {
          const url = await page.evaluate(([d, fps]) => { window.bench.advance(d, fps); return document.getElementById('c').toDataURL('image/jpeg', 0.9); }, [Math.max(1 / 60, t - now), +(A.fps || 30)]);
          now = t; writeFileSync(join(out, `${name}${times.length > 1 ? '-' + t : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
        }
        console.log(name, Date.now() - t0, 'ms', A.stats ? JSON.stringify(await page.evaluate(() => window.bench.fx.stats())) : '');
      } catch (e) { errs++; console.log('FAIL', name, e.message.slice(0, 800)); }
    }
    await browser.close(); srv.close(); process.exit(errs ? 1 : 0);
  }
}
