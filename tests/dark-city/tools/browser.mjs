// Shared headless browser for tools. Install once: npm i --prefix /tmp/pw playwright-core
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
const req = createRequire(import.meta.url);
let pw; for (const p of ['playwright-core', '/tmp/pw/node_modules/playwright-core', '/tmp/gd/node_modules/playwright-core']) { try { pw = req(p); break; } catch {} }
if (!pw) throw new Error('Run: npm i --prefix /tmp/pw playwright-core');
const exe = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => f && fs.existsSync(f));
// Mesa's llvmpipe is several times faster than SwiftShader on CPU-only machines.
export const launch = (extra = []) => pw.chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--ignore-gpu-blocklist',
  ...(process.env.SWIFTSHADER ? ['--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=gl']), '--autoplay-policy=no-user-gesture-required', ...extra] });
const freePort = () => new Promise(ok => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
export async function serve(port) {
  port ||= await freePort();
  const c = spawn(process.execPath, [new URL('./serve.mjs', import.meta.url).pathname, port], { stdio: 'ignore' });
  process.on('exit', () => c.kill());
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${port}/games/touch-lock.js`); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  return { base: `http://localhost:${port}`, stop: () => c.kill() };
}
export async function open(browser, url, { w = 1280, h = 720, ...o } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, ...o });
  page.errors = [];
  page.on('pageerror', e => { page.errors.push(e.message); console.error('pageerror:', e.message); });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error(m.type() + ':', m.text().slice(0, 600)); else if (process.env.VERBOSE) console.log(m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon|realtime/.test(r.url())) console.error(r.status(), r.url()); });
  await page.goto(url);
  return page;
}
