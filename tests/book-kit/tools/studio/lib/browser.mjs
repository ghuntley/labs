// Finds or installs playwright-core and launches Chrome for software GL or WebGPU.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { KIT, HOME, WORK, exists, log, sh, fail, mkdir } from './util.mjs';

let pw;
export function playwright() {
  if (pw) return pw;
  const req = createRequire(path.join(HOME, 'x.js'));
  const cands = [process.env.PW, process.env.KIT_NODE && path.join(process.env.KIT_NODE, 'playwright-core'), path.join(KIT, 'node_modules/playwright-core'),
    'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core', path.join(process.cwd(), 'node_modules/playwright-core')].filter(Boolean);
  const tryAll = () => { for (const c of cands) { try { return req(c); } catch {} } return null; };
  pw = tryAll();
  if (!pw) {
    log(`installing playwright-core into ${KIT}`);
    mkdir(KIT);
    try { execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', '--prefix', KIT, 'playwright-core'], { stdio: ['ignore', 'ignore', 'inherit'] }); } catch (e) { fail(`could not install playwright-core: ${e.message}`); }
    pw = tryAll();
    if (!pw) fail('playwright-core is missing');
  }
  return pw;
}

export function chromePath() {
  for (const c of [process.env.CHROME_BIN, process.env.STUDIO_CHROME, process.env.CHROME, '/usr/local/bin/google-chrome']) if (c && exists(c)) return c;
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) { const p = sh('sh', ['-c', `command -v ${c}`]); if (p) return p; }
  return undefined; // let playwright use its own build
}

const mesaGL = () => ['/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0', '/usr/lib/aarch64-linux-gnu/libEGL_mesa.so.0', '/usr/lib64/libEGL_mesa.so.0'].some(exists);
// Same flags as tools/webgpu/browser.mjs: SwiftShader for WebGPU and compositing, so the canvas presents.
export const GPU_FLAGS = ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'];
let gpuFlags = GPU_FLAGS;
// Follow the webgpu module's own choice when the checkout carries it.
export async function adoptGpuFlags(root) {
  const f = root && path.join(root, 'tests/book-kit/tools/webgpu/browser.mjs');
  if (f && exists(f)) try { const m = await import(f); if (Array.isArray(m.GPU_FLAGS)) gpuFlags = m.GPU_FLAGS; } catch {}
}

export function glFlags(gfx = 'webgl', gl = process.env.STUDIO_GL) {
  if (gfx === 'webgpu' || gfx === 'gpu') {
    if (process.env.KIT_CHROME_FLAGS) return process.env.KIT_CHROME_FLAGS.split(/\s+/).filter(Boolean);
    return exists('/dev/dri') || process.platform !== 'linux' ? ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] : gpuFlags;
  }
  if (gl === 'swiftshader' || (!gl && process.platform === 'linux' && !mesaGL())) return ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  if (gl === 'native' || process.platform !== 'linux') return ['--ignore-gpu-blocklist'];
  // Mesa llvmpipe is several times faster than SwiftShader.
  return ['--ignore-gpu-blocklist', '--use-gl=angle', `--use-angle=${gl || 'gl-egl'}`, '--enable-unsafe-swiftshader'];
}

const BASE = ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-color-profile=srgb',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-gpu-watchdog', '--disable-hang-monitor'];
const extraArgs = () => (process.env.STUDIO_CHROME_ARGS || '').split(' ').filter(Boolean);

export async function launch({ gfx = 'webgl', gl, args = [], env, plain } = {}) {
  const { chromium } = playwright();
  return chromium.launch({ executablePath: chromePath(), headless: true, timeout: 120000, args: [...BASE, ...(plain ? [] : glFlags(gfx, gl)), ...args, ...extraArgs()], env: env ? { ...process.env, ...env } : undefined });
}

// A browser on a reusable profile, so Chrome's compiled-shader cache survives between runs.
// That cuts the first frame of a scene by half or more. Each page gets its own origin and
// emulated viewport; storage is wiped before use.

function claimProfile(kind) {
  const base = mkdir(path.join(WORK, 'profiles'));
  for (let i = 0; i < 8; i++) {
    const dir = path.join(base, `${kind}-${i}`), lock = dir + '.lock';
    try { const pid = +fs.readFileSync(lock, 'utf8'); let alive = false; try { process.kill(pid, 0); alive = true; } catch {} if (alive) continue; fs.rmSync(lock, { force: true }); } catch {}
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch { continue; }
    // Seed a new slot from the first so it starts warm.
    const first = path.join(base, `${kind}-0`, 'Default');
    if (i && !exists(dir) && exists(first)) for (const d of ['GPUCache', 'DawnWebGPUCache', 'DawnGraphiteCache']) if (exists(path.join(first, d))) try { fs.cpSync(path.join(first, d), path.join(dir, 'Default', d), { recursive: true }); } catch {}
    return { dir, release: () => fs.rmSync(lock, { force: true }) };
  }
  return null;
}

export async function launchCached({ gfx = 'webgl', gl, args = [], env } = {}) {
  if (process.env.STUDIO_NO_CACHE) return null;
  const { chromium } = playwright();
  const slot = claimProfile(gfx === 'webgpu' ? 'gpu' : gl || 'gl');
  if (!slot) return null;
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(slot.dir, { executablePath: chromePath(), headless: true, timeout: 60000, viewport: null, args: [...BASE, ...glFlags(gfx, gl), '--disk-cache-size=33554432', ...args, ...extraArgs()], env: env ? { ...process.env, ...env } : undefined });
  } catch (e) { slot.release(); log(`shader cache unavailable (${String(e.message).split('\n')[0]}); continuing without`); return null; }
  let alive = true, n = 0; ctx.on('close', () => { alive = false; slot.release(); });
  const free = [];
  return {
    cached: true,
    isConnected: () => alive,
    async close() { await ctx.close().catch(() => {}); slot.release(); },
    async open({ origin, w, h, dpr = 1, touch, init }) {
      const id = free.pop() ?? ++n, host = origin.replace('127.0.0.1', `s${id}.localhost`);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Storage.clearDataForOrigin', { origin: host, storageTypes: 'all' }).catch(() => {});
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: !!touch, screenWidth: w, screenHeight: h });
      if (touch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
      if (init) await page.addInitScript(init);
      return {
        page, origin: host,
        async screenshot({ type, quality }) {
          const png = type === 'image/png';
          const r = await cdp.send('Page.captureScreenshot', { format: png ? 'png' : 'jpeg', ...(png ? {} : { quality: Math.round(quality * 100) }), clip: { x: 0, y: 0, width: w, height: h, scale: 1 }, fromSurface: true });
          return Buffer.from(r.data, 'base64');
        },
        async close() { await page.close().catch(() => {}); free.push(id); },
      };
    },
  };
}
