// Captures dialogue from inside the game, through its trailer hook, and reports what each actor is doing.
//   node ingame.mjs out_dir "2-3|You look like" "5-1|>sneak" ... [--q high] [--gfx webgl] [--size 960x540] [--t 1.2] [--steps 8]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.GR_HOME || '/tmp/gr') + '/x.js')('playwright-core');
const args = process.argv.slice(2), pos = [], O = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) O[args[i].slice(2)] = args[++i]; else pos.push(args[i]);
const [out, ...jobs] = pos, [W, H] = (O.size || '960x540').split('x').map(Number), gfx = O.gfx || 'webgl';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = u.startsWith('/tmp/') ? u : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const exe = [process.env.CHROME_BIN, '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', ...flags] });
let code = 0; fs.mkdirSync(out, { recursive: true });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
p.on('console', m => { const t = m.text(); if (/Failed to load resource|GPU stall|ReadPixels/.test(t)) return; if (m.type() === 'error') code = 1; if (m.type() === 'error' || m.type() === 'warning') console.error(m.type(), t.slice(0, 1500)); });
try {
  await p.goto(`http://localhost:${srv.address().port}/games/gravitys-rainbow/?trailer=1&q=${O.q || 'high'}&gfx=${gfx}`);
  await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 120000 });
  let i = 0;
  for (const job of jobs) {
    const [id, what = ''] = job.split('|');
    const r = await p.evaluate(async ([id, what, t, n]) => {
      const A = window.__TRAILER__, o = { voice: true, warm: 0.5 };
      if (what.startsWith('>')) o.task = what.slice(1) || true; else if (what) o.line = what;
      await A.scene(id, o);
      A.skip(t);
      for (let k = 0; k < n; k++) A.step(1 / 30);
      const v = A.view, figs = [...[...v.actors.values()].map(a => a.fig), ...(v.tk?.figs || [])];
      const who = figs.map(f => { const a = f.real || f; return a.standIn ? `${a.id}:STAND-IN` : `${a.id}:${a.clip}:${a.perf.mood.expr}:${a.perf.line ? a.perf.line.source : '-'}:jaw${a.fig.faceState.jaw.toFixed(2)}`; });
      return { img: await A.capture(), who, crowds: v.crowds.map(c => c.count), st: A.state() };
    }, [id, what, +(O.t || 1.2), +(O.steps || 8)]);
    fs.writeFileSync(path.join(out, `game-${i++}-${id}.jpg`), Buffer.from(r.img.split(',')[1], 'base64'));
    console.log(job, '|', r.who.join(' '), '| crowds', r.crowds.join(','), '|', JSON.stringify(r.st.stats));
    if (r.who.some(w => w.includes('STAND-IN'))) code = 1;
  }
} catch (e) { console.error(e.message); code = 1; }
await b.close(); srv.close(); process.exit(code);
