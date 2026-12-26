// Against serve-realtime, with playwright-core on NODE_PATH. WEBKIT=1 also
// checks native taps and text entry in WebKit; multi-touch uses Chromium CDP.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
const url = process.env.THONGS_URL ?? 'http://localhost:8766/games/thongs/';

async function exercise(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const tap = selector => page.locator(selector).tap();
  const state = screen => page.waitForSelector(`body[data-state="${screen}"]`);
  const fx = () => page.getAttribute('body', 'data-effects');
  const calls = () => page.locator('#calls span').allTextContents();
  await page.waitForSelector('#labs-open');
  assert.equal(await fx(), 'off');
  const cdp = browser.browserType() === chromium && await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  if (cdp) {
    const at = y => ({ x: width / 2, y, id: 1 });
    await touch('touchStart', at(height * 0.7));
    await touch('touchMove', at(height * 0.6));
    await touch('touchMove', at(height * 0.45));
    await touch('touchEnd');
    await page.waitForFunction(() => document.querySelector('#menu').scrollTop > 0);
  }
  await tap('#motion');
  assert.equal(await fx(), 'on');
  await tap('#motion');
  await page.reload();
  await page.waitForSelector('#labs-open');
  assert.equal(await fx(), 'off');
  await tap('#labs-open');
  assert.deepEqual(await page.locator('#labs-category option').evaluateAll(items => items.map(el => el.value)),
    ['stomp-v1', 'tamworth-v1', 'bondi-v1']);
  await tap('#labs-progress');
  await tap('#labs-devices summary');
  await tap('#labs-code');
  await page.keyboard.type('sample');
  assert.equal(await page.inputValue('#labs-code'), 'sample');
  assert.equal(await page.locator('#mute').textContent(), '🔊 Mute (M)');
  await tap('#labs-close');
  await tap('#songs button:first-child');
  await state('play');
  if (cdp) {
    const lane = (index, id) => page.locator('#calls span').nth(index).evaluate((el, id) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: innerHeight * 0.8, id };
    }, id);
    const a = await lane(0, 1), b = await lane(3, 2), next = await lane(1, 1);
    await touch('touchStart', a);
    await touch('touchStart', a, b);
    assert.deepEqual(await calls(), ['OFF BEAT', '', '', 'OFF BEAT']);
    await touch('touchMove', next, b);
    assert.equal((await calls())[1], 'OFF BEAT');
    await touch('touchEnd');
    await touch('touchStart', next, b);
    await touch('touchCancel');
    await page.touchscreen.tap(a.x, a.y);
    await page.touchscreen.tap(a.x, a.y);
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  }
  await page.keyboard.down('KeyJ');
  assert.equal((await calls())[2], 'OFF BEAT');
  await tap('#pause-btn');
  await state('paused');
  await tap('#resume');
  await state('play');
  await page.keyboard.up('KeyJ');
  assert.deepEqual(await calls(), ['', '', '', '']);
  await tap('#pause-btn');
  await tap('#quit');
  await state('menu');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(browser.browserType().name(), width, height, 'OK');
}

for (const engine of process.env.WEBKIT ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROME } : {});
  try {
    await exercise(browser, 375, 667);
    await exercise(browser, 844, 390);
  } finally { await browser.close(); }
}
