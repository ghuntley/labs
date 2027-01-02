// A fixed set of views for judging the look of the game, taken through the capture hook.
//   node tests/the-dark-forest/shots.mjs <out dir> [name | chapter.scene ...]
// Needs playwright-core (NODE_PATH) and CHROME. Without FOREST_URL it serves this checkout itself.
// Q picks the tier (high), SIZE the frame (1280x720), FRAMES the frames drawn before capture,
// LIST a .json or .mjs file of further shots, ROOT another checkout to serve, SWEEP=1 one shot per scene.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync, createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// name: [scene, { skip, until, who, line, at, face, body, cue, wide, cam, pos, idle, hud, strip, every, js, each }]
// `who` waits for that speaker in a conversation (`line` picks one containing those words, `at` seconds in);
// `face` frames their head closely, `body` their whole figure; `cam` is a fixed camera as in trailer.js;
// `strip` takes that many frames `every` seconds apart; `js` runs in the page with (A, v, g, T) before capture.
export const SHOTS = {
  title: ['title', {}],
  ant: ['1.0', { skip: 4 }],
  graveyard: ['1.1', { skip: 3 }],
  ye: ['1.1', { who: 'Ye Wenjie', face: 1 }],
  deck: ['2.0', { skip: 2 }],
  command: ['3.2', { wide: 1 }],
  courtyard: ['4.0', { skip: 2 }],
  bunker: ['5.1', { skip: 1.5 }],
  shi: ['6.0', { who: 'Da Shi', face: 1 }],
  hall: ['7.1', { skip: 1 }],
  say: ['7.5', { who: 'Say' }],
  eden: ['8.6', { skip: 3 }],
  villa: ['9.1', { skip: 3, cue: ['fire'] }],
  luoji: ['12.1', { who: 'Luo Ji', face: 1 }],
  plaza: ['17.4', { skip: 2 }],
  ward: ['18.0', { skip: 1.5 }],
  city: ['18.1', { skip: 1 }],
  village: ['20.4', { skip: 3 }],
  cabin: ['22.2', { wide: 1 }],
  dongfang: ['26.3', { who: 'Dongfang' }],
  fleet: ['22.1', { skip: 6 }],
  mantis: ['23.4', { skip: 1 }],
  gunnery: ['24.1', { skip: 12 }],
  escape: ['25.2', { skip: 11 }],
  forest: ['29.2', { skip: 6 }],
  showdown: ['31.2', { skip: 2 }],
  convoy: ['5.3', { skip: 8 }],
  gallery: ['10.0', { skip: 2 }],
  scatter: ['25.0', { skip: 10 }],
  phone: ['1.1', { skip: 3, size: [390, 844] }],
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
export function serve(root, port = 0) {
  const s = createServer((q, r) => {
    let f = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (f.startsWith(join(root, 'sdk'))) f = join(root, 'srv', f.slice(root.length));
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); statSync(f); } catch { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); createReadStream(f).pipe(r);
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok(s)));
}

// Runs in the page.
export async function take([id, o, N]) {
  const A = window.__TRAILER__, v = A.view, T = A.THREE, talk = !!(o.who || o.wide || o.line);
  await A.scene(id, { skip: o.skip || 0, until: o.until, talk, cue: o.cue, warm: o.warm ?? 1, pos: o.pos, idle: o.idle, hud: o.hud, cam: o.cam, seed: o.seed });
  const g = A.game;
  if (talk) {
    const b = g.beat, all = [...b.intro, ...b.tasks.flatMap(t => [...t.say, ...(t.after || [])]), ...b.outro].filter(l => l.t);
    const l = all.find(l => (o.line ? l.t.includes(o.line) : o.who ? (o.who === '*' ? !!l.w : l.w === o.who) : !l.w)) || all[0];
    g.queue.length = 0; g.choice = null; g.line = null; g.hold = false; g.manual = true; g.say([l], true);
    v.shot = null; v.seen = o.seen ?? (o.wide ? 0 : 1); v.snap = true; A.skip(o.at ?? 1.6);
  }
  if (o.face || o.body) {
    const a = o.of ? [...v.figs.keys()].find(a => a.id === o.of) : v.actorFor(g.line), f = v.figs.get(a);
    if (f) {
      const h = f.headPos(new T.Vector3()); h.y += 0.07 * f.height / 1.7;
      const yaw = f.root.rotation.y + (o.turn ?? 0.35), d = o.body ? 3.6 : typeof o.face === 'number' && o.face !== 1 ? o.face : 0.95;
      if (o.body) h.y = f.root.position.y + f.height * 0.52;
      A.camera(() => ({ pos: h.clone().add(new T.Vector3(Math.sin(yaw) * d, 0.02, Math.cos(yaw) * d)), look: h.clone().add(new T.Vector3(0, -0.04, 0)), fov: o.body ? 36 : 30, dof: o.body ? 0.2 : 0.5 }));
      A.skip(0.5);
    }
  }
  if (o.js) await new (async () => {}).constructor('A', 'v', 'g', 'T', o.js)(A, v, g, T);
  if (o.each) { const f = new Function('return ' + o.each)(); A.each = (g, h, t) => f(g, h, t, v); }
  if (o.wait) A.skip(o.wait);
  const t0 = performance.now();
  const draw = (n, more) => { if (A.settle) A.settle(n, more); else for (let i = 0; i < n; i++) A.step(1 / 60); };
  draw(N);
  const imgs = [v.R.canvas.toDataURL('image/jpeg', 0.92)], ms = (performance.now() - t0) / N;
  for (let i = 1; i < (o.strip || 1); i++) { A.skip(o.every ?? 0.25); draw(Math.min(N, 3), true); imgs.push(v.R.canvas.toDataURL('image/jpeg', 0.9)); }
  const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(v.R.canvas, 0, 0, 64, 36);
  const d = x.getImageData(0, 0, 64, 36).data; let s = 0, lo = 0, hi = 0;
  for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += l; if (l < 12) lo++; if (l > 240) hi++; }
  const info = v.R.r.info; info.autoReset = false; info.reset(); v.R.r.render(v.R.scene, v.R.cam); const calls = info.render.calls, tris = info.render.triangles; info.autoReset = true;
  return { imgs, m: { lum: Math.round(s / 2304), dark: +(lo / 2304).toFixed(2), blown: +(hi / 2304).toFixed(2), calls, ktris: Math.round(tris / 1000), ms: Math.round(ms) } };
}

