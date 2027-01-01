// Real touch, keyboard, saving, two independent profiles, score publication,
// offline play and deterministic capture. Run against an empty serve-realtime.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.PET_URL ?? 'http://localhost:8766/games/you-are-the-pet/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, query = '?debug' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(20000);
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
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const tapAt = async (sel, ms = 60) => { const [x, y] = await mid(m, sel); await touch(cdp, 'touchStart', [[x, y, 9]]); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd'); };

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

  await m.tap('#closet'); await m.tap('#skins button:nth-child(2)');
  assert.equal(await m.getAttribute('#skins button:nth-child(2)', 'aria-pressed'), 'true');
  await m.tap('#closetMenu [data-close]');

  await m.tap('#play'); await until(m, { screen: 'card' });
  await m.tap('#go'); await until(m, { screen: 'play', lesson: 'move', w: 540 });
  const right = await mid(m, '.padbtn[data-dir="1"]'), left = await mid(m, '.padbtn[data-dir="-1"]'), jump = await mid(m, '.act[data-act=jump]');
  const x0 = +(await ds(m)).x;
  // walk right and jump with the other thumb at the same time
  await touch(cdp, 'touchStart', [[...right, 1]]);
  await m.waitForTimeout(250);
  await touch(cdp, 'touchStart', [[...right, 1], [...jump, 2]]);
  await m.waitForFunction(x0 => pet.me.x > x0 + 60 && !pet.me.ground && pet.me.in.jump && pet.me.in.x === 1, x0);
  // roll the thumb across to the left without lifting
  await touch(cdp, 'touchMove', [[...left, 1], [...jump, 2]]);
  await m.waitForFunction(() => pet.me.in.x === -1);
  await touch(cdp, 'touchCancel');
  await m.waitForFunction(() => pet.me.in.x === 0 && !pet.me.in.jump);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  await m.evaluate(() => { if (pet.world.script.id === 'move') pet.world.script.moved = 999; });
  await until(m, { lesson: 'beep' });
  await tapAt('.act[data-act=beep]'); await m.waitForTimeout(450); await tapAt('.act[data-act=beep]');
  await until(m, { lesson: 'steer', owner: 'choose' });
  await m.tap('#skipLesson'); await until(m, { lesson: '' });

  await m.evaluate(() => { pet.me.score = 1234; pet.end(true); });
  await until(m, { screen: 'evolve' });
  await m.tap('#choices button'); await until(m, { screen: 'card', day: 2, muts: 1 });
  // the run survives a reload
  await m.reload(); await until(m, { screen: 'title' });
  await m.tap('#resumeRun'); await until(m, { screen: 'card', day: 2, muts: 1 });
  await m.tap('#go'); await until(m, { screen: 'play' });
  await m.evaluate(() => pet.end(false)); await until(m, { screen: 'over' });
  await m.tap('#retry'); await until(m, { screen: 'play', day: 2 });
  await m.tap('#pause'); await until(m, { screen: 'paused' });
  await m.tap('#resume'); await until(m, { screen: 'play' });
  await m.evaluate(() => pet.end(false)); await until(m, { screen: 'over' });
  await m.tap('#giveUp'); await until(m, { screen: 'ending', runs: 1 });
  assert.ok(+(await ds(m)).best >= 1234);
  await m.tap('#endParty'); await until(m, { mode: 'party', net: 'offline', pets: 4, screen: 'play' });
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForTimeout(300);
  await tapAt('.act[data-act=kick]');
  await m.tap('#pause'); await m.tap('#quit'); await until(m, { screen: 'title' });
  await m.context().close();
  console.log('Phone offline: audio, scrolling, closet, two-thumb touch, cancel, lesson, mutation, resume, retry, bot roommates OK');

  // ---------- desktop keyboard and leaderboard ----------
  const a = await open(desk), b = await open(phone);
  await a.click('#labs-open'); await a.check('#labs-publish'); await a.waitForTimeout(500); await a.click('#labs-close');
  await a.click('#settings');
  await a.click('#binds button:nth-child(4)'); await a.keyboard.press('KeyQ');
  assert.equal(await a.evaluate(() => pet.prefs.keys.beep), 'KeyQ');
  await a.click('#resetKeys'); await a.click('#settingsMenu [data-close]');

  await a.click('#play'); await until(a, { screen: 'card' });
  await a.waitForTimeout(400); await a.keyboard.press('Enter'); await until(a, { screen: 'play', w: 960 });
  const ax = await a.evaluate(() => pet.me.x);
  await a.keyboard.down('KeyD'); await a.waitForTimeout(300); await a.keyboard.down('KeyA');
  await a.waitForFunction(() => pet.me.in.x === -1); // newest direction wins
  await a.keyboard.up('KeyA'); await a.waitForFunction(() => pet.me.in.x === 1); await a.keyboard.up('KeyD');
  await a.keyboard.down('KeyD'); await a.waitForTimeout(300); await a.keyboard.up('KeyD');
  assert.ok(await a.evaluate(ax => pet.me.x !== ax, ax));
  await until(a, { lesson: 'beep' });
  await a.keyboard.press('KeyE'); await a.waitForTimeout(450); await a.keyboard.press('KeyE');
  await until(a, { owner: 'choose' });
  await a.evaluate(() => pet.auto(true));
  await a.waitForFunction(() => pet.me.stats.trained >= 1 && pet.me.stats.eaten >= 1);
  await a.evaluate(() => pet.auto(false));
  await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
  const frozen = await a.evaluate(() => pet.world.t); await a.waitForTimeout(300);
  assert.equal(await a.evaluate(() => pet.world.t), frozen);
  await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
  for (let d = 1; d <= 5; d++) {
    await a.evaluate(() => pet.end(true));
    if (d < 5) { await until(a, { screen: 'evolve' }); await a.keyboard.press('Digit2'); await until(a, { screen: 'card', day: d + 1 }); await a.click('#go'); await until(a, { screen: 'play' }); }
  }
  await until(a, { screen: 'ending', wins: 1 });
  const score = (await ds(a)).best;
  await a.click('#labs-results');
  await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
  await a.click('#labs-close');
  console.log('Desktop: rebinding, keyboard, pause, five days, ending and opt-in score publication OK');

  // ---------- two profiles ----------
  await a.click('#endParty'); await until(a, { net: 'open', pets: 4, shared: 0 });
  await b.tap('#party');
  await until(a, { net: 'live', peers: 1, pets: 2, shared: 1 }); await until(b, { net: 'live', peers: 1, pets: 2, shared: 1 });
  assert.equal((await ds(a)).venue, (await ds(b)).venue);
  // movement crosses between a wide and a snug room
  await a.waitForFunction(() => pet.session.dir.live);
  await a.evaluate(() => { pet.me.x = pet.world.W * 0.8; });
  await b.waitForFunction(() => { const p = [...pet.session.dir.peers.values()][0]; return p && Math.abs(p.x / pet.world.W - 0.8) < 0.05; });
  // A hacks a meal; both see the same snacks and B eats one
  await a.waitForFunction(() => {
    const w = pet.world, st = pet.session.ref.own.st;
    if (st === 1 || st === 2) return false;
    w.me.zaps = 2; w.buttons[0].cd = 0; w.bonk(w.buttons[0], w.me); return w.me.stats.hacks > 0;
  });
  await b.waitForFunction(() => pet.world.props.some(q => q.shared && q.kind === 'meal' && q.landed));
  const chase = setInterval(() => b.evaluate(() => { const q = pet.world.props.find(q => q.shared && !q.claimed && q.landed); if (q) { pet.me.x = q.x; } }).catch(() => {}), 200);
  await b.waitForFunction(() => pet.me.score > 0);
  clearInterval(chase);
  await a.waitForFunction(() => [...pet.session.dir.peers.values()][0].score > 0);
  // A shoves B with a real key press
  for (let i = 0; i < 12 && !(await b.evaluate(() => window.wasShoved)); i++) {
    await b.evaluate(() => { const w = pet.world; if (!w.__spy) { w.__spy = 1; const f = w.shoved.bind(w); w.shoved = (...x) => { const r = f(...x); if (r) window.wasShoved = true; return r; }; } });
    await a.evaluate(() => { const p = [...pet.session.dir.peers.values()][0]; pet.me.x = Math.max(40, p.x - 50); pet.me.y = pet.T.floorY; pet.me.face = 1; pet.me.tumble = 0; });
    await a.waitForTimeout(250);
    await a.evaluate(() => { const p = [...pet.session.dir.peers.values()][0]; pet.me.x = Math.max(40, p.x - 50); pet.me.face = 1; });
    await a.keyboard.press('KeyJ'); await a.waitForTimeout(700);
  }
  assert.ok(await b.evaluate(() => window.wasShoved), 'shove crossed the wire');
  await b.tap('#pause'); await b.tap('#quit'); await until(a, { peers: 0, net: 'open' });
  await b.tap('#party'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
  await a.context().close(); await b.context().close();
  console.log('Two profiles: shared room, mirrored movement, contested snacks, live scores, shove, leave and rejoin OK');

  // ---------- capture ----------
  const f = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1'); await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, day: 2, at: 5 }); const s = t.step(1 / 60, 90); t.party({ seed: 3, at: 4 }); return [s, t.step(1 / 60, 60), t.events().length]; });
  assert.deepEqual(await take(), await take());
  assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
