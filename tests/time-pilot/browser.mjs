// Real input, two profiles, leaderboard, offline and capture checks.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TIMEPILOT_URL ?? 'http://localhost:8766/games/time-pilot/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { query = '', offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await p.waitForSelector('body[data-ready=true]');
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const until = (p, k, v, timeout) => p.waitForFunction(([k, v]) => document.body.dataset[k] === String(v), [k, v], { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const facing = (p, deg) => p.waitForFunction(d => Math.abs(((+document.body.dataset.heading - d + 540) % 360) - 180) < 4, deg);
const god = p => peek(p, () => { window.__timePilot.game.opts.god = true; });
const grant = (p, pts) => peek(p, pts => { const g = window.__timePilot.game; g.world.award(g.me, pts); }, pts);
const die = p => peek(p, () => { const g = window.__timePilot.game; g.opts.god = false; g.lives = 1; g.p.shield = 0; g.damage('missile', g.p); });

try {
  // ---- desktop keyboard, mouse, settings, leaderboard
  const a = await open();
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#open-settings');
  await a.fill('#o-shake', '0');
  await a.click('#binds button:nth-child(6)');
  await a.keyboard.press('KeyL');
  assert.match(await a.textContent('#binds'), /RollL/);
  await a.keyboard.press('Escape');
  await a.click('#solo');
  await until(a, 'screen', 'play');
  assert.equal(await peek(a, () => window.__timePilot.view.opts.shake), 0);
  await god(a);
  await a.keyboard.down('KeyS'); await facing(a, 90); await a.keyboard.up('KeyS');
  await a.keyboard.down('ArrowLeft'); await facing(a, 180); await a.keyboard.up('ArrowLeft');
  await a.keyboard.down('Space');
  await a.waitForFunction(() => +document.body.dataset.shots >= 3);
  await a.keyboard.up('Space');
  await a.keyboard.press('KeyL');
  await a.waitForFunction(() => window.__timePilot.game.p.rollCd > 0);
  await a.mouse.move(640, 100); await a.mouse.down(); await facing(a, -90); await a.mouse.up();
  await a.keyboard.press('Escape'); await until(a, 'screen', 'paused');
  const frozen = await peek(a, () => window.__timePilot.game.time);
  await a.waitForTimeout(300);
  assert.equal(await peek(a, () => window.__timePilot.game.time), frozen);
  await a.keyboard.press('Escape'); await until(a, 'screen', 'play');
  await a.keyboard.press('KeyM');
  assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'true');
  await a.keyboard.press('KeyM');
  await grant(a, 12000);
  await until(a, 'lives', 4);
  // clear 1910 through the real mothership path
  await peek(a, () => { const g = window.__timePilot.game, w = g.world; w.spawnBoss(); w.hit(g.me, 0, 9999); w.phaseT = 99; });
  await until(a, 'phase', 'warp');
  await peek(a, () => { window.__timePilot.game.world.phaseT = 99; });
  await until(a, 'era', 1940);
  await die(a);
  await until(a, 'screen', 'over');
  assert.match(await a.textContent('#over-kicker'), /missile/);
  const final = +(await a.getAttribute('#final', 'data-v'));
  assert.ok(final >= 17000);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.waitForTimeout(600);
  await a.click('#again'); await until(a, 'screen', 'play'); await until(a, 'score', 0); await until(a, 'era', 1910);
  await a.click('#pause'); await a.click('#quit'); await a.click('#to-title');
  await until(a, 'screen', 'title');
  await a.reload(); await a.waitForSelector('body[data-ready=true]');
  assert.match(await a.textContent('#record'), /Best/);
  await a.click('#timeline li:nth-child(2) button');
  assert.match(await a.textContent('#solo'), /1940/);
  await a.click('#solo'); await until(a, 'era', 1940);
  await a.context().close();
  console.log('desktop: keys, remap, mouse, pause, warp, record, leaderboard, practice OK');

  // ---- touch
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  await m.tap('#open-help');
  await m.waitForSelector('#help[open]');
  await touch('touchStart', [195, 600]);
  for (let y = 590; y > 300; y -= 20) await touch('touchMove', [195, y]);
  await touch('touchEnd');
  await m.waitForFunction(() => document.querySelector('#help .scroll').scrollTop > 50);
  await m.tap('#help [data-close]');
  await m.tap('#play');
  await until(m, 'screen', 'play');
  await god(m);
  assert.ok(await m.isVisible('#btn-roll'));
  assert.ok(!(await m.isVisible('#btn-fire')));
  await m.waitForFunction(() => +document.body.dataset.shots > 2); // autofire
  await touch('touchStart', [100, 600]);
  await touch('touchMove', [100, 620]); await touch('touchMove', [100, 650]);
  await facing(m, 90);
  const rb = await m.locator('#btn-roll').boundingBox();
  const roll = [rb.x + rb.width / 2, rb.y + rb.height / 2, 1];
  await touch('touchStart', [100, 650], roll);
  await m.waitForFunction(() => window.__timePilot.game.p.rollCd > 0);
  await touch('touchMove', [60, 600], roll); await touch('touchEnd', roll); await touch('touchMove', [30, 594]);
  await m.waitForFunction(() => Math.abs(+document.body.dataset.heading) > 150);
  await touch('touchCancel');
  assert.equal(await m.evaluate(() => document.getElementById('stick').classList.contains('on')), false);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  await m.tap('#pause'); await until(m, 'screen', 'paused');
  await m.tap('#pause-settings');
  await m.selectOption('#o-autofire', 'off');
  await m.tap('#settings [data-close]');
  await m.tap('#resume'); await until(m, 'screen', 'play');
  const fb = await m.locator('#btn-fire').boundingBox();
  const before = +(await data(m, 'shots'));
  await touch('touchStart', [100, 500]);
  await touch('touchStart', [100, 500], [fb.x + 40, fb.y + 40, 1]);
  await touch('touchMove', [100, 450], [fb.x + 40, fb.y + 40, 1]);
  await facing(m, -90);
  await m.waitForFunction(n => +document.body.dataset.shots > n + 2, before);
  await touch('touchEnd');
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForFunction(() => document.getElementById('sky').width > document.getElementById('sky').height);
  await m.tap('#pause'); await m.tap('#quit'); await until(m, 'screen', 'over');
  await m.context().close();
  console.log('touch: scroll, autofire, steer+roll, steer+fire, cancel, rotate, offline OK');

  // ---- two profiles
  const p1 = await open(), p2 = await open();
  await p1.click('#play'); await until(p1, 'live', true); await god(p1);
  assert.equal(await data(p1, 'coop'), 'false');
  await p2.click('#play');
  await until(p1, 'coop', true); await until(p2, 'coop', true);
  await until(p1, 'peers', 1); await until(p2, 'peers', 1); await god(p2);
  // p2's movement shows up on p1
  await p2.keyboard.down('KeyW'); await facing(p2, -90);
  await p1.waitForFunction(() => { const q = [...window.__timePilot.game.peers.values()][0]; return q && Math.abs(q.a + Math.PI / 2) < 0.2; });
  await p2.keyboard.up('KeyW');
  // a kill by p1 advances the shared wave for p2
  await p1.waitForFunction(() => window.__timePilot.game.world.enemies.some(e => e.k === 0 && !e.hidden));
  await peek(p1, () => { const g = window.__timePilot.game; g.world.hit(g.me, g.world.enemies.find(e => e.k === 0 && !e.hidden).id, 1); });
  await until(p2, 'wave', 1); await until(p1, 'kills', 1);
  await p2.waitForFunction(() => document.getElementById('roster').textContent.includes('100'));
  // p2 bails out, p1 catches them
  await peek(p2, () => { const g = window.__timePilot.game; g.damage('bullet', g.p); });
  await p1.waitForFunction(() => { const g = window.__timePilot.game, c = g.world.chutes.find(c => c.owner); if (c) { g.p.x = c.x; g.p.y = c.y; } return g.stats.saves === 1; });
  await until(p2, 'alive', true);
  // p2 leaves; p1 carries on alone with the score kept
  await p2.context().close();
  await until(p1, 'coop', false);
  assert.ok(+(await data(p1, 'score')) >= 2100);
  await p1.context().close();
  console.log('squadron: join, movement, shared kill, rescue, leave OK');

  // ---- text entry in the shared panel on touch
  const t = await open(phone);
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await t.context().close();

  // ---- deterministic capture, no network
  const f = await open({ viewport: { width: 960, height: 540 } }, { query: '?trailer=1' });
  const net = [];
  f.on('request', r => { if (/sdk|realtime/.test(r.url())) net.push(r.url()); });
  await f.reload(); await f.waitForFunction(() => window.__TRAILER__);
  const shoot = () => f.evaluate(() => {
    const T = window.__TRAILER__;
    T.reset({ era: 3, seed: 4, wingmen: 2 }); T.squad(400); T.step(1 / 60, 90);
    return { s: T.state(), img: document.getElementById('sky').toDataURL().slice(-2000) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(Math.abs(one.s.time - 1.5) < 1e-6); assert.equal(one.s.wingmen, 2);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
