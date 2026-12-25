// Against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/arch-600/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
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
    if (r.width < 44 || r.height < 44 || !node.contains(document.elementFromPoint(x, y))) throw Error(`Cannot tap ${node.id}`);
    return { x, y };
  });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => { await touch('touchStart', await center(id)); await touch('touchEnd'); };
  const screen = name => page.waitForSelector(`body[data-screen=${name}]`);
  const peers = n => page.waitForSelector(`#hud[data-peers="${n}"]`);
  const open = async () => { await page.goto(url); await page.waitForSelector('#scene[data-engine]'); };
  const inspect = async () => {
    for (const id of ['#left', '#right', '#pump', '#chalk', '#camera', '#pause', '#look']) await center(id);
    assert.ok(await page.evaluate(() => {
      const meter = document.querySelector('#swing').getBoundingClientRect();
      return meter.y > innerHeight / 2 && meter.bottom <= innerHeight && visualViewport.scale === 1 && document.body.scrollWidth === innerWidth;
    }));
  };
  return { page, touch, center, tap, open, screen, peers, inspect };
}
try {
  const a = await phone(390, 844), b = await phone(844, 390);
  await a.open(); await a.tap('#how'); await a.tap('#help .close'); await a.tap('#sound'); await a.tap('#leaders');
  await a.tap('#publish'); await a.tap('#boards .close'); await a.tap('#play'); await a.screen('hud'); await a.inspect();
  await a.tap('#left'); await a.page.waitForFunction(() => document.querySelector('#bar').textContent === '2');
  await a.tap('#right'); await a.page.waitForFunction(() => document.querySelector('#bar').textContent === '3');
  const pump = { ...await a.center('#pump'), id: 1 }, hand = { ...await a.center('#left'), id: 2 };
  await a.touch('touchStart', pump); await a.touch('touchStart', pump, hand);
  await a.page.waitForSelector('#left.down'); await a.page.waitForSelector('#pump.down');
  await a.touch('touchCancel'); await a.page.waitForSelector('#controls .down', { state: 'detached' });
  await a.inspect();
  await b.open(); await b.tap('#play'); await b.screen('hud'); await b.inspect();
  await Promise.all([a.peers(1), b.peers(1)]);
  await b.page.waitForFunction(() => document.querySelector('#position').textContent === '2/2');
  await b.tap('#camera'); await b.page.waitForSelector('#hud[data-camera=drone]');
  assert.match(await b.page.locator('#labels div:visible').first().innerText(), /· [1-9]/);
  await a.tap('#pause'); await a.screen('paused'); await b.peers(0);
  await a.tap('#resume'); await a.screen('hud'); await b.peers(1);
  await a.tap('#pause'); await a.tap('#bank'); await a.screen('result');
  await a.page.waitForFunction(() => document.querySelector('#receipt').textContent === 'Result submitted');
  await a.tap('#board'); await a.tap('#far');
  await a.page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Your rank:'));
  await a.page.close(); await b.page.close();
  console.log('OK: touch, simultaneous inputs, cancellation, two live profiles, projected rival, leave/rejoin and publication');

  const solo = await phone(375, 667);
  await solo.page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } }));
  await solo.page.route('**/realtime/**', route => route.abort());
  await solo.open(); await solo.tap('#play'); await solo.screen('hud'); await solo.inspect();
  await solo.page.keyboard.press('j'); await solo.page.waitForFunction(() => document.querySelector('#bar').textContent === '2');
  assert.equal(await solo.page.innerText('#online'), 'SOLO');
  await solo.page.unroute('**/realtime/**');
  await solo.page.waitForFunction(() => document.querySelector('#online').textContent === 'Live');
  assert.equal(await solo.page.textContent('#bar'), '2');
  await solo.page.setViewportSize({ width: 667, height: 375 }); await solo.inspect();
  await solo.page.close();
  console.log('OK: denied storage, dead API, local progress, automatic admission and orientation change');

  const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  let requests = 0;
  stage.on('request', req => { if (req.url().includes('/realtime/') || req.url().includes('/sdk/')) requests++; });
  stage.on('pageerror', err => errors.push(err.message));
  await stage.goto(`${url}?trailer=1`); await stage.waitForFunction(() => !!window.__TRAILER__);
  const [first, second] = await stage.evaluate(() => {
    const d = window.__TRAILER__;
    const frame = () => {
      d.reset({ mode: 'pov', climber: { bar: 299, angle: .84 }, rivals: [{ bar: 302, rate: 1 }] });
      d.action('pump'); d.action('release'); d.step(.5);
      if (d.state().bar !== 302 || d.canvas.width !== 1920 || d.canvas.height !== 1080) throw Error('Capture setup failed');
      return d.canvas.toDataURL();
    };
    const a = frame();
    d.climber({ bar: 598, rate: 4 }); d.camera('finish'); d.step(1);
    d.camera('wide'); d.render();
    return [a, frame()];
  });
  assert.ok(first.length > 50000 && first === second);
  assert.equal(await stage.locator('button:visible').count(), 0);
  assert.equal(requests, 0); assert.deepEqual(errors, []);
  console.log('OK: deterministic pixel-identical 1920×1080 reset after finish, no UI or network');
} finally { await browser.close(); }
