// A static server for a checkout and a headless Chrome, for the tools in this folder.
// Needs playwright-core in $KIT_NODE or /tmp/kit/node_modules (sh tests/book-kit/tools/setup.sh).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { HERE, REPO } from './lib.mjs';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain' };

// Serves <root> and mounts this folder at /__studio/game/, so a baseline checkout needs no changes.
// `mounts` maps further URL prefixes to folders.
export async function serve(root = REPO, mounts = {}) {
  const srv = http.createServer((q, s) => {
    let u = decodeURIComponent(q.url.split('?')[0]);
    if (u.endsWith('/')) u += 'index.html';
    let f = u.startsWith('/__studio/game/') ? path.join(HERE, u.slice(15)) : path.join(root, u);
    for (const m in mounts) if (u.startsWith(m)) f = path.join(mounts[m], u.slice(m.length));
    fs.readFile(f, (e, b) => {
      if (e) { s.writeHead(404); s.end(); return; }
      s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b);
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.closeAllConnections(); srv.close(); } };
}

export async function launch(gfx = 'webgl') {
  const mods = process.env.KIT_NODE || '/tmp/kit/node_modules';
  if (!fs.existsSync(path.join(mods, 'playwright-core'))) execFileSync('npm', ['i', '--silent', '--prefix', path.dirname(mods), 'playwright-core'], { stdio: 'inherit' });
  const { chromium } = createRequire(path.join(mods, 'x.js'))('playwright-core');
  // Without a GPU: Mesa llvmpipe for WebGL, which is several times faster than SwiftShader, and SwiftShader for WebGPU.
  const soft = process.platform === 'linux' && !fs.existsSync('/dev/dri');
  const flags = gfx === 'webgpu' ? (soft ? ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'])
    : soft ? ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist'];
  return chromium.launch({ executablePath: process.env.CHROME_BIN || process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu-watchdog', ...flags] });
}
