// Serves a checkout and opens the game's capture hook in headless Chromium.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
export async function host() {
const root = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.wasm': 'application/wasm' };
let base = process.env.BASE, srv;
if (!base) {
  srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r)); base = `http://127.0.0.1:${srv.address().port}`;
}
const gl = process.env.GL_ARGS !== undefined ? process.env.GL_ARGS.split(' ').filter(Boolean) : ['--use-gl=angle', '--use-angle=gl-egl'];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...gl] });
const pages = {}; 
const open = async (w, h) => {
  const k = w + 'x' + h; if (pages[k]) return pages[k];
  const p = pages[k] = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { (H.bad++); console.log('PAGEERR', e.message); });
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|GPU stall|GL Driver|Automatic fallback/.test(m.text())) { (H.bad++); console.log('CONSOLE', m.text().slice(0, 1500)); } else if (m.text().startsWith('>')) console.log(m.text()); });
  await p.goto(`${base}/games/neuromancer/?trailer=1&q=${process.env.Q || 'high'}${process.env.QUERY || ''}`);
  await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 180000 });
  await p.addStyleTag({ content: '#pause{display:none}' });
  return p;
};

  const H = { open, bad: 0, close: async () => { await b.close(); srv?.close(); process.exit(H.bad ? 1 : 0); } };
  return H;
}
