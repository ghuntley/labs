// Renders review shots of the cast in headless Chrome.
//   node tests/the-matrix/cast/shoot.mjs shots.json outdir [--size 800x800] [--q high] [--gfx <lookdev scene or look>]
// shots.json: [{name, ids:[..], cam:['face',0.4], ...showOptions, js:'...'}]
// or {name, sheet:[{id, cam, over:{...recipe overrides}, ...}], cols:6} for a labelled contact sheet.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };

const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];

export async function open({ size = '800x800', q = 'high', gfx = '', args = '' } = {}) {
  const req = createRequire(import.meta.url); let pw;
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
  if (!pw) throw new Error('playwright-core missing: npm i --prefix /tmp/pw playwright-core');
  const srv = createServer(async (rq, rs) => {
    const f = resolve(root, '.' + decodeURIComponent(new URL(rq.url, 'http://x').pathname));
    try { const b = await readFile(f); rs.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(b); } catch { rs.writeHead(404).end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const [w, h] = size.split('x').map(Number);
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (/404|GPU stall|WebGL/.test(t) && !/error/i.test(t)) return; errors.push(t); if (errors.length < 4) console.log(`[${m.type()}]`, t.slice(0, 2500)); } });
  page.on('pageerror', e => { errors.push(String(e)); console.log('[pageerror]', e.stack || e); });
  page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/tests/the-matrix/cast/viewer.html?q=${q}${gfx ? '&gfx=' + gfx : ''}${args ? '&' + args : ''}`);
  await page.waitForFunction(() => window.V?.ready, null, { timeout: 60000 }).catch(e => { throw new Error('viewer failed: ' + errors.join('\n')); });
  return { page, errors, close: async () => { await browser.close(); srv.close(); } };
}

if (process.argv[1] === import.meta.filename) {
  const [file, out = '/tmp/shots'] = process.argv.slice(2), A = {};
  process.argv.slice(4).forEach((a, i, l) => { if (a.startsWith('--')) A[a.slice(2)] = l[i + 1]; });
  const shots = JSON.parse(file.startsWith('[') ? file : readFileSync(file, 'utf8'));
  await mkdir(out, { recursive: true });
  const S = await open(A);
  for (const s of shots) {
    const t0 = Date.now();
    const info = await S.page.evaluate(async s => {
      const V = window.V;
      if (s.sheet) return V.sheet(s);
      document.getElementById('sheet')?.remove();
      if (s.light) V.light(s.light);
      if (s.ids) await V.show(s.ids, s);
      if (s.js) await new Function('V', `return (async()=>{${s.js}})()`)(V);
      if (s.cam) V.cam(...s.cam);
      await V.cast.ready();
      return V.render();
    }, s);
    await S.page.screenshot({ path: join(out, s.name + '.png'), timeout: 180000 });
    console.log(s.name, Date.now() - t0, 'ms', JSON.stringify(info));
  }
  await S.close();
}
