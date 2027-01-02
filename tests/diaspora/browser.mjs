// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. DIA_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.DIA_URL ?? 'http://localhost:8766/games/diaspora/';
const only = process.env.ONLY, live = !!process.env.DIA_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.DIA); }
  return p;
}
const playing = (p, id) => wait(p, id => DIA.screen === 'play' && DIA.game && (!id || DIA.game.scene.key === id) && document.getElementById('hud').dataset.state, id);
// Hurry the story along to a kind of play: 'walk', 'ask' or the id of a challenge.
const seek = async (p, to) => {
  await ev(p, to => {
    const g = DIA.game, b = new DIA.Bot(g, { talkS: 0.05 });
    const there = to === 'walk' ? () => g.mode === 'walk' : to === 'ask' ? () => g.talk?.ask : () => g.game && g.phase === 'play' && g.def.id === to;
    let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    if (!there()) throw new Error('never reached ' + to);
    g.events.push({ type: 'talkEnd' });
    if (to === 'walk') g.emit('explore', { goal: g.goal });
    else if (to === 'ask') g.emit('choice', { ask: g.talk.ask });
    else g.emit('go');
  }, to);
  await wait(p, to => to === 'walk' ? DIA.input.mode === 'walk' : to === 'ask' ? document.querySelector('#choices button') : DIA.input.mode === DIA.game.mode, to);
};
const go = async (p, id, to) => {
  await ev(p, id => { DIA.launch(id === 'run' ? 127 : DIA.SCENES.findIndex(s => s.key === id)); }, id); await playing(p, id === 'run' ? '21-pursuit' : id);
  await ev(p, () => { DIA.game.god = true; DIA.game.auto = false; });
  if (to) await seek(p, to);
};
const toSpot = p => ev(p, () => { const g = DIA.game, s = g.target, q = g.spotPos(s); g.placeAt(g.p, q.x + 0.5, q.z + 0.3); });
const speaking = p => wait(p, () => DIA.game.line && DIA.sound.voices.now?.src && DIA.sound.voices.now.v === DIA.game.line.v);
const line = p => wait(p, () => DIA.game.line && DIA.game.talk.t > 0.3 && !document.getElementById('talk').hidden);
// Where a point of the puzzle board, or the hinted mind, shows on screen once the camera has settled.
const onBoard = async (p, what) => {
  await wait(p, () => DIA.view.play?.G === DIA.game.game && (DIA.game.game.kind !== 'bridge' || DIA.view.play.nodes.length));
  await ev(p, () => { DIA.view.snap = true; }); await p.waitForTimeout(400);
  await ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  return ev(p, what => {
    const G = DIA.game.game, P = DIA.view.play, [x, y] = what === 'hint' ? P.P(G.W.nodes[G.hint]) : what === 'goal' ? [G.tx, G.ty] : what;
    const w = P.world(x, y), s = DIA.view.project(w.x, w.y, w.z); return [s.x, s.y];
  }, what);
};
const tiles = p => ev(p, () => { const G = DIA.game.game, ok = G.opts.findIndex(t => G.needs.every((c, i) => c < 0 || t[i] === c)); return { ok, bad: (ok + 1) % 3, holes: G.holes }; });
const endRun = p => ev(p, () => { const G = DIA.game.game, R = G.R; G.world.seats.find(s => s.id === 1).score = 500; R.lv = 6; R.ph = 2; R.end = G.local.now; });
const gather = p => ev(p, () => { const G = DIA.game.game, k = G.marks[0]; G.slice = k.slice; G.x = k.x; G.z = k.z; G.haz = []; });

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!DIA.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1-frame');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => DIA.view.opts.shake), 0);
    await wait(a, () => DIA.sound.c?.state === 'running' && DIA.sound.cur && Math.abs(DIA.sound.voice.gain.value - 0.55) < 0.02);

    // the journey opens in flight, with the narrator speaking over it
    await wait(a, () => DIA.input.mode === 'fly');
    await wait(a, () => DIA.game.cue && DIA.sound.voices.now?.src && DIA.sound.voices.now.v === DIA.game.cue.line.v);
    assert.deepEqual(packs, ['ch1']); assert.ok((await a.textContent('#barktext')).length > 10);
    await a.keyboard.down('KeyD'); await wait(a, () => DIA.game.game.x > 4); await a.keyboard.up('KeyD');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => DIA.game.game.boosting); await a.keyboard.up('ShiftLeft');
    await a.keyboard.press('KeyF'); await wait(a, () => DIA.game.game.slice === 1);
    await ev(a, () => DIA.game.finish()); await playing(a, '1-seed');

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a);
    assert.ok(await ev(a, () => DIA.game.talk.dur === DIA.sound.voices.len(DIA.game.line) && document.getElementById('talktext').textContent.length > 10));
    const n0 = await ev(a, () => { DIA.game.talk.t = DIA.game.talk.dur; return DIA.game.talk.n; });
    await wait(a, n => DIA.game.talk.n > n, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => DIA.game.auto), false);
    await line(a); await ev(a, () => { DIA.game.talk.t = 0; DIA.sound.say(DIA.game.line); });
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => DIA.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => DIA.prefs.voice), 0.8);
    const frozen = await ev(a, () => DIA.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => DIA.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await line(a); await a.keyboard.press('Space'); await wait(a, () => !DIA.game.talk);
    await seek(a, 'seed'); await a.keyboard.press('KeyF'); await wait(a, () => DIA.game.game.dashCd > 0);

    // walking, looking, exploring
    await go(a, '1-library'); await line(a);
    await a.keyboard.press('KeyX'); await wait(a, () => DIA.input.mode === 'walk');
    await wait(a, () => !DIA.sound.voices.speaking && DIA.view.wisps.length === 1);
    const p0 = await ev(a, () => ({ x: DIA.game.p.x, z: DIA.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(DIA.game.p.x - p.x, DIA.game.p.z - p.z) > 0.4, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => DIA.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(DIA.view.yaw - y) > 0.2, y0);
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button'); await wait(a, () => DIA.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => DIA.game.finish()); await playing(a, '1-forum');

    // a choice by number key, then the end of a chapter
    await seek(a, 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !DIA.game.talk?.ask);
    await go(a, '1-asteroid'); await ev(a, () => DIA.game.finish()); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, '2-oak'); await speaking(a);
    assert.ok(packs.includes('ch2'));

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 20);
    await a.click('[data-ch="4"]'); await a.click('[data-scene=wheel]'); await playing(a, '4-wheel');
    await seek(a, 'binary');
    await a.keyboard.down('KeyW'); await wait(a, () => DIA.game.game.thrust > 0.5); await a.keyboard.up('KeyW');
    await ev(a, () => DIA.game.game.lose('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => DIA.game.fails === 1 && DIA.game.phase !== 'lost');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !DIA.game.game);

    await go(a, '15-hall', 'well3');
    await a.keyboard.down('KeyW'); await wait(a, () => DIA.game.game.pow > 0.3); await a.keyboard.up('KeyW');
    await a.keyboard.press('Space'); await wait(a, () => DIA.game.game.flying || DIA.game.game.wait > 0);

    await go(a, '2-torus', 'torus');
    await a.keyboard.down('KeyD'); await wait(a, () => DIA.game.game.x > 0.1); await a.keyboard.up('KeyD');
    await a.click('#v-help'); await wait(a, () => DIA.game.game.helped);
    const aim = await onBoard(a, 'goal'); await a.mouse.move(...aim); await a.mouse.down();
    await wait(a, () => DIA.game.game.solved || DIA.game.game.k > 0); await a.mouse.up();
    await go(a, '9-plain', 'fiber'); await a.click('#v-alt'); await wait(a, () => DIA.game.game.w === 1);

    await go(a, '11-heart', 'carpet');
    const t = await tiles(a);
    await a.click(`#answers [data-pick="${t.bad}"]`); await wait(a, () => DIA.game.game.misses === 1 && DIA.game.game.cool <= 0);
    await a.keyboard.press(`Digit${t.ok + 1}`); await wait(a, h => DIA.game.game.holes < h, t.holes);

    await go(a, '3-tree', 'chain');
    await a.keyboard.press('KeyD'); await a.keyboard.press('Space'); await wait(a, () => DIA.game.game.used === 1);
    await a.click('#v-alt'); await wait(a, () => DIA.game.game.used === 0);
    await a.click('#v-help'); await wait(a, () => DIA.game.game.hint >= 0);
    await a.mouse.click(...await onBoard(a, 'hint')); await wait(a, () => DIA.game.game.used === 1);
    await a.keyboard.press('Backspace'); await wait(a, () => DIA.game.game.used === 0);

    await go(a, '11-hyper', 'walk'); await a.keyboard.press('KeyF'); await wait(a, () => DIA.game.st.slice === 1);
    await go(a, '5-storm', 'walk'); await a.keyboard.press('KeyF'); await wait(a, () => DIA.game.dashCd > 0);
    await go(a, '8-garden', 'walk'); await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => DIA.game.st.rush === 1); await a.keyboard.up('ShiftLeft');

    await go(a, '20-home'); await ev(a, () => DIA.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    await a.click('#expedition'); await playing(a, '21-pursuit'); await wait(a, () => DIA.input.mode === 'pursuit');
    await a.keyboard.press('KeyF'); await wait(a, () => DIA.game.game.slice === 1);
    await a.keyboard.press('Space'); await wait(a, () => DIA.game.game.dashCd > 0);
    await gather(a); await wait(a, () => DIA.game.score >= 100);
    await endRun(a); await a.waitForSelector('#result:not([hidden])');
    assert.ok(await ev(a, () => DIA.progress.run >= 500));
    await a.click('#rgo'); await wait(a, () => DIA.input.mode === 'pursuit' && DIA.game.game.R.lv === 1);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /4\/93 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, flight, shift, dash, dialogue, movement, look, journal, pause, choice, orbit, retry, tune, tiles, bridge, rush, ending, pursuit, saves OK');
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
    await m.tap('#play'); await playing(m, '1-frame');
    await wait(m, () => document.getElementById('net').textContent === 'Offline' && DIA.input.mode === 'fly');

    // steer, rush and shift at once
    const rush = await mid('#t-rush', 1), alt = await mid('#t-alt', 2);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], rush);
    await wait(m, () => DIA.game.game.x > 3 && DIA.game.game.boosting);
    assert.equal(await m.getAttribute('#t-rush', 'aria-pressed'), 'true');
    await touch('touchStart', [140, 700], rush, alt); await wait(m, () => DIA.game.game.slice === 1);
    await touch('touchEnd'); await wait(m, () => DIA.input.touch.x === 0 && !DIA.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => DIA.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '1-forum'); await speaking(m);
    await line(m); const i0 = await ev(m, () => DIA.game.talk.n);
    await m.tap('#next'); await wait(m, i => DIA.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await wait(m, () => DIA.input.mode === 'walk');

    const y0 = await ev(m, () => DIA.view.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(DIA.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await seek(m, 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !DIA.game.talk?.ask);

    await go(m, '15-hall', 'well3');
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await wait(m, () => DIA.game.game.pow > 0.3 && DIA.game.game.rt > 0.4); await touch('touchEnd');
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => DIA.game.game.flying || DIA.game.game.wait > 0);

    await go(m, '2-torus', 'torus');
    const [gx, gy] = await onBoard(m, 'goal');
    await touch('touchStart', [gx - 30, gy]); await touch('touchMove', [gx - 10, gy]); await touch('touchMove', [gx, gy]);
    await wait(m, () => DIA.game.game.solved || DIA.game.game.k > 0); await touch('touchEnd');

    await go(m, '11-heart', 'carpet'); const t = await tiles(m);
    await m.tap(`#answers [data-pick="${t.ok}"]`); await wait(m, h => DIA.game.game.holes < h, t.holes);
    await go(m, '3-tree', 'chain');
    await m.tap('#v-help'); await wait(m, () => DIA.game.game.hint >= 0);
    await touch('touchStart', await onBoard(m, 'hint')); await touch('touchEnd'); await wait(m, () => DIA.game.game.used === 1);
    await m.tap('#v-alt'); await wait(m, () => DIA.game.game.used === 0);

    await go(m, '8-garden', 'walk'); await toSpot(m); await m.waitForSelector('#prompt:not([hidden])');
    await touch('touchStart', await mid('#prompt')); await wait(m, () => DIA.game.st.rush === 1); await touch('touchEnd');
    await wait(m, () => !DIA.input.touch.held.size && !DIA.game.st.rush);
    await go(m, '11-hyper', 'walk');
    await touch('touchStart', await mid('#t-alt')); await touch('touchEnd'); await wait(m, () => DIA.game.st.slice === 1);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => DIA.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => DIA.hud.w === 844);
    for (const id of ['#t-alt', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="20"]'); await m.tap('[data-scene=home]'); await playing(m, '20-home');
    await m.context().close();
    console.log('touch: scrolling, steer+rush+shift, cancel, dialogue, look, choice, orbit, tune, tiles, bridge, rush, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.DIA_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'vitals', 'banner', 'hint', 'caption', 'target', 'score', 'party', 'feed', 'warn', 'word', 'bark', 'meterbox', 'prompt', 'said', 'choices', 'talkbar', 'verbs', 'stick', 't-act', 't-alt', 't-rush', 'pause', 'journalbtn', 'net']
        .map($).filter(e => seen(e) && box(e).width > 0 && box(e).height > 0 && !e.closest('#left.titled > #tl'));
      for (const e of parts) {
        const r = box(e);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        if (hit(r, core, 0)) out.push(`${name(e)} in the middle`);
        for (const f of parts) if (f !== e && parts.indexOf(f) > parts.indexOf(e) && !e.contains(f) && !f.contains(e) && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      // panels with controls are anchored to one edge
      for (const e of [$('quizbox'), document.querySelector('#result .panel')].filter(seen)) {
        const r = box(e), gap = Math.min(r.left, W - r.right, H - r.bottom);
        if (gap > Math.max(W, H) * 0.08) out.push(`${name(e)} floats away from the edge`);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        for (const f of parts) if (hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b)) continue;
        const r = box(b), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!b.contains(at)) out.push(`${name(b)} covered`);
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    };
    const company = on => {
      const h = DIA.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here · 40%</span></li><li><span>Bo</span><span>The backward wheel</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    // the longest line spoken during each kind of play
    let longest;
    const states = [
      ['1-forum', null, 'line'], ['1-forum', 'ask', 'ask'], ['1-library', 'walk', 'walk'], ['1-library', 'walk', 'near'], ['11-hyper', 'walk', 'slices'], ['8-garden', 'walk', 'rush'], ['1-chase', 'walk', 'chase'],
      ['20-ascent', 'ascent', 'fly'], ['9-plain', 'fiber', 'tune'], ['4-wheel', 'binary', 'orbit'], ['15-hall', 'well3', 'launch'], ['16-chain', 'clones', 'bridge'], ['11-heart', 'carpet', 'tiles'], ['run', 'expedition', 'pursuit'], ['1-asteroid', null, 'result'],
    ];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = DIA.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) DIA.view.R.render = () => {}; }, !!shots);
      if (!longest) longest = await ev(p, async () => {
        const { loadScene } = await import('./js/campaign.js'), out = {};
        for (const s of DIA.SCENES) for (const st of (await loadScene(s.i)).steps) {
          const k = st.k === 'explore' ? 'chase' : st.engine;
          for (const c of st.cues || st.chase?.at || []) if (c.t && c.t.length > (out[k]?.t.length || 0)) out[k] = { w: c.w, t: c.t, m: c.m };
        }
        const { loadRun } = await import('./js/campaign.js');
        out.pursuit = Object.values((await loadRun()).steps[0].barks).flat().sort((a, b) => b.t.length - a.t.length)[0];
        return out;
      });
      for (const [id, to, kind] of states) {
        if (process.env.DIA_KINDS && !process.env.DIA_KINDS.split(',').includes(kind)) continue;
        if (kind !== 'near') await go(p, id, to);
        if (kind === 'line') { await line(p); await ev(p, () => { DIA.hud.text('talkwho', 'Yatima, thinking'); DIA.hud.text('talktext', 'Every citizen of Konishi begins as a single seed, a few hundred words of instruction folded into a womb of software, and grows into someone that nobody could have predicted.'); }); }
        if (kind === 'near') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); }
        if (kind === 'rush') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); await ev(p, () => { DIA.game.near.t = 1; }); }
        if (kind === 'result') { await ev(p, () => { Object.assign(DIA.game.stats, { spots: 3, secrets: 2, games: 2, gates: 9, quiz: 2, perfect: 5 }); DIA.game.finish(); }); await p.waitForSelector('#result:not([hidden])'); }
        if (to && to !== 'ask') await ev(p, ([l, kind]) => {
          const g = DIA.game, h = DIA.hud;
          h.bannerT = Math.min(h.bannerT, 0.01);
          if (l) { g.cue = { line: l, t: 0, dur: 1e6 }; h.handle(g, { type: 'cue', line: l }); }
          h.hint(document.getElementById('hint').textContent || 'Follow the mark to carry on.', 1e6);
          h.handle(g, { type: 'sfx', n: 'thunder' }); h.capT = 1e6;
          if (kind === 'bridge') { h.word('Isotope'); h.wordT = 1e6; document.getElementById('word').style.animation = 'none'; }
          if (kind === 'orbit' || kind === 'tune') { h.judge('Hold fast!', true); h.judgeT = 1e6; }
          if (kind === 'fly') { const G = g.game; G.d = G.len * 0.5; for (const q of G.gates) if (q.d < G.d) q.st = 1; G.lives = 2; G.warn = () => 'Barrier ahead. Shift!'; }
          if (kind === 'orbit') g.game.warn = () => 'A surge inward is coming';
          if (kind === 'pursuit') g.game.warn = () => 'The doorway is closing!';
        }, [longest[kind] || longest[kind === 'launch' ? 'orbit' : ''] || null, kind]);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => DIA.hud.w === w && DIA.hud.h === h, [width, height]);
          if (kind === 'fly') await ev(p, () => { const G = DIA.game.game; G.speed = G.cruise = 1; });
          if (kind === 'pursuit') await ev(p, () => { const G = DIA.game.game; G.R.end = G.local.now + 40000; G.R.need = 999; });
          if (to && to !== 'ask') await ev(p, () => { document.getElementById('feed').textContent = ''; DIA.hud.feed('Flawless +200'); });
          await frames(p); await p.waitForTimeout(shots ? 700 : 50);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
          // and again with fellow travellers in the sky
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
      for (const [name, q] of [['iPhone 14', process.env.DIA_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.DIA && DIA.demo);
        assert.equal(await ev(w, () => DIA.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invert'); await w.tap('#o-invert'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, '1-frame'); await wait(w, () => DIA.input.mode === 'fly');
        await wait(w, () => DIA.link.status === 'live');
        await wait(w, () => DIA.game.cue && DIA.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await DIA.sound.voices.decode(DIA.sound.c, DIA.game.cue.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await drag('#stickzone', 50, 0, true); await drag('#t-rush', 0, 0, true);
        await wait(w, () => DIA.game.game.x > 3 && DIA.game.game.boosting); await lift();
        await drag('#t-alt', 0, 0); await wait(w, () => DIA.game.game.slice === 1);
        await go(w, '1-forum'); await line(w);
        const i0 = await ev(w, () => DIA.game.talk.n);
        await w.tap('#next'); await wait(w, i => DIA.game.talk.n > i, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => DIA.input.mode === 'walk');
        const p0 = await ev(w, () => ({ x: DIA.game.p.x, z: DIA.game.p.z }));
        await drag('#stickzone', 0, -50, true); await wait(w, p => Math.hypot(DIA.game.p.x - p.x, DIA.game.p.z - p.z) > 0.3, p0); await lift();
        const y0 = await ev(w, () => DIA.view.yaw); await drag('#lookzone', -80, 0); await wait(w, y => Math.abs(DIA.view.yaw - y) > 0.2, y0);
        await toSpot(w); await w.tap('#prompt'); await w.waitForSelector('#talk:not([hidden])');
        await seek(w, 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !DIA.game.talk?.ask);
        await go(w, '15-hall', 'well3'); await wait(w, () => DIA.game.game.rt > 0.4); await drag('#t-act', 0, 0); await wait(w, () => DIA.game.game.flying || DIA.game.game.wait > 0);
        const press = (at, hold) => ev(w, ([x, y, hold]) => {
          const e = document.elementFromPoint(x, y), fire = type => e.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
          fire('pointerdown'); if (hold) (window.lift ||= []).push(() => fire('pointerup')); else fire('pointerup');
        }, [...at, !!hold]);
        await go(w, '2-torus', 'torus'); await press(await onBoard(w, 'goal'), true); await wait(w, () => DIA.game.game.solved || DIA.game.game.k > 0); await lift();
        await go(w, '11-heart', 'carpet'); const t = await tiles(w); await w.tap(`#answers [data-pick="${t.ok}"]`); await wait(w, h => DIA.game.game.holes < h, t.holes);
        await go(w, '3-tree', 'chain'); await w.tap('#v-help'); await wait(w, () => DIA.game.game.hint >= 0);
        await press(await onBoard(w, 'hint')); await wait(w, () => DIA.game.game.used === 1);
        await go(w, '11-hyper', 'walk'); await drag('#t-alt', 0, 0); await wait(w, () => DIA.game.st.slice === 1);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="20"]'); await w.tap('[data-scene=home]'); await playing(w, '20-home');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, every challenge, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, '1-library', 'walk'); await wait(p1, () => DIA.link.status === 'live');
    await go(p2, '1-library', 'walk');
    for (const p of [p1, p2]) { await wait(p, () => DIA.link.here.length >= 1 && DIA.view.peerFigs.has(DIA.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (DIA.game.p.x = Math.round(DIA.game.p.x) + 3));
    await wait(p1, x => DIA.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await ev(p1, () => { const g = DIA.game, f = g.encourage.bind(g); g.encourage = (...a) => { window.cheered = true; f(...a); }; });
    await p2.waitForSelector('#give:text("Send momentum")'); await p2.click('#give');
    await wait(p1, () => window.cheered);
    await wait(p1, () => DIA.link.world.light > 0 || DIA.link.world.glows > 0);
    await go(p2, '1-frame'); await wait(p1, () => [...DIA.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => DIA.link.here.length >= 1);
    const seat = await ev(p1, () => DIA.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !DIA.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => DIA.link.peers.size >= 1);
    // two travellers on one pursuit
    await go(p1, 'run', 'expedition'); await go(p2, 'run', 'expedition');
    for (const p of [p1, p2]) await wait(p, () => DIA.game.game.live && DIA.game.game.marks.length && DIA.link.here.length && DIA.view.peerFigs.has(DIA.link.here[0].id));
    await gather(p2);
    await wait(p2, () => DIA.game.score >= 100); await wait(p1, () => DIA.game.game.R.got >= 1 && DIA.game.score === 0);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, momentum, trail, follow, pause, rejoin and shared pursuit OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, '6-station'); await seek(r, 'walk');
    await ev(r, () => { const g = DIA.game; g.visit(g.target); g.skipTalk(); });
    await wait(r, () => DIA.progress.spots > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /wounded Earth/);
    await r.click('#play'); await playing(r, '6-station');
    assert.ok(await ev(r, () => DIA.game.mode === 'walk' && DIA.game.explore.spots.filter(s => s.done).length === 1));
    await ev(r, () => { const g = DIA.game; while (g.explore) { g.visit(g.target); g.skipTalk(); } g.auto = false; });
    await line(r); await ev(r, () => { DIA.game.advance(); DIA.game.advance(); });
    await line(r); const said = await ev(r, () => DIA.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, '6-station');
    assert.equal(await ev(r, () => DIA.game.line.t), said);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => DIA.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => DIA.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '1-frame'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('1-frame', { seed: 4, game: 'pursuit', skip: 2, hud: true });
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
      for (const [k, o] of Object.entries(LOOKS)) if (o.bodies || o.aurora || o.cloud) { await R.setEnv(o); if (count(R.envRT)) out.push(k); }
      for (const [id, o] of [['1-forum', { line: 'Hello, people' }], ['5-storm', { walk: true, skip: 3 }], ['run', { game: true, skip: 3 }]]) {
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
