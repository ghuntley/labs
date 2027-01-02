// Shared headless Chrome launcher for tools. Needs: npm i --prefix /tmp/pw playwright-core
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { serve } from './serve.mjs';
const req = createRequire(import.meta.url);
export function playwright() { for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/pw/node_modules/playwright'].filter(Boolean)) try { return req(p); } catch {} console.error('Run: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
// Mesa llvmpipe beats SwiftShader on GPU-less machines.
export const glArgs = () => (!process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader']);
export async function open({ w = 1280, h = 720, query = 'trailer=1&q=high', touch = false, quiet = false } = {}) {
  const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: [...glArgs(), '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }), errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errors.push(m.text()); if (!quiet) console.log(`[${m.type()}]`, m.text().slice(0, 600)); } });
  page.on('pageerror', e => { errors.push(String(e)); console.log('[pageerror]', e.stack || e); });
  page.on('response', r => { if (r.status() >= 400 && !quiet) console.log('[http]', r.status(), r.url()); });
  await page.goto(`${base}/games/shrek-2/?${query}`);
  if (query.includes('trailer')) await page.waitForFunction(() => window.__TRAILER__?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 });
  return { page, browser, base, errors, close: async () => { await browser.close(); srv.close(); } };
}
export function args(av = process.argv.slice(2)) { const A = { _: [] }; for (let i = 0; i < av.length; i++) { if (!av[i].startsWith('--')) A._.push(av[i]); else A[av[i].slice(2)] = av[i + 1] !== undefined && !av[i + 1].startsWith('--') ? av[++i] : true; } return A; }
