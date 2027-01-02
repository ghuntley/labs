// Plays the training set pieces in the real game with keyboard, mouse and touch input, and checks
// that their gauges stay out of the middle of the screen.
//   node tests/the-matrix/training/live.browser.mjs [--q min] [--shots dir]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const q = arg('q', 'min'), shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const srv = await serve(0), url = `http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${q}`;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });
let bad = 0; const errs = [];
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

async function open(o) {
  const ctx = await browser.newContext(o), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|AudioContext|willReadFrequently/.test(m.text())) errs.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  return p;
}
const ev = (p, f, a) => p.evaluate(f, a);
const until = (p, f, a, timeout = 30000) => p.waitForFunction(f, a, { timeout }).then(() => true, () => false);
const A = p => ev(p, () => { const g = __MX__.g, s = g.ui.activity; if (!s) return null; const o = {}; for (const k in s) if (typeof s[k] === 'number' || typeof s[k] === 'string' || typeof s[k] === 'boolean') o[k] = s[k]; o.prompt = typeof s.sub === 'function' ? s.sub(g) : s.sub; o.ship = g.props.get('ship')?.pos; return o; });
// Start a beat and let the autopilot carry it to the named set piece.
async function reach(p, ch, beat, kind) {
  await ev(p, ([ch, beat]) => { __MX__.play(ch, beat); }, [ch, beat]);
  await p.waitForFunction(([ch, beat]) => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.beat === beat && !__MX__.g.loading && __MX__.g.realTime > 0.05, [ch, beat]);
  const got = await ev(p, async kind => {
    const g = __MX__.g; g.auto = true;
    for (let i = 0; i < 4000 && g.ui.activity?.kind !== kind; i++) { await g.advance(1, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); }
    g.auto = false; g.input.clear(); return g.ui.activity?.kind;
  }, kind);
  if (got !== kind) { ok(false, `${ch}/${beat} reaches ${kind}`); return false; }
  await p.waitForTimeout(500);
  return true;
}
// Share of the central box of the overlay that is painted.
const centre = p => ev(p, () => {
  const o = document.getElementById('overlay'), c = o.getContext('2d'), w = o.width, h = o.height;
  const d = c.getImageData(w * 0.3, h * 0.3, w * 0.4, h * 0.4).data; let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  const all = c.getImageData(0, 0, w, h).data; let m = 0; for (let i = 3; i < all.length; i += 16) if (all[i] > 40) m++;
  return { mid: n / (d.length / 4), any: m > 0 };
});
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 80 });
const frames = (p, sec) => ev(p, sec => new Promise(r => { const g = __MX__.g, t = g.realTime + sec, f = () => (g.realTime >= t || __MX__.g !== g ? r() : requestAnimationFrame(f)); f(); }), sec);

