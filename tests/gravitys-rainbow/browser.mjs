// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. GR_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const req = createRequire(import.meta.url);
const { chromium, webkit, devices } = (() => { try { return req('playwright-core'); } catch { return req('/tmp/gr/node_modules/playwright-core'); } })();
const url = process.env.GR_URL ?? 'http://localhost:8766/games/gravitys-rainbow/';
const only = process.env.ONLY, live = !!process.env.GR_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.GR); }
  return p;
}
const playing = (p, key) => wait(p, key => GR.screen === 'play' && GR.game && (!key || (GR.scene?.key || 'coop') === key) && document.getElementById('hud').dataset.mode, key);
const hold = p => ev(p, () => { GR.game.o.auto = () => false; });
// Open a scene at its first task of a kind, or at its first choice with 'ask'.
const go = async (p, key, to, { mortal = false } = {}) => {
  await ev(p, async ([key, to]) => {
    const { loadChapter } = await import('./js/core/campaign.js'), s = GR.SCENES.find(s => s.key === key);
    const from = to ? (await loadChapter(s.ch.n)).scenes[s.si].steps.findIndex(st => (to === 'ask' ? st.ask : st.k === to)) : 0;
    if (from < 0) throw new Error(`${key} has no ${to}`);
    GR.launch(s.i, from);
  }, [key, to]);
  await playing(p, key); await hold(p);
  await ev(p, mortal => { if (!mortal && GR.game.task) GR.game.task.fail = () => {}; }, mortal);
  await wait(p, to => (to === 'ask' ? GR.input.mode === 'choice' : to ? GR.input.live : GR.input.mode === 'talk' || GR.input.live), to);
};
const coop = async p => { await ev(p, () => { GR.launchCoop(); }); await playing(p, 'coop'); await ev(p, () => { GR.game.suffer = () => {}; }); };
const speaking = p => wait(p, () => GR.game.line && GR.sound.voices.now?.src && GR.sound.voices.now.v === GR.game.line.v);
const line = p => wait(p, () => GR.game.line && GR.game.lineT > 0.35 && !document.getElementById('talk').hidden);
const said = p => ev(p, () => GR.game.line?.v);
const moved = (p, v) => wait(p, v => GR.game.line?.v !== v, v);
const pos = p => ev(p, () => [GR.game.p.x, GR.game.p.z]);
const walked = (p, a, d = 0.5) => wait(p, ([a, d]) => Math.hypot(GR.game.p.x - a[0], GR.game.p.z - a[1]) > d, [a, d]);
const face = (p, o) => ev(p, o => { const g = GR.game, e = g.eye(); g.look = null; g.p.yaw = Math.atan2(o.x - e.x, o.z - e.z); g.p.pitch = Math.atan2((o.y ?? 1) - e.y, Math.hypot(o.x - e.x, o.z - e.z)); }, o);
// Stand near the first target and look at it.
const beside = async p => {
  const o = await ev(p, () => { const g = GR.game, o = g.task.targets.find(o => !o.off), q = g.world.nearest(o.x + 1.2, o.z + 0.8); Object.assign(g.p, { x: q.x, z: q.z }); return { x: o.x, y: o.y, z: o.z }; });
  await face(p, o); await wait(p, () => GR.game.task.focus); await frames(p);
  return ev(p, o => { const s = GR.view.project(o); return [s.x, s.y]; }, o);
};
const onScreen = (p, expr) => ev(p, expr => { const s = GR.view.project(new Function('t', 'return ' + expr)(GR.game.task)); return [s.x, s.y]; }, expr);
const finish = p => ev(p, () => { const g = GR.game; g.endTask(); g.line = g.ask = null; g.queue = []; g.stack = []; g.idx = g.scene.steps.length; g.advance(); });
const toRelay = p => ev(p, () => { const g = GR.game, n = g.nodes.find(n => (n.st === 0 || n.st === 1) && !g.w.bots.some(b => b.i === n.i)); Object.assign(g.p, { x: n.x, z: n.z }); return n.i; });
const pair = p => ev(p, () => { const t = GR.game.task; return t.pairs.find(q => !q.on).ab.map(k => t.targets.find(o => o.key === k).id); });
// Holds the next beat of a song on the line until it is struck.
const freezeBeat = p => ev(p, () => { const t = GR.game.task, n = t.notes.find(n => !n.hit); t.t = n.t; const tick = t.tick.bind(t); t.tick = (dt, I) => tick(n.hit ? dt : 0, I); return n.lane; });

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!GR.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.click('#o-lock'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1-1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => GR.view.comfort.shake), 0);
    await wait(a, () => GR.sound.c?.state === 'running' && Math.abs(GR.sound.A.out.voice.gain.value - 0.55) < 0.02);

    await speaking(a); assert.deepEqual(packs.sort(), ['ch0', 'ch1']);
    assert.ok(await ev(a, () => GR.game.lineDur === GR.sound.voices.len(GR.game.line) && document.getElementById('talktext').textContent === GR.game.line.t));
    const n0 = await said(a);
    await ev(a, () => { GR.game.lineDur = 0.1; GR.sound.say(null); });
    await moved(a, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => GR.prefs.auto), false);
    await line(a); const n1 = await said(a);
    await ev(a, () => { GR.sound.say(GR.game.line); document.getElementById('pause').click(); }); await screen(a, 'paused');
    assert.equal(await ev(a, () => GR.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => GR.prefs.voice), 0.8);
    const frozen = await ev(a, () => GR.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => GR.game.time), frozen);
    await ev(a, () => { const v = GR.sound.voices, f = v.play.bind(v); v.play = (...x) => { window.resumed = x[2].v; return f(...x); }; });
    await a.click('#resume'); await screen(a, 'play'); assert.ok(await ev(a, () => window.resumed === GR.game.line.v), 'the voice carries on');
    await a.keyboard.press('Space'); await moved(a, n1);
    await a.keyboard.press('KeyX'); await wait(a, () => GR.input.mode === 'walk');
    await wait(a, () => !GR.sound.voices.speaking);
    assert.match(await a.textContent('#hint'), /WASD/);

    // walk, look, pick
    const p0 = await pos(a);
    await a.keyboard.down('KeyW'); await walked(a, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => GR.game.p.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y0 => Math.abs(GR.game.p.yaw - y0) > 0.1, y0);
    await ev(a, () => { const g = GR.game; Object.assign(g.p, { x: g.task.to.x, z: g.task.to.z }); });
    await line(a); await a.keyboard.press('KeyX'); await wait(a, () => GR.game.task?.kind === 'find');
    await beside(a); await a.waitForSelector('#p-act:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => GR.game.task.n === 1);
    const [bx, by] = await beside(a); await a.mouse.click(bx, by); await wait(a, () => GR.game.task.n === 2);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button'); await wait(a, () => GR.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // finish the chapter through its scenes
    await finish(a); await playing(a, '1-2'); await hold(a);
    await a.keyboard.press('KeyX'); await wait(a, () => GR.input.mode === 'song');
    const lane = await freezeBeat(a); await a.keyboard.press(['KeyA', 'KeyS', 'KeyD'][lane]); await wait(a, () => GR.game.task.combo === 1);
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, '2-1'); await speaking(a);
    assert.ok(packs.includes('ch2'));

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist button').count(), 10);
    await a.click('[data-ch="6"]'); await a.click('[data-scene="6-3"]'); await playing(a, '6-3');
    await wait(a, () => GR.input.mode === 'steer');
    await a.keyboard.press('KeyD'); await wait(a, () => GR.game.task.lane === 2);
    await a.keyboard.press('Space'); await wait(a, () => GR.game.task.duck > 0);

    await go(a, '2-2', 'find'); await a.keyboard.down('KeyQ'); await wait(a, () => GR.game.task.targets.some(o => o.seen)); await a.keyboard.up('KeyQ');
    await go(a, '2-3', 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !GR.game.ask);
    await go(a, '3-2', 'link');
    const [c1, c2] = await pair(a);
    await a.click(`[data-clue="${c1}"]`); await wait(a, () => GR.game.task.from);
    await face(a, await ev(a, c => { const o = GR.game.task.targets[c]; return { x: o.x, y: o.y, z: o.z }; }, c2)); await frames(a);
    await a.mouse.click(...await onScreen(a, `t.targets[${c2}]`)); await wait(a, () => GR.game.task.n === 1);
    await go(a, '3-1', 'grid'); await wait(a, () => GR.game.task.live.length); await ev(a, () => { GR.game.task.live[0].life = 1e6; });
    await a.mouse.click(...await onScreen(a, 't.live[0]')); await wait(a, () => GR.game.task.plotted === 1);
    await go(a, '3-3', 'seance'); await a.keyboard.down('Space'); await wait(a, () => GR.game.task.v > 0.8); await a.keyboard.up('Space');
    await go(a, '7-1', 'fling'); await a.keyboard.press('KeyE'); await wait(a, () => GR.game.task.thrown === 1);
    await go(a, '9-2', 'circuit'); await a.keyboard.press('Space'); await wait(a, () => GR.game.task.at.id !== 0 || GR.game.task.hop);

    await go(a, '2-1', 'dodge', { mortal: true });
    await ev(a, () => GR.game.task.fail('Caught')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => GR.game.mode === 'play');
    await a.click('#pause'); await a.click('#skiptask'); await wait(a, () => GR.game.task?.kind !== 'dodge');

    await coop(a); await toRelay(a); await a.waitForSelector('#p-act:not([hidden])');
    await a.keyboard.down('KeyE'); await wait(a, () => GR.game.mine === 1); await a.keyboard.up('KeyE');
    await ev(a, () => { GR.game.w.end = GR.game.now(); }); await a.waitForSelector('#result[data-kind=coop]:not([hidden])');
    await a.click('#rgo'); await wait(a, () => GR.game.round === 2 && document.getElementById('result').hidden);

    await go(a, '10-2'); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /3\/27 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, walking, looking, picking, dossier, songs, deduction, grid, séance, ride, pies, circuit, retry, co-op, ending, saves OK');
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
    await m.waitForTimeout(1200);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, '1-1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await hold(m);
    await line(m); const i0 = await said(m);
    await m.tap('#next'); await moved(m, i0);
    await line(m); await m.tap('#skiptalk'); await m.waitForSelector('#touch:not([hidden])');
    const p0 = await pos(m);
    await touch('touchStart', [80, 740]); await touch('touchMove', [80, 720]); await touch('touchMove', [80, 690]);
    await walked(m, p0); await touch('touchEnd'); await wait(m, () => GR.input.touch.y === 0);

    await go(m, '1-1', 'find'); await beside(m); await tap(...await mid('#t-act')); await wait(m, () => GR.game.task.n === 1);
    await tap(...await beside(m)); await wait(m, () => GR.game.task.n === 2);
    await go(m, '2-3', 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !GR.game.ask);

    // steer, look and suspect at once
    await go(m, '2-2', 'find');
    await ev(m, () => { GR.game.p.yaw = Math.PI; });
    const pad = await mid('#t-alt', 1), p1 = await pos(m);
    await touch('touchStart', [100, 740]); await touch('touchMove', [100, 720]); await touch('touchMove', [100, 695]);
    await walked(m, p1, 0.3);
    await touch('touchStart', [100, 695], pad); await wait(m, () => GR.game.suspect > 0.9);
    assert.ok(await ev(m, () => GR.input.touch.y > 0));
    await touch('touchStart', [100, 695], pad, [250, 300, 2]); await touch('touchMove', [100, 695], pad, [300, 300, 2]);
    await wait(m, () => Math.abs(Math.abs(GR.game.p.yaw) - Math.PI) > 0.1);
    await touch('touchEnd'); await wait(m, () => GR.input.touch.y === 0 && !GR.input.touch.held.size);
    await touch('touchStart', [80, 740]); await touch('touchMove', [110, 700]); await touch('touchCancel');
    await wait(m, () => GR.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '1-2', 'song'); const lane = await freezeBeat(m); await tap(...await mid(`[data-act=lane${lane}]`)); await wait(m, () => GR.game.task.combo === 1);
    await go(m, '6-3', 'ride'); await touch('touchStart', [150, 400]); await touch('touchMove', [180, 400]); await touch('touchMove', [220, 400]); await touch('touchEnd'); await wait(m, () => GR.game.task.lane === 2);
    await tap(...await mid('#t-left')); await wait(m, () => GR.game.task.lane === 1);
    await go(m, '3-3', 'seance'); const nb = await m.locator('#needle').boundingBox();
    await touch('touchStart', [200, nb.y + 10]); await wait(m, () => GR.game.task.v > 0.85); await touch('touchEnd');
    await go(m, '3-2', 'link'); for (const c of await pair(m)) await m.tap(`[data-clue="${c}"]`); await wait(m, () => GR.game.task.n === 1);
    await go(m, '9-2', 'circuit'); await frames(m);
    await ev(m, () => { const t = GR.game.task, w = t.nodes.find(n => n.want), n = t.at.nb[0]; if (!n.want) { w.want = false; n.want = true; } });
    await tap(...await onScreen(m, 't.at.nb.find(n => n.want)')); await wait(m, () => GR.game.task.got === 1);
    await go(m, '7-1', 'fling'); await tap(200, 300); await wait(m, () => GR.game.task.thrown === 1);
    await go(m, '4-1', 'lure'); await tap(...await mid('#t-act')); await wait(m, () => GR.game.task.dangle);

    await go(m, '2-2', 'find');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-toggleHold'); assert.equal(await ev(m, () => GR.prefs.toggleHold), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await tap(...await mid('#t-alt')); await wait(m, () => GR.game.suspect > 0.9);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => GR.hud.w === 844);
    for (const id of ['#t-alt', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await ev(m, () => { GR.prefs.toggleHold = false; });
    await coop(m); await toRelay(m); await touch('touchStart', await mid('#t-act')); await wait(m, () => GR.game.mine === 1); await touch('touchEnd');

    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="10"]'); await m.tap('[data-scene="10-2"]'); await playing(m, '10-2');
    await m.context().close();
    console.log('touch: scrolling, dialogue, walking, tapping, steer+look+suspect, cancel, songs, swipes, dragging, settings, landscape, co-op, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.GR_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'banner', 'hint', 'caption', 'note', 'score', 'party', 'feed', 'word', 'bark', 'meterbox', 'lanes', 'hist', 'clues', 'needle', 'prompts', 'said', 'choices', 'talkbar', 'stick', 't-act', 't-alt', 't-dash', 't-left', 't-right', 'pause', 'journalbtn', 'net']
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
      const h = GR.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
      }
      if (!GR.game.coop) $('roster').innerHTML = '<li><span>Agent 4f2a</span><span>here · 40%</span></li><li><span>Agent 91bc</span><span>Ch. 9</span></li>';
      h.crowd = on; h.vis('party', on || !!GR.game.coop); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const states = [['1-1', null, 'line'], ['1-1', null, 'note'], ['2-3', 'ask', 'ask'], ['1-1', 'find', 'use'], ['1-2', 'song', 'song'], ['8-4', 'link', 'link'], ['3-1', 'grid', 'grid'],
      ['3-3', 'seance', 'seance'], ['4-1', 'lure', 'lure'], ['4-3', 'sneak', 'sneak'], ['6-3', 'ride', 'ride'], ['7-1', 'fling', 'fling'], ['9-3', 'circuit', 'circuit'], [null, null, 'coop'], ['1-2', null, 'result']];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = GR.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) GR.view.render = dt => GR.view.update(dt); }, !!shots);
      let cur = null;
      for (const [key, to, kind] of states) {
        if (kind === 'coop') await coop(p); else if (cur !== key + to) await go(p, key, to);
        cur = key + to;
        if (kind === 'line') await ev(p, () => { GR.hud.bannerT = 0.01; GR.hud.text('talkwho', 'Sir Stephen Dodson-Truck · by telephone'); GR.hud.text('talktext', 'Blodgett Waxwing. Documents, introductions, discreet exits. First rule of this business: you never see the boss, but you can always get somebody to lean on him.'); });
        if (kind === 'note') await ev(p, () => { GR.hud.handle(GR.game, { type: 'dossier', title: 'The Black Box', text: 'An unlisted component fitted to a single rocket. No drawing of it survives in any file Slothrop has seen. Every road around it leads to Nordhausen.' }); GR.hud.noteT = 1e6; });
        if (kind === 'use') await beside(p);
        if (kind === 'coop') await toRelay(p);
        if (kind === 'result') { await ev(p, () => { Object.assign(GR.game.stats, { tasks: 5, links: 3, fails: 1, skipped: 1 }); GR.game.points = 900; }); await finish(p); await p.waitForSelector('#result:not([hidden])'); }
        if ((to && to !== 'ask') || kind === 'coop') await ev(p, () => {
          const g = GR.game, h = GR.hud, t = g.task;
          h.bannerT = Math.min(h.bannerT, 0.01); g.barks = []; t.cues = [];
          g.cur = { line: { w: 'slothrop', m: 'calm', t: 'A shipping manifest. One item, no number, black housing. Destination, the Mittelwerk.' }, t: 0, dur: 1e6 };
          h.hint(document.getElementById('hint').textContent || 'Walk on.', 1e6);
          h.caption('Aeroplane approaching'); h.capT = 1e6; h.word('A voice comes through', 'bad', 1e6);
          if (t.kind === 'song') { t.li = 99; t.len = 1e6; }
          if (t.kind === 'grid') { t.hist = [40, 20, 3, 1]; h.handle(g, { type: 'histogram', hist: t.hist }); }
          if (t.kind === 'link') t.from = t.targets[0];
          if (t.kind === 'ride') t.len = 1e9;
          if (t.kind === 'fling') { t.pl.state = 'warn'; t.easy = 1e6; }
          if (t.kind === 'coop') g.w.end = g.now() + 1e7;
        });
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => GR.hud.w === w && GR.hud.h === h, [width, height]);
          await ev(p, () => { document.getElementById('feed').textContent = ''; GR.hud.feed('Agent 4f2a joined the network'); });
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
      for (const [name, q] of [['iPhone 14', process.env.GR_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.GR && GR.demo);
        assert.equal(await ev(w, () => GR.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-cine'); await w.tap('#o-cine'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, '1-1');
        await wait(w, () => GR.link.status === 'live');
        await wait(w, () => GR.game.line && GR.sound.c);
        assert.ok(await ev(w, async () => (await GR.sound.voices.decode(GR.sound.c, GR.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await hold(w); await line(w);
        const i0 = await said(w);
        await w.tap('#next'); await moved(w, i0);
        await line(w); await w.tap('#skiptalk'); await wait(w, () => GR.input.live);
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold, at) => ev(w, ([sel, dx, dy, hold, at]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), [x, y] = at || [r.left + r.width / 2, r.top + r.height / 2], id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold, at]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await w.waitForSelector('#stickzone');
        const p0 = await pos(w); await drag('#stickzone', 0, -50, true); await walked(w, p0); await lift();
        await go(w, '1-1', 'find'); await beside(w); await w.waitForSelector('#t-act'); await drag('#t-act', 0, 0); await wait(w, () => GR.game.task.n === 1);
        await go(w, '2-3', 'ask'); await w.tap('#choices button >> nth=0'); await wait(w, () => !GR.game.ask);
        await coop(w); await wait(w, () => GR.game.linked); await toRelay(w); await w.waitForSelector('#t-act');
        await drag('#t-act', 0, 0, true); await wait(w, () => GR.game.mine === 1); await lift();
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="10"]'); await w.tap('[data-scene="10-2"]'); await playing(w, '10-2');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, picking, co-op, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, '1-1', 'find'); await wait(p1, () => GR.link.status === 'live');
    await go(p2, '1-1', 'find');
    for (const p of [p1, p2]) { await wait(p, () => GR.link.here.length >= 1 && GR.view.peerFigs.has(GR.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    await beside(p2); await p2.keyboard.press('KeyE'); await wait(p2, () => GR.game.task.n === 1);
    const [x, z] = await pos(p2);
    await wait(p1, ([x, z]) => GR.link.here.some(q => Math.hypot(q.x - x, q.z - z) < 0.5), [x, z]);
    await wait(p1, () => GR.link.world.charge > 0 || GR.link.world.surges > 0);
    await p2.waitForSelector('#give:text("Send help")'); await p2.click('#give');
    await wait(p1, () => GR.game.aidT > 0);
    await go(p2, '2-1'); await wait(p1, () => [...GR.link.peers.values()].some(q => q.scene === 2));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => GR.link.here.length >= 1);
    const seat = await ev(p1, () => GR.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !GR.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => GR.link.peers.size >= 1);

    await coop(p1); await coop(p2);
    for (const p of [p1, p2]) await wait(p, () => GR.game.linked && GR.link.here.length >= 1 && GR.game.w.seats.length >= 2);
    const i = await toRelay(p1); await p1.waitForSelector('#p-act:not([hidden])');
    await wait(p2, i => GR.game.w.st[i] === 1, i);
    await p1.keyboard.down('KeyE'); await wait(p1, () => GR.game.mine === 1); await p1.keyboard.up('KeyE');
    await wait(p2, i => GR.game.w.st[i] === 2, i);
    await p2.click('#give'); await wait(p1, () => [...document.querySelectorAll('#feed div, #word')].some(e => e.textContent.includes('over here') && e.checkVisibility()));
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.equal(await ev(p2, () => GR.game.linked), false);
    await p2.click('#resume'); await wait(p2, () => GR.game.linked);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, shared help, follow, pause, rejoin and a shared round OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, '2-1'); await line(r); await r.click('#skiptalk');
    await wait(r, () => GR.progress.step > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /The incident/);
    await r.click('#play'); await playing(r, '2-1');
    assert.equal(await ev(r, () => GR.game.task?.kind), 'find');
    await hold(r); await ev(r, () => GR.game.task.win());
    await line(r); const text = await ev(r, () => GR.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, '2-1');
    assert.equal(await ev(r, () => GR.game.line.t), text);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => GR.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => document.getElementById('scene').dataset.quality === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '1-1'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('7-1', { seed: 4, task: 'fling', hud: true, cam: { d: [10, 14] } });
      A.skip(3); A.step(1 / 60); const { stats, ...s } = A.state(); return { dt: s.t - s0.t, s, cues: A.cues().map(c => c.sfx) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2.5); assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const c of browser.contexts()) for (const p of c.pages()) console.error(await p.evaluate(() => JSON.stringify({ ...document.body.dataset, ...document.getElementById('hud')?.dataset, word: document.getElementById('word')?.textContent })).catch(() => ''));
  if (errors.length) console.error(errors);
  throw e;
} finally { await browser.close(); }
