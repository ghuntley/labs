// Real keyboard, mouse and multi-touch input, two live profiles, the
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.UNDERFOOT_URL ?? 'http://localhost:8766/games/cockroach-sim/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.CHROME_ARGS?.split(' ').filter(Boolean) ?? [])] });
const errors = [];
const desk = { viewport: { width: 1100, height: 680 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { query = '?q=lite', offline = false } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (query.includes('trailer')) await p.waitForFunction(() => window.__TRAILER__); else await until(p, 'ready', true);
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const until = (p, k, v, timeout = 30000) => p.waitForFunction(([k, v]) => document.body.dataset[k] === String(v), [k, v], { timeout });
const G = (p, fn, arg) => p.evaluate(`(${fn})(window.__underfoot.game, ${JSON.stringify(arg ?? null)}, window.__underfoot)`);
const wait = (p, fn, arg) => p.waitForFunction(`(${fn})(window.__underfoot.game, ${JSON.stringify(arg ?? null)}, window.__underfoot)`, null, { timeout: 30000 });
const safe = p => G(p, g => { g.opts.god = true; });
const pos = p => G(p, g => ({ x: g.p.x, y: g.p.y, z: g.p.z }));
const warp = (p, x, z, y = 0) => G(p, (g, [x, y, z]) => { g.p.reset(x, y, z, g.p.yaw); }, [x, y, z]);
const toCrumb = p => G(p, g => { const k = g.colony.crumbs.find(k => k.wait <= 0 && g.L.spots[k.spot].y === 0), s = g.L.spots[k.spot]; g.p.reset(s.x, s.y, s.z, 0); });
const section = async (name, fn) => { if (only && only !== name) return; await fn(); console.log(name, 'OK'); };

try {
  await section('desktop', async () => {
    const a = await open();
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#open-settings'); await a.fill('#o-shake', '0');
    await a.click('#binds button:nth-child(7)'); await a.keyboard.press('KeyG');
    assert.match(await a.textContent('#binds'), /hissG/);
    await a.keyboard.press('Escape');
    await a.click('#solo'); await until(a, 'screen', 'play'); await safe(a);
    assert.equal(await G(a, (g, _, u) => u.view.opts.shake), 0);
    const p0 = await pos(a);
    await a.keyboard.down('KeyW'); await wait(a, (g, z) => g.p.z < z - 25, p0.z); await a.keyboard.up('KeyW');
    await wait(a, () => +document.body.dataset.carry > 0);
    await a.keyboard.down('Space'); await wait(a, g => g.p.gliding); await a.keyboard.up('Space');
    await a.keyboard.press('ShiftLeft'); await wait(a, g => g.p.sinceDash < 5);
    await warp(a, 10, 30); await a.keyboard.press('KeyG'); await wait(a, g => g.p.hissCd > 0);
    // mouse orbit and camera toggle
    const yaw = await G(a, (g, _, u) => u.view.cam.yaw);
    await a.mouse.move(500, 300); await a.mouse.down(); await a.mouse.move(650, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, (g, y, u) => Math.abs(u.view.cam.yaw - y) > 0.3, yaw);
    await a.keyboard.press('KeyC'); assert.equal(await G(a, (g, _, u) => u.view.cam.mode), 1); await a.keyboard.press('KeyC');
    // grab and haul
    await G(a, g => { const f = g.colony.feasts.find(f => f.on); g.p.reset(f.x + 3, f.y, f.z, 0); });
    await a.waitForSelector('#prompt:has-text("Grab")'); await a.keyboard.press('KeyG'); await wait(a, g => g.self.haul >= 0);
    await a.keyboard.press('KeyG'); await wait(a, g => g.self.haul < 0);
    // bank
    await warp(a, 0, 84); await wait(a, g => g.stats.banked > 0);
    // pause freezes
    await a.keyboard.press('Escape'); await until(a, 'screen', 'paused');
    const t = await G(a, g => g.time); await a.waitForTimeout(400); assert.equal(await G(a, g => g.time), t);
    await a.click('#resume'); await until(a, 'screen', 'play');
    await a.keyboard.press('KeyM'); assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'true'); await a.keyboard.press('KeyM');
    // migrate and molt
    await G(a, g => g.colony.feed(g.self, g.colony.goal)); await until(a, 'phase', 'migrate');
    await warp(a, 0, -94); await until(a, 'screen', 'molt');
    const id = await a.getAttribute('#choices button:nth-child(2)', 'data-molt');
    await a.click('#choices button:nth-child(2)'); await until(a, 'stage', 1); await until(a, 'screen', 'play');
    assert.ok(await G(a, (g, id) => g.p.has(id), id));
    // lose
    await warp(a, 0, 20);
    await G(a, g => { g.opts.god = false; g.botSaves = 9; g.p.grit = 0; g.hurt(g.p, 9, 'shoe', null, true); });
    await until(a, 'screen', 'over'); assert.match(await a.textContent('#over-kicker'), /Trodden/);
    assert.ok(+(await a.getAttribute('#final', 'data-v')) > 1000);
    await a.click('#labs-results'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.waitForTimeout(700); await a.click('#again'); await until(a, 'screen', 'play'); await until(a, 'stage', 0); await until(a, 'score', 0);
    await a.click('#pause'); await a.click('#quit'); await until(a, 'result', 'quit'); await a.click('#to-title'); await until(a, 'screen', 'title');
    await a.reload(); await until(a, 'ready', true);
    assert.match(await a.textContent('#record'), /Best/);
    await a.click('#route li:nth-child(2) button'); assert.match(await a.textContent('#solo'), /Sunset Avenue/);
    await a.waitForTimeout(1500); await a.click('#solo'); await until(a, 'stage', 1);
    await a.context().close();
  });

  await section('touch', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#open-help'); await m.waitForSelector('#help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 300; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await m.waitForFunction(() => document.querySelector('#help .scroll').scrollTop > 50);
    await m.waitForTimeout(1200); // let the fling settle
    await m.tap('#help [data-close]');
    await m.tap('#play'); await until(m, 'screen', 'play'); await safe(m);
    assert.ok(await m.isVisible('#t-leap'));
    const p0 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 640]);
    await wait(m, (g, z) => g.p.z < z - 10, p0.z);
    // second thumb leaps while the first keeps steering
    const leap = await mid('#t-leap');
    await touch('touchStart', [90, 640], leap); await wait(m, g => g.p.gliding && g.p.speed > 5);
    await touch('touchEnd', leap);
    await wait(m, (g, _, u) => !u.input.isHeld('leap') && !!u.input.stick);
    const dash = await mid('#t-dash');
    await touch('touchStart', [90, 640], dash); await wait(m, g => g.p.sinceDash < 5);
    await touch('touchEnd');
    await wait(m, (g, _, u) => !u.input.stick && !u.input.held.size);
    // look drag, then cancel
    const yaw = await G(m, (g, _, u) => u.view.cam.yaw);
    await touch('touchStart', [300, 400]); await touch('touchMove', [260, 400]); await touch('touchMove', [220, 400]);
    await wait(m, (g, y, u) => Math.abs(u.view.cam.yaw - y) > 0.2, yaw);
    await touch('touchCancel'); await wait(m, (g, _, u) => !u.input.drag);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);
    await until(m, 'live', false);
    await m.waitForFunction(() => document.getElementById('net').dataset.s === 'offline');
    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForFunction(() => { const c = document.getElementById('view'); return c.width > c.height; });
    await m.tap('#pause'); await until(m, 'screen', 'paused');
    await m.tap('#pause-settings'); await m.tap('#o-hints'); await m.tap('#settings [data-close]');
    await m.tap('#resume'); await until(m, 'screen', 'play');
    await m.tap('#pause'); await m.tap('#quit'); await until(m, 'screen', 'over');
    await m.context().close();
  });

  await section('live', async () => {
    const a = await open(), b = await open(phone);
    await a.click('#play'); await until(a, 'live', true); await safe(a);
    assert.equal(await data(a, 'coop'), 'false');
    await b.tap('#play'); await until(a, 'coop', true); await until(b, 'coop', true); await safe(b);
    await wait(a, g => g.peers.size === 1); await wait(b, g => g.peers.size === 1);
    // movement is shared
    await warp(b, 12, 40); await wait(a, g => { const q = [...g.peers.values()][0]; return Math.hypot(q.x - 12, q.z - 40) < 2; });
    // food banked by one fills the larder for both
    await toCrumb(a); await wait(a, g => g.self.carry > 0); await a.waitForTimeout(500);
    await warp(a, 0, 84); await wait(b, g => g.colony.stock > 0);
    // haul together
    const f = await G(a, g => { const f = g.colony.feasts.find(f => f.on); return [f.x, f.z, f.i]; });
    await warp(a, f[0] + 3, f[1]); await warp(b, f[0] - 3, f[1]); await a.waitForTimeout(600);
    await a.keyboard.press('KeyE'); await wait(b, (g, i) => g.colony.feasts[i].haulers.length === 1, f[2]);
    await b.tap('#t-act'); await wait(a, (g, i) => g.colony.feasts[i].haulers.length === 2, f[2]);
    // rescue
    await G(b, g => { g.opts.god = false; g.hurt(g.p, 9, 'toad', null, true); });
    await wait(a, g => [...g.peers.values()][0].down);
    const q = await pos(b); await a.keyboard.press('KeyE'); await warp(a, q.x + 2, q.z);
    await wait(b, g => !g.p.down); await wait(a, g => g.stats.revives === 1);
    // leaving hands play back to the local colony
    await b.tap('#pause'); await until(a, 'coop', false);
    assert.ok(+(await data(a, 'score')) >= 200);
    assert.ok(await G(a, g => g.bots.length > 0 && g.colony.stock > 0));
    await b.tap('#resume'); await until(a, 'coop', true); await until(b, 'coop', true);
    await a.context().close(); await b.context().close();
  });

  await section('entry', async () => {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc');
    assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
  });

  await section('capture', async () => {
    const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=lite' });
    const net = []; f.on('request', r => { if (/sdk|realtime/.test(r.url())) net.push(r.url()); });
    await f.reload(); await f.waitForFunction(() => window.__TRAILER__);
    for (const stage of [0, 1, 2, 3]) {
      const shoot = () => f.evaluate(stage => { const A = window.__TRAILER__; A.reset({ stage, seed: 4, t: 7 }); A.slam(5, -10, 0.5); for (let i = 0; i < 40; i++) A.step(1 / 30, { render: i === 39 }); return { s: A.state(), e: A.events().map(e => e.type) }; }, stage);
      const one = await shoot(); assert.deepEqual(one, await shoot()); assert.ok(one.e.includes('impact'));
    }
    assert.deepEqual(net, []);
    await f.context().close();
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
