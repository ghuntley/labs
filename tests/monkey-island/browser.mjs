// Plays The Jinx of Gibber Isle in real Chromium against an empty serve-realtime.
// Desktop: the whole adventure by mouse. Phone: real touch. Then two live profiles and the capture hook.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { SOLUTION } from './walk.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ISLE_URL || 'http://localhost:8766/games/monkey-island/';
const only = process.env.ISLE_ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(o = {}, { offline = false, query = '?debug' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...o });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + query);
  await p.waitForSelector('body[data-screen=title]');
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const is = (p, m) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m);
const has = (p, f) => p.evaluate(f => window.__isle.S.has(window.__isle.stage.state, f), f);
const jump = (p, room, flags = []) => p.evaluate(async ([room, flags]) => {
  const { S, play } = window.__isle, { ROOMS } = await import('./js/world.js'), s = S.fresh();
  for (const f of ['intro', ...flags]) S.set(s, f);
  s.room = ROOMS.indexOf(room); s.seen = 31; s.jabs = s.backs = 0b10000000111; play(s);
}, [room, flags]);

// A point on screen where this hotspot, and nothing else, answers a click.
const spot = (p, id, touch = false) => p.evaluate(([id, touch]) => {
  const { stage, spotAt } = window.__isle, s = stage.spots().find(s => s.id === id);
  if (!s) throw new Error('no spot ' + id + ' in ' + stage.room);
  const [x, y, w, h] = s.box;
  if (stage.pannable) { stage.cam.x = x + w / 2; stage.cam.free = 5; stage.clampCam(); stage.draw(); }
  for (const [u, v] of [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.5], [0.7, 0.5], [0.2, 0.8], [0.8, 0.8], [0.5, 0.9], [0.5, 0.15]]) {
    const [px, py] = stage.toScreen(x + w * u, y + h * v);
    if (document.elementFromPoint(px, py)?.id === 'stage' && spotAt(px, py, touch)?.id === id && !stage.edges.some(e => Math.hypot(e.x - px, e.y - py) < 34)) return [px, py];
  }
  throw new Error('unreachable spot ' + id + ' in ' + stage.room);
}, [id, touch]);

// Hurry along: cut walks and waits short, but advance lines the way a player does.
async function settle(p, press = () => p.keyboard.press('Space')) {
  for (let i = 0; i < 600; i++) {
    const r = await p.evaluate(() => {
      const s = window.__isle.stage;
      if (document.body.dataset.screen === 'end') return 'end';
      if (s.choosing) return 'choose';
      if (!s.busy && !s.pending) return 'free';
      if (s.ned.moving) { s.ned.x = s.ned.tx; s.ned.y = s.ned.ty; }
      for (const a of Object.values(s.actors)) if (a.moving) { a.x = a.tx; a.y = a.ty; }
      for (const w of s.waits) if (!w.fn) w.t = Math.min(w.t, 0.02);
      if (s.cardT) s.cardT.t = s.cardT.dur;
      if (s.cine) s.cine.t = s.cine.dur;
      if (s.line) { s.line.t = 1; return 'line'; }
      return 'wait';
    });
    if (r === 'line') await press();
    else if (r !== 'wait') { await sleep(40); return r; }
    await sleep(25);
  }
  throw new Error('stuck: ' + JSON.stringify(await p.evaluate(() => ({ ...document.body.dataset }))));
}
const choose = async (p, id, how = 'click') => { await sleep(260); await p[how](`#choice-list [data-id="${id}"]`); };
async function duel(p, press) {
  for (let i = 0; i < 40; i++) {
    const r = await settle(p, press);
    if (r !== 'choose') return r;
    const id = await p.evaluate(() => {
      const d = window.__isle.stage.duel; if (!d) return null;
      const ids = [...document.querySelectorAll('#choice-list .choice')].map(b => +b.dataset.id);
      return d.turn === 'foe' ? d.pending : ids.find(i => i >= 100) ?? ids.find(i => !d.foe.knows.includes(i)) ?? ids[0];
    });
    if (id === null) return r;
    await choose(p, id);
  }
  throw new Error('duel never ended');
}

