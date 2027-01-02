// Renders performance previews on a bare stage.
//   node tests/blindsight/act/shoot.mjs out.jpg '<json list or file>' [--cols 4] [--size 400] [--q high]
// A view: { who, pose, seat, air, speed, line, heard, mood, clip, as, t, view: body|bust|face|hand, a, d, h, strip, gap }
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
const require_fs = f => readFileSync(f, 'utf8');
import { resolve, extname, dirname } from 'node:path';
import { createServer } from 'node:http';
const req = createRequire(import.meta.url), pw = req('/tmp/pw/node_modules/playwright-core');
const root = resolve(dirname(import.meta.filename), '../../..');
const [out, spec, ...av] = process.argv.slice(2), A = {};
for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
let views = JSON.parse(existsSync(spec) ? require_fs(spec) : spec);
views = views.flatMap(v => v.strip ? Array.from({ length: v.strip }, (_, i) => i ? { ...v, more: true, t: v.gap || 0.25 } : v) : [v]);
const cols = +(A.cols || Math.min(4, views.length)), S = +(A.size || 400);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json' };
const srv = createServer(async (q, res) => { try { const f = resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(b); } catch { res.writeHead(404).end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu'] : [];
const br = await pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...gl] });
const page = await br.newPage({ viewport: { width: S, height: S } });
let bad = 0;
page.on('pageerror', e => { bad++; console.log('[pageerror]', e.stack || e.message); });
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource/.test(m.text())) { if (m.type() === 'error') bad++; console.log(m.text().slice(0, 3000)); } });
page.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) { bad++; console.log(r.status(), r.url()); } });
await page.goto(`http://127.0.0.1:${srv.address().port}/tests/blindsight/act/stage.html?q=${A.q || 'high'}`);
await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(e => { console.log(e.message); process.exit(1); });
const url = await page.evaluate(async ([views, cols, S]) => {
  const c = document.createElement('canvas'); c.width = cols * S; c.height = Math.ceil(views.length / cols) * S; const g = c.getContext('2d');
  for (let i = 0; i < views.length; i++) {
    const info = await window.show(views[i]); const x = (i % cols) * S, y = Math.floor(i / cols) * S;
    g.drawImage(document.getElementById('c'), x, y); g.fillStyle = '#ff0'; g.font = '13px sans-serif';
    g.fillText(info, x + 5, y + 15);
  }
  return c.toDataURL('image/jpeg', 0.9);
}, [views, cols, S]).catch(e => { console.log(e.message); bad++; });
if (url) writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await br.close(); srv.close(); process.exit(bad ? 1 : 0);
