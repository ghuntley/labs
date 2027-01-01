// Real touch and offline checks. CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TAX_URL ?? 'http://localhost:9170/games/tax-advisor/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const phone = { width: 390, height: 844 };

async function open(offline = false) {
  const page = await browser.newPage({ viewport: phone, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  if (offline) await page.route('**/sdk/labs.js', route => route.abort());
  await page.goto(url);
  return page;
}

const sessionTouch = async (page, selector) => {
  const box = await page.locator(selector).boundingBox();
  const session = await page.context().newCDPSession(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

try {
  const page = await open(true);
  await page.waitForSelector('#play');
  assert.match(await page.locator('body').innerText(), /not tax advice|not professional tax advice/i);
  await sessionTouch(page, '#play');
  await page.waitForSelector('body[data-screen="play"]');
  await page.waitForFunction(() => document.querySelector('#claim')?.textContent.length > 10);
  await sessionTouch(page, '#catch');
  await page.waitForFunction(() => Number(document.querySelector('#score').textContent) >= 0);
  const health = await page.locator('#health').getAttribute('data-health');
  assert.ok(Number(health) >= 0 && Number(health) <= 3);
  await page.close();
} finally {
  await browser.close();
}
