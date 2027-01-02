// Plays act 1 beats in a real browser with real input: touch events on a phone, or keys and mouse on desktop.
// Cutscenes are skipped and fights go to the autopilot; every other interaction goes through the browser's input pipeline.
//   node tests/the-matrix/awakening/live.mjs [all|chapter|chapter:beat,...] [--desk] [--size 390x844] [--q min] [--shots dir]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { chapters } from '../../../games/the-matrix/acts/awakening/index.js';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { } }
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const desk = av.includes('--desk'), [W, H] = opt('size', desk ? '960x540' : '390x844').split('x').map(Number), shots = opt('shots');
const list = [];
for (const it of (av[0] && !av[0].startsWith('--') ? av[0] : 'trace:0,white-rabbit:0,white-rabbit:1,metacortex:5,interrogation:3,adams-street:3,red-pill:3,red-pill:6').split(',')) {
  if (it.includes(':')) { list.push(it); continue; }
  for (const id of it === 'all' ? Object.keys(chapters) : [it]) (await chapters[id]()).default.beats.forEach((_, i) => list.push(`${id}:${i}`));
}
if (shots) mkdirSync(shots, { recursive: true });
const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...(existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, ...(desk ? {} : { hasTouch: true, isMobile: true }) });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|cancelable=false/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${opt('q', 'min')}`);
await page.waitForSelector('body[data-screen=title]', { state: 'attached', timeout: 120000 });
await page.evaluate(async () => { window.__hud = await import('/games/the-matrix/acts/awakening/hud.js'); window.__lay = await import('/games/the-matrix/core/layout.js'); });
const cdp = await ctx.newCDPSession(page);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- input
const fingers = new Map();
const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
const all = () => [...fingers].map(([id, [x, y]]) => [id, x, y]);
async function down(id, x, y) { fingers.set(id, [x, y]); await send('touchStart', all()); }
async function move(id, x, y) { fingers.set(id, [x, y]); await send('touchMove', all()); }
async function up(id) { const p = fingers.get(id); if (!p) return; fingers.delete(id); await send('touchEnd', fingers.size ? [[id, ...p]] : []); }
const keys = new Set();
async function key(k, on) { if (on && !keys.has(k)) { keys.add(k); await page.keyboard.down(k); } else if (!on && keys.has(k)) { keys.delete(k); await page.keyboard.up(k); } }
async function release() { for (const id of [...fingers.keys()]) await up(id); for (const k of [...keys]) await key(k, false); stick = null; }
const press = async on => { if (desk) await key('KeyE', on); else if (on && !fingers.has(1)) await down(1, W / 2, H * 0.45); else if (!on) await up(1); };
const tap = async (x = W / 2, y = H * 0.45) => { if (desk) { await page.keyboard.press('KeyE'); } else { await down(1, x, y); await sleep(40); await up(1); } await sleep(40); };
let stick = null;
// Virtual stick (touch) or WASD (desktop). x right, y up.
async function steer(x, y) {
  if (desk) { await key('KeyD', x > 0.3); await key('KeyA', x < -0.3); await key('KeyW', y > 0.3); await key('KeyS', y < -0.3); return; }
  if (!x && !y) { await up(2); stick = null; return; }
  if (!stick) { stick = [W * 0.2, H * 0.85]; await down(2, ...stick); }
  await move(2, stick[0] + x * 56, stick[1] - y * 56);
}
async function pad(a) { if (desk) return page.keyboard.press({ jump: 'Space', interact: 'KeyE', attack: 'KeyJ', crouch: 'KeyZ', dodge: 'KeyC', sprint: 'ShiftLeft' }[a] || 'KeyE'); const b = await page.locator(`#pads [data-act=${a}]`).boundingBox(); if (!b) return; await down(3, b.x + b.width / 2, b.y + b.height / 2); await sleep(40); await up(3); }

