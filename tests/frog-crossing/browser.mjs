// Real input against serve-realtime: keyboard, touch (including two thumbs
// at once), menus, persistence, offline play, two live profiles and capture.
// CHROME=... NODE_PATH=.../node_modules node tests/frog-crossing/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.FROG_URL ?? 'http://localhost:8766/games/frog-crossing/';
const live = !process.env.FROG_SKIP_LIVE;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const log = m => console.log('✓', m);

async function open({ mobile = false, offline = false, query = '?seed=7', prefs = {}, viewport, ctx } = {}) {
  ctx ??= await browser.newContext(mobile
    ? { viewport: viewport ?? { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
    : { viewport: viewport ?? { width: 960, height: 600 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|INVALID_OPERATION|CONTEXT_LOST/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(p => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      if (!localStorage.getItem('frog-crossing.settings-v2')) localStorage.setItem('frog-crossing.settings-v2', JSON.stringify(p));
    }
  }, prefs);
  if (offline) { await page.route('**/sdk/labs.js', r => r.abort()); await page.route('**/realtime/**', r => r.abort()); }
  await page.goto(base + query);
  await page.waitForSelector('body[data-ready="1"]', { state: 'attached' });
  return page;
}
const data = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, fn, arg, timeout = 20000) => p.waitForFunction(fn, arg, { timeout }).catch(async e => {
  console.error("waiting for", arg ?? String(fn), await data(p).catch(() => null));
  throw e;
});
const is = (p, k, v, timeout) => until(p, ([k, v]) => document.body.dataset[k] === String(v), [k, v], timeout);
const atLeast = (p, k, v, timeout) => until(p, ([k, v]) => Number(document.body.dataset[k]) >= v, [k, v], timeout);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function desktop() {
  const p = await open({ offline: true });
  assert.equal((await data(p)).screen, 'title');
  // Wardrobe and help.
  await p.click('#open-frogs');
  await p.click('.frogcard >> nth=5', { force: true });
  assert.equal(await p.textContent('#myfrog'), 'Pip', 'locked frogs stay locked');
  await p.click('.frogcard >> nth=1');
  assert.equal(await p.textContent('#myfrog'), 'Ember');
  await p.keyboard.press('Escape');
  await p.click('#open-help');
  assert.match(await p.textContent('#help-score'), /Leapfrog a rival/);
  await p.click('#dlg-help .close');

  await p.keyboard.press('Enter');
  await is(p, 'screen', 'play');
  await p.keyboard.press('KeyE');
  await atLeast(p, 'flies', 1);
  await p.keyboard.press('ArrowUp');
  await is(p, 'row', 1);
  await p.keyboard.down('Space');
  await is(p, 'state', 'charge');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.up('Space');
  await atLeast(p, 'leaps', 1);
  await until(p, () => Number(document.body.dataset.x) <= -2 && document.body.dataset.state === 'idle');
  log('keyboard: hop, tongue, aimed leap');

  await p.keyboard.press('Escape');
  await is(p, 'screen', 'paused');
  const frozen = (await data(p)).clock;
  await p.keyboard.press('ArrowUp');
  await sleep(400);
  assert.equal((await data(p)).clock, frozen);
  // Rebind, then prove the new key works.
  await p.click('#p-settings');
  await p.click('#rebind summary');
  await p.click('#rebind-grid button >> nth=1');
  await p.keyboard.press('KeyI');
  await p.fill('#s-shake', '0');
  await p.click('#dlg-settings .close');
  await p.click('#resume');
  await is(p, 'screen', 'play');
  const before = Number((await data(p)).hops);
  await p.keyboard.press('KeyI');
  await atLeast(p, 'hops', before + 1);
  await p.keyboard.press('KeyM');
  assert.equal(await p.getAttribute('#mute', 'aria-pressed'), 'true');
  log('pause freezes play; rebinding and settings apply');

  // Lose for real by marching blindly into traffic and water.
  const t0 = Date.now();
  while ((await data(p)).screen === 'play' && Date.now() - t0 < 90000) { await p.keyboard.press('ArrowUp'); await sleep(120); }
  await is(p, 'screen', 'over');
  const end = await data(p);
  assert.equal(end.hearts, '0');
  const sum = await p.$$eval('#o-break dd', l => l.reduce((s, e) => s + Number(e.textContent.replace(/,/g, '')), 0));
  assert.equal(sum, Number(end.score));
  await sleep(1300);
  assert.equal(Number((await p.textContent('#o-score')).replace(/,/g, '')), sum);
  await p.keyboard.press('KeyR');
  await is(p, 'run', 2);
  assert.equal((await data(p)).hearts, '3');
  assert.equal((await data(p)).score, '0');
  log(`full offline run lost after ${end.rows} rows, ${sum} points; instant retry`);

  await p.reload();
  await p.waitForSelector('body[data-ready="1"]', { state: 'attached' });
  assert.equal(Number((await p.textContent('#t-best')).replace(/,/g, '')), sum);
  assert.equal(await p.textContent('#myfrog'), 'Ember');
  log('records and choices survive a reload');
  await p.context().close();
}

async function touch() {
  const p = await open({ mobile: true, offline: true });
  const cdp = await p.context().newCDPSession(p);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async sel => { const b = await p.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2]; };

  // Menus scroll under one finger and nested icons take taps.
  await p.tap('#open-help');
  await send('touchStart', [[195, 600]]);
  for (let y = 580; y >= 300; y -= 20) await send('touchMove', [[195, y]]);
  await send('touchEnd', []);
  await until(p, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
  await p.tap('#dlg-help .close');
  await p.tap('#play span');
  await is(p, 'screen', 'play');

  const up = await mid('[data-dir="up"]'), left = await mid('[data-dir="left"]'), right = await mid('[data-dir="right"]');
  const leap = await mid('#btn-leap'), tongue = await mid('#btn-tongue');
  await p.touchscreen.tap(...tongue);
  await atLeast(p, 'flies', 1);
  await p.touchscreen.tap(...up);
  await is(p, 'row', 1);
  // Tap and swipe on the course itself.
  await p.touchscreen.tap(200, 420);
  await is(p, 'row', 2);
  await send('touchStart', [[200, 400]]); await send('touchMove', [[240, 402]]); await send('touchMove', [[280, 404]]); await send('touchEnd', []);
  await is(p, 'x', '1.00');
  log('touch: pad, tap, swipe and tongue');

  // Two thumbs: hold Leap with one, aim with the other.
  await send('touchStart', [[...leap, 1]]);
  await is(p, 'state', 'charge');
  await send('touchStart', [[...leap, 1], [...left, 2]]);
  await sleep(60);
  await send('touchEnd', [[...left, 2]]).catch(() => {});
  let st = await data(p);
  if (st.state === 'charge') await send('touchEnd', []);
  await atLeast(p, 'leaps', 1);
  await until(p, () => document.body.dataset.state === 'idle');
  st = await data(p);
  assert.ok(Number(st.x) < 1, `aimed left, got ${st.x}`);
  // A cancelled touch never fires the leap.
  await sleep(500);
  await send('touchStart', [[...leap, 3]]);
  await is(p, 'state', 'charge');
  await send('touchCancel', []);
  await is(p, 'state', 'idle');
  assert.equal((await data(p)).leaps, '1');
  // Simultaneous steer + tongue.
  await send('touchStart', [[...right, 4], [...tongue, 5]]);
  await send('touchEnd', []);
  await atLeast(p, 'hops', 5);
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('dpad')).touchAction), 'none');
  log('touch: two-thumb aiming, cancellation, no zoom');

  await p.tap('#pause');
  await is(p, 'screen', 'paused');
  await p.setViewportSize({ width: 844, height: 390 });
  await p.tap('#resume');
  await is(p, 'screen', 'play');
  for (const sel of ['#btn-leap', '#btn-tongue', '#dpad', '#pause']) {
    const b = await p.locator(sel).boundingBox();
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 844 && b.y + b.height <= 390, `${sel} on screen in landscape`);
  }
  await p.tap('#pause'); await p.tap('#quit');
  await is(p, 'screen', 'over');
  await sleep(700);
  await p.tap('#again');
  await is(p, 'run', 2);
  log('touch: rotate, pause, quit, retry');
  await p.context().close();
}

