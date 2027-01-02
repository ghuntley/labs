// Shared headless browser launcher. Once: npm i --prefix /tmp/pw playwright-core
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const req = createRequire(import.meta.url);
export function playwright() {
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { return req(p); } catch {} }
  console.error('Missing playwright-core. Run: npm i --prefix /tmp/pw playwright-core'); process.exit(1);
}
// Mesa llvmpipe is much faster than SwiftShader on GPU-less machines.
export const glArgs = () => (!process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader']);
export const launch = (o = {}) => playwright().chromium.launch({ executablePath: process.env.CHROME_BIN || (existsSync('/usr/local/bin/google-chrome') ? '/usr/local/bin/google-chrome' : process.env.CHROME), args: [...glArgs(), '--autoplay-policy=no-user-gesture-required', ...(o.args || [])] });
