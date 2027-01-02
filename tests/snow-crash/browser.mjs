// Real keyboard, mouse and multi-touch input, saved progress, two live profiles,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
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
const win = p => ev(p, () => { if (SC.game.narr) SC.game.narr.over = true; SC.game.add(600); SC.game.win(); });
const speaking = p => wait(p, () => SC.game?.narr?.speaking && SC.voices.now?.src);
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
    await ev(a, () => { const t = SC.view.v.me.trail, d = t.draw.bind(t); window.streaks = 0; t.draw = () => { d(); if (t.mesh.visible && t.pts[0].b.distanceTo(t.last.b) < 1e-6) window.streaks++; }; });
    await a.mouse.click(640, 360); await wait(a, () => SC.game.me.st === 'strike' || SC.game.me.chainT > 0);
    await wait(a, () => window.streaks > 0); await wait(a, () => !SC.view.v.me.trail.mesh.visible);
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

  if (want('save')) {
    const s = await open(small, { offline: true });
    assert.equal(await s.textContent('#playlbl'), 'Start story');
    await s.click('#play'); await inBeat(s, 1, 0); await win(s); await inBeat(s, 1, 1);
    for (let i = 1; i <= 3; i++) { await s.waitForTimeout(250); await s.keyboard.press('Space'); await wait(s, i => SC.game.i === i, i); }
    const score = await ev(s, () => SC.run.score); assert.ok(score > 0);
    await s.reload(); await screen(s, 'title'); assert.equal(await s.textContent('#playlbl'), 'Continue');
    await s.click('#play'); await inBeat(s, 1, 1);
    assert.equal(await ev(s, () => SC.game.i), 3, 'resumes on the same line'); assert.equal(await ev(s, () => SC.run.score), score);
    assert.equal(await s.textContent('#text'), await ev(s, () => SC.game.lines[3].text));
    await speaking(s);
    await s.click('#skip'); await s.waitForSelector('#debrief:not([hidden])'); await s.click('#dgo'); await inBeat(s, 2, 0);
    await ev(s, () => SC.game.lose('Wrecked')); await s.waitForSelector('#debrief.lost:not([hidden])');
    await s.click('#dquit'); await screen(s, 'title'); await s.click('#play'); await inBeat(s, 2, 0);
    assert.equal(await ev(s, () => SC.run.fails), 1, 'the chapter tally is kept');
    // leaving while the last lines of a won chapter play still counts the chapter
    const last = await ev(s, () => SC.C.chapter(2).beats.length - 1);
    await go(s, 2, last); await speaking(s); await ev(s, () => { SC.game.add(600); SC.game.win(); });
    await wait(s, () => SC.data.ch === 3); await s.reload(); await screen(s, 'title');
    assert.match(await s.textContent('#playsub'), /Chapter 3/);
    await s.context().close();
    console.log('save: reloading resumes the same line with the chapter tally OK');
  }

  if (want('voice')) {
    const v = await open(small, { offline: true });
    await v.click('#play'); await inBeat(v, 1, 0); await ev(v, () => { SC.game.god = true; SC.game.cars = []; });
    await speaking(v);
    await wait(v, () => SC.voices.has(2));
    const packs = await ev(v, () => performance.getEntriesByType('resource').map(r => /assets\/voice\/(\d+)\.bin/.exec(r.name)?.[1]).filter(Boolean));
    assert.deepEqual(packs, ['01', '02'], 'only this chapter and the next are loaded');
    await v.waitForSelector('#card.on'); assert.equal(await v.textContent('#card h3'), await ev(v, () => SC.game.lines[0].title));
    assert.ok(await ev(v, () => SC.sound.under), 'music ducks under speech');
    await wait(v, () => SC.game.mouth > 0.1);
    // pausing holds the line where it was
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const at = await ev(v, () => SC.voices.now.off); assert.ok(at > 0 && await ev(v, () => !SC.voices.now.src));
    await v.click('#settings2'); await v.fill('#o-voice', '0.5');
    assert.equal(await ev(v, () => SC.sound.vol.voice), 0.5);
    await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await wait(v, at => SC.voices.now?.src && SC.sound.ctx.currentTime - SC.voices.now.t0 >= at, at);
    // lines left over when the action ends are spoken before moving on
    await ev(v, () => { SC.game.add(600); SC.game.win(); });
    await v.waitForSelector('#hud[data-coda] #talk:not([hidden])');
    const i0 = await ev(v, () => SC.game.narr.cur.i);
    await wait(v, () => SC.game.narr.codaT > 1); await v.keyboard.press('Space');
    await wait(v, i => SC.game.narr.cur?.i === i + 1 && SC.voices.now?.src, i0);
    assert.equal(await v.textContent('#text'), await ev(v, () => SC.game.narr.cur.text));
    await v.click('#skip'); await inBeat(v, 1, 1);
    // conversations run on by themselves
    await speaking(v); assert.equal(await v.getAttribute('#auto', 'aria-pressed'), 'true');
    await ev(v, () => { SC.voices.stop(); SC.game.narr.t = SC.game.narr.dur; });
    await wait(v, () => SC.game.i === 1); await speaking(v);
    await v.keyboard.press('Space'); await wait(v, () => SC.game.i === 2);
    await v.click('#auto'); assert.equal(await ev(v, () => SC.game.auto), false);
    // turning voices off falls back to text
    await v.keyboard.press('Escape'); await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    assert.ok(await ev(v, () => !SC.game.narr && !SC.voices.now && !SC.sound.under));
    await go(v, 3, 0); await v.waitForTimeout(1500); assert.ok(await ev(v, () => !SC.game.narr));
    await v.keyboard.press('Escape'); await v.click('#settings2'); await v.fill('#o-voice', '1'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await speaking(v);
    // a cleared place stays open while its lines play
    await go(v, 5, 0); await speaking(v);
    await ev(v, () => { const g = SC.game; g.marks.forEach(m => { m.got = true; }); g.me.x = g.exit.x; g.me.z = g.exit.z; });
    await v.waitForSelector('#hud[data-roam]'); await wait(v, () => SC.game.roamT > 1 && SC.game.narr.speaking && SC.game.narr.t > 0.3);
    const r0 = await ev(v, () => SC.game.narr.cur.i); await v.keyboard.press('KeyE'); await wait(v, i => SC.game.narr.cur?.i === i + 1, r0);
    await v.keyboard.down('KeyS'); await wait(v, () => SC.game.me.v > 1); await v.keyboard.up('KeyS');
    await v.keyboard.down('KeyF'); await wait(v, () => SC.game?.state === 'won' || SC.game?.bi !== 0); await v.keyboard.up('KeyF'); await inBeat(v, 5, 1); assert.ok(await ev(v, () => SC.run.score > 0 && !SC.run.skips));
    await v.click('#pause'); await v.click('#quit'); await screen(v, 'title'); assert.ok(await ev(v, () => !SC.voices.now));
    await v.context().close();
    // a missing pack leaves the scene playable
    const w = await open(small, { offline: true }); await w.route(/assets\/voice\//, r => r.abort());
    await w.reload(); await screen(w, 'title'); await w.click('#play'); await inBeat(w, 1, 0);
    assert.ok(await ev(w, () => !SC.game.narr)); await w.waitForSelector('#card.on');
    await w.context().close();
    console.log('voice: per-chapter loading, ducking, pause and resume, volume, leftover lines, wandering, auto-advance, fallback OK');
  }

  if (want('layout')) {
    // Words stay along the edges and on screen, on every shape of device.
    const stray = p => ev(p, () => {
      const W = innerWidth, H = innerHeight, out = [];
      const R = [...document.querySelectorAll('.dock > *, #talk > *, #roster')].filter(e => e.getClientRects().length).map(e => [e.id, e.getBoundingClientRect()]).filter(([, r]) => r.height > 0);
      for (const [id, r] of R) {
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${id} off screen`);
        const near = Math.min(r.left, W - r.right) < W * 0.12 || Math.min(r.top, H - r.bottom) < H * 0.3;
        const cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
        if (!near || (id !== 'puzzle' && cx > 0.35 && cx < 0.65 && cy > 0.35 && cy < 0.65)) out.push(`${id} mid screen`);
      }
      const pads = [...document.querySelectorAll('#touch:not([hidden]) [data-act]:not([hidden]), #touch:not([hidden]) #stick')].map(e => e.getBoundingClientRect()).filter(r => r.width);
      for (const [id, a] of R) for (const b of pads) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6) out.push(`${id} under a control`);
      if (document.getElementById('marks').textContent) out.push('words on a marker');
      return out;
    });
    const engines = [['chromium', browser, [[1280, 720, false], [390, 844, true], [844, 390, true], [820, 1180, true]]]];
    let wk = null;
    if (process.env.WEBKIT) { wk = await webkit.launch(); engines.push(['webkit', wk, [[390, 844, true], [1180, 820, true]]]); }
    try {
      for (const [name, eng, sizes] of engines) for (const [width, height, touch] of sizes) {
        const ctx = await eng.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), p = await ctx.newPage();
        p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
        await p.route(/\/(sdk|realtime)\//, r => r.abort());
        await p.goto(url + '?debug&q=min'); await screen(p, 'title');
        const press = s => (touch ? p.tap(s) : p.click(s));
        await press('#play'); await inBeat(p, 1, 0); await speaking(p);
        for (const [ch, b] of [[2, 0], [3, 0], [11, 1], [20, 0], [13, 3], [42, 1], [37, 1], [38, 0]]) {
          await go(p, ch, b); await speaking(p);
          await ev(p, () => { const g = SC.game; g.god = true; SC.hud.banner('Chapter', 'Thirty Minutes', '', 30); SC.hud.banT = 0; SC.hud.hint('Steer and push for speed. Hold to boost.', 30); SC.hud.banT = 30; if (g.topics) { g.k = g.open.lines.length - 1; g.age = 1; g.buf = 'a'; g.bufT = 1; } });
          await p.waitForTimeout(400);
          assert.deepEqual(await stray(p), [], `${name} ${width}x${height} ${ch}.${b}`);
        }
        await press('#pbody .go'); await press('#pause'); await screen(p, 'paused'); await press('#quit'); await screen(p, 'title');
        assert.equal(await p.textContent('#playlbl'), 'Continue');
        await ctx.close();
      }
    } finally { await wk?.close(); }
    console.log('layout: text keeps to the edges on desktop, phone and tablet OK');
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
    await speaking(m); await ev(m, () => { SC.game.add(600); SC.game.win(); });
    await m.waitForSelector('#hud[data-coda] #talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await wait(m, () => SC.game.narr.codaT > 1); const c0 = await ev(m, () => SC.game.narr.cur.i);
    await m.tap('#line'); await wait(m, i => SC.game.narr.cur?.i === i + 1, c0);
    await m.tap('#skip'); await inBeat(m, 1, 1); assert.ok(await m.isHidden('#touch'));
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

  if (want('render')) {
    // every shading path compiles, and the depth of field setting reaches the lens
    const r = await open({ viewport: { width: 480, height: 270 } }, { query: '?debug&q=high', offline: true });
    r.setDefaultTimeout(180000);
    await go(r, 21, 1);
    const look = await ev(r, () => { const V = SC.view, R = V.R; return { env: !!R.scene.environment, hdri: R.sky.material.uniforms.uH.value.x, decals: V.S.dressed.decals, contacts: V.S.contacts.n, lens: R.post.uDof.value.z, ao: !!R.post.aoRT, vol: !!R.post.volRT }; });
    assert.ok(look.env && look.hdri > 0 && look.decals > 0 && look.contacts > 0 && look.lens > 0 && look.ao && look.vol, JSON.stringify(look));
    await r.keyboard.press('Escape'); await r.click('#settings2'); await r.fill('#o-dof', '0'); await r.click('#dlg-settings [data-close]'); await r.click('#resume');
    await wait(r, () => SC.view.R.post.uDof.value.z === 0);
    await go(r, 3, 0); await go(r, 65, 0);
    await r.context().close();
    console.log('render: full shading, dressing, contact shadows and depth of field setting OK');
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
