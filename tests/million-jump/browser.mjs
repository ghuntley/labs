// With serve-realtime running, CHROME from devenv, playwright-core on NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gestures } from './gestures.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.JUMP_URL || 'http://localhost:8766/games/million-jump/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [],
  posts = [];
async function open(width, height, offline = false, mobile = true) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  await page.clock.install();
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => {
    if (req.url().endsWith('/scores') && req.method() === 'POST') posts.push(req.postDataJSON().score);
  });
  if (offline) await page.route('**/realtime/**', r => r.abort());
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const center = id =>
    page.locator('#' + id).evaluate(b => {
      const r = b.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (r.width < 44 || r.height < 44 || !b.contains(document.elementFromPoint(x, y)))
        throw Error(`Unreachable ${b.id}`);
      return { x, y };
    });
  const tap = async id => {
    await touch('touchStart', await center(id));
    await touch('touchEnd');
  };
  const wait = selector => page.waitForSelector(selector, { timeout: 60000 });
  await page.goto(url);
  await wait('#scene[data-engine]');
  return { page, center, touch, tap, wait, mobile };
}
// Deliver the same timed inputs as the unit test, even on a software GPU.
// Use the visible stopwatch and real browser events, not a game-state hook.
async function ride({ page, center, touch, tap, wait, mobile }, moves = gestures) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 500)));
  if (mobile) await tap('again');
  else await page.keyboard.press('r');
  await wait('#hud');
  const stick = mobile && await center('stick');
  const ollie = mobile && await center('ollie');
  const radius = mobile && await page.evaluate(() =>
    (document.querySelector('#stick').offsetWidth - document.querySelector('#knob').offsetWidth) * 0.48,
  );
  let pressing = false, direction = 0, key;
  for (let i = 0; i < 125; i++) {
    const { state, time } = await page.evaluate(() => ({
      state: document.querySelector('#hud').dataset.state,
      time: Number(document.querySelector('#timer').textContent),
    }));
    if (state === 'win' || state === 'fall') break;
    const { hold, steer } = moves(Math.round(time * 10));
    if (mobile) {
      if (!hold && pressing) await touch('touchEnd');
      if (hold && (!pressing || direction !== steer)) {
        await touch(pressing ? 'touchMove' : 'touchStart',
          { id: 1, x: stick.x + steer * radius, y: stick.y }, { id: 2, ...ollie });
      }
    } else {
      if (steer !== direction) {
        if (key) await page.keyboard.up(key);
        key = steer && (time < 3.7 ? (steer > 0 ? 'd' : 'a') : (steer > 0 ? 'ArrowRight' : 'ArrowLeft'));
        if (key) await page.keyboard.down(key);
      }
      if (hold !== pressing) await page.keyboard[hold ? 'down' : 'up']('Space');
    }
    pressing = hold;
    direction = steer;
    await page.clock.fastForward(100);
  }
  if (key) await page.keyboard.up(key);
  if (pressing) await page.keyboard.up('Space');
  await page.clock.resume();
  await wait('#result');
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  return page.textContent('#finish');
}
try {
  const p = await open(390, 844);
  const { page, tap, wait, touch, center } = p;
  await wait('#presence.online');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wait('body[data-effects="off"] #effects:disabled[aria-pressed="false"]');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await wait('#effects:enabled[aria-pressed="true"]');
  await tap('effects');
  await page.reload();
  await wait('#scene[data-engine]');
  await wait('body[data-effects="off"] #effects:enabled[aria-pressed="false"]');
  await tap('sound');
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
  await tap('sound');
  await tap('help');
  await wait('#guide[open]');
  await tap('close');
  await tap('brown');
  await tap('play');
  await wait('#hud');
  const stick = await center('stick'),
    ollie = await center('ollie');
  await touch('touchStart', { ...stick, id: 1 }, { ...ollie, id: 2 });
  await touch('touchMove', { x: stick.x + 25, y: stick.y - 14, id: 1 }, { ...ollie, id: 2 });
  await page.waitForFunction(
    () =>
      document.querySelector('#ollie').getAttribute('aria-pressed') === 'true' &&
      document.querySelector('#knob').style.transform.includes('25px'),
  );
  await touch('touchCancel');
  assert.equal(await page.getAttribute('#ollie', 'aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  await tap('pause');
  await wait('#paused');
  await tap('effects');
  assert.equal(await page.getAttribute('#effects', 'aria-pressed'), 'true');
  await page.setViewportSize({ width: 844, height: 390 });
  await tap('resume');
  await wait('#hud');
  await page.keyboard.press('r');
  await wait('#result:not(.won)');
  assert.equal(posts.length, 0);
  await tap('home');
  await tap('rank');
  await wait('#labs-panel[open]');
  await page.locator('#labs-publish').check();
  await tap('labs-close');
  console.log(
    'ok: portrait / landscape, real touch, simultaneous steering + ollie, cancel, sound, reduced motion, FX persistence, help, pause and retry',
  );

  const observer = await open(640, 385);
  const two = ({ page }) => page.waitForFunction(() => document.querySelector('#live').textContent === '2 live');
  await Promise.all([two(p), two(observer)]);
  await observer.page.evaluate(async () => {
    const { View } = await import('./js/view.js');
    const draw = View.prototype.frame;
    window.seen = {};
    View.prototype.frame = function (me, peers, t, title) {
      draw.call(this, me, peers, t, title);
      for (const { pose, tag } of peers) {
        if (pose.state === 'fall' && pose.age > 0.52 && pose.age < 1.4) seen.splash = true;
        if (pose.count === 8 && pose.state === 'win') seen.dock = true;
        if (pose.y > 0.1 && pose.style === 2 && pose.count >= 1 && !tag.hidden) seen.ollie = true;
      }
    };
  });
  await tap('play');
  await wait('#hud');
  await tap('pause');
  await observer.page.waitForFunction(() => document.querySelector('#live').textContent === '1 live');
  await tap('resume');
  await Promise.all([two(p), two(observer)]);
  await wait('#result');
  await observer.page.waitForFunction(() => seen.splash);
  assert.deepEqual(posts, []);
  assert.match(await page.textContent('#finish'), /^0\/8/);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.match(await ride(p), /^8\/8/);
  assert.deepEqual(await observer.page.evaluate(() => window.seen), { splash: true, ollie: true, dock: true });
  await tap('scores');
  await wait('#labs-rows li[data-mine="true"]');
  const score = Number(await page.locator('#labs-rows li[data-mine="true"]').getAttribute('data-score'));
  assert.deepEqual(posts, [score]);
  assert.ok((await page.innerText('#finish')).includes(((30000 - score) / 1000).toFixed(3)));
  await tap('labs-close');
  await tap('scores');
  await wait('#labs-rows li[data-mine="true"]');
  await tap('labs-close');
  await tap('home');
  await wait('#record');
  await page.reload();
  await wait('#record');
  assert.deepEqual(posts, [score]);
  console.log(
    'ok: two independent profiles, live leave/rejoin, remote splash, airborne outfit, clean dock, one ranked time, local best after reload',
  );
  await page.close();
  await observer.page.close();
  const desktop = await open(900, 540, true, false);
  assert.match(await ride(desktop, t => ({ ...gestures(t), steer: 0 })), /^2\/8/);
  assert.match(await desktop.page.textContent('#hint'), /Clipped the rim/);
  assert.match(await ride(desktop, t => ({ ...gestures(t), steer: t >= 12 ? 1 : 0 })), /^1\/8/);
  assert.match(await desktop.page.textContent('#hint'), /Clipped the rim/);
  assert.match(await ride(desktop), /^8\/8/);
  await desktop.page.close();
  console.log('ok: desktop drift, full-carve landing and clean run with A/D, arrows and Space');
  const solo = await open(375, 667, true);
  await solo.tap('play');
  await solo.wait('#hud');
  await solo.wait('#result');
  assert.equal(await solo.page.textContent('#live'), 'Solo');
  await solo.tap('effects');
  await solo.page.evaluate(() => {
    window.pulses = [];
    navigator.vibrate = ms => window.pulses.push(ms);
  });
  const clock = solo.page.clock;
  await clock.pauseAt(new Date(await solo.page.evaluate(() => Date.now() + 500)));
  const advance = async seconds => {
    // Respect the game's catch-up cap when fast-forwarding the browser.
    for (let ms = seconds * 1000; ms > 0; ms -= 100) await clock.fastForward(Math.min(100, ms));
  };
  await solo.tap('again');
  await solo.wait('#hud');
  await advance(0.2);
  await solo.tap('ollie');
  // A practice hop on the ramp. Release a second tap just before touchdown,
  // then pause without touching Ollie again. Resume must not auto-pop.
  await advance(0.8);
  await solo.wait('#hud[data-state="air"]');
  await solo.tap('ollie');
  await advance(0.025);
  assert.equal(await solo.page.textContent('#tip'), 'Ollie queued');
  await solo.tap('pause');
  await solo.tap('resume');
  assert.equal(await solo.page.textContent('#tip'), 'Charge next ollie');
  await advance(0.3);
  assert.equal(await solo.page.getAttribute('#hud', 'data-state'), 'roll');
  assert.deepEqual(await solo.page.evaluate(() => window.pulses), []);
  assert.equal(await solo.page.evaluate(() => visualViewport.scale), 1);
  assert.deepEqual(errors, []);
  console.log('ok: offline rematch, cancelled buffered tap after pause, vibration off, no zoom');
} finally {
  await browser.close();
}