if (process.argv[1]?.endsWith('shots.mjs')) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const [out, ...only] = process.argv.slice(2);
  const root = resolve(process.env.ROOT || fileURLToPath(new URL('../../', import.meta.url)));
  const server = process.env.FOREST_URL ? null : await serve(root);
  const url = process.env.FOREST_URL ?? `http://127.0.0.1:${server.address().port}/games/the-dark-forest/`;
  const size = (process.env.SIZE || '1280x720').split('x').map(Number);
  let list = { ...SHOTS };
  if (process.env.LIST) { const f = resolve(process.env.LIST); list = { ...list, ...(f.endsWith('.json') ? JSON.parse(readFileSync(f, 'utf8')) : (await import(pathToFileURL(f))).default) }; if (!only.length) only.push(...Object.keys(f.endsWith('.json') ? JSON.parse(readFileSync(f, 'utf8')) : (await import(pathToFileURL(f))).default)); }
  if (process.env.SWEEP || only.some(n => /^\d+\.\d+$/.test(n))) {
    const { BEATS } = await import(pathToFileURL(join(root, 'games/the-dark-forest/js/campaign.js')));
    const all = Object.fromEntries(BEATS.map(b => [`${b.ch.n}.${b.bi}`, [`${b.ch.n}.${b.bi}`, b.mode === 'talk' ? { who: '*', warm: 0.5 } : { skip: 3, warm: 0.5 }]]));
    list = process.env.SWEEP ? all : { ...all, ...list };
  }
  mkdirSync(out, { recursive: true });
  const gl = process.env.GL_ARGS ?? '--enable-unsafe-swiftshader';
  const b = await chromium.launch({ executablePath: process.env.CHROME || (existsSync('/usr/local/bin/google-chrome') ? '/usr/local/bin/google-chrome' : undefined), args: ['--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', ...gl.split(' ').filter(Boolean)] });
  const p = await b.newPage({ viewport: { width: size[0], height: size[1] } }); p.setDefaultTimeout(0);
  let errors = 0;
  p.on('pageerror', e => { errors++; console.log('error', e.stack || e.message); });
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors++; console.log('error', m.text().slice(0, 1500)); } else if (process.env.LOG) console.log(m.text()); });
  p.on('response', r => { if (r.status() >= 400 && r.url().includes('/the-dark-forest/')) { errors++; console.log('missing', r.url()); } });
  await p.goto(`${url}?trailer=1&q=${process.env.Q || 'high'}${process.env.QUERY || ''}`);
  await p.waitForFunction('window.__TRAILER__ || document.body.dataset.screen === "error"', null, { timeout: 180000 });
  if (!await p.evaluate('!!window.__TRAILER__')) { console.log('error: the game did not start'); process.exit(1); }
  const file = `${out}/report.json`, report = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  for (const [name, [id, o]] of Object.entries(list)) {
    if (only.length && !only.includes(name)) continue;
    const [w, h] = o.size || size;
    if (p.viewportSize().width !== w || p.viewportSize().height !== h) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(100); }
    try {
      const r = await p.evaluate(take, [id, o, +(process.env.FRAMES || 6)]);
      r.imgs.forEach((img, i) => writeFileSync(`${out}/${name}${i ? '.' + i : ''}.jpg`, Buffer.from(img.split(',')[1], 'base64')));
      report[name] = r.m; console.log(name, JSON.stringify(r.m));
    } catch (e) { errors++; console.log('error', name, String(e.message).slice(0, 1200)); }
    writeFileSync(file, JSON.stringify(report, null, 1));
  }
  await b.close(); server?.close();
  if (errors) process.exitCode = 1;
}
