// Run alongside serve-realtime with CHROME from devenv and NODE_PATH pointing
// to a temporary playwright-core installation. Use real CDP touch sequences:
// .click() can't detect Safari losing a synthesized click or a second finger.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [], url = `http://localhost:${process.env.PORT || 8766}/games/hydroplane/`;
async function phone(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const cdp = await page.context().newCDPSession(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    for (const type of ['touchstart', 'touchend', 'pointerdown', 'gesturestart']) {
      addEventListener(type, e => {
        if (e.defaultPrevented && e.target.closest?.('#game button')) throw Error(`Cancelled ${type} on ${e.target.id}`);
      });
    }
  });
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
    await tap('help'); await page.waitForSelector('#guide[open]');
    await tap('motion'); await page.waitForSelector('body[data-motion=reduced]');
    assert.equal(await page.getAttribute('#pauseMotion', 'aria-pressed'), 'true');
    await tap('closeGuide'); await tap('next'); await page.waitForSelector('#locked'); await tap('prev');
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
    const [gas, nitro, left] = await Promise.all([centre('gas', 1), centre('boost', 1), centre('left', 3)]);
    await send('touchStart', gas); await send('touchMove', nitro);
    await page.waitForSelector('#boost[aria-pressed=true]');
    assert.equal(await page.getAttribute('#gas', 'aria-pressed'), 'true');
    await send('touchMove', gas); await page.waitForSelector('#boost[aria-pressed=false]');
    assert.equal(await page.getAttribute('#gas', 'aria-pressed'), 'true');
    await send('touchEnd'); await page.waitForSelector('#gas[aria-pressed=false]');
    // Each gesture gets a fresh pier: software WebGL can spend a whole
    // crossing dispatching the preceding CDP sequence on a loaded machine.
    await page.keyboard.press('r');
    const fingers = [gas, { ...nitro, id: 2 }, left];
    for (let i = 1; i <= fingers.length; i++) await send('touchStart', ...fingers.slice(0, i));
    assert.deepEqual(await page.locator('#drive [aria-pressed=true]').evaluateAll(list => list.map(b => b.id).sort()),
      ['boost', 'gas', 'left']);
    await send('touchCancel');
    await page.waitForSelector('#gas[aria-pressed=false]');
    await page.keyboard.press('r');
    await page.keyboard.down('q'); await page.keyboard.down('e');
    assert.equal(await page.getAttribute('#up', 'aria-pressed'), 'false');
    assert.equal(await page.getAttribute('#down', 'aria-pressed'), 'true');
    await page.keyboard.up('e');
    assert.equal(await page.getAttribute('#up', 'aria-pressed'), 'true');
    await tap('pause'); await screen('paused');
    await tap('pauseMotion'); await page.waitForSelector('body[data-motion=full]');
    await tap('resume'); await screen('hud');
    assert.equal(await page.locator('#drive [aria-pressed=true]').count(), 0);
    await page.keyboard.up('q');
    await tap('pause'); await tap('quit'); await screen('title');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('body[data-motion=reduced]');
    assert.equal(await page.locator('#stamp').evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForSelector('body[data-motion=full]');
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
    await tap('play');
    assert.equal(await page.textContent('#play span'), 'Loading…');
    assert.equal(await page.getAttribute('#play', 'aria-busy'), 'true');
    await tap('play'); gate.resolve(); await screen('hud');
    assert.equal(await page.getAttribute('#play', 'aria-busy'), null);
    await screen('result');
    assert.equal(await page.textContent('#verdict'), '✗');
    await tap('advance'); await screen('hud'); await tap('pause'); await tap('quit');
    const cash = await page.textContent('#cash');
    assert.ok(Number(cash) > 0);
    await page.reload(); await page.waitForSelector('#scene[data-engine=three]');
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
    assert.equal(await page.getAttribute('body', 'data-screen'), 'result', 'Gas release must not tap through to Home');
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
    await tap('labs-close');
    // Once opted in, even a synchronous failure to create publication IDs
    // must leave the next run playable and the existing local checkpoint intact.
    await page.evaluate(() => { crypto.randomUUID = () => { throw Error('unavailable'); }; });
    await tap('play'); await screen('hud');
    await page.reload(); await page.waitForSelector('#labs-open');
    assert.match(await page.textContent('#stage'), /Stage 02/);
    await page.close();
    console.log('Ferry landing, stage, purchase, publication and reload OK');
  }
  {
    const { page, tap, screen, send, centre } = await phone(375, 667);
    const gate = Promise.withResolvers();
    await page.route('**/view.js', async route => { await gate.promise; await route.continue(); });
    await page.addInitScript(() => {
      Array.prototype.at = Event.prototype.composedPath = undefined;
      const denied = () => { throw Error('unavailable'); };
      Object.defineProperty(window, 'localStorage', { get: denied });
      window.AudioContext = undefined; window.webkitAudioContext = class { constructor() { denied(); } };
      HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.close = denied;
      Element.prototype.setPointerCapture = denied;
      // WebKit can report zero layout dimensions during a rotation.
      for (const key of ['clientWidth', 'clientHeight']) Object.defineProperty(HTMLCanvasElement.prototype, key, { get: () => 0 });
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === '2d') return null;
        if (type === 'webgl2' && options?.antialias) denied();
        return get.call(this, type, options);
      };
      WebGL2RenderingContext.prototype.checkFramebufferStatus = function () { return this.FRAMEBUFFER_UNSUPPORTED; };
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await tap('showdown'); await tap('play');
    assert.equal(await page.textContent('#play span'), 'Loading…');
    gate.resolve(); await screen('hud');
    assert.equal(await page.textContent('#remaining'), '175');
    assert.ok(await page.locator('#scene').evaluate(c => c.width >= innerWidth && c.height >= innerHeight));
    await send('touchStart', await centre('gas')); await page.waitForSelector('#gas[aria-pressed=true]');
    await send('touchEnd'); await page.waitForSelector('#gas[aria-pressed=false]');
    await tap('pause'); await tap('quit'); await tap('career');
    await tap('help'); await page.waitForSelector('#guide[open]'); await tap('closeGuide');
    await tap('next'); await tap('play'); await page.waitForSelector('#shop[open]');
    await tap('closeShop'); await tap('prev');
    await page.dispatchEvent('#play span', 'gesturestart');
    const arrow = await page.locator('#play svg').boundingBox();
    await page.touchscreen.tap(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
    await screen('hud'); await page.close();
    console.log('Queued Showdown, reduced WebGL, restricted WebKit APIs, dialogs and icon tap OK');
  }
  for (const fault of ['module', 'WebGL', 'shader', 'context loss']) {
    const { page, tap, screen } = await phone(390, 844);
    if (fault === 'module') await page.route('**/main.js', route => route.abort(), { times: 1 });
    if (fault === 'WebGL') await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, opts) { return type === 'webgl2' ? null : get.call(this, type, opts); };
    });
    if (fault === 'shader') await page.route('**/ocean.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('uniform sampler2D noiseMap;', 'invalid shader;') });
    });
    if (fault === 'context loss') {
      await page.route('**/progress.js', route => route.abort());
      await page.route('**/audio.js', route => route.abort());
    }
    await page.goto(url);
    if (fault === 'context loss') {
      await tap('play'); await screen('hud');
      await page.evaluate(() => document.querySelector('#scene').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    }
    await page.waitForSelector('#play span:text-is("Reload")'); await screen('title');
    assert.match(await page.innerText('#notice:visible'), /reload/i);
    assert.equal(await page.getAttribute('#play', 'aria-busy'), null);
    if (fault === 'module') {
      await Promise.all([page.waitForNavigation(), tap('play')]);
      await tap('play'); await screen('hud');
    }
    await page.close();
    console.log(`Visible recovery after ${fault} OK`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
