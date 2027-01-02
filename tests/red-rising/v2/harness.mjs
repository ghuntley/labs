// Browser, static server and image work shared by capture.mjs and loop.mjs.
// Needs playwright-core ($KIT_NODE or /tmp/kit/node_modules; installed on first use) and Chrome ($CHROME_BIN).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const WORK = process.env.RR_WORK || '/tmp/rr';
export const BASELINE = '8a28d168';
export const sha = (...parts) => { const h = crypto.createHash('sha1'); for (const p of parts) h.update(typeof p === 'string' || Buffer.isBuffer(p) ? p : JSON.stringify(p)); return h.digest('hex').slice(0, 12); };
export const git = (root, ...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
export const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (d !== undefined) return d; throw e; } };

export function args(argv = process.argv.slice(2), flags = []) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue; }
    const k = argv[i].slice(2);
    o[k] = flags.includes(k) || i + 1 >= argv.length || argv[i + 1].startsWith('--') ? true : argv[++i];
  }
  return o;
}

export function playwright() {
  const home = process.env.KIT_HOME || '/tmp/kit', mods = process.env.KIT_NODE || path.join(home, 'node_modules');
  if (!fs.existsSync(path.join(mods, 'playwright-core'))) {
    console.error(`installing playwright-core into ${path.dirname(mods)}`);
    fs.mkdirSync(path.dirname(mods), { recursive: true });
    execFileSync('npm', ['i', '--silent', '--prefix', path.dirname(mods), 'playwright-core'], { stdio: 'inherit' });
  }
  return createRequire(path.join(mods, 'x.js'))('playwright-core');
}

export function chrome() {
  const c = [process.env.CHROME_BIN, process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return c.find(f => f && fs.existsSync(f));
}

const FLAGS = {
  gl: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'],
  // The flags under which a software WebGPU canvas also presents (tests/book-kit/tools/webgpu/browser.mjs).
  gpu: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'],
};

// A browser whose profile outlives the run. Compiling shaders is most of a cold capture,
// and a kept profile lets Chrome reuse them.
export async function launch({ slot = 0, gfx = '', width = 1280, height = 720, touch = false } = {}) {
  const { chromium } = playwright(), kind = /gpu/.test(gfx) ? 'gpu' : 'gl';
  const opts = { executablePath: chrome(), args: ['--no-sandbox', '--mute-audio', ...(process.env.GL_ARGS ? process.env.GL_ARGS.split(' ') : FLAGS[kind])],
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch };
  fs.mkdirSync(path.join(WORK, 'profiles'), { recursive: true });
  for (let n = slot; n < slot + 16; n++) {
    const dir = path.join(WORK, 'profiles', `${kind}-${n}`), lock = dir + '.lock';
    try {
      const pid = +fs.readFileSync(lock, 'utf8');
      try { process.kill(pid, 0); continue; } catch { fs.rmSync(lock, { force: true }); }
    } catch { /* free */ }
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch { continue; }
    try {
      const ctx = await chromium.launchPersistentContext(dir, opts);
      ctx.on('close', () => fs.rmSync(lock, { force: true }));
      return ctx;
    } catch (e) { fs.rmSync(lock, { force: true }); if (n > slot + 2) throw e; }
  }
  throw new Error('no free browser profile');
}

// Serves checkouts under stable ports, so cached shaders and storage line up between runs.
// `mounts` maps a URL prefix to a folder; everything else comes from `root`.
export async function serve(root, mounts = {}, port = 0) {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
  const state = { root, mounts: { '/sdk/': null, ...mounts } };
  const server = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    let base = state.root, rel = u;
    for (const [pre, dir] of Object.entries(state.mounts)) if (u.startsWith(pre)) { base = dir || path.join(state.root, 'srv/sdk'); rel = u.slice(pre.length); break; }
    let f = path.join(base, rel); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b); });
  });
  const listen = p => new Promise((ok, no) => { server.once('error', no); server.listen(p, '127.0.0.1', () => { server.off('error', no); ok(); }); });
  await listen(port).catch(() => listen(0));
  return { origin: `http://127.0.0.1:${server.address().port}`, state, close: () => { server.closeAllConnections?.(); server.close(); } };
}

// What identifies the game as it is on disk, committed or not.
export function fingerprint(root, game = 'red-rising') {
  const dir = path.join(root, 'games', game), h = crypto.createHash('sha1');
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(js|css|html|json)$/.test(e.name)) h.update(f).update(fs.readFileSync(f));
    else { const st = fs.statSync(f); h.update(`${f}:${st.size}:${st.mtimeMs}`); }
  } };
  walk(dir);
  return h.digest('hex').slice(0, 12);
}

