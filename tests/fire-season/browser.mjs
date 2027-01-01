// Real touch, keyboard and two-profile checks. Run against an empty serve-realtime:
//   CHROME=... NODE_PATH=.../node_modules node tests/fire-season/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.FIRE_URL ?? 'http://localhost:8766/games/fire-season/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, query = '?debug&seed=11', { offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(base + query);
  await p.waitForSelector('body[data-ready]');
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const until = (p, k, v) => p.waitForFunction(([k, v]) => document.body.dataset[k] === String(v), [k, v]);
const at = (p, x, y) => p.evaluate(([x, y]) => window.__tfb.view.toScreen(x, y), [x, y]);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const centre = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const settle = p => p.evaluate(() => { const v = window.__tfb.view; v.cam = { ...v.goal }; });

try {
  // ---- Offline phone: touch drawing, scrolling, dispatch, simultaneous chase controls ----
  {
    const p = await open(phone, '?quick&seed=11', { offline: true });
    const cdp = await p.context().newCDPSession(p);
    await p.tap('#b-settings');
    await p.tap('#set-hints');
    assert.equal(await p.isChecked('#set-hints'), false);
    await p.tap('#set-hints');
    await p.locator('#set-shake').fill('0');
    await p.tap('#b-resume');
    await p.tap('#b-play');
    await until(p, 'phase', 'prep');
    await settle(p);

    // Draw a fire break with one finger.
    const cash = +(await data(p, 'cash'));
    let [x, y] = await at(p, 24, 16);
    await touch(cdp, 'touchStart', [x, y]);
    for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', await at(p, 24 + i, 16 + i * 0.4));
    await touch(cdp, 'touchEnd');
    await p.waitForFunction(() => +document.body.dataset.breaks > 4);
    assert.ok(+(await data(p, 'cash')) < cash);
    // A cancelled stroke costs nothing.
    const n = await data(p, 'breaks');
    await touch(cdp, 'touchStart', await at(p, 24, 30));
    await touch(cdp, 'touchMove', await at(p, 28, 33));
    await touch(cdp, 'touchCancel');
    assert.equal(await data(p, 'breaks'), n);
    await p.tap('#tool-undo svg');
    await until(p, 'breaks', 0);

    // Grade a trail by tapping it.
    await p.tap('#tool-trail');
    const tr = await p.evaluate(() => { const t = window.__tfb.game.map.trails[0]; return [t.x, t.y]; });
    await p.touchscreen.tap(...await at(p, ...tr));
    await p.waitForFunction(() => window.__tfb.game.map.trails[0].cond === 2);

    // Native scrolling inside the desk.
    await p.tap('#tab-crew');
    [x, y] = await centre(p, '#panel');
    await touch(cdp, 'touchStart', [x - 60, y + 60]);
    for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [x - 60, y + 60 - i * 14]);
    await touch(cdp, 'touchEnd');
    await p.waitForFunction(() => document.getElementById('panel').scrollTop > 40);
    // Chromium spends the next tap on stopping a fling, so let it come to rest.
    await p.evaluate(() => new Promise(done => {
      const el = document.getElementById('panel'); let last = -1, still = 0;
      const poll = () => { still = el.scrollTop === last ? still + 1 : 0; last = el.scrollTop; still > 4 ? done() : setTimeout(poll, 80); };
      poll();
    }));

    await p.tap('#tab-air');
    await p.tap('#lease-duster');
    await until(p, 'fleet', 1);
    assert.equal(await p.evaluate(() => visualViewport.scale), 1);

    const startShift = async () => {
      await p.tap('#b-go'); await p.tap('.opt >> nth=2'); await p.tap('#b-ok');
      await until(p, 'phase', 'fire');
    };
    await startShift();
    await p.waitForFunction(() => +document.body.dataset.fires > 0);
    await p.evaluate(() => { window.__tfb.rate = 0; });
    await settle(p);
    const f = await p.evaluate(() => { const i = window.__tfb.game.liveIncidents()[0]; return [i.mx, i.my]; });
    await p.touchscreen.tap(...await at(p, ...f));
    await p.waitForFunction(() => +document.body.dataset.busy > 0);
    await p.evaluate(() => { window.__tfb.rate = undefined; });
    await p.tap('#b-next');
    await startShift();

    // Chase with two thumbs at once.
    await p.tap('#alert');
    await until(p, 'screen', 'chase');
    const [sx, sy] = await centre(p, '#stick'), [bx, by] = await centre(p, '#t-boost');
    await touch(cdp, 'touchStart', [sx, sy, 1]);
    await touch(cdp, 'touchMove', [sx + 10, sy - 50, 1]);
    await touch(cdp, 'touchStart', [sx + 10, sy - 50, 1], [bx, by, 2]);
    await p.waitForFunction(() => { const i = window.__tfb.chase.input; return i.boost && i.dir && i.dir[1] < -0.5; });
    await touch(cdp, 'touchEnd');
    await p.waitForFunction(() => !window.__tfb.chase.input.boost);
    await p.waitForSelector('#b-after');
    assert.match(await p.textContent('#passed h2'), /Mission passed/i);
    await p.tap('#b-after');
    await until(p, 'screen', 'play');
    assert.equal(await data(p, 'live'), 'false');
    await p.context().close();
    console.log('ok  offline phone: draw, cancel, undo, grade, scroll, lease, dispatch, two-thumb chase');
  }

  // ---- Desktop keyboard and mouse, full quick season ----
  {
    const p = await open(desk, '?quick&seed=5', { offline: true });
    await p.keyboard.press('Enter');
    await until(p, 'phase', 'prep');
    await p.keyboard.press('3');
    await until(p, 'tool', 'burn');
    await p.keyboard.press('1');
    await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(150); await p.keyboard.up('ArrowLeft');
    await p.evaluate(() => window.__tfb.setCursor([24, 17]));
    await p.keyboard.press('e');
    await p.keyboard.down('ArrowDown'); await p.waitForTimeout(400); await p.keyboard.up('ArrowDown');
    await p.keyboard.press('e');
    await p.waitForFunction(() => +document.body.dataset.breaks > 0);
    await p.keyboard.press('z');
    await until(p, 'breaks', 0);
    await p.keyboard.press('Escape');
    await until(p, 'modal', 'menu');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.body.dataset.modal);
    for (let d = 0; d < 5; d++) {
      await p.click('#b-go');
      await p.keyboard.press('3');
      await p.click('#b-ok');
      if (d === 0) await p.click('#b-goNow');
      if (d === 1) { await p.waitForSelector('#alert:not([hidden])'); await p.keyboard.press('c'); await p.click('#b-bail'); await p.click('#b-after'); }
      if (d < 4) await p.click('#b-next');
    }
    await p.waitForSelector('#b-again');
    assert.ok(+(await data(p, 'score')) > 0);
    await p.click('#b-again');
    await until(p, 'day', 0);
    await until(p, 'phase', 'prep');
    await p.context().close();
    console.log('ok  desktop: keyboard tools, undo, pause, five-day season, retry');
  }

  // ---- A finished summer is recorded locally ----
  {
    const p = await open(desk, '?debug&seed=3', { offline: true });
    await p.click('#b-play');
    await p.waitForTimeout(300);
    await p.evaluate(() => { const g = window.__tfb.game; g.addScore(12345); g.finish(true); });
    await p.click('#b-title');
    await p.reload();
    await p.waitForFunction(() => /12,|13,/.test(document.getElementById('career').textContent));
    await p.context().close();
    console.log('ok  career record survives reload offline');
  }

  // ---- Two live profiles ----
  {
    const a = await open(desk, '?debug&seed=21'), b = await open(phone, '?debug&seed=22');
    await a.click('#b-play'); await b.tap('#b-play');
    await until(a, 'peers', 1); await until(b, 'peers', 1);
    assert.equal(await a.evaluate(() => window.__tfb.game.weatherSeed), await b.evaluate(() => window.__tfb.game.weatherSeed));
    for (const p of [a, b]) {
      await p.click('#tab-air'); await p.click('#lease-duster');
      await p.click('#b-go'); await p.click('.opt >> nth=2'); await p.click('#b-ok');
      await until(p, 'phase', 'fire');
      // Keep the shift open long enough for the shared front.
      await p.evaluate(() => window.__tfb.game.queue.push({ at: 1e9, spot: 0, jx: 0, jy: 0, cause: 0 }));
    }
    await until(a, 'joint', 1); await until(b, 'joint', 1);
    const side = p => p.evaluate(() => window.__tfb.game.sides.findIndex(s => s.live));
    const ka = await side(a), kb = await side(b);
    assert.notEqual(ka, kb);
    await b.tap('#tab-mates'); await b.tap('#b-ask');
    await a.click('#tab-mates');
    await a.waitForSelector(`[data-side="${ka}"] >> text=Asking for help`);
    await a.click(`[data-act=aid][data-arg="${ka}0"]`);
    await until(b, 'aidin', 1);
    await b.tap(`[data-act=aid][data-arg="${kb}1"]`);
    await until(a, 'aidin', 1);
    for (const p of [a, b]) await p.evaluate(() => {
      const g = window.__tfb.game, j = g.sides.find(s => s.joint).joint.inc;
      j.fought = true;
      for (const i of [...g.fire.burning]) if (g.fire.owner[i] === j.id) g.fire.douse(i, 99);
    });
    for (const p of [a, b]) await p.waitForFunction(() => window.__tfb.game.stats.joint === 1);
    // Pausing hands the border back to a local captain; resuming rejoins.
    await a.click('#b-menu');
    await until(b, 'peers', 0);
    await a.click('#b-resume');
    await until(b, 'peers', 1); await until(a, 'peers', 1);
    assert.equal(await a.evaluate(() => window.__tfb.game.stats.aidIn), 1, 'old aid is not replayed');
    await a.context().close(); await b.context().close();
    console.log('ok  two profiles: shared forecast, joint front, aid both ways, leave and rejoin');
  }

  // ---- Leaderboard text entry and the capture hook ----
  {
    const p = await open(phone, '');
    await p.tap('#labs-open');
    await p.tap('#labs-progress');
    await p.tap('#labs-devices summary');
    await p.tap('#labs-code');
    await p.keyboard.type('abc123');
    assert.equal(await p.inputValue('#labs-code'), 'abc123');
    await p.context().close();

    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const t = await ctx.newPage();
    const net = [];
    t.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    t.on('pageerror', e => errors.push(e.message));
    await t.goto(base + '?trailer=1');
    await t.waitForFunction(() => window.__TRAILER__);
    const r = await t.evaluate(() => {
      const d = window.__TRAILER__, g = d.start(7);
      d.botPrep(g); d.app.doAct('goNow');
      const t0 = d.state().time; d.step(1 / 60, 60);
      return d.state().time - t0;
    });
    assert.ok(Math.abs(r - 1) < 0.11, `advanced ${r}`);
    assert.deepEqual(net, []);
    await ctx.close();
    console.log('ok  text entry in the shared panel; silent deterministic capture hook');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
