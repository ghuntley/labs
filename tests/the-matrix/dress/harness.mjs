// Shared browser harness for the dress tools and tests.
//   npm i --prefix /tmp/pw playwright-core
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';

export function playwright() {
  const req = createRequire(import.meta.url);
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { return req(p); } catch {} }
  return null;
}
export const chromePath = () => process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);

export async function launch({ q = 'medium', size = [960, 540], args = '', quiet = false } = {}) {
  const pw = playwright();
  if (!pw) throw new Error('playwright-core missing: npm i --prefix /tmp/pw playwright-core');
  const srv = await serve(0), port = srv.address().port;
  const gl = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  const browser = process.env.MX_BROWSER === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: chromePath(), args: ['--ignore-gpu-blocklist', ...gl] });
  const H = { browser, port, errors: [], page: null };
  H.open = async (extra = args) => {
    await H.page?.close().catch(() => {});
    const page = H.page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { H.errors.push(m.text()); if (!quiet) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); } });
    page.on('pageerror', e => { H.errors.push(String(e.stack || e)); console.log('[pageerror]', e.stack || e); });
    page.on('response', r => { if (r.status() >= 400 && /assets\/(dress|crowd)\//.test(r.url())) { H.errors.push(`${r.status()} ${r.url()}`); console.log('[http]', r.status(), r.url()); } });
    await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${q}${extra ? '&' + extra : ''}`);
    await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
    return page;
  };
  H.close = async () => { await browser.close(); srv.close(); };
  await H.open();
  return H;
}

export async function allSets() {
  const out = [];
  for (const act of ['awakening', 'training', 'betrayal', 'rescue', 'finale']) {
    const m = await import(`../../../games/the-matrix/acts/${act}/index.js`);
    for (const [id, s] of Object.entries(m.sets)) out.push({ act, id, variants: Object.keys(s.variants || {}), def: s });
  }
  return out;
}

export function args(argv = process.argv.slice(2)) {
  const A = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) A[argv[i].slice(2)] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else A._.push(argv[i]);
  }
  return A;
}
