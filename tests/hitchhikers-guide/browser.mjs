// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. HG_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HG_URL ?? 'http://localhost:8766/games/hitchhikers-guide/';
const only = process.env.ONLY, live = !!process.env.HG_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.HHG); }
  return p;
}
const playing = (p, id) => wait(p, id => HHG.screen === 'play' && HHG.game && (!id || HHG.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
// Hurry the story along to a kind of play: 'walk', 'ask' or the id of a challenge.
const seek = async (p, to) => {
  await ev(p, to => {
    const g = HHG.game, b = new HHG.Bot(g, { talkS: 0.05 });
    const there = to === 'walk' ? () => g.mode === 'walk' : to === 'ask' ? () => g.talk?.ask : () => g.game && g.phase === 'play' && g.def.id === to;
    let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    if (!there()) throw new Error('never reached ' + to);
    g.events.push({ type: 'talkEnd' });
    if (to === 'walk') g.emit('explore', { goal: g.goal });
    else if (to === 'ask') g.emit('choice', { ask: g.talk.ask });
    else { g.emit('gameStart', { def: g.def }); g.emit('go'); if (g.game.q) g.emit('ask', { line: g.game.q.line }); }
  }, to);
  await wait(p, to => to === 'walk' ? HHG.input.mode === 'walk' : to === 'ask' ? document.querySelector('#choices button') : HHG.input.mode === HHG.game.mode, to);
};
const go = async (p, id, to) => {
  await ev(p, id => { HHG.launch(HHG.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id);
  await ev(p, () => { HHG.game.god = true; HHG.game.auto = false; });
  if (to) await seek(p, to);
};
const toSpot = p => ev(p, () => { const g = HHG.game, s = g.target, q = g.spotPos(s); g.placeAt(g.p, q.x + 0.5, q.z + 0.3); });
// Hold a note on the ring so a slow test frame cannot miss it.
const holdNote = p => ev(p, () => { const G = HHG.game.game, n = G.next, step = G.step.bind(G); G.step = (dt, i) => { if (!n.st) G.t = n.t; step(dt, i); }; });
const speaking = p => wait(p, () => HHG.game.line && HHG.sound.voices.now?.src && HHG.sound.voices.now.v === HHG.game.line.v);
// The button of the next item in a recipe, or of a wrong one.
const item = (p, right = true) => ev(p, right => `#mixitems [data-pick="${HHG.game.game.items.findIndex(i => (right ? i.i === HHG.game.game.n : i.i < 0))}"]`, right);
// Points along an arc on the outer ring of the dial.
const arc = (p, turn = 0.5) => ev(p, turn => {
  const b = document.getElementById('dial').getBoundingClientRect(), { inner, band, n } = HHG.hud.dialGeo, r = inner + band * (n - 0.5);
  return Array.from({ length: 6 }, (_, i) => [b.left + b.width / 2 + Math.cos(turn * i / 5) * r, b.top + b.height / 2 + Math.sin(turn * i / 5) * r]);
}, turn);
const line = p => wait(p, () => HHG.game.line && HHG.game.talk.t > 0.3 && !document.getElementById('talk').hidden);

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!HHG.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'galaxy');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => HHG.view.opts.shake), 0);
    await wait(a, () => HHG.sound.c?.state === 'running' && HHG.sound.cur && Math.abs(HHG.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a); assert.deepEqual(packs, ['ch0']);
    assert.ok(await ev(a, () => HHG.game.talk.dur === HHG.sound.voices.len(HHG.game.line) && document.getElementById('talktext').textContent.length > 10));
    await ev(a, () => { HHG.game.talk.t = HHG.game.talk.dur; });
    await wait(a, () => HHG.input.mode === 'fly');
    await a.keyboard.down('KeyD'); await wait(a, () => HHG.game.game.x > 4); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => HHG.game.game.boosting); await a.keyboard.up('Space');
    await ev(a, () => HHG.game.finish()); await playing(a, 'cafe');
    await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => HHG.game.auto), false);
    await line(a); const n1 = await ev(a, () => HHG.game.talk.n);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => HHG.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => HHG.prefs.voice), 0.8);
    const frozen = await ev(a, () => HHG.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => HHG.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await a.keyboard.press('Space'); await wait(a, n => !HHG.game.talk || HHG.game.talk.n > n, n1);
    await line(a); await a.keyboard.press('KeyX'); await wait(a, () => HHG.input.mode === 'walk');
    await wait(a, () => !HHG.sound.voices.speaking && HHG.view.wisps.length === 1);

    // walking, looking, exploring
    const p0 = await ev(a, () => ({ x: HHG.game.p.x, z: HHG.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(HHG.game.p.x - p.x, HHG.game.p.z - p.z) > 0.3, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => HHG.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(HHG.view.yaw - y) > 0.2, y0);
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button'); await wait(a, () => HHG.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => HHG.game.finish()); await playing(a, 'book');

    // questions, by mouse and by number key
    await seek(a, 'shelf');
    await a.click('#answers [data-pick="1"]'); await wait(a, () => HHG.game.game.misses === 1);
    await ev(a, () => HHG.game.skipCue()); await wait(a, () => HHG.game.game.wait <= 0);
    const k = await ev(a, () => HHG.hud.order.indexOf(0) + 1); await a.keyboard.press(`Digit${k}`); await wait(a, () => HHG.game.stats.quiz === 1);
    await ev(a, () => HHG.game.finish()); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Prologue complete/);
    await a.click('#rgo'); await playing(a, 'morning'); await speaking(a);
    assert.ok(packs.includes('ch1'));

    // a recipe, a rhythm and a choice
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 36);
    await a.click('[data-ch="2"]'); await a.click('[data-scene=pub]'); await playing(a, 'pub');
    await seek(a, 'gargle'); await a.waitForSelector('#mixitems button');
    await a.click(await item(a, false)); await wait(a, () => HHG.game.game.misses === 1);
    await a.click(await item(a)); await wait(a, () => HHG.game.game.done === 1 && document.querySelectorAll('#recipe li.done').length === 1);
    const k2 = await ev(a, () => HHG.game.game.items.findIndex(i => i.i === 1) + 1); await a.keyboard.press(`Digit${k2}`); await wait(a, () => HHG.game.game.done === 2);
    await ev(a, () => { HHG.game.game.show = 0; }); await a.click('#foldhelp'); await wait(a, () => HHG.game.game.open);
    await seek(a, 'pints'); await holdNote(a); await a.keyboard.press('Space'); await wait(a, () => HHG.game.game.got === 1);
    await ev(a, () => HHG.game.game.lose('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => HHG.game.fails === 1 && HHG.game.phase !== 'lost');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !HHG.game.game);
    await seek(a, 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !HHG.game.talk?.ask);

    await go(a, 'mud', 'mud');
    await a.keyboard.down('Space'); await wait(a, () => HHG.game.game.vel > 0.1); await a.keyboard.up('Space');

    await go(a, 'fleet', 'sensomatic'); await wait(a, () => HHG.hud.dialGeo);
    const r0 = await ev(a, () => HHG.game.game.ring.a);
    await a.keyboard.down('KeyD'); await wait(a, r => Math.abs(HHG.game.game.ring.a - r) > 0.1, r0); await a.keyboard.up('KeyD');
    const r1 = await ev(a, () => HHG.game.game.ring.a), path = await arc(a);
    await a.mouse.move(...path[0]); await a.mouse.down(); for (const q of path.slice(1)) await a.mouse.move(...q);
    await wait(a, r => Math.abs(HHG.game.game.ring.a - r) > 0.3, r1); await a.mouse.up();
    await a.keyboard.press('KeyH'); await wait(a, () => HHG.game.game.rings[0].lock);

    await go(a, 'lab', 'wire');
    await a.click('.tile >> nth=0'); await wait(a, () => HHG.game.game.moves === 1);
    await a.click('#undo'); await wait(a, () => !HHG.game.game.undo.length);
    await a.keyboard.press('Space'); await wait(a, () => HHG.game.game.moves === 2);
    await a.keyboard.press('KeyH'); await wait(a, () => HHG.game.game.misses === 1);

    await go(a, 'seafront', 'unreason');
    await a.keyboard.press('Space'); await wait(a, () => HHG.game.game.dashCd > 0);

    await go(a, 'lunchtime'); await ev(a, () => HHG.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /4\/70 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, flight, dialogue, movement, look, journal, pause, quiz, recipe, rhythm, retry, choice, hold, dial, circuit, dash, ending, saves OK');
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
    await m.tap('#play'); await playing(m, 'galaxy');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m);
    // steer and boost at once
    await seek(m, 'approach'); await ev(m, () => { HHG.game.god = true; });
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); for (const x of [110, 125, 140]) await touch('touchMove', [x, 700]);
    await touch('touchStart', [140, 700], act);
    await wait(m, () => HHG.game.game.x > 3 && HHG.game.game.boosting);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => !HHG.input.touch.x && !HHG.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => HHG.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'morning');
    await line(m); const i0 = await ev(m, () => HHG.game.talk.n);
    await m.tap('#next'); await wait(m, i => HHG.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await wait(m, () => HHG.input.mode === 'walk');

    const y0 = await ev(m, () => HHG.view.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(HHG.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, 'mud', 'mud');
    await touch('touchStart', await mid('#stagepad')); await wait(m, () => HHG.game.game.vel > 0.1); await touch('touchEnd');
    await wait(m, () => !HHG.input.touch.held.size);
    await seek(m, 'plans'); await m.tap('#answers [data-pick="0"]'); await wait(m, () => HHG.game.stats.quiz === 1);

    await go(m, 'pub', 'gargle'); await m.waitForSelector('#mixitems button');
    await m.tap(await item(m)); await wait(m, () => HHG.game.game.done === 1);
    // lines still to come after an early win can be tapped through
    await ev(m, () => HHG.game.game.win()); await line(m); await m.waitForSelector('#fold', { state: 'hidden' });
    const c0 = await ev(m, () => HHG.game.talk.n); await m.tap('#next'); await wait(m, n => HHG.game.talk.n > n, c0);
    await seek(m, 'pints'); await holdNote(m);
    await touch('touchStart', [195, 400]); await touch('touchEnd'); await wait(m, () => HHG.game.game.got === 1);
    await seek(m, 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !HHG.game.talk?.ask);

    await go(m, 'fleet', 'sensomatic'); await wait(m, () => HHG.hud.dialGeo);
    const r0 = await ev(m, () => HHG.game.game.ring.a), path = await arc(m);
    await touch('touchStart', path[0]); for (const q of path.slice(1)) await touch('touchMove', q);
    await wait(m, r => Math.abs(HHG.game.game.ring.a - r) > 0.3, r0); await touch('touchEnd');
    await wait(m, () => !HHG.input.spinning);
    await m.tap('#foldhelp'); await wait(m, () => HHG.game.game.rings[0].lock);

    await go(m, 'lab', 'wire'); await m.tap('.tile >> nth=0'); await wait(m, () => HHG.game.game.moves === 1);
    await m.tap('#undo'); await wait(m, () => !HHG.game.game.undo.length);

    await go(m, 'seafront', 'unreason');
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => HHG.game.game.dashCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => HHG.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => HHG.hud.w === 844);
    for (const id of ['#t-act', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="35"]'); await m.tap('[data-scene=lunchtime]'); await playing(m, 'lunchtime');
    await m.context().close();
    console.log('touch: scrolling, steer+boost, cancel, dialogue, look, hold, quiz, recipe, rhythm, choice, dial, circuit, dash, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.HG_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'vitals', 'banner', 'hint', 'caption', 'target', 'score', 'party', 'feed', 'warn', 'word', 'bark', 'meterbox', 'prompt', 'said', 'choices', 'talkbar', 'stagepad', 'stick', 't-act', 'pause', 'journalbtn', 'net']
        .map($).filter(e => seen(e) && box(e).width > 0 && box(e).height > 0 && !e.closest('#left.titled > #tl'));
      for (const e of parts) {
        const r = box(e);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        if (hit(r, core, 0)) out.push(`${name(e)} in the middle`);
        for (const f of parts) if (f !== e && parts.indexOf(f) > parts.indexOf(e) && !e.contains(f) && !f.contains(e) && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      // panels with controls are anchored to one edge
      for (const e of [$('quizbox'), $('foldbox'), document.querySelector('#result .panel')].filter(seen)) {
        const r = box(e), gap = Math.min(r.left, W - r.right, H - r.bottom);
        if (gap > Math.max(W, H) * 0.08) out.push(`${name(e)} floats away from the edge`);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        for (const f of parts) if (hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b)) continue;
        const r = box(b), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), clip = b.closest('.scroll');
        const away = clip && (r.top < box(clip).top || r.bottom > box(clip).bottom); // scrolled out of its panel
        if (!away && !b.contains(at)) out.push(`${name(b)} covered`);
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    };
    const company = on => {
      const h = HHG.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here · 40%</span></li><li><span>Bo</span><span>The end of the world</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    // the longest line spoken during each kind of play
    let longest;
    const states = [
      ['mud', null, 'line'], ['pub', 'ask', 'ask'], ['unveil', 'walk', 'walk'], ['unveil', 'walk', 'near'], ['mud', 'mud', 'hold'], ['poetry', 'verse', 'rhythm'],
      ['poetry', 'critique', 'quiz'], ['fjords', 'fjords', 'fold'], ['radio', 'sum', 'mix'], ['tunnels', 'brains', 'align'], ['evade', 'missiles', 'fly'], ['cops', 'barrage', 'arena'], ['drift', null, 'result'],
    ];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = HHG.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) HHG.view.R.render = () => {}; }, !!shots);
      if (!longest) longest = await ev(p, async () => {
        const { loadScene } = await import('./js/campaign.js'), out = {};
        // over questions, only the replies are spoken
        for (const s of HHG.SCENES) for (const st of (await loadScene(s.i)).steps) for (const c of st.engine === 'quiz' ? st.asks.flatMap(a => a.r.flat()) : st.cues || []) if (c.t && c.t.length > (out[st.engine]?.t.length || 0)) out[st.engine] = { w: c.w, t: c.t, m: c.m };
        return out;
      });
      for (const [id, to, kind] of states) {
        if (kind !== 'near') await go(p, id, to);
        if (kind === 'line') { await line(p); await ev(p, () => { const g = HHG.game; g.talk.line = { w: 'jeltz', m: 'tell', t: 'Man assumed he was cleverer than dolphins because he had invented the wheel, New York and wars, while dolphins merely splashed about enjoying themselves. The dolphins believed they were cleverer than man, for exactly the same reasons.' }; g.talk.dur = 1e6; HHG.hud.line(g, g.talk.line); }); }
        if (kind === 'near') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); }
        if (['fold', 'mix', 'align'].includes(kind)) await ev(p, () => { HHG.game.game.advance(); });
        if (kind === 'result') { await ev(p, () => { Object.assign(HHG.game.stats, { spots: 3, secrets: 2, games: 2, gates: 9, quiz: 2, perfect: 5 }); HHG.game.finish(); }); await p.waitForSelector('#result:not([hidden])'); }
        if (to && to !== 'ask') await ev(p, ([l, kind]) => {
          const g = HHG.game, h = HHG.hud;
          h.bannerT = Math.min(h.bannerT, 0.01);
          if (l) { g.cue = { line: l, t: 0, dur: 1e6 }; h.handle(g, { type: 'cue', line: l }); }
          h.hint(document.getElementById('hint').textContent || 'Follow the golden marker to carry on.', 1e6);
          h.handle(g, { type: 'sfx', n: 'rumble' }); h.capT = 1e6;
          if (kind === 'arena' || kind === 'fly') { h.word('Excitement'); h.wordT = 1e6; document.getElementById('word').style.animation = 'none'; }
          if (kind === 'hold') h.judge('Hold fast!', true), h.judgeT = 1e6;
          if (kind === 'fly') { g.game.d = g.game.len * 0.7; for (const q of g.game.gates) if (q.d < g.game.d) q.st = 1; for (const o of g.game.rocks) if (o.d < g.game.d) o.st = 1; }
        }, [longest[kind] || null, kind]);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => HHG.hud.w === w && HHG.hud.h === h, [width, height]);
          if (kind === 'fly') await ev(p, () => { HHG.game.game.d = Math.min(HHG.game.game.d, HHG.game.game.len * 0.8); });
          if (kind === 'arena') await ev(p, () => { const G = HHG.game.game; G.waves.length = 0; G.waves.push({ id: 999, x: G.C.x, z: G.C.z, r: 1, t: -50 }); });
          if (to && to !== 'ask') await ev(p, () => { document.getElementById('feed').textContent = ''; HHG.hud.feed('Flawless +200'); });
          await frames(p); await p.waitForTimeout(shots ? 700 : 50);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
          // and again with fellow hitchhikers aboard
          await ev(p, company, true); await frames(p);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind} with company: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}-live.png` });
          await ev(p, company, false);
        }
      }
      assert.equal(await ev(p, () => window.worldText), undefined, 'no words drawn over the world');
      await p.context().close();
    }
    assert.deepEqual([...faults], []);
    console.log('layout: edges only and reachable controls on phone, tablet and desktop, alone and in company OK');
  }

  // Safari's engine on an iPhone and an iPad, when Playwright's WebKit is installed.
  if (want('webkit') && (only || (!live && existsSync(webkit.executablePath())))) {
    const wk = await webkit.launch();
    try {
      for (const [name, q] of [['iPhone 14', process.env.HG_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.HHG && HHG.demo);
        assert.equal(await ev(w, () => HHG.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invert'); await w.tap('#o-invert'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, 'galaxy');
        await wait(w, () => HHG.link.status === 'live');
        await wait(w, () => HHG.game.line && HHG.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await HHG.sound.voices.decode(HHG.sound.c, HHG.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await go(w, 'morning'); await line(w);
        const i0 = await ev(w, () => HHG.game.talk.n);
        await w.tap('#next'); await wait(w, i => HHG.game.talk.n > i, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => HHG.input.mode === 'walk');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        const p0 = await ev(w, () => ({ x: HHG.game.p.x, z: HHG.game.p.z }));
        await drag('#stickzone', 0, -50, true); await wait(w, p => Math.hypot(HHG.game.p.x - p.x, HHG.game.p.z - p.z) > 0.3, p0); await lift();
        const y0 = await ev(w, () => HHG.view.yaw); await drag('#lookzone', -80, 0); await wait(w, y => Math.abs(HHG.view.yaw - y) > 0.2, y0);
        await toSpot(w); await w.tap('#prompt'); await w.waitForSelector('#talk:not([hidden])');
        await go(w, 'mud', 'mud'); await drag('#stage', 0, 0, true); await wait(w, () => HHG.game.game.vel > 0.1); await lift();
        await seek(w, 'plans'); await w.tap('#answers [data-pick="0"]'); await wait(w, () => HHG.game.stats.quiz === 1);
        await go(w, 'pub', 'gargle'); await w.waitForSelector('#mixitems button'); await w.tap(await item(w)); await wait(w, () => HHG.game.game.done === 1);
        await seek(w, 'pints'); await holdNote(w); await drag('#stage', 0, 0); await wait(w, () => HHG.game.game.got === 1);
        await seek(w, 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !HHG.game.talk?.ask);
        await go(w, 'fleet', 'sensomatic'); await wait(w, () => HHG.hud.dialGeo);
        const r0 = await ev(w, () => HHG.game.game.ring.a);
        await ev(w, path => path.forEach(([x, y], i) => document.getElementById('dial').dispatchEvent(new PointerEvent(i === 0 ? 'pointerdown' : i === path.length - 1 ? 'pointerup' : 'pointermove', { pointerId: 77, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }))), await arc(w));
        await wait(w, r => Math.abs(HHG.game.game.ring.a - r) > 0.2, r0);
        await go(w, 'lab', 'wire'); await w.tap('.tile >> nth=0'); await wait(w, () => HHG.game.game.moves === 1);
        await go(w, 'tunnel', 'dive'); await drag('#stickzone', 50, 0, true); await drag('#t-act', 0, 0, true);
        await wait(w, () => HHG.game.game.x > 3 && HHG.game.game.boosting); await lift();
        await go(w, 'seafront', 'unreason'); await drag('#t-act', 0, 0); await wait(w, () => HHG.game.game.dashCd > 0);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="35"]'); await w.tap('[data-scene=lunchtime]'); await playing(w, 'lunchtime');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, every challenge, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'unveil', 'walk'); await wait(p1, () => HHG.link.status === 'live');
    await go(p2, 'unveil', 'walk');
    for (const p of [p1, p2]) { await wait(p, () => HHG.link.here.length >= 1 && HHG.view.peerFigs.has(HHG.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (HHG.game.p.x = Math.round(HHG.game.p.x) + 3));
    await wait(p1, x => HHG.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await ev(p1, () => { const g = HHG.game, f = g.encourage.bind(g); g.encourage = (...a) => { window.cheered = true; f(...a); }; });
    // a poetry reading takes the button first; endure it and carry on
    await wait(p2, () => !HHG.link.world.shadow.live || (HHG.link.answer(), false));
    await p2.waitForSelector('#give:text("Share a towel")'); await p2.click('#give');
    await wait(p1, () => window.cheered);
    await wait(p1, () => HHG.link.world.light > 0 || HHG.link.world.skies > 0);
    await go(p2, 'galaxy'); await wait(p1, () => [...HHG.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => HHG.link.here.length >= 1);
    const seat = await ev(p1, () => HHG.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !HHG.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => HHG.link.peers.size >= 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, shared towel, improbability drive, follow, pause and rejoin OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, 'bay'); await seek(r, 'walk');
    await ev(r, () => { const g = HHG.game; g.visit(g.target); g.skipTalk(); });
    await wait(r, () => HHG.progress.spots > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /embarkation bay/);
    await r.click('#play'); await playing(r, 'bay');
    assert.ok(await ev(r, () => HHG.game.mode === 'walk' && HHG.game.explore.spots.filter(s => s.done).length === 1));
    await ev(r, () => { const g = HHG.game; while (g.explore) { g.visit(g.target); g.skipTalk(); if (g.talk?.ask) { g.choose(0); g.skipTalk(); } } g.auto = false; g.advance(); g.advance(); });
    await line(r); const said = await ev(r, () => HHG.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, 'bay');
    assert.equal(await ev(r, () => HHG.game.line.t), said);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => HHG.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => HHG.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'morning'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('hatch', { seed: 4, game: 'count', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('light') && !live) {
    // A single invalid pixel in the sky would black out the light of a whole scene.
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=low' });
    await wait(f, () => window.__TRAILER__);
    const bad = await ev(f, async () => {
      const A = window.__TRAILER__, R = A.view.R, { LOOKS } = await import('./js/looks.js');
      const count = rt => { const b = new Uint16Array(rt.width * rt.height * 4); R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b); let n = 0; for (const v of b) if ((v & 0x7c00) === 0x7c00) n++; return n; };
      if (!R.floatOK) return [];
      const out = [];
      for (const [k, o] of Object.entries(LOOKS)) if (o.bodies || o.dark || o.liveSky) { await R.setEnv(o); if (count(R.envRT)) out.push(k); }
      // leaving an interior, where the sky is hidden, must not leave the next place unlit
      const glow = () => { const rt = R.envRT, b = new Uint16Array(rt.width * rt.height * 4); R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b); let n = 0; for (let i = 0; i < b.length; i += 4) n += b[i + 1]; return n; };
      const looks = Object.values(LOOKS), inside = looks.find(o => o.noSky), outside = looks.find(o => !o.noSky && !o.liveSky);
      await R.setEnv(outside); await R.setEnv(outside); const lit = glow();
      await R.setEnv(inside); await R.setEnv(outside); if (!lit || Math.abs(glow() - lit) > lit * 0.02) out.push('light after an interior');
      for (const [id, o] of [['guard', { game: 'biros', skip: 3 }], ['sea', { game: 'boat', skip: 2 }], ['hold', { walk: true }]]) {
        await A.scene(id, o); A.skip(0.5); A.step(); if (count(R.post.scene)) out.push(id);
      }
      return out;
    });
    assert.deepEqual(bad, [], 'no invalid pixels');
    await f.context().close();
    console.log('light: skies and scenes render valid pixels OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