// The untouched game's files, unpacked on demand.
export function baselineRoot(rev = BASELINE) {
  const dir = process.env.RR_BASELINE || '/tmp/rr-baseline';
  if (fs.existsSync(path.join(dir, 'games/red-rising/index.html'))) return dir;
  console.error(`unpacking the baseline ${rev} into ${dir}`);
  fs.mkdirSync(dir, { recursive: true });
  const top = git(REPO, 'ls-tree', rev, 'games/').split('\n').filter(l => l.includes(' blob ')).map(l => l.split('\t')[1]);
  const tar = execFileSync('git', ['-C', REPO, 'archive', rev, 'games/red-rising', 'games/skyspine/vendor', 'srv/sdk', ...top], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  fs.writeFileSync(path.join(dir, 'REVISION'), rev);
  return dir;
}

export const defaultJobs = () => Math.max(1, Math.min(3, Math.floor(os.availableParallelism() / 2)));

// ---------------------------------------------------------------- image work, done in a 2D canvas

// Runs in a page. Measures each image and, given a reference, how far it moved.
async function measureInPage(items) {
  const load = async url => { const b = await createImageBitmap(await (await fetch(url)).blob()); return b; };
  const pixels = (b, W, H) => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
  const out = {};
  for (const it of items) {
    const b = await load(it.url), W = b.width >= b.height ? 480 : 270, H = Math.round(W * b.height / b.width), d = pixels(b, W, H), n = W * H;
    const Y = new Float32Array(n), hist = new Uint32Array(256);
    let sum = 0, sq = 0, sat = 0, rg = 0, yb = 0, rg2 = 0, yb2 = 0, R = 0, G = 0, B = 0;
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], bl = d[i * 4 + 2], y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      Y[i] = y; hist[Math.min(255, Math.round(y))]++; sum += y; sq += y * y; R += r; G += g; B += bl;
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl); sat += mx ? (mx - mn) / mx : 0;
      const a = r - g, c = (r + g) / 2 - bl; rg += a; yb += c; rg2 += a * a; yb2 += c * c;
    }
    const pct = p => { let k = 0; for (let i = 0; i < 256; i++) { k += hist[i]; if (k >= p * n) return i; } return 255; };
    const share = (lo, hi) => { let k = 0; for (let i = lo; i <= hi; i++) k += hist[i]; return k / n; };
    const mean = sum / n, contrast = Math.sqrt(Math.max(0, sq / n - mean * mean));
    const mrg = rg / n, myb = yb / n;
    const colorful = Math.sqrt(Math.max(0, rg2 / n - mrg * mrg) + Math.max(0, yb2 / n - myb * myb)) + 0.3 * Math.hypot(mrg, myb);
    // edge energy and the share of featureless 8x8 blocks
    let edge = 0, flat = 0, blocks = 0;
    for (let by = 0; by + 8 <= H; by += 8) for (let bx = 0; bx + 8 <= W; bx += 8) {
      let s = 0, s2 = 0;
      for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const v = Y[y * W + x]; s += v; s2 += v * v; if (x + 1 < W && y + 1 < H) edge += Math.abs(v - Y[y * W + x + 1]) + Math.abs(v - Y[(y + 1) * W + x]); }
      if (Math.sqrt(Math.max(0, s2 / 64 - (s / 64) ** 2)) < 1.5) flat++;
      blocks++;
    }
    const m = { luma: { mean: r2(mean), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95) }, crushed: r3(share(0, 7)), clipped: r3(share(251, 255)), contrast: r2(contrast),
      range: pct(0.95) - pct(0.05), saturation: r3(sat / n), colorfulness: r2(colorful), cast: r2(Math.hypot(mrg, myb)), detail: r2(edge / n), flat: r3(flat / blocks),
      avg: [R, G, B].map(v => Math.round(v / n)) };
    for (const [k, url] of Object.entries(it.refs || {})) {
      const e = pixels(await load(url), W, H); let diff = 0, moved = 0, ssim = 0, cnt = 0;
      const Z = new Float32Array(n);
      for (let i = 0; i < n; i++) { const q = (Math.abs(d[i * 4] - e[i * 4]) + Math.abs(d[i * 4 + 1] - e[i * 4 + 1]) + Math.abs(d[i * 4 + 2] - e[i * 4 + 2])) / 3; diff += q; if (q > 12) moved++; Z[i] = 0.2126 * e[i * 4] + 0.7152 * e[i * 4 + 1] + 0.0722 * e[i * 4 + 2]; }
      for (let by = 0; by + 8 <= H; by += 8) for (let bx = 0; bx + 8 <= W; bx += 8) {
        let a = 0, c = 0, aa = 0, cc = 0, ac = 0;
        for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const u = Y[y * W + x], v = Z[y * W + x]; a += u; c += v; aa += u * u; cc += v * v; ac += u * v; }
        a /= 64; c /= 64; const va = aa / 64 - a * a, vc = cc / 64 - c * c, cv = ac / 64 - a * c;
        ssim += ((2 * a * c + 6.5) * (2 * cv + 58.5)) / ((a * a + c * c + 6.5) * (va + vc + 58.5)); cnt++;
      }
      (m.diff ||= {})[k] = { mae: r2(diff / n), changed: r3(moved / n), ssim: r3(ssim / cnt) };
    }
    out[it.id] = m;
  }
  return out;
}