async function desktop() {
  const p = await open({}, { offline: true });
  await p.click('#t-help'); await is(p, { modal: 'help' }); await p.keyboard.press('Escape'); await is(p, { modal: '' });
  await p.click('#play'); await is(p, { screen: 'play' });
  await p.waitForFunction(() => window.__isle.studio?.ctx.state === 'running' && window.__isle.studio.track);
  await p.waitForSelector('#skip:not([hidden])'); await p.click('#skip'); await is(p, { busy: false });
  assert.ok(await has(p, 'intro'));

  // hover, walk, right-click, reveal, hint, log
  const [tx, ty] = await spot(p, 'tully');
  await p.mouse.move(tx, ty); assert.equal(await p.textContent('#sentence-text'), 'Talk to Gaffer Tully');
  await p.mouse.click(tx, ty, { button: 'right' }); await is(p, { line: 'ned' }); await settle(p);
  const [fx, fy] = await p.evaluate(() => window.__isle.stage.toScreen(400, 850));
  await p.mouse.click(fx, fy); await p.waitForFunction(() => window.__isle.stage.ned.x < 600);
  await p.keyboard.press('Space'); assert.ok(await p.evaluate(() => window.__isle.stage.reveal > 0));
  await p.click('#b-hint'); await p.click('#hint-more'); await p.click('#hint-more');
  assert.match(await p.textContent('.hint-text'), /oven mitt/); await p.click('#hint-ok');
  await p.mouse.click(tx, ty); assert.equal(await settle(p), 'choose');
  await choose(p, 'gull'); assert.equal(await settle(p), 'choose');
  assert.ok(await p.$('#choice-list .seen[data-id=gull]'));
  await p.keyboard.press('Escape'); assert.equal(await settle(p), 'free');

  for (const [i, step] of SOLUTION.entries()) {
    if (step.item) {
      if (i === 5) { // drag the mitt onto the gauntlet
        const b = await p.locator(`[data-item=${step.item}]`).boundingBox(), [x, y] = await spot(p, step.spot);
        await p.mouse.move(b.x + 30, b.y + 30); await p.mouse.down(); await p.mouse.move(x, y, { steps: 6 });
        assert.match(await p.textContent('#sentence-text'), /Use oven mitt with frozen gauntlet/); await p.mouse.up();
      } else {
        await p.click(`[data-item=${step.item}]`);
        if (step.other) await p.click(`[data-item=${step.other}]`); else await p.mouse.click(...await spot(p, step.spot));
      }
    } else await p.mouse.click(...await spot(p, step.spot));
    let r = await settle(p);
    for (const id of step.pick || []) { assert.equal(r, 'choose', JSON.stringify(step)); await choose(p, id); r = await duel(p); }
    if (r === 'choose' && await data(p, 'duel')) r = await duel(p);
    if (r === 'choose') { await choose(p, 'bye'); r = await settle(p); }
    if (i === 12) { // progress survives a reload
      await p.reload(); await p.waitForSelector('#continue:not([hidden])'); await p.click('#continue');
      await is(p, { screen: 'play', room: 'tavern' }); assert.ok(await has(p, 'cutlass'));
    }
    if (i === 14) { await p.click('#b-map'); await p.click('.place[data-room=shop]'); await settle(p); await is(p, { room: 'shop' }); await p.click('#b-map'); await p.click('.place[data-room=docks]'); await settle(p); }
  }
  await is(p, { screen: 'end' });
  const score = +(await data(p, 'score')); assert.ok(score > 3000 && score <= 5000);
  await p.waitForFunction(s => document.getElementById('final').textContent === String(s), score);
  await p.click('#to-title'); await is(p, { screen: 'title' });
  assert.ok(await p.isHidden('#continue'));
  console.log(`desktop: full playthrough by mouse, score ${score}`);
  await p.context().close();
}

