// Real keyboard, mouse and multi-touch input, two live profiles, autosave and
// resume, leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.RR_URL ?? 'http://localhost:8766/games/red-rising/';
const only = process.env.ONLY, live = !!process.env.RR_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.RR); }
  return p;
}
const playing = (p, id) => wait(p, id => RR.screen === 'play' && RR.game && (!id || document.body.dataset.scene === id) && document.body.dataset.mode, id);
const go = async (p, id) => { await ev(p, id => { RR.launch(id === 'cross' ? 200 : RR.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { RR.game.god = true; }); };
// Hurry past dialogue to the next thing that needs the player.
const ahead = (p, kind) => wait(p, kind => { const g = RR.game; if (g.talk) g.skipTalk(); if (g.wait > 0) g.wait = 0.001; if (g.waitFn) g.waitFn = () => true; return g.kind === kind && document.body.dataset.mode === kind; }, kind);
const toSpot = p => ev(p, () => { const g = RR.game, s = g.openSpots.find(s => s.sp.steps.some(x => x.t === 'say')) || g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
const end = p => ev(p, () => { const g = RR.game; g.add(500); g.talk = g.choice = g.mode = g.explore = g.parley = null; g.finish(); });
// Answer one lit step of a dance by pressing its side of the panel.
async function dance(p, press) {
  await ev(p, () => { RR.T.weaveWindowS = 30; });
  await wait(p, () => RR.game.mode.lit >= 0);
  const d = await ev(p, () => RR.game.mode.lit), b = await p.locator('#ritecv').boundingBox(), [x, y] = [[150, 62], [238, 150], [150, 238], [62, 150]][d];
  await press(b.x + b.width * x / 300, b.y + b.height * y / 300);
  await wait(p, () => RR.game.mode.si === 1);
}
const good = p => ev(p, () => RR.game.choice.opts.findIndex(o => o.g > 0));

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!RR.sound.c), false, 'no audio before a gesture');
    assert.equal(await a.textContent('#playlabel'), 'Begin');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1.1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => RR.view.opts.shake), 0);
    await wait(a, () => RR.sound.c?.state === 'running' && RR.sound.say);
    const first = await a.textContent('#talktext'); assert.ok(first.length > 20);
    await wait(a, () => RR.game.talk.t > 0.3); await a.keyboard.press('Space'); await wait(a, f => document.getElementById('talktext').textContent !== f, first);
    await a.keyboard.press('KeyX'); await end(a); await playing(a, '1.2');

    // the clawDrill
    await ev(a, () => { RR.game.god = true; }); await a.keyboard.press('KeyX'); await ahead(a, 'drill');
    await wait(a, () => RR.game.mode.t > 0);
    const dx = await ev(a, () => { RR.game.mode.x = -0.5; return -0.5; });
    await a.keyboard.down('KeyD'); await wait(a, x => RR.game.mode.x > x + 0.4, dx); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => RR.game.mode.heat > 0.1); await a.keyboard.up('Space');

    // walking, looking, interacting
    await go(a, '2.3'); await ahead(a, 'explore');
    const [x0, z0] = await ev(a, () => [RR.game.p.x, RR.game.p.z]);
    await a.keyboard.down('KeyW'); await wait(a, ([x, z]) => Math.hypot(RR.game.p.x - x, RR.game.p.z - z) > 1, [x0, z0]); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => RR.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(RR.view.yaw - y) > 0.2, y0);
    await a.waitForSelector('#targets button');
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]');
    if (!await a.locator('#jbody .entry').count()) await a.click('#jbody button');
    await a.waitForSelector('#jbody .entry'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => RR.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => RR.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // parley, then leave and come back to the same round
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 44);
    await a.click('[data-ch="13"]'); await a.click('[data-scene="13.1"]'); await playing(a, '13.1');
    await a.click('#skiptalk'); await a.waitForSelector('#choices button');
    await a.click('#insight'); await a.waitForSelector('#choices button.sure');
    await a.keyboard.press(`Digit${await good(a) + 1}`); await wait(a, () => RR.game.parley.score === 1);
    await ahead(a, 'choice');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#playsub'), /Manners/);
    await a.click('#play'); await playing(a, '13.1');
    assert.deepEqual(await ev(a, () => [RR.game.parley.i, RR.game.parley.score]), [1, 1]);
    await a.click('#choices button >> nth=0'); await wait(a, () => RR.game.parley.log.length === 2);

    // running, failing, retrying
    await go(a, '21.1'); await ahead(a, 'foot');
    await a.keyboard.down('KeyW'); await wait(a, () => RR.game.mode.d > 3); await a.keyboard.up('KeyW');
    await a.keyboard.down('KeyD'); await wait(a, () => RR.game.mode.off > 0.8); await a.keyboard.up('KeyD');
    await ev(a, () => { const h = RR.game.emit.bind(RR.game); window.seen = new Set(); RR.game.emit = (t, d) => { seen.add(t); h(t, d); }; });
    await a.keyboard.press('Space'); await wait(a, () => seen.has('jump'));
    await a.keyboard.press('ShiftLeft'); await wait(a, () => seen.has('burst'));
    await ev(a, () => RR.game.mode.join(80));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#play'); await playing(a, '21.1');
    assert.ok(await ev(a, () => RR.game.mode.d >= 79), 'resumed partway along the run');
    await ev(a, () => RR.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => RR.screen === 'play' && !RR.game.failed && RR.game.fails === 1);

    // a trial held with the mouse, a dance, a duel, flight
    await go(a, '16.4'); await ahead(a, 'rite');
    const r = await a.locator('#ritecv').boundingBox();
    await a.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await a.mouse.down(); await wait(a, () => RR.game.mode.vy > 0.2); await a.mouse.up();
    await go(a, '4.1'); await ahead(a, 'rite'); await dance(a, (x, y) => a.mouse.click(x, y));
    await go(a, '31.1'); await ahead(a, 'fight');
    await a.keyboard.press('Space'); await wait(a, () => RR.game.p.key > 0);
    await a.keyboard.press('ShiftLeft'); await wait(a, () => RR.game.mode.since < 5);
    await ev(a, () => { RR.game.mode.fury = 100; RR.game.p.act = null; });
    await a.keyboard.press('KeyE'); await wait(a, () => RR.game.mode.fury < 100);
    await go(a, '42.1'); await ahead(a, 'fly');
    await a.keyboard.down('KeyW'); await wait(a, () => RR.game.mode.up > 1); await a.keyboard.up('KeyW');
    await a.keyboard.press('Space'); await wait(a, () => RR.game.mode.cd > 0);

    await go(a, '44.2'); await end(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/103 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voice, settings, drill, movement, look, dialogue, codex, pause, chapters, parley, resume, run, retry, trials, duel, flight, ending, saves OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, '1.1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => RR.game.talk?.t > 0.3); const l0 = await ev(m, () => RR.game.talk.l.id);
    await m.tap('#next'); await wait(m, l => RR.game.talk?.l.id !== l, l0);

    // steer and jump at once
    await go(m, '21.1'); await ahead(m, 'foot');
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [90, 630]); await touch('touchMove', [95, 600]);
    await wait(m, () => RR.game.mode.started && RR.game.mode.v > 1);
    await touch('touchStart', [95, 600], act);
    await wait(m, () => RR.game.mode.hop > 0 && RR.input.touch.y > 0.5);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => RR.input.touch.y === 0 && !RR.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => RR.game.mode.cd > -5 && RR.game.mode.str < 90);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => RR.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '2.3'); await ahead(m, 'explore');
    const y0 = await ev(m, () => RR.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(RR.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, '16.4'); await ahead(m, 'rite');
    await touch('touchStart', await mid('#ritecv')); await wait(m, () => RR.game.mode.vy > 0.2); await touch('touchEnd'); await wait(m, () => !RR.input.touch.held.size);
    await go(m, '4.1'); await ahead(m, 'rite'); await dance(m, (x, y) => m.touchscreen.tap(x, y));

    // steer the drill with one thumb and push with the other
    await go(m, '1.2'); await ahead(m, 'drill');
    const [cx, cy] = await mid('#ritecv'), push = await mid('#ritepush', 1);
    await ev(m, () => { RR.game.mode.x = -0.8; });
    await touch('touchStart', [cx + 40, cy]); await touch('touchStart', [cx + 40, cy], push);
    await wait(m, () => RR.game.mode.x > 0 && RR.game.mode.heat > 0.1);
    await touch('touchEnd'); await wait(m, () => !RR.input.touch.held.size && !RR.input.point);

    await go(m, '4.2'); await ahead(m, 'sneak');
    await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => RR.game.mode.creep);
    await touch('touchStart', await mid('[data-act=use]')); await touch('touchEnd'); await wait(m, () => RR.game.mode.lureCd > 0);

    await go(m, '31.1'); await ahead(m, 'fight');
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => RR.game.p.key > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => RR.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => RR.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=use]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="15"]'); await m.tap('[data-scene="15.1"]'); await playing(m, '15.1');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => RR.game.parley.log.length === 1);
    await m.context().close();
    console.log('touch: scrolling, dialogue, steer+jump, sprint, cancel, look, trials, drill, stealth, fight, settings, landscape, chapters, parley, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#cross'); await playing(p1, 'cross'); await wait(p1, () => RR.link.status === 'live');
    await ev(p1, () => { const m = RR.game.mode; RR.game.god = true; m.join(100); m.idle = -1e9; m.started = false; RR.link.flush(); });
    await p2.click('#cross'); await playing(p2, 'cross'); await ev(p2, () => { RR.game.god = true; });
    for (const p of [p1, p2]) { await wait(p, () => RR.link.peers.size >= 1 && RR.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await wait(p2, () => RR.game.mode.d > 80); // caught up with the leader
    await ev(p1, () => { RR.game.mode.started = true; });
    await wait(p1, () => RR.game.company && RR.game.mode.guides.every(a => a.hidden));
    await ev(p1, () => { RR.game.mode.hp = 40; RR.game.mode.C = { ...RR.game.mode.C, hazard: null }; });
    await wait(p2, () => !RR.link.world.sally.live);
    await p2.click('#share'); await wait(p1, () => RR.game.mode.hp >= 60);
    await wait(p1, () => RR.link.world.morale > 0 || RR.link.world.rises > 0);
    // on to the walls, where a defender felled by one falls for both
    for (const p of [p1, p2]) { await ev(p, () => RR.game.forgo()); await ahead(p, 'fight'); }
    await wait(p1, () => RR.link.here.length >= 1); await wait(p2, () => RR.link.here.length >= 1);
    const left = await ev(p1, () => { RR.game.mode.allies.forEach(a => { a.cool = 1e9; }); return RR.game.mode.alive.length; });
    await ev(p2, () => { const f = RR.game.mode; f.fell(f.alive[0], false); });
    await wait(p1, n => RR.link.world.felled > 0 && RR.game.mode.alive.length < n, left);
    await go(p2, '2.3'); await wait(p1, () => RR.link.here.length < RR.link.peers.size);
    if (!live) {
      const there = await ev(p1, () => RR.SCENES.find(s => s.id === '2.3').title);
      await p1.click('#pause'); await p1.locator('#follow button', { hasText: there }).click(); await playing(p1, '2.3');
      await wait(p2, () => RR.link.here.length >= 1);
      await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => RR.link.here.length === 0);
      await p2.click('#resume'); await wait(p1, () => RR.link.here.length === 1);
    }
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, catch-up, company, rallying howl, morale, shared kills, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => RR.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => RR.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '13.1'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('21.1', { seed: 4, until: 'play', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
