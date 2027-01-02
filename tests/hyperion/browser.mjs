// Real keyboard, mouse and multi-touch input, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HYPERION_URL ?? 'http://localhost:8766/games/hyperion/';
const only = process.env.ONLY, live = !!process.env.HYPERION_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.HYP); }
  return p;
}
const playing = (p, id) => wait(p, id => HYP.screen === 'play' && HYP.game && (!id || HYP.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
const go = async (p, id) => { await ev(p, id => { HYP.launch(HYP.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { HYP.game.god = true; }); };
const toStop = p => ev(p, () => { const g = HYP.game, s = g.stops.find(s => g.open(s)); g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
// Hold a note on the line so a slow test frame cannot miss it.
const holdNote = p => ev(p, () => { const g = HYP.game, n = g.notes.find(n => !n.st); const step = g.stepRhythm.bind(g); g.stepRhythm = (dt, i) => { if (!n.st) g.clockR = n.t; step(dt, i); }; return n.lane; });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!HYP.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'balcony');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => HYP.view.opts.shake), 0);
    await wait(a, () => HYP.sound.c?.state === 'running' && HYP.sound.cur);
    const lane = await holdNote(a); await a.keyboard.press(['KeyD', 'KeyF', 'KeyJ', 'KeyK'][lane]); await wait(a, () => HYP.game.got === 1);
    await ev(a, () => { HYP.game.finish(); }); await a.waitForSelector('#result:not([hidden])');
    assert.ok(await a.locator('#rnotes .entry').count() >= 7, 'front matter is offered');
    await a.click('#rgo'); await playing(a, 'holopit');

    const z0 = await ev(a, () => HYP.game.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => HYP.game.p.z < z - 1, z0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => HYP.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(HYP.view.yaw - y) > 0.2, y0);
    await toStop(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.click('#more'); await a.waitForSelector('#talkdetail:not([hidden])');
    await wait(a, () => HYP.game.talk.t > 0.2); await a.keyboard.press('Space'); await wait(a, () => !HYP.game.talk);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => HYP.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => HYP.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // a choice by number key
    await ev(a, () => { const g = HYP.game; g.visit(g.stops.find(s => s.beats.some(b => b.opts))); g.skipTalk(); });
    await a.waitForSelector('#choices button'); await a.keyboard.press('Digit1'); await wait(a, () => HYP.game.talk?.reply);

    await ev(a, () => { const g = HYP.game; g.skipTalk(); g.visit(g.next); g.skipTalk(); g.choose(0); g.skipTalk(); });
    await wait(a, () => document.getElementById('talk').hidden);
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 12);
    await a.click('[data-ch=soldier]'); await a.click('[data-scene=bressia]'); await playing(a, 'bressia');
    await ev(a, () => { HYP.game.god = true; });
    await a.mouse.move(640, 360); await a.mouse.down(); await wait(a, () => HYP.game.p.heat > 0.1); await a.mouse.up();
    await a.keyboard.press('KeyK'); await wait(a, () => HYP.game.p.cd > 0);
    await a.keyboard.press('Space'); await wait(a, () => HYP.game.p.sinceRoll < 2);
    await ev(a, () => HYP.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => HYP.screen === 'play' && HYP.game && !HYP.game.failed && HYP.game.fails === 1);

    await go(a, 'harvest'); await a.keyboard.press('KeyQ'); await wait(a, () => HYP.game.p.shift > 0);
    await go(a, 'liftoff');
    await a.keyboard.down('KeyD'); await wait(a, () => HYP.game.fx > 5); await a.keyboard.up('KeyD');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => HYP.game.boosting); await a.keyboard.up('ShiftLeft');
    await go(a, 'valley'); await ev(a, () => HYP.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/96 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: audio, settings, rhythm, movement, look, dialogue, choice, journal, pause, chapters, combat, retry, flight, ending, saves OK');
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
    await m.tap('#play'); await playing(m, 'balcony');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    const lane = await holdNote(m); await touch('touchStart', await mid(`[data-lane="${lane}"]`)); await touch('touchEnd'); await wait(m, () => HYP.game.got === 1);

    await go(m, 'bressia');
    const fire = await mid('#t-act', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [110, 650]); await touch('touchMove', [140, 650]);
    await touch('touchStart', [140, 650], fire);
    await wait(m, () => HYP.game.p.speed > 1 && HYP.game.p.heat > 0.1);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => HYP.input.touch.x === 0 && !HYP.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=dodge]')); await touch('touchEnd'); await wait(m, () => HYP.game.p.sinceRoll < 3);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => HYP.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'keats');
    const y0 = await ev(m, () => HYP.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(HYP.view.yaw - y) > 0.2, y0);
    await toStop(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await wait(m, () => HYP.game.talk.t > 0.2); const i0 = await ev(m, () => HYP.game.talk.i);
    await m.tap('#next'); await wait(m, i => !HYP.game.talk || HYP.game.talk.i > i, i0);

    await go(m, 'harvest');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => HYP.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => HYP.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=dodge]', '[data-act=special]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch=treeship]'); await m.tap('[data-scene=table]'); await playing(m, 'table');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => HYP.game.talk?.reply);
    await m.context().close();
    console.log('touch: scrolling, rhythm, move+fire, dodge, cancel, look, dialogue, settings, landscape, chapters, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'agincourt'); await wait(p1, () => HYP.link.status === 'live');
    await go(p2, 'agincourt');
    for (const p of [p1, p2]) { await wait(p, () => HYP.link.peers.size >= 1 && HYP.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { HYP.game.p.x = 7; });
    await wait(p1, () => [...HYP.link.peers.values()].some(q => Math.abs(q.x - 7) < 0.3));
    await ev(p1, () => { HYP.game.p.hp = 40; HYP.game.p.hurtT = -100; });
    await p2.click('#rally'); await wait(p1, () => HYP.game.p.hp >= 60);
    await wait(p1, () => HYP.link.world.faith > 0);
    await ev(p1, () => { const g = HYP.game, f = g.aid.bind(g); g.aid = (...a) => { window.aided = true; f(...a); }; });
    await wait(p2, () => { HYP.link.emit(1); return true; }); await wait(p1, () => window.aided);
    await go(p2, 'keats'); await wait(p1, () => HYP.view.peerFigs.size === 0 || HYP.link.here.length < HYP.link.peers.size);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 'keats');
    await wait(p2, () => HYP.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => HYP.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => HYP.link.here.length === 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, rally, fellowship, aid, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => HYP.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => HYP.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'holopit'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('agincourt', { seed: 4, skip: 5, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
