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
  let latest;
  page.on('websocket', ws => ws.on('framereceived', ({ payload }) => {
    const m = JSON.parse(payload);
    if (m.t === 'room.snapshot') latest = m.view.shared;
    if (m.t === 'error') errors.push(m.code);
  }));
  async function snapshot(predicate) {
    const deadline = Date.now() + 5500;
    while (!latest || !predicate(latest)) {
      assert.ok(Date.now() < deadline, `Missing ${predicate}; front: ${latest?.front}; strip: ${latest?.paint.slice(100, 125)}`);
      await page.waitForTimeout(20);
    }
    return latest;
  }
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
  return { page, wait, center, touch, tap, snapshot };
}
// Read the baked layer (not the cursor/animation overlay). Sample the middle
// of all five pavers in the first band, accounting for the shared scroll.
async function band(page, below, competitive = false) {
  return page.locator('#paving').evaluate(async (canvas, { below, competitive }) => {
    await new Promise(requestAnimationFrame);
    const box = canvas.getBoundingClientRect(), u = innerWidth * .069, dy = .9 * u;
    const c = canvas.getContext('2d');
    return Array.from({ length: 5 }, (_, i) => {
      const x = innerWidth / 2 + (i - 2) * 2 * u;
      const y = innerHeight * (competitive ? .62 : .525) + (below * 2 + (i % 2 ? .5 : -.5)) * dy;
      const { data } = c.getImageData(Math.round(x * canvas.width / box.width) - 10,
        Math.round((y - box.top) * canvas.height / box.height) - 10, 20, 20);
      const rgb = [0, 0, 0];
      for (let j = 0; j < data.length; j += 4) for (let k = 0; k < 3; k++) rgb[k] += data[j + k];
      return { rgb: rgb.map(sum => Math.round(sum / 400)), texture: [...data.slice(0, 80)] };
    });
  }, { below, competitive });
}
// Aim at actual paver centres or drag horizontally through the mortar.
async function stroke(client, row, col) {
  const u = .069 * 390, cy = .62 * 844 - row * 2 * .9 * u;
  const point = i => ({ x: 195 + (i - 2) * 2 * u, y: cy + (col === undefined ? 0 : (i % 2 ? .5 : -.5) * .9 * u) });
  await client.touch('touchStart', point(col ?? 0));
  if (col === undefined) await client.touch('touchMove', point(4));
  await client.touch('touchEnd');
}
try {
  const a = await open(390, 844), { page, wait, center, touch, tap } = a;
  await wait('#seats:text("1 live")');
  await tap('sound'); await wait('#sound[aria-pressed=false]');
  await tap('sound'); await wait('#sound[aria-pressed=true]');
  await wait('body[data-mode=solo]');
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
  await touch('touchMove', { ...start, x: 99 });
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
  await a.snapshot(s => !s.match && s.front === 1);
  const painted = await band(page, 1);
  for (let i = 0; i < 5; i++) {
    const [r, g, blue] = painted[i].rgb;
    assert.ok(i ? g > r + 35 : r > g + 35 && blue > g, `paver ${i} has the selected pigment`);
  }
  const b = await open(390, 844);
  await wait('#identity:text("Pink")'); await b.wait('#identity:text("Sky")');
  await wait('#ticker [data-event=start]:text("Competitive mode")');
  assert.deepEqual(await band(page, 1, true), await band(b.page, 1, true), 'solo art survives the join');
  const first = { x: 88, y: .62 * 844 };
  await touch('touchStart', first);
  await b.wait('#neighbours span[data-drawing=true]');
  const cursor = b.page.locator('#neighbours span');
  const pointerX = (await cursor.boundingBox()).x;
  await touch('touchMove', { ...first, x: 100 });
  await b.page.waitForFunction(x => document.querySelector('#neighbours span')?.getBoundingClientRect().x > x + 5, pointerX);
  await touch('touchMove', { ...first, x: 303 }); await touch('touchEnd');
  await wait('#run:text-is("1/3")');
  await stroke(a, 1); await wait('#run:text-is("2/3")');
  await b.snapshot(s => !s.paint.slice(100, 110).includes('.'));
  await stroke(b, 1, 2);
  await Promise.all([a, b].map(p => p.wait('#ticker [data-event=cut]:text("Sky spoils Pink")')));
  await wait('#run:text-is("1/3")');
  await stroke(a, 2);
  const blocked = await a.snapshot(s => !s.paint.slice(100, 115).includes('.'));
  assert.equal(blocked.front, 1, 'even one contrary paver stops the push');
  assert.deepEqual(blocked.players.map(p => p.score), [0, 0]);
  await page.waitForTimeout(300);
  const disputed = await band(page, -1, true);
  assert.deepEqual(await band(b.page, -1, true), disputed, 'A and B render identical rubs across the cut');
  assert.ok(disputed[2].rgb[2] > disputed[2].rgb[0] + 20, 'rival chalk is sky blue');
  await stroke(a, 1, 2);
  const pushed = await Promise.all([a, b].map(p => p.snapshot(s => s.front === 4)));
  assert.deepEqual(pushed[0], pushed[1]);
  assert.deepEqual(pushed[0].players.map(p => p.score), [1, 0]);
  await wait('#run:text-is("3/3")');
  await wait('#scores div:first-child strong:text("↑ 1")'); await b.wait('#scores div:last-child strong:text("↑ 1")');
  await Promise.all([a, b].map(p => p.wait('#ticker [data-event=push]:text("3 Pink rows")')));
  await wait('#run:text-is("0/3")');
  assert.deepEqual(await band(page, 2, true), await band(b.page, 2, true));
  assert.ok((await band(page, 2, true)).every(({ rgb: [r, g] }) => r > g + 35), 'the clean triple scrolled into history');

  await stroke(b, 3, 1);
  await wait('#ticker [data-event=ward]');
  await stroke(a, 3, 1); // A cannot paint through B's engraving
  await stroke(b, 4, 3);
  const finds = await Promise.all([a, b].map(p => p.snapshot(s => s.match?.mystery === null)));
  assert.deepEqual(finds[0], finds[1]);
  assert.equal(finds[0].paint[116], 'o');
  assert.equal(finds[0].paint.slice(120, 125), 'ooooo');
  await Promise.all([a, b].map(p => p.wait('#ticker [data-event=bucket]')));
  assert.equal(await page.textContent('#ticker'), await b.page.textContent('#ticker'));
  await page.waitForTimeout(350);
  const c = await open(390, 844);
  await c.wait('#seats:text("3 live")'); await wait('#seats:text("3 live")');
  assert.equal(await c.page.locator('#neighbours span').count(), 0);
  assert.deepEqual(await band(c.page, -4, true), await band(page, -4, true), 'late C gets the exact bucket rubs');
  await c.tap('pause'); await wait('#seats:text("2 live")'); await c.page.close();
  // Leave both brushes idle: the hub, not a client's animation loop, must
  // expire the ward and send the telegraph. Even an own-colour tap can shoo.
  await page.waitForSelector('#ticker [data-event=pigeon]', { timeout: 15000 });
  await b.wait('#ticker [data-event=pigeon]');
  const visit = await a.snapshot(s => !!s.match?.pigeon);
  assert.equal(visit.match.ward, null);
  const target = visit.match.pigeon.id - visit.front * 5;
  await stroke(b, Math.floor(target / 5), target % 5);
  await Promise.all([a, b].map(p => p.wait('#ticker [data-event=shoo]')));
  assert.equal(await page.textContent('#ticker'), await b.page.textContent('#ticker'));
  const other = b;
  await other.page.setViewportSize({ width: 844, height: 390 });
  await other.page.waitForFunction(() => document.getElementById('ticker').getBoundingClientRect().top > 320);
  await other.page.keyboard.press('1'); await other.page.keyboard.press('ArrowLeft'); await other.page.keyboard.press('Space');
  await a.snapshot(s => s.paint[101] === 'o');
  await other.tap('live'); await other.wait('#roster li:first-child:text("↑ 1")');
  await other.tap('dismiss'); await other.tap('pause');
  await wait('#seats:text("1 live")');
  await wait('#notice:text("Back to solo")'); await wait('#chalk3[aria-pressed=true]');
  await touch('touchStart', start); await touch('touchCancel');
  await touch('touchStart', start); await touch('touchMove', end); await touch('touchEnd');
  await a.snapshot(s => !s.match && s.front === 5);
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
  console.log('Solo mixed band → live 2/3 → sabotage → repaired push, ward, bucket, timed pigeon and shoo, ticker, late join pixels, solo return, touch, rotation, scrolling, motion, reconnect, keyboard, best and offline passed.');
} finally { await browser.close(); }
