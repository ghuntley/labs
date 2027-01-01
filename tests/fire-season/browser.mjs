import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FIRE_URL ?? 'http://localhost:8766/games/fire-season/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox'],
});
const errors = [];
const phone = { width: 390, height: 844 };

async function open(offline = false) {
  const context = await browser.newContext({ viewport: phone, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', err => errors.push(err.message));
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url);
  await p.waitForSelector('body[data-ready="true"]');
  return p;
}

const touch = (session, type, ...points) =>
  session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

try {
  const a = await open();
  const finger = await a.context().newCDPSession(a);
  await a.tap('#play');
  await a.waitForFunction(() => document.body.dataset.screen === 'play');
  await a.tap('[data-tool="break"]');
  const box = await a.locator('#map').boundingBox();
  await touch(finger, 'touchStart', [box.x + box.width * 0.4, box.y + box.height * 0.45]);
  await touch(finger, 'touchEnd');
  await a.waitForFunction(() => Number(document.body.dataset.budget) < 2800);
  await a.tap('#lease');
  await a.tap('#season');
  await a.waitForFunction(() => document.body.dataset.phase === 'season' || document.body.dataset.phase === 'chase');
  await a.tap('#settings');
  await a.tap('#reduced');
  await a.waitForFunction(() => document.getElementById('shake').value === '0');
  assert.equal(await a.inputValue('#shake'), '0');
  await a.tap('#back');

  const b = await open();
  await b.tap('#play');
  await b.waitForFunction(() => document.body.dataset.screen === 'play');
  await a.waitForFunction(() => Number(document.body.dataset.players) >= 1);
  await b.waitForFunction(() => Number(document.body.dataset.players) >= 1);

  const off = await open(true);
  await off.tap('#play');
  await off.waitForFunction(() => document.body.dataset.screen === 'play' && document.body.dataset.live === 'false');
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('browser ok');
} finally {
  await browser.close();
}
