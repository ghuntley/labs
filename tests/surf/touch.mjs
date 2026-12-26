// Against serve-realtime, with CHROME and playwright-core on NODE_PATH:
//   node tests/surf/touch.mjs [port]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROME, headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const lane = name => page.waitForSelector(`#game[aria-label="Surf · ${name} lane"]`);
  const scroll = async (selector, x, y) => {
    await touch('touchStart', { x, y });
    for (const dy of [30, 70, 110]) await touch('touchMove', { x, y: y - dy });
    await touch('touchEnd');
    await page.waitForFunction(s => document.querySelector(s).scrollTop > 0, selector);
  };
  await page.goto(`http://localhost:${Number(process.argv[2]) || 8766}/games/surf/?demo=30`);
  await page.waitForSelector('#labs-open');
  await scroll('#menu', 60, 690);
  await page.tap('#yt-url');
  await page.keyboard.insertText('https://example.invalid/');
  assert.equal(await page.inputValue('#yt-url'), 'https://example.invalid/');
  assert.equal(await page.locator('#yt-url').evaluate(el => getComputedStyle(el).userSelect), 'text');
  await page.tap('#motion-menu');
  await page.reload();
  await page.waitForSelector('body[data-reduced-motion="true"] #menu');
  await page.tap('#demo');
  await page.waitForSelector('#pause-btn');

  // First thumb swipes right from the left half. Steer back with the other
  // thumb before either lifts: no blocked pointer, tap-on-lift or pinch zoom.
  const left = { id: 1, x: 105, y: 600 }, right = { id: 2, x: 265, y: 600 };
  await touch('touchStart', { ...left, x: 60 });
  await touch('touchMove', left);
  await lane('right');
  await touch('touchStart', left, { ...right, x: 320 });
  await touch('touchMove', left, right);
  await lane('centre');
  await touch('touchEnd');
  await page.touchscreen.tap(40, 500);
  await lane('left');
  await page.touchscreen.tap(350, 500);
  await lane('centre');
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);

  await touch('touchStart', left);
  await page.keyboard.press('p');
  await page.waitForSelector('#paused');
  await page.keyboard.press('p');
  await touch('touchEnd');
  await page.tap('#pause-btn');
  await lane('centre');
  assert.equal(await page.isChecked('#motion-pause'), true);
  await page.tap('#motion-pause');
  assert.equal(await page.isChecked('#motion-menu'), false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('#motion-pause:checked:disabled');
  await page.tap('#resume');
  await page.waitForSelector('#pause-btn');
  assert.equal(await page.locator('#flash').evaluate(el => getComputedStyle(el).display), 'none');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.tap('#pause-btn');
  await page.tap('#quit');
  await page.tap('#labs-open');
  await page.waitForFunction(() => document.querySelector('#labs-feed').textContent === 'Live');
  await page.tap('#labs-progress');
  await page.tap('#labs-devices summary');
  const panel = await page.locator('.labs-scroll').boundingBox();
  await scroll('.labs-scroll', panel.x + 20, panel.y + panel.height - 20);
  await page.tap('#labs-close');
  assert.deepEqual(errors, []);
  console.log('Surf: touch steering, pause, motion settings, zoom, text entry and scrolling passed');
} finally {
  await browser.close();
}
