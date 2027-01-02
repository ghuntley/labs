// Real keyboard, mouse and multi-touch input, voices, resuming, two live profiles, the leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH. ONLY=desk,live narrows it.
// Device flows use Android profiles in Chromium. BROWSER=webkit plays the same flows in WebKit with iPhone and iPad profiles.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { play, hurry } from './hands.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/';
const only = process.env.ONLY, engine = process.env.BROWSER || 'chromium', webkit = engine === 'webkit';
const browser = webkit ? await pw.webkit.launch()
  : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 960, height: 600 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const sheet = (p, s) => p.waitForSelector(`body[data-sheet=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  await booted(p, query);
  return p;
}
const booted = (p, query = '?debug') => wait(p, t => (t ? window.__TRAILER__ : window.PHM && document.body.dataset.screen === 'title'), query.includes('trailer'), 120000);
const reload = async p => { await p.reload(); await booted(p); };
// Chrome-only input injection is left out under WebKit.
const want = k => (only ? only.split(',').includes(k) : !webkit || !['touch', 'capture', 'text'].includes(k)) && !(webkit && k === 'touch');
const talk = p => wait(p, () => document.body.dataset.talk === '1');
const voiced = p => wait(p, () => document.body.dataset.voice === 'play');
const full = p => wait(p, () => document.getElementById('talk').classList.contains('full') && PHM.app.director.guard.open);
const ready = p => wait(p, () => { const g = PHM.app.game; return g?.view && !g.loading && !document.body.dataset.loading; });
const moves = (p, n) => wait(p, n => PHM.app.game?.s?.n >= n, n);
const state = p => ev(p, () => { const g = PHM.app.game; return { n: g.s.n, i: g.i, k: g.d.k, me: g.me, miss: g.s.miss }; });
const next = async (p, how = 'click') => { const t = await p.textContent('#text'); await full(p); await p[how]('#talk'); await wait(p, t => document.getElementById('text').textContent !== t, t); };
const quiet = p => ev(p, () => { PHM.app.setPref('auto', false); PHM.app.setPref('text', 0); });
/** Skip ahead through dialogue and choices to the next briefing. */
async function toBrief(p, how = 'click') {
  for (;;) {
    await wait(p, () => document.body.dataset.sheet === 'brief' || document.body.dataset.talk);
    const t = await ev(p, () => (document.body.dataset.sheet ? '' : document.body.dataset.talk));
    if (!t) return;
    await p[how](t === 'choice' ? '#choices button' : '#skip');
    await wait(p, t => document.body.dataset.sheet || document.body.dataset.talk !== t || PHM.app.director.skipping, t);
    await wait(p, () => document.body.dataset.sheet || (document.body.dataset.talk && !PHM.app.director.skipping));
  }
}
/** Open a puzzle from the workbench. */
async function bench(p, id, how = 'click') {
  if (await ev(p, () => document.body.dataset.screen) === 'title') await p[how]('#free');
  await sheet(p, 'free');
  await p[how](`#sheet [data-tab="${await ev(p, id => PHM.CHAPTERS.find(c => c.plays.some(b => b.id === id)).act, id)}"]`);
  await p[how](`[data-p="${id}"]`); await sheet(p, 'brief'); await p[how]('#go'); await screen(p, 'play'); await ready(p);
}
async function solved(p, how = 'click') {
  const r = await play(p, { how }); await sheet(p, 'result');
  assert.equal(await p.textContent('#sheet h2'), 'Solved');
  await p.waitForTimeout(100); await p[how === 'tap' ? 'tap' : 'click']('#go'); await sheet(p, 'free');
  return r;
}
const quit = async (p, how = 'click') => { await p[how](await ev(p, () => (document.body.dataset.screen === 'play' ? '#pause' : '#pause2'))); await p[how]('#quit'); await screen(p, 'title'); };

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!PHM.app.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.click('#k-hint'); await a.keyboard.press('KeyG'); assert.match(await a.textContent('#k-hint'), /G/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    // story with voices
    await a.click('#play'); await talk(a); await voiced(a);
    assert.equal(await a.getAttribute('#autoplay', 'aria-pressed'), 'true');
    await wait(a, () => PHM.app.sound.bed.gain.value < 0.7);
    await wait(a, () => document.getElementById('text').textContent.startsWith('Somebody')); // advances by itself
    await voiced(a);
    const line = await a.textContent('#text');
    await a.keyboard.press('Escape'); await wait(a, () => document.body.dataset.voice === 'held');
    await a.click('#resume'); await voiced(a);
    await a.click('#autoplay'); assert.equal(await a.getAttribute('#autoplay', 'aria-pressed'), 'false');
    const heard = await ev(a, () => +document.body.dataset.voiced);
    await a.click('#replay'); await wait(a, n => +document.body.dataset.voiced > n && document.body.dataset.voice === 'play', heard);
    await next(a);
    await a.click('#s-log'); await a.waitForSelector('dialog[open] .said');
    assert.ok((await a.textContent('#dlg-body')).includes(line));
    await a.click('.said >> nth=1'); await wait(a, () => PHM.app.sound.voice.cur?.aside && document.body.dataset.voice === 'play');
    await a.click('#dlg-close'); await wait(a, () => !PHM.app.sound.voice.cur?.aside && document.body.dataset.voice === 'play');
    await a.click('#skip'); await wait(a, () => document.body.dataset.talk === 'choice');
    await a.keyboard.press('Digit2'); await talk(a); assert.match(await a.textContent('#text'), /square root/);
    await a.click('#skip'); await sheet(a, 'brief');
    assert.equal(await ev(a, () => document.body.dataset.voice), '');
    await a.click('#go'); await screen(a, 'play'); await ready(a);
    assert.equal(await ev(a, () => PHM.app.stage.opts.shake), 0);
    await a.keyboard.press('KeyG'); await a.waitForSelector('#hud .tip');
    await hurry(a);
    await play(a, { how: 'keys', max: 4 }); await play(a);
    await talk(a); assert.equal(await ev(a, () => document.body.dataset.cleared), '1');
    await quit(a); assert.match(await a.textContent('#play'), /Continue/);

    // a conversation by mouse and keyboard
    await bench(a, 'vocab'); await wait(a, () => PHM.app.game.busy <= 0);
    await a.click('.key[data-i="5"]'); await a.click('#send'); await moves(a, 1); assert.equal((await state(a)).miss, 1);
    await wait(a, () => PHM.app.game.busy <= 0);
    await a.keyboard.press('Digit1'); await a.keyboard.press('Digit4'); await a.keyboard.press('KeyE'); await moves(a, 2);
    assert.equal(await ev(a, () => PHM.app.game.s.i), 1);
    await wait(a, () => PHM.app.game.busy <= 0);
    // a redraw between press and release must not swallow the click
    await a.click('.key[data-i="1"]'); await a.click('.key[data-i="4"]');
    await a.hover('#send'); await a.mouse.down(); await ev(a, () => PHM.app.game.view.draw()); await a.mouse.up(); await moves(a, 3);
    await a.keyboard.press('Escape'); await a.waitForSelector('#resume');
    const frozen = await ev(a, () => PHM.app.stage.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => PHM.app.stage.time), frozen);
    await a.keyboard.press('Escape'); await wait(a, () => !PHM.app.paused);
    await solved(a);

    // a shift of joint missions with a computer partner, published to the board
    await a.click('#back'); await screen(a, 'title'); assert.match(await a.textContent('#record'), /[1-9] Eridian words/);
    await a.click('#live'); await a.click('#role1'); await a.click('#go'); await screen(a, 'play'); await ready(a);
    assert.equal((await state(a)).me, 1);
    for (let i = 0; i < 5; i++) {
      await ready(a);
      if (i === 0) await play(a); else await ev(a, () => { PHM.app.game.auto = true; });
      await sheet(a, 'result'); assert.equal(await a.textContent('#sheet h2'), 'Solved together');
      if (i < 4) { await a.click('#go'); await wait(a, i => PHM.app.crew.run.n === i + 1, i); }
    }
    assert.match(await a.textContent('#sheet'), /Shift complete/);
    await a.click('#alt1'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await reload(a);
    assert.match(await a.textContent('#play'), /Continue/); assert.match(await a.textContent('#record'), /best shift/);
    assert.equal(await ev(a, () => PHM.app.data.crew), 5);
    await a.context().close();
    console.log('desktop: settings, remap, voices, ducking, pause, story, keys and mouse, workbench, joint shift, leaderboard, persistence OK');
  }

  if (want('kinds')) {
    // one puzzle of every kind, by mouse and by keyboard
    const a = await open(small, { offline: true }); await hurry(a);
    for (const [id, how] of [['clock', 'keys'], ['explain', 'click'], ['probe', 'click'], ['blackpanel', 'keys'], ['seal', 'click'], ['worlds', 'keys'], ['needle', 'click'], ['generator', 'keys'],
      ['catch', 'click'], ['darkwalk', 'keys'], ['despin', 'click'], ['steer', 'keys'], ['pulse', 'click'], ['drill', 'keys'], ['breed', 'click']]) {
      await bench(a, id); await solved(a, how);
    }
    // a missed beat costs a mistake, and a stage can be restarted or skipped
    await bench(a, 'pendulum');
    await ev(a, () => { const t = PHM.app.game.view.t; t.rest = 0; t.t = 0; t.tick = () => null; });
    await a.keyboard.press('ArrowLeft'); await a.mouse.move(400, 300); await a.mouse.move(420, 310);
    await a.click('#press'); await moves(a, 1); assert.equal((await state(a)).miss, 1);
    await a.click('#pause'); await a.click('#restart'); await wait(a, () => PHM.app.game.s.n === 0 && !PHM.app.game.loading);
    await a.click('#pause'); await a.click('#skipit'); await sheet(a, 'result'); assert.equal(await a.textContent('#sheet h2'), 'Skipped');
    await a.context().close();
    console.log('kinds: every kind of puzzle solved by mouse and keyboard, misses, restart and skip OK');
  }

  if (want('resume')) {
    const a = await open(small, { offline: true });
    await quiet(a);
    await a.click('#play'); await talk(a); await next(a); await next(a);
    const line = await a.textContent('#text');
    await reload(a); assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#play'); await talk(a); assert.equal(await a.textContent('#text'), line);
    await toBrief(a); await a.click('#go'); await ready(a); await hurry(a);
    await play(a, { max: 3 }); await moves(a, 3);
    const at = await ev(a, () => PHM.app.game.s.at);
    await reload(a); assert.match(await a.textContent('#play'), /in progress/);
    await a.click('#play'); await ready(a); assert.equal(await ev(a, () => PHM.app.game.s.at), at);
    // skipping a story puzzle keeps the lines it would have spoken
    const owed = await ev(a, () => { const g = PHM.app.game; return PHM.E.untold(g.P.stages, g.o.cues, [...g.fired].filter(c => !g.queue.includes(g.o.cues[c])))[0][1]; });
    await a.click('#pause'); await a.click('#skipit'); await talk(a); assert.equal(await a.textContent('#text'), owed);
    await quit(a);
    await hurry(a); await bench(a, 'droptest');
    await play(a, { max: 5 }); await wait(a, () => PHM.app.game.i === 1 && !PHM.app.game.loading);
    await quit(a); assert.match(await a.textContent('#free'), /Unfinished/);
    await a.click('#free'); await a.click('#resume-free'); await ready(a); assert.equal((await state(a)).i, 1);
    await quit(a);
    // jumping to another chapter asks first
    await a.click('#chapters'); await a.click('dialog [data-tab="2"]'); await a.click('[data-ch="cells"]'); await sheet(a, 'confirm');
    await a.click('#go'); await talk(a); assert.equal(await ev(a, () => document.body.dataset.ch), 'cells');
    await a.click('#s-codex'); await a.waitForSelector('dialog .wordcard');
    await a.click('dialog [data-tab="keys"]'); await a.click('dialog .key >> nth=0'); await a.click('dialog .key >> nth=2');
    assert.match(await a.textContent('.kbout'), /me/);
    await a.context().close();
    console.log('resume: exact line, story puzzle, lines kept on skip, workbench puzzle, chapter jump and notebook OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = sel => ev(m, sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    await m.tap('#settings'); await m.waitForSelector('dialog[open]');
    await touch('touchStart', [195, 600]); for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('dlg-body').scrollTop > 50);
    await m.tap('#dlg-close svg'); await wait(m, () => !document.querySelector('dialog[open]'));
    await m.tap('#play'); await talk(m); await voiced(m);
    await next(m, 'tap');
    // drag to look around, pinch to zoom
    const cam = () => ev(m, () => ({ ...PHM.app.stage.goal }));
    let c0 = await cam();
    await touch('touchStart', [150, 400]); for (let i = 1; i <= 8; i++) await touch('touchMove', [150 + i * 10, 400]); await touch('touchEnd');
    assert.notEqual((await cam()).yaw, c0.yaw);
    c0 = await cam();
    await touch('touchStart', [160, 400, 1]); await touch('touchStart', [160, 400, 1], [240, 400, 2]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [160 - i * 8, 400, 1], [240 + i * 8, 400, 2]);
    await touch('touchEnd');
    assert.ok((await cam()).size < c0.size); assert.equal(await ev(m, () => visualViewport.scale), 1);
    await quit(m, 'tap'); await hurry(m);

    // two fingers play a chord at once
    await bench(m, 'vocab', 'tap'); await wait(m, () => PHM.app.game.busy <= 0);
    const k0 = await mid('.key[data-i="0"]'), k3 = await mid('.key[data-i="3"]');
    await touch('touchStart', [...k0, 1]); await touch('touchStart', [...k0, 1], [...k3, 2]);
    await wait(m, () => PHM.app.game.view.keys === 9); await touch('touchEnd');
    await wait(m, () => PHM.app.game.s.i === 1);
    await play(m, { how: 'tap', max: 3 });
    await quit(m, 'tap');

    // swipe to walk
    await bench(m, 'explore', 'tap');
    const dir = await ev(m, () => { const g = PHM.app.game; return g.view.screenDir(PHM.E.ai(g.s, g.d, 0)[1]); });
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    await touch('touchStart', [195, 400]); for (let i = 1; i <= 6; i++) await touch('touchMove', [195 + dx * i * 15, 400 + dy * i * 15]); await touch('touchEnd');
    await moves(m, 1); await quit(m, 'tap');

    // hold a finger down for a long pulse, and on a dial to keep turning
    await bench(m, 'pulse', 'tap'); await play(m, { how: 'tap', max: 4 });
    await wait(m, () => PHM.app.game.view.t.rest <= 0);
    const b = await mid('#press');
    await touch('touchStart', b); await wait(m, () => PHM.app.game.view.t.held > 0.35); await touch('touchEnd');
    await wait(m, () => PHM.app.game.s.b === 4); await quit(m, 'tap');
    await bench(m, 'balance', 'tap');
    const up = await ev(m, () => { const g = PHM.app.game, [, i, y] = PHM.E.ai(g.s, g.d, 0); return `[data-d="${i}"] [data-b="${y % 2}"]`; });
    await touch('touchStart', await mid(up)); await moves(m, 2); await touch('touchEnd');
    const held = (await state(m)).n; await m.waitForTimeout(400); assert.equal((await state(m)).n, held);

    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => document.getElementById('hud').classList.contains('flank'));
    await play(m, { how: 'tap', max: 3 });
    await quit(m, 'tap');
    await m.tap('#live'); await m.tap('#go'); await screen(m, 'play'); await ready(m); await wait(m, () => document.body.dataset.net === 'off');
    await m.tap('#call'); await m.tap('[data-call="2"]'); await wait(m, () => document.getElementById('h-say').textContent.includes('Got it'));
    await m.context().close();
    console.log('touch: scrolling, story, look, pinch, two-finger chords, swipe, holds, landscape, offline OK');
  }

  if (want('devices')) {
    const profile = (name, width, height) => ({ ...pw.devices[name], viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const list = webkit ? [['iPhone 13', 390, 664], ['iPhone 13 landscape', 750, 342], ['iPad (gen 7)', 810, 1080]] : [['Pixel 7', 412, 839], ['Pixel 7 landscape', 863, 360], ['Galaxy Tab S4', 712, 1138]];
    for (const [name, w, h] of list) {
      const m = await open(profile(name, w, h), { offline: true });
      await m.tap('#play'); await talk(m); await voiced(m);
      await next(m, 'tap'); await toBrief(m, 'tap'); await m.tap('#go'); await screen(m, 'play'); await ready(m);
      await hurry(m); await play(m, { how: 'tap', max: 4 }); await moves(m, 4);
      await quit(m, 'tap'); assert.match(await m.textContent('#play'), /in progress/);
      for (const id of ['vocab', 'needle', 'seal']) { await bench(m, id, 'tap'); await solved(m, 'tap'); }
      await bench(m, 'steer', 'tap'); await play(m, { how: 'tap', max: 3 });
      await m.tap('#rules'); await m.tap('#dlg-close'); await wait(m, () => !document.querySelector('dialog[open]'));
      await quit(m, 'tap');
      await m.tap('#live'); await m.tap('#go'); await ready(m); await play(m, { how: 'tap' });
      await sheet(m, 'result'); await m.tap('#alt1'); await screen(m, 'title');
      await m.context().close();
      console.log(`${engine} ${name}: story, expedition, conversation, search, experiment, calibration, flight and joint mission by touch OK`);
    }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await hurry(p1); await hurry(p2);
    await p1.click('#live'); await p1.click('#go'); await screen(p1, 'play'); await wait(p1, () => document.body.dataset.net === 'waiting');
    assert.equal(await ev(p1, () => PHM.app.crew.live), false);
    await p2.click('#live'); await p2.click('#role1'); await p2.click('#go');
    const paired = () => Promise.all([p1, p2].map(p => wait(p, () => { const c = PHM.app.crew; return document.body.dataset.net === 'live' && c.live && c.mounted === c.gen && !c.game.loading; })));
    await paired();
    assert.equal((await state(p1)).me, 0); assert.equal((await state(p2)).me, 1);
    assert.match(await p1.textContent('#net'), /Live with/);
    // the first problem is a relay: one sings, the other reads
    await p1.click('#sing'); await wait(p2, () => PHM.app.game.s.sung === 1 && document.querySelectorAll('#h-ctl .opt').length === 4);
    for (let i = 0; i < 40; i++) {
      const r = [await play(p1, { yieldOn: true, max: 5 }), await play(p2, { yieldOn: true, max: 5 })];
      if (r.some(x => x.end)) break;
    }
    for (const p of [p1, p2]) { await sheet(p, 'result'); assert.equal(await p.textContent('#sheet h2'), 'Solved together'); }
    await wait(p1, () => PHM.app.crew.world.i === 1); await paired();
    assert.equal((await state(p2)).k, 'scan');
    await p2.click('#call'); await p2.click('[data-call="2"]'); await wait(p1, () => document.getElementById('h-say').textContent.includes('Understand'));
    await play(p2, { max: 1 }); await wait(p1, () => PHM.app.game.s.ents.some(e => e.mark));
    await play(p1, { max: 1 }); await wait(p2, () => PHM.app.game.s.found === 1);
    await p2.click('#pause'); await wait(p1, () => !PHM.app.crew.live && document.body.dataset.net === 'waiting');
    await ready(p1); await play(p1, { max: 1 });
    await p2.click('#resume'); await paired();
    await p2.context().close(); await p1.context().close();
    console.log('live: local start, pairing, relay, guided search, call-outs, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'min'); await wait(q, () => PHM.app.stage.level === 'min');
    await q.selectOption('#o-quality', 'medium'); await wait(q, () => PHM.app.stage.level === 'medium');
    await q.click('#dlg-close'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await booted(f, 'trailer');
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.play('microbes', { seed: 4, gap: 0.5 }); await A.skip(2.5);
      return { s: A.state(), ents: JSON.stringify(A.game.s.ents), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('lab', 'grace@table'); const l = await A.speak('More of that', 'grace'); await A.step(); return !!l.id && l.dur > 0.5; }));
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // Every quality tier compiles its shaders and draws a picture, and shedding cost mid-scene is safe.
    const r = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=low' });
    const look = () => ev(r, async () => {
      const X = window.__TRAILER__, st = X.st; await X.step();
      const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d'); g.drawImage(st.canvas, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data; let s = 0, q = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; q += v * v; }
      const n = d.length / 4, bad = st.renderer.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length;
      return { mean: s / n, spread: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)), bad, relief: st.relief, post: !!st.post };
    });
    const fine = (l, what) => assert.ok(l.bad === 0 && l.mean > 8 && l.spread > 4, `${what}: ${JSON.stringify(l)}`);
    for (const q of ['low', 'medium', 'high']) {
      await ev(r, async q => { const X = window.__TRAILER__; X.st.setQuality(q); await X.scene('lab+rocky', 'grace@table rocky@tube', { warm: 0.2 }); }, q);
      const dressed = await ev(r, () => { const p = window.__TRAILER__.view.place; return { decals: p.decals, clutter: p.clutter, occ: !!p.occ }; });
      assert.ok(dressed.decals > 0 && dressed.clutter > 0 && dressed.occ, `${q} dressing: ${JSON.stringify(dressed)}`);
      const l = await look(); fine(l, q + ' set'); assert.equal(l.relief, q); assert.equal(l.post, q !== 'low');
      await ev(r, () => window.__TRAILER__.play('limits', { set: false })); fine(await look(), q + ' bench');
      await ev(r, () => window.__TRAILER__.play('explore', { set: false })); fine(await look(), q + ' deck');
    }
    await ev(r, () => { const st = window.__TRAILER__.st; st.ease(); st.ease(); });
    const eased = await look(); fine(eased, 'eased'); assert.equal(eased.relief, 'low');
    await ev(r, () => window.__TRAILER__.st.setQuality('min')); fine(await look(), 'min');
    await r.context().close();
    console.log(`${engine} render: low, medium and high tiers, dressing, cost shedding OK`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
