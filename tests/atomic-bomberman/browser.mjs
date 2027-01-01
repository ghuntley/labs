import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BOMBER_URL ?? 'http://localhost:8766/games/atomic-bomberman/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox'],
});
const errors = [];
async function open(offline = false) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', err => errors.push(err.message));
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url);
  await p.waitForFunction(() => document.body.dataset.ready === 'true' || document.body.dataset.screen === 'title');
  return p;
}
const touch = (session, type, ...points) =>
  session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
try {
  const a = await open(true);
  await a.tap('#solo');
  await a.waitForFunction(() => document.body.dataset.screen === 'play');
  const finger = await a.context().newCDPSession(a);
  const stick = await a.locator('#stick').boundingBox();
  assert.ok(stick);
  await touch(finger, 'touchStart', [stick.x + 90, stick.y + 64]);
  await touch(finger, 'touchMove', [stick.x + 110, stick.y + 64]);
  const bomb = await a.locator('#bombbtn').boundingBox();
  await touch(finger, 'touchStart', [stick.x + 110, stick.y + 64], [bomb.x + 40, bomb.y + 40]);
  await touch(finger, 'touchEnd');
  await a.waitForTimeout(400);
  assert.equal(await a.evaluate(() => document.body.dataset.screen), 'play');
  await a.tap('#pausebtn');
  await a.waitForFunction(() => document.body.dataset.screen === 'pause');
  await a.tap('#resume');
  await a.waitForFunction(() => document.body.dataset.screen === 'play');

  const b = await open(false);
  const c = await open(false);
  await b.tap('#quick');
  await c.tap('#quick');
  await b.waitForFunction(() => document.body.dataset.screen === 'play');
  await c.waitForFunction(() => document.body.dataset.screen === 'play');
  await b.waitForTimeout(1500);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('browser ok', {
    alive: await b.evaluate(() => document.body.dataset.alive),
    liveB: await b.evaluate(() => document.body.dataset.live),
    liveC: await c.evaluate(() => document.body.dataset.live),
  });
} finally {
  await browser.close();
}
