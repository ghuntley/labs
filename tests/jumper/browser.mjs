// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. JUMPER_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.JUMPER_URL ?? 'http://localhost:8766/games/jumper/';
const only = process.env.ONLY, live = !!process.env.JUMPER_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.JUMPER); }
  return p;
}
const playing = (p, key) => wait(p, key => JUMPER.screen === 'play' && JUMPER.game?.started && (!key || (JUMPER.scene?.key || 'relay') === key) && document.getElementById('hud').dataset.mode, key);
// Open a scene at its first task of a kind, or at its first choice with 'ask'.
const go = async (p, key, to, { mortal = false } = {}) => {
  await ev(p, async ([key, to]) => {
    const { loadScene } = await import('./js/campaign.js'), s = JUMPER.SCENES.find(s => s.key === key);
    const from = to ? (await loadScene(s.i)).scene.steps.findIndex(st => (to === 'ask' ? st.ask : st.k === to)) : 0;
    if (from < 0) throw new Error(`${key} has no ${to}`);
    JUMPER.launch(s.i, from);
  }, [key, to]);
  await playing(p, key);
  await ev(p, mortal => { JUMPER.game.god = !mortal; JUMPER.game.auto = false; }, mortal);
  await wait(p, to => (to ? JUMPER.input.mode === (to === 'ask' ? 'choice' : 'play') : JUMPER.input.mode === 'talk' || JUMPER.input.mode === 'play'), to);
};
const relay = async p => { await ev(p, () => { JUMPER.launchRelay(); }); await playing(p, 'relay'); await ev(p, () => { JUMPER.game.task.grace = 1e9; }); };
const speaking = p => wait(p, () => JUMPER.game.talk && JUMPER.sound.voices.now?.src && JUMPER.sound.voices.now.v === JUMPER.game.talk.l.v);
const line = p => wait(p, () => JUMPER.game.talk?.t > 0.3 && !document.getElementById('talk').hidden);
const said = p => ev(p, () => +document.getElementById('hud').dataset.line);
const moved = (p, n) => wait(p, n => +document.getElementById('hud').dataset.line > n, n);
const px = p => ev(p, () => JUMPER.game.p.x);
const walked = (p, x0, d = 0.5) => wait(p, ([x0, d]) => Math.abs(JUMPER.game.p.x - x0) > d, [x0, d]);
const jumps = p => ev(p, () => JUMPER.game.stats.jumps);
const jumped = (p, n) => wait(p, n => JUMPER.game.stats.jumps > n, n);
const beside = p => ev(p, () => { const g = JUMPER.game, q = g.task.goals()[0], l = q.land || q; g.put(g.p, l.x, l.y); JUMPER.view.snap = true; });
// Where a point some metres ahead of Davy sits on screen.
const ahead = async (p, dx) => { await ev(p, () => { JUMPER.view.snap = true; }); await frames(p); return ev(p, dx => { const g = JUMPER.game, s = JUMPER.view.screen(g.p.x + dx, g.p.y + 0.6); return [s.x, s.y]; }, dx); };
const finish = p => ev(p, () => { const g = JUMPER.game; g.talk = g.ask = g.task = g.cue = null; g.cues = []; g.end(); });
// Stand beside someone stranded in Rescue Relay.
const toStranded = p => ev(p, () => {
  const g = JUMPER.game; let i = -1, best = -Infinity;
  const far = (a, [x, y]) => Math.hypot(a.x - x, a.y - y);
  g.folk.forEach((a, k) => { const d = far(a, g.M.sites[0]) - Math.min(...g.M.sites.slice(1).map(s => far(a, s))); if (g.w.who[k] === 0 && !g.w.bots.some(b => b.i === k) && d > best) { best = d; i = k; } });
  g.put(g.p, g.folk[i].x, g.folk[i].y); g.task.grace = 1e9; return i;
});
const toSite = p => ev(p, () => { const g = JUMPER.game, s = g.task.exit(); g.put(g.p, s.x, s.y); });

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!JUMPER.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1-1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => JUMPER.view.opts.shake), 0);
    await wait(a, () => JUMPER.sound.c?.state === 'running' && JUMPER.sound.cur && Math.abs(JUMPER.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a); assert.deepEqual(packs, ['ch1']);
    assert.ok(await ev(a, () => JUMPER.game.talk.dur === JUMPER.sound.voices.len(JUMPER.game.talk.l) && document.getElementById('talktext').textContent === JUMPER.game.talk.l.t));
    const n0 = await said(a);
    await ev(a, () => { JUMPER.game.talk.dur = 0.1; JUMPER.sound.say(null); });
    await moved(a, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => JUMPER.game.auto), false);
    await line(a); const n1 = await said(a);
    await ev(a, () => { JUMPER.sound.say(JUMPER.game.talk.l); document.getElementById('pause').click(); }); await screen(a, 'paused');
    assert.equal(await ev(a, () => JUMPER.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => JUMPER.prefs.voice), 0.8);
    const frozen = await ev(a, () => JUMPER.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => JUMPER.game.t), frozen);
    await ev(a, () => { const v = JUMPER.sound.voices, f = v.play.bind(v); v.play = (...x) => { window.resumed = x[2].v; return f(...x); }; });
    await a.click('#resume'); await screen(a, 'play'); assert.ok(await ev(a, () => window.resumed === JUMPER.game.talk.l.v), 'the voice carries on');
    await a.keyboard.press('Space'); await moved(a, n1);
    await a.keyboard.press('KeyX'); await wait(a, () => JUMPER.input.mode === 'play');
    await wait(a, () => !JUMPER.sound.voices.speaking);
    assert.match(await a.textContent('#hint'), /Space/);

    // the first escape leads straight off the bed and into the next scene
    assert.ok(await ev(a, () => { const f = JUMPER.view.figs.get(JUMPER.game.p); return f.state === 'p:lounge' && f.book.visible && f.root.position.y > JUMPER.game.p.y + 0.4; }));
    await a.keyboard.press('Space'); await playing(a, '1-2');
    await a.keyboard.press('KeyX'); await wait(a, () => JUMPER.input.mode === 'play');
    const x0 = await px(a);
    await a.keyboard.down('KeyD'); await walked(a, x0); await a.keyboard.up('KeyD');
    await a.keyboard.press('Space'); await wait(a, () => /not learned|on foot/i.test(document.getElementById('word').textContent));
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button'); await wait(a, () => JUMPER.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // using things and holding to recall
    await go(a, '1-4', 'use'); await beside(a); await a.waitForSelector('#p-act:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await go(a, '1-5', 'recall');
    await a.keyboard.down('KeyR'); await wait(a, () => JUMPER.game.stats.jumps === 1); await a.keyboard.up('KeyR');
    await go(a, '1-7'); await finish(a); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, '2-1'); await speaking(a);
    assert.ok(packs.includes('ch2'));

    // chapters, aimed jumps, failure and skipping
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist button').count(), 20);
    await a.click('[data-ch="7"]'); await a.click('[data-scene="7-3"]'); await playing(a, '7-3');
    await wait(a, () => JUMPER.input.mode === 'play');
    const [cx, cy] = await ahead(a, 5), x1 = await px(a);
    await a.mouse.move(cx, cy); await wait(a, () => JUMPER.view.aim && !JUMPER.view.aim.why);
    await a.mouse.click(cx, cy); await jumped(a, 0); assert.ok(Math.abs(await px(a) - x1 - 5) < 1.5, 'lands where clicked');
    await wait(a, () => JUMPER.game.p.cd <= 0);
    await a.keyboard.press('Space'); await jumped(a, 1);

    await go(a, '3-7', 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !JUMPER.game.ask);
    await go(a, '3-1', 'escape', { mortal: true });
    await ev(a, () => { const g = JUMPER.game; g.fails[g.si] = 2; g.lose('Caught'); }); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => JUMPER.game.mode === 'play');
    await a.click('#pause'); await a.click('#skiptask'); await wait(a, () => JUMPER.game.done);

    await go(a, '11-2', 'take'); await a.keyboard.press('Space'); await a.waitForSelector('#p-act:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => JUMPER.game.task?.held);
    await a.keyboard.press('Space'); await wait(a, () => JUMPER.game.task?.k !== 'take' || JUMPER.game.task.gone);
    await go(a, '16-7', 'drill');
    await ev(a, () => { const t = JUMPER.game.task; t.gap = 0; const tick = t.tick.bind(t); t.tick = (dt, i) => { if (t.open > 0) t.open = 1; tick(dt, i); }; });
    await wait(a, () => JUMPER.game.task.open > 0); await a.keyboard.press('Space'); await wait(a, () => JUMPER.game.stats.perfect === 1);

    // a solo rescue
    await relay(a); await toStranded(a); await a.waitForSelector('#p-act:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => JUMPER.game.held >= 0);
    await toSite(a); await a.waitForSelector('#p-recall:not([hidden])');
    await a.keyboard.down('KeyR'); await wait(a, () => JUMPER.game.mine === 1); await a.keyboard.up('KeyR');
    const site = await ev(a, () => [1, 2, 3].find(i => JUMPER.game.w.sites & (1 << i)));
    await a.keyboard.press(`Digit${site + 1}`); await wait(a, () => JUMPER.game.dist(JUMPER.game.safeZone) > 5);
    await ev(a, () => { JUMPER.game.w.end = JUMPER.game.now(); }); await a.waitForSelector('#result[data-kind=relay]:not([hidden])');
    await a.click('#rgo'); await wait(a, () => JUMPER.game.round === 2 && !JUMPER.game.loading && document.getElementById('result').hidden);

    await go(a, '20-9'); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /4\/159 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, escape, walking, journal, pause, recall, aimed jumps, choice, retry, takedown, reflexes, relay, ending, saves OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const tap = async (x, y) => { await touch('touchStart', [x, y]); await touch('touchEnd'); };
    const mid = async (sel, id = 1) => { await m.waitForSelector(sel); const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, '1-1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await ev(m, () => { JUMPER.game.auto = false; });
    await line(m); const i0 = await said(m);
    await m.tap('#next'); await moved(m, i0);
    await line(m); await m.tap('#skiptalk'); await wait(m, () => JUMPER.input.mode === 'play');
    await tap(300, 400); await playing(m, '1-2');
    await line(m); await m.tap('#skiptalk'); await m.waitForSelector('#touch:not([hidden])');
    const x0 = await px(m);
    await touch('touchStart', [80, 740]); await touch('touchMove', [100, 740]); await touch('touchMove', [130, 740]);
    await walked(m, x0); await touch('touchEnd'); await wait(m, () => JUMPER.input.touch.x === 0);

    await go(m, '1-4', 'use'); await beside(m); await tap(...await mid('#t-act'));
    await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await go(m, '1-5', 'recall');
    await touch('touchStart', await mid('#t-recall')); await jumped(m, 0); await touch('touchEnd');
    await wait(m, () => !JUMPER.input.touch.held.size);
    await go(m, '3-7', 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !JUMPER.game.ask);

    // tap to jump, then steer and jump at once
    await go(m, '7-3', 'go');
    await ev(m, () => { JUMPER.game.task.q = { x: 28, y: 0 }; });
    const x1 = await px(m); await tap(...await ahead(m, 3)); await jumped(m, 0); assert.ok(Math.abs(await px(m) - x1 - 3) < 1.5);
    await wait(m, () => JUMPER.game.p.cd <= 0);
    const pad = await mid('#t-jump', 1);
    await touch('touchStart', [120, 740]); await touch('touchMove', [100, 740]); await touch('touchMove', [70, 740]);
    await wait(m, () => JUMPER.game.p.vx < -1);
    await touch('touchStart', [70, 740], pad); await jumped(m, 1);
    assert.equal(await m.getAttribute('#t-jump', 'aria-pressed'), 'true'); assert.ok(await ev(m, () => JUMPER.input.touch.x < 0));
    await touch('touchEnd'); await wait(m, () => JUMPER.input.touch.x === 0 && !JUMPER.input.touch.held.size);
    await touch('touchStart', [80, 740]); await touch('touchMove', [110, 700]); await touch('touchCancel');
    await wait(m, () => JUMPER.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '2-5', 'hold'); await ev(m, () => { JUMPER.game.task.need = 1e6; });
    await touch('touchStart', await mid('#t-act')); await wait(m, () => JUMPER.game.task.v > 0.3); await touch('touchEnd');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-toggleHold'); assert.equal(await ev(m, () => JUMPER.prefs.toggleHold), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await tap(...await mid('#t-act')); await wait(m, () => JUMPER.game.task.v > 1.5);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => JUMPER.hud.w === 844);
    for (const id of ['#t-act', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await ev(m, () => { JUMPER.prefs.toggleHold = false; });
    await relay(m); await toStranded(m); await tap(...await mid('#t-act')); await wait(m, () => JUMPER.game.held >= 0);
    await toSite(m); await wait(m, () => JUMPER.game.task.canHome());
    await m.tap('#sites button >> nth=0'); await wait(m, () => JUMPER.game.mine === 1);

    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="20"]'); await m.tap('[data-scene="20-9"]'); await playing(m, '20-9');
    await m.context().close();
    console.log('touch: scrolling, dialogue, escape, walking, hold, choice, tap to jump, steer+jump, cancel, settings, landscape, relay, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.JUMPER_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'banner', 'hint', 'caption', 'note', 'score', 'party', 'feed', 'word', 'bark', 'meterbox', 'sites', 'prompts', 'said', 'choices', 'talkbar', 'stick', 't-act', 't-jump', 't-recall', 'pause', 'journalbtn', 'net']
        .map($).filter(e => seen(e) && box(e).width > 0 && box(e).height > 0 && !e.closest('#left.titled > #tl'));
      for (const e of parts) {
        const r = box(e);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        if (hit(r, core, 0)) out.push(`${name(e)} in the middle`);
        for (const f of parts) if (f !== e && parts.indexOf(f) > parts.indexOf(e) && !e.contains(f) && !f.contains(e) && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      for (const e of [document.querySelector('#result .panel')].filter(seen)) {
        const r = box(e), gap = Math.min(r.left, W - r.right, H - r.bottom);
        if (gap > Math.max(W, H) * 0.08) out.push('result floats away from the edge');
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push('result off screen');
        for (const f of parts) if (hit(r, box(f))) out.push(`result over ${name(f)}`);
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
      const h = JUMPER.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
      }
      if (!JUMPER.game.relay) $('roster').innerHTML = '<li><span>Jumper 4f2a</span><span>here · 40%</span></li><li><span>Jumper 91bc</span><span>Ch. 12</span></li>';
      h.crowd = on; h.vis('party', on || !!JUMPER.game.relay); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const states = [['1-1', null, 'line'], ['1-1', null, 'note'], ['19-9', 'ask', 'ask'], ['7-3', 'go', 'go'], ['1-4', 'use', 'use'], ['1-5', 'recall', 'recall'], ['10-1', 'sneak', 'sneak'],
      ['7-7', 'hold', 'calm'], ['3-1', 'escape', 'escape'], ['19-8', 'catch', 'catch'], ['16-1', 'fall', 'fall'], [null, null, 'relay'], ['1-7', null, 'result']];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = JUMPER.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) JUMPER.view.R.render = () => {}; }, !!shots);
      let cur = null;
      for (const [key, to, kind] of states) {
        if (kind === 'relay') await relay(p); else if (cur !== key + to) await go(p, key, to);
        cur = key + to;
        if (kind === 'line') await ev(p, () => { JUMPER.hud.bannerT = 0.01; JUMPER.hud.vis('talkwho', true); JUMPER.hud.text('talkwho', 'Detective Washburn · on the phone'); JUMPER.hud.text('talktext', 'If I could do it by accident, maybe I could do it on purpose. The kitchen. I used to sit in there telling Mom terrible jokes while she cooked.'); });
        if (kind === 'note') await ev(p, () => { JUMPER.hud.handle(JUMPER.game, { type: 'note', title: 'Stanville Public Library', text: 'A granite building from 1910 with fourteen-foot ceilings. The librarian, Ms. Tonovire, used to rehearse her tour on Davy. It is the safest place he knows.' }); JUMPER.hud.noteT = 1e6; });
        if (kind === 'use') await beside(p);
        if (kind === 'relay') await toStranded(p);
        if (kind === 'result') { await ev(p, () => { Object.assign(JUMPER.game.stats, { jumps: 9, tasks: 4, perfect: 2, chain: 3, saves: 1 }); JUMPER.game.score = 900; }); await finish(p); await p.waitForSelector('#result:not([hidden])'); }
        if ((to && to !== 'ask') || kind === 'relay') await ev(p, () => {
          const g = JUMPER.game, h = JUMPER.hud, t = g.task;
          h.bannerT = Math.min(h.bannerT, 0.01); g.cues = [];
          g.cue = { l: { w: 'millie', m: 'calm', t: 'The desert all looked alike. A bent mesquite branch. A rock with a hole in it. I learned to see the differences.' }, t: 0, dur: 1e6 };
          h.hint(document.getElementById('hint').textContent || 'Click where you want to be, or press Space.', 1e6);
          h.caption('Helicopter overhead'); h.capT = 1e6; h.word('They would see you arrive', 'bad', 1e6);
          if (t.limit) t.limit = 1e6;
          if (t.k === 'escape') t.rush = 0;
          if (t.k === 'catch') t.control = () => true;
        });
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => JUMPER.hud.w === w && JUMPER.hud.h === h, [width, height]);
          await ev(p, () => { document.getElementById('feed').textContent = ''; JUMPER.hud.feed('Jumper 4f2a jumped in'); });
          await frames(p); await p.waitForTimeout(shots ? 700 : 50);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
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
      for (const [name, q] of [['iPhone 14', process.env.JUMPER_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.JUMPER && JUMPER.demo);
        assert.equal(await ev(w, () => JUMPER.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-reticle'); await w.tap('#o-reticle'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, '1-1');
        await wait(w, () => JUMPER.link.status === 'live');
        await wait(w, () => JUMPER.game.talk && JUMPER.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await JUMPER.sound.voices.decode(JUMPER.sound.c, JUMPER.game.talk.l.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { JUMPER.game.auto = false; }); await line(w);
        const i0 = await said(w);
        await w.tap('#next'); await moved(w, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => JUMPER.input.mode === 'play');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold, at) => ev(w, ([sel, dx, dy, hold, at]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), [x, y] = at || [r.left + r.width / 2, r.top + r.height / 2], id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold, at]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await w.waitForSelector('#t-jump'); await drag('#t-jump', 0, 0); await playing(w, '1-2');
        await go(w, '7-3', 'go'); await ev(w, () => { JUMPER.game.task.q = { x: 28, y: 0 }; });
        await w.waitForSelector('#t-jump');
        const x0 = await px(w);
        await drag('#stickzone', 50, 0, true); await walked(w, x0); await drag('#t-jump', 0, 0); await jumped(w, 0); await lift();
        await wait(w, () => JUMPER.game.p.cd <= 0);
        const n = await jumps(w); await drag('#aimzone', 0, 0, false, await ahead(w, -3)); await jumped(w, n);
        await go(w, '1-5', 'recall'); await w.waitForSelector('#t-recall'); await drag('#t-recall', 0, 0, true); await jumped(w, 0); await lift();
        await go(w, '3-7', 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !JUMPER.game.ask);
        await relay(w); await wait(w, () => JUMPER.game.linked); await toStranded(w); await w.waitForSelector('#t-act');
        await drag('#t-act', 0, 0); await wait(w, () => JUMPER.game.held >= 0);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="20"]'); await w.tap('[data-scene="20-9"]'); await playing(w, '20-9');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, jumping, recall, relay, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, '7-3', 'go'); await wait(p1, () => JUMPER.link.status === 'live');
    await go(p2, '7-3', 'go');
    for (const p of [p1, p2]) { await wait(p, () => JUMPER.link.here.length >= 1 && JUMPER.view.peerFigs.has(JUMPER.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p1, () => { const f = JUMPER.view.peerJump.bind(JUMPER.view); JUMPER.view.peerJump = (...a) => { window.sawJump = true; f(...a); }; });
    await p2.keyboard.press('Space'); await jumped(p2, 0);
    const x = await px(p2);
    await wait(p1, x => window.sawJump && JUMPER.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await wait(p1, () => JUMPER.link.world.charge > 0 || JUMPER.link.world.surges > 0);
    await p2.waitForSelector('#give:text("Lend focus")'); await p2.click('#give');
    await wait(p1, () => JUMPER.game.aid > 0);
    await go(p2, '1-1'); await wait(p1, () => [...JUMPER.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => JUMPER.link.here.length >= 1);
    const seat = await ev(p1, () => JUMPER.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !JUMPER.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => JUMPER.link.peers.size >= 1);

    // the same two profiles crew a rescue
    await relay(p1); await relay(p2);
    for (const p of [p1, p2]) await wait(p, () => JUMPER.game.linked && JUMPER.link.here.length >= 1 && JUMPER.game.w.seats.length >= 2);
    assert.equal(await ev(p1, () => JUMPER.view.L.id), await ev(p2, () => JUMPER.view.L.id));
    const i = await toStranded(p1); await p1.waitForSelector('#p-act:not([hidden])');
    await p1.keyboard.press('KeyE');
    const me = await ev(p1, () => JUMPER.game.me);
    await wait(p2, ([i, me]) => JUMPER.game.w.who[i] === me, [i, me]);
    await toSite(p1); await p1.waitForSelector('#p-recall:not([hidden])');
    await p1.keyboard.down('KeyR'); await wait(p1, () => JUMPER.game.mine === 1); await p1.keyboard.up('KeyR');
    await wait(p2, i => JUMPER.game.w.who[i] === -1 && (JUMPER.game.w.sites & 14), i);
    await p2.click('#give'); await wait(p1, () => [...document.querySelectorAll('#feed div, #word')].some(e => e.textContent.includes('over here') && e.checkVisibility()));
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.equal(await ev(p2, () => JUMPER.game.linked), false);
    await p2.click('#resume'); await wait(p2, () => JUMPER.game.linked);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, jumps, shared focus, follow, pause, rejoin and a shared rescue OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, '1-5'); await line(r); await r.click('#skiptalk');
    await wait(r, () => JUMPER.progress.step === 4);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /Home again/);
    await r.click('#play'); await playing(r, '1-5');
    assert.equal(await ev(r, () => JUMPER.game.task?.k), 'sneak');
    await ev(r, () => { const g = JUMPER.game; g.auto = false; g.task.finish(); });
    await line(r); const text = await ev(r, () => JUMPER.game.talk.l.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, '1-5');
    assert.equal(await ev(r, () => JUMPER.game.talk.l.t), text);
    assert.ok(await ev(r, () => Math.abs(JUMPER.game.p.x - JUMPER.game.L.marks.dadroom.x) < 3), 'Davy stands where he stopped');
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => JUMPER.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => JUMPER.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '1-1'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('12-5', { seed: 4, task: 'climb', hud: true, cam: { d: [10, 14] } });
      A.skip(2); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 1.5); assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const c of browser.contexts()) for (const p of c.pages()) console.error(await p.evaluate(() => JSON.stringify({ ...document.body.dataset, ...document.getElementById('hud')?.dataset, word: document.getElementById('word')?.textContent })).catch(() => ''));
  if (errors.length) console.error(errors);
  throw e;
} finally { await browser.close(); }
