import assert from 'node:assert/strict';
import { errors, launch, phone, url } from './browser.mjs';

const browser = await launch();
try {
  for (const [w, h] of [[390, 844], [844, 390], [320, 568]]) {
    const { page, open, tap, center, touch, view } = await phone(browser, w, h);
    await open();
    await tap('help'); await page.waitForSelector('#guide[open]'); await tap('closeHelp');
    await tap('sound');
    assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
    await tap('sound'); await tap('play'); await view('play');
    await page.waitForSelector('#hud[data-camera=pov]');
    await tap('camera'); await page.waitForSelector('#hud[data-camera=chase]');
    await tap('camera'); await page.waitForSelector('#hud[data-camera=pov]');
    for (const id of ['left', 'right', 'tuck', 'hop', 'brake']) {
      await center(id);
      assert.ok(await page.locator('#' + id).evaluate(b => {
        const rect = b.getBoundingClientRect();
        return rect.width >= 48 && rect.height >= 48 && getComputedStyle(b).touchAction === 'none';
      }));
    }
    const left = { ...await center('left'), id: 7 }, tuck = { ...await center('tuck'), id: 9 };
    await touch('touchStart', left);
    await touch('touchStart', left, tuck);
    for (const key of ['left', 'tuck']) assert.equal(await page.getAttribute('#' + key, 'aria-pressed'), 'true');
    await touch('touchCancel');
    for (const key of ['left', 'tuck']) assert.equal(await page.getAttribute('#' + key, 'aria-pressed'), 'false');
    const pinch = (type, x) => touch(type, { id: 1, x: w / 2 - x, y: h / 2 }, { id: 2, x: w / 2 + x, y: h / 2 });
    await pinch('touchStart', 20); await pinch('touchMove', 67); await pinch('touchMove', 126); await touch('touchEnd');
    for (let i = 0; i < 2; i++) { await touch('touchStart', { x: w / 2, y: h / 2 }); await touch('touchEnd'); }
    assert.deepEqual(await page.evaluate(() => [visualViewport.scale, scrollX, scrollY]), [1, 0, 0]);
    assert.ok(await page.evaluate(() => ['gesturestart', 'gesturechange', 'gestureend'].every(name =>
      !document.getElementById('scene').dispatchEvent(new Event(name, { bubbles: true, cancelable: true })))));
    await tap('hop'); await tap('pause'); await view('paused');
    await tap('resume'); await view('play');
    await tap('pause'); await view('paused'); await tap('quit'); await view('title');
    await tap('ranking'); await page.waitForSelector('#labs-panel[open]');
    await tap('labs-progress'); await page.waitForSelector('#labs-checkpoints'); await tap('labs-close');
    await page.close();
    console.log(`ok: ${w}x${h} native taps, simultaneous steer/tuck, cancel, pinch, double tap, pause/resume and progress`);
  }
  {
    const { page, tap, view } = await phone(browser, 375, 667);
    const gate = Promise.withResolvers();
    await page.route('**/js/main.js', async route => { await gate.promise; await route.continue(); });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { value: false });
      Object.defineProperty(window, 'localStorage', { get() { throw Error('No storage'); } });
      AudioContext.prototype.resume = () => { throw Error('Audio unavailable'); };
      Array.prototype.at = undefined;
    });
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForSelector('#play'); await tap('play');
    assert.equal(await page.textContent('#play'), 'Loading…');
    gate.resolve(); await view('play');
    await page.waitForFunction(() => parseInt(document.getElementById('meters').textContent, 10) < 1180);
    assert.equal(await page.textContent('#live'), 'AI pacers');
    assert.equal(await page.locator('#dots b:not([hidden])').count(), 4);
    await tap('pause'); await view('paused'); await page.close();
    console.log('ok: early PLAY offline with denied audio and storage, no Array.at, moving pacers');
  }
  {
    const { page, tap } = await phone(browser, 390, 844);
    await page.addInitScript(() => {
      if (sessionStorage.justTried) return;
      sessionStorage.justTried = '1';
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    });
    await page.goto(url); await page.waitForSelector('#notice');
    assert.equal(await page.textContent('#play'), 'Reload');
    await tap('play'); await page.waitForSelector('#scene[data-engine]');
    await tap('play'); await page.waitForSelector('#hud'); await page.close();
    console.log('ok: unavailable WebGL 2, native Reload and first tap recovery');
  }
  assert.deepEqual(errors, []);
  console.log('zero page or console errors');
} finally { await browser.close(); }
