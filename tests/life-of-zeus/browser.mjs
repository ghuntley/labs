// Real touch, keyboard, saving, two independent profiles, score publication,
// offline play and deterministic capture. Run against an empty serve-realtime.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ZEUS_URL ?? 'http://localhost:8766/games/life-of-zeus/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, query = '?debug' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + query);
  await p.waitForSelector('body[data-screen=title]');
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const touch = (s, type, pts = []) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const settle = p => p.waitForTimeout(550); // result screens ignore stray input briefly

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const tapXY = async (x, y, ms = 60) => { await touch(cdp, 'touchStart', [[x, y, 9]]); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd'); };
  const tapAt = async (sel, ms) => tapXY(...await mid(m, sel), ms);

  await m.tap('#help');
  await m.waitForFunction(() => window.sounds > 0);
  await m.waitForTimeout(400);
  const [sx, sy] = await mid(m, '#helpMenu .scroll');
  await touch(cdp, 'touchStart', [[sx, sy + 150]]);
  for (let i = 1; i <= 15; i++) await touch(cdp, 'touchMove', [[sx, sy + 150 - i * 20]]);
  await touch(cdp, 'touchEnd');
  await m.waitForFunction(() => document.querySelector('#helpMenu .scroll').scrollTop > 50);
  await m.tap('#helpMenu [data-close]');
  await m.tap('#mute'); assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true'); await m.tap('#mute');

  await m.tap('#wardrobe');
  await m.locator('#gods button:nth-child(2)').scrollIntoViewIfNeeded();
  await m.tap('#gods button:nth-child(2)');
  assert.equal(await m.getAttribute('#gods button:nth-child(2)', 'aria-pressed'), 'true');
  await m.tap('#wardrobeMenu [data-close]');

  await m.tap('#play'); await until(m, { screen: 'card', ch: 1 });
  await m.tap('#go'); await until(m, { screen: 'play', phase: 'spark' });
  // three taps anywhere kindle the spark
  for (let i = 0; i < 20 && (await ds(m)).phase === 'spark'; i++) { await tapXY(195, 300); await m.waitForTimeout(400); }
  await until(m, { phase: 'swap', form: 'baby' });
  await m.waitForSelector('.act[data-act=jump]:not(.gone)');
  const right = await mid(m, '.padbtn[data-dir="1"]'), left = await mid(m, '.padbtn[data-dir="-1"]'), jump = await mid(m, '.act[data-act=jump]');
  const x0 = +(await ds(m)).x;
  // walk right and jump with the other thumb at the same time
  await touch(cdp, 'touchStart', [[...right, 1]]);
  await m.waitForFunction(x0 => zeus.me.x > x0 + 40, x0);
  await touch(cdp, 'touchStart', [[...right, 1], [...jump, 2]]);
  await m.waitForFunction(() => !zeus.me.ground && zeus.me.in.jump && zeus.me.in.x === 1);
  // roll the thumb across to the left without lifting
  await touch(cdp, 'touchMove', [[...left, 1], [...jump, 2]]);
  await m.waitForFunction(() => zeus.me.in.x === -1);
  await touch(cdp, 'touchCancel');
  await m.waitForFunction(() => zeus.me.in.x === 0 && !zeus.me.in.jump);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  await tapAt('.act[data-act=strike]'); await m.waitForFunction(() => zeus.me.stats.strikes > 0);
  await tapAt('.act[data-act=dash]'); await m.waitForFunction(() => zeus.me.sinceDash < 1);

  await m.evaluate(() => { zeus.me.score = 1234; zeus.win(); });
  await until(m, { screen: 'boon', reached: 1 }); await settle(m);
  await m.tap('#choices button'); await until(m, { screen: 'card', ch: 2, boons: 1 });
  // the run survives a reload
  await m.reload(); await until(m, { screen: 'title' });
  await m.tap('#resumeRun'); await until(m, { screen: 'card', ch: 2, boons: 1 });
  await m.tap('#go'); await until(m, { screen: 'play' });
  await m.evaluate(() => zeus.lose()); await until(m, { screen: 'over' }); await settle(m);
  await m.tap('#retry'); await until(m, { screen: 'play', ch: 2 }); assert.ok(await m.evaluate(() => zeus.me.hp === zeus.me.maxHp));
  await m.tap('#pause'); await until(m, { screen: 'paused' });
  await m.tap('#resume'); await until(m, { screen: 'play' });
  await m.evaluate(() => zeus.lose()); await until(m, { screen: 'over' }); await settle(m);
  await m.tap('#overQuit'); await until(m, { screen: 'title' });
  await m.tap('#chapters'); await m.tap('#chapterList li:nth-child(2) button'); await until(m, { screen: 'card', ch: 2 });
  await m.evaluate(() => zeus.start(5, 7)); await m.evaluate(() => zeus.win());
  await until(m, { screen: 'ending', lives: 1 }); await settle(m);
  await m.tap('#endCoop'); await until(m, { mode: 'coop', net: 'offline', gods: 4, screen: 'play' });
  assert.equal(await m.evaluate(() => zeus.me.gi), 1);
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForTimeout(300);
  await tapAt('.act[data-act=strike]'); await m.waitForFunction(() => zeus.me.stats.strikes > 0);
  await m.tap('#pause'); await m.tap('#quit'); await until(m, { screen: 'title' });
  await m.context().close();
  console.log('Phone offline: audio, scrolling, wardrobe, two-thumb touch, cancel, epithet, resume, retry, chapter select, allied gods OK');

  // ---------- desktop keyboard and leaderboard ----------
  const a = await open(desk), b = await open(phone);
  await a.click('#labs-open'); await a.check('#labs-publish'); await a.waitForTimeout(500); await a.click('#labs-close');
  await b.tap('#labs-open'); await b.tap('#labs-progress'); await b.tap('#labs-devices summary');
  await b.tap('#labs-code'); await b.keyboard.type('olympus');
  assert.equal(await b.inputValue('#labs-code'), 'olympus');
  assert.ok(await b.evaluate(() => parseFloat(getComputedStyle(document.getElementById('labs-code')).fontSize) >= 16));
  await b.fill('#labs-code', ''); await b.tap('#labs-close');
  await a.click('#settings');
  await a.click('#binds button:nth-child(5)'); await a.keyboard.press('KeyG');
  assert.equal(await a.evaluate(() => zeus.prefs.keys.strike), 'KeyG');
  await a.click('#resetKeys'); await a.click('#settingsMenu [data-close]');

  await a.click('#play'); await until(a, { screen: 'card' });
  await a.waitForTimeout(400); await a.keyboard.press('Enter'); await until(a, { screen: 'play', phase: 'spark' });
  for (let i = 0; i < 20 && (await ds(a)).phase === 'spark'; i++) { await a.keyboard.press('Space'); await a.waitForTimeout(400); }
  await until(a, { phase: 'swap' });
  const ax = await a.evaluate(() => zeus.me.x);
  await a.keyboard.down('KeyD'); await a.waitForFunction(ax => zeus.me.x > ax + 40, ax); await a.keyboard.down('KeyA');
  await a.waitForFunction(() => zeus.me.in.x === -1); // newest direction wins
  await a.keyboard.up('KeyA'); await a.waitForFunction(() => zeus.me.in.x === 1); await a.keyboard.up('KeyD');
  await a.mouse.click(640, 400); await a.waitForFunction(() => zeus.me.stats.strikes > 0);
  await a.evaluate(() => zeus.auto(true));
  await a.waitForFunction(() => zeus.world.vars.dodges >= 1);
  await a.evaluate(() => zeus.auto(false));
  await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
  const frozen = await a.evaluate(() => zeus.world.t); await a.waitForTimeout(300);
  assert.equal(await a.evaluate(() => zeus.world.t), frozen);
  await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
  for (let c = 1; c <= 6; c++) {
    await a.evaluate(() => zeus.win());
    if (c < 6) { await until(a, { screen: 'boon' }); await settle(a); await a.keyboard.press('Digit2'); await until(a, { screen: 'card', ch: c + 1 }); await a.click('#go'); await until(a, { screen: 'play' }); }
  }
  await until(a, { screen: 'ending', lives: 1 }); await settle(a);
  const score = (await ds(a)).best;
  assert.ok(+score > 0);
  await a.click('#labs-results');
  await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
  await a.click('#labs-close');
  await a.click('#again'); await until(a, { screen: 'card', ch: 1 });
  assert.ok(await a.evaluate(() => zeus.world.vars.hpK > 1 && !zeus.run.ranked));
  await a.click('#go'); await a.keyboard.press('Escape'); await a.click('#quit'); await until(a, { screen: 'title' });
  console.log('Desktop: rebinding, keyboard, mouse, pause, six chapters, ending, retelling and opt-in score publication OK');

  // ---------- two profiles ----------
  await a.click('#coop'); await until(a, { net: 'open', gods: 4, shared: 0 });
  await b.tap('#coop');
  await until(a, { net: 'live', peers: 1, gods: 2, shared: 1 }); await until(b, { net: 'live', peers: 1, gods: 2, shared: 1 });
  assert.equal(await a.evaluate(() => zeus.session.ref.round), await b.evaluate(() => zeus.session.ref.round));
  await b.waitForFunction(() => [...zeus.session.dir.peers.values()][0]?.gi !== zeus.me.gi);
  await a.waitForFunction(() => [...zeus.session.dir.peers.values()][0]?.gi !== zeus.me.gi);
  await a.waitForFunction(() => zeus.session.dir.live);
  await a.evaluate(() => { zeus.me.x = 1300; });
  await b.waitForFunction(() => { const p = [...zeus.session.dir.peers.values()][0]; return p && Math.abs(p.x - 1300) < 40; });
  // A's bolts fly on B's screen
  await b.evaluate(() => { const d = zeus.session.dir, f = d.peerShot.bind(d); d.peerShot = (...x) => { window.sawShot = true; return f(...x); }; });
  await a.keyboard.down('KeyJ'); await b.waitForFunction(() => window.sawShot); await a.keyboard.up('KeyJ');
  // both strike the same foe for real
  await a.waitForFunction(() => zeus.session.ref.foes.length > 0);
  await b.waitForFunction(() => zeus.session.ref.foes.length > 0);
  for (const p of [a, b]) await p.evaluate(() => { zeus.world.god = true; zeus.auto(true); });
  await a.waitForFunction(() => zeus.session.ref.rows.every(r => r.s > 0) && zeus.session.ref.rows.some(r => r.k > 0), null, { timeout: 40000 });
  await a.waitForFunction(() => [...zeus.session.dir.peers.values()][0].score > 0);
  for (const p of [a, b]) await p.evaluate(() => zeus.auto(false));
  // B falls and A raises them
  await b.evaluate(() => { zeus.me.x = 400; zeus.world.fell(zeus.me, 'shade'); });
  await a.waitForFunction(() => [...zeus.session.dir.peers.values()][0].down);
  await a.evaluate(() => { zeus.me.x = 450; });
  await b.waitForFunction(() => !zeus.me.down && zeus.me.hp > 0, null, { timeout: 7000 });
  await b.tap('#pause'); await b.tap('#quit'); await until(a, { peers: 0, net: 'open' });
  await b.tap('#coop'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
  await a.context().close(); await b.context().close();
  console.log('Two profiles: shared battle, mirrored movement and bolts, shared kills, revive, leave and rejoin OK');

  // ---------- capture ----------
  const f = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1'); await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, ch: 3, at: 5 }); const s = t.step(1 / 60, 90); t.coop({ seed: 3, at: 6 }); return [s, t.step(1 / 60, 60), t.events().length]; });
  assert.deepEqual(await take(), await take());
  assert.deepEqual(net, []);
  // every phase draws, including the shattered ending
  await f.evaluate(() => {
    const t = window.__TRAILER__;
    t.SCRIPTS.forEach((S, ch) => S.phases.forEach((P, phase) => { t.reset({ ch, phase, at: 1.5 }); t.step(1 / 60, 10); }));
    t.reset({ ch: 5, phase: 'theend', at: 3.6 }); t.until('shatterEnd', 10); t.step(1 / 60, 20); t.step(1 / 60, 110);
  });
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
