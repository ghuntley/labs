// Against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/arch-600/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { ROPE_BARS, height } from '../../games/arch-600/js/race.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ARCH_URL || 'http://localhost:8766/games/arch-600/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const errors = [];
async function phone(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', err => errors.push(err.message));
  const cdp = await page.context().newCDPSession(page);
  const center = id => page.locator(id).evaluate(node => {
    const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 44 || r.height < 44 || !node.contains(document.elementFromPoint(x, y))) throw Error(`Cannot tap ${node.id} on ${document.body.dataset.screen} / ${document.querySelector('#hud').dataset.state}`);
    return { x, y };
  });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => { await touch('touchStart', await center(id)); await touch('touchEnd'); };
  const screen = name => page.waitForSelector(`body[data-screen=${name}]`);
  const beat = () => page.waitForFunction(() => document.querySelector('#hud[data-state=swing][data-ready=true]') !== null,
    null, { timeout: 5500 });
  async function climb(hand, bar, key) {
    const point = await center(`#${hand}`);
    await beat();
    if (key) await page.keyboard.press(key);
    else { await touch('touchStart', point); await touch('touchEnd'); }
    await page.waitForFunction(b => document.querySelector('#bar').textContent === String(b), bar, { timeout: 2000 });
  }
  const peers = n => page.waitForSelector(`#hud[data-peers="${n}"]`);
  const open = async () => { await page.goto(url); await page.waitForSelector('#scene[data-engine]'); };
  const inspect = async () => {
    for (const id of ['#left', '#right', '#pump', '#chalk', '#camera', '#pause', '#look']) await center(id);
    assert.ok(await page.evaluate(() => {
      const meter = document.querySelector('#swing').getBoundingClientRect();
      return meter.y > innerHeight / 2 && meter.bottom <= innerHeight && visualViewport.scale === 1 && document.body.scrollWidth === innerWidth;
    }));
  };
  return { page, touch, center, tap, open, screen, peers, inspect, climb, beat };
}
try {
  const a = await phone(390, 844), b = await phone(844, 390);
  await a.open(); await a.tap('#how'); await a.tap('#help .close'); await a.tap('#sound'); await a.tap('#leaders');
  await a.tap('#publish'); await a.tap('#boards .close'); await a.tap('#play'); await a.screen('hud'); await a.inspect();
  assert.equal(await a.page.textContent('#bar'), '0');
  await b.open(); await b.tap('#play'); await b.screen('hud'); await b.inspect();
  await Promise.all([a.peers(1), b.peers(1)]);
  await b.tap('#camera'); await b.page.waitForSelector('#hud[data-camera=drone]');
  await a.climb('left', 1);
  await b.page.waitForFunction(() => document.querySelector('#position').textContent === '2/2');
  assert.match(await b.page.locator('#labels div:visible').first().innerText(), /· 1/);
  await a.tap('#pause'); await a.screen('paused'); await b.peers(0);
  await a.tap('#resume'); await a.screen('hud'); await b.peers(1);
  await a.tap('#left'); // Wrong hand after a real catch. Keep the same live seat.
  await a.page.waitForSelector('#hud[data-state=rescue][data-roped=true]');
  assert.equal(await a.page.locator('#left').isVisible(), false);
  await b.page.waitForFunction(() => document.querySelector('#dots .falling') &&
    /↓ [1-3] m/.test(document.querySelector('#labels').textContent));
  await a.page.waitForSelector('#hud[data-state=swing][data-next="1"]');
  assert.equal(await a.page.textContent('#bar'), '1');
  await a.inspect(); await b.peers(1);
  for (let bar = 2; bar <= ROPE_BARS + 1; bar++) {
    await a.climb(bar % 2 ? 'left' : 'right', bar, bar % 2 ? 'a' : 'd');
  }
  await a.page.waitForSelector('#hud[data-roped=false] #call .ropeOff');
  assert.equal(await a.page.textContent('#safety'), 'Free solo');
  await a.tap('#left'); // This time it is a free-solo fall.
  await a.page.waitForSelector('#hud[data-state=fall]');
  assert.equal(await a.page.locator('#left').isVisible(), false);
  await b.page.waitForFunction(() => document.querySelector('#dots .falling') &&
    /↓ (?:[5-9]\d|1\d\d) m/.test(document.querySelector('#labels').textContent));
  await a.screen('result'); await b.peers(0);
  assert.match(await a.page.textContent('#runInfo'), /Wipeout · Wrong hand/);
  assert.equal(await a.page.textContent('#finish'), `Bar ${ROPE_BARS + 1} / 600`);
  assert.equal(Number(await a.page.getAttribute('#hud', 'data-drop')), Math.round(height(ROPE_BARS + 1)));
  await a.page.waitForFunction(() => document.querySelector('#receipt').textContent === 'Result submitted');
  await a.tap('#board'); await a.tap('#far');
  await a.page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Your rank:'));
  await a.tap('#boards .close'); await a.tap('#again'); await a.screen('hud'); await b.peers(1);
  assert.equal(await a.page.textContent('#bar'), '0');
  assert.equal(await a.page.getAttribute('#hud', 'data-drop'), '0');
  const pump = { ...await a.center('#pump'), id: 1 }, look = { ...await a.center('#look'), id: 2 };
  await a.touch('touchStart', pump); await a.touch('touchStart', pump, look);
  await a.page.waitForSelector('#look.down'); await a.page.waitForSelector('#pump.down');
  await a.touch('touchCancel'); await a.page.waitForSelector('#controls .down', { state: 'detached' });
  await a.inspect(); await b.page.close();
  await a.tap('#pause'); await a.tap('#restart'); await a.screen('hud');
  const left = await a.center('#left');
  await a.beat();
  for (let i = 0; i < 2; i++) { await a.touch('touchStart', left); await a.touch('touchEnd'); }
  await a.page.waitForSelector('#hud[data-state=swing][data-next="1"]');
  assert.equal(await a.page.evaluate(() => visualViewport.scale), 1);
  assert.equal(await a.page.textContent('#bar'), '1');
  await a.page.close();
  console.log('OK: one-tap auto-grab, two live profiles, leave/rejoin, rope save, unclip, remote plunge, wipeout, publication, retry, multi-touch cancellation and rapid taps');

  const solo = await phone(375, 667);
  await solo.page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } }));
  await solo.page.route('**/realtime/**', route => route.abort());
  await solo.open(); await solo.tap('#play'); await solo.screen('hud'); await solo.inspect();
  await solo.page.setViewportSize({ width: 667, height: 375 });
  await solo.page.waitForFunction(() => innerWidth === 667); await solo.inspect();
  await solo.climb('left', 1, 'j');
  assert.equal(await solo.page.innerText('#online'), 'SOLO');
  await solo.page.context().setOffline(true);
  await solo.page.unroute('**/realtime/**');
  await solo.page.context().setOffline(false);
  await solo.climb('right', 2, 'l');
  await solo.page.waitForFunction(() => document.querySelector('#online').textContent === 'Live');
  assert.equal(await solo.page.textContent('#bar'), '2');
  await solo.climb('left', 3, 'a');
  await solo.page.waitForSelector('#hud[data-state=rescue]'); // Hang until grip is exhausted.
  await solo.page.waitForSelector('#hud[data-state=swing][data-next="1"]');
  assert.equal(await solo.page.textContent('#bar'), '3');
  await solo.climb('right', 4, 'd');
  await solo.tap('#pause'); await solo.tap('#bank'); await solo.screen('result');
  await solo.page.keyboard.press('r'); await solo.screen('hud');
  assert.equal(await solo.page.textContent('#bar'), '0');
  await solo.page.close();
  console.log('OK: denied storage, dead API, local progress, automatic admission, orientation change, grip exhaustion and keyboard restart');

  const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  let requests = 0;
  stage.on('request', req => { if (req.url().includes('/realtime/') || req.url().includes('/sdk/')) requests++; });
  stage.on('pageerror', err => errors.push(err.message));
  await stage.goto(`${url}?trailer=1`); await stage.waitForFunction(() => !!window.__TRAILER__);
  const [first, second] = await stage.evaluate(() => {
    const d = window.__TRAILER__;
    const frame = () => {
      d.reset({ mode: 'pov', climber: { bar: 299, angle: .38, omega: 2.6 }, rivals: [{ bar: 302, rate: 1 }] });
      d.action('pump'); d.action('release'); d.step(.5);
      if (d.state().bar !== 302 || d.canvas.width !== 1920 || d.canvas.height !== 1080) throw Error('Capture setup failed');
      return d.canvas.toDataURL();
    };
    const a = frame();
    d.climber({ bar: 300 }); d.action('left');
    if (d.step(1.8).pose.drop < 50 || !d.step(1).impact || d.state().pose.drop !== 216) throw Error('Missing freefall');
    d.climber({ bar: 598, rate: 4 }); d.camera('finish'); d.step(1);
    d.camera('wide'); d.render();
    return [a, frame()];
  });
  assert.ok(first.length > 50000 && first === second);
  assert.equal(await stage.locator('button:visible').count(), 0);
  assert.equal(requests, 0); assert.deepEqual(errors, []);
  console.log('OK: deterministic pixel-identical 1920×1080 reset after finish, no UI or network');
} finally { await browser.close(); }
