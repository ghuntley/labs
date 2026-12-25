// With serve-realtime running, CHROME from devenv, playwright-core on NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.JUMP_URL || 'http://localhost:8766/games/million-jump/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [],
  posts = [];
async function phone(width, height, offline = false) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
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
  return { page, center, touch, tap, wait };
}
try {
  const p = await phone(390, 844);
  const { page, tap, wait, touch, center } = p;
  await wait('#presence.online');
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
    'ok: portrait / landscape, real touch, simultaneous steering + ollie, cancel, sound, help, pause and retry',
  );

  const observer = await phone(640, 385);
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
  // Use the render frame to time keyboard gestures even at software GPU frame
  // rates. Never mutate physics, the SDK, results, or the simulation clock.
  await page.evaluate(async () => {
    const { View } = await import('./js/view.js');
    const { cue } = await import('./js/course.js');
    const draw = View.prototype.frame;
    let space = false,
      steering = null;
    function press(code, down) {
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    }
    View.prototype.frame = function (r, ...rest) {
      draw.call(this, r, ...rest);
      if (!['air', 'roll'].includes(r.state)) return;
      const direction = r.count === 2 ? 'KeyD' : r.count === 3 ? 'KeyA' : null;
      const turn = r.state === 'air' && r.air < 0.44 ? direction : null;
      const hold = !cue(r).ready;
      if (turn !== steering) {
        if (steering) press(steering, false);
        steering = turn;
        if (turn) press(turn, true);
      }
      if (hold !== space) press('Space', (space = hold));
    };
  });
  await tap('again');
  await wait('#hud');
  await wait('#result');
  assert.match(await page.innerText('#finish'), /^8\/8/);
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
  const solo = await phone(375, 667, true);
  await solo.tap('play');
  await solo.wait('#hud');
  await solo.wait('#result');
  assert.equal(await solo.page.textContent('#live'), 'Solo');
  await solo.tap('again');
  await solo.wait('#hud');
  await solo.page.waitForFunction(() => Number(document.querySelector('#timer').textContent) > 0.05);
  await solo.tap('ollie');
  await solo.wait('#hud[data-state="air"]');
  assert.equal(await solo.page.evaluate(() => visualViewport.scale), 1);
  assert.deepEqual(errors, []);
  console.log('ok: dead API leaves solo and instant rematch playable');
} finally {
  await browser.close();
}
