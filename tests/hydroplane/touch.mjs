// Run alongside serve-realtime with CHROME from devenv and NODE_PATH pointing
// to a temporary playwright-core installation. Use real CDP touch sequences:
// .click() can't detect Safari losing a synthesized click or a second finger.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [], url = 'http://localhost:8766/games/hydroplane/';
async function phone(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const cdp = await page.context().newCDPSession(page);
  page.on('pageerror', e => errors.push(e.message));
  const centre = (id, touchId = 0) => page.locator('#' + id).evaluate((el, id) => {
    const bounds = el.getBoundingClientRect(), x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    const size = el.closest('#game') ? 48 : 44;
    if (bounds.width < size || bounds.height < size || !el.contains(document.elementFromPoint(x, y)))
      throw Error(`Unreachable: ${el.id} (${x},${y})`);
    return { id, x, y };
  }, touchId);
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => { await send('touchStart', await centre(id)); await send('touchEnd'); };
  const screen = id => page.waitForSelector(`body[data-screen="${id}"]`);
  return { page, centre, send, tap, screen };
}
try {
  for (const [width, height] of [[390,844], [844,390], [375,667], [667,375]]) {
    const { page, send, centre, tap, screen } = await phone(width, height);
    const gate = Promise.withResolvers();
    await page.route('**/sdk/labs.js', async route => { await gate.promise; await route.continue(); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await tap('help'); await page.waitForSelector('#guide[open]'); await tap('closeGuide');
    await tap('next'); await page.waitForSelector('#locked'); await tap('prev');
    await tap('garage'); await page.waitForSelector('#shop[open]');
    await tap('nextCar'); await tap('previousCar'); await tap('closeShop');
    await tap('showdown'); await tap('career'); await tap('sound');
    const pinch = (type, gap) => send(type, { x: width/2 - gap, y: height*.5, id: 1 }, { x: width/2 + gap, y: height*.5, id: 2 });
    await pinch('touchStart', 30); await pinch('touchMove', 76); await pinch('touchMove', 115); await send('touchEnd');
    for (let i = 0; i < 2; i++) {
      await send('touchStart', { id: 1, x: width / 2, y: height / 2 }); await send('touchEnd');
    }
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    const play = await centre('play');
    await send('touchStart', play);
    gate.resolve();
    await page.waitForSelector('#labs-open');
    assert.deepEqual(await centre('play'), play, 'no movement while loading the SDK');
    await send('touchEnd'); await screen('hud');
    const fingers = [];
    for (const key of ['gas','boost','left']) {
      fingers.push(await centre(key, fingers.length + 1));
      await send('touchStart', ...fingers);
    }
    for (const key of ['gas','boost','left']) assert.equal(await page.getAttribute('#' + key, 'aria-pressed'), 'true');
    await send('touchCancel');
    await page.waitForSelector('#gas[aria-pressed=false]');
    await tap('pause'); await screen('paused'); await tap('resume'); await screen('hud');
    await tap('pause'); await tap('quit'); await screen('title');
    await tap('labs-open'); await tap('labs-progress'); await tap('labs-close');
    await page.close();
    console.log('Multi-touch, zoom, menu, garage, pause and progress OK:', width, height);
  }
  {
    const { page, tap, screen } = await phone(390, 844);
    const gate = Promise.withResolvers();
    await page.route('**/main.js', async route => { await gate.promise; await route.continue(); });
    await page.route('**/sdk/labs.js', route => route.abort());
    await page.goto(url, { waitUntil: 'commit' });
    await tap('play'); gate.resolve(); await screen('hud'); await screen('result');
    assert.equal(await page.textContent('#verdict'), '✗');
    await tap('advance'); await screen('hud'); await tap('pause'); await tap('quit');
    const cash = await page.textContent('#cash');
    assert.ok(Number(cash) > 0);
    await page.reload(); await page.waitForSelector('#scene[data-engine]');
    assert.equal(await page.textContent('#cash'), cash);
    await page.close();
    console.log('Early PLAY, sink, retry and reload without SDK OK');
  }
  {
    const { page, send, centre, tap, screen } = await phone(390, 844);
    await page.goto(url); await tap('labs-open'); await page.waitForSelector('#labs-feed:text("Live")');
    await page.locator('#labs-publish').tap(); await tap('labs-close');
    await tap('play'); await screen('hud'); await send('touchStart', await centre('gas'));
    await screen('result'); await send('touchEnd');
    assert.equal(await page.textContent('#verdict'), '✓');
    await tap('home'); await screen('title');
    assert.match(await page.textContent('#stage'), /Stage 02/);
    await tap('garage'); await tap('engine'); await tap('closeShop');
    await tap('labs-open'); await page.waitForSelector('#labs-rows [data-mine=true]');
    assert.match(await page.textContent('#labs-me'), /90 m/);
    await page.selectOption('#labs-category', 'score-v1');
    await page.waitForSelector('#labs-rows [data-mine=true]');
    assert.match(await page.textContent('#labs-me'), /pts/);
    await tap('labs-progress'); await page.waitForSelector('#labs-current:text("Engine 1")');
    await tap('labs-close'); await page.reload(); await page.waitForSelector('#labs-open');
    assert.match(await page.textContent('#stage'), /Stage 02/);
    await page.close();
    console.log('Ferry landing, stage, purchase, publication and reload OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
