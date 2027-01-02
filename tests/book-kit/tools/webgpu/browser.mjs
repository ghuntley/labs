// Shared plumbing for the webgpu tools: a static server for the repo and a Chrome that can run WebGPU.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const REPO = path.resolve(KIT, '../..');
export const HOME = process.env.KIT_HOME || '/tmp/kit';
export const NODE = process.env.KIT_NODE || path.join(HOME, 'node_modules');
export const THREE_DIR = path.join(NODE, 'three');

// The flags tools/shoot.mjs passes for --gfx webgpu. Chrome 159 blocklists Mesa lavapipe as a WebGPU adapter
// (crbug.com/40057808), so these land on SwiftShader for WebGPU and lavapipe for compositing: frames render,
// but the canvas presents white. Readback through impl.capture() works with either set.
export const SHOOT_FLAGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'];
// SwiftShader for both WebGPU and compositing, so the canvas also presents and page screenshots work.
export const GPU_FLAGS = ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'];
export const GL_FLAGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.hdr': 'application/octet-stream' };

export function args(argv = process.argv.slice(2)) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { pos.push(argv[i]); continue; }
    const k = argv[i].slice(2), n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) opt[k] = true; else { opt[k] = n; i++; }
  }
  return { pos, opt, get: (k, d) => opt[k] ?? d };
}

// Serves the repo root, /lib/ (kit library), /three/ (npm three, for probes only) and any extra mounts or inline pages.
export async function serve({ mounts = {}, pages = {} } = {}) {
  const all = { '/lib/': process.env.KIT_LIB || path.join(HOME, 'lib'), '/three/': THREE_DIR, ...mounts };
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/favicon.ico') { s.writeHead(204); s.end(); return; }
    if (pages[u]) { s.writeHead(200, { 'content-type': 'text/html' }); s.end(pages[u]); return; }
    let f = path.join(REPO, u);
    for (const [m, d] of Object.entries(all)) if (u.startsWith(m)) f = path.join(d, u.slice(m.length));
    fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
  }).listen(0);
  await new Promise(r => srv.once('listening', r));
  return { url: `http://localhost:${srv.address().port}`, close: () => { srv.closeAllConnections?.(); srv.close(); } };
}

export async function launch({ gfx = 'webgpu', headless = true, extra = [] } = {}) {
  const { chromium } = createRequire(path.join(NODE, 'x.js'))('playwright-core');
  let flags = gfx === 'webgpu' ? (fs.existsSync('/dev/dri') ? SHOOT_FLAGS : GPU_FLAGS) : gfx === 'shoot' ? SHOOT_FLAGS : GL_FLAGS;
  if (process.env.KIT_CHROME_FLAGS) flags = process.env.KIT_CHROME_FLAGS.split(/\s+/).filter(Boolean);
  return chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', headless, args: ['--no-sandbox', ...flags, ...extra] });
}

// Collects console output and page errors.
export function watch(page, { quiet = false, verbose = !!process.env.VERBOSE } = {}) {
  const log = { errors: [], warnings: [], lines: [] };
  page.on('pageerror', e => { log.errors.push('PAGEERR ' + e.message); if (!quiet) console.error('PAGEERR', e.message); });
  page.on('console', m => {
    const t = m.type(), x = m.text().slice(0, 3000);
    log.lines.push(`${t}: ${x}`);
    if (t === 'error') log.errors.push(x); else if (t === 'warning') log.warnings.push(x);
    if (!quiet && (verbose || t === 'error' || t === 'warning')) console.error(t, x);
  });
  return log;
}

export const saveDataURL = (file, d) => { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64')); };