async function phone() {
  const p = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { offline: true });
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const tap = async (x, y) => { await touch('touchStart', [x, y]); await touch('touchEnd'); };
  const swipe = async (x0, y0, x1, y1) => { await touch('touchStart', [x0, y0]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10]); await sleep(16); } await touch('touchEnd'); };
  const next = () => tap(195, 300);

  await p.tap('#t-settings'); await p.tap('#s-calm');
  assert.equal(await p.inputValue('#s-shake'), '0'); assert.ok(await p.isDisabled('#s-flash'));
  await p.tap('#s-calm'); await p.tap('#m-close svg');
  await p.tap('#play'); await p.tap('#skip'); await is(p, { busy: false });

  // pinch and double tap never zoom
  await touch('touchStart', [150, 300], [240, 300]); await touch('touchMove', [100, 300], [300, 300]); await touch('touchEnd');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await settle(p, next); if (await data(p, 'choosing')) { await choose(p, 'bye', 'tap'); await settle(p, next); }
  await jump(p, 'tavern', ['cake']); await sleep(400);
  // swipe pans
  const c0 = await p.evaluate(() => window.__isle.stage.cam.x);
  await swipe(320, 300, 80, 300);
  assert.ok(await p.evaluate(c => window.__isle.stage.cam.x > c + 100, c0));
  // long press inspects
  let [x, y] = await spot(p, 'board', true);
  await touch('touchStart', [x, y]); await sleep(650); await touch('touchEnd');
  assert.match(await p.textContent('#dock-speech'), /aggressive chalk/); await settle(p, next);
  // tap to take, tap twice to inspect an item
  await tap(...await spot(p, 'mitt', true)); await settle(p, next); assert.ok(await has(p, 'mitt'));
  await p.tap('[data-item=cake]'); assert.match(await p.textContent('#sentence-text'), /Use forty-pound fruitcake/);
  await p.tap('[data-item=cake]'); await is(p, { line: 'ned' }); await settle(p, next);
  // drag an item onto another
  const a = await p.locator('[data-item=lens]').boundingBox(), b = await p.locator('[data-item=cake]').boundingBox();
  await swipe(a.x + 30, a.y + 30, b.x + 30, b.y + 30); await is(p, { line: 'ned' });
  assert.match(await p.textContent('#dock-speech'), /raisin/); await settle(p, next);
  // dialogue by touch
  await tap(...await spot(p, 'lorenzo', true)); assert.equal(await settle(p, next), 'choose');
  await choose(p, 'who', 'tap'); assert.equal(await settle(p, next), 'choose'); await choose(p, 'bye', 'tap'); await settle(p, next);
  // every control is a fair target
  const small = await p.evaluate(() => [...document.querySelectorAll('#hud button, #bar button')].filter(b => b.offsetWidth && (b.offsetWidth < 44 || b.offsetHeight < 44 || b.getBoundingClientRect().right > innerWidth)).map(b => b.id));
  assert.deepEqual(small, []);

  // offline duel against a local rogue
  await p.tap('#b-crew'); await p.tap('button[data-duel]'); await is(p, { arena: 'on' });
  await p.waitForSelector('#arena-list .choice', { timeout: 20000 }); await p.tap('#arena-list .choice');
  await p.tap('#arena-leave'); await p.tap('#arena-leave'); await p.waitForSelector('#arena[data-phase=done]');
  await p.tap('#arena-leave'); await is(p, { arena: '' });

  // landscape: scroll a menu with a finger
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForSelector('body.short');
  await p.tap('#b-menu'); await p.tap('#m-body button:text("Settings")');
  await swipe(300, 300, 300, 120); await p.waitForFunction(() => document.getElementById('m-body').scrollTop > 40);
  await p.tap('#m-close');
  await tap(...await spot(p, 'mags', true)); assert.equal(await settle(p, () => tap(300, 150)), 'choose');
  await choose(p, 'bye', 'tap'); await settle(p, () => tap(300, 150));
  console.log('phone: touch, pan, long press, drag, menus, offline duel and landscape OK');
  await p.context().close();
}

