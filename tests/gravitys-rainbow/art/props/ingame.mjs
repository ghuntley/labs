// Plays the scenes that use props through the game's capture hook and saves stills.
//   node ingame.mjs out_dir [--q high] [--only lure,ride] [--size 960x540]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.GR_HOME || '/tmp/gr') + '/x.js')('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const out = args[0], [W, H] = opt('size', '960x540').split('x').map(Number), only = opt('only')?.split(',');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(root, u), (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(path.join(root, u))] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const SCENES = {
  bananas: ['1-1', { task: 'find', warm: 1 }],
  fragment: ['2-1', { task: 'find', warm: 1 }],
  dodge: ['2-1', { task: 'dodge', warm: 2.6 }],
  tank: ['3-2', { task: 'find', warm: 2, cam: { on: 'thing:tank', a: -1.57, abs: true, d: 2.2, h: 0.2, ly: 0, fov: 45 } }],
  lure: ['4-1', { task: 'lure', warm: 4 }],
  lure3: ['4-1', { task: 'lure', warm: 4, cam: { on: 'thing:octopus', a: 0.7, d: 5, h: 1.6, ly: 0.5, fov: 50 } }],
  ride: ['6-3', { task: 'ride', warm: 5 }],
  basket: ['7-1', { line: 'shrugs off', warm: 0.8 }],
  fling: ['7-1', { task: 'fling', warm: 6 }],
  balloon: ['7-1', { task: 'fling', warm: 3, cam: { at: [0, 8, 0], a: 0.8, abs: true, d: 32, h: -2, ly: 0, fov: 50 } }],
  parcel: ['8-3', { task: 'find', warm: 1 }],
  circuit: ['9-2', { task: 'circuit', warm: 3 }],
  flee: ['9-3', { task: 'circuit', warm: 5 }],
  byron: ['9-2', { task: 'circuit', warm: 2, cam: { on: 'thing:byron', a: 0.3, abs: true, d: 3, h: 0.3, ly: 0, fov: 45 } }],
  harp: ['10-1', { task: 'find', warm: 1, pos: [-11.5, -7] }],
  coop: ['coop', { warm: 12 }],
};
const exe = [process.env.CHROME_BIN, '/usr/local/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'] });
fs.mkdirSync(out, { recursive: true }); let code = 0;
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
p.on('console', m => { const t = m.text(); if (/Failed to load|GPU stall|favicon/.test(t)) return; if (m.type() === 'error' || /^(prop|attach) /.test(t)) { console.error(m.type(), t.slice(0, 1500)); if (/^(prop|attach) /.test(t)) code = 1; } });
await p.goto(`http://localhost:${srv.address().port}/games/gravitys-rainbow/?trailer=1&q=${opt('q', 'high')}`);
await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 120000 });
for (const [k, [id, o]] of Object.entries(SCENES)) {
  if (only && !only.includes(k)) continue;
  try {
    const r = await p.evaluate(async ([id, o]) => {
      const A = window.__TRAILER__; await A.scene(id, { seed: 4, quiet: !o.line, ...o });
      const g = A.game;
      if (g.task?.kind === 'find' && !o.cam) { const t = g.task.targets.find(t => t.prop) || g.task.targets[0]; if (t) { const d = Math.hypot(g.p.x - t.x, g.p.z - t.z); if (d > 2.5) { const q = g.world.nearest(t.x + (g.p.x - t.x) / d * 1.6, t.z + (g.p.z - t.z) / d * 1.6); g.p.x = q.x; g.p.z = q.z; } A.idle = true; g.face(t); A.skip(0.5); } }
      if (id === 'coop') { const n = g.nodes.find(n => n.st >= 1) || g.nodes[0]; if (n) { n.st = Math.max(n.st, 1); A.camera({ at: [n.x, 0, n.z], a: 0.6, abs: true, d: 3, h: 1.6, ly: 0.5 }); A.skip(0.5); } }
      for (let i = 0; i < 6; i++) A.step(1 / 60);
      const props = [...A.view.things.values(), ...(A.view.tk?.props || []), ...(A.view.tk?.obs?.values() || [])];
      return { url: await A.capture(), st: A.state().stats, props: props.length, empty: props.filter(q => !q.body).map(q => q.id) };
    }, [id, o]);
    fs.writeFileSync(path.join(out, k + '.jpg'), Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(k, JSON.stringify(r.st), 'props', r.props, r.empty.length ? 'EMPTY ' + r.empty : ''); if (r.empty.length) code = 1;
  } catch (e) { console.error(k, e.message.split('\n')[0]); code = 1; }
}
await b.close(); srv.close(); process.exit(code);
