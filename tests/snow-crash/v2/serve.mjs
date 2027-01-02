// A static server and a headless Chrome for the save check.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain',
  '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

// mounts: { '/prefix/': dir }
export async function serve(root, mounts = {}, port = 0) {
  const handler = (q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    let f = path.join(root, u);
    for (const [m, d] of Object.entries(mounts)) if (u.startsWith(m)) f = path.join(d, u.slice(m.length));
    if (u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => {
      if (e) { s.writeHead(404); s.end(); return; }
      s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b);
    });
  };
  const listen = p => new Promise((ok, no) => { const srv = http.createServer(handler); srv.once('error', no); srv.listen(p, '127.0.0.1', () => ok(srv)); });
  const srv = await listen(port).catch(e => (port ? listen(0) : Promise.reject(e)));
  return { url: `http://127.0.0.1:${srv.address().port}`, mounts, close: () => { srv.closeAllConnections?.(); srv.close(); } };
}

export function playwright() {
  const home = process.env.KIT_HOME || '/tmp/kit';
  const find = () => {
    for (const base of [process.env.KIT_NODE, path.join(home, 'node_modules'), process.env.NODE_PATH, import.meta.dirname].filter(Boolean)) {
      try { return createRequire(path.join(base, 'x.js'))('playwright-core'); } catch { /* next */ }
    }
    return null;
  };
  let pw = find();
  if (!pw) {
    console.error(`installing capture tools in ${home}`);
    fs.mkdirSync(home, { recursive: true });
    const setup = path.resolve(import.meta.dirname, '../../book-kit/tools/setup.sh');
    if (fs.existsSync(setup)) try { execFileSync('sh', [setup], { stdio: 'ignore' }); } catch { /* only playwright is needed here */ }
    if (!find()) execFileSync('npm', ['i', '--silent', '--prefix', home, 'playwright-core', 'three@0.188.0', 'meshoptimizer', 'esbuild'], { stdio: 'inherit' });
    pw = find();
  }
  if (!pw) throw new Error('playwright-core not found: run sh tests/book-kit/tools/setup.sh');
  return pw;
}

function options(gfx) {
  // Without a GPU, SwiftShader draws and composites WebGPU so that page screenshots show the canvas too.
  const gpu = fs.existsSync('/dev/dri') ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist']
    : ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'];
  const flags = process.env.KIT_CHROME_FLAGS ? process.env.KIT_CHROME_FLAGS.split(/\s+/).filter(Boolean) : gfx === 'webgpu' ? gpu
    : (process.env.SC_GL || '--ignore-gpu-blocklist --use-gl=angle --use-angle=gl-egl --enable-unsafe-swiftshader').split(' ');
  const exe = [process.env.CHROME_BIN, process.env.CHROME, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => f && fs.existsSync(f));
  return { executablePath: exe, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...flags] };
}

export const launch = (gfx = 'webgl') => playwright().chromium.launch(options(gfx));
