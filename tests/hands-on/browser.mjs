// Real keyboard, mouse and touch input, two profiles, leaderboard, offline and capture checks.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HANDSON_URL ?? 'http://localhost:8766/games/hands-on/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1100, height: 640 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { query = '', offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  await p.waitForFunction(() => document.body.dataset.screen !== 'loading', null, { timeout: 60000 });
  return p;
}
const data = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const until = (p, k, v, timeout = 20000) => p.waitForFunction(([k, v]) => document.getElementById('hud').dataset[k] === String(v), [k, v], { timeout });
const screen = (p, s) => p.waitForFunction(s => document.body.dataset.screen === s, s);
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const holding = (p, o) => p.waitForFunction(o => { const d = document.getElementById('hud').dataset; return d.holding === o && d.ready === '1'; }, o);
const idle = p => until(p, 'phase', 'idle');
const where = (p, o) => peek(p, o => window.__handsOn.where(o), o);
const speed = (p, s) => peek(p, s => { window.__handsOn.G.speed = s; }, s);
// Wait inside the page for the catch window, then report so the test can press.
const catchWindow = p => p.waitForFunction(() => { const m = window.__handsOn.me; return m.ballState === 'air' && m.tossHit - m.tossT < 0.16; }, null, { polling: 5 });
const finishEvening = p => peek(p, () => { const { G, me, Bot } = window.__handsOn; G.bot = new Bot(me, { follow: G.session, delay: 0 }); G.speed = 4; });