try {
  // ------------------------------------------------------------ desktop
  const d = await open({ viewport: { width: 960, height: 540 } });
  if (await reach(d, 'pod', 0, 'struggle')) {
    const s = await A(d), c = await centre(d);
    ok(/Space/.test(s.prompt), `struggle prompt names the bound key: "${s.prompt}"`);
    ok(c.any && c.mid < 0.01, 'struggle ring keeps the centre clear'); await snap(d, 'desk-struggle');
    await d.keyboard.down('Space'); ok(await until(d, () => __MX__.g.ui.activity?.kind !== 'struggle'), 'holding Space breaks the membrane'); await d.keyboard.up('Space');
  }
  if (await reach(d, 'pod', 1, 'look')) {
    const y0 = (await A(d)).yaw; await d.mouse.move(480, 270);
    for (let i = 1; i <= 8; i++) { await d.mouse.move(480 + i * 15, 270); await frames(d, 0.03); }
    ok((await A(d)).yaw < y0 - 0.1, 'free mouse turns the view');
  }
  if (await reach(d, 'construct', 3, 'glide')) {
    const x0 = (await A(d)).x; await d.keyboard.down('KeyD'); await frames(d, 0.4); await d.keyboard.up('KeyD');
    ok((await A(d)).x > x0 + 0.3, 'D steers the glide'); await snap(d, 'desk-glide');
    await frames(d, 1.1); const x1 = (await A(d)).x; await d.mouse.move(600, 270);
    for (let i = 1; i <= 10; i++) { await d.mouse.move(600 - i * 20, 270); await frames(d, 0.03); }
    await frames(d, 0.3); ok((await A(d)).x < x1 - 0.3, 'mouse steers the glide');
  }
  if (await reach(d, 'sentinel', 1, 'land')) {
    const c = await centre(d); ok(c.any && c.mid < 0.01, 'landing gauges keep the centre clear'); await snap(d, 'desk-land');
    await d.keyboard.down('KeyD'); await frames(d, 0.8); const s = await A(d); await d.keyboard.up('KeyD');
    ok(s.vx < -1.5, 'D thrusts the ship right');
    const y0 = s.ship[1]; await d.mouse.move(480, 270); await d.mouse.down(); await frames(d, 0.6); await d.mouse.up();
    ok(y0 - (await A(d)).ship[1] > 2, 'held mouse button descends faster');
  }
  if (await reach(d, 'cypher', 2, 'timing')) {
    const c = await centre(d); ok(c.any && c.mid < 0.01, 'timing gauge keeps the centre clear'); await snap(d, 'desk-timing');
    await d.waitForFunction(() => { const s = __MX__.g.ui.activity; return s.cool <= 0 && Math.abs(s.v - s.c) < 0.06; }, null, { polling: 'raf' });
    await d.keyboard.press('Space'); ok(await until(d, () => __MX__.g.ui.activity?.kind !== 'timing', null, 3000), 'Space inside the zone scores');
  }
  if (await reach(d, 'cypher', 0, 'readcode')) {
    await d.mouse.move(300, 270); await d.mouse.move(320, 270); await frames(d, 0.1); const a = (await A(d)).sel;
    await d.mouse.move(640, 270, { steps: 5 }); await frames(d, 0.1); ok((await A(d)).sel > a + 3, 'mouse picks a column of code'); await snap(d, 'desk-code');
  }
  if (await reach(d, 'jump', 2, 'runup')) {
    await d.keyboard.down('KeyW'); await until(d, () => __MX__.g.player.pos[2] > -3); await snap(d, 'desk-runup');
    await d.keyboard.press('Space'); await d.keyboard.up('KeyW');
    ok(await until(d, () => __MX__.g.vars.jump > 0.4, null, 5000), 'W then Space takes off');
  }
  await d.context().close();

  // ------------------------------------------------------------ touch
  for (const [name, w, h] of [['portrait', 390, 844], ['landscape', 844, 390]]) {
    const m = await open({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const pad = async a => { await m.waitForSelector(`[data-act=${a}]`); const b = await m.locator(`[data-act=${a}]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, 1]; };
    if (await reach(m, 'pod', 0, 'struggle')) {
      const b = await pad('attack'), s = await A(m); ok(/Act/.test(s.prompt), `${name}: prompt names the touch button: "${s.prompt}"`); await snap(m, `${name}-struggle`);
      await touch('touchStart', b); ok(await until(m, () => __MX__.g.ui.activity?.kind !== 'struggle'), `${name}: holding Act breaks the membrane`); await touch('touchEnd');
    }
    if (await reach(m, 'sentinel', 1, 'land')) {
      const b = await pad('attack'); await snap(m, `${name}-land`);
      const sx = 90, sy = h - 110;
      await touch('touchStart', [sx, sy]); await touch('touchMove', [sx + 25, sy]); await touch('touchMove', [sx + 50, sy]);
      await touch('touchStart', [sx + 50, sy], b); const y0 = (await A(m)).ship[1]; await frames(m, 0.8); const s = await A(m); await touch('touchEnd');
      ok(s.vx < -1.5 && y0 - s.ship[1] > 2.5, `${name}: stick and Act work together`);
    }
    if (await reach(m, 'construct', 3, 'glide')) {
      await snap(m, `${name}-glide`); const x0 = (await A(m)).x, x = w * 0.6, y = h * 0.35;
      await touch('touchStart', [x, y]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [x + i * 10, y]); await frames(m, 0.03); }
      await touch('touchEnd'); await frames(m, 0.3); ok((await A(m)).x > x0 + 0.4, `${name}: dragging steers the glide`);
    }
    if (await reach(m, 'sentinel', 3, 'balance')) await snap(m, `${name}-balance`);
    if (await reach(m, 'jump', 0, 'steady')) await snap(m, `${name}-steady`);
    await m.context().close();
  }
} catch (e) { ok(false, e.message); }
for (const e of new Set(errs)) console.log('[error]', e.slice(0, 400));
await browser.close(); srv.close();
process.exit(bad || errs.length ? 1 : 0);
