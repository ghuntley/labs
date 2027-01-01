// Real keyboard, mouse and multi-touch, saving, score publication, two live
// profiles, offline play and deterministic capture.
// Run against serve-realtime with CHROME set and playwright-core on NODE_PATH.
// OAUTH2_URL points it elsewhere; off localhost no score is published.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.OAUTH2_URL ?? 'http://localhost:8766/games/oauth2/';
const local = new URL(url).hostname === 'localhost';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + '?debug');
  await p.waitForSelector('body[data-screen=title]');
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout = 30000) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const phase = (p, ph, timeout = 40000) => p.waitForFunction(ph => gr.me?.phase === ph, ph, { timeout });
const touch = (s, type, pts = []) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const hit = async (p, act, arg) => (await p.waitForFunction(([a, b]) => gr.hit(a, b), [act, arg])).jsonValue();
// Put the valet beside the nearest waiting owner.
const meet = p => p.evaluate(() => { const j = gr.world.jobs.find(j => gr.world.canTake(gr.me, j) && !j.vip); gr.me.x = j.x - 70; gr.me.y = j.y; });
const needed = p => p.evaluate(() => gr.me.offer.map((o, i) => (o.need ? i : -1)).filter(i => i >= 0));
const section = async (name, fn) => { if (only && !name.includes(only)) return; await fn(); console.log('ok -', name); };

