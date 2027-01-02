// Finds playwright and Chrome wherever they were installed.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
export function pw() {
  for (const base of [process.cwd() + '/', '/tmp/pw/', '/tmp/tools/', import.meta.url]) for (const n of ['playwright-core', 'playwright']) { try { return createRequire(base)(n); } catch { /* next */ } }
  throw new Error('npm i --prefix /tmp/pw playwright-core');
}
export const chrome = () => [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
// Mesa through ANGLE is several times faster than SwiftShader on these machines.
export const GL = process.env.SWIFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
export const launch = (more = []) => pw().chromium.launch({ executablePath: chrome(), args: ['--no-sandbox', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...GL, ...more] });
