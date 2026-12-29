// Run on an empty local nursery with CHROME set and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HUG_URL ?? 'http://localhost:8766/games/one-more-hug/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const phone = { width: 390, height: 844 }, landscape = { width: 844, height: 390 };
const errors = [];
async function open(offline = false) {
  const page = await browser.newPage({ viewport: phone, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  if (offline) {
    await page.route('**/sdk/labs.js', route => route.abort());
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('Unavailable'); } }));
  }
  await page.goto(url);
  return page;
}
const live = (page, count) => page.waitForFunction(n => document.querySelector('#live').textContent === `${n} live`, count);
const screen = (page, name) => page.waitForSelector(`body[data-screen="${name}"]`);
const points = (...pairs) => pairs.map(([x, y], id) => ({ x, y, id }));
const touch = (session, type, touchPoints = []) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
const beat = (page, cue, stars) => page.waitForFunction(([kind, count]) =>
  document.querySelector('#pad.on-beat')?.dataset.cue === kind &&
  (count == null || Number(document.querySelector('#stars').textContent) === count), [cue, stars]);

try {
  const a = await open(), b = await open();
  const session = await a.context().newCDPSession(a);
  await a.setViewportSize(landscape);
  await a.tap('#help');
  await touch(session, 'touchStart', points([421, 280]));
  for (let y = 264; y > 63; y -= 16) await touch(session, 'touchMove', points([421, y]));
  await touch(session, 'touchEnd');
  await a.waitForFunction(() => document.querySelector('#manual').scrollTop > 55);
  await a.tap('#manual .primary');
  await a.setViewportSize(phone);
  await a.tap('#settings');
  await a.tap('#reduced');
  assert.equal(await a.isDisabled('#shake'), await a.isChecked('#reduced'));
  await a.tap('#prefs .primary');
  await a.tap('#play');
  await live(a, 1);
  await b.keyboard.press('Enter');
  await Promise.all([live(a, 2), live(b, 2)]);
  // A real Perfect earns the other player's next missed pat, not a second hit for us.
  await beat(a, 'pat');
  await a.waitForTimeout(175);
  await a.touchscreen.tap(175, 560);
  await b.waitForSelector('#spare:visible');
  await b.waitForSelector('#feedback:text-is("Shared star!")');
  assert.equal(await b.textContent('#stars'), '1');
  await a.tap('#pause');
  await live(b, 1);
  await a.tap('#resume');
  await live(b, 2);
  assert.equal(await a.textContent('#stars'), '1');
  assert.equal(await b.isVisible('#spare'), false);
  await touch(session, 'touchStart', points([101, 320], [270, 420]));
  await touch(session, 'touchMove', points([72, 150], [300, 620]));
  assert.equal(await a.getAttribute('#pad', 'aria-pressed'), 'true');
  await touch(session, 'touchCancel');
  assert.equal(await a.getAttribute('#pad', 'aria-pressed'), 'false');
  assert.equal(await a.evaluate(() => visualViewport.scale), 1);
  await a.close(); await b.close();
  console.log('Two profiles: gift, pause/leave/rejoin, no replay; touch scroll, pinch and cancellation OK');

  const p = await open(true);
  const finger = await p.context().newCDPSession(p);
  await p.tap('#play');
  await screen(p, 'play');
  for (let i = 0; i < 11; i++) { await beat(p, 'pat', i); await p.touchscreen.tap(116, 509); }
  await beat(p, 'hug');
  await touch(finger, 'touchStart', points([120, 500]));
  await touch(finger, 'touchMove', points([370, 50]));
  await p.waitForSelector('#prompt:text-is("Keep holding…")');
  await beat(p, 'release');
  await touch(finger, 'touchEnd');
  await p.setViewportSize(landscape);
  for (let i = 0; i < 6; i++) { await beat(p, 'tuck', i + 13); await p.touchscreen.tap(611, 217); }
  await p.waitForSelector('#prompt:text-is("Shhh… don’t tap")');
  await screen(p, 'result');
  assert.equal(await p.textContent('#total'), '20 / 20');
  assert.equal(await p.textContent('#live'), 'Solo');
  await p.tap('#retry');
  assert.equal(await p.textContent('#stars'), '0');
  await p.keyboard.press('Escape');
  await screen(p, 'paused');
  await p.tap('#quit');
  await screen(p, 'title');
  assert.deepEqual(errors, []);
  console.log('Blocked SDK and storage: 20/20 via touch, captured hug, rotation, retry and quit OK');
} finally { await browser.close(); }
