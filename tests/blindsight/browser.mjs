// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. BS_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BS_URL ?? 'http://localhost:8766/games/blindsight/';
const only = process.env.ONLY, live = !!process.env.BS_SMOKE; // smoke runs publish no scores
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
  p.setDefaultTimeout(+process.env.BS_T||60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.BS); }
  return p;
}
const playing = (p, id) => wait(p, id => BS.screen === 'play' && BS.game && (!id || BS.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
// Hurry the story along to a kind of play: 'walk', 'ask' or the id of a challenge.
const seek = async (p, to) => {
  await ev(p, to => {
    const g = BS.game, b = new BS.Bot(g, { talkS: 0.05 });
    const there = to === 'walk' ? () => g.mode === 'walk' : to === 'ask' ? () => g.talk?.ask : () => g.game && g.phase === 'play' && g.def.id === to;
    let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    if (!there()) throw new Error('never reached ' + to);
    g.events.push({ type: 'talkEnd' }); BS.view.snap = true;
    if (to === 'walk') g.emit('explore', { goal: g.goal });
    else if (to === 'ask') g.emit('choice', { ask: g.talk.ask });
    else { g.emit('gameStart', { def: g.def }); g.emit('go'); }
  }, to);
  await wait(p, to => to === 'walk' ? BS.input.mode === 'walk' : to === 'ask' ? document.querySelector('#choices button') : document.getElementById('hud').dataset.ctl && BS.input.mode === document.getElementById('hud').dataset.ctl, to);
};
const go = async (p, id, to) => {
  await ev(p, id => { BS.launch(BS.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id);
  await ev(p, () => { BS.game.god = true; BS.game.auto = false; });
  if (to) await seek(p, to);
};
const toSpot = p => ev(p, () => { const g = BS.game, s = g.target, q = g.spotPos(s); g.placeAt(g.p, q.x + 0.5, q.z + 0.3); });
// Hold a tell or a target in place so a slow test frame cannot miss it.
const holdTell = p => ev(p, () => { const G = BS.game.game; G.spawn(); G.tell.life = 1e6; G.tell.decoy = false; });
const holdFoe = p => ev(p, () => { const G = BS.game.game; G.foes.length = 0; G.spawn(); G.spawnT = 1e6; Object.assign(G.foes[0], { x0: 0.3, y0: 0.2, tx: 0.3, ty: 0.2, x: 0.3, y: 0.2, life: 1e6 }); return BS.view.fromField(0.3, 0.2); });
const holdSignal = p => ev(p, () => { const G = BS.game.game; G.drift = 0; G.age = Math.max(G.age, 0); Object.assign(G.tg, { x: -0.4, y: 0.3 }); return BS.view.fromField(-0.4, 0.3); });
const toWork = p => ev(p, () => { const g = BS.game; g.game.finish(g.game.task); const q = g.game.goal; g.placeAt(g.p, q.x + 1, q.z); });
const speaking = p => wait(p, () => BS.game.line && BS.sound.voices.now?.src && BS.sound.voices.now.v === BS.game.line.v);
const line = p => wait(p, () => BS.game.line && BS.game.talk.t > 0.3 && !document.getElementById('talk').hidden);

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!BS.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.click('#o-lock'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'yard');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => BS.view.opts.shake), 0);
    await wait(a, () => BS.sound.c?.state === 'running' && BS.sound.cur && Math.abs(BS.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a); assert.deepEqual(packs, ['ch1']);
    assert.ok(await ev(a, () => BS.game.talk.dur === BS.sound.voices.len(BS.game.line) && document.getElementById('talktext').textContent.length > 10));
    const n0 = await ev(a, () => { BS.game.talk.t = BS.game.talk.dur; return BS.game.talk.n; });
    await wait(a, n => BS.game.talk.n > n, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => BS.game.auto), false);
    await line(a);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => BS.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => BS.prefs.voice), 0.8);
    const frozen = await ev(a, () => BS.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => BS.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await a.keyboard.press('Space'); await wait(a, () => BS.input.mode === 'walk');
    await wait(a, () => !BS.sound.voices.speaking);

    // walking, looking
    const p0 = await ev(a, () => ({ x: BS.game.p.x, z: BS.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(BS.game.p.x - p.x, BS.game.p.z - p.z) > 0.4, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => BS.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(BS.view.yaw - y) > 0.2, y0);

    // reading topology, then exploring
    await seek(a, 'pag'); await holdTell(a); await a.keyboard.press('Space'); await wait(a, () => BS.game.game.got === 1);
    await ev(a, () => BS.game.game.ask()); await a.waitForSelector('#quiz:not([hidden])');
    await a.click('#answers [data-pick="1"]'); await wait(a, () => BS.game.game.misses === 1 && BS.game.game.wait <= 0);
    const k = await ev(a, () => BS.hud.order.indexOf(0) + 1); await a.keyboard.press(`Digit${k}`); await wait(a, () => BS.game.stats.quiz === 1);
    await seek(a, 'walk');
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => BS.game.stats.spots === 2);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    assert.ok(await a.locator('#dlg-journal .file').count() > 0, 'files are archived');
    await a.click('#dlg-journal .entry button'); await wait(a, () => BS.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await seek(a, 'fists');
    await a.keyboard.down('Space'); await wait(a, () => BS.game.game.vel > 0.1); await a.keyboard.up('Space');
    await ev(a, () => BS.game.finish()); await playing(a, 'crypt');
    await line(a); await a.keyboard.press('KeyX'); await wait(a, () => BS.game.game);
    await ev(a, () => { BS.launch(2); }); await playing(a, 'tour');
    await ev(a, () => BS.game.finish()); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, 'ward'); await speaking(a);
    assert.ok(packs.includes('ch2'));

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 14);
    await a.click('[data-ch="3"]'); await a.click('[data-scene=briefing]'); await playing(a, 'briefing');
    await seek(a, 'decoy');
    await a.click('#answers button >> nth=0'); await wait(a, () => BS.game.game.notes.length === 1 && BS.game.game.wait <= 0);
    await ev(a, () => BS.game.game.lose('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => BS.game.fails === 1 && BS.game.phase !== 'lost');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !BS.game.game);
    // a choice by number key sways the crew, and carries into the next scene
    await seek(a, 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => BS.game.crew.bates === 70);
    await a.click('#pause'); assert.equal(await a.locator('#pcrew .gauge').count(), 3); await a.click('#resume');
    await ev(a, () => BS.game.finish()); await playing(a, 'pagcall'); assert.equal(await ev(a, () => BS.game.crew.bates), 70);
    await seek(a, 'cube'); await a.click('#answers [data-pick="0"]'); await wait(a, () => BS.game.game.got === 1);

    await go(a, 'comet', 'bearing');
    let t = await holdSignal(a); await a.mouse.move(t.x, t.y, { steps: 3 }); await a.mouse.down(); await wait(a, () => BS.game.game.got === 1); await a.mouse.up();
    await a.keyboard.down('KeyD'); await wait(a, () => BS.game.game.ax > 0); await a.keyboard.up('KeyD');

    await go(a, 'night', 'saccade'); await ev(a, () => { BS.game.game.moved = true; BS.game.game.seen = null; });
    t = await holdSignal(a); await a.mouse.move(t.x, t.y); await a.mouse.click(t.x, t.y); await wait(a, () => BS.game.game.got === 1);

    await go(a, 'guns', 'calibrate'); t = await holdFoe(a); await a.mouse.click(t.x, t.y); await wait(a, () => BS.game.game.got === 1);

    await go(a, 'wave1', 'wave1');
    await a.keyboard.down('KeyD'); await wait(a, () => BS.game.game.x > 4); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => BS.game.game.boosting); await a.keyboard.up('Space');

    await go(a, 'nexus', 'nexus');
    await a.keyboard.press('KeyF'); await wait(a, () => BS.game.game.pingCd > 0);
    await toWork(a); await a.waitForSelector('#work:not([hidden])');
    await a.keyboard.down('KeyE'); await wait(a, () => BS.game.game.ti === 2); await a.keyboard.up('KeyE');

    // the drone takes the eye into Rorschach and back
    await go(a, 'orders', 'drone'); await wait(a, () => BS.view.L === BS.game.L && BS.view.L.net);
    await ev(a, () => BS.game.skipGame()); await wait(a, () => BS.view.L === BS.game.homeL); await seek(a, 'prep1');
    await a.click('#answers [data-pick="3"]'); await wait(a, () => BS.game.game.crew.gear === 1);

    await go(a, 'home'); await ev(a, () => BS.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /4\/73 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    assert.equal(await ev(a, () => BS.progress.bates), 70);
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, movement, look, archive, pause, every challenge, crew, retry, ending, saves OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    // a tap during the fling only stops it
    await ev(m, async () => { const s = document.querySelector('#dlg-help .scroll'); let y = -1; while (y !== s.scrollTop) { y = s.scrollTop; await new Promise(r => setTimeout(r, 250)); } });
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 'yard');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await ev(m, () => { BS.game.auto = false; });
    await line(m); const i0 = await ev(m, () => BS.game.talk.n);
    await m.tap('#next'); await wait(m, i => BS.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await wait(m, () => BS.input.mode === 'walk');

    const y0 = await ev(m, () => BS.view.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(BS.view.yaw - y) > 0.2, y0);

    await seek(m, 'pag'); await holdTell(m);
    await touch('touchStart', [195, 400]); await touch('touchEnd'); await wait(m, () => BS.game.game.got === 1);
    await ev(m, () => BS.game.game.ask()); await m.tap('#answers [data-pick="0"]'); await wait(m, () => BS.game.stats.quiz === 1);
    await seek(m, 'walk');
    await toSpot(m); await m.tap('#prompt'); await wait(m, () => BS.game.stats.spots === 2);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await seek(m, 'fists');
    await touch('touchStart', await mid('#stagepad')); await wait(m, () => BS.game.game.vel > 0.1); await touch('touchEnd');
    await wait(m, () => !BS.input.touch.held.size);

    await go(m, 'briefing', 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !BS.game.talk?.ask);

    // drag to a signal and hold the button with a second finger
    await go(m, 'comet', 'bearing'); let t = await holdSignal(m);
    await touch('touchStart', [195, 400]); for (let i = 1; i <= 5; i++) await touch('touchMove', [195 + (t.x - 195) * i / 5, 400 + (t.y - 400) * i / 5]);
    await touch('touchStart', [t.x, t.y], await mid('#stagebtn', 1));
    await wait(m, () => BS.game.game.got === 1); await touch('touchEnd');

    await go(m, 'night', 'saccade'); await ev(m, () => { BS.game.game.moved = true; BS.game.game.seen = null; });
    t = await holdSignal(m); await touch('touchStart', [t.x, t.y]); await touch('touchEnd'); await wait(m, () => BS.game.game.got === 1);

    await go(m, 'guns', 'calibrate'); t = await holdFoe(m);
    await touch('touchStart', [t.x, t.y]); await touch('touchEnd'); await wait(m, () => BS.game.game.got === 1);

    // steer and boost at once
    await go(m, 'wave1', 'wave1');
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], act);
    await wait(m, () => BS.game.game.x > 3 && BS.game.game.boosting);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => BS.input.touch.x === 0 && !BS.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => BS.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'room', 'chinese'); await m.tap('#answers [data-pick="0"]'); await wait(m, () => BS.game.game.got === 1);

    await go(m, 'nexus', 'nexus');
    await touch('touchStart', await mid('#t-alt')); await touch('touchEnd'); await wait(m, () => BS.game.game.pingCd > 0);
    await toWork(m); await m.waitForSelector('#t-act:not([hidden])');
    await touch('touchStart', await mid('#t-act')); await wait(m, () => BS.game.game.ti === 2); await touch('touchEnd');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => BS.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => BS.hud.w === 844);
    for (const id of ['#t-run', '#t-alt', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="14"]'); await m.tap('[data-scene=home]'); await playing(m, 'home');
    await m.context().close();
    console.log('touch: scrolling, dialogue, look, choice, every challenge, multi-touch, cancel, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.BS_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'vitals', 'banner', 'hint', 'caption', 'target', 'score', 'party', 'feed', 'warn', 'word', 'bark', 'meterbox', 'prompt', 'work', 'said', 'choices', 'talkbar', 'stagepad', 'stagebtn', 'map', 'stick', 't-act', 't-alt', 't-run', 'pause', 'journalbtn', 'net']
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
        const r = box(b), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), panel = b.closest('#quizbox');
        if (getComputedStyle(b).pointerEvents === 'none') continue;
        if (panel && r.bottom > box(panel).bottom) continue; // scrolled out of its panel
        if (!b.contains(at)) out.push(`${name(b)} covered`);
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    };
    const company = on => {
      const h = BS.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here · 40%</span></li><li><span>Bo</span><span>First descent</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    // the longest line spoken during each kind of play
    let longest;
    const states = [
      ['briefing', null, 'line'], ['briefing', 'ask', 'ask'], ['tour', 'walk', 'walk'], ['tour', 'walk', 'near'], ['first', 'cruncher', 'hold'], ['tour', 'sarasti', 'read'],
      ['briefing', 'decoy', 'synth'], ['room', 'chinese', 'room'], ['catalogue', 'prep2', 'prep'], ['street', 'firefall', 'tune'], ['lesson', 'will', 'will'], ['guns2', 'escapees', 'guard'],
      ['jack', 'jack', 'fly'], ['orbits', 'orbits', 'dive'], ['chase', 'flee', 'hunt'], ['ceasefire', null, 'result'],
    ];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = BS.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) BS.view.R.render = () => {}; }, !!shots);
      if (!longest) longest = await ev(p, async () => {
        const { loadScene } = await import('./js/campaign.js'), out = {};
        for (const s of BS.SCENES) for (const st of (await loadScene(s.i)).steps) for (const c of [...(st.cues || []), ...(st.barks || [])]) { const k = st.engine || 'walk'; if (c.t && c.t.length > (out[k]?.t.length || 0)) out[k] = { w: c.w, t: c.t, m: c.m }; }
        return { ...out, near: out.walk, will: out.blind, hunt: out.dive };
      });
      for (const [id, to, kind] of states) {
        if (kind !== 'near') await go(p, id, to);
        if (kind === 'line') { await line(p); await ev(p, () => { BS.hud.text('talkwho', 'Robert Cunningham'); BS.hud.text('talktext', 'The Historians always argued that technology is born from struggle. Whatever crosses between stars will be mean. So Earth sent a soldier along, just in case.'); }); }
        if (kind === 'near') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); }
        if (kind === 'result') { await ev(p, () => { Object.assign(BS.game.stats, { spots: 3, secrets: 2, games: 2, gates: 9, quiz: 2, perfect: 5 }); BS.game.finish(); }); await p.waitForSelector('#result:not([hidden])'); }
        if (to && to !== 'ask') await ev(p, ([l, kind]) => {
          const g = BS.game, h = BS.hud, G = g.game;
          h.bannerT = Math.min(h.bannerT, 0.01);
          if (l) { g.cue = { line: l, t: 0, dur: 1e6 }; h.handle(g, { type: 'cue', line: l }); }
          h.hint(document.getElementById('hint').textContent || 'Follow the amber mark to carry on.', 1e6);
          h.handle(g, { type: 'sfx', n: 'hiss' }); h.capT = 1e6;
          if (kind === 'read' || kind === 'will') { h.word('Motor cortex led by 450 ms'); h.wordT = 1e6; document.getElementById('word').style.animation = 'none'; }
          if (kind === 'will') G.age = -1e6;
          if (kind === 'hold') { h.judge('Hold on!', true); h.judgeT = 1e6; }
          if (kind === 'synth') { G.notes = G.words.slice(); G.ask(); }
          if (kind === 'prep') { G.spent = ['Extra shielding']; G.board(); }
          if (kind === 'dive') { G.phase = 'warn'; G.surgeT = 1e6; G.stam = 0.5; G.step = () => {}; }
          if (kind === 'hunt') { G.near = G.task; G.step = () => {}; }
          if (kind === 'guard') { G.spawn(); G.foes[0].t = G.foes[0].life * 0.8; G.step = () => {}; }
          if (kind === 'fly') G.step = () => {};
        }, [longest[kind] || null, kind]);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => BS.hud.w === w && BS.hud.h === h, [width, height]);
          if (to && to !== 'ask') await ev(p, () => { document.getElementById('feed').textContent = ''; BS.hud.feed('Flawless +200'); });
          await frames(p); await p.waitForTimeout(shots ? 700 : 50);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
          // and again with other observers on the link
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
      for (const [name, q] of [['iPhone 14', process.env.BS_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.BS && BS.demo);
        assert.equal(await ev(w, () => BS.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invert'); await w.tap('#o-invert'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, 'yard');
        await wait(w, () => BS.link.status === 'live');
        await wait(w, () => BS.game.line && BS.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await BS.sound.voices.decode(BS.sound.c, BS.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { BS.game.auto = false; }); await line(w);
        const i0 = await ev(w, () => BS.game.talk.n);
        await w.tap('#next'); await wait(w, i => BS.game.talk.n > i, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => BS.input.mode === 'walk');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        const p0 = await ev(w, () => ({ x: BS.game.p.x, z: BS.game.p.z }));
        await drag('#stickzone', 0, -50, true); await wait(w, p => Math.hypot(BS.game.p.x - p.x, BS.game.p.z - p.z) > 0.3, p0); await lift();
        const y0 = await ev(w, () => BS.view.yaw); await drag('#lookzone', -80, 0); await wait(w, y => Math.abs(BS.view.yaw - y) > 0.2, y0);
        await seek(w, 'pag'); await holdTell(w); await drag('#stage', 0, 0); await wait(w, () => BS.game.game.got === 1);
        await ev(w, () => BS.game.game.ask()); await w.tap('#answers [data-pick="0"]'); await wait(w, () => BS.game.stats.quiz === 1);
        await seek(w, 'walk'); await toSpot(w); await w.tap('#prompt'); await wait(w, () => BS.game.stats.spots === 2);
        await seek(w, 'fists'); await drag('#stage', 0, 0, true); await wait(w, () => BS.game.game.vel > 0.1); await lift();
        await go(w, 'briefing', 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !BS.game.talk?.ask);
        await go(w, 'room', 'chinese'); await w.tap('#answers [data-pick="0"]'); await wait(w, () => BS.game.game.got === 1);
        await go(w, 'comet', 'bearing'); await ev(w, () => { const G = BS.game.game; G.drift = 0; Object.assign(G.tg, { x: 0, y: 0 }); });
        await drag('#stagebtn', 0, 0, true); await wait(w, () => BS.game.game.got === 1); await lift();
        await go(w, 'wave1', 'wave1'); await drag('#stickzone', 50, 0, true); await drag('#t-act', 0, 0, true);
        await wait(w, () => BS.game.game.x > 3 && BS.game.game.boosting); await lift();
        await go(w, 'nexus', 'nexus'); await drag('#t-alt', 0, 0); await wait(w, () => BS.game.game.pingCd > 0);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="14"]'); await w.tap('[data-scene=home]'); await playing(w, 'home');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, every challenge, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'nexus', 'nexus'); await wait(p1, () => BS.link.status === 'live');
    await go(p2, 'nexus', 'nexus');
    for (const p of [p1, p2]) { await wait(p, () => BS.link.here.length >= 1 && BS.view.peerFigs.has(BS.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => { const m = BS.game.L.marks.p2; BS.game.placeAt(BS.game.p, m.x, m.z); return m.x; });
    await wait(p1, x => BS.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await p2.keyboard.press('KeyF'); await wait(p1, () => BS.game.game.ping >= 0 || BS.game.game.pingAt);
    await ev(p1, () => { const g = BS.game, f = g.encourage.bind(g); g.encourage = (...a) => { window.cheered = true; f(...a); }; });
    // a passing intrusion takes the button first; answer it and carry on
    await wait(p2, () => !BS.link.world.breach.live || (BS.link.answer(), false));
    await p2.waitForSelector('#give:text("Share telemetry")'); await p2.click('#give');
    await wait(p1, () => window.cheered);
    await wait(p1, () => BS.link.world.data > 0 || BS.link.world.rounds > 0);
    await go(p2, 'yard'); await wait(p1, () => [...BS.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => BS.link.here.length >= 1);
    const seat = await ev(p1, () => BS.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !BS.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => BS.link.peers.size >= 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, shared sonar, telemetry, consensus, follow, pause and rejoin OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, 'tour'); await seek(r, 'walk');
    await ev(r, () => { const g = BS.game; g.visit(g.target); g.skipTalk(); });
    await wait(r, () => BS.progress.spots > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /Theseus/);
    await r.click('#play'); await playing(r, 'tour');
    assert.ok(await ev(r, () => BS.game.mode === 'walk' && BS.game.explore.spots.filter(s => s.done).length === 1));
    await go(r, 'sphere');
    await ev(r, () => { const g = BS.game; g.advance(); g.advance(); });
    await line(r); const said = await ev(r, () => BS.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, 'sphere');
    assert.equal(await ev(r, () => BS.game.line.t), said);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => BS.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => BS.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'yard'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('guns2', { seed: 4, game: 'escapees', skip: 2, hud: true });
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
      const count = rt => { let n = 0; for (let f = 0; f < (rt.isWebGLCubeRenderTarget ? 6 : 1); f++) { const b = new Uint16Array(rt.width * rt.height * 4); R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b, f); for (const v of b) if ((v & 0x7c00) === 0x7c00) n++; } return n; };
      if (!R.floatOK) return [];
      const out = [];
      for (const [k, o] of Object.entries(LOOKS)) if (o.ben || o.sky === 'space' || o.sky === 'void') { await R.setEnv(o); if (count(R.envRT)) out.push(k); }
      for (const [id, o] of [['briefing', {}], ['first', { game: 'first', skip: 3 }]]) {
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
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${process.env.BS_RQ || 'high'}` });
    f.setDefaultTimeout(180000);
    await wait(f, () => window.__TRAILER__);
    const seen = await ev(f, async () => {
      const A = window.__TRAILER__, R = A.view.R, { U } = await import('./js/gfx/materials.js');
      const read = rt => { const b = new Uint16Array(rt.width * rt.height * 4); R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b, rt.isWebGLCubeRenderTarget ? 2 : undefined); return b; };
      const bad = rt => (R.floatOK && rt ? read(rt).filter(v => (v & 0x7c00) === 0x7c00).length : 0);
      const lit = () => { if (!R.floatOK) return 1; const b = read(R.envRT); let s = 0; for (let i = 1; i < b.length; i += 4 * 97) s += A.THREE.DataUtils.fromHalfFloat(b[i]); return s; };
      const out = [];
      for (const id of ['tour', 'first', 'yard']) {
        await A.scene(id, { idle: true, warm: 0.2 });
        A.skip(0.3); A.step();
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
      assert.ok(s.shaped > 0 && (s.id === 'first' || (s.props > 0 && s.decals > 0)), JSON.stringify(s));
      assert.equal(s.light, 'photo'); assert.ok(s.lit > 0, `${s.id}: environment light survives leaving an interior`);
      assert.ok(s.air, `${s.id}: light in the air`);
      assert.ok(s.carved > 0 && s.moved > 0.01, JSON.stringify(s));
    }
    await f.context().close();
    console.log('render: relief, dressing, photographed and scattered light OK');
  }
  if (want('overhaul')) {
    // The rebuilt graphics in ordinary play: authored sets, new bodies, performance, and a change of quality mid-scene.
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: `?debug&q=${process.env.BS_OQ || 'low'}` });
    f.setDefaultTimeout(150000);
    const look = () => ev(f, async () => {
      const { hub, reg } = await import('./js/gfx/core/hub.js'), V = BS.view, g = BS.game;
      const figs = [...V.figs].map(([id, x]) => ({ id, model: g.byId[id]?.model, fresh: !!x.def?.via, want: !!reg.bodies[g.byId[id]?.model], ok: [x.root.position.x, x.root.position.y, x.root.position.z].every(Number.isFinite) }));
      const c = V.R.cam.position;
      return { level: hub.level, mods: Object.keys(hub.services).length, faults: hub.errors || 0, set: !!V.sc.set, figs, cam: [c.x, c.y, c.z].every(Number.isFinite) };
    });
    const frames = n => ev(f, n => new Promise(r => { const t = () => (--n > 0 ? requestAnimationFrame(t) : r()); t(); }), n);
    const check = async id => {
      await frames(6); const s = await look();
      assert.equal(s.faults, 0, `${id}: graphics faults`); assert.equal(s.mods, 8); assert.ok(s.cam, `${id}: camera`);
      for (const x of s.figs) { assert.ok(x.ok, `${id}: ${x.id}`); if (x.want) assert.ok(x.fresh, `${id}: ${x.model} fell back`); }
      return s;
    };
    await go(f, 'briefing'); await line(f);
    assert.ok((await check('briefing')).set, 'Theseus uses its authored set');
    const n0 = await ev(f, () => BS.game.talk.n); await f.click('#next'); await wait(f, n => BS.game.talk.n > n, n0);
    // quality changes apply at once and must not break what is already built
    for (const q of ['min', 'medium', process.env.BS_OQ || 'low']) { await ev(f, q => BS.view.setQuality(q), q); await frames(4); }
    await check('briefing after switching');
    for (const [id, to] of [['faces'], ['room', 'chinese'], ['first', 'first'], ['wave1', 'wave1'], ['street']]) { await go(f, id, to); await check(id); }
    await f.click('#pause'); await f.click('#quit'); await screen(f, 'title'); await wait(f, () => BS.demo); await frames(4);
    assert.equal((await ev(f, () => document.getElementById('scene').dataset.faults)) ?? '0', '0');
    await f.context().close();
    console.log('overhaul: authored sets, new bodies, performance and live quality changes OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
