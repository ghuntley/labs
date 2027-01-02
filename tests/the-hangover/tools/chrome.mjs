// Finds playwright-core and a Chromium for the development tools.
// Install once with: npm i --prefix /tmp/pw playwright-core
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

export async function playwright() {
  for (const base of [process.cwd() + '/', '/tmp/pw/', ...(process.env.NODE_PATH || '').split(':').filter(Boolean).map(p => p + '/../')]) {
    try { return createRequire(base + 'x.js')('playwright-core'); } catch {}
  }
  throw new Error('playwright-core not found. Run: npm i --prefix /tmp/pw playwright-core');
}
export async function launch() {
  const { chromium } = await playwright();
  const executablePath = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
  // Mesa's software GL is several times faster than SwiftShader where it exists.
  const gl = process.env.SWIFTSHADER ? ['--use-angle=swiftshader'] : ['--use-gl=angle', '--use-angle=gl'];
  return chromium.launch({ executablePath, args: ['--no-sandbox', ...gl, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
}