async function multiplayer() {
  const small = { width: 640, height: 400 };
  const a = await open({ query: '?seed=101', viewport: small });
  // Opt in to publishing before the run.
  await a.click('#labs-open');
  await a.check('#labs-publish');
  await until(a, () => document.querySelector('#labs-feed')?.textContent.length > 0);
  await sleep(800);
  await a.click('#labs-close');
  await a.click('#play');
  await is(a, 'live', 1);
  await a.keyboard.press('ArrowUp'); await sleep(250); await a.keyboard.press('ArrowUp');
  await is(a, 'row', 2);

  const b = await open({ query: '?seed=202', mobile: true });
  await b.tap('#play');
  await is(b, 'rivals', 1); await is(a, 'rivals', 1);
  const [da, db] = [await data(a), await data(b)];
  assert.equal(db.seed, '101', 'late joiner adopts the shared course');
  assert.equal(da.pack, '4');
  assert.notEqual(`${da.x},${da.row}`, `${db.x},${db.row}`);
  await sleep(600);
  const skew = Math.abs(Number((await data(a)).clock) - Number((await data(b)).clock));
  assert.ok(skew < 1.5, `clocks agree (${skew})`);
  assert.equal(await a.locator('.tagname.live').count(), 1);
  log('two profiles share one course and clock');

  await is(a, 'sprint', 'run', 15000);
  await is(b, 'sprint', 'run');
  await b.touchscreen.tap(195, 450);
  await until(a, () => /\+1/.test(document.getElementById('sprintlist').textContent));
  await a.keyboard.press('KeyQ');
  await b.waitForSelector('.bubble');
  log('live sprint tracks progress; emotes cross over');

  // Pausing frees the seat; resuming rejoins the same course.
  await b.tap('#pause');
  await is(a, 'rivals', 0);
  await b.tap('#resume');
  await is(a, 'rivals', 1); await is(b, 'rivals', 1);
  assert.equal((await data(b)).seed, '101');

  await a.keyboard.press('Escape');
  await a.click('#quit');
  await is(a, 'screen', 'over');
  await a.click('#labs-results');
  await until(a, () => /recorded/i.test(document.getElementById('labs-receipt').textContent));
  await until(a, () => document.querySelectorAll('#labs-rows li').length > 0);
  log('seat released and retaken; opted-in score reaches the board');
  await a.context().close(); await b.context().close();
}

async function captureMode() {
  const p = await open({ query: '?trailer=1', viewport: { width: 480, height: 270 } });
  const run = () => p.evaluate(() => {
    const t = window.__TRAILER__;
    t.reset({ seed: 3, row: 10, bots: 2 });
    for (let i = 0; i < 20; i++) t.step(1 / 30);
    return JSON.stringify(t.state());
  });
  const one = await run();
  await sleep(300);
  assert.equal(await p.evaluate(() => JSON.stringify(window.__TRAILER__.state())), one, 'no wall clock');
  assert.equal(await run(), one, 'deterministic');
  assert.ok(JSON.parse(one).time > 0.6);
  log('capture hook is deterministic');
  await p.context().close();
}

try {
  const only = process.env.FROG_ONLY;
  for (const [name, fn] of Object.entries({ touch, multiplayer, captureMode, desktop })) {
    if (only ? only !== name : name === 'multiplayer' && !live) continue;
    await fn();
  }
  assert.deepEqual(errors, []);
  console.log('all browser checks passed');
} finally { await browser.close(); }
