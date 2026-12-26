// Against serve-realtime with playwright-core on NODE_PATH and CHROME set.
// WEBKIT=1 adds the WebKit mobile profile; no game hooks or fixture routes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ESKY_URL ?? 'http://localhost:8766/games/esky/';
const errors = [];

async function play(browser, width, height) {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width, height }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  const tap = selector => page.locator(selector).tap();
  const state = name => page.waitForSelector(`body[data-state="${name}"]`);
  const motion = value => page.waitForSelector(`body[data-motion="${value}"]`);
  const balance = dollars => page.waitForFunction(value => document.getElementById('cash').textContent === String(value), dollars);
  await page.goto(url);
  await page.waitForSelector('#labs-open');
  await page.evaluate(() => {
    window.buttonEvents = [];
    for (const type of ['touchstart', 'touchend', 'click']) addEventListener(type, e => {
      const b = e.composedPath().find(node => node instanceof HTMLButtonElement);
      if (b) window.buttonEvents.push([b.id, type, e.defaultPrevented]);
    });
  });
  await tap('#menu .motion');
  await motion('reduced');
  await tap('#play');
  await state('play');
  assert.deepEqual(await page.evaluate(() => window.buttonEvents.filter(([id]) => id === 'play')),
    [['play', 'touchstart', false], ['play', 'touchend', false], ['play', 'click', false]]);

  const centre = { x: width / 2, y: height / 2, id: 1 };
  const build = '#sheet [data-type="thong"]';
  if (browser.browserType() === chromium) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const start = point => touch('touchStart', point);
    const end = () => touch('touchEnd');
    const pinch = (type, radius) => touch(type, { ...centre, x: centre.x - radius }, { ...centre, id: 2, x: centre.x + radius });
    await pinch('touchStart', 16);
    await pinch('touchMove', 48);
    await pinch('touchMove', 70);
    await touch('touchCancel');
    await page.waitForSelector('#sheet', { state: 'hidden' });
    for (let i = 0; i < 2; i++) { await start(centre); await end(); }
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    assert.equal(await page.isVisible('#sheet'), false);
    const next = width < height ? { ...centre, x: centre.x + 48 } : { ...centre, y: centre.y + 48 };
    await start(centre);
    await touch('touchMove', next);
    await end();
    await page.waitForSelector(build);
    await start(next); await end(); // tapping the dragged-to tile deselects it
    assert.equal(await page.isVisible('#sheet'), false);
    await start(centre); await end();
    const rect = await page.locator(build).boundingBox();
    await start({ id: 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    assert.equal(await page.textContent('#plan'), 'Range 2.4 tiles');
    await balance(100);
    // Slide across a card edge, without flinging the scrollable sheet.
    await touch('touchMove', { id: 1, x: rect.x + rect.width + 10, y: rect.y + rect.height / 2 });
    await end();
    // Give a delayed native click time to arrive; it must not spend money.
    await page.waitForTimeout(350);
    await balance(100);
  } else {
    await page.touchscreen.tap(centre.x, centre.y);
  }
  await tap(build);
  await balance(60);
  await tap('[data-act="up"]');
  await balance(5);
  await tap('[data-act="sell"]');
  await balance(71);
  await tap('#speed');
  await tap('#send');
  await tap('#pause-btn');
  await state('paused');
  await tap('#paused .motion');
  await motion('full');
  await tap('#resume');
  await state('play');
  assert.equal(await page.textContent('#wave'), 'Wave 1');
  assert.deepEqual(await page.evaluate(() => window.buttonEvents.filter(([, type, prevented]) => type !== 'click' && prevented)), []);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await motion('reduced');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await motion('full');
  await page.close();
  console.log(browser.browserType().name(), width, height, 'native taps, placement, spend, pause and motion OK');
}

async function releasedOrders(browser) {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  const gate = async value => assert.equal(await page.getAttribute('#send', 'data-gate'), value);
  const press = key => page.keyboard.press(key);
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto(url);
  await press('Enter'); await press('f'); await press('Space');
  await page.clock.runFor(2500);
  await gate('locked');
  await page.keyboard.down('Space');
  await page.clock.runFor(210);
  await page.keyboard.down('Space'); // OS repeat, not a new order
  await page.keyboard.up('Space');
  await gate('open');
  await press('Space'); await gate('queued');
  await press('p'); await gate('open');
  await page.clock.runFor(1000);
  await press('p');
  await page.clock.runFor(300);
  assert.equal(await page.textContent('#wave'), 'Wave 1', 'no ghost order on resume');
  await press('Space');
  await page.clock.runFor(2160);
  await gate('open');
  await press('Space'); await gate('queued');
  await page.clock.runFor(220);
  assert.equal(await page.textContent('#wave'), 'Wave 3');
  assert.equal(await page.textContent('#cash'), '140', 'one bonus for each legal early send');
  // A spray covering the first bend earns cash while pests are still
  // spawning. No other tower, leak or clear can refresh the HUD for it.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await press('Enter');
  await page.clock.runFor(100);
  await page.mouse.click(131, 232); // tile (2, 1), 32 CSS px per tile at DPR 1
  await press('Digit2');
  assert.equal(await page.textContent('#cash'), '40');
  await press('f'); await press('Space');
  await page.clock.runFor(2570);
  await gate('locked');
  const cash = Number(await page.textContent('#cash'));
  assert.ok(cash > 40);
  assert.equal(Number(await page.textContent('#score')), (cash - 40) * 10);
  await page.close();
  console.log('2× hold, release, pause cancellation, early bonus and spray payout OK');
}

for (const engine of process.env.WEBKIT ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROME } : {});
  try {
    for (const [width, height] of [[390, 844], [844, 390], [320, 568]]) await play(browser, width, height);
    if (engine === chromium) await releasedOrders(browser);
  } finally { await browser.close(); }
}
assert.deepEqual(errors, []);
