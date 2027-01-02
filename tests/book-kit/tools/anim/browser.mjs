// Serves the repo and /lib/ and opens a page in headless Chrome.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
const { chromium } = req('playwright-core');
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

export async function open({ width = 1280, height = 720, verbose = !!process.env.VERBOSE } = {}) {
  const lib = process.env.KIT_LIB || '/tmp/kit/lib';
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    let f = u.startsWith('/lib/') ? path.join(lib, u.slice(5)) : path.join(root, u);
    if (u.endsWith('/')) f = path.join(f, 'index.html');
    if (u === '/blank.html') { s.writeHead(200, { 'content-type': MIME['.html'] }); s.end('<!doctype html><link rel="icon" href="data:,"><title>blank</title>'); return; }
    // host games share the kit's three.js inside the harness, so both can be drawn together
    if (u === '/games/skyspine/vendor/three.module.min.js') { s.writeHead(200, { 'content-type': MIME['.js'] }); s.end("export * from '/tests/book-kit/runtime/three.gl.js';"); return; }
    fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
  }).listen(0);
  await new Promise(r => srv.once('listening', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error('PAGEERR', e.stack || e.message); });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || verbose) console.error(m.type(), m.text().slice(0, 1500)); });
  const base = `http://localhost:${srv.address().port}`;
  return {
    page, base, errors,
    async harness(scene, query = '', tier = 'high') {
      await page.goto(`${base}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(scene)}&tier=${tier}&gfx=webgl&${query}`);
      await page.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 180000 });
      const err = await page.evaluate(() => window.KIT.error); if (err) throw new Error(err);
    },
    async close() { await browser.close(); srv.close(); },
  };
}
export const unb64 = d => Buffer.from(d.split(',')[1], 'base64');
export function args(argv = process.argv.slice(2)) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; } else pos.push(argv[i]); }
  return { pos, opt };
}
