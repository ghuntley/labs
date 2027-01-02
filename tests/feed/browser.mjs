// Real keyboard, mouse and multi-touch input, two live profiles, autosave and
// resume, leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FEED_URL ?? 'http://localhost:8766/games/feed/';
const only = process.env.ONLY, live = !!process.env.FEED_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.FEED); }
  return p;
}
const playing = (p, id) => wait(p, id => FEED.screen === 'play' && FEED.game && (!id || document.body.dataset.scene === id) && document.body.dataset.mode, id);
const go = async (p, id) => { await ev(p, id => { FEED.launch(id === 'rush' ? 200 : FEED.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { FEED.game.god = true; }); };
// Hurry past dialogue to the next thing that needs the player.
const ahead = (p, kind) => wait(p, kind => {
  const g = FEED.game;
  if (g.talk) g.skipTalk(); if (g.wait > 0) g.wait = 0.001;
  if (g.live && g.kind !== kind) g.forgo();
  return g.kind === kind && document.body.dataset.mode === kind;
}, kind);
const toSpot = p => ev(p, () => { const g = FEED.game, s = g.openSpots.find(s => s.sp.steps.some(x => x.t === 'say')) || g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
const end = p => ev(p, () => { const g = FEED.game; g.add(500); g.talk = g.choice = g.mode = g.explore = g.chat = null; g.finish(); });
const good = p => ev(p, () => FEED.game.choice.opts.findIndex(o => o.g > 0));
// An offer that stays until it is answered.
const offer = (p, kind = 'ad', cat = 'food') => ev(p, ([kind, cat]) => {
  const f = FEED.game.feed; f.cards = []; f.next = 1e9; f.p.credit = 1000;
  const pick = f.pickCat; f.pickCat = () => cat; const c = f.push(kind); f.pickCat = pick; c.life = 1e9;
}, [kind, cat]);
// Something to grab, held still in the middle of the field.
const prey = async p => {
  await wait(p, () => FEED.game.mode.items.some(i => !i.bad && !i.gone));
  return ev(p, async () => {
    const { field } = await import('./js/modes.js'), m = FEED.game.mode, it = m.items.find(i => !i.bad && !i.gone), F = field(innerWidth, innerHeight);
    m.items = [it]; m.spawn = 1e9; Object.assign(it, { x: 0.3, y: 0.1, vx: 0, vy: 0, life: 1e9 });
    return [F.cx + it.x * F.sx, F.cy - it.y * F.sy, m.got];
  });
};
const card = p => wait(p, () => { const c = FEED.game.mode.card; if (c) c.life = 1e9; return c && c.t > 0.25; });
// Bring the next dance step to the line and hold it there.
const beat = p => ev(p, () => {
  const m = FEED.game.mode, n = m.notes.find(n => !n.done); m.beat = n.b;
  const step = m.step.bind(m); m.step = (dt, I) => { if (!n.done) m.beat = n.b; step(dt, I); if (n.done) m.step = step; };
  return n.lane;
});
const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], LANES = [3, 0, 2, 1];

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!FEED.sound.c), false, 'no audio before a gesture');
    assert.equal(await a.textContent('#playlabel'), 'Log in');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1.1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => FEED.view.opts.shake), 0);
    await wait(a, () => FEED.sound.c?.state === 'running' && FEED.sound.say);
    const first = await a.textContent('#talktext'); assert.ok(first.length > 20);
    await wait(a, () => FEED.game.talk.t > 0.3); await a.keyboard.press('Space'); await wait(a, f => document.getElementById('talktext').textContent !== f, first);

    // grabbing ads inside the feed
    await a.keyboard.press('KeyX'); await ahead(a, 'swarm');
    const [sx, sy, got] = await prey(a);
    await a.mouse.move(sx, sy); await a.mouse.click(sx, sy); await wait(a, n => FEED.game.mode.got > n, got);
    await end(a); await playing(a, '1.2');

    // pushing through a wall of ads, buying and dismissing offers
    await ahead(a, 'roam');
    await offer(a); await a.waitForSelector('#ads .ad');
    await a.keyboard.press('KeyF'); await wait(a, () => FEED.game.stats.bought === 1 && FEED.game.feed.perk === 'food');
    await offer(a); await a.keyboard.press('KeyX'); await wait(a, () => FEED.game.stats.resisted === 1);
    await offer(a, 'news'); await a.click('#ads .yes'); await wait(a, () => FEED.game.stats.read === 1);
    await ev(a, () => { const g = FEED.game, s = g.mode.open[0]; g.p.x = s.x; g.p.z = s.z; });
    await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.down('Space'); await wait(a, () => FEED.game.mode.got === 1); await a.keyboard.up('Space');

    // walking, looking, interacting
    await go(a, '1.3'); await ahead(a, 'explore');
    const [x0, z0] = await ev(a, () => [FEED.game.p.x, FEED.game.p.z]);
    await a.keyboard.down('KeyW'); await wait(a, ([x, z]) => Math.hypot(FEED.game.p.x - x, FEED.game.p.z - z) > 0.6, [x0, z0]); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => FEED.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(FEED.view.yaw - y) > 0.2, y0);
    await a.waitForSelector('#targets button');
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]');
    assert.ok(await a.locator('#jprofile .pm').count() >= 9);
    if (!await a.locator('#jbody .entry').count()) await a.click('#jbody button');
    await a.waitForSelector('#jbody .entry'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => FEED.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => FEED.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // conversation, then leave and come back to the same round
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 16);
    await a.click('[data-ch="7"]'); await a.click('[data-scene="7.7"]'); await playing(a, '7.7');
    await ev(a, () => { FEED.game.feed.p.aware = 60; });
    await a.click('#skiptalk'); await a.waitForSelector('#choices button');
    await a.click('#insight'); await a.waitForSelector('#choices button.sure');
    await a.keyboard.press(`Digit${await good(a) + 1}`); await wait(a, () => FEED.game.chat.score === 1);
    await ahead(a, 'choice');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#playsub'), /A new place/);
    await a.click('#play'); await playing(a, '7.7');
    assert.deepEqual(await ev(a, () => [FEED.game.chat.i, FEED.game.chat.score]), [1, 1]);
    await a.click('#choices button >> nth=0'); await wait(a, () => FEED.game.chat.log.length === 2);

    // flying, resuming mid-flight, failing, retrying
    await go(a, '6.2'); await ahead(a, 'fly');
    await a.keyboard.down('KeyD'); await wait(a, () => FEED.game.mode.ox > 2); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => FEED.game.mode.boosting); await a.keyboard.up('Space');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => FEED.game.mode.v < 36); await a.keyboard.up('ShiftLeft');
    await ev(a, () => FEED.game.mode.join(400));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#play'); await playing(a, '6.2');
    assert.ok(await ev(a, () => FEED.game.mode.d >= 399), 'resumed partway along the flight');
    await ev(a, () => FEED.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => FEED.screen === 'play' && !FEED.game.failed && FEED.game.fails === 1);

    // a trial held with the mouse, low gravity, keep or skip, dancing, browsing
    await go(a, '2.3'); await ahead(a, 'rite');
    const r = await a.locator('#ritecv').boundingBox();
    await a.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await a.mouse.down(); await wait(a, () => FEED.game.mode.vy > 0.2); await a.mouse.up();
    await go(a, '2.1'); await ahead(a, 'bounce');
    await a.keyboard.press('Space'); await wait(a, () => FEED.game.p.y > 0.5);
    await go(a, '2.2'); await ahead(a, 'sift');
    await card(a); await a.keyboard.press('Space'); await wait(a, () => FEED.game.mode.got === 1 && FEED.game.mode.last.keep === true);
    await card(a); await a.click('#siftskip'); await wait(a, () => FEED.game.mode.got === 2 && FEED.game.mode.last.keep === false);
    await go(a, '12.3'); await ahead(a, 'dance');
    await a.keyboard.press(KEYS[await beat(a)]); await wait(a, () => FEED.game.mode.got === 1);
    await go(a, '7.4'); await ahead(a, 'resist');
    await ev(a, () => { const g = FEED.game, s = g.mode.open[0]; g.p.x = s.x; g.p.z = s.z; });
    await wait(a, () => FEED.game.mode.near);
    await a.keyboard.down('Space'); await wait(a, () => FEED.game.mode.near.k > 0.1); await ev(a, () => { FEED.game.mode.near.k = 0.65; }); await a.keyboard.up('Space');
    await wait(a, () => FEED.game.mode.got === 1 && FEED.game.mode.caved === 0);

    await go(a, '16.7'); await end(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/102 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voice, settings, swarm, offers, movement, look, dialogue, profile, pause, episodes, conversation, resume, flight, retry, trial, bounce, sift, dance, browse, ending, saves OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, '1.1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => FEED.game.talk?.t > 0.3); const l0 = await ev(m, () => FEED.game.talk.l.id);
    await m.tap('#next'); await wait(m, l => FEED.game.talk?.l.id !== l, l0);
    await ahead(m, 'swarm');
    const [sx, sy, got] = await prey(m);
    await m.touchscreen.tap(sx, sy); await wait(m, n => FEED.game.mode.got > n, got);

    // steer and boost at once
    await go(m, '6.2'); await ahead(m, 'fly');
    await ev(m, () => { FEED.game.feed.next = 1e9; FEED.game.feed.cards = []; FEED.game.mode.boost = 100; });
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 720]); await touch('touchMove', [90, 700]); await touch('touchMove', [95, 670]);
    await wait(m, () => FEED.game.mode.oy > 1);
    await touch('touchStart', [95, 670], act);
    await wait(m, () => FEED.game.mode.boosting && FEED.input.touch.y > 0.5);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => FEED.input.touch.y === 0 && !FEED.input.touch.held.size && !FEED.game.mode.boosting);
    await touch('touchStart', await mid('[data-act=alt]')); await wait(m, () => FEED.input.isHeld('alt')); await touch('touchEnd');
    await touch('touchStart', [90, 720]); await touch('touchMove', [120, 670]); await touch('touchCancel');
    await wait(m, () => FEED.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await offer(m); await m.tap('#ads .yes'); await wait(m, () => FEED.game.stats.bought === 1);
    await offer(m); await m.tap('#ads .no'); await wait(m, () => FEED.game.stats.resisted === 1);

    await go(m, '1.3'); await ahead(m, 'explore');
    const y0 = await ev(m, () => FEED.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(FEED.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, '2.3'); await ahead(m, 'rite');
    await touch('touchStart', await mid('#ritecv')); await wait(m, () => FEED.game.mode.vy > 0.2); await touch('touchEnd'); await wait(m, () => !FEED.input.touch.held.size);
    await go(m, '2.2'); await ahead(m, 'sift');
    await card(m); await m.tap('#siftkeep'); await wait(m, () => FEED.game.mode.got === 1);
    await card(m); const [cx, cy] = await mid('#siftcard');
    await touch('touchStart', [cx, cy]); for (let x = cx - 15; x > cx - 100; x -= 15) await touch('touchMove', [x, cy]); await touch('touchEnd');
    await wait(m, () => FEED.game.mode.got === 2 && FEED.game.mode.last.keep === false);
    await go(m, '12.3'); await ahead(m, 'dance');
    const lane = LANES.indexOf(await beat(m)), d = await m.locator('#dancecv').boundingBox();
    await m.touchscreen.tap(d.x + d.width * (lane + 0.5) / 4, d.y + d.height * 0.8); await wait(m, () => FEED.game.mode.got === 1);

    await go(m, '6.2'); await ahead(m, 'fly');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => FEED.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => FEED.hud.w === 844);
    await offer(m); await m.waitForSelector('#ads .ad'); await m.waitForTimeout(500);
    for (const id of ['#t-act', '[data-act=alt]', '#pause', '#journalbtn', '#ads .yes', '#ads .no']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="10"]'); await m.tap('[data-scene="10.5"]'); await playing(m, '10.5');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => FEED.game.chat.log.length === 1);
    await m.context().close();
    console.log('touch: scrolling, dialogue, swarm, steer+boost, brake, cancel, offers, look, trial, swipe, dance, settings, landscape, episodes, conversation, offline OK');
  }

  if (want('trials')) {
    // the later trials, played by hand: signing, spotting, limbo, volley, hoops, skimming and listening in
    const t = await open(small, { offline: true });
    const pad = async (x = 0, y = 0) => { const b = await t.locator('#ritecv').boundingBox(); return [b.x + (150 + x * 115) / 300 * b.width, b.y + (140 - y * 105) / 300 * b.height]; };
    const onMark = () => wait(t, () => { const m = FEED.game.mode; if (m.wait > 0) return false; m.x = m.mark; m.dir = 0; return true; });
    await go(t, '8.5'); await ahead(t, 'rite');
    await t.mouse.move(...await pad()); await t.mouse.down(); await wait(t, () => FEED.game.mode.fill > 0.2);
    assert.equal(await t.textContent('#ritecue'), 'KEEP HOLDING');
    await wait(t, () => !FEED.game.mode); await t.mouse.up();
    await go(t, '9.7'); await ahead(t, 'rite');
    for (let i = 0; i < 2; i++) {
      await t.mouse.move(...await pad(...await ev(t, () => [FEED.game.mode.tx, FEED.game.mode.ty])));
      await wait(t, i => !FEED.game.mode || FEED.game.mode.got > i, i);
    }
    await wait(t, () => !FEED.game.mode);
    for (const id of ['11.5', '13.2', '14.5', '15.8']) {
      await go(t, id); await ahead(t, 'rite');
      const home = await ev(t, () => { const w = FEED.game.saved.get(FEED.game.p); return [w.x, w.z]; });
      const n = await ev(t, () => FEED.game.mode.n);
      for (let i = 0; i < n; i++) {
        await onMark();
        if (i % 2) await t.mouse.click(...await pad()); else await t.keyboard.press('Space');
        await wait(t, i => !FEED.game.mode || FEED.game.mode.got > i, i);
        if (id === '11.5' && !i) await wait(t, () => FEED.game.p.z < -4);
      }
      await wait(t, () => !FEED.game.mode);
      assert.deepEqual(await ev(t, () => [FEED.game.p.x, FEED.game.p.z]), home, `${id} puts Titus back`);
    }
    for (const [id, yes] of [['6.5', 'Air it'], ['8.2', "That's him"], ['13.5', 'Include'], ['14.4', 'Listen']]) {
      await go(t, id); await ahead(t, 'sift'); await card(t);
      assert.equal(await t.textContent('#siftyes'), yes);
      await t.click('#siftkeep'); await wait(t, () => FEED.game.mode.got === 1 && FEED.game.mode.last.keep === true);
    }
    await go(t, '9.9'); await ahead(t, 'swarm');
    const [x, y, got] = await prey(t); await t.mouse.click(x, y); await wait(t, n => FEED.game.mode.got > n, got);
    await go(t, '15.7'); await ahead(t, 'choice');
    await t.click('#choices button >> nth=0'); await wait(t, () => FEED.game.chat?.log.length === 1 || !FEED.game.chat);
    await t.context().close();
    console.log('trials: signing, spotting, limbo, fidgeting, volley, hoops, four card games, listening in, a conversation in the car OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    // the race must outlast the test
    const hold = d => { const g = FEED.game, m = g.mode; g.god = true; if (d) { m.join(d); FEED.link.flush(); } const step = m.step.bind(m); m.step = (dt, I) => { if (m.d > 1800) m.join(1200); step(dt, I); }; };
    await p1.click('#rush'); await playing(p1, 'rush'); await wait(p1, () => FEED.link.status === 'live');
    await ev(p1, hold, 300);
    await p2.click('#rush'); await playing(p2, 'rush'); await ev(p2, hold, 0);
    for (const p of [p1, p2]) { await wait(p, () => FEED.link.peers.size >= 1 && FEED.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await wait(p2, () => FEED.game.mode.d > 250); // caught up with the leader
    if (!live) await wait(p1, () => {
      // slow software rendering lets the two drift apart, so close the gap if needed
      const g = FEED.game, q = FEED.link.here[0];
      if (!g.company && q && Math.abs(q.z - g.p.z) > 40) { g.mode.beside(q.x, q.y, q.z); FEED.link.flush(); }
      return g.company;
    });
    await ev(p1, () => { FEED.game.feed.p.credit = 100; });
    await wait(p2, () => !FEED.link.world.event.live);
    const boosts = await ev(p1, () => FEED.link.world.boosts);
    await p2.click('#share'); await wait(p1, b => FEED.link.world.boosts > b && FEED.game.feed.p.credit >= 125, boosts);
    await wait(p1, () => FEED.link.world.hype > 0 || FEED.link.world.viral > 0);
    const sold = await ev(p1, () => FEED.link.world.sold);
    await offer(p2, 'ad', 'tech'); await p2.keyboard.press('KeyF');
    await wait(p1, s => FEED.link.world.sold > s && FEED.game.feed.trend, sold);
    assert.match(await p1.textContent('#trend'), /Trending/);
    await go(p2, '4.2'); await wait(p1, () => FEED.link.here.length < FEED.link.peers.size);
    if (!live) {
      await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, '4.2');
      await wait(p2, () => FEED.link.here.length >= 1 && FEED.view.peerFigs.size >= 1);
      await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => FEED.link.here.length === 0);
      await p2.click('#resume'); await wait(p1, () => FEED.link.here.length === 1);
    }
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, catch-up, drafting, boosts, shared hype, trend, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => FEED.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => FEED.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '7.7'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('6.2', { seed: 4, until: 'play', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
