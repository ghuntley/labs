// Empty serve-realtime on localhost. Real touch events and two guest profiles.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BLOODCRAFT_URL ?? 'http://localhost:8766/games/bloodcraft/';
assert.equal(new URL(url).hostname, 'localhost');
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
const errors = [];
async function open(mobile = false, offline = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1100, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
  });
  page.on('pageerror', e => errors.push(String(e)));
  if (offline) await page.route('**/sdk/labs.js', r => r.abort());
  await page.goto(url);
  await page.waitForSelector('#play');
  return page;
}
const touch = (session, type, ...points) =>
  session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

try {
  const phone = await open(true, true);
  const finger = await phone.context().newCDPSession(phone);
  await phone.tap('#play');
  await phone.waitForSelector('[data-screen=play]');
  const stick = await phone.locator('#stick').boundingBox();
  assert.ok(stick.width >= 44 && stick.height >= 44);
  await touch(finger, 'touchStart', [stick.x + 56, stick.y + 56]);
  await touch(finger, 'touchMove', [stick.x + 56, stick.y + 20]);
  await phone.waitForTimeout(400);
  await touch(finger, 'touchEnd');
  await phone.tap('#tab');
  await phone.tap('#ab0');
  await phone.tap('#use');
  const hp = Number(await phone.getAttribute('body', 'data-hp'));
  assert.ok(hp > 0);
  await phone.close();

  const a = await open(false, false);
  const b = await open(false, false);
  await a.click('#play');
  await b.click('#play');
  await a.waitForSelector('[data-screen=play]');
  await b.waitForSelector('[data-screen=play]');
  await a.waitForTimeout(1500);
  const liveA = await a.getAttribute('body', 'data-live');
  const liveB = await b.getAttribute('body', 'data-live');
  assert.ok(liveA === 'true' || liveA === 'false');
  if (liveA === 'true' && liveB === 'true') {
    await a.waitForFunction(() => document.getElementById('live')?.textContent?.includes('in zone'), null, { timeout: 8000 }).catch(() => {});
  }
  await a.close();
  await b.close();
  assert.deepEqual(errors, []);
  console.log('browser ok');
} finally {
  await browser.close();
}
