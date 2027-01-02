// Real keyboard, mouse and multi-touch input, saved progress, two live profiles,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SNOW_CRASH_URL ?? 'http://localhost:8766/games/snow-crash/';
const only = process.env.ONLY, live = !!process.env.LIVE_SMOKE;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const inBeat = (p, ch, b) => wait(p, ([ch, b]) => SC.game && SC.game.ch === ch && SC.game.bi === b && !SC.loading && SC.game.t > 0.2, [ch, b]);
const go = async (p, ch, b = 0) => { await ev(p, ([ch, b]) => SC.play(ch, b), [ch, b]); await inBeat(p, ch, b); };
const win = p => ev(p, () => { SC.game.add(600); SC.game.win(); });
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!SC.sound.ctx), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0');
    await a.click('#k-emote'); await a.keyboard.press('KeyH'); assert.match(await a.textContent('#k-emote'), /H/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#play'); await inBeat(a, 1, 0);
    assert.equal(await ev(a, () => SC.view.opts.shake), 0);
    await wait(a, () => SC.sound.ctx?.state === 'running' && SC.sound.cur?.name === 'drive');
    await ev(a, () => { SC.game.god = true; SC.game.cars = []; });
    await a.keyboard.down('KeyA'); await wait(a, () => SC.game.me.vx < -3); await a.keyboard.up('KeyA');
    await a.keyboard.down('Space'); await wait(a, () => SC.game.boosting); await a.keyboard.up('Space');
    await a.keyboard.press('KeyE'); await wait(a, () => SC.game.cd > 0);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => SC.game.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => SC.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await win(a); await inBeat(a, 1, 1);
    await ev(a, () => SC.hud.finishLine()); await a.keyboard.press('Space'); await wait(a, () => SC.game.i === 1);
    await ev(a, () => SC.hud.finishLine()); await a.click('#line'); await wait(a, () => SC.game.i === 2);
    await a.click('#skip'); await a.waitForSelector('#debrief:not([hidden])');
    assert.equal(await a.textContent('#dkicker'), 'Chapter 1 complete');
    await a.click('#dgo'); await inBeat(a, 2, 0);
    // failure and retry
    await ev(a, () => SC.game.lose('Wrecked')); await a.waitForSelector('#debrief.lost:not([hidden])');
    await a.click('#dgo'); await wait(a, () => SC.game && SC.game.state === 'play' && SC.run.beatFails === 1 && !SC.loading);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/71 cleared/); assert.match(await a.textContent('#playsub'), /Chapter 2/);
    await a.click('#library'); assert.ok(await a.locator('#liblist .lib').count() > 3); await a.click('#dlg-library [data-close]');

    // on foot with mouse look
    await a.click('#chapters'); await a.click('[data-ch="3"]'); await inBeat(a, 3, 0);
    await a.keyboard.down('KeyW'); await wait(a, () => SC.game.me.v > 2); await a.keyboard.up('KeyW');
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, () => Math.abs(SC.game.camYaw) > 0.2);
    await ev(a, () => { const g = SC.game, it = g.items[0]; g.me.x = it.x + 1; g.me.z = it.z; });
    await a.keyboard.press('KeyE'); await wait(a, () => SC.game.items[0].got);
    // duel
    await go(a, 11, 1); await ev(a, () => { SC.game.god = true; });
    await a.mouse.click(640, 360); await wait(a, () => SC.game.me.st === 'strike' || SC.game.me.chainT > 0);
    await a.keyboard.press('Space'); await wait(a, () => SC.game.me.dodgeCd > 0);
    // skating
    await go(a, 4, 1); await wait(a, () => SC.game.target); await a.keyboard.press('KeyE'); await wait(a, () => SC.game.tow);
    await a.keyboard.press('Space'); await wait(a, () => SC.game.me.air);
    // research, typing and clicking puzzles
    await go(a, 13, 3); await ev(a, () => { SC.game.k = 99; }); await a.waitForTimeout(200); await ev(a, () => SC.hud.finishLine()); await a.keyboard.press('Space');
    await a.click('#choices button'); await wait(a, () => SC.game.open);
    await go(a, 48, 1); await a.keyboard.type(await ev(a, () => SC.game.target)); await wait(a, () => SC.game.n === 1);
    await go(a, 17, 0); await a.click(`#pbody .opts button:nth-child(${await ev(a, () => SC.game.ans) + 1})`); await wait(a, () => SC.game.n === 1);
    await go(a, 49, 1); await ev(a, () => { SC.game.god = true; }); await a.mouse.move(640, 360); await a.mouse.down(); await a.mouse.move(700, 360, { steps: 4 });
    await wait(a, () => SC.game.heat > 0 && SC.game.yaw > 0.05); await a.mouse.up();
    await a.context().close();
    console.log('desktop: audio, settings, remap, driving, dialogue, retry, persistence, library, walking, duel, skating, research, puzzles, shooting OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.tap('#dlg-chapters [data-close]');
    await m.tap('#play'); await inBeat(m, 1, 0);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await ev(m, () => { SC.game.god = true; SC.game.cars = []; SC.game.boost = 1; SC.game.me.x = -3; });
    const boost = await mid('[data-act=a]', 1);
    await touch('touchStart', [80, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]); await touch('touchStart', [140, 700], boost);
    await wait(m, () => SC.game.me.x > 0 && SC.input.touch.x > 0.5 && SC.game.boosting);
    assert.equal(await m.getAttribute('[data-act=a]', 'aria-pressed'), 'true');
    await touch('touchMove', [40, 700], boost); await wait(m, () => SC.game.me.x < 0 && SC.input.touch.x < -0.5);
    await touch('touchEnd'); await wait(m, () => !SC.game.boosting && SC.input.touch.x === 0 && !SC.input.held.size);
    await m.tap('[data-act=b] span'); await wait(m, () => SC.game.cd > 0);
    await touch('touchStart', [80, 700]); await touch('touchMove', [120, 660]); await touch('touchCancel');
    await wait(m, () => SC.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    // dialogue by tapping
    await win(m); await inBeat(m, 1, 1); assert.ok(await m.isHidden('#touch'));
    await ev(m, () => SC.hud.finishLine()); await m.tap('#line'); await wait(m, () => SC.game.i === 1);
    await ev(m, () => SC.hud.finishLine()); await m.touchscreen.tap(200, 400); await wait(m, () => SC.game.i === 2);
    // walking and looking at once
    await go(m, 5, 0);
    await touch('touchStart', [80, 700]); await touch('touchMove', [80, 640]); await touch('touchStart', [80, 640], [300, 400, 1]); await touch('touchMove', [80, 640], [250, 400, 1]);
    await wait(m, () => SC.game.me.v > 2 && Math.abs(SC.game.camYaw) > 0.1); await touch('touchEnd');
    // puzzle by tapping
    await go(m, 61, 1); const i = await ev(m, () => SC.game.tiles.findIndex(t => t === 3) >= 0 ? SC.game.tiles.findIndex(t => t === 3) : -1);
    const j = i >= 0 ? i : 0, before = await ev(m, j => SC.game.tiles[j], j); await m.tap(`.tiles button:nth-child(${j + 1})`); await wait(m, ([j, b]) => SC.game.tiles[j] !== b, [j, before]);
    // shooting with auto-fire
    await go(m, 49, 1); await ev(m, () => { SC.game.god = true; }); await wait(m, () => SC.game.foes.length);
    await ev(m, () => { const g = SC.game; [g.yaw, g.pitch] = g.angles(g.foes[0]); }); await wait(m, () => SC.game.foes[0].hp < SC.game.foes[0].max);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-toggle'); assert.equal(await ev(m, () => SC.prefs.toggle), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await go(m, 11, 1); await ev(m, () => { SC.game.god = true; });
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => SC.view.R.cssW === 844);
    for (const id of ['[data-act=a]', '[data-act=b]', '[data-act=c]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await win(m); await m.waitForSelector('#debrief:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#dquit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, steer+boost, cancel, dialogue, walk+look, puzzle, auto-fire, settings, landscape, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 11, 1); await wait(p1, () => SC.link.status === 'live'); await ev(p1, () => { SC.game.god = true; });
    await go(p2, 11, 1); await ev(p2, () => { SC.game.god = true; });
    for (const p of [p1, p2]) { await wait(p, () => /Live · \d+ online/.test(document.getElementById('net').textContent)); await wait(p, () => [...SC.game.peers.values()].some(q => q.obj)); }
    await p2.keyboard.down('KeyD'); await wait(p1, () => [...SC.game.peers.values()][0].p[0] > 0.5); await p2.keyboard.up('KeyD');
    await ev(p2, () => { SC.link.d += 100; }); await wait(p1, () => SC.game.foes[0].hp < SC.game.foes[0].max);
    await ev(p1, () => { const f = SC.link.on.emote; SC.link.on.emote = (...a) => { window.heard = a[1]; f(...a); }; });
    await p2.keyboard.press('KeyG'); await wait(p1, () => window.heard);
    await ev(p1, () => { SC.link.c += 30; }); await ev(p2, () => { SC.link.c += 30; });
    await wait(p1, () => SC.link.w.charge >= 50 || SC.link.w.surges > 0);
    await ev(p2, () => { setInterval(() => { SC.link.c += 3; }, 500); }); await ev(p1, () => { setInterval(() => { SC.link.c += 3; }, 500); });
    for (const p of [p1, p2]) await wait(p, () => SC.game.surge > 0);
    // follow a friend to another scene
    await go(p1, 5, 0); await ev(p2, () => { SC.game.god = true; });
    await wait(p2, () => [...SC.link.peers.values()][0]?.b !== SC.game.id);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => SC.link.peers.size === 0 || SC.link.count > 1);
    await p2.click('#joinlist button'); await inBeat(p2, 5, 0);
    await wait(p1, () => SC.game.peers.size >= 1);
    // race together
    for (const p of [p1, p2]) await ev(p, () => SC.startRace());
    for (const p of [p1, p2]) await wait(p, () => SC.game?.series && SC.race.hosted && SC.game.peers.size >= 1 && [...SC.game.peers.values()].some(q => !q.bot));
    assert.equal(await ev(p1, () => SC.race.seed), await ev(p2, () => SC.race.seed));
    await wait(p1, () => SC.race.w.ph === 1);
    await ev(p1, () => { SC.race.claim |= 1; }); await wait(p2, () => SC.race.drops[0].owner > 0);
    await p2.context().close(); await p1.context().close();
    console.log('live: shared scene, movement, shared damage, signals, surge, follow, shared race and contested drop OK');
  }

  if (want('solo')) {
    const s = await open(small, { offline: true, query: '?quick=1&q=min' });
    await s.click('#online'); await s.click('#race');
    await wait(s, () => SC.game?.series && !SC.race.hosted);
    await s.waitForSelector('#debrief:not([hidden])'); assert.match(await s.textContent('#dtitle'), /win|place/);
    await s.click('#dgo'); await wait(s, () => SC.race.round === 2 && SC.game === SC.race.g);
    await s.context().close();
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => SC.view.R.level === 'low' && SC.view.v); await q.click('#dlg-settings [data-close]');
    await q.click('#play'); await inBeat(q, 1, 0);
    await q.context().close();
    console.log('offline race, text entry and quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ ch: 11, b: 1, skip: 2, hud: true, cam: ['orbit'] });
      A.skip(3); A.step(1 / 60);
      return { dt: +(A.state().t - s0.t).toFixed(3), s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 1 && one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
