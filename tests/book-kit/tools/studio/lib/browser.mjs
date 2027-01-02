// Finds or installs playwright-core and launches Chrome for software GL or WebGPU.
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { KIT, HOME, exists, log, sh, fail, mkdir } from './util.mjs';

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

export async function launch({ gfx = 'webgl', gl, args = [], env, plain } = {}) {
  const { chromium } = playwright();
  const base = ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-color-profile=srgb',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-gpu-watchdog', '--disable-hang-monitor'];
  const extra = (process.env.STUDIO_CHROME_ARGS || '').split(' ').filter(Boolean);
  return chromium.launch({ executablePath: chromePath(), headless: true, timeout: 120000, args: [...base, ...(plain ? [] : glFlags(gfx, gl)), ...args, ...extra], env: env ? { ...process.env, ...env } : undefined });
}