try {
  await section('phone offline: audio, scrolling, two-thumb touch, cancel, tap-to-pick, rotate', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const tap = async ({ x, y }) => { await touch(cdp, 'touchStart', [[x, y, 7]]); await m.waitForTimeout(40); await touch(cdp, 'touchEnd'); await m.waitForTimeout(60); };

    await m.tap('#guide');
    await m.waitForFunction(() => window.sounds > 0);
    await m.waitForTimeout(350);
    const [sx, sy] = await mid(m, '#guidebody');
    await touch(cdp, 'touchStart', [[sx, sy + 200]]);
    for (let i = 1; i <= 12; i++) await touch(cdp, 'touchMove', [[sx, sy + 200 - i * 25]]);
    await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => document.getElementById('guidebody').scrollTop > 80);
    await m.waitForTimeout(1200); // let the fling settle
    await m.tap('#d-guide [data-close]');

    await m.tap('#play'); await until(m, { screen: 'brief' });
    await m.tap('#go'); await until(m, { screen: 'play', shift: 1 });
    await m.waitForSelector('#t-dash');
    const x0 = await m.evaluate(() => gr.me.x), dash = await mid(m, '#t-dash');
    await touch(cdp, 'touchStart', [[100, 700, 1]]);
    await touch(cdp, 'touchMove', [[150, 700, 1]]);
    await m.waitForFunction(x0 => gr.me.x > x0 + 40, x0);
    await touch(cdp, 'touchStart', [[150, 700, 1], [...dash, 2]]);
    await m.waitForFunction(() => gr.me.dashCd > 0 && gr.me.ix > 0.5);
    await touch(cdp, 'touchCancel');
    await m.waitForFunction(() => gr.me.ix === 0 && gr.me.iy === 0);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);

    await m.evaluate(() => gr.auto());
    await phase(m, 'work');
    await m.evaluate(() => { gr.auto(false); gr.me.stats.jobs = 3; gr.me.score = 1500; gr.end(true); });
    await until(m, { screen: 'results', stars: 3 });
    await m.tap('#next'); await until(m, { screen: 'brief' });
    await m.tap('#go'); await until(m, { screen: 'play', shift: 2 });
    await m.waitForFunction(() => gr.world.jobs.length > 0);
    await meet(m);
    await touch(cdp, 'touchStart', [[100, 700, 1]]); await touch(cdp, 'touchMove', [[160, 700, 1]]);
    await phase(m, 'draft'); await touch(cdp, 'touchEnd');
    await m.waitForSelector('#touch', { state: 'hidden' });
    await m.waitForTimeout(400);
    for (const i of await needed(m)) await tap(await hit(m, 'toggle', i));
    assert.equal(await m.evaluate(() => gr.me.offer.filter(o => o.on).length), (await needed(m)).length);
    await tap(await hit(m, 'launch'));
    await phase(m, 'out');

    // Refresh from the touch button.
    await m.evaluate(() => { gr.begin('shift', 4); gr.auto(); });
    await phase(m, 'work');
    await m.evaluate(() => { gr.auto(false); gr.me.accessExp = gr.world.t + 2; });
    await m.waitForSelector('#t-act');
    const act = await mid(m, '#t-act'); await tap({ x: act[0], y: act[1] });
    await m.waitForFunction(() => gr.me.gen === 2);

    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForTimeout(300);
    const b = await m.locator('#t-dash').boundingBox();
    assert.ok(b.x + b.width <= 844 && b.y + b.height <= 390);
    await m.tap('#pause'); await until(m, { screen: 'paused' });
    await m.tap('#quit'); await until(m, { screen: 'title' });
    await m.reload(); await until(m, { screen: 'title', stars: 3 });
    await m.tap('#rush'); await until(m, { mode: 'rush', net: 'offline', valets: 4 });
    await m.context().close();
  });

  await section('desktop: rebinding, keyboard, mouse, full errand, pause, results, leaderboard', async () => {
    const a = await open(desk);
    if (local) { await a.click('#labs-open'); await a.check('#labs-publish'); await a.waitForTimeout(600); await a.click('#labs-close'); }
    await a.click('#settings');
    await a.click('[data-bind=act]'); await a.keyboard.press('KeyT');
    assert.equal(await a.evaluate(() => gr.prefs.keys.act), 'KeyT');
    await a.click('[data-bind=wave]'); await a.keyboard.press('KeyT');
    assert.match(await a.textContent('#bindmsg'), /swapped/);
    await a.click('#resetkeys'); await a.click('#d-settings [data-close]');

    await a.click('#shifts'); await a.check('#o-unlock'); await a.click('[data-shift="1"]');
    await until(a, { screen: 'brief' }); await a.keyboard.press('Enter'); await until(a, { screen: 'play', shift: 2 });

    await a.keyboard.down('KeyD'); await a.waitForTimeout(150); await a.keyboard.down('KeyA');
    await a.waitForFunction(() => gr.me.ix === -1);
    await a.keyboard.up('KeyA'); await a.waitForFunction(() => gr.me.ix === 1); await a.keyboard.up('KeyD');
    await a.waitForFunction(() => gr.me.ix === 0);

    // Mouse walking.
    await a.evaluate(() => { gr.me.x = 700; gr.me.y = 440; });
    await a.waitForTimeout(100);
    const s = await a.evaluate(() => gr.view.toScreen(900, 420));
    await a.mouse.move(s.x, s.y); await a.mouse.down();
    await a.waitForFunction(() => gr.me.x > 760); await a.mouse.up();

    await meet(a); await a.keyboard.down('KeyD'); await phase(a, 'draft'); await a.keyboard.up('KeyD');
    await a.waitForTimeout(350);
    await a.keyboard.press('Space'); // nothing picked: refused
    assert.equal(await a.evaluate(() => gr.me.phase), 'draft');
    await a.keyboard.press('KeyQ'); await phase(a, 'idle');
    await a.waitForTimeout(100); await meet(a);
    await a.keyboard.down('KeyD'); await phase(a, 'draft'); await a.keyboard.up('KeyD');
    await a.waitForTimeout(350);
    const need = await needed(a);
    for (const i of need) await a.keyboard.press(`Digit${i + 1}`);
    await a.keyboard.press('Space'); await phase(a, 'out');

    // Steer to the gate with real keys, following the route.
    const held = new Set();
    const steer = async target => {
      for (let i = 0; i < 400; i++) {
        const d = await a.evaluate(async () => {
          const A = await import('./js/arena.js'), g = gr.view.goal(); if (!g) return null;
          const n = A.route(gr.me.x, gr.me.y, g.x, g.y); return [n.x - gr.me.x, n.y - gr.me.y, gr.me.phase];
        });
        const want = new Set();
        if (d && d[2] === target) { if (d[0] > 12) want.add('KeyD'); if (d[0] < -12) want.add('KeyA'); if (d[1] > 12) want.add('KeyS'); if (d[1] < -12) want.add('KeyW'); }
        for (const k of [...held]) if (!want.has(k)) { await a.keyboard.up(k); held.delete(k); }
        for (const k of want) if (!held.has(k)) { await a.keyboard.down(k); held.add(k); }
        if (!d || d[2] !== target) return;
        await a.waitForTimeout(30);
      }
      throw new Error('steering timed out in ' + target);
    };
    await steer('out'); await phase(a, 'back');
    await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
    const t = await a.evaluate(() => gr.world.t); await a.waitForTimeout(250);
    assert.equal(await a.evaluate(() => gr.world.t), t);
    await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
    await steer('back'); await phase(a, 'work'); await steer('work');
    await until(a, { jobs: 1 });

    await a.evaluate(() => { gr.me.stats.jobs = 4; gr.end(true); });
    await until(a, { screen: 'results' });
    const score = await a.getAttribute('#results', 'data-score');
    assert.ok(+score > 0);
    if (local) {
      await a.click('#labs-results');
      await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
      await a.click('#labs-close');
    }
    await a.click('#again'); await until(a, { screen: 'play', score: 0, runs: 2 });
    await a.context().close();
  });

  await section('two profiles: shared plaza, movement, shared goal, VIP race, assist, leave and rejoin', async () => {
    const a = await open(desk), b = await open({ viewport: { width: 960, height: 600 } });
    await a.click('#rush'); await until(a, { net: 'open', valets: 4 });
    await b.click('#rush');
    await until(a, { net: 'live', peers: 1, valets: 2 }); await until(b, { net: 'live', peers: 1, valets: 2 });
    for (const p of [a, b]) await p.evaluate(() => { gr.world.features.foes = {}; });
    assert.notEqual(await a.evaluate(() => gr.me.slot), await b.evaluate(() => gr.me.slot));

    await a.evaluate(() => { gr.me.x = 1000; gr.me.y = 440; gr.me.score = 700; });
    await b.waitForFunction(() => { const p = [...gr.plaza.peers.values()][0]; return Math.abs(p.x - 1000) < 5 && p.score === 700; });

    // Assist: B's thief shows up for A, who dashes through it.
    await b.evaluate(() => { gr.world.stepBandit = f => { f.vx = f.vy = 0; }; const f = gr.world.addFoe('bandit', gr.me, { x: 1100, y: 440 }); f.mode = 'stalk'; window.thief = f; });
    await a.waitForFunction(() => gr.world.foes.some(f => f.proxy));
    await a.keyboard.down('KeyD'); await a.keyboard.press('Space'); await a.waitForTimeout(200); await a.keyboard.up('KeyD');
    await b.waitForFunction(() => ['ko', 'gone'].includes(window.thief.mode));
    assert.equal(await a.evaluate(() => gr.me.stats.assists), 1);
    await b.evaluate(() => { delete gr.world.stepBandit; });

    // A completed errand charges the shared goal on both screens.
    await b.evaluate(() => gr.plaza.op(gr.me, 1, 0, 0));
    await a.waitForFunction(() => gr.plaza.ref.meter >= 1);

    if (local || process.env.FULL) {
      await a.waitForFunction(() => gr.world.jobs.some(j => j.vip), null, { timeout: 40000 });
      await b.waitForFunction(() => gr.world.jobs.some(j => j.vip));
      for (const p of [a, b]) await p.evaluate(() => { const j = gr.world.jobs.find(j => j.vip); if (j) { gr.me.x = j.x; gr.me.y = j.y; } });
      await a.waitForFunction(() => gr.plaza.ref.vip?.by > 0);
      await a.waitForTimeout(600);
      const got = await Promise.all([a, b].map(p => p.evaluate(() => !!gr.me.job?.vip)));
      assert.equal(got.filter(Boolean).length, 1, 'exactly one VIP winner');
    }

    await b.click('#pause'); await b.click('#quit');
    await until(a, { peers: 0 });
    await until(a, { net: 'open', valets: 4 });
    await b.click('#rush');
    await until(a, { net: 'live', peers: 1 }); await until(b, { net: 'live', peers: 1 });
    await a.evaluate(() => gr.end()); await until(a, { screen: 'results' });
    assert.equal(await a.locator('#r-board li').count(), 2);
    await a.context().close(); await b.context().close();
  });

  await section('capture hook is deterministic and silent on the network', async () => {
    const ctx = await browser.newContext(desk), f = await ctx.newPage(), net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    f.on('pageerror', e => errors.push(e.message));
    await f.goto(url + '?trailer=1'); await f.waitForFunction(() => !!window.__TRAILER__);
    const take = () => f.evaluate(() => {
      const t = window.__TRAILER__, out = [];
      t.setup({ seed: 5, at: 6 }); for (let i = 0; i < 20; i++) t.step(1 / 30);
      out.push(t.state(), t.cues().length);
      t.setup({ shift: 3, seed: 2 }); t.until('code'); for (let i = 0; i < 10; i++) t.step();
      out.push(t.state());
      return out;
    });
    assert.deepEqual(await take(), await take());
    assert.deepEqual(net, []);
    await ctx.close();
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
