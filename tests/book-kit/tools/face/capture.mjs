#!/usr/bin/env node
// Captures stills and frame sequences from the face harness.
//   node tools/face/capture.mjs stills OUTDIR shot1,shot2,... [--size 512x512] [--query k=v] [--tier high] [--scene ./face.js]
//     shots may be "all" (the harness set) or "@file" with one shot or "label>shot" per line
//   node tools/face/capture.mjs video OUTDIR --seconds 10 [--fps 30] [--from 0] [--size 960x720] [--query k=v] [--jobs 2]
// KIT_ROOT serves another checkout that holds tests/book-kit.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const req = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'));
const { chromium } = req('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [mode, out] = args; const [W, H] = opt('size', mode === 'video' ? '960x720' : '512x512').split('x').map(Number);
const root = process.env.KIT_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/lib/') ? path.join(process.env.KIT_LIB || '/tmp/kit/lib', u.slice(5)) : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
fs.mkdirSync(out, { recursive: true });
const launch = () => chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'] });
let code = 0;
async function open(b) {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE) console.error(m.type(), m.text().slice(0, 3000)); });
  await p.goto(`http://localhost:${srv.address().port}/tests/book-kit/harness/index.html?fixed&scene=${opt('scene', './face.js')}&tier=${opt('tier', 'high')}&gfx=webgl&${opt('query', '')}`);
  await p.waitForFunction(() => window.KIT?.ready || window.KIT?.error, null, { timeout: 300000 });
  const err = await p.evaluate(() => window.KIT.error); if (err) throw new Error(err);
  return p;
}
const save = (f, d) => fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
try {
  if (mode === 'stills') {
    const b = await launch(), p = await open(b);
    let shots = args[2];
    if (shots === 'all') shots = (await p.evaluate(() => KIT.demo.shots())).join(',');
    // "@file" lists one shot per line, optionally "label>shot"
    const list = shots.startsWith('@') ? fs.readFileSync(shots.slice(1), 'utf8').split('\n').filter(Boolean) : shots.split(',');
    for (const line of list) {
      const m = line.match(/^([\w.-]+)>(.*)$/), s = m ? m[2] : line, name = m ? m[1] : s;
      save(path.join(out, name.replace(/[^\w.=+-]/g, '_') + '.jpg'), await p.evaluate(async s => { await KIT.shot(s); return KIT.demo.grab ? KIT.demo.grab() : KIT.capture(); }, s));
    }
    await b.close();
  } else {
    const fps = +opt('fps', 30), from = +opt('from', 0), n = Math.round(+opt('seconds', 5) * fps), jobs = +opt('jobs', 1), every = +opt('every', 1);
    const t0 = Date.now(); let done = 0;
    await Promise.all(Array.from({ length: jobs }, async (_, j) => {
      const a = Math.floor(n * j / jobs), z = Math.floor(n * (j + 1) / jobs);
      const b = await launch(), p = await open(b);
      await p.evaluate(([t, fps]) => KIT.demo.seekTo(t, 1 / fps), [from + a / fps, fps]);
      for (let i = a; i < z; i++) {
        const f = path.join(out, String(i).padStart(5, '0') + '.jpg');
        const want = i % every === 0 && !fs.existsSync(f);
        const d = await p.evaluate(([dt, want]) => KIT.demo.frame(dt, want), [1 / fps, want]);
        if (want) save(f, d);
        if (++done % 60 === 0) console.error(`${done}/${n} frames, ${((Date.now() - t0) / done).toFixed(0)} ms each`);
      }
      await b.close();
    }));
  }
} catch (e) { console.error(e.message); code = 1; } finally { srv.close(); }
process.exit(code);
