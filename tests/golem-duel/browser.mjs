// Real input, real touch, two profiles, leaderboard, offline and capture checks.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.GOLEM_URL ?? 'http://localhost:8766/games/golem-duel/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [], foreign = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { query = '?test&view=flat&seed=4', offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(url).origin) foreign.push(r.url()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, (r) => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await ready(p);
  return p;
}
const ready = (p) => p.waitForFunction(() => document.body.dataset.view);
const on = (p, s) => p.waitForFunction((s) => document.body.dataset.screen === s, s);
const N = (p) => p.evaluate(() => window.__duel.n);
const tell = (p, ...c) => p.evaluate((c) => window.__duel.tell(...c), c);
const when = (p, f, arg) => p.waitForFunction(f, arg);
const hold = (p) => tell(p, 'place 0 6 0 -6 10');
const lose = (p) => tell(p, 'auto 0', 'pips 1', 'place 0 2 0 -3 0.1', 'force 0');

try {
  // ---- desktop
  const a = await open();
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#open-settings');
  await a.fill('#opt-shake', '0');
  await a.click('[data-bind=roll]');
  await a.keyboard.press('KeyL');
  assert.match(await a.textContent('[data-bind=roll]'), /RollL/);
  await a.keyboard.press('Escape');
  assert.ok(await a.isHidden('#settings'));
  await a.click('#play'); await on(a, 'play');
  await hold(a);
  await a.keyboard.down('KeyW'); await when(a, () => __duel.n.kz < 5); await a.keyboard.up('KeyW');
  await a.keyboard.down('KeyD'); await when(a, () => __duel.n.kx > 0.8); await a.keyboard.up('KeyD');
  await a.keyboard.press('KeyL'); await when(a, () => __duel.n.act === 'roll');
  await when(a, () => __duel.n.act === 'free');
  await a.mouse.down(); await a.mouse.up(); await when(a, () => __duel.n.act === 'strike');
  const cam = (await N(a)).cam;
  await a.keyboard.down('KeyE'); await when(a, (c) => Math.abs(__duel.n.cam - c) > 0.3, cam); await a.keyboard.up('KeyE');
  if (await a.evaluate(() => !!document.pointerLockElement)) {
    const c2 = (await N(a)).cam;
    await a.mouse.move(300, 300); await a.mouse.move(420, 300, { steps: 4 });
    await when(a, (c) => Math.abs(__duel.n.cam - c) > 0.1, c2);
  }
  await a.keyboard.press('KeyR'); await when(a, () => document.body.dataset.runs === '2' && __duel.n.ms < 1500);
  await a.keyboard.press('KeyP'); await on(a, 'paused');
  const frozen = (await N(a)).ms;
  await a.waitForTimeout(400);
  assert.equal((await N(a)).ms, frozen);
  await a.keyboard.press('Escape'); await on(a, 'play');
  await a.keyboard.press('KeyM');
  assert.equal(await a.evaluate(() => JSON.parse(localStorage.getItem('golem-duel.prefs-v1')).muted), true);
  await a.keyboard.press('KeyM');
  // a full ranked win
  await a.evaluate(() => { __duel.tell('auto 1'); for (let i = 0; i < 200 && __duel.n.state === 'playing'; i++) __duel.skip(60); });
  await on(a, 'result');
  assert.equal(await a.textContent('#result-title'), 'Victory');
  assert.match(await a.textContent('#verdict'), /first victory/);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  assert.match(await a.textContent('#labs-rows li[data-mine=true]'), /\d:\d\d\.\d/);
  await a.click('#labs-close');
  await a.waitForTimeout(600);
  await a.click('#again'); await on(a, 'play');
  await lose(a); await on(a, 'result');
  assert.match(await a.textContent('#lesson'), /overhead slam/);
  await a.click('#to-menu'); await on(a, 'menu');
  await a.reload(); await ready(a);
  assert.match(await a.textContent('#record'), /Fastest/);
  await a.click('#practice'); await on(a, 'play');
  await when(a, () => document.getElementById('hud').dataset.phase === '2');
  await a.keyboard.press('Escape'); await on(a, 'paused');
  await a.click('#quit'); await on(a, 'menu');
  await a.context().close();
  console.log('desktop: keys, remap, mouse, look, restart, pause, win, leaderboard, loss, practice OK');

  // ---- touch, offline
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (s) => { const b = await m.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, 1]; };
  await m.tap('#open-settings');
  await m.waitForTimeout(450);
  await touch('touchStart', [100, 650]);
  for (let y = 640; y > 300; y -= 20) await touch('touchMove', [100, y]);
  await touch('touchEnd');
  await when(m, () => document.getElementById('settings-body').scrollTop > 50);
  await m.waitForTimeout(300);
  await m.tap('#close-settings');
  await m.tap('#play'); await on(m, 'play');
  assert.ok(await m.isVisible('#btn-roll'));
  await hold(m);
  await touch('touchStart', [90, 700]);
  await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
  await when(m, () => __duel.n.kz < 5.3);
  const roll = await mid('#btn-roll');
  await touch('touchStart', [90, 650], roll);
  await when(m, () => __duel.n.act === 'roll');
  await touch('touchEnd', roll);
  await touch('touchMove', [140, 700]);
  await when(m, () => __duel.n.act === 'free' && __duel.n.kx > 0.8);
  const strike = await mid('#btn-strike');
  await touch('touchStart', [140, 700], strike);
  await when(m, () => __duel.n.act === 'strike');
  await touch('touchCancel');
  assert.equal(await m.evaluate(() => document.querySelectorAll('#stick.on, #pad .down').length), 0);
  const c0 = (await N(m)).cam;
  await touch('touchStart', [300, 400]);
  for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]);
  await touch('touchEnd');
  await when(m, (c) => Math.abs(__duel.n.cam - c) > 0.2, c0);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  await m.tap('#btn-pause'); await on(m, 'paused');
  await m.tap('#resume'); await on(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 });
  await when(m, () => { const c = document.getElementById('game'); return c.width > c.height; });
  await lose(m); await on(m, 'result');
  await m.waitForTimeout(600);
  await m.tap('#again'); await on(m, 'play');
  await m.context().close();
  console.log('touch: scroll, steer+roll, steer+strike, cancel, look, pause, rotate, offline OK');

  // ---- two profiles
  const p1 = await open(), p2 = await open();
  await p1.click('#play'); await when(p1, () => document.getElementById('rivals').dataset.status === 'live');
  await hold(p1);
  await p2.click('#play');
  await when(p1, () => document.querySelectorAll('#rival-list li').length === 1);
  await when(p2, () => document.querySelectorAll('#rival-list li').length === 1);
  await tell(p2, 'health 1200');
  await when(p1, () => document.getElementById('rival-list').textContent.includes('80%'));
  await tell(p2, 'fury 600', 'place 0 6 0 -6 10');
  await when(p1, () => !!document.querySelector('#rival-list li.fury') && document.getElementById('toasts').textContent.includes('enraged'));
  await tell(p2, 'fury 30', 'auto 1', 'force 0');
  await when(p1, () => !!document.querySelector('#rival-list li.won'));
  await on(p2, 'result');
  await when(p2, () => document.querySelectorAll('#result-rivals li').length === 2);
  await p2.click('#to-menu');
  await when(p1, () => document.querySelectorAll('#rival-list li').length === 0);
  await p2.click('#play');
  await when(p1, () => document.querySelectorAll('#rival-list li').length === 1);
  await p1.context().setOffline(true);
  await when(p1, () => document.querySelectorAll('#rival-list li').length === 0);
  const t0 = (await N(p1)).ms;
  await when(p1, (t) => __duel.n.ms > t + 300, t0);
  await p1.context().setOffline(false);
  await when(p1, () => document.querySelectorAll('#rival-list li').length === 1);
  await p1.context().close(); await p2.context().close();
  console.log('rivals: join, progress, phase, win, standings, leave, reconnect OK');

  // ---- text entry in the shared panel on touch
  const t = await open(phone);
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await t.context().close();

  // ---- deterministic capture, no network
  const f = await open({ viewport: { width: 960, height: 540 } }, { query: '?trailer=1&view=flat' });
  const net = [];
  f.on('request', (r) => { if (/sdk|realtime/.test(r.url())) net.push(r.url()); });
  await f.reload(); await when(f, () => window.__TRAILER__);
  const shoot = () => f.evaluate(async () => {
    const T = window.__TRAILER__;
    T.reset({ seed: 4, at: [0, 3, 0, -2], move: 'slam', hud: true });
    T.skip(60);
    for (let i = 0; i < 30; i++) await T.step(1 / 30);
    return { s: T.state(), e: T.events().map((e) => e.kind) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(one.e.includes('slam'));
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
  assert.deepEqual(foreign, []);
} finally {
  await browser.close();
}
