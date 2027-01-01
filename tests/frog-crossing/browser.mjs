import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FROG_URL || 'http://localhost:8766/games/frog-crossing/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const errors = [];

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const center = id => page.locator('#' + id).evaluate(n => {
    const box = n.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (box.width < 44 || box.height < 44 || !n.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable ${n.id}`);
    return { x, y };
  });
  async function tap(id) {
    await touch('touchStart', await center(id)); await touch('touchEnd');
  }
  await page.goto(url); await page.waitForSelector('body[data-screen=title]');
  return { page, center, touch, tap };
}

try {
  const a = await open(390, 844);
  await a.tap('play');
  await a.page.waitForSelector('body[data-screen=play]');
  await a.tap('sound');
  await a.page.waitForSelector('#sound[aria-pressed=false]');
  await a.tap('up');
  await a.page.waitForTimeout(250);
  const score = await a.page.locator('#score').textContent();
  assert.ok(Number(score) >= 0);
  const start = { x: 200, y: 520, id: 1 }, end = { x: 200, y: 360, id: 1 };
  await a.touch('touchStart', start);
  await a.touch('touchMove', end);
  await a.touch('touchEnd');
  await a.tap('tongue');
  await a.page.waitForTimeout(200);

  const b = await open(390, 844);
  await b.tap('play');
  await b.page.waitForSelector('body[data-screen=play]');
  await a.page.waitForTimeout(1500);
  const liveA = await a.page.locator('#live').textContent();
  const liveB = await b.page.locator('#live').textContent();
  assert.match(liveA + liveB, /live|Solo/);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('browser ok', { liveA, liveB, score });
} finally {
  await browser.close();
}