// What the game wants now, read from its state. The autopilot's intent is used only to choose directions.
const look = () => page.evaluate(() => {
  const g = __MX__.g, s = g.ui.activity, w = innerWidth, h = innerHeight, o = { beat: g.beat, state: g.state, cine: g.cine, t: g.beatT, err: g.error && String(g.error.stack), warn: g.errors, kind: s?.kind, loading: !!g.loading };
  if (g.cine) { g.skip(); return o; }
  const fight = !!g.combat?.enc; if (fight !== !!g.auto) g.auto = fight; if (fight) { o.fight = true; return o; }
  if (g.ui.choices) o.choices = true; if (g.ui.qte) o.qte = g.ui.qte.action; if (g.ui.prompt) o.prompt = g.ui.prompt.action;
  const t = g.tasks.find(t => t.bot && t.kind !== 'choose' && t.kind !== 'qte');
  if (t && (!s || !s.finger || !document.body.classList.contains('touch'))) { const I = { mx: 0, my: 0, down: {}, hit: {}, lookX: 0, lookY: 0, tap(a) { this.hit[a] = 1; }, press(a) { this.down[a] = 1; }, release(a) { this.down[a] = 0; } }; const real = g.input; g.input = I; try { t.bot(I, t); } finally { g.input = real; } o.mx = I.mx; o.my = I.my; o.hit = Object.keys(I.hit); o.hold = !!I.down.interact; }
  if (s) {
    o.finger = s.finger; o.id = s.uid ||= Math.random();
    const H = __hud, m = Math.min(w, h);
    if (s.kind === 'trace') { const B = H.traceBox(w, h, s); o.to = [w / 2, B.y0 + B.bh * (1 - s.band)]; }
    if (s.kind === 'lock') o.by = [(s.target - s.cur) / 1.2 * m, 0];
    if (s.kind === 'hunt' && !s.phase) { const k = H.huntBox(w, h, g).R / 1.3; o.by = [(s.bx - s.cx) * k, -(s.by - s.cy) * k]; }
    if (s.kind === 'hunt' && s.phase) o.tapNow = s.t - s.t1 > 0.5 && Math.abs(s.needle - 0.5) < s.win * 0.8;
    if (s.kind === 'timing') o.tapNow = s.t > 0.4 && Math.abs(s.v - s.c) < s.w * 0.8;
    if (s.kind === 'rhythm') { const i = Math.round(s.b || 0); o.tapNow = i > 0 && i !== s.last && Math.abs(s.b - i) * s.per < 0.12; }
    if (s.kind === 'swipe') o.swipe = [s.dx, -s.dy];
    if (s.kind === 'pills' && !s.wait) { const B = H.pillBox(w, h, g); o.at = [w / 2 + B.dx, B.y]; }
    if (s.kind === 'sign') { const B = H.signBox(w, h, g); o.box = [B.x, B.y, B.w, B.h]; }
    if (s.kind === 'spots' && !s.end && s.t > 0.4) { const q = s.list.find(q => !q.done); if (q?.xy) o.at = [w / 2 + q.xy[0] * w / 2, h / 2 - q.xy[1] * h / 2]; }
    if (s.kind === 'look' || s.kind === 'attend') { const p = s.kind === 'look' ? s.left[0]?.at : s.marks?.[0]; if (p) { const [x, y, z] = __lay.project(g, p, w, h); if (z > 0 && x > 20 && x < w - 20 && y > 20 && y < h - 20) o.at = [x, y]; else { const c = g.cam, f = Math.atan2(c.look[0] - c.pos[0], c.look[2] - c.pos[2]), a = Math.atan2(p[0] - c.pos[0], p[2] - c.pos[2]); o.turn = Math.atan2(Math.sin(a - f), Math.cos(a - f)) > 0 ? 1 : -1; } } }
    if (s.kind === 'focus') { const k = h / (2 * Math.tan(s.fov * Math.PI / 360)) / 1.6; o.by = [-s.ox * k, -s.oy * k]; }
  }
  return o;
});

