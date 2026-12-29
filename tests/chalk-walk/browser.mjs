// Use an empty local room. CDP touch sequences exercise capture, native taps
// and simultaneous contacts that a synthetic button.click() would miss.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.CHALK_URL || 'http://localhost:8766/games/chalk-walk/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
async function open(width, height, offline = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  if (offline) {
    await page.route('**/sdk/labs.js', request => request.abort());
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('unavailable'); } }));
  }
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
  const wait = selector => page.waitForSelector(selector);
  await page.goto(url); await wait('body[data-screen=play]');
  return { page, wait, center, touch, tap };
}
// Read the baked layer (not the cursor/animation overlay). Sample the middle
// of all five pavers in the first band, accounting for the shared scroll.
async function band(page, front) {
  return page.locator('#paving').evaluate(async (canvas, front) => {
    await new Promise(requestAnimationFrame);
    const box = canvas.getBoundingClientRect(), u = innerWidth * .069, dy = .9 * u;
    const c = canvas.getContext('2d');
    return Array.from({ length: 5 }, (_, i) => {
      const x = innerWidth / 2 + (i - 2) * 2 * u;
      const y = innerHeight * .525 + (front * 2 + (i % 2 ? .5 : -.5)) * dy;
      const { data } = c.getImageData(Math.round(x * canvas.width / box.width) - 10,
        Math.round((y - box.top) * canvas.height / box.height) - 10, 20, 20);
      const rgb = [0, 0, 0];
      for (let j = 0; j < data.length; j += 4) for (let k = 0; k < 3; k++) rgb[k] += data[j + k];
      return { rgb: rgb.map(sum => Math.round(sum / 400)), texture: [...data.slice(0, 80)] };
    });
  }, front);
}
try {
  const { page, wait, center, touch, tap } = await open(390, 844);
  await wait('#seats:text("1 live")');
  await tap('sound'); await wait('#sound[aria-pressed=false]');
  await tap('sound'); await wait('#sound[aria-pressed=true]');
  const b = await open(390, 844);
  await wait('#seats:text("2 live")'); await b.wait('#seats:text("2 live")');
  const beforePaint = await band(b.page, 0);
  const start = { x: 90, y: 443, id: 1 }, end = { x: 300, y: 443, id: 1 };
  const pigment = () => page.locator('#paving').evaluate(async canvas => {
    await new Promise(requestAnimationFrame);
    const box = canvas.getBoundingClientRect();
    const patch = canvas.getContext('2d').getImageData(90 * canvas.width / box.width,
      (443 - box.top) * canvas.height / box.height, 5, 5);
    return patch.data.filter((_, i) => i % 4 === 2).reduce((a, b) => a + b) / 25;
  });
  const bare = await pigment();
  await touch('touchStart', start);
  assert.ok(await pigment() > bare + 25, 'pink chalk appears under the pointer by the next paint');
  await wait('#bricks:text-is("1")');
  await b.wait('#neighbours span[data-drawing=true]:text("· 1")');
  const cursor = b.page.locator('#neighbours span');
  const pointerX = (await cursor.boundingBox()).x;
  await touch('touchMove', { ...start, x: 99 });
  await b.page.waitForFunction(x => document.querySelector('#neighbours span')?.getBoundingClientRect().x > x + 5, pointerX);
  assert.ok((await band(b.page, 0))[0].rgb[2] > beforePaint[0].rgb[2] + 25);
  const mint = { ...await center('chalk3'), id: 2 };
  await touch('touchStart', start, mint);
  await wait('#chalk3[aria-pressed=true]');
  await touch('touchMove', end, mint); await touch('touchEnd');
  await wait('#bricks:text-is("5")');
  await tap('live'); await wait('#roster li i:nth-child(5)');
  const colours = await page.locator('#roster li i').evaluateAll(nodes => nodes.map(n => n.style.background));
  assert.notEqual(colours[0], colours[1]);
  assert.equal(new Set(colours.slice(1)).size, 1);
  await tap('dismiss');
  await wait('#streak:text-is("0")');
  await b.page.waitForSelector('#neighbours span', { state: 'detached' });
  const painted = await band(page, 1);
  assert.deepEqual(await band(b.page, 1), painted, 'the entire fast swipe persists on B after the cursor fades');
  for (let i = 0; i < 5; i++) {
    const [r, g, blue] = painted[i].rgb;
    assert.ok(i ? g > r + 35 : r > g + 35 && blue > g, `paver ${i} has the selected pigment`);
  }
  assert.equal(await b.page.textContent('#bricks'), '0');
  // B repaints a finished brick and leaves immediately. C must get that edit
  // from the hub even though B's member state no longer exists.
  await b.tap('chalk4');
  await b.touch('touchStart', { x: 195, y: 479 }); await b.touch('touchEnd');
  await b.tap('pause'); await wait('#seats:text("1 live")');
  await b.page.close(); await page.waitForTimeout(350);
  const revised = await band(page, 1);
  assert.ok(revised[2].rgb[2] > revised[2].rgb[1] + 10, 'B repainted the middle paver sky blue on A');
  for (const i of [0, 1, 3, 4]) assert.deepEqual(revised[i], painted[i]);
  const c = await open(390, 844);
  await c.wait('#seats:text("2 live")'); await wait('#seats:text("2 live")');
  assert.equal(await c.page.locator('#neighbours span').count(), 0);
  assert.deepEqual(await band(c.page, 1), revised, 'late C gets the exact colours and rub textures of A and B');
  await c.tap('pause'); await wait('#seats:text("1 live")'); await c.page.close();
  const other = await open(844, 390);
  await wait('#seats:text("2 live")'); await other.wait('#seats:text("2 live")');
  assert.equal(await other.page.locator('#neighbours span').count(), 0);
  await tap('chalk6'); await wait('#chalk6[aria-pressed=true]');
  await touch('touchStart', start); await touch('touchCancel');
  await other.wait('#neighbours span:text("· 6")');
  assert.equal(await other.page.textContent('#bricks'), '0');
  await other.tap('live'); await other.wait('#roster li:nth-child(2) i:nth-child(6)');
  await other.tap('dismiss'); await other.tap('pause');
  await wait('#seats:text("1 live")');
  await other.wait('#menu[open]');
  await other.touch('touchStart', { x: 300, y: 290 });
  for (const y of [250, 195, 140, 80]) await other.touch('touchMove', { x: 300, y });
  await other.touch('touchEnd');
  await other.page.waitForFunction(() => document.getElementById('menu').scrollTop > 0);
  await other.page.emulateMedia({ reducedMotion: 'reduce' });
  await other.page.waitForSelector('body[data-reduced=true]');
  for (const id of ['shake', 'flash']) assert.equal(await other.page.inputValue('#' + id), '0');
  await other.page.keyboard.press('Escape'); await wait('#seats:text("2 live")');
  await other.page.close();
  await page.setViewportSize({ width: 844, height: 390 });
  await touch('touchStart', { x: 350, y: 210, id: 1 }, { x: 480, y: 200, id: 2 });
  await touch('touchMove', { x: 298, y: 113, id: 1 }, { x: 560, y: 270, id: 2 });
  await touch('touchEnd');
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  assert.ok(Number(await page.textContent('#bricks')) > 6);
  await tap('pause'); await wait('#resume'); await tap('resume'); await wait('#seats:text("1 live")');
  await page.context().setOffline(true); await wait('#seats:text("Solo")');
  const before = Number(await page.textContent('#bricks'));
  await page.keyboard.press('Space'); await page.waitForTimeout(350);
  assert.equal(Number(await page.textContent('#bricks')), before + 1, 'no repeat after release');
  await page.context().setOffline(false); await wait('#seats:text("1 live")');
  await page.keyboard.down('Space'); await page.waitForTimeout(460); await page.keyboard.press('Escape');
  await page.keyboard.up('Space'); await wait('#menu[open]');
  const banked = Number(await page.textContent('#bricks'));
  assert.ok(banked > before + 2);
  await tap('resume'); await page.waitForTimeout(400);
  assert.equal(Number(await page.textContent('#bricks')), banked, 'no held key on resume');
  await page.reload(); await tap('pause');
  assert.match(await page.textContent('#record'), /Best streak [1-9]/);
  await page.close();
  const solo = await open(320, 568, true);
  await solo.tap('chalk2'); await solo.tap('street');
  await solo.wait('#bricks:text-is("1")');
  assert.equal(await solo.page.textContent('#seats'), 'Solo');
  await solo.page.keyboard.press('Digit7'); await solo.wait('#chalk6[aria-pressed=true]');
  await solo.page.mouse.move(80, 290); await solo.page.mouse.down();
  await solo.page.mouse.move(246, 290, { steps: 12 }); await solo.page.mouse.up();
  assert.ok(Number(await solo.page.textContent('#bricks')) >= 4);
  assert.deepEqual(errors, []);
  console.log('Shared baked strokes A → B, live cursor, B → A recolour, late C, touch, scrolling, motion, rotation, reconnect, keyboard, local best and offline play passed.');
} finally { await browser.close(); }
