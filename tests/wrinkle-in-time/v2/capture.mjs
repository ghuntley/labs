#!/usr/bin/env node
// One command for an improvement loop: captures the fixed shots, measures them, and lays them out
// beside the baseline and the previous capture.
//
//   node tests/wrinkle-in-time/v2/capture.mjs [outdir] [options]
//
//   (no outdir)          next numbered folder in $WIT_LOOPS (default /tmp/wrinkle-in-time/loops)
//   --only a,#face,-it   shots by id, #tag or #set; -id leaves one out
//   --fast               640x360 instead of 1280x720
//   --scene id[:what]    any moment instead of the list: woods, woods:walk, dome:pulse, "lab@some words"
//   --sweep              every scene, walk and challenge at 480x270 on medium; flags broken frames
//   --motion [sec]       also a strip of frames over time for each shot; --video [sec] records an MP4 as well
//   --try 'js'           run code in the page after loading (T, view, g, ctx in scope); repeat to compare variants
//   --against dir        compare with this folder instead of the previous capture
//   --baseline dir       folder of baseline frames (default: the project store, or captured once on demand)
//   --root dir           capture another checkout; --rev <sha> does so through a temporary worktree
//   --tier high  --size WxH  --gfx webgl|webgpu  --jobs n  --settle n  --max n  --query k=v  --shots file
//   --force              ignore cached frames;  --no-sheets;  --format jpg|png
//
// Writes <id>.jpg, manifest.json, metrics.json, report.md, sheet.jpg and compare-N.jpg (baseline | previous | now).
// Frames of unchanged code come from a cache. The kit's studio tools measure the frames when they can be had.
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const self = fileURLToPath(import.meta.url), here = path.dirname(self), repo = path.resolve(here, '../../..');
const args = process.argv.slice(2);
const VALUED = new Set(['only', 'scene', 'try', 'against', 'baseline', 'root', 'rev', 'tier', 'size', 'gfx', 'jobs', 'settle', 'query', 'shots', 'format', 'max']);
const FLAGS = new Set(['fast', 'sweep', 'force', 'no-sheets', 'help']);
const opt = {}, tries = [], moments = [], rest = [];
const die = m => { console.error(m); process.exit(1); };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) { rest.push(a); continue; }
  const k = a.slice(2);
  if (k === 'motion' || k === 'video') { opt.motion = /^[\d.]+$/.test(args[i + 1] || '') ? +args[++i] : 2; if (k === 'video') opt.video = true; }
  else if (k === 'try') tries.push(args[++i]);
  else if (k === 'scene') moments.push(...args[++i].split(','));
  else if (VALUED.has(k)) opt[k] = args[++i];
  else if (FLAGS.has(k)) opt[k] = true;
  else die(`unknown option ${a}; see --help`);
}
if (opt.help) { console.log(fs.readFileSync(self, 'utf8').split('\n').slice(1, 21).map(l => l.slice(3)).join('\n')); process.exit(0); }

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const sha = (...p) => { const h = createHash('sha1'); for (const x of p) h.update(x); return h.digest('hex').slice(0, 12); };
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeData = (f, url) => fs.writeFileSync(f, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
const mkdir = d => { fs.mkdirSync(d, { recursive: true }); return d; };

const HOME = process.env.WIT_HOME || path.join(os.tmpdir(), 'wrinkle-in-time');
const LOOPS = path.resolve(process.env.WIT_LOOPS || path.join(HOME, 'loops')), CACHE = mkdir(path.join(HOME, 'cache'));
const STORE = process.env.WIT_STORE || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/games/wrinkle-in-time';
const list = readJson(path.resolve(opt.shots || path.join(here, 'shots.json')));
const KIT = process.env.KIT_HOME || '/tmp/kit';
const BASE_REV = readJson(path.join(here, 'baseline-save.json'), {}).commit;

function checkout(rev) {
  const full = git(repo, 'rev-parse', rev);
  for (const l of git(repo, 'worktree', 'list', '--porcelain').split('\n\n')) { const d = /worktree (.+)/.exec(l)?.[1]; if (d && l.includes('HEAD ' + full) && d !== repo && fs.existsSync(d)) return d; }
  const d = path.join(HOME, 'wt-' + full.slice(0, 8));
  git(repo, 'worktree', 'add', '--detach', '--no-checkout', d, full);
  git(d, 'sparse-checkout', 'set', '--no-cone', '/games/*', '!/games/*/', `/games/${list.game}/`, '/games/skyspine/vendor/');
  git(d, 'checkout', '-q', full);
  return d;
}

const root = opt.rev ? checkout(opt.rev) : path.resolve(opt.root || repo), other = root !== repo;
const sweep = !!opt.sweep, kind = sweep ? 'sweep' : moments.length || tries.length ? 'look' : 'loop';
const tier = opt.tier || (sweep ? 'medium' : 'high'), size = opt.size || (sweep ? '480x270' : opt.fast ? '640x360' : '1280x720'), fmt = opt.format || 'jpg';
const query = [opt.query, opt.gfx && `gfx=${opt.gfx}`].filter(Boolean).join('&');
const DEVICES = { phone: '390x844', 'phone-landscape': '844x390', tablet: '820x1180', desktop: size };

// ---------------------------------------------------------------- which shots
const C = await import(pathToFileURL(path.join(repo, 'games', list.game, 'js/campaign.js')).href);
const sets = {}; for (const s of C.SCENES) sets[s.id] = sets[s.key] = (await C.loadScene(s.i)).set;
const setOf = s => sets[s.scene] || s.scene;
const expectOf = s => (['cosmos', 'void', 'summit'].includes(sets[s.id]) ? ['dark'] : sets[s.id] === 'flat' ? ['stylised'] : []);
function moment(spec) {
  const [head, line] = spec.split('@'), [scene, what] = head.split(':'), s = C.sceneById(scene);
  if (!s) die(`no scene ${scene}. Scenes: ${C.SCENES.map(s => s.id).join(' ')}`);
  const opts = line ? { line } : what === 'walk' ? { walk: true, skip: 1 } : what ? { game: what === 'game' ? true : what, skip: 2 } : {};
  return { id: spec.replace(/[^\w.-]+/g, '-').slice(0, 60), label: spec, scene, opts, expect: expectOf(s) };
}
async function everything() {
  const out = [];
  for (const s of C.SCENES) {
    const sc = await C.loadScene(s.i), add = (id, label, opts) => out.push({ id, label: `${s.ch.n} ${label}`, scene: s.id, opts, expect: expectOf(s) });
    add(s.id, s.id, {});
    if (sc.steps.some(st => st.k === 'explore')) add(`${s.id}-walk`, `${s.id} walk`, { walk: true, skip: 1 });
    for (const st of sc.steps) if (st.k === 'game') add(`${s.id}-${st.id}`, `${s.id} ${st.id}`, { game: st.id, skip: 2 });
  }
  return out;
}
let shots = (sweep ? await everything() : moments.length ? moments.map(moment) : list.shots).map(s => ({ ...list.defaults, ...s }));
if (opt.only) {
  const want = opt.only.split(','), hit = (s, w) => (w[0] === '#' ? (s.tags || []).includes(w.slice(1)) || setOf(s) === w.slice(1) : s.id === w);
  const yes = want.filter(w => w[0] !== '-'), no = want.filter(w => w[0] === '-').map(w => w.slice(1));
  for (const w of yes) if (!shots.some(s => hit(s, w))) console.error(`nothing matches ${w}`);
  shots = shots.filter(s => (!yes.length || yes.some(w => hit(s, w))) && !no.some(w => hit(s, w)));
}
if (opt.max) shots = shots.slice(0, +opt.max);
if (tries.length) shots = shots.flatMap(s => [{ ...s, of: s.id }, ...tries.map((code, i) => ({ ...s, id: `${s.id}.try${i + 1}`, of: s.id, label: `try ${i + 1}`, code }))]);
if (!shots.length) die('no shots');

// ---------------------------------------------------------------- where to
const numbered = () => (fs.existsSync(LOOPS) ? fs.readdirSync(LOOPS).filter(d => /^\d+$/.test(d)).sort() : []);
const out = path.resolve(rest[0] || (kind === 'loop' ? path.join(LOOPS, String(+(numbered().pop() || 0) + 1).padStart(3, '0')) : path.join(HOME, kind)));
if (!rest[0] && kind !== 'loop') fs.rmSync(out, { recursive: true, force: true });
mkdir(out);
for (const f of fs.readdirSync(out)) if (/^(sheet|compare)(-\d+)?\.jpg$|^metrics\.md$/.test(f)) fs.rmSync(path.join(out, f));

// ---------------------------------------------------------------- serving and browsers
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
// The kit's studio tools, for their metrics and cameras. This runner works without them.
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
let studioDir = [path.join(repo, 'tests/book-kit/tools/studio'), path.join(KIT, 'lib/studio')].find(d => fs.existsSync(path.join(d, 'lib/survey.mjs')));
if (!studioDir && hasFfmpeg) {
  const inst = path.resolve(STORE, '../../library/studio/install.sh');
  if (fs.existsSync(inst) && spawnSync('sh', [inst]).status === 0) studioDir = path.join(KIT, 'lib/studio');
}
let studio = null;
if (studioDir && hasFfmpeg) try { studio = await import(pathToFileURL(path.join(studioDir, 'lib/survey.mjs')).href); } catch { studio = null; }
if (opt.video && !hasFfmpeg) die('--video needs ffmpeg');

const served = [];
const urlOf = f => { const d = path.dirname(f); let i = served.indexOf(d); if (i < 0) i = served.push(d) - 1; return `/__files/${i}/${encodeURIComponent(path.basename(f))}`; };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/__darkroom') { s.writeHead(200, { 'content-type': 'text/html' }); s.end('<!doctype html><title>darkroom</title>'); return; }
  let f;
  if (u.startsWith('/__files/')) { const [, , i, name] = u.split('/'); f = path.join(served[+i], name); }
  else if (u.startsWith('/__studio/game/')) f = path.join(here, u.slice(15));
  else if (u.startsWith('/__studio/shared/') && studioDir) f = path.join(studioDir, 'shared', path.basename(u));
  else f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const origin = `http://localhost:${srv.address().port}`;

function playwright() {
  const K = KIT, from = d => createRequire(path.join(d, 'x.js'))('playwright-core');
  for (const d of [process.env.KIT_NODE, path.join(K, 'node_modules'), path.join(repo, 'node_modules')].filter(Boolean)) { try { return from(d); } catch { /* next */ } }
  console.log('installing playwright-core'); execFileSync('npm', ['i', '--silent', '--prefix', K, 'playwright-core'], { stdio: 'inherit' });
  return from(path.join(K, 'node_modules'));
}
const { chromium } = playwright();
const chrome = [process.env.CHROME_BIN, process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => f && fs.existsSync(f));
const mesa = ['/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0', '/usr/lib/aarch64-linux-gnu/libEGL_mesa.so.0', '/usr/lib64/libEGL_mesa.so.0'].some(f => fs.existsSync(f));
// Mesa's software GL is several times faster than SwiftShader.
const GL = opt.gfx === 'webgpu' ? process.env.KIT_CHROME_FLAGS || '--enable-unsafe-webgpu --enable-unsafe-swiftshader --use-webgpu-adapter=swiftshader --use-angle=swiftshader --use-vulkan=swiftshader --enable-features=Vulkan --ignore-gpu-blocklist'
  : mesa ? '--ignore-gpu-blocklist --use-gl=angle --use-angle=gl-egl --enable-unsafe-swiftshader' : '--ignore-gpu-blocklist --enable-unsafe-swiftshader --use-angle=swiftshader';
const launch = () => chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-gpu-watchdog', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(process.env.GL_ARGS || GL).split(' ')] });

let lab;
async function darkroom(fn, ...a) {
  lab ||= (async () => { const b = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] }); const p = await b.newPage(); await p.goto(origin + '/__darkroom'); await p.evaluate(async () => { window.D = await import('/__studio/game/darkroom.mjs'); }); return { b, p }; })();
  return (await lab).p.evaluate(([fn, a]) => window.D[fn](...a), [fn, a]);
}

