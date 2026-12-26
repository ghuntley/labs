// Real time, no game-state injection. Run on serve-realtime with playwright-core
// on NODE_PATH. Pass chromium or webkit to run just one installed engine.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const engines = createRequire(import.meta.url)('playwright-core');
const url = process.env.ARCH_URL || 'http://localhost:8766/games/arch-600/';

async function check(browser, engine, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const label = `${engine} ${viewport.width}×${viewport.height}`;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  // Playwright exposes only tap publicly for WebKit. Use its native input
  // protocol for held/moving fingers, never DOM-dispatched TouchEvents.
  const webkit = engine === 'webkit';
  const session = !mobile ? null : webkit ? page._connection.toImpl(page).delegate._pageProxySession :
    await page.context().newCDPSession(page);
  const points = keys => page.evaluate(ids => ids.map((key, i) => {
    const button = document.getElementById(key), rect = button.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
    if (!button.contains(document.elementFromPoint(x, y))) throw Error(`${key} blocked`);
    return { x, y, id: i + 1 };
  }), keys);
  const touch = (type, points) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: !webkit && type === 'touchEnd' ? [] : points,
  });
  const hold = async keys => {
    const fingers = await points([...keys]);
    if (mobile) await touch('touchStart', fingers);
    else for (const key of keys) await page.keyboard.down(key);
    assert.equal(await page.locator('.pad.down').evaluateAll(nodes => nodes.map(n => n.id).join('')), keys);
    return async () => {
      if (mobile) await touch('touchEnd', fingers);
      else for (const key of keys) await page.keyboard.up(key);
      assert.equal(await page.locator('.pad.down').count(), 0);
    };
  };
  const climb = async bar => {
    const release = await hold(bar % 2 ? 'qp' : 'wo');
    await page.waitForFunction(b => Number(document.getElementById('bar').textContent) === b, bar, { timeout: 8000 });
    await release();
  };
  await page.addInitScript(() => {
    window.starts = []; window.runs = 0;
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => {
        if (document.body.dataset.screen === 'hud') window.runs++;
      }).observe(document.body, { attributeFilter: ['data-screen'] });
    });
    for (const type of ['touchstart', 'touchend', 'click']) document.addEventListener(type, e => {
      if (e.composedPath().includes(document.getElementById('play'))) {
        if (!e.isTrusted || e.defaultPrevented) throw Error(`Invalid Start ${type}`);
        window.starts.push(type);
      }
    });
  });
  await page.goto(url);
  await page.waitForSelector('body[data-motion]');
  await page.evaluate(async () => {
    const { View } = await import('./js/view.js'), { pose } = await import('./js/race.js');
    // Observe every rendered pose, including any short-lived rescue between polls.
    const draw = View.prototype.render;
    window.poses = [];
    View.prototype.render = function (r, peers, camera, ...args) {
      if (camera !== 'title') {
        const p = pose(r);
        window.poses.push({ sec: r.time, bar: r.bar, keys: Object.values(r.keys).some(Boolean),
          left: p.left, right: p.right, drop: p.drop, angle: p.a, air: !!r.move, fall: !!r.fall, saved: !!r.fall?.caught,
          badge: !!document.querySelector('#call .ropeCatch')?.getClientRects().length });
      }
      return draw.call(this, r, peers, camera, ...args);
    };
  });
  const idle = async bar => {
    const start = await page.evaluate(() => performance.now());
    // The game caps catch-up after slow GPU frames. Require BOTH clocks.
    await page.waitForFunction(t => performance.now() - t >= 15200 && window.poses.length &&
      window.poses.at(-1).sec - window.poses[0].sec >= 15, start, { timeout: 120000 });
    const frames = await page.evaluate(() => window.poses.splice(0));
    assert.ok(frames.every(f => f.bar === bar && !f.keys && !f.air && !f.fall && !f.saved && !f.drop &&
      f.left === 1 - bar && f.right === bar), `${label}: lost the pivot at ${bar}`);
    if (!bar) {
      assert.equal(new Set(frames.map(f => f.angle)).size, 1);
      assert.equal(await page.textContent('#timer'), '0:00.00');
    }
    assert.equal(await page.getAttribute('body', 'data-screen'), 'hud');
    assert.equal(await page.getAttribute('#hud', 'data-hanging'), 'true');
    console.log(`${label}: Bar ${bar}, ${frames.length} idle frames, ≥15s, no fall, rescue or detach`);
  };
  const [{ x, y }] = await points(['play']);
  if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  assert.equal(await page.getAttribute('body', 'data-screen'), 'hud');
  const starts = await page.evaluate(() => window.starts);
  // A native tap may or may not also synthesize a click. Never require one.
  if (mobile) assert.deepEqual(starts.filter(type => type !== 'click'), ['touchstart', 'touchend']);
  else assert.deepEqual(starts, ['click']);
  await idle(0);
  assert.equal(await page.evaluate(() => window.runs), 1);
  await climb(1);
  await page.evaluate(() => { window.poses.length = 0; });
  await idle(1);
  const release = await hold('qwop');
  await page.waitForSelector('#hud[data-state=rescue]');
  await release();
  await page.waitForSelector('#hud[data-state=swing][data-hanging=true]');
  const rescue = await page.evaluate(() => window.poses.splice(0));
  assert.ok(rescue.some(f => f.fall && !f.saved && f.drop > 0));
  assert.ok(rescue.some(f => f.saved && f.drop === 2.5));
  assert.ok(rescue.some(f => f.saved && f.badge));
  assert.ok(rescue.every(f => f.bar === 1));
  assert.equal(rescue.at(-1).left, 0);
  for (let bar = 2; bar <= 5; bar++) await climb(bar);
  assert.ok(await page.evaluate(() => window.poses.every(f => !f.fall && !f.air)));

  // Cold start: block the engine, not the HTML. An in-button thumb shift
  // on WebKit delivers touchend but no click. One gesture must be enough.
  let load;
  const gate = new Promise(resolve => { load = resolve; });
  // Block a dependency: WebKit can reuse its preload of main on reload.
  await page.route('**/js/input.js*', async route => { await gate; await route.continue(); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const [point] = await points(['play']);
  const thumbTap = async () => {
    await touch('touchStart', [point]);
    assert.ok(await page.locator('#play.pressed').count());
    const moved = [{ ...point, y: point.y + 11 }];
    await touch('touchMove', moved); await touch('touchEnd', moved);
  };
  if (mobile) await thumbTap(); else await page.mouse.click(point.x, point.y);
  assert.equal(await page.textContent('#play span'), 'Loading…');
  load();
  await page.waitForSelector('body[data-screen=hud] #hud[data-hanging=true]');
  assert.equal(await page.textContent('#bar'), '0');
  assert.equal(await page.textContent('#timer'), '0:00.00');
  await climb(1);
  assert.equal(await page.evaluate(() => window.runs), 1);
  if (mobile) {
    await page.tap('#pause'); await page.tap('#quit');
    await thumbTap(); // same little drift, this time with the game loaded
    await page.waitForSelector('body[data-screen=hud] #hud[data-hanging=true]', { timeout: 1500 });
    assert.equal(await page.evaluate(() => window.runs), 2);
    assert.equal(await page.textContent('#timer'), '0:00.00');
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`${label}: first start, visible drop and rope return, five bars, early start and first catch; no errors`);
}

for (const engine of process.argv.length > 2 ? process.argv.slice(2) : ['chromium', 'webkit']) {
  const browser = await engines[engine].launch(engine === 'chromium' ? {
    executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  } : {});
  try {
    for (const mobile of [true, false]) await check(browser, engine, mobile);
  } finally { await browser.close(); }
}
