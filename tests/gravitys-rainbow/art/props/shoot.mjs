// Captures the fixed prop shots across all benches.   node shoot.mjs out_dir [--q high] [--only a,b] [--size 800x600] [--extra "&strip=1"] [--gfx webgpu] [--set demo]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = process.env.GR_HOME || '/tmp/gr';
const { chromium } = createRequire(HOME + '/x.js')('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const out = args[0], [W, H] = opt('size', '800x600').split('x').map(Number), gfx = opt('gfx', 'webgl'), only = opt('only')?.split(',');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const m = u.match(/^\/(?:bench|games\/gravitys-rainbow\/assets\/sets)\/(bench_.*)/);
  const f = m ? path.join(HOME, 'bench', m[1]) : u.startsWith('/tmp/') ? u : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const src = fs.readFileSync(path.join(root, 'tests/gravitys-rainbow/harness/props.js'), 'utf8');
const table = [...src.matchAll(/^\s+(\w+): \{ bench: '(\w+)', id: '(\w+)'/gm)].map(m => ({ name: m[1], bench: m[2], id: m[3] }));
const extra = opt('extra', ''), strip = extra.includes('strip');
let jobs;
if (opt('set')) jobs = [[`set=${opt('set')}`, only]];
else if (opt('bench')) jobs = [[`bench=${opt('bench')}`, only]];
else {
  const by = {};
  for (const t of table) if (t.name.startsWith('s_') === strip && (!only || only.some(o => t.name === o || t.id === o || (o.endsWith('*') && t.name.startsWith(o.slice(0, -1)))))) (by[t.bench] ||= []).push(t.name);
  jobs = Object.entries(by).map(([b, l]) => [`bench=${b}` + (strip ? `&only=${l}` : ''), strip ? null : l]);
}
const flags = gfx === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'];
const exe = [process.env.CHROME_BIN, '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', ...flags] });
fs.mkdirSync(out, { recursive: true }); let code = 0; const stats = {};
try {
  for (const [qs, list] of jobs) {
    const p = await b.newPage({ viewport: { width: W, height: H } });
    p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
    p.on('console', m => { const t = m.text(); if (/favicon|404/.test(t)) return; if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|ReadPixels/.test(t))) { console.error(m.type(), t.slice(0, 2500)); if (/^prop |attach|Shader|ERROR/.test(t)) code = 1; } });
    p.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.error(r.status(), r.url()); });
    await p.goto(`http://localhost:${srv.address().port}/tests/gravitys-rainbow/harness/index.html?gfx=${gfx}&q=${opt('q', 'high')}&mods=props&scene=./props.js&${qs}${extra}`);
    await p.waitForFunction(() => window.H?.ready || window.H?.error, null, { timeout: 300000 });
    const err = await p.evaluate(() => H.error); if (err) throw new Error(err);
    const have = await p.evaluate(() => Object.keys(H.shots));
    for (const s of (list || have).filter(s => have.includes(s))) {
      const d = await p.evaluate(async ([s, n, ev]) => {
        await H.shot(s); if (ev) await (0, eval)(ev); H.step(n);
        const url = await H.engine.capture(); let calls = 0, tris = 0;
        for (const o of H.props.cur()) o.root.traverseVisible(m => { if (m.isMesh || m.isSprite) { calls++; const g = m.geometry; tris += g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0; } });
        return [url, { calls, tris, lod: H.props.cur()[0]?.lod }];
      }, [s, +opt('steps', 6), opt('eval', '')]);
      fs.writeFileSync(path.join(out, s + '.jpg'), Buffer.from(d[0].split(',')[1], 'base64')); stats[s] = d[1];
      console.log(s, JSON.stringify(d[1]));
    }
    await p.close();
  }
} catch (e) { console.error(e.message); code = 1; } finally { await b.close(); srv.close(); }
fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify(stats));
process.exit(code);
