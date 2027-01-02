#!/usr/bin/env node
// Batch captures for look development. Keeps one browser for many pages.
//   node tools/surface/shoot.mjs <scene.js> <outdir> "name:tier:shot:query" ... [--size 1280x720] [--settle frames]
//   "name:tier:shot|query" lets the shot hold colons, for live edits.
// Prints surface stats and the time each frame took.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = process.env.KIT_HOME || '/tmp/kit';
const { chromium } = createRequire(path.join(process.env.KIT_NODE || HOME + '/node_modules', 'x.js'))('playwright-core');
const args = process.argv.slice(2); let size = '1280x720';
const si = args.indexOf('--size'); if (si >= 0) size = args.splice(si, 2)[1];
const ti = args.indexOf('--settle'), settle = ti >= 0 ? +args.splice(ti, 2)[1] : 0;
const [scene, out, ...jobs] = args, [W, H] = size.split('x').map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/lib/') ? path.join(HOME, 'lib', u.slice(5)) : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'] });
fs.mkdirSync(out, { recursive: true });
const pages = new Map(); let code = 0;
for (const j of jobs) {
  const [name, tier = 'high', ...rest] = j.split(':');
  let shot = rest.join(':'), query = '';
  const bar = shot.indexOf('|');   // "name:tier:shot|query" when the shot holds colons
  if (bar >= 0) { query = shot.slice(bar + 1); shot = shot.slice(0, bar); } else { query = rest.slice(1).join(':'); shot = rest[0] || ''; }
  const key = tier + query;
  try {
    let p = pages.get(key);
    if (!p) {
      for (const [k, o] of pages) if (pages.size > 3) { await o.close(); pages.delete(k); }
      p = await b.newPage({ viewport: { width: W, height: H } });
      p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
      const seen = new Set();
      p.on('console', m => {
        const t = m.text(); if (t.includes('404') || !(m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE)) return;
        if (t.includes('Shader Error')) code = 1;
        const k = t.slice(t.indexOf('ERROR'), t.indexOf('ERROR') + 80) + (t.includes('ERROR') ? '' : t.slice(0, 80));
        if (seen.has(k) || seen.size > 4) return; seen.add(k); console.error(m.type(), t.slice(0, 2500));
      });
      const t0 = performance.now();
      await p.goto(`http://localhost:${srv.address().port}/tests/book-kit/harness/index.html?fixed&scene=${encodeURIComponent(scene)}&tier=${tier}&gfx=webgl&${query}`);
      await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 300000 });
      const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
      if (process.env.VERBOSE) console.log('load', Math.round(performance.now() - t0) + 'ms', await p.evaluate(() => [...KIT.engine.services.surface._ctx.recs].flatMap(r => r.states.map(s => s.key)).join(' ')));
      pages.set(key, p);
    }
    const r = await p.evaluate(async ([shot, settle]) => {
      if (shot) await KIT.shot(shot);
      const t = performance.now(); KIT.step(1); const d = await KIT.capture('image/jpeg', settle ? { settle } : {});
      const i = KIT.engine.renderer.info, e = KIT.engine.impl.stats?.() || {};
      return { d, ms: performance.now() - t, s: KIT.engine.services.surface?.stats(), calls: e.calls ?? i.render.calls, tris: e.tris ?? i.render.triangles, progs: i.programs?.length };
    }, [shot, settle]);
    fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(r.d.split(',')[1], 'base64'));
    console.log(name, Math.round(r.ms) + 'ms', `calls ${r.calls} tris ${r.tris} programs ${r.progs}`, JSON.stringify(r.s));
  } catch (e) { console.error(name, e.message); code = 1; }
}
await b.close(); srv.close(); process.exit(code);