// Flags in the vocabulary of the studio metrics.
export function flags(m, shot = {}) {
  const f = [], L = m.luma;
  if (L.mean < 6 && L.p95 < 16) f.push('black');
  else if (m.contrast < 4) f.push('empty');
  else {
    if (L.mean < 28) f.push('too-dark');
    if (L.mean > 200) f.push('too-bright');
    if (m.crushed > 0.35) f.push('crushed');
    if (m.clipped > 0.12) f.push('blown'); else if (m.clipped > 0.04) f.push('clipped');
    if (m.range < 70 && L.p5 > 60) f.push('washed-out'); else if (m.range < 60) f.push('flat');
    if (m.saturation > 0.75) f.push('oversaturated');
    if (m.colorfulness < 6) f.push('desaturated');
    if (m.cast > 70) f.push('color-cast');
    if (m.detail < 3) f.push('low-detail');
  }
  if (shot.errors?.length) f.push('errors');
  if (shot.state?.missed) f.push('missed');
  const skip = new Set(shot.expect || []); if (skip.has('dark')) ['too-dark', 'crushed'].forEach(k => skip.add(k));
  return f.filter(k => !skip.has(k));
}

// Runs in a page. Lays cells out in a grid and returns a JPEG.
async function composeInPage({ title, cols, w, h, heads, cells, quality }) {
  const pad = 6, cap = 22, top = title ? 40 : 0, hd = heads ? 26 : 0, rows = Math.ceil(cells.length / cols);
  const c = new OffscreenCanvas(cols * (w + pad) + pad, top + hd + rows * (h + cap + pad) + pad), g = c.getContext('2d');
  g.fillStyle = '#141414'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#eee'; g.textBaseline = 'middle';
  if (title) { g.font = '600 20px sans-serif'; g.fillText(title, pad + 4, top / 2 + 2); }
  if (heads) { g.font = '600 15px sans-serif'; heads.forEach((t, i) => g.fillText(t, pad + i * (w + pad) + 4, top + hd / 2)); }
  g.font = '13px sans-serif';
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i]; if (!cell) continue;
    const x = pad + (i % cols) * (w + pad), y = top + hd + Math.floor(i / cols) * (h + cap + pad);
    if (cell.url) {
      const b = await createImageBitmap(await (await fetch(cell.url)).blob()), k = Math.min(w / b.width, h / b.height);
      g.drawImage(b, x + (w - b.width * k) / 2, y + (h - b.height * k) / 2, b.width * k, b.height * k); b.close();
    }
    g.fillStyle = cell.warn ? '#ff9a70' : '#ccc'; g.fillText(cell.text || '', x + 2, y + h + cap / 2 + 1, w - 4);
  }
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality });
  const u = new Uint8Array(await blob.arrayBuffer()); let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}

// An offscreen darkroom for measuring and composing images from any folder.
export async function darkroom(ctx) {
  const own = !ctx, srv = await serve('/'), browser = ctx || await launch({ slot: 8, width: 320, height: 200 });
  const page = await browser.newPage();
  await page.route(srv.origin + '/__dark', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>darkroom</title>' }));
  await page.goto(srv.origin + '/__dark');
  const url = f => srv.origin + path.resolve(f).split('/').map(encodeURIComponent).join('/');
  return {
    measure: items => page.evaluate(measureInPage, items.map(it => ({ id: it.id, url: url(it.file), refs: Object.fromEntries(Object.entries(it.refs || {}).map(([k, f]) => [k, url(f)])) }))),
    async compose(out, spec) {
      const b64 = await page.evaluate(composeInPage, { w: 480, h: 270, cols: 4, quality: 0.88, ...spec, cells: spec.cells.map(c => c && { ...c, url: c.file ? url(c.file) : null }) });
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, Buffer.from(b64, 'base64'));
      return out;
    },
    async close() { await (own ? browser.close() : page.close()); srv.close(); },
  };
}
