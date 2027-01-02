// Captures the fixed comparison shots of the visual overhaul.
//   node tests/blindsight/bench/bench.mjs <outdir> [--only regex] [--tag a,b] [--all] [--list file.json]
//        [--q high] [--size 1280x720] [--root <repo>] [--args 'x=1'] [--settle N] [--strip N --gap s] [--force] [--hud]
//   --sweep visits every scene once (and with --games every challenge) instead of the fixed list.
// Shots tagged "extra" are skipped unless --all, --only or --tag asks for them.
// A shot: { id, scene, tags, o: options for __TRAILER__.scene, at: seconds after the trigger,
//   cam: options for __TRAILER__.shot, face: { on, d, a, h, dy, fov, dof } a close camera around an actor's eyes,
//   size: [w, h], strip, gap, eval: JS over (A, V, g) }
// Needs playwright-core (NODE_PATH, $PW or /tmp/pw) and Chrome ($CHROME).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { createServer } from 'node:http';

const here = dirname(import.meta.filename), req = createRequire(import.meta.url);
let pw;
for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core', '/tmp/wit/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const [out, ...av] = process.argv.slice(2), A = {};
if (!out) { console.error('usage: bench.mjs <outdir> [options]'); process.exit(1); }
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const root = resolve(A.root || resolve(here, '../../..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.avif': 'image/avif' };
const srv = createServer(async (q, res) => {
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = resolve(root, '.' + p);
    if (!f.startsWith(root)) throw 0;
    if ((await stat(f)).isDirectory()) f += '/index.html';
    const b = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));

async function sweep() {
  const C = await import(root + '/games/blindsight/js/campaign.js'), out = [];
  for (const s0 of C.SCENES) {
    const s = await C.loadScene(s0.i), L = C.linesOf(s), n = String(s0.i + 1).padStart(2, '0');
    const talk = s.steps.filter(t => t.body).flatMap(t => t.body).filter(l => l.t);
    const l = talk.find(l => l.w !== 'n' && l.w !== 'siri' && s.cast.some(c => c.who === l.w)) || talk[0];
    out.push({ id: `${n}-${s.id}`, scene: s.id, o: l ? { line: l.t.slice(0, 24), voice: false } : {}, at: 1.2 });
    if (A.games) for (const t of s.steps) if (t.k === 'game') out.push({ id: `${n}-${s.id}-${t.id}`, scene: s.id, o: { game: t.id, skip: 3 }, at: 0.8 });
  }
  return out;
}
let list = A.sweep ? await sweep() : JSON.parse(readFileSync(A.list || here + '/shots.json', 'utf8'));
if (A.sweep && !A.size) A.size = '640x360';
if (A.only) list = list.filter(s => new RegExp(A.only).test(s.id));
if (A.tag) list = list.filter(s => A.tag.split(',').some(t => s.tags?.includes(t)));
if (!A.only && !A.tag && !A.all && !A.list && !A.sweep) list = list.filter(s => !s.tags?.includes('extra'));
const [W, H] = (A.size || '1280x720').split('x').map(Number);
mkdirSync(out, { recursive: true });

const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const gl = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu'] : [];
const browser = await pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...gl] });
let page, size = '', n = 0, bad = 0, logs = [];
async function open(w, h) {
  await page?.close().catch(() => {});
  page = await browser.newPage({ viewport: { width: w, height: h } }); size = `${w}x${h}`; n = 0;
  page.setDefaultTimeout(300000);
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) logs.push('[error] ' + m.text().slice(0, 1200)); });
  page.on('response', r => { if (r.status() >= 400) logs.push(`[${r.status()}] ${new URL(r.url()).pathname}`); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/blindsight/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
  await page.waitForFunction(() => window.__TRAILER__, null, { timeout: 120000 });
}

function shoot([s, settle, hud, strip, gap]) {
  return (async () => {
    const A = window.__TRAILER__, V = A.view, R = V.R, T = A.THREE;
    const o = { seed: 7, warm: 0.6, voice: !!s.o?.line, ...s.o };
    if (hud) o.hud = true;
    await A.scene(s.scene, o);
    const g = A.game;
    if (o.line && !g.line?.t.includes(o.line)) throw new Error('never reached line');
    if (o.game && !g.game) throw new Error('never reached game');
    if (s.cam) A.camera(s.cam);
    if (s.face) {
      const F = s.face, a = g.byId[F.on] || g.actor(F.on);
      if (!a) throw new Error('no actor ' + F.on);
      const e = V.eyeOf(a).clone(), yaw = (F.abs ?? a.yaw) + (F.a || 0), d = F.d || 1.1;
      const pos = new T.Vector3(e.x + Math.sin(yaw) * d, e.y + (F.h || 0), e.z + Math.cos(yaw) * d), look = e.clone(); look.y += F.dy ?? -0.06;
      A.camera(() => ({ pos, look, fov: F.fov || 30, dof: F.dof ?? 0.5, k: 1000 }));
    }
    if (s.eval) await new Function('A', 'V', 'g', `return (async()=>{${s.eval}})()`)(A, V, g);
    A.skip(s.at ?? 1.0);
    // stills wait out a blink
    if (!((s.strip ?? strip) > 1)) for (let i = 0; i < 30 && [...V.figs.values()].some(f => f.actor?.face?.blink >= 0 && f.root.visible); i++) A.skip(1 / 60);
    await R.ready?.();
    const N = R.settleFrames ? (settle ?? R.settleFrames) : 0;
    for (let i = 0; i < N; i++) A.step(0);
    const src = document.getElementById('scene'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const info = R.r?.info; let calls = 0, tris = 0;
    const grab = () => {
      if (info) { info.autoReset = false; info.reset(); }
      A.step(N ? 0 : 1 / 60);
      if (info) { calls = info.render.calls; tris = info.render.triangles; info.autoReset = true; }
      c.getContext('2d').drawImage(src, 0, 0);
    };
    let img = c; const K = s.strip ?? strip;
    if (K > 1) {
      const cols = Math.min(3, K), w = Math.round(src.width / 2), h = Math.round(src.height / 2);
      img = document.createElement('canvas'); img.width = w * cols; img.height = h * Math.ceil(K / cols);
      for (let i = 0; i < K; i++) {
        if (i) { const k = Math.max(1, Math.round((s.gap ?? gap) * 30)); if (N) for (let j = 0; j < k; j++) A.step(1 / 30); else A.skip(k / 30); }
        grab(); img.getContext('2d').drawImage(c, (i % cols) * w, Math.floor(i / cols) * h, w, h);
      }
    } else grab();
    return { img: o.hud ? null : img.toDataURL('image/jpeg', 0.92), st: { set: `${g.L.id}.${g.L.lookName}`, calls, tris, tex: info?.memory.textures, geo: info?.memory.geometries, ...(R.stats?.() || {}) } };
  })();
}

for (const s of list) {
  const f = `${out}/${s.id}.jpg`; if (existsSync(f) && !A.force) continue;
  const [w, h] = s.size && !A.size ? s.size : [W, H];
  if (size !== `${w}x${h}` || ++n > 14) await open(w, h);
  const t0 = Date.now(); logs = [];
  try {
    const r = await page.evaluate(shoot, [s, A.settle === undefined ? undefined : +A.settle, !!A.hud, +(A.strip || 0), +(A.gap || 0.25)]);
    if (r.img) writeFileSync(f, Buffer.from(r.img.split(',')[1], 'base64')); else await page.screenshot({ path: f, type: 'jpeg', quality: 92 });
    const line = JSON.stringify({ id: s.id, ms: Date.now() - t0, ...r.st, logs: [...new Set(logs)].slice(0, 5) });
    appendFileSync(`${out}/log.jsonl`, line + '\n'); console.log(line);
    if (A.strict && logs.length) bad++;
  } catch (e) { bad++; console.log('FAIL', s.id, String(e.message).slice(0, 400), logs.slice(0, 3).join(' ')); size = ''; }
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