// ---------------------------------------------------------------- what identifies a frame
function fingerprint(dir) {
  const h = createHash('sha1'), top = path.join(dir, 'games', list.game);
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const f = path.join(d, e.name), rel = path.relative(top, f);
      if (e.isDirectory()) { if (!/^assets\/(voice|audio|fonts)$/.test(rel)) walk(f); } else h.update(rel).update(fs.readFileSync(f));
    }
  };
  walk(top); h.update(fs.readFileSync(path.join(here, 'adapter.mjs')));
  return h.digest('hex').slice(0, 12);
}
const commit = git(root, 'rev-parse', '--short=8', 'HEAD'), dirty = !!git(root, 'status', '--porcelain', '--', `games/${list.game}`), print = fingerprint(root);
const dims = s => (s.size || DEVICES[s.device] || size).split('x').map(Number);
const pageOf = s => `${s.tier || tier} ${dims(s).join(' ')}`;
const keyOf = ({ label, tags, pick, ref, note, group, of, ...s }) => sha(JSON.stringify([s, print, pageOf(s), query, fmt, opt.settle, opt.motion, opt.video]));

// ---------------------------------------------------------------- in the page
async function drive({ shot, tier, type, settle, motion, cams }) {
  let A = window.__cap;
  if (!A) {
    const mod = (await import('/__studio/game/adapter.mjs')).default;
    const ctx = { T: window.__TRAILER__, tier, width: innerWidth, height: innerHeight, import: p => import(new URL(p, location.href).href) };
    A = window.__cap = { ctx, a: typeof mod === 'function' ? await mod(ctx) : mod, C: cams ? await import('/__studio/shared/camera.mjs').catch(() => null) : null };
    await A.a.init?.(ctx);
  }
  const { a, ctx, C } = A, T = ctx.T; ctx.shot = shot; ctx.view = T.view;
  // The same order as the studio tools, so both frame a shot alike.
  const t00 = performance.now();
  await a.load(shot, ctx); ctx.g = T.game;
  a.hud?.(!!shot.hud, ctx);
  a.step(1 / 60, { speed: 1, draw: false }, ctx);
  const loadMs = Math.round(performance.now() - t00);
  if (shot.code) await new (Object.getPrototypeOf(async () => {}).constructor)('T', 'view', 'g', 'ctx', shot.code)(T, T.view, T.game, ctx);
  if (shot.at) a.skip(shot.at, ctx);
  const eng = a.engine?.(ctx);
  if (eng?.impl?.prepare) await eng.impl.prepare();
  await a.settle?.(ctx);
  const c = shot.cam, own = c && c !== 'game'; let t = 0;
  if (own) {
    if (c.native) a.nativeCamera(c.native, ctx);
    else if (C) { const f = C.makeCamera(c, { dur: motion?.dur || 3, aspect: innerWidth / innerHeight, ctx, actor: w => C.pickActor(a.actors(ctx), w), clamp: (x, y) => a.clampCamera(x, y, ctx) }); f(0); a.camera(() => f(t), ctx); }
    else if (c.pos) a.camera(() => c, ctx);
    else if (c.face) a.nativeCamera(c, ctx);
    else throw new Error('this camera needs the studio tools; use a fixed or native camera');
  }
  for (const x of shot.actions || []) await a.actions[x.do](x.args, ctx);
  if (eng?.impl?.cut) { if (own) a.step(1 / 60, { speed: 1, draw: false }, ctx); eng.impl.cut(); }
  const g = a.graphics(ctx), R = T.view.R, info = R.stats ? null : g.renderer?.info, gl = g.renderer?.isWebGLRenderer ? g.renderer.getContext() : null;
  let stats = {};
  const draw = dt => {
    if (info) { info.autoReset = false; info.reset(); }
    const t0 = performance.now(); a.step(dt, { speed: 1, draw: true }, ctx);
    if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const ms = performance.now() - t0; stats = a.stats(ctx); if (info) info.autoReset = true;
    return ms;
  };
  const grab = () => (R.capture ? R.capture(type, 0.92) : gl ? g.canvas.toDataURL(type, 0.92) : eng.impl.capture(type, { quality: 0.92 }));
  // Temporal effects need several frames to settle. The old renderer needs one.
  const n = settle || (eng && !eng.embedded ? shot.settle ?? 16 : 1);
  let frameMs = 0;
  for (let i = 0; i < n; i++) frameMs = draw(i ? 0 : 1 / 60);
  const first = stats, r3 = v => v.toArray().map(x => +x.toFixed(3));
  const cam = { pos: r3(g.camera.position), look: r3(T.view.camAt), fov: +g.camera.fov.toFixed(1) };
  const data = await grab(), state = a.state(ctx), frames = [];
  if (motion) for (let i = 0; i < motion.frames; i++) {
    if (!i) { frames.push(data); continue; }
    const gap = motion.dur / (motion.frames - 1), long = gap > 0.1;
    if (long) a.skip(gap - 1 / 60, ctx);
    t += gap; draw(long ? 1 / 60 : gap); frames.push(await grab());
  }
  return { data, frames, stats: first, frameMs: Math.round(frameMs), loadMs, cam, state, backend: eng?.backend || 'gl' };
}

