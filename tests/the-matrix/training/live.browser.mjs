// Plays the training set pieces in the real game with keyboard, mouse and touch input, and checks
// that their gauges stay out of the middle of the screen.
//   node tests/the-matrix/training/live.browser.mjs [--q min] [--shots dir] [--only desk|phone|touch] [--size 390x844]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const q = arg('q', 'min'), shots = arg('shots'), only = arg('only');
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
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|AudioContext|willReadFrequently|cancelable=false/.test(m.text())) errs.push(m.text()); });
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
  const Z = h > w ? [0.3, 0.3, 0.4, 0.2] : [0.3, 0.34, 0.4, 0.3], d = c.getImageData(w * Z[0], h * Z[1], w * Z[2], h * Z[3]).data; let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  const all = c.getImageData(0, 0, w, h).data; let m = 0; for (let i = 3; i < all.length; i += 16) if (all[i] > 40) m++;
  return { mid: n / (d.length / 4), any: m > 0 };
});
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 80 });
const frames = (p, sec) => ev(p, sec => new Promise(r => { const g = __MX__.g, t = g.realTime + sec, f = () => (g.realTime >= t || __MX__.g !== g ? r() : requestAnimationFrame(f)); f(); }), sec);

try {
  // ------------------------------------------------------------ desktop
  if (!only || only === 'desk') {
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
  }

  // ------------------------------------------------------------ touch
  for (const [name, w, h] of !only || only === 'phone' ? [['portrait', 390, 844], ['landscape', 844, 390]] : []) {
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
  // ------------------------------------------------------------ every other mechanic, by touch alone
  if (!only || only === 'touch') {
    const [w, h] = arg('size', '390x844').split('x').map(Number), m = await open({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const pad = async a => { await m.waitForSelector(`[data-act=${a}]`); const b = await m.locator(`[data-act=${a}]`).boundingBox(); ok(b.width >= 44 && b.height >= 44, `${a} button is ${Math.round(b.width)} px`); return [b.x + b.width / 2, b.y + b.height / 2, 1]; };
    const sx = 100, sy = h - 110;
    const stick = async (x, y) => { await touch('touchStart', [sx, sy]); await touch('touchMove', [sx + x * 25, sy - y * 25]); await touch('touchMove', [sx + x * 50, sy - y * 50]); };
    const aim = (x, y) => touch('touchMove', [sx + x * 50, sy - y * 50]);
    const tap = async b => { await touch('touchStart', b); await frames(m, 0.05); await touch('touchEnd'); await frames(m, 0.05); };
    const gone = (k, t = 20000) => until(m, k => __MX__.g.ui.activity?.kind !== k, k, t);
    // Ask the set piece's own autopilot what a player would do, then do it with fingers.
    const advice = () => ev(m, () => { const g = __MX__.g, t = g.tasks.find(t => t.kind === 'activity'); if (!t) return null; const i = { mx: 0, my: 0, down: {}, hit: {}, tap(a) { this.hit[a] = true; }, press(a) { this.down[a] = true; }, release(a) { this.down[a] = false; } }; t.bot(i, t); return { x: i.mx, y: i.my, hit: Object.keys(i.hit)[0], down: Object.keys(i.down).find(k => i.down[k]) }; });
    const steer = async (k, sec = 30) => {
      await stick(0, 0); const end = Date.now() + sec * 1000;
      while (Date.now() < end) { const a = await advice(); if (!a || (await A(m))?.kind !== k) break; const l = Math.hypot(a.x, a.y), f = l > 0.05 ? Math.max(0.35, Math.min(1, l)) / l : 0; await aim(a.x * f, a.y * f); await m.waitForTimeout(40); }
      await touch('touchEnd'); return gone(k, 2000);
    };
    const clear = async k => { const c = await centre(m); ok(c.any && c.mid < 0.01, `${k}: HUD stays off the middle`); await snap(m, `touch-${k}`); };
    if (await reach(m, 'pod', 1, 'look')) { await snap(m, 'touch-look'); ok(await steer('look'), 'stick looks around and finds everything'); }
    if (await reach(m, 'pod', 5, 'swim')) { await clear('swim'); const b = await pad('attack'); for (let i = 0; i < 60 && (await A(m))?.kind === 'swim'; i++) await tap(b); ok(await gone('swim', 2000), 'tapping Act swims up'); }
    if (await reach(m, 'jump', 0, 'steady')) {
      await clear('steady'); const b = await pad('attack'); let down = false; const end = Date.now() + 40000;
      while (Date.now() < end) { const a = await advice(); if (!a) break; const want = !!a.down; if (want !== down) { down = want; await (down ? touch('touchStart', b) : touch('touchEnd')); } await m.waitForTimeout(30); }
      if (down) await touch('touchEnd'); ok(await gone('steady', 2000), 'holding and releasing Act keeps the marker in the band');
    }
    if (await reach(m, 'cypher', 2, 'timing')) {
      await clear('timing'); const b = await pad('attack');
      for (let i = 0; i < 6 && (await A(m))?.kind === 'timing'; i++) { await m.waitForFunction(() => { const s = __MX__.g.ui.activity; return !s || (s.cool <= 0 && Math.abs(s.v - s.c) < 0.08); }, null, { polling: 'raf' }); await tap(b); await m.waitForTimeout(500); }
      ok(await gone('timing', 2000), 'tapping Act in the zone scores');
    }
    if (await reach(m, 'jump', 2, 'runup')) {
      await clear('runup'); const b = await pad('jump'); await stick(0, 1); await until(m, () => __MX__.g.player.pos[2] > -3.5);
      await touch('touchStart', [sx, sy - 50], b); await frames(m, 0.1); await touch('touchEnd');
      ok(await until(m, () => __MX__.g.vars.jump > 0.4, null, 5000), 'stick forward and Jump takes off');
      if (await until(m, () => __MX__.g.ui.activity?.kind === 'balance', null, 8000)) { await clear('balance'); ok(await steer('balance'), 'stick holds the balance'); }
      if (await until(m, () => __MX__.g.ui.activity?.kind === 'fall', null, 8000)) {
        const x0 = await ev(m, () => __MX__.g.player.pos[0]); await stick(1, 0); await frames(m, 0.6); await touch('touchEnd');
        ok(await ev(m, x0 => __MX__.g.player.pos[0] < x0 - 1, x0), 'stick steers the fall');
      } else ok(false, 'reach the fall');
    }
    if (await reach(m, 'cypher', 0, 'readcode')) {
      await snap(m, 'touch-code'); const b = await pad('attack'); const end = Date.now() + 40000;
      while (Date.now() < end) { const s = await A(m); if (s?.kind !== 'readcode') break; if (s.sel === s.odd) { if (s.cool <= 0) await tap(b); else await m.waitForTimeout(100); } else { await stick(Math.sign(s.odd - s.sel), 0); await frames(m, 0.1); await touch('touchEnd'); await frames(m, 0.05); } }
      ok(await gone('readcode', 2000), 'stick and Act read the code');
    }
    if (await reach(m, 'cypher', 4, 'table')) {
      await clear('table'); const b = await pad('attack'); await stick(1, 0); await frames(m, 0.15); await touch('touchEnd');
      ok(!!(await A(m)).title, 'stick turns to a neighbour at the table'); const sc = await ev(m, () => __MX__.g.stats.score); await tap(b);
      ok(await ev(m, sc => __MX__.g.stats.score > sc, sc), 'Act takes a bite');
    }
    if (await reach(m, 'construct', 4, 'struggle')) {
      const b = await pad('attack'); await ev(m, () => { const g = __MX__.g, L = g.line; window.__cut = null; g.on('lineEnd', e => { window.__cut = e.line.dur - e.line.t; }); window.__L = L?.id; });
      for (let i = 0; i < 80 && (await A(m))?.kind === 'struggle'; i++) await tap(b);
      ok(await ev(m, () => window.__L === 'deny.3' && window.__cut !== null && window.__cut < 0.15), 'deny.3 is heard out however fast the struggle is mashed');
    }
    // Walking, choosing and fighting.
    const start = async (ch, beat, cond) => {
      await ev(m, ([ch, beat]) => { __MX__.play(ch, beat); }, [ch, beat]);
      await m.waitForFunction(([ch, beat]) => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.beat === beat && !__MX__.g.loading && __MX__.g.realTime > 0.05, [ch, beat]);
      await ev(m, async cond => { const g = __MX__.g, f = new Function('g', `return ${cond}`); g.auto = true; for (let i = 0; i < 4000 && !f(g); i++) { await g.advance(1, 1 / 30); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); } g.auto = false; g.input.clear(); }, cond);
      await m.waitForTimeout(500);
    };
    await start('red-dress', 0, 'g.ui.objective');
    { const z0 = await ev(m, () => __MX__.g.player.pos[2]); await stick(0, 1); await frames(m, 1.5); await touch('touchEnd'); ok(await ev(m, z0 => __MX__.g.player.pos[2] > z0 + 0.8, z0), 'stick walks through the crowd'); await snap(m, 'touch-crowd'); }
    await start('construct', 6, 'g.ui.choices');
    await m.locator('#choices button').nth(1).tap(); ok(await until(m, () => __MX__.g.vars.back === 'yes', null, 5000), 'tapping a reply chooses it');
    await start('dojo', 3, 'g.combat.enc');
    { const b = await pad('attack'); for (let i = 0; i < 80 && !(await ev(m, () => __MX__.g.ui.meter?.v > 0)); i++) await tap(b); ok(await ev(m, () => __MX__.g.ui.meter?.v > 0), 'Hit lands strikes in the dojo'); await snap(m, 'touch-dojo'); }
    await start('dojo', 4, 'g.combat.enc');
    { const b = await pad('counter'); await touch('touchStart', b); ok(await until(m, () => __MX__.g.ui.meter?.v > 0, null, 20000), 'holding Parry blocks'); await touch('touchEnd'); }
    await m.context().close();
  }
} catch (e) { ok(false, e.message); }
for (const e of new Set(errs)) console.log('[error]', e.slice(0, 400));
await browser.close(); srv.close();
process.exit(bad || errs.length ? 1 : 0);
