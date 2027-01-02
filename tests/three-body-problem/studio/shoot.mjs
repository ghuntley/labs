// Renders fixed comparison shots of the game and lays them out for review.
//   node tests/three-body-problem/studio/shoot.mjs OUT [--q high] [--size 960x540] [--only REGEX] [--list FILE | --all open] [--before DIR]
//   node tests/three-body-problem/studio/shoot.mjs OUT --shot "name scene mode [cover=3] [cam=x,y,z/x,y,z/fov] [size=WxH]"
// Modes: open | talk:N[:S] | line:N[:S] | beat | <kind>:nth:S   (S seconds into it).
// Bench shots: "name @models a,b,c [ry=0.6]", "name @faces a,b,c [ry=0.3]" and "name @people wang,shi [close=1|2] [ry=0.3] [clip=sit] [face=smile:1,aa:0.5]".
// --before DIR writes before/after sheets beside the new shots. --compare DIR1 DIR2 only builds those sheets.
// Needs playwright-core (NODE_PATH) and Chrome (CHROME).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..');
const argv = process.argv.slice(2), opt = {}, shots = []; let out;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--shot') shots.push(argv[++i]); else if (a === '--compare') opt.compare = [argv[++i], argv[++i]];
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i]; else out = a;
}
out = path.resolve(out || '/tmp/shots'); fs.mkdirSync(out, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const game = opt.game ? path.resolve(opt.game) : path.join(root, 'games/three-body-problem');
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  const f = p === '/studio.html' ? path.join(here, 'page.html') : p.startsWith('/games/three-body-problem/') ? path.join(game, p.slice(26)) : p.startsWith('/@') ? p.slice(2) : path.join(root, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); });
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const exe = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => f && fs.existsSync(f));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const [W, H] = (opt.size || '960x540').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H } }); page.setDefaultTimeout(300000);
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERR', e.message); });
page.on('console', m => { const t = m.text(); if (/GL Driver|Failed to load resource/.test(t)) return; if (m.type() === 'error' || m.type() === 'warning') { errors.push(t.slice(0, 300)); console.log(m.type(), t.slice(0, 2000)); } });
page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.log(r.status(), r.url()); });
await page.goto(`${base}/studio.html?q=${opt.compare ? 'min' : opt.q || 'high'}`); await page.waitForFunction(() => window.ready);
const save = (f, u) => fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
const url = f => '/@' + path.resolve(f);
async function sheets(cells, prefix, cols, w, per) {
  for (let i = 0; i * per < cells.length; i++) { const f = path.join(out, `_${prefix}-${i}.jpg`); save(f, await page.evaluate(([c, n, w]) => sheet(c, n, w), [cells.slice(i * per, (i + 1) * per), cols, w])); console.log(f); }
}
const list = d => fs.readdirSync(d).filter(f => f.endsWith('.jpg') && !f.startsWith('_')).sort();
async function compare(a, b, names) {
  const cells = names.filter(f => fs.existsSync(path.join(a, f))).flatMap(f => [[url(path.join(a, f)), 'before ' + f.slice(0, -4)], [url(path.join(b, f)), 'after']]);
  await sheets(cells, 'cmp', 2, 640, 6);
}
if (opt.compare) { await compare(...opt.compare.map(d => path.resolve(d)), list(opt.compare[1])); }
else {
  let lines = shots.length ? shots : opt.all ? (await page.evaluate(() => SC)).map((k, i) => `${String(i).padStart(2, '0')}_${k.replace('/', '_')} ${k} ${opt.all}`) : fs.readFileSync(opt.list || path.join(here, 'shots.txt'), 'utf8').split('\n');
  lines = lines.map(l => l.trim()).filter(l => l && !l.startsWith('#') && (!opt.only || new RegExp(opt.only).test(l)));
  const stats = {}, done = []; let cur = `${W}x${H}`;
  for (const l of lines) {
    const [name, key, mode, ...rest] = l.split(/\s+/), o = Object.fromEntries(rest.map(r => r.split('=')));
    const sz = o.size || `${W}x${H}`;
    if (sz !== cur) { cur = sz; const [w, h] = sz.split('x').map(Number); await page.setViewportSize({ width: w, height: h }); await page.evaluate(([w, h]) => size(w, h), [w, h]); }
    const t = Date.now();
    try {
      const { url: u, ...st } = await page.evaluate(([k, m, o]) => k === '@models' ? models(m.split(','), o.ry === undefined ? 0.6 : +o.ry)
        : k === '@faces' ? faces(m.split(','), { ry: o.ry === undefined ? 0.3 : +o.ry, face: o.face && Object.fromEntries(o.face.split(',').map(p => [p.split(':')[0], +p.split(':')[1]])) })
        : k === '@people' ? people(m.split(','), { close: +(o.close || 0), ry: o.ry === undefined ? 0.3 : +o.ry, clip: o.clip, t: +(o.t || 1), face: o.face && Object.fromEntries(o.face.split(',').map(p => [p.split(':')[0], +p.split(':')[1]])) })
        : go(k, m, o), [key, mode, o]);
      save(path.join(out, name + '.jpg'), u); done.push(name + '.jpg'); stats[name] = { key, mode, ...st, ms: Date.now() - t };
      console.log(name.padEnd(14), `${st.at.padEnd(26)} mean ${st.mean} p5 ${st.p5} p95 ${st.p95} sat ${st.sat} calls ${st.calls} ktris ${st.ktris} ${Date.now() - t}ms`);
    } catch (e) { errors.push(e.message); console.log('FAIL', name, e.message.slice(0, 600)); }
  }
  const sf = path.join(out, 'stats.json'); fs.writeFileSync(sf, JSON.stringify({ ...(fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf)) : {}), ...stats }, null, 1));
  if (opt.before) await compare(path.resolve(opt.before), out, done); else if (done.length > 1) await sheets(done.map(f => [url(path.join(out, f)), f.slice(0, -4)]), 'sheet', 3, 560, 12);
}
await browser.close(); server.close();
if (errors.length) { console.log(errors.length, 'errors'); process.exitCode = 1; }
