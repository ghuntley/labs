// Against serve-realtime with CHROME set and playwright-core on NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ROO_URL ?? 'http://localhost:8766/games/roo/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 667 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const wait = selector => page.waitForSelector(selector, { timeout: 12000 });
  const tap = selector => page.locator(selector).tap({ timeout: 12000 });
  async function targets() {
    return page.locator('#pause-btn, [data-act], [data-item]').evaluateAll(buttons => Object.fromEntries(buttons.map(b => {
      const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (r.width < 44 || r.height < 44 || !b.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable ${b.outerHTML}`);
      return [b.dataset.act || b.dataset.item || b.id, { x, y }];
    })));
  }
  await page.goto(url);
  await wait('#labs-open');
  await tap('#start');
  await wait('#pause-btn');
  for (const size of [{ width: 844, height: 390 }, { width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    assert.equal(Object.keys(await targets()).length, 12);
  }
  await tap('#pause-btn');
  await tap('#pause .motion');
  await wait('body.reduced.paused');
  await tap('#resume');
  await page.waitForFunction(() => !document.body.classList.contains('paused') &&
    (document.querySelector('#callout').textContent.includes('FIGHT') || Number(document.querySelector('#timer').textContent) < 60));

  const guard = { ...(await targets()).block, id: 1 };
  const finger = { x: 160, y: 340, id: 2 };
  await touch('touchStart', guard, finger);
  await touch('touchMove', guard, { ...finger, x: 210 });
  await wait('#touch:has([data-act=block].active) [data-act=dodgeR].active');
  await touch('touchCancel');
  await page.waitForFunction(() => !document.querySelector('[data-act=block].active'));
  await touch('touchStart', finger);
  await touch('touchMove', { ...finger, y: 290 });
  await wait('[data-act=hook].active'); // before the finger lifts
  await touch('touchEnd');
  await touch('touchStart', guard);
  await wait('[data-act=block].active');
  await page.keyboard.press('p');
  await touch('touchEnd');
  await wait('#pause');
  await tap('#resume');
  assert.equal(await page.locator('[data-act=block].active').count(), 0);

  await touch('touchStart', { x: 150, y: 300, id: 1 }, { x: 240, y: 300, id: 2 });
  await touch('touchMove', { x: 60, y: 300, id: 1 }, { x: 330, y: 300, id: 2 });
  await touch('touchEnd');
  await page.touchscreen.tap(180, 310);
  await page.touchscreen.tap(180, 310);
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  await tap('#pause-btn');
  await tap('#quit');
  await wait('body.reduced #menu');
  await page.reload();
  await wait('body.reduced #menu');
  await tap('#menu .motion');
  await wait('body:not(.reduced) #menu');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wait('body.reduced #menu [data-reduce]:checked');
  assert.deepEqual(errors, []);
  console.log('Touch targets, simultaneous block/swipe, early hook, cancel, pause, zoom and motion settings passed.');
} finally {
  await browser.close();
}
