// Captures frames from inside the game through its trailer hook.
//   node ingame.mjs out_dir "1-1" "2-1:task" ... [--q high] [--gfx webgl] [--size 960x540] [--steps 12] [--swap bench]
// --swap <bench> replaces the scene's set with one baked by scenes.py.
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
  if (O.swap) await p.evaluate(async name => {
    const { buildSet } = await import('/games/gravitys-rainbow/js/gfx/set.js'), E = window.__TRAILER__.view.E, dir = `/tmp/gr/bench/${name}/`;
    const meta = (await import(dir + 'data.js')).default;
    E.loadSet = async id => { const m = structuredClone(meta); delete m.layout; const s = await buildSet(E, id, m, dir); E.useSet(s); return s; };
  }, O.swap);
  for (const job of jobs) {
    const [id, task, fx] = job.split(':');
    const r = await p.evaluate(async ([id, task, fx, n]) => {
      const A = window.__TRAILER__;
      await A.scene(id, { task: task ? (task === 'task' ? true : task) : undefined, marks: true, warm: 1 });
      if (fx) A.view.E.add(window.__fx = { update() { A.view.E.fx[fx].value = 1; } });
      for (let i = 0; i < n; i++) A.step(1 / 30);
      const img = await A.capture(); if (window.__fx) { A.view.E.remove(window.__fx); window.__fx = null; }
      return { img, st: A.state() };
    }, [id, task, fx, +(O.steps || 12)]);
    fs.writeFileSync(path.join(out, `game-${job.replace(/:/g, '_')}.jpg`), Buffer.from(r.img.split(',')[1], 'base64'));
    console.log(job, r.st.mode, r.st.task, JSON.stringify(r.st.stats));
  }
} catch (e) { console.error(e.message); code = 1; }
await b.close(); srv.close(); process.exit(code);
