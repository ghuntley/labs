// Screenshots through the deterministic capture hook.
//
//   node tests/big-lebowski/tools/shot.mjs shots.json [outdir] [--q high] [--size 960x540] [--sheet 3]
//
// shots.json is a list of shots, or a .mjs module whose default export is one:
//   { "name": "a", "ch": "tied", "s": 0, "mark": 1, "line": "text", "block": "rug", "game": "bowl", "skip": 2, "hud": true, "cam": {...} }
//   { "name": "b", "preview": { "set": "alley", "look": "night", "inside": "lounge", "cast": {...}, "props": {...}, "tags": [], "cam": {...} } }
//   { "name": "c", "same": true, "skip": 1.5 }        continues the previous shot
//   { "name": "d", "tour": "tied" }                   several shots through every scene of a chapter
// In a .mjs file a shot may also carry `fn: (T, g) => {}` run in the page before capture.
// Needs playwright-core (npm i --prefix /tmp/pw playwright-core) and Chrome.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { serve } from './serve.mjs';

export function playwright() {
  for (const from of [import.meta.url, '/tmp/pw/', '/tmp/w/pw/', path.join(process.env.HOME || '', 'pw/')]) {
    for (const m of ['playwright-core', 'playwright']) try { return createRequire(from)(m); } catch { /* next */ }
  }
  throw new Error('Install playwright-core: npm i --prefix /tmp/pw playwright-core');
}
export const chrome = () => [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => f && fs.existsSync(f));
export const launch = () => playwright().chromium.launch({ executablePath: chrome(), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// Opens the capture hook on a private server. Returns { page, errors, close, url }.
export async function open({ w = 960, h = 540, q = 'high', query = '?trailer=1' } = {}) {
  const server = await serve(0), url = `http://localhost:${server.address().port}/games/big-lebowski/`;
  const browser = await launch(), page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  page.setDefaultTimeout(180000);
  page.on('pageerror', e => { errors.push(e.stack || e.message); console.error('PAGE ERROR', e.stack || e.message); });
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|GPU stall|WebGL: INVALID|Automatic fallback/.test(m.text())) { if (m.type() === 'error') errors.push(m.text()); console.error(m.type(), m.text().slice(0, 600)); } });
  page.on('response', r => { if (r.status() >= 400 && !/voice\/|realtime|favicon/.test(r.url())) console.error(r.status(), r.url()); });
  await page.goto(`${url}${query}&q=${q}`);
  if (query.includes('trailer')) await page.waitForFunction(() => window.__TRAILER__ || document.body.dataset.screen === 'error');
  return { page, errors, url, browser, close: async () => { await browser.close(); server.close(); } };
}

async function tour(ch, per = 4) {
  const { chapterIndex } = await import('../../../games/big-lebowski/js/core/chapters.js');
  const { loadChapter, loadLayout } = await import('../../../games/big-lebowski/js/core/load.js');
  const { Director } = await import('../../../games/big-lebowski/js/core/director.js');
  const { playOut } = await import('../../../games/big-lebowski/js/core/pilot.js');
  const c = await loadChapter(chapterIndex(ch)), out = [];
  for (let s = 0; s < c.scenes.length; s++) {
    const g = playOut(new Director(c, s, await loadLayout(c.scenes[s].set)), { pace: Infinity });
    const n = Math.max(1, Math.min(per, Math.ceil(g.time / 8)));
    for (let i = 0; i < n; i++) out.push({ name: `${ch}-${s}-${i}`, ch, s, at: g.time * (i + 0.3) / n, hud: true });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const q = opt('q', 'high'), [w, h] = opt('size', '960x540').split('x').map(Number), cols = +opt('sheet', 0), per = +opt('per', 4);
  let list = args[0].endsWith('.mjs') ? (await import(pathToFileURL(path.resolve(args[0])).href)).default : JSON.parse(args[0].trim().startsWith('[') ? args[0] : fs.readFileSync(args[0], 'utf8'));
  const dir = args[1] || '/tmp/shots'; fs.mkdirSync(dir, { recursive: true });
  list = (await Promise.all(list.map(s => (s.tour ? tour(s.tour, per) : [s])))).flat();
  const { page, errors, close } = await open({ w, h, q }), files = [], stats = {};
  for (const [i, s] of list.entries()) {
    const name = s.name || `shot${i}`, t0 = Date.now(), { fn, ...o } = s;
    try {
      const st = await page.evaluate(async ([o, fn]) => {
        const T = window.__TRAILER__;
        if (o.preview) await T.preview({ ...o.preview, o: { hud: o.hud, ...o.preview.o } });
        else if (!o.same) await T.scene(o.ch, o.s || 0, { ...o, skip: o.at ?? o.skip });
        else { if (o.cam) T.camera(o.cam); if (o.skip) T.skip(o.skip); }
        if (fn) await (0, eval)(`(${fn})`)(T, T.game);
        if (T.still && (T.view.settle || T.view.settleFrames)) { T.dry = true; T.step(); T.dry = false; T.still(); } else { T.step(); T.step(); }
        const I = T.view.r?.info; let cost = {};
        if (o.cost && I) { I.autoReset = false; I.reset(); T.view.render(1 / 60); cost = { calls: I.render.calls, tris: I.render.triangles, tex: I.memory.textures }; I.autoReset = true; }
        return { ...T.state(), ...cost };
      }, [o, fn ? fn.toString() : null]);
      const f = path.join(dir, `${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f);
      console.log(name, `${Date.now() - t0}ms`, st.ctl || '', st.game || '', (st.line || '').slice(0, 60));
      stats[name] = { ms: Date.now() - t0, ...st };
    } catch (e) { errors.push(String(e)); console.error(name, 'FAILED', e.message); }
  }
  await close();
  fs.writeFileSync(path.join(dir, 'stats.json'), JSON.stringify(stats, null, 1));
  if (cols && files.length > 1) {
    const W = 480, H = Math.round(W * h / w), lay = files.map((_, i) => `${(i % cols) * W}_${Math.floor(i / cols) * H}`).join('|');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}:v]scale=${W}:${H}[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${lay}:fill=black`, '-frames:v', '1', path.join(dir, 'sheet.jpg')]);
    console.log(path.join(dir, 'sheet.jpg'));
  }
  process.exit(errors.length ? 1 : 0);
}
