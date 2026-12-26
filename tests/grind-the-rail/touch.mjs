// Run against serve-realtime with CHROME set and playwright-core on NODE_PATH.
// WEBKIT=1 also runs the touch and reduced-motion checks in WebKit.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
const url = process.env.GRIND_URL || 'http://localhost:8766/games/grind-the-rail/';

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const screen = name => page.waitForSelector(`#game[data-screen=${name}]`);
  const tap = selector => page.locator(selector).tap();
  const reduced = value => page.waitForSelector(`#game[data-reduced-motion=${value}]`);
  await page.goto(url);
  await page.waitForSelector('#labs-open');
  await page.evaluate(() => {
    window.touches = [];
    for (const type of ['touchstart', 'touchend', 'click']) document.addEventListener(type, e => {
      const button = e.composedPath().find(n => n instanceof HTMLButtonElement);
      if (button) window.touches.push([button.id, type, e.defaultPrevented]);
    });
  });
  await tap('#help');
  await screen('help');
  assert.deepEqual(await page.evaluate(() => window.touches),
    ['touchstart', 'touchend', 'click'].map(type => ['help', type, false]));
  await tap('#motion');
  await reduced(true);
  await page.reload();
  await reduced(true);
  await tap('#title [data-action=start]');
  await screen('play');
  await tap('#pauseGame');
  await screen('paused');
  await tap('#motion');
  await reduced(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await reduced(true);
  assert.ok(await page.isDisabled('#motion'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reduced(false);
  await tap('.paused .primary');
  await screen('play');

  const client = browser.browserType() === chromium ? await page.context().newCDPSession(page) : null;
  const send = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  if (client) {
    const left = { id: 1, x: width * 0.2, y: height * 0.7 };
    const right = { id: 2, x: width * 0.8, y: height * 0.7 };
    const arrow = which => page.waitForSelector(`#steer i:nth-child(${which}).on`);
    await send('touchStart', left);
    await page.waitForFunction(() => window.__GRIND_GAME__.runwayProgress >= 0.75);
    await send('touchEnd');
    await page.waitForSelector('#steer:not([hidden])');
    await send('touchStart', left);
    await arrow(1);
    await send('touchStart', left, right);
    await arrow(2);
    await send('touchMove', { ...left, x: 10 }, { ...right, x: width - 10 });
    await send('touchCancel');
    await page.waitForSelector('#steer .on', { state: 'hidden' });
    await send('touchStart', left);
    await send('touchEnd');
    await send('touchStart', right);
    await send('touchEnd');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await tap('#pauseGame');
    await screen('paused');
    await tap('.paused .primary');
    await screen('play');
    assert.equal(await page.locator('#steer .on').count(), 0);
  }
  await page.keyboard.press('Escape');
  await screen('paused');
  await tap('.paused [data-action=workshop]');
  await tap('[data-id=straight]');
  await screen('fabrication');
  if (client && width < height) {
    const hold = page.locator('[data-action=hold]');
    await hold.scrollIntoViewIfNeeded();
    const box = await hold.boundingBox();
    await send('touchStart', { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 });
    await page.waitForSelector('[data-action=install]');
    await send('touchEnd');
    // The completed hold must not synthesize a purchase on the new button.
    await page.waitForFunction(() => window.__GRIND_GAME__.phase === 'install');
    await tap('[data-action=install]');
    assert.equal(await page.textContent('#railStock'), '160 FT');
  }
  await tap('.fabrication [data-action=back]');
  await tap('.workshop [data-action=home]');
  await tap('#labs-open');
  await tap('#labs-progress');
  await tap('#labs-close');
  await screen('title');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`${browser.browserType().name()} ${width}×${height} touch checks passed`);
}

for (const engine of process.env.WEBKIT ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROME } : {});
  try {
    await check(browser, 390, 844);
    await check(browser, 844, 390);
  } finally {
    await browser.close();
  }
}
