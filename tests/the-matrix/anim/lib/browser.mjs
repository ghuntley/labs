// Serves the repo (plus /tmp files under /__tmp/) and opens the preview page in headless Chrome.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, dirname } from 'node:path';

const root = resolve(import.meta.dirname, '../../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

export async function open(page = '/tests/the-matrix/anim/preview/index.html') {
  const req = createRequire(import.meta.url); let pw;
  for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
  if (!pw) throw new Error('npm i --prefix /tmp/pw playwright-core');
  const srv = createServer(async (q, s) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const f = u.startsWith('/__tmp/') ? '/tmp/' + u.slice(7) : resolve(root, '.' + u);
    try { const d = await readFile(f); s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(d); } catch { s.writeHead(404).end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
  const pg = await browser.newPage();
  const errors = [];
  pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/404/.test(m.text())) { errors.push(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 400)); } });
  pg.on('pageerror', e => { errors.push(String(e)); console.log('[pageerror]', e.stack || e); });
  await pg.goto(`http://127.0.0.1:${srv.address().port}${page}`);
  await pg.waitForFunction(() => window.ready, null, { timeout: 60000 });
  return {
    pg, errors,
    load: f => pg.evaluate(u => window.P.load(u), f.startsWith('/tmp/') ? '/__tmp/' + f.slice(5) : f),
    async shot(file, fn, arg) {
      const d = await pg.evaluate(([fn, arg]) => window.P[fn](arg), [fn, arg]);
      mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(d.split(',')[1], 'base64')); console.log(file);
    },
    async close() { await browser.close(); srv.close(); },
  };
}
