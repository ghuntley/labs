// Real input, two profiles, leaderboard, offline and capture checks.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.EARTH_URL ?? 'http://localhost:8766/games/earth/';
const browser = await chromium.launch({ executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--ignore-gpu-blocklist', ...(process.env.EARTH_GL_ARGS?.split(' ') ?? ['--enable-unsafe-swiftshader'])] });
const errors = [];
const desk = { viewport: { width: 1100, height: 680 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const only = process.env.EARTH_ONLY;

async function open(opts = desk, { query = '&fast=1', offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (/Shader Error|terrain/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, (r) => r.abort());
  await p.goto(`${url}?q=test&stream=0${query}`);
  await p.waitForFunction(() => window.__earth);
  return p;
}
const st = (p) => p.evaluate(() => window.__earth.state());
const mode = (p, m, timeout = 40000) => p.waitForFunction((m) => document.body.dataset.mode === m, m, { timeout });
const screen = (p, s) => p.waitForFunction((s) => document.body.dataset.screen === s, s);
const until = (p, f, arg) => p.waitForFunction(f, arg);
const hold = async (p, key, f, arg) => { await p.keyboard.down(key); await until(p, f, arg); await p.keyboard.up(key); };
const auto = (p) => p.evaluate(() => { window.__earth.S.auto = true; });
const moved = (ll) => { const s = window.__earth.state().ll; return Math.hypot(s[0] - ll[0], s[1] - ll[1]) > 0.5; };
const centre = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const section = async (name, fn) => { if (only && only !== name) return; await fn(); console.log(`${name}: OK`); };

try {
  await section('desktop', async () => {
    const a = await open();
    await a.click('#explore'); await screen(a, 'play');
    await until(a, () => document.body.dataset.live === 'on');
    await a.waitForTimeout(800);
    let s = await st(a);
    await a.mouse.move(550, 340); await a.mouse.down(); await a.mouse.move(600, 350, { steps: 5 }); await a.mouse.move(680, 370, { steps: 5 }); await a.mouse.up();
    await until(a, moved, s.ll);
    await a.mouse.move(550, 340);
    for (let i = 0; i < 4; i++) await a.mouse.wheel(0, -300);
    await until(a, (r) => window.__earth.rig.range < r * 0.5, s.range);
    await hold(a, 'Space', (r) => window.__earth.rig.range > r * 0.7, s.range);
    await hold(a, 'KeyC', () => window.__earth.rig.range < 2e6);
    s = await st(a);
    await a.mouse.move(550, 340); await a.mouse.down({ button: 'right' }); await a.mouse.move(650, 300, { steps: 6 }); await a.mouse.up({ button: 'right' });
    await until(a, (h) => Math.abs(window.__earth.rig.heading - h) > 0.2, s.heading);
    await a.keyboard.press('KeyN');
    await until(a, () => Math.abs(window.__earth.rig.heading) < 0.01);
    // atlas search and a visit
    await a.keyboard.press('Tab'); await a.waitForSelector('#atlas');
    await a.keyboard.type('zzzz'); await a.waitForSelector('#atlas-list .empty');
    await a.fill('#q', 'fuji'); await a.keyboard.press('Enter');
    await until(a, () => document.body.dataset.charted === '1');
    assert.equal((await st(a)).atlas[4], '1');
    await a.click('#sun-btn'); await a.click('[data-sun=night]');
    await until(a, () => window.__earth.S.sunOffT !== 0);
    await a.keyboard.press('Escape'); assert.ok(await a.isHidden('#sun'));
    await a.keyboard.press('KeyM'); assert.equal(await a.getAttribute('#sound', 'aria-pressed'), 'false');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    await a.fill('#shake', '0'); await a.check('#reduced');
    assert.equal(await a.evaluate(() => window.__earth.rig.comfort.motion), 0);
    await a.uncheck('#reduced');
    await a.click('#keys summary'); await a.click('#binds [data-a=right]'); await a.keyboard.press('KeyI');
    assert.equal(await a.textContent('#binds [data-a=right]'), 'I');
    await a.click('#resume'); await screen(a, 'play');
    // a descent at this site, steered by hand and then flown out
    await a.click('#act-main'); await mode(a, 'dive');
    await until(a, () => window.__earth.exp.run.phase === 'dive');
    await hold(a, 'KeyI', () => window.__earth.exp.run.a > 0.05);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const t = await a.evaluate(() => window.__earth.exp.run.t); await a.waitForTimeout(400);
    assert.equal(await a.evaluate(() => window.__earth.exp.run.t), t);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await auto(a);
    await a.waitForSelector('#result', { timeout: 45000 });
    assert.ok(+(await a.getAttribute('#result', 'data-score')) > 1500);
    assert.equal(await a.locator('#r-crew li').count(), 4);
    await a.click('#again'); await mode(a, 'dive');
    assert.equal((await st(a)).site, 'aoraki');
    await a.click('#pause'); await a.click('#abandon'); await mode(a, 'free');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.reload(); await a.waitForFunction(() => window.__earth);
    assert.equal(await a.textContent('#atlas-count'), '1/24');
    assert.equal(await a.evaluate(() => window.__earth.opts.muted), true);
    await a.context().close();
  });

  await section('leaderboard', async () => {
    const a = await open(desk, { query: '' });
    await a.click('#labs-open');
    await a.waitForSelector('#labs-feed:text("Live")');
    await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#play'); await mode(a, 'approach');
    await until(a, () => window.__earth.state().shared);
    await a.evaluate(() => { window.__earth.rig.flight.dur = 0.3; });
    await mode(a, 'dive');
    await a.evaluate(() => { const r = window.__earth.exp.run; r.count = 0.05; r.warp = 6; });
    await until(a, () => { const r = window.__earth.exp.run; if (r.phase === 'dive') { r.g = 255; r.l = r.course.l1 + 0.01; r.next = 10; } return r.phase === 'scan'; });
    await a.waitForSelector('#result', { timeout: 40000 });
    await a.click('#labs-results');
    await a.waitForSelector('#labs-rows li[data-mine=true]');
    await a.context().close();
  });

  await section('touch', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const swipe = async (x0, y0, x1, y1, n = 8) => { await touch('touchStart', [x0, y0]); for (let i = 1; i <= n; i++) await touch('touchMove', [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]); await touch('touchEnd'); };
    // atlas scrolls and accepts text
    await m.tap('#title-atlas'); await m.waitForSelector('#atlas');
    await swipe(195, 600, 195, 250, 12);
    await until(m, () => document.getElementById('atlas-list').scrollTop > 50);
    await m.tap('#q'); await m.keyboard.type('uluru');
    assert.equal(await m.inputValue('#q'), 'uluru');
    await m.tap('#atlas-close');
    await m.tap('#explore'); await screen(m, 'play');
    assert.equal(await m.textContent('#live'), 'Solo');
    await m.waitForTimeout(800);
    let s = await st(m);
    await swipe(150, 380, 260, 420); await until(m, moved, s.ll);
    // pinch out to zoom in
    s = await st(m);
    await touch('touchStart', [170, 400, 0], [220, 400, 1]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [170 - i * 10, 400, 0], [220 + i * 10, 400, 1]);
    await touch('touchEnd');
    await until(m, (r) => window.__earth.rig.range < r * 0.5, s.range);
    // stick and dive together
    await m.waitForTimeout(600);
    const [sx, sy] = await centre(m, '#stick'), [dx, dy] = await centre(m, '#c-down');
    s = await st(m);
    await touch('touchStart', [sx, sy, 0]); await touch('touchMove', [sx + 45, sy, 0]);
    await touch('touchStart', [sx + 45, sy, 0], [dx, dy, 1]);
    await until(m, (r) => window.__earth.rig.range < r * 0.6 && Math.abs(window.__earth.rig.vel[0]) > 0.2, s.range);
    await touch('touchCancel');
    await until(m, () => !window.__earth.input.held.size && !window.__earth.input.stick[0]);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);
    // two fingers up to tilt
    s = await st(m);
    await touch('touchStart', [140, 450, 0], [250, 450, 1]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [140, 450 - i * 10, 0], [250, 450 - i * 10, 1]);
    await touch('touchEnd');
    await until(m, (t) => Math.abs(window.__earth.rig.tilt - t) > 0.1, s.tilt);
    // descent: drag to steer while holding boost
    await m.evaluate(() => window.__earth.joinExpedition());
    await mode(m, 'dive'); await until(m, () => window.__earth.exp.run.phase === 'dive');
    const [bx, by] = await centre(m, '#c-boost');
    await touch('touchStart', [150, 450, 0]); await touch('touchMove', [180, 450, 0]); await touch('touchMove', [220, 450, 0]);
    await touch('touchStart', [220, 450, 0], [bx, by, 1]);
    await until(m, () => { const r = window.__earth.exp.run; return r.a > 0.05 && r.pace > r.course.pace * 1.2; });
    await touch('touchEnd');
    assert.ok(await m.isHidden('#steer-ghost'));
    await auto(m);
    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForSelector('#result', { timeout: 45000 });
    await m.tap('#stay'); await mode(m, 'free');
    await m.tap('#pause'); await screen(m, 'paused');
    await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
  });

  await section('multiplayer', async () => {
    const a = await open(desk), b = await open(phone);
    const promised = (await st(a)).site;
    await a.click('#explore'); await until(a, () => window.__earth.state().live === 1);
    await b.tap('#explore');
    await until(a, () => window.__earth.state().peers === 1); await until(b, () => window.__earth.state().peers === 1);
    // movement and beacons cross over
    const before = await a.evaluate(() => [...window.__earth.live.peers.values()][0].state.x);
    await b.evaluate(() => window.__earth.rig.zoomBy(-1));
    await until(a, (x) => [...window.__earth.live.peers.values()][0].state.x !== x, before);
    await a.keyboard.press('KeyP');
    await b.waitForSelector('#feed button');
    await b.tap('#feed button');
    await until(b, () => window.__earth.rig.range < 6e6);
    await a.click('#crew-btn'); assert.equal(await a.locator('#crew-list li').count(), 2); await a.click('#crew-btn');
    // one shared descent
    await a.keyboard.press('KeyJ'); await mode(a, 'dive');
    await b.evaluate(() => window.__earth.joinExpedition()); await mode(b, 'dive');
    const [sa, sb] = [await st(a), await st(b)];
    assert.ok(sa.shared && sb.shared); assert.equal(sa.site, sb.site); assert.equal(sa.round, sb.round);
    assert.equal(sa.site, promised);
    await a.evaluate(() => { window.__earth.exp.run.warp = 1.5; }); await b.evaluate(() => { window.__earth.exp.run.warp = 1.5; });
    await auto(a); await auto(b);
    await until(b, () => window.__earth.exp.world.crew.some((c) => c[0] !== window.__earth.exp.seat && c[1] > 0));
    await until(b, () => window.__earth.exp.others().some((o) => o.human));
    for (const p of [a, b]) await p.evaluate(() => { window.__earth.exp.run.warp = 5; });
    await a.waitForSelector('#result', { timeout: 45000 }); await b.waitForSelector('#result', { timeout: 45000 });
    await until(a, () => window.__earth.exp.world.crewDone === 1);
    assert.match(await a.textContent('#r-lines'), /Crew survey bonus/);
    const fa = +(await a.getAttribute('#result', 'data-score')), fb = +(await b.getAttribute('#result', 'data-score'));
    await until(a, ([x, y]) => { const r = window.__earth.exp.standings().filter((r) => !r.bot).map((r) => r.score); return r.includes(x) && r.includes(y); }, [fa, fb]);
    // the next round opens for both at once
    await a.click('#again'); await mode(a, 'dive');
    await until(b, (r) => window.__earth.exp.world.round === r + 1, sa.round);
    await b.tap('#again'); await mode(b, 'dive');
    assert.equal((await st(a)).site, (await st(b)).site);
    // losing a crewmate leaves the descent running
    await b.context().close();
    await until(a, () => window.__earth.state().peers === 0);
    assert.equal((await st(a)).mode, 'dive');
    await a.context().close();
  });

  await section('capture', async () => {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '&trailer=1' });
    const net = [];
    f.on('request', (r) => { if (/sdk|realtime/.test(r.url())) net.push(r.url()); });
    await f.waitForFunction(() => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const D = window.__TRAILER__;
      await D.dive('matterhorn', { seed: 5, at: 0.3 });
      D.tick(1 / 60, 30);
      const s = await D.frame(1 / 60);
      return { alt: Math.round(s.alt), score: s.score, gates: s.gates, img: D.grab().length > 5000 };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.gates >= 2 && one.img); assert.deepEqual(one, two);
    const v = await f.evaluate(async () => { const D = window.__TRAILER__; await D.look({ site: 'uluru' }); return D.frame(0); });
    assert.equal(v.mode, 'free'); assert.ok(v.tiles > 10);
    assert.deepEqual(net, []);
    await f.context().close();
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
