// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. WIT_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.WIT_URL ?? 'http://localhost:8766/games/wrinkle-in-time/';
const only = process.env.ONLY, live = !!process.env.WIT_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.WIT); }
  return p;
}
const playing = (p, id) => wait(p, id => WIT.screen === 'play' && WIT.game && (!id || WIT.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
// Hurry the story along to a kind of play: 'walk', 'ask' or the id of a challenge.
const seek = async (p, to) => {
  await ev(p, to => {
    const g = WIT.game, b = new WIT.Bot(g, { talkS: 0.05 });
    const there = to === 'walk' ? () => g.mode === 'walk' : to === 'ask' ? () => g.talk?.ask : () => g.game && g.phase === 'play' && g.def.id === to;
    let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    if (!there()) throw new Error('never reached ' + to);
    g.events.push({ type: 'talkEnd' });
    if (to === 'walk') g.emit('explore', { goal: g.goal });
    else if (to === 'ask') g.emit('choice', { ask: g.talk.ask });
    else { g.emit('gameStart', { def: g.def }); g.emit('go'); if (g.game.q) g.emit('ask', { line: g.game.q.line }); }
  }, to);
  await wait(p, to => to === 'walk' ? WIT.input.mode === 'walk' : to === 'ask' ? document.querySelector('#choices button') : WIT.input.mode === WIT.game.mode, to);
};
const go = async (p, id, to) => {
  await ev(p, id => { WIT.launch(WIT.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id);
  await ev(p, () => { WIT.game.god = true; WIT.game.auto = false; });
  if (to) await seek(p, to);
};
const toSpot = p => ev(p, () => { const g = WIT.game, s = g.target, q = g.spotPos(s); g.placeAt(g.p, q.x + 0.5, q.z + 0.3); });
// Hold a note on the ring so a slow test frame cannot miss it.
const holdNote = p => ev(p, () => { const G = WIT.game.game, n = G.next, step = G.step.bind(G); G.step = (dt, i) => { if (!n.st) G.t = n.t; step(dt, i); }; });
const speaking = p => wait(p, () => WIT.game.line && WIT.sound.voices.now?.src && WIT.sound.voices.now.v === WIT.game.line.v);
const line = p => wait(p, () => WIT.game.line && WIT.game.talk.t > 0.3 && !document.getElementById('talk').hidden);

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!WIT.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'attic');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => WIT.view.opts.shake), 0);
    await wait(a, () => WIT.sound.c?.state === 'running' && WIT.sound.cur && Math.abs(WIT.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a); assert.deepEqual(packs, ['ch1']);
    assert.ok(await ev(a, () => WIT.game.talk.dur === WIT.sound.voices.len(WIT.game.line) && document.getElementById('talktext').textContent.length > 10));
    const n0 = await ev(a, () => { WIT.game.talk.t = WIT.game.talk.dur; return WIT.game.talk.n; });
    await wait(a, n => WIT.game.talk.n > n, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => WIT.game.auto), false);
    await line(a); const n1 = await ev(a, () => WIT.game.talk.n);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => WIT.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => WIT.prefs.voice), 0.8);
    const frozen = await ev(a, () => WIT.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => WIT.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await a.keyboard.press('Space'); await wait(a, n => !WIT.game.talk || WIT.game.talk.n > n, n1);
    await a.keyboard.press('KeyX'); await wait(a, () => WIT.input.mode === 'walk');
    await wait(a, () => !WIT.sound.voices.speaking && WIT.view.wisps.length === 1);

    // walking, looking, exploring
    const p0 = await ev(a, () => ({ x: WIT.game.p.x, z: WIT.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(WIT.game.p.x - p.x, WIT.game.p.z - p.z) > 0.4, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => WIT.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(WIT.view.yaw - y) > 0.2, y0);
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button'); await wait(a, () => WIT.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => WIT.game.finish()); await playing(a, 'kitchen');

    // a choice by number key, then a held challenge
    await seek(a, 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !WIT.game.talk?.ask);
    await seek(a, 'boots');
    await a.keyboard.down('Space'); await wait(a, () => WIT.game.game.vel > 0.1); await a.keyboard.up('Space');
    await ev(a, () => WIT.game.finish()); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, 'morning'); await speaking(a);
    assert.ok(packs.includes('ch2'));

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 12);
    await a.click('[data-ch="10"]'); await a.click('[data-scene=frozen]'); await playing(a, 'frozen');
    await seek(a, 'thaw'); await holdNote(a); await a.keyboard.press('Space'); await wait(a, () => WIT.game.game.got === 1);
    await ev(a, () => WIT.game.game.lose('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => WIT.game.fails === 1 && WIT.game.phase !== 'lost');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !WIT.game.game);

    await go(a, 'lab', 'math');
    await a.click('#answers [data-pick="1"]'); await wait(a, () => WIT.game.game.misses === 1 && WIT.game.game.wait <= 0);
    const k = await ev(a, () => WIT.hud.order.indexOf(0) + 1); await a.keyboard.press(`Digit${k}`); await wait(a, () => WIT.game.stats.quiz === 1);

    await go(a, 'lesson', 'skirt');
    await a.click('.tile >> nth=0'); await wait(a, () => WIT.game.game.moves === 1);
    await a.click('#undo'); await wait(a, () => !WIT.game.game.undo.length);
    await a.keyboard.press('Space'); await wait(a, () => WIT.game.game.moves === 2);
    await a.keyboard.press('KeyH'); await wait(a, () => WIT.game.game.misses === 1);

    await go(a, 'flight', 'uriel');
    await a.keyboard.down('KeyD'); await wait(a, () => WIT.game.game.x > 4); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => WIT.game.game.boosting); await a.keyboard.up('Space');

    await go(a, 'love', 'hate');
    await a.keyboard.press('Space'); await wait(a, () => WIT.game.game.dashCd > 0);

    await go(a, 'home'); await ev(a, () => WIT.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /3\/35 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, movement, look, journal, pause, choice, hold, rhythm, retry, quiz, fold, flight, dash, ending, saves OK');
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
    await m.tap('#play'); await playing(m, 'attic');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await ev(m, () => { WIT.game.auto = false; });
    await line(m); const i0 = await ev(m, () => WIT.game.talk.n);
    await m.tap('#next'); await wait(m, i => WIT.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await wait(m, () => WIT.input.mode === 'walk');

    const y0 = await ev(m, () => WIT.view.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(WIT.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, 'kitchen', 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !WIT.game.talk?.ask);
    await seek(m, 'boots');
    await touch('touchStart', await mid('#stagepad')); await wait(m, () => WIT.game.game.vel > 0.1); await touch('touchEnd');
    await wait(m, () => !WIT.input.touch.held.size);

    await go(m, 'frozen', 'thaw'); await holdNote(m);
    await touch('touchStart', [195, 400]); await touch('touchEnd'); await wait(m, () => WIT.game.game.got === 1);

    // steer and soar at once
    await go(m, 'flight', 'uriel');
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], act);
    await wait(m, () => WIT.game.game.x > 3 && WIT.game.game.boosting);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => WIT.input.touch.x === 0 && !WIT.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => WIT.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'lab', 'math'); await m.tap('#answers [data-pick="0"]'); await wait(m, () => WIT.game.stats.quiz === 1);
    await go(m, 'lesson', 'skirt'); await m.tap('.tile >> nth=0'); await wait(m, () => WIT.game.game.moves === 1);
    await m.tap('#undo'); await wait(m, () => !WIT.game.game.undo.length);

    await go(m, 'love', 'hate');
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => WIT.game.game.dashCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => WIT.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => WIT.hud.w === 844);
    for (const id of ['#t-act', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="12"]'); await m.tap('[data-scene=home]'); await playing(m, 'home');
    await m.context().close();
    console.log('touch: scrolling, dialogue, look, choice, hold, rhythm, steer+soar, cancel, quiz, fold, dash, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.WIT_SHOTS, faults = new Set();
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
        const r = box(b), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!b.contains(at)) out.push(`${name(b)} covered`);
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    };
    const company = on => {
      const h = WIT.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here · 40%</span></li><li><span>Bo</span><span>The haunted house</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    // the longest line spoken during each kind of play
    let longest;
    const states = [
      ['kitchen', null, 'line'], ['kitchen', 'ask', 'ask'], ['uriel', 'walk', 'walk'], ['uriel', 'walk', 'near'], ['kitchen', 'boots', 'hold'], ['hall', 'tables', 'rhythm'],
      ['lab', 'math', 'quiz'], ['column', 'glasses', 'fold'], ['flight', 'uriel', 'fly'], ['love', 'hate', 'arena'], ['kitchen', null, 'result'],
    ];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = WIT.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) WIT.view.R.render = () => {}; }, !!shots);
      if (!longest) longest = await ev(p, async () => {
        const { loadScene } = await import('./js/campaign.js'), out = {};
        // questions are never spoken over; their lines wait until the panel has gone
        for (const s of WIT.SCENES) for (const st of (await loadScene(s.i)).steps) for (const c of st.engine === 'quiz' ? [] : st.cues || []) if (c.t && c.t.length > (out[st.engine]?.t.length || 0)) out[st.engine] = { w: c.w, t: c.t, m: c.m };
        return out;
      });
      for (const [id, to, kind] of states) {
        if (kind !== 'near') await go(p, id, to);
        if (kind === 'line') { await line(p); await ev(p, () => { WIT.hud.text('talkwho', 'Mrs. Who'); WIT.hud.text('talktext', 'We look not at the things which are seen, but at the things which are not seen. For the things which are seen are temporal, but the things which are not seen are eternal.'); }); }
        if (kind === 'near') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); }
        if (kind === 'fold') await ev(p, () => { WIT.game.game.advance(); });
        if (kind === 'result') { await ev(p, () => { Object.assign(WIT.game.stats, { spots: 3, secrets: 2, games: 2, gates: 9, quiz: 2, perfect: 5 }); WIT.game.finish(); }); await p.waitForSelector('#result:not([hidden])'); }
        if (to && to !== 'ask') await ev(p, ([l, kind]) => {
          const g = WIT.game, h = WIT.hud;
          h.bannerT = Math.min(h.bannerT, 0.01);
          if (l) { g.cue = { line: l, t: 0, dur: 1e6 }; h.handle(g, { type: 'cue', line: l }); }
          h.hint(document.getElementById('hint').textContent || 'Follow the golden star to carry on.', 1e6);
          h.handle(g, { type: 'sfx', n: 'thunder' }); h.capT = 1e6;
          if (kind === 'arena') { h.word('Mrs. Whatsit is good'); h.wordT = 1e6; document.getElementById('word').style.animation = 'none'; }
          if (kind === 'hold') h.judge('Hold fast!', true), h.judgeT = 1e6;
          if (kind === 'fly') { g.game.d = g.game.len * 0.7; for (const q of g.game.gates) if (q.d < g.game.d) q.st = 1; g.game.air = 0.3; }
        }, [longest[kind] || null, kind]);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => WIT.hud.w === w && WIT.hud.h === h, [width, height]);
          if (kind === 'fly') await ev(p, () => { WIT.game.game.air = 0.3; WIT.game.game.d = Math.min(WIT.game.game.d, WIT.game.game.len * 0.8); });
          if (kind === 'arena') await ev(p, () => { const G = WIT.game.game; G.waves.length = 0; G.waves.push({ id: 999, x: G.C.x, z: G.C.z, r: 1, t: -50 }); });
          if (to && to !== 'ask') await ev(p, () => { document.getElementById('feed').textContent = ''; WIT.hud.feed('Flawless +200'); });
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
      for (const [name, q] of [['iPhone 14', process.env.WIT_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.WIT && WIT.demo);
        assert.equal(await ev(w, () => WIT.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invert'); await w.tap('#o-invert'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, 'attic');
        await wait(w, () => WIT.link.status === 'live');
        await wait(w, () => WIT.game.line && WIT.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await WIT.sound.voices.decode(WIT.sound.c, WIT.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { WIT.game.auto = false; }); await line(w);
        const i0 = await ev(w, () => WIT.game.talk.n);
        await w.tap('#next'); await wait(w, i => WIT.game.talk.n > i, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => WIT.input.mode === 'walk');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        const p0 = await ev(w, () => ({ x: WIT.game.p.x, z: WIT.game.p.z }));
        await drag('#stickzone', 0, -50, true); await wait(w, p => Math.hypot(WIT.game.p.x - p.x, WIT.game.p.z - p.z) > 0.3, p0); await lift();
        const y0 = await ev(w, () => WIT.view.yaw); await drag('#lookzone', -80, 0); await wait(w, y => Math.abs(WIT.view.yaw - y) > 0.2, y0);
        await toSpot(w); await w.tap('#prompt'); await w.waitForSelector('#talk:not([hidden])');
        await go(w, 'kitchen', 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !WIT.game.talk?.ask);
        await seek(w, 'boots'); await drag('#stage', 0, 0, true); await wait(w, () => WIT.game.game.vel > 0.1); await lift();
        await go(w, 'frozen', 'thaw'); await holdNote(w); await drag('#stage', 0, 0); await wait(w, () => WIT.game.game.got === 1);
        await go(w, 'lab', 'math'); await w.tap('#answers [data-pick="0"]'); await wait(w, () => WIT.game.stats.quiz === 1);
        await go(w, 'lesson', 'skirt'); await w.tap('.tile >> nth=0'); await wait(w, () => WIT.game.game.moves === 1);
        await go(w, 'flight', 'uriel'); await drag('#stickzone', 50, 0, true); await drag('#t-act', 0, 0, true);
        await wait(w, () => WIT.game.game.x > 3 && WIT.game.game.boosting); await lift();
        await go(w, 'love', 'hate'); await drag('#t-act', 0, 0); await wait(w, () => WIT.game.game.dashCd > 0);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="12"]'); await w.tap('[data-scene=home]'); await playing(w, 'home');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, every challenge, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'uriel', 'walk'); await wait(p1, () => WIT.link.status === 'live');
    await go(p2, 'uriel', 'walk');
    for (const p of [p1, p2]) { await wait(p, () => WIT.link.here.length >= 1 && WIT.view.peerFigs.has(WIT.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (WIT.game.p.x = Math.round(WIT.game.p.x) + 3));
    await wait(p1, x => WIT.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await ev(p1, () => { const g = WIT.game, f = g.encourage.bind(g); g.encourage = (...a) => { window.cheered = true; f(...a); }; });
    // a passing shadow takes the button first; answer it and carry on
    await wait(p2, () => !WIT.link.world.shadow.live || (WIT.link.answer(), false));
    await p2.waitForSelector('#give:text("Send courage")'); await p2.click('#give');
    await wait(p1, () => window.cheered);
    await wait(p1, () => WIT.link.world.light > 0 || WIT.link.world.skies > 0);
    await go(p2, 'attic'); await wait(p1, () => [...WIT.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => WIT.link.here.length >= 1);
    const seat = await ev(p1, () => WIT.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !WIT.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => WIT.link.peers.size >= 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, courage, constellation, follow, pause and rejoin OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, 'kitchen'); await seek(r, 'walk');
    await ev(r, () => { const g = WIT.game; g.visit(g.target); g.skipTalk(); });
    await wait(r, () => WIT.progress.spots > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /kitchen/);
    await r.click('#play'); await playing(r, 'kitchen');
    assert.ok(await ev(r, () => WIT.game.mode === 'walk' && WIT.game.explore.spots.filter(s => s.done).length === 1));
    await ev(r, () => { const g = WIT.game; while (g.explore) { g.visit(g.target); g.skipTalk(); if (g.talk?.ask) { g.choose(0); g.skipTalk(); } } g.auto = false; g.advance(); g.advance(); });
    await line(r); const said = await ev(r, () => WIT.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, 'kitchen');
    assert.equal(await ev(r, () => WIT.game.line.t), said);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('oldsave')) {
    // Progress and settings stored by the build before the visual overhaul.
    const old = JSON.parse(readFileSync(new URL('./v2/baseline-save.json', import.meta.url), 'utf8')), first = old.saves[0].expect;
    const ctx = await browser.newContext(small), o = await ctx.newPage();
    o.setDefaultTimeout(60000); o.on('pageerror', e => errors.push(e.message));
    await o.route(/\/(sdk|realtime)\//, r => r.abort());
    await o.addInitScript(st => { for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); }, old.storage);
    await o.goto(url + '?debug&q=min'); await screen(o, 'title'); await wait(o, () => window.WIT);
    assert.equal(await o.textContent('#playlabel'), 'Continue'); assert.equal(await o.textContent('#record'), old.label);
    assert.deepEqual(await ev(o, () => [WIT.prefs.quality, WIT.view.opts.shake, WIT.prefs.live]), ['low', 0.5, false]);
    await o.click('#play'); await playing(o, first.scene);
    assert.deepEqual(await ev(o, () => [WIT.game.si, WIT.game.mode, WIT.game.st.look]), [first.step, first.mode, first.look]);
    await ctx.close();
    console.log('oldsave: progress and settings from the baseline load OK');
  }

  if (want('seams') && !live) {
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=min' });
    await wait(f, () => window.__TRAILER__);
    const r = await ev(f, async () => {
      const A = window.__TRAILER__, v = A.view, { missing } = await import('./js/bridge/seams.js');
      await A.scene('kitchen', { line: 'Far too drafty', voice: true }); A.skip(0.5); A.step();
      const gaps = [['renderer', v.R], ['actors', v.actors], ['actor', v.figs.get('cw')], ['materials', v.mats], ['effects', v.fx], ['scenery', v.sc]].flatMap(([k, o]) => missing(k, o).map(m => k + '.' + m));
      const said = { ...v.speech.out }, line = A.game.line.v;
      // every shape and every named part of a place answers
      for (const k of ['light', 'shadow', 'veil', 'wave', 'strike', 'gate', 'beacon', 'wisp']) { const s = v.fx.shape(k, { color: 0xffc860, r: 1, seed: 1 }, v.root); v.fx.alpha(s, 0.5); v.fx.spin(s, 1); v.fx.release(s); }
      const parts = {};
      for (const [id, o, n] of [['corridor', {}, 'lift'], ['den', {}, 'song'], ['vision', { game: 'lights' }, 'disc'], ['dome', {}, 'shell'], ['flight', { game: 'uriel' }, ''], ['hill', { game: true }, '']]) {
        await A.scene(id, o); A.skip(0.3); A.step();
        if (n) { parts[n] = v.sc.has(n); v.sc.set(n, n === 'lift' ? 'alpha' : n === 'song' ? 'on' : n === 'disc' ? 'visible' : 'color', n === 'shell' ? 0xffb060 : 1, 0.5); A.step(); }
      }
      return { gaps, said, line, parts, calls: v.R.stats().calls };
    });
    assert.deepEqual(r.gaps, []); assert.equal(r.said.id, r.line); assert.ok(r.said.t > 0.4 && r.said.t < 0.7, JSON.stringify(r.said));
    assert.deepEqual(r.parts, { lift: true, song: true, disc: true, shell: true }); assert.ok(r.calls > 0);
    await f.context().close();
    console.log('seams: renderer, actors, materials, effects and scenery OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => WIT.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => WIT.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'attic'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('frozen', { seed: 4, game: 'thaw', skip: 2, hud: true });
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
      const A = window.__TRAILER__, R = A.view.R.host, { LOOKS } = await import('./js/looks.js');
      const count = rt => { // environment light lives in a cube map
        const n1 = rt.width * rt.height * 4, faces = rt.isWebGLCubeRenderTarget ? 6 : 1, b = new Uint16Array(n1 * faces); let n = 0;
        for (let i = 0; i < faces; i++) R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b.subarray(i * n1, (i + 1) * n1), faces > 1 ? i : undefined);
        for (const v of b) if ((v & 0x7c00) === 0x7c00) n++; return n;
      };
      if (!R.floatOK) return [];
      const out = [];
      for (const [k, o] of Object.entries(LOOKS)) if (o.bodies || o.dark || o.liveSky) { await R.setEnv(o); if (count(R.envRT)) out.push(k); }
      for (const [id, o] of [['uriel', { line: 'Carry them' }], ['vision', { game: 'lights', skip: 3 }]]) {
        await A.scene(id, o); A.skip(0.5); A.step(); if (count(R.post.scene)) out.push(id);
      }
      return out;
    });
    assert.deepEqual(bad, [], 'no invalid pixels');
    await f.context().close();
    console.log('light: skies and scenes render valid pixels OK');
  }
  if (want('render') && !live) {
    // Carved surfaces, dressing and the screen-space light passes, at full quality.
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${process.env.WIT_RQ || 'high'}` });
    f.setDefaultTimeout(180000);
    await wait(f, () => window.__TRAILER__);
    const seen = await ev(f, async () => {
      const A = window.__TRAILER__, R = A.view.R.host, { U } = await import('./js/gfx/materials.js');
      const read = rt => {
        const n1 = rt.width * rt.height * 4, faces = rt.isWebGLCubeRenderTarget ? 6 : 1, b = new Uint16Array(n1 * faces);
        for (let i = 0; i < faces; i++) R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b.subarray(i * n1, (i + 1) * n1), faces > 1 ? i : undefined);
        return b;
      };
      const bad = rt => (R.floatOK && rt ? read(rt).filter(v => (v & 0x7c00) === 0x7c00).length : 0);
      const lit = () => { if (!R.floatOK) return 1; const b = read(R.envRT); let s = 0; for (let i = 1; i < b.length; i += 4 * 97) s += A.THREE.DataUtils.fromHalfFloat(b[i]); return s; };
      const out = [];
      for (const id of ['attic', 'haunt', 'woods']) {
        await A.scene(id, { idle: true, warm: 0.2 });
        A.camera({ d: 2.5, h: 1.4, a: 2.6, dof: 0.5 }); A.skip(0.3); A.step();
        let shaped = 0, carved = 0;
        A.view.sc.root.traverse(o => { if (o.geometry?.attributes.aTan) { shaped++; if (/^rich[ls]?rc/.test(o.material.customProgramCacheKey())) carved++; } });
        const before = R.floatOK ? read(R.post.scene) : null, keep = U.uRelief.value.x;
        U.uRelief.value.x = 0; A.step(0); const after = R.floatOK ? read(R.post.scene) : null; U.uRelief.value.x = keep;
        let moved = 0; if (before) for (let i = 0; i < before.length; i += 4) if (before[i] !== after[i]) moved++;
        out.push({ id, shaped, carved, moved: before ? moved / (before.length / 4) : 1, ...A.view.sc.dressed, light: R.canvas.dataset.light, lit: lit(), air: !!R.post.volOn,
          bad: bad(R.post.scene) + bad(R.post.aoRT?.[1]) + bad(R.post.rayRT2) + bad(R.envRT) });
      }
      return out;
    });
    for (const s of seen) {
      assert.equal(s.bad, 0, `${s.id}: invalid pixels`);
      assert.ok(s.shaped > 0 && s.props > 0 && s.decals > 0, JSON.stringify(s));
      assert.equal(s.light, 'photo'); assert.ok(s.lit > 0, `${s.id}: environment light survives leaving an interior`);
      assert.ok(s.air, `${s.id}: light in the air`);
      if (s.id !== 'attic') assert.ok(s.carved > 0 && s.moved > 0.01, JSON.stringify(s));
    }
    await f.context().close();
    console.log('render: relief, dressing, photographed and scattered light OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