let failed = 0;
for (const item of list) {
  const [ch, b = 0] = item.split(':'), t0 = Date.now(), seen = new Set(); let last = null, idle = 0, res = 'timeout', o;
  await page.evaluate(([ch, b]) => { __MX__.play(ch, +b); }, [ch, b]);
  await page.waitForFunction(([ch, b]) => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.beat === +b && !__MX__.g.loading, [ch, b], { timeout: 120000 });
  let since = Date.now();
  while (Date.now() - t0 < 240000) {
    o = await look();
    if (o.state === 'error' || o.state === 'failed') { res = o.state + ' ' + (o.err || ''); break; }
    if (o.beat !== +b || o.state === 'done') { res = 'ok'; break; }
    if (o.id !== last) { await release(); last = o.id; since = Date.now(); if (o.kind) { if (shots && !seen.has(o.kind)) { await sleep(500); await page.screenshot({ path: `${shots}/${ch}-${b}-${o.kind}.jpg`, quality: 70 }); } seen.add(o.kind); } continue; }
    if (o.id && Date.now() - since > 90000) { res = 'stuck in ' + o.kind; break; }
    if (o.fight) seen.add('fight');
    if (o.cine || o.loading || o.fight) { await release(); await sleep(100); continue; }
    if (o.choices) { await release(); await sleep(400); if (desk) await page.keyboard.press('Digit1'); else await page.locator('#choices button').first().tap(); await sleep(200); continue; }
    if (o.qte) { await release(); await sleep(300); if (desk) await page.mouse.click(W / 2, H / 2); else await tap(); continue; }
    if (o.prompt && !o.kind) { await release(); await sleep(300); await pad(o.prompt); await sleep(200); continue; }
    if (o.kind && o.finger && !desk) {
      const k = o.kind;
      if (o.to) { if (!fingers.has(1)) await down(1, ...o.to); else await move(1, ...o.to); }
      else if (o.by) { if (!fingers.has(1)) await down(1, W / 2, H / 2); let [x, y] = fingers.get(1); x += o.by[0] * 0.7; y += o.by[1] * 0.7; if (x < 10 || x > W - 10 || y < 10 || y > H - 10) { await up(1); await down(1, W / 2, H / 2); } else await move(1, x, y); }
      else if (o.tapNow !== undefined) { if (fingers.has(1)) await up(1); else if (o.tapNow) await tap(); }
      else if (o.swipe) { await down(1, W / 2, H / 2); for (let i = 1; i <= 10; i++) { await move(1, W / 2 + o.swipe[0] * i * 18, H / 2 + o.swipe[1] * i * 18); await sleep(30); } await up(1); }
      else if (o.box) { const [x, y, w, h] = o.box; await down(1, x + 20, y + h / 2); for (let i = 1; i <= 16; i++) { await move(1, x + 20 + (w - 40) * i / 16, y + h * (i % 2 ? 0.2 : 0.8)); await sleep(30); } await up(1); await sleep(600); }
      else if (k === 'pills') { if (o.at && !fingers.has(1)) await down(1, ...o.at); }
      else if (k === 'spots' || k === 'look' || k === 'attend') { if (o.at) { await tap(...o.at); await sleep(500); } else if (o.turn) { await down(1, W / 2, H / 2); for (let i = 1; i <= 6; i++) { await move(1, W / 2 + o.turn * i * 15, H / 2); await sleep(30); } await up(1); } }
      else if (k === 'breathe') await press(true);
      else { await tap(); await sleep(60); }
      await sleep(20); continue;
    }
    if (o.mx !== undefined) {
      await steer(o.mx, o.my);
      if (o.kind) { await press(o.hold); for (const a of o.hit) { if (a === 'interact' || a === 'attack') { if (desk) await page.keyboard.press(a === 'attack' ? 'KeyJ' : 'KeyE'); else await pad(a); } else await pad(a); } }
    } else await release();
    await sleep(30);
  }
  await release();
  if (res !== 'ok') failed++;
  console.log(`${item}: ${res} in ${((Date.now() - t0) / 1000).toFixed(0)}s [${[...seen].join(' ')}] ${o?.warn?.join('; ') || ''}`);
}
if (errors.length) console.log('errors:\n' + [...new Set(errors)].join('\n'));
await browser.close(); srv.close(); process.exit(failed || errors.length ? 1 : 0);