async function live() {
  const A = await open(), B = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await A.click('#labs-open'); await A.waitForSelector('#labs-feed:text("Live")'); await A.check('#labs-publish'); await A.click('#labs-close');
  await jump(A, 'docks', ['mitt', 'gauntlet']); await jump(B, 'docks');
  await is(A, { live: true, peers: 1 }); await is(B, { live: true, peers: 1 });
  await B.evaluate(() => window.__isle.stage.walk(1200, 830, true));
  await A.waitForFunction(() => [...window.__isle.crew.peers.values()][0]?.x > 1050);
  await A.click('#b-crew'); await A.click('.emotes button:text("Arrr!")');
  await B.waitForFunction(() => [...window.__isle.crew.peers.values()][0]?.words === 'Arrr!');
  await A.click('#b-crew'); await A.click('#send-bottle');
  await B.tap('#b-bottle'); assert.match(await B.textContent('.hint-text'), /gauntlet/); await B.tap('#thank');
  await A.waitForSelector('.toast:has-text("thanks you")');

  await A.click('#b-crew'); await A.click('button[data-duel]'); await B.tap('#inv-no');
  await A.waitForSelector('.toast:has-text("declines")');
  await A.click('#b-crew'); await A.click('button[data-duel]'); await B.tap('#inv-yes');
  await is(A, { arena: 'on' }); await is(B, { arena: 'on' });
  for (let i = 0; i < 400; i++) {
    let done = 0;
    for (const [p, win] of [[A, true], [B, false]]) {
      const r = await p.evaluate(win => {
        const d = window.__isle.arena.d; if (d.phase === 'done') return 'done';
        const ids = [...document.querySelectorAll('#arena-list .choice')].map(b => +b.dataset.i);
        return ids.length ? (d.phase === 'attack' ? ids[0] : win ? d.jab : ids.find(i => i !== d.jab)) : null;
      }, win);
      if (r === 'done') done++; else if (r !== null) await p[win ? 'click' : 'tap'](`#arena-list [data-i="${r}"]`);
    }
    if (done === 2) break; await sleep(100);
  }
  assert.match(await A.textContent('.verdict'), /Victory/); assert.match(await B.textContent('.verdict'), /Defeated/);
  await A.click('#arena-leave'); await B.tap('#arena-leave'); await is(A, { arena: '' });
  await B.context().close(); await is(A, { peers: 0 });
  assert.equal(await A.evaluate(() => window.__isle.crew.live), false, 'rogues return when alone');

  // finish a run and see it on the board
  await A.evaluate(() => { const { S, stage } = window.__isle; for (const f of S.FLAGS.slice(0, 24)) S.set(stage.state, f); S.set(stage.state, 'beaten'); S.set(stage.state, 'reclaimed'); stage.state.room = 5; stage.enter('ship', 860, 830); stage.ui.changed(); });
  await A.click('[data-item=idol]'); await A.mouse.click(...await spot(A, 'gloam'));
  await settle(A); await is(A, { screen: 'end' });
  await A.click('#labs-results'); await A.waitForSelector('#labs-rows li[data-mine=true]');
  console.log('live: presence, emotes, bottled hints, a full duel, departure and leaderboard OK');
  await A.context().close();
}

async function capture() {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url + '?trailer=1'); await p.waitForFunction(() => window.__film);
  const shoot = () => p.evaluate(async () => {
    const f = window.__film;
    await f.setup({ room: 'tavern', flags: ['mitt', 'gauntlet', 'cutlass'] });
    await f.act({ a: 'use', item: 'cutlass', spot: 'lorenzo' });
    if (!await f.until(s => s.choosing)) return 'stuck';
    await f.choose(f.state().duel.pending); await f.run(0.5); await f.next(); await f.run(0.3); await f.step();
    return f.stage.cv.toDataURL().length + JSON.stringify(f.log.filter(e => e.type === 'sfx').map(e => e.n));
  });
  const one = await shoot(); assert.match(one, /clash/); assert.equal(await shoot(), one);
  console.log('capture: deterministic');
  await ctx.close();
}

try {
  for (const [n, f] of Object.entries({ desktop, phone, live, capture })) if (!only || only === n) await f();
  assert.deepEqual(errors, []);
  console.log('browser ok');
} catch (e) { console.error(errors); throw e; } finally { await browser.close(); }