try {
  // ---- desktop: settings, keyboard, mouse, results, leaderboard
  const a = await open();
  await screen(a, 'title');
  await a.click('#open-settings');
  await a.fill('#set-shake', '0');
  await a.click('#set-tone [data-tone=c]');
  await a.click('#rebind summary');
  await a.click('#binds [aria-label^="Put down"]');
  await a.keyboard.press('KeyZ');
  assert.match(await a.textContent('#binds'), /Put downZ/);
  await a.keyboard.press('Escape');
  await a.waitForSelector('#menu:not([open])', { state: 'attached' });
  await a.click('#play');
  await screen(a, 'play');
  assert.equal(await peek(a, () => window.__handsOn.cam.shake), 0);
  await until(a, 'online', 1);

  // click the controller itself
  await a.waitForTimeout(300);
  let at = await where(a, 'pad');
  await a.mouse.move(at.x, at.y);
  await a.waitForSelector('#hover.on');
  await a.mouse.click(at.x, at.y);
  await holding(a, 'pad');
  await until(a, 'goals', 1);
  await a.mouse.move(5, 300);
  await a.keyboard.down('KeyD'); await a.keyboard.down('KeyE');
  await until(a, 'lx', '1.0'); await until(a, 'rt', '1.0');
  await a.waitForFunction(() => window.__handsOn.me.pad.rt > 0.9);
  await a.keyboard.up('KeyD'); await a.keyboard.up('KeyE');
  await until(a, 'lx', '0.0');
  await a.keyboard.press('Space');
  await until(a, 'tricks', 1);
  await a.keyboard.press('KeyZ');
  await idle(a);

  await speed(a, 2);
  await a.keyboard.press('Digit2'); await holding(a, 'mug');
  await a.click('#act'); await until(a, 'sips', 1); await holding(a, 'mug');
  await a.mouse.click(550, 200, { button: 'right' }); await idle(a);
  await a.keyboard.press('Digit4'); await until(a, 'drawer', 1); await idle(a);
  await a.click('#use-lamp'); await until(a, 'lamp', 1); await idle(a);

  // drag to look around
  await a.mouse.move(600, 150); await a.mouse.down(); await a.mouse.move(500, 150, { steps: 5 }); await a.mouse.up();
  assert.ok(Math.abs(await peek(a, () => window.__handsOn.cam.lookYaw)) > 0.2);

  // a timed catch, then a miss
  await a.keyboard.press('Digit3'); await holding(a, 'ball');
  await speed(a, 0.3);
  await a.keyboard.press('Space'); await catchWindow(a); await a.keyboard.press('Space');
  await until(a, 'catches', 1); await holding(a, 'ball');
  await speed(a, 2);
  await a.keyboard.press('Space'); await idle(a);
  assert.equal(await data(a, 'ball'), 'rest');

  await a.keyboard.press('KeyT'); await until(a, 'slow', 1);
  await a.click('#slow'); await until(a, 'slow', 0);
  await a.keyboard.press('KeyM');
  assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'true');
  await a.keyboard.press('KeyM');

  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => window.__handsOn.me.time);
  await a.waitForTimeout(300);
  assert.equal(await peek(a, () => window.__handsOn.me.time), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');

  await finishEvening(a);
  await a.waitForFunction(() => document.body.dataset.screen === 'results', null, { timeout: 60000 });
  const final = +(await a.textContent('#res-score'));
  assert.ok(final >= 800);
  await a.click('#post');
  await a.waitForSelector('#post-note:text("Posted")');
  await a.click('#again'); await screen(a, 'play'); await until(a, 'score', 0); await until(a, 'goals', 0);
  assert.match(await a.textContent('#banner'), /Evening 2/);
  await a.click('#pause'); await a.click('#go-board');
  await a.waitForSelector('#board-list li.me');
  await a.click('#back'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await a.waitForFunction(() => document.body.dataset.screen === 'title', null, { timeout: 60000 });
  assert.match(await a.textContent('#title-best'), new RegExp(String(final)));
  await a.context().close();
  console.log('desktop: settings, remap, mouse, keys, catch, pause, results, leaderboard, reload OK');

  // ---- touch, offline
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel, id = 0) => { const b = await m.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
  await m.tap('#open-settings');
  await m.waitForSelector('#menu[open]');
  await touch('touchStart', [60, 600]);
  for (let y = 590; y > 300; y -= 20) await touch('touchMove', [60, y]);
  await touch('touchEnd');
  await m.waitForFunction(() => document.getElementById('menu-scroll').scrollTop > 50);
  await m.tap('#set-assist');
  assert.ok(await m.isChecked('#set-assist'));
  await m.tap('#back');
  await m.tap('#free');
  await screen(m, 'play');
  await until(m, 'mode', 'free');
  assert.equal(await data(m, 'online'), '0');
  assert.equal(await data(m, 'seated'), '2');

  await m.waitForTimeout(300);
  at = await where(m, 'pad');
  await m.touchscreen.tap(at.x, at.y);
  await holding(m, 'pad');
  assert.ok(await m.isVisible('#stick-l'));
  const [sx, sy] = await mid('#stick-l'), [rx, ry] = await mid('#stick-r'), up = await mid('#climb', 1);
  await touch('touchStart', [sx, sy]);
  await touch('touchMove', [sx + 25, sy]); await touch("touchMove", [sx + 60, sy]);
  await touch('touchStart', [sx + 60, sy], up);
  await until(m, 'lx', '1.0'); await until(m, 'rt', '1.0');
  await touch('touchStart', [sx + 60, sy], up, [rx, ry - 50, 2]);
  await m.waitForFunction(() => window.__handsOn.me.input.ry > 0.8);
  await touch('touchEnd', up);
  await until(m, 'rt', '0.0');
  assert.equal(await data(m, 'lx'), '1.0');
  await touch('touchCancel');
  await until(m, 'lx', '0.0');
  assert.equal(await m.getAttribute('#stick-l', 'aria-pressed'), 'false');
  await m.tap('#flip'); await until(m, 'tricks', 1);
  await m.tap('#down'); await idle(m);

  // drag to look, without picking anything up
  await touch('touchStart', [250, 300]);
  for (let x = 240; x > 140; x -= 15) await touch('touchMove', [x, 300]);
  await touch('touchEnd');
  assert.ok(Math.abs(await peek(m, () => window.__handsOn.cam.lookYaw)) > 0.2);
  assert.equal(await data(m, 'phase'), 'idle');

  await speed(m, 2);
  await m.tap('#use-mug'); await holding(m, 'mug');
  await m.tap('#act'); await until(m, 'sips', 1); await holding(m, 'mug');
  await m.tap('#use-ball'); await holding(m, 'ball');
  await m.touchscreen.tap(200, 400); await until(m, 'catches', 1);
  await m.tap('#down'); await idle(m);
  await m.tap('#use-lamp'); await until(m, 'lamp', 1);
  assert.equal(await peek(m, () => visualViewport.scale), 1);

  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForFunction(() => { const c = document.getElementById('scene'); return c.width > c.height; });
  await m.tap('#pause'); await screen(m, 'paused');
  await m.tap('#go-help');
  assert.match(await m.textContent('#help-list'), /Left stick/);
  await m.tap('#back'); await m.tap('#quit'); await screen(m, 'title');
  await m.context().close();
  console.log('touch: scroll, tap to pick up, two sticks + climb, cancel, look, rotate, offline OK');

  // ---- two profiles at one table
  const p1 = await open(), p2 = await open();
  await p1.click('#play'); await until(p1, 'online', 1);
  await p2.click('#free');
  await until(p1, 'peers', 1); await until(p2, 'peers', 1);
  assert.match(await p1.textContent('#net-text'), /2 live/);
  await p2.keyboard.press('Digit5');
  await p1.waitForFunction(() => document.getElementById('hud').dataset.peeracts.includes('+lamp'));
  await idle(p2);
  // wave and wave back
  await p2.keyboard.press('KeyG'); await until(p1, 'peeracts', 'wave+lamp');
  await p1.keyboard.press('KeyG');
  await p1.waitForFunction(() => window.__handsOn.G.session.tally.together >= 1);
  await p2.waitForFunction(() => window.__handsOn.G.session.tally.together >= 1);
  // shared glow
  await peek(p2, () => window.__handsOn.table.credit(4));
  await p1.waitForFunction(() => window.__handsOn.table.glow > 0.1);
  // race for the star
  await p1.keyboard.press('Digit1'); await holding(p1, 'pad');
  await p2.keyboard.press('Digit1'); await until(p1, 'peeracts', 'pad+lamp');
  await p2.keyboard.down('KeyA');
  await p1.waitForFunction(() => window.__handsOn.table.seats.find(s => s.kind === 'peer').actor.pad.lx < -0.5);
  await p2.keyboard.up('KeyA');
  await p1.waitForFunction(() => { const { table, me } = window.__handsOn; if (table.star.live) me.drone.pos.copy(table.starAt); return window.__handsOn.G.session.tally.stars === 1; }, null, { timeout: 45000 });
  await p2.waitForFunction(() => { const t = window.__handsOn.table; return !t.star.live && t.star.by && t.star.by !== t.seatId; });
  await p1.waitForFunction(() => +document.getElementById('hud').dataset.score >= 150);
  // p2 leaves; p1 carries on
  await p2.context().close();
  await until(p1, 'peers', 0); await until(p1, 'seated', 2);
  assert.equal(await data(p1, 'holding'), 'pad');
  await p1.context().close();
  console.log('multiplayer: join, mirrored actions, wave back, shared glow, star race, leave OK');

  // ---- deterministic capture, no network
  const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=0' });
  const net = [];
  f.on('request', r => { if (/sdk|realtime/.test(r.url())) net.push(r.url()); });
  await f.reload(); await f.waitForFunction(() => window.__TRAILER__, null, { timeout: 60000 });
  const shoot = () => f.evaluate(() => {
    const T = window.__TRAILER__;
    T.reset({ seed: 4, goals: true }); T.auto(0, { follow: true }); T.skip(3);
    for (let i = 0; i < 5; i++) T.step(1 / 60);
    return { s: T.state(), e: T.events.length, img: document.getElementById('scene').toDataURL().slice(-3000) };
  });
  const one = await shoot(), two = await shoot();
  assert.equal(one.s.holding, 'pad');
  assert.deepEqual(one.s, two.s);
  assert.equal(one.e, two.e);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
