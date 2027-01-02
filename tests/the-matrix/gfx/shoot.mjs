// Render look-dev scenes to PNG.
//   node tests/the-matrix/gfx/shoot.mjs lobby night --q high --size 960x540 --out /tmp/lookdev
//   node tests/the-matrix/gfx/shoot.mjs all | looks
//   node tests/the-matrix/gfx/shoot.mjs 'lobby:{"post":{"code":1},"name":"code"}'
//   node tests/the-matrix/gfx/shoot.mjs --serve [8400]
//   MX_BROWSER=webkit runs in Playwright WebKit.
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { extname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const root = resolve(import.meta.dirname, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
export function serve(port = 0, extra = {}) {
  const s = createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = resolve(root, '.' + p);
    for (const [pre, dir] of Object.entries(extra)) if (p.startsWith(pre)) f = join(dir, p.slice(pre.length));
    try { if ((await stat(f)).isDirectory()) f = join(f, 'index.html'); const body = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body); }
    catch { res.writeHead(404).end(); }
  });
  return new Promise(r => s.listen(port, '127.0.0.1', () => r(s)));
}
export async function open({ q = 'high', size = '960x540', args = '', extra } = {}) {
  const req = createRequire(import.meta.url); let pw;
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
  if (!pw) throw new Error('playwright-core missing: npm i --prefix /tmp/pw playwright-core');
  const srv = await serve(0, extra), [width, height] = size.split('x').map(Number);
  const browser = process.env.MX_BROWSER === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...(!process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'])] });
  const page = await browser.newPage({ viewport: { width, height } }); page.setDefaultTimeout(600000);
  const errors = [], seen = new Set();
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (m.type() === 'error') errors.push(t); const k = t.slice(0, 200); if (!seen.has(k)) { seen.add(k); console.log(`[${m.type()}]`, t.slice(0, 2500)); } } });
  page.on('pageerror', e => { errors.push(String(e)); console.log('[pageerror]', e.stack || e); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.log('[http]', r.status(), r.url()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/tests/the-matrix/gfx/lookdev/?cap=1&q=${q}${args ? '&' + args : ''}`);
  try { await Promise.race([page.waitForFunction(() => window.L?.ready), new Promise((_, rej) => { const i = setInterval(() => { if (errors.length) { clearInterval(i); rej(new Error(errors[0])); } }, 200); i.unref(); })]); }
  catch (e) { await browser.close(); srv.close(); throw e; }
  return { page, errors, close: async () => { await browser.close(); srv.close(); } };
}

if (process.argv[1] === import.meta.filename) {
  const A = {}, list = []; const av = process.argv.slice(2);
  for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else list.push(av[i]);
  if (A.serve) { const s = await serve(A.serve === true ? 8400 : +A.serve); console.log(`http://127.0.0.1:${s.address().port}/tests/the-matrix/gfx/lookdev/`); }
  else {
    const out = A.out || '/tmp/lookdev'; await mkdir(out, { recursive: true });
    // --mount /abs/dir serves that folder as assets/_mount/
    const B = await open({ q: A.q, size: A.size, args: A.args, extra: A.mount ? { '/games/the-matrix/assets/_mount/': resolve(A.mount) } : {} });
    let jobs = list;
    if (list[0] === 'all') jobs = (await B.page.evaluate(() => L.scenes)).filter(s => s !== 'glb');
    if (list[0] === 'looks') jobs = await B.page.evaluate(() => Object.keys(L.looks));
    for (const j of jobs) {
      const i = j.indexOf(':'), name = i < 0 ? j : j.slice(0, i), o = i < 0 ? {} : JSON.parse(j.slice(i + 1));
      const t = Date.now();
      try {
        const st = await B.page.evaluate(([n, o]) => L.load(n, o), [name, o]);
        if (o.eval || A.eval) await B.page.evaluate(`(async()=>{const R=L.R,g=L.g;${o.eval || A.eval};await L.step(2)})()`);
        if (A.bench) st.benchMs = +(await B.page.evaluate(n => L.bench(n), +A.bench)).toFixed(1);
        const f = join(out, (o.name || name) + '.png'); await B.page.screenshot({ path: f });
        console.log(f, Date.now() - t, 'ms', JSON.stringify(st));
      } catch (e) { console.log('FAIL', name, e.message); B.errors.push(e.message); }
    }
    await B.close(); process.exit(B.errors.length ? 1 : 0);
  }
}