// ---------------------------------------------------------------- capture
const t00 = Date.now(), done = new Map(), queue = [], failed = [];
const metaOf = s => ({ label: s.label, tags: s.tags || [], group: s.group || setOf(s), of: s.of, pick: s.pick, ref: s.ref, expect: s.expect, hud: !!s.hud, device: s.device, tier: s.tier || tier });
for (const s of shots) {
  const k = keyOf(s), hit = !opt.force && readJson(path.join(CACHE, k + '.json'));
  if (hit && fs.existsSync(path.join(CACHE, `${k}.${fmt}`))) {
    fs.copyFileSync(path.join(CACHE, `${k}.${fmt}`), path.join(out, hit.file));
    for (const x of [hit.motion?.strip, hit.motion?.video]) if (x) fs.copyFileSync(path.join(CACHE, k + x.slice(s.id.length)), path.join(out, x));
    done.set(s.id, { ...hit, ...metaOf(s), cached: true });
  } else queue.push(s);
}
const cached = done.size;
// Shots in one place share models and compiled shaders, so each place goes whole to one worker, costliest first.
const past = readJson(path.join(HOME, 'cost.json'), {}), groups = new Map();
for (const s of queue) { const k = `${pageOf(s)} ${setOf(s)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
const cost = g => g.reduce((a, s) => a + (past[s.id] || 8000), 0);
const work = [...groups.values()].sort((a, b) => cost(b) - cost(a));
// Memory held by a balloon that gives way under pressure counts as free.
function freeGB() {
  const read = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''), num = (t, k) => Number(new RegExp(`^${k}:?\\s+(\\d+)`, 'm').exec(t)?.[1] || 0);
  let free = num(read('/proc/meminfo'), 'MemAvailable') * 1024 || os.freemem();
  const vm = read('/proc/vmstat'), dev = '/sys/bus/virtio/devices';
  if (fs.existsSync(dev) && fs.readdirSync(dev).some(d => read(`${dev}/${d}/device`).trim() === '0x0005' && read(`${dev}/${d}/features`)[2] === '1')) free += Math.max(0, num(vm, 'balloon_inflate') - num(vm, 'balloon_deflate')) * 4096;
  return Math.min(free, os.totalmem()) / 1e9;
}
const cores = os.cpus().length;
const jobs = Math.min(work.length, +(opt.jobs || Math.max(1, Math.min(4, Math.ceil(cores / 2) + (cores >= 4 ? 1 : 0), Math.floor(freeGB() / 2)))));
if (queue.length) console.log(`capturing ${queue.length} on ${tier} at ${size} with ${jobs} browser${jobs > 1 ? 's' : ''}${cached ? ` (${cached} cached)` : ''}`);

async function worker() {
  let b, page, cur, used = 0, errors = [];
  const close = async () => { await b?.close().catch(() => {}); b = page = cur = null; };
  const open = async s => {
    const [W, H] = dims(s);
    b ||= await launch(); await page?.close().catch(() => {});
    cur = pageOf(s); used = 0;
    page = await b.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 600)); });
    await page.goto(`${origin}/games/${list.game}/?trailer=1&q=${s.tier || tier}&${query}`);
    await page.waitForFunction(() => window.__TRAILER__ || document.body.dataset.screen === 'error', null, { timeout: 120000 });
    if (!await page.evaluate(() => !!window.__TRAILER__)) throw new Error('game failed to start ' + errors.join('; '));
  };
  while (work.length) {
    const i = Math.max(0, work.findIndex(g => pageOf(g[0]) === cur));
    for (const shot of work.splice(i, 1)[0]) {
      const [W, H] = dims(shot), t0 = Date.now(), motion = opt.video ? { dur: opt.motion, frames: Math.round(opt.motion * 20) + 1 } : opt.motion ? { dur: opt.motion, frames: 6 } : null;
      for (let attempt = 0; ; attempt++) {
        try {
          errors = [];
          if (!page || cur !== pageOf(shot) || used >= 30) await open(shot);
          errors = []; used++;
          let timer;
          const r = await Promise.race([page.evaluate(drive, { shot, tier: shot.tier || tier, type: fmt === 'png' ? 'image/png' : 'image/jpeg', settle: +opt.settle || 0, motion, cams: !!studioDir }), new Promise((_, no) => { timer = setTimeout(() => no(new Error('timed out')), 600000); })]).finally(() => clearTimeout(timer));
          const file = `${shot.id}.${fmt}`, f = path.join(out, file), k = keyOf(shot);
          if (shot.hud) { // hold the frame on screen beneath the HUD
            await page.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); im.id = '__still'; im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; document.getElementById('scene').after(im); }, r.data);
            await page.screenshot({ path: f, ...(fmt === 'jpg' ? { quality: 92 } : {}) });
            await page.evaluate(() => document.getElementById('__still').remove());
          } else writeData(f, r.data);
          let mo;
          if (r.frames.length) {
            mo = { dur: motion.dur, frames: 6, strip: `${shot.id}.strip.jpg` };
            const six = Array.from({ length: 6 }, (_, j) => r.frames[Math.round(j * (r.frames.length - 1) / 5)]);
            writeData(path.join(out, mo.strip), await darkroom('sheet', six.map((src, j) => ({ src, label: `${(j * motion.dur / 5).toFixed(1)}s` })), { cols: 3, width: 480, title: shot.label || shot.id }));
            if (opt.video) {
              mo.video = `${shot.id}.mp4`;
              execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '20', '-i', 'pipe:0', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(out, mo.video)],
                { input: Buffer.concat(r.frames.map(u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'))) });
            }
            for (const x of [mo.strip, mo.video]) if (x) fs.copyFileSync(path.join(out, x), path.join(CACHE, k + x.slice(shot.id.length)));
          }
          const metrics = await darkroom('measure', urlOf(f), shot.expect || []);
          delete r.data; delete r.frames;
          const e = { id: shot.id, ...metaOf(shot), file, motion: mo, width: W, height: H, ms: Date.now() - t0, ...r, metrics, errors: [...errors] };
          done.set(shot.id, e); past[shot.id] = e.ms;
          if (!errors.length) { fs.copyFileSync(f, path.join(CACHE, `${k}.${fmt}`)); fs.writeFileSync(path.join(CACHE, k + '.json'), JSON.stringify(e)); }
          if (shot.code) cur = null; // an experiment may leave the page changed
          console.log(`  ${shot.id}: ${(e.ms / 1000).toFixed(1)}s  ${r.stats.calls} calls  ${Math.round(r.stats.tris / 1e3)}k tris  ${[...(studio ? [] : metrics.flags), ...errors].join(' | ')}`);
          break;
        } catch (err) {
          const msg = err.message.split('\n')[0]; await close();
          if (attempt >= 1 || /never reached|no actor|SyntaxError/.test(msg)) { failed.push({ id: shot.id, error: msg }); console.error(`  ${shot.id}: FAILED ${msg}`); break; }
        }
      }
    }
  }
  await close();
}
await Promise.all(Array.from({ length: jobs }, worker));
fs.writeFileSync(path.join(HOME, 'cost.json'), JSON.stringify(past));

// ---------------------------------------------------------------- compare
const all = shots.map(s => done.get(s.id)).filter(Boolean);
const frameIn = (d, id) => d && ['jpg', 'png'].map(x => path.join(d, `${id}.${x}`)).find(f => fs.existsSync(f));
const compare = kind === 'loop' && !other && !opt['no-sheets'];
let base = opt.baseline ? path.resolve(opt.baseline) : compare ? [path.join(STORE, 'baseline'), path.join(HOME, 'baseline')].find(d => fs.existsSync(path.join(d, 'manifest.json'))) : null;
if (compare && !base && BASE_REV && !opt.shots) {
  base = path.join(HOME, 'baseline'); console.log(`capturing the baseline at ${BASE_REV} once`);
  try { execFileSync(process.execPath, [self, base, '--rev', BASE_REV, '--no-sheets'], { stdio: 'inherit' }); } catch { base = null; }
}
let prev = opt.against ? path.resolve(opt.against) : null;
if (!prev && compare) prev = numbered().map(d => path.join(LOOPS, d)).filter(d => d !== out && (path.dirname(out) !== LOOPS || d < out) && fs.existsSync(path.join(d, 'manifest.json'))).reverse().find(d => all.some(s => frameIn(d, s.id))) || null;
for (const s of all) {
  const f = urlOf(path.join(out, s.file)), b = frameIn(base, s.id), p = frameIn(prev, s.id);
  if (b) s.vsBase = await darkroom('diff', urlOf(b), f);
  if (p) s.vsPrev = await darkroom('diff', urlOf(p), f);
}
const seconds = Math.round((Date.now() - t00) / 1000);
const manifest = { game: list.game, title: list.title, root, commit, dirty, print, tier, gfx: opt.gfx || 'webgl', size: size.split('x').map(Number), adapter: path.join(here, 'adapter.mjs'), list: path.resolve(opt.shots || path.join(here, 'shots.json')),
  created: new Date().toISOString(), seconds, info: { backend: all[0]?.backend || 'gl', tier }, comparedWith: { baseline: base || undefined, previous: prev || undefined }, failed, shots: all };
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(Object.fromEntries(all.map(s => [s.id, { ...s.metrics, vsBase: s.vsBase, vsPrev: s.vsPrev }])), null, 1));
// The studio's metrics are calibrated on current high-end games, so their verdicts win when available.
let verdict = '';
if (studio && all.length) try {
  const R = await studio.analyse(studio.readSet(out), { baseline: base ? studio.readSet(base) : null, compare: false });
  studio.saveReport(R, out); verdict = studio.brief(R);
  for (const r of R.shots) { const s = done.get(r.id); if (s && !r.failed) s.metrics = { ...s.metrics, sharpness: r.sharpness, flags: r.flags.filter(x => x.level !== 'info' && x.flag !== 'errors').map(x => x.flag) }; }
} catch (e) { console.error('studio metrics failed: ' + e.message); }

const name = s => s.label || s.id, flags = s => [...s.metrics.flags, ...(s.errors.length ? ['errors'] : [])];
const tile = (s, label) => ({ src: urlOf(path.join(out, s.file)), label: [label ?? name(s), ...flags(s)].join(' · '), warn: flags(s).length > 0 });
const made = [];
async function sheets(stem, rows, per, o) {
  for (let i = 0; i * per < rows.length; i++) {
    const f = `${stem}${rows.length > per ? '-' + (i + 1) : ''}.jpg`;
    writeData(path.join(out, f), await darkroom('sheet', rows.slice(i * per, (i + 1) * per).flat(), o)); made.push(f);
  }
}
if (!opt['no-sheets'] && all.length) {
  const title = `${list.title} · ${path.basename(out)} · ${commit}${dirty ? '+' : ''} · ${tier}`;
  if (tries.length) await sheets('sheet', [...new Set(all.map(s => s.of))].map(g => all.filter(s => s.of === g).map(s => tile(s))), 6, { cols: tries.length + 1, width: 640, title });
  else await sheets('sheet', all.map(s => tile(s)), sweep ? 48 : 24, { cols: sweep ? 8 : Math.min(4, all.length), width: sweep ? 320 : all.length <= 4 ? 800 : 480, title });
  const cols = [base && ['baseline', base], prev && ['previous', prev]].filter(Boolean);
  if (cols.length) {
    // whatever changed most since the last capture comes first
    const order = prev ? [...all].sort((a, b) => (b.vsPrev?.mae ?? 0) - (a.vsPrev?.mae ?? 0)) : all;
    const rows = order.map(s => [...cols.map(([l, d], i) => ({ src: frameIn(d, s.id) ? urlOf(frameIn(d, s.id)) : null, label: i ? l : `${name(s)} · ${l}` })), tile(s, 'now' + (s.vsPrev ? ` · ${Math.round(s.vsPrev.changed * 100)}% changed` : ''))]);
    await sheets('compare', rows, cols.length > 1 ? 6 : 8, cols.length > 1 ? { cols: 3, width: 560, title } : { cols: rows.length > 4 ? 4 : 2, width: 560, title });
  }
}

const avg = k => all.reduce((a, s) => a + (s.stats[k] || 0), 0) / Math.max(1, all.length);
const costs = `Mean ${avg('calls').toFixed(0)} draw calls, ${(avg('tris') / 1e6).toFixed(2)}M triangles.`;
fs.writeFileSync(path.join(out, 'report.md'), [`# ${list.title}: ${path.basename(out)}`, '', `${all.length} shots at ${commit}${dirty ? '+' : ''} on ${tier}, ${size}, in ${seconds}s. ${costs}`,
  ...(verdict ? ['', '```', verdict, '```', '', 'Full studio metrics: metrics.md', ''] : []),
  ...(base ? [`Baseline: ${base}`] : []), ...(prev ? [`Previous: ${prev}`] : []), '',
  '| shot | mean | p5 | p95 | contrast | sat | detail | calls | ktris | vs previous | vs baseline | flags |', '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...all.map(s => { const m = s.metrics; return `| ${s.id} | ${m.mean} | ${m.p5} | ${m.p95} | ${m.contrast} | ${m.saturation} | ${m.detail} | ${s.stats.calls} | ${Math.round(s.stats.tris / 1e3)} | ${s.vsPrev?.mae ?? ''} | ${s.vsBase?.mae ?? ''} | ${flags(s).join(' ')} |`; }),
  ...failed.map(f => `\nFAILED ${f.id}: ${f.error}`), ...all.filter(s => s.errors.length).map(s => `\nERRORS ${s.id}: ${s.errors.join(' | ')}`)].join('\n') + '\n');

const flagged = all.filter(s => flags(s).length);
console.log(`\n${all.length}/${shots.length} shots in ${seconds}s${cached ? ` (${cached} cached)` : ''}. ${costs}`);
if (prev) console.log('most changed: ' + all.filter(s => s.vsPrev).sort((a, b) => b.vsPrev.mae - a.vsPrev.mae).slice(0, 5).map(s => `${s.id} ${s.vsPrev.mae}`).join(', '));
if (verdict) console.log(verdict);
else if (flagged.length) console.log('flagged: ' + flagged.map(s => `${s.id} (${flags(s).join(', ')})`).join('; '));
console.log([path.join(out, 'report.md'), ...made.map(f => path.join(out, f))].join('\n'));
if (lab) await (await lab).b.close();
srv.close();
process.exit(failed.length ? 1 : 0);
