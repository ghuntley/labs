// Shared helpers for the developer tools.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { extname, join, resolve, normalize } from 'node:path';

export const REPO = resolve(import.meta.dirname, '../../..');
export const GAME = join(REPO, 'games/shrek-the-third');
export const STORE = process.env.S3_STORE || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/shrek-the-third';
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const [k, v] = a.slice(2).split(/=(.*)/s); o[k] = v ?? (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true); } else o._.push(a); }
  return o;
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.wav': 'audio/wav', '.wasm': 'application/wasm', '.txt': 'text/plain', '.md': 'text/plain' };
export function serve(port = 0, mounts = {}) {
  const srv = http.createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    let f = null;
    for (const [m, d] of Object.entries(mounts)) if (p.startsWith(m)) f = join(d, p.slice(m.length));
    if (!f) f = p.startsWith('/games/') ? join(REPO, p) : join(REPO, 'srv', p);
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); const st = statSync(f); res.writeHead(200, { 'content-type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' }); createReadStream(f).pipe(res); }
    catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ srv, url: `http://localhost:${srv.address().port}/games/shrek-the-third/`, close: () => { srv.closeAllConnections?.(); srv.close(); } })));
}
export function playwright() {
  for (const d of [process.env.PW_DIR, '/tmp/pw', REPO, ...(process.env.NODE_PATH || '').split(':')].filter(Boolean)) for (const m of ['playwright-core', 'playwright']) try { return createRequire(join(d, 'x.js'))(m); } catch { /* next */ }
  console.error('Installing playwright-core in /tmp/pw…'); execSync('mkdir -p /tmp/pw && cd /tmp/pw && npm init -y >/dev/null && npm i playwright-core >/dev/null 2>&1', { stdio: 'inherit', shell: '/bin/bash' });
  return createRequire('/tmp/pw/x.js')('playwright-core');
}
export async function browser() {
  const { chromium } = playwright();
  const exe = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
  const gl = process.env.S3_GL === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=gl'];
  return chromium.launch({ executablePath: exe, headless: true, args: [...gl, '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--mute-audio'] });
}
export async function page(b, url, o = {}) {
  const [width, height] = (o.size || '1280x720').split('x').map(Number);
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  const p = await ctx.newPage(); p.errors = []; p.setDefaultTimeout(o.timeout || 600000);
  p.on('pageerror', e => { p.errors.push(String(e.stack || e)); console.error('[page]', e.stack || e); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && o.verbose) || (o.verbose && m.type() === 'log')) { if (!/404|Failed to load resource/.test(m.text())) { if (m.type() === 'error') p.errors.push(m.text()); console.error(`[${m.type()}]`, m.text()); } } });
  p.on('response', r => { if (r.status() >= 400 && !/\/sdk\/|realtime|favicon/.test(r.url())) { p.errors.push(`${r.status()} ${r.url()}`); console.error(r.status(), r.url()); } });
  await p.goto(url); return p;
}
