// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. EG_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.EG_URL ?? 'http://localhost:8766/games/enders-game/';
const only = process.env.ONLY, live = !!process.env.EG_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.EG); }
  return p;
}
const playing = (p, id) => wait(p, id => EG.screen === 'play' && EG.game && (!id || EG.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
// Hurry the story along to a kind of play: 'walk', 'ask' or the id of a challenge.
const seek = async (p, to) => {
  await ev(p, to => {
    const g = EG.game, b = new EG.Bot(g, { talkS: 0.05 });
    const there = to === 'walk' ? () => g.mode === 'walk' : to === 'ask' ? () => g.talk?.ask : () => g.game && g.phase === 'play' && g.def.id === to;
    let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    if (!there()) throw new Error('never reached ' + to);
    g.events.push({ type: 'talkEnd' });
    if (to === 'walk') g.emit('explore', { goal: g.goal });
    else if (to === 'ask') g.emit('choice', { ask: g.talk.ask });
    else { g.emit('gameStart', { def: g.def }); g.emit('go'); if (g.game.q) g.emit('ask', { line: g.game.q.line }); }
  }, to);
  await wait(p, to => to === 'walk' ? EG.input.mode === 'walk' : to === 'ask' ? document.querySelector('#choices button') : EG.input.mode === EG.game.mode, to);
};
const go = async (p, id, to) => {
  await ev(p, id => { EG.launch(EG.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id);
  await ev(p, () => { EG.game.god = true; EG.game.auto = false; });
  if (to) await seek(p, to);
};
const toSpot = p => ev(p, () => { const g = EG.game, s = g.target, q = g.spotPos(s); g.placeAt(g.p, q.x + 0.5, q.z + 0.3); });
// Hold a note on the ring so a slow test frame cannot miss it.
const holdNote = p => ev(p, () => { const G = EG.game.game, n = G.next, step = G.step.bind(G); G.step = (dt, i) => { if (!n.st) G.t = n.t; step(dt, i); }; });
const speaking = p => wait(p, () => EG.game.line && EG.sound.voices.now?.src && EG.sound.voices.now.v === EG.game.line.v);
const line = p => wait(p, () => EG.game.line && EG.game.talk.t > 0.3 && !document.getElementById('talk').hidden);

const NOVOICE = !!process.env.EG_NOVOICE; // only while recordings are still being made
const hear = p => (NOVOICE ? line(p) : speaking(p));
// Where a point of the command field lies on screen.
const onField = (p, x, z) => ev(p, ([x, z]) => { const s = EG.view.project(x, 0, z); return [s.x, s.y]; }, [x, z]);
// Hold every soldier still so that a test can aim.
const still = p => ev(p, () => { const G = EG.game.game; G.stars = []; for (const u of G.units) if (!u.me) { u.rest = 1e9; u.hop = 1e9; u.tgt = null; u.wind = u.fire = 0; u.vx = u.vy = u.vz = 0; u.gx = u.x = 18; u.gy = u.y = 18; u.gz = u.z = -28; } Object.assign(G.me, { x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0 }); G.yaw = Math.PI; G.pitch = 0; });
const mark = p => ev(p, () => { const G = EG.game.game, u = G.units.find(u => u.side === 1 && !u.out); Object.assign(u, { x: 0, y: 0, z: -4, gx: 0, gy: 0, gz: -4 }); G.yaw = Math.PI; G.pitch = 0; });

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!EG.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'watch');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => EG.view.opts.shake), 0);
    await wait(a, () => EG.sound.c?.state === 'running' && EG.sound.cur && Math.abs(EG.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await hear(a);
    if (!NOVOICE) { assert.deepEqual(packs, ['ch1']); assert.ok(await ev(a, () => EG.game.talk.dur === EG.sound.voices.len(EG.game.line))); }
    assert.ok((await a.textContent('#talktext')).length > 10);
    const n0 = await ev(a, () => { EG.game.talk.t = EG.game.talk.dur; return EG.game.talk.n; });
    await wait(a, n => EG.game.talk.n > n, n0); await hear(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => EG.game.auto), false);
    await line(a); const n1 = await ev(a, () => EG.game.talk.n);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => EG.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => EG.prefs.voice), 0.8);
    const frozen = await ev(a, () => EG.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => EG.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await hear(a);
    await a.keyboard.press('Space'); await wait(a, n => !EG.game.talk || EG.game.talk.n > n, n1);
    await a.keyboard.press('KeyX'); await playing(a, 'monitor');
    await seek(a, 'seizure');
    await a.keyboard.down('Space'); await wait(a, () => EG.game.game.vel > 0.1); await a.keyboard.up('Space');
    await ev(a, () => EG.game.finish()); await playing(a, 'class');

    // walking, looking, exploring
    await line(a); await a.keyboard.press('KeyX'); await wait(a, () => EG.input.mode === 'walk');
    const p0 = await ev(a, () => ({ x: EG.game.p.x, z: EG.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(EG.game.p.x - p.x, EG.game.p.z - p.z) > 0.3, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => EG.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(EG.view.yaw - y) > 0.2, y0);
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    if (!NOVOICE) { await a.click('#dlg-journal .entry button >> nth=0'); await wait(a, () => EG.sound.voices.now?.src); }
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => EG.game.finish()); await playing(a, 'stilson');

    await seek(a, 'stilson'); await holdNote(a); await a.keyboard.press('Space'); await wait(a, () => EG.game.game.got === 1);
    await ev(a, () => EG.game.game.lose('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => EG.game.fails === 1 && EG.game.phase !== 'lost');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !EG.game.game);
    await ev(a, () => EG.game.finish()); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/);
    await a.click('#rgo'); await playing(a, 'committee'); await hear(a);
    if (!NOVOICE) assert.ok(packs.includes('ch2'));

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 15);
    await a.click('[data-ch="6"]'); await a.click('[data-scene=table]'); await playing(a, 'table');
    await seek(a, 'ask'); await a.keyboard.press('Digit1'); await wait(a, () => !EG.game.talk?.ask);

    // the Battle Room
    await go(a, 'rabbit', 'rabbit'); await still(a);
    await a.keyboard.down('KeyW'); await wait(a, () => EG.game.game.me.z < 9); await a.keyboard.up('KeyW');
    await a.keyboard.down('KeyE'); await wait(a, () => EG.game.game.me.y > 0.5); await a.keyboard.up('KeyE');
    await a.keyboard.press('Space'); await wait(a, () => EG.game.game.charges < EG.T.launchCharges);
    await a.keyboard.press('KeyR'); await wait(a, () => EG.game.game.shield); await a.keyboard.press('KeyR');
    await a.keyboard.press('KeyV'); await wait(a, () => EG.game.game.spinCd > 0);
    await a.keyboard.press('Digit2'); await wait(a, () => EG.game.game.order === 1);
    await a.click('[data-order="2"]'); await wait(a, () => EG.game.game.order === 2);
    const b0 = await ev(a, () => EG.game.game.yaw);
    await a.keyboard.down('ArrowLeft'); await wait(a, y => Math.abs(EG.game.game.yaw - y) > 0.2, b0); await a.keyboard.up('ArrowLeft');
    await still(a); await mark(a); await wait(a, () => EG.game.game.lock);
    await a.keyboard.down('KeyF'); await wait(a, () => EG.game.game.kills === 1); await a.keyboard.up('KeyF');
    // the mouse aims and fires too
    await still(a); await mark(a);
    await a.mouse.click(640, 300); await a.waitForTimeout(300);
    await a.mouse.down(); await wait(a, () => EG.game.game.firing || EG.game.game.kills === 2); await a.mouse.up();
    await ev(a, () => EG.input.freeMouse());

    // the simulator
    await go(a, 'grind', 'belt'); await wait(a, () => EG.game.game.groups.length > 0);
    await a.keyboard.press('Digit2'); await wait(a, () => EG.game.game.sel === 1);
    await a.mouse.click(...await onField(a, 50, 20)); await wait(a, () => Math.abs(EG.game.game.squads[1].gx - 50) < 4);
    await a.click('[data-squad="-1"]'); await wait(a, () => EG.game.game.sel === -1);
    await a.keyboard.press('KeyR'); await wait(a, () => EG.game.game.cd.focus > 0);
    await a.click('[data-abil=doctor]'); await wait(a, () => EG.game.game.arming);
    const foe = await ev(a, () => { const s = EG.game.game.groups[0].ships[0]; return [s.x, s.z]; });
    await a.mouse.click(...await onField(a, ...foe)); await wait(a, () => EG.game.game.cd.doctor > 0);
    const from = await ev(a, () => { const q = EG.game.game.squads[0]; return [q.x, q.z]; });
    await a.mouse.move(...await onField(a, ...from)); await a.mouse.down(); await a.mouse.move(...await onField(a, -50, 25), { steps: 6 }); await a.mouse.up();
    await wait(a, () => EG.game.game.sel === 0 && Math.abs(EG.game.game.squads[0].gx + 50) < 4);
    await go(a, 'arcade', 'arcade'); await a.keyboard.press('Space'); await wait(a, () => EG.game.game.cd.trap > 0);

    await go(a, 'mask', 'secret');
    await a.click('#answers [data-pick="1"]'); await wait(a, () => EG.game.game.misses === 1 && EG.game.game.wait <= 0);
    const k = await ev(a, () => EG.hud.order.indexOf(0) + 1); await a.keyboard.press(`Digit${k}`); await wait(a, () => EG.game.stats.quiz === 1);

    await go(a, 'desks', 'hack');
    await a.click('.tile >> nth=0'); await wait(a, () => EG.game.game.moves === 1);
    await a.click('#undo'); await wait(a, () => !EG.game.game.undo.length);
    await a.keyboard.press('Space'); await wait(a, () => EG.game.game.moves === 2);
    await a.keyboard.press('KeyH'); await wait(a, () => EG.game.game.misses === 1);

    await go(a, 'ledge', 'cloud');
    await a.keyboard.down('KeyD'); await wait(a, () => EG.game.game.x > 4); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => EG.game.game.boosting); await a.keyboard.up('Space');

    await go(a, 'giant', 'landslide');
    await a.keyboard.press('Space'); await wait(a, () => EG.game.game.dashCd > 0);

    await go(a, 'speaker'); await ev(a, () => EG.game.finish()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }

    // a match alone
    await a.click('#skirmish'); await playing(a, 'skirmish'); await wait(a, () => EG.input.mode === 'battle');
    await ev(a, () => { EG.game.game.score = [25, 3]; }); await a.waitForSelector('#result:not([hidden])');
    assert.equal(await a.textContent('#rtitle'), 'Victory');
    await a.click('#rgo'); await wait(a, () => EG.screen === 'play' && EG.game?.game?.score[0] === 0);
    await a.click('#pause'); assert.ok(await a.isHidden('#skipscene')); await a.click('#quit'); await screen(a, 'title');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /5\/96 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, movement, journal, pause, choice, battle, fleet, hold, rhythm, retry, quiz, routing, flight, dash, ending, match, saves OK');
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
    await m.tap('#play'); await playing(m, 'watch');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await hear(m); await ev(m, () => { EG.game.auto = false; });
    await line(m); const i0 = await ev(m, () => EG.game.talk.n);
    await m.tap('#next'); await wait(m, i => EG.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await playing(m, 'monitor');
    await seek(m, 'seizure');
    await touch('touchStart', await mid('#stagepad')); await wait(m, () => EG.game.game.vel > 0.1); await touch('touchEnd');
    await wait(m, () => !EG.input.touch.held.size);

    await go(m, 'class'); await line(m); await m.tap('#skiptalk'); await wait(m, () => EG.input.mode === 'walk');
    const y0 = await ev(m, () => EG.view.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(EG.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, 'table', 'ask'); await m.tap('#choices button >> nth=0'); await wait(m, () => !EG.game.talk?.ask);
    await seek(m, 'topple'); await holdNote(m);
    await touch('touchStart', [195, 400]); await touch('touchEnd'); await wait(m, () => EG.game.game.got === 1);

    // fly and fire at once in the Battle Room
    await go(m, 'rabbit', 'rabbit'); await still(m);
    const fire = await mid('#t-act', 1);
    await touch('touchStart', [80, 720]); await touch('touchMove', [80, 700]); await touch('touchMove', [80, 670]);
    await touch('touchStart', [80, 670], fire);
    await wait(m, () => EG.game.game.me.z < 9 && EG.game.game.firing);
    await touch('touchEnd'); await wait(m, () => EG.input.touch.x === 0 && !EG.input.touch.held.size);
    await touch('touchStart', await mid('#t-b')); await touch('touchEnd'); await wait(m, () => EG.game.game.charges < EG.T.launchCharges);
    await touch('touchStart', await mid('#t-c')); await touch('touchEnd'); await wait(m, () => EG.game.game.shield);
    await touch('touchStart', await mid('#t-d')); await touch('touchEnd'); await wait(m, () => EG.game.game.spinCd > 0);
    await m.tap('[data-order="1"]'); await wait(m, () => EG.game.game.order === 1);
    await still(m); await mark(m); await wait(m, () => EG.game.game.kills === 1); // aiming is enough on touch

    await go(m, 'grind', 'belt'); await wait(m, () => EG.game.game.groups.length > 0);
    assert.ok(await m.isHidden('#touch'));
    await m.tap('[data-squad="1"]'); await wait(m, () => EG.game.game.sel === 1);
    await m.touchscreen.tap(...await onField(m, 45, 15)); await wait(m, () => Math.abs(EG.game.game.squads[1].gx - 45) < 5);
    await m.tap('[data-abil=scatter]'); await wait(m, () => EG.game.game.cd.scatter > 0);

    // steer and boost at once
    await go(m, 'ledge', 'cloud');
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], act);
    await wait(m, () => EG.game.game.x > 3 && EG.game.game.boosting);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => EG.input.touch.x === 0 && !EG.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => EG.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'mask', 'secret'); await m.tap('#answers [data-pick="0"]'); await wait(m, () => EG.game.stats.quiz === 1);
    await go(m, 'desks', 'hack'); await m.tap('.tile >> nth=0'); await wait(m, () => EG.game.game.moves === 1);
    await m.tap('#undo'); await wait(m, () => !EG.game.game.undo.length);

    await go(m, 'giant', 'landslide');
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => EG.game.game.dashCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => EG.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => EG.hud.w === 844);
    for (const id of ['#t-act', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="15"]'); await m.tap('[data-scene=speaker]'); await playing(m, 'speaker');
    await m.context().close();
    console.log('touch: scrolling, dialogue, look, choice, hold, rhythm, battle, fleet, steer+boost, cancel, quiz, routing, dash, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.EG_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'vitals', 'banner', 'hint', 'caption', 'target', 'score', 'party', 'feed', 'warn', 'word', 'bark', 'meterbox', 'prompt', 'said', 'choices', 'talkbar', 'stagepad', 'stick', 't-act', 't-b', 't-c', 't-d', 't-up', 't-dn', 'squads', 'abils', 'pause', 'journalbtn', 'net']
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
      const h = EG.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), cls: h.cls.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && (id === 'party' || id === 'give') ? true : v);
        h.cls = (id, c, v) => solo.cls(id, c, h.crowd && id === 'net' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here · 40%</span></li><li><span>Bo</span><span>Two glasses</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.vis('give', on); h.cls('net', 'live', on); h.text('net', 'Offline');
    };
    const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    // the longest line spoken during each kind of play
    let longest;
    const states = [
      ['goodbye', null, 'line'], ['table', 'ask', 'ask'], ['goodbye', 'walk', 'walk'], ['goodbye', 'walk', 'near'], ['rabbit', 'rabbit', 'battle'], ['grind', 'collapse', 'fleet'], ['duel', 'duel', 'pilot'],
      ['monitor', 'seizure', 'hold'], ['stilson', 'stilson', 'rhythm'], ['mask', 'secret', 'quiz'], ['nets', 'nets', 'fold'], ['ledge', 'cloud', 'fly'], ['giant', 'landslide', 'arena'], ['stilson', null, 'result'],
    ].filter(s => !process.env.EG_ONLY || process.env.EG_ONLY.split(',').includes(s[2]));
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = EG.hud.x; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) EG.view.R.render = () => {}; }, !!shots);
      if (!longest) longest = await ev(p, async () => {
        const { loadScene } = await import('./js/campaign.js'), out = {};
        // questions are never spoken over; their lines wait until the panel has gone
        for (const s of EG.SCENES) for (const st of (await loadScene(s.i)).steps) for (const c of st.engine === 'quiz' ? [] : [...(st.cues || []), ...Object.values(st.on || {}).flat()]) if (c.t && c.t.length > (out[st.engine]?.t.length || 0)) out[st.engine] = { w: c.w, t: c.t, m: c.m };
        out.pilot = out.fleet; return out;
      });
      for (const [id, to, kind] of states) {
        if (kind !== 'near') await go(p, id, to);
        if (kind === 'line') { await line(p); await ev(p, () => { EG.hud.text('talkwho', 'Admiral Chamrajnagar'); EG.hud.text('talktext', 'The enemy has no radios and needs none. Every ship in that swarm answers one mind at the same instant, however far apart they are, and that is what you must learn to see.'); }); }
        if (kind === 'near') { await toSpot(p); await p.waitForSelector('#prompt:not([hidden])'); }
        if (kind === 'fold') await ev(p, () => { EG.game.game.advance(); });
        if (kind === 'result') { await ev(p, () => { Object.assign(EG.game.stats, { spots: 3, secrets: 2, games: 2, gates: 9, quiz: 2, perfect: 5, frozen: 12, ships: 80 }); EG.game.finish(); }); await p.waitForSelector('#result:not([hidden])'); }
        if (to && to !== 'ask') await ev(p, ([l, kind]) => {
          const g = EG.game, h = EG.hud;
          h.bannerT = Math.min(h.bannerT, 0.01);
          if (l) { g.cue = { line: l, t: 0, dur: 1e6 }; h.handle(g, { type: 'cue', line: l }); }
          h.hint(document.getElementById('hint').textContent || 'Follow the orange marker to carry on.', 1e6);
          h.handle(g, { type: 'sfx', n: 'freeze' }); h.capT = 1e6;
          if (kind === 'hold') h.judge('Hold fast!', true), h.judgeT = 1e6;
          if (kind === 'fleet') { g.game.t = 15; g.game.M = { ...g.game.M }; }
        }, [longest[kind] || null, kind]);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => EG.hud.w === w && EG.hud.h === h, [width, height]);
          await ev(p, kind => {
            const G = EG.game.game;
            if (kind === 'fly') G.d = Math.min(G.d, G.len * 0.5);
            if (kind === 'arena') { G.waves.length = 0; G.waves.push({ id: 999, x: G.C.x, z: G.C.z, r: 1, t: -50 }); }
            if (kind === 'battle') { G.me.hp = 0.7; G.hurtT = -50; for (const u of G.units) u.rest = 99; }
            if (kind === 'fleet') { G.saved = 0; G.t = 16; }
            if (kind === 'pilot') G.fuel = 0.2;
          }, kind);
          if (to && to !== 'ask') await ev(p, () => { document.getElementById('feed').textContent = ''; EG.hud.feed('Flawless +200'); });
          await frames(p); await p.waitForTimeout(shots ? 700 : 50);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
          // and again with other cadets present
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
      for (const [name, q] of [['iPhone 14', process.env.EG_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.EG && EG.demo);
        assert.equal(await ev(w, () => EG.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invert'); await w.tap('#o-invert'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, 'watch');
        await wait(w, () => EG.link.status === 'live');
        await wait(w, () => EG.game.line && EG.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        if (!NOVOICE) assert.ok(await ev(w, async () => (await EG.sound.voices.decode(EG.sound.c, EG.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { EG.game.auto = false; }); await line(w);
        const i0 = await ev(w, () => EG.game.talk.n);
        await w.tap('#next'); await wait(w, i => EG.game.talk.n > i, i0);
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.__lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.__lift || []).forEach(f => f()); window.__lift = []; });
        await go(w, 'class'); await line(w); await w.tap('#skiptalk'); await wait(w, () => EG.input.mode === 'walk');
        const p0 = await ev(w, () => ({ x: EG.game.p.x, z: EG.game.p.z }));
        await drag('#stickzone', 0, -50, true); await wait(w, p => Math.hypot(EG.game.p.x - p.x, EG.game.p.z - p.z) > 0.3, p0); await lift();
        await toSpot(w); await w.tap('#prompt'); await w.waitForSelector('#talk:not([hidden])');
        await go(w, 'rabbit', 'rabbit'); await still(w);
        await drag('#stickzone', 0, -50, true); await drag('#t-act', 0, 0, true);
        await wait(w, () => EG.game.game.me.z < 9 && EG.game.game.firing); await lift();
        await w.tap('[data-order="1"]'); await wait(w, () => EG.game.game.order === 1);
        await go(w, 'grind', 'belt'); await w.tap('[data-squad="1"]'); await wait(w, () => EG.game.game.sel === 1);
        await w.touchscreen.tap(...await onField(w, 45, 15)); await wait(w, () => Math.abs(EG.game.game.squads[1].gx - 45) < 5);
        await go(w, 'monitor', 'seizure'); await drag('#stage', 0, 0, true); await wait(w, () => EG.game.game.vel > 0.1); await lift();
        await go(w, 'mask', 'secret'); await w.tap('#answers [data-pick="0"]'); await wait(w, () => EG.game.stats.quiz === 1);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await w.tap('#chapters'); await w.tap('[data-ch="15"]'); await w.tap('[data-scene=speaker]'); await playing(w, 'speaker');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, walking, battle, fleet, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'goodbye', 'walk'); await wait(p1, () => EG.link.status === 'live');
    await go(p2, 'goodbye', 'walk');
    for (const p of [p1, p2]) { await wait(p, () => EG.link.here.length >= 1 && EG.view.peerFigs.has(EG.link.here[0].id)); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (EG.game.p.x = Math.round(EG.game.p.x * 10) / 10 + 0.5));
    await wait(p1, x => EG.link.here.some(q => Math.abs(q.x - x) < 0.3), x);
    await ev(p1, () => { const g = EG.game, f = g.encourage.bind(g); g.encourage = (...a) => { window.cheered = true; f(...a); }; });
    // a passing drill takes the button first; answer it and carry on
    await wait(p2, () => !EG.link.world.drill.live || (EG.link.answer(), false));
    await p2.waitForSelector('#give:text("Rally others")'); await p2.click('#give');
    await wait(p1, () => window.cheered);
    await wait(p1, () => EG.link.world.light > 0 || EG.link.world.wins > 0);
    await go(p2, 'watch'); await wait(p1, () => [...EG.link.peers.values()].some(q => q.scene === 0));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0'); await playing(p1);
    await wait(p1, () => EG.link.here.length >= 1);
    const seat = await ev(p1, () => EG.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !EG.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => EG.link.peers.size >= 1);
    console.log('live: presence, movement, rally, readiness, follow, pause and rejoin OK');

    // a skirmish between the two
    const enter = async (p, kind) => { await ev(p, k => { EG.startMatch(k); }, kind); await wait(p, k => EG.match?.kind === k && EG.match.live && EG.game === EG.match.g && EG.game.phase === 'play', kind); };
    await enter(p1, 'skirmish'); await enter(p2, 'skirmish');
    for (const p of [p1, p2]) await wait(p, () => EG.match.humans.size >= 1 && EG.view.sub?.figs.size >= 2);
    const s1 = await ev(p1, () => EG.match.G.me.side), s2 = await ev(p2, () => EG.match.G.me.side);
    if (!live) {
      assert.notEqual(s1, s2);
      await ev(p1, () => { for (const u of EG.match.bots) { u.rest = 1e9; u.tgt = null; u.wind = u.fire = 0; } });
      for (const [p, z] of [[p1, 6], [p2, -6]]) await ev(p, z => { const G = EG.match.G; G.stars = []; Object.assign(G.me, { x: 0, y: 0, z, vx: 0, vy: 0, vz: 0, mercy: 0 }); G.yaw = z > 0 ? Math.PI : 0; G.pitch = 0; }, z);
      await wait(p1, () => EG.match.G.lock?.seat);
      await p1.keyboard.down('KeyF'); await wait(p2, () => EG.match.n.d >= 1); await p1.keyboard.up('KeyF');
      await wait(p1, s => EG.match.G.kills >= 1 && EG.match.G.score[s] >= 1, s1);
    }
    await p1.click('#pause'); await screen(p1, 'paused'); assert.ok(await ev(p1, () => EG.match.live), 'a live match goes on behind the menu');
    await p1.click('#resume');

    // and a fleet commanded together
    await enter(p1, 'jeesh'); await enter(p2, 'jeesh');
    await wait(p2, () => EG.match.G.wave >= 1 && EG.match.G.groups.length > 0);
    await wait(p1, () => EG.match.G.squads.filter(q => q.owner).length >= 2);
    const q2 = await ev(p2, () => { const m = EG.match; m.G.sel = m.q; m.G.order(40, 25); return m.q; });
    if (!live) await wait(p1, q => Math.abs(EG.match.G.squads[q].gx - 40) < 1, q2);
    await p1.context().close();
    if (!live) await wait(p2, () => EG.match.host);
    await p2.context().close();
    console.log('live: skirmish sides, shared score, shared fleet, orders and handover OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, 'goodbye', 'walk');
    await ev(r, () => { const g = EG.game; g.visit(g.target); g.skipTalk(); });
    await wait(r, () => EG.progress.spots > 0);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /Goodbye/);
    await r.click('#play'); await playing(r, 'goodbye');
    assert.ok(await ev(r, () => EG.game.mode === 'walk' && EG.game.explore.spots.filter(s => s.done).length === 1));
    await go(r, 'why'); await line(r); await ev(r, () => { EG.game.advance(); EG.game.advance(); });
    await line(r); const said = await ev(r, () => EG.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, 'why');
    assert.equal(await ev(r, () => EG.game.line.t), said);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => EG.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => EG.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'watch'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('11-rabbit', { seed: 4, game: 'rabbit', skip: 6, hud: true });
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
      for (const [k, o] of Object.entries(LOOKS)) if (o.bodies || o.liveSky) { await R.setEnv(o); if (count(R.envRT)) out.push(k); }
      for (const [id, o] of [['1-watch', {}], ['11-rabbit', { game: 'rabbit', skip: 5 }], ['14-globe', { game: 'globe', skip: 3 }], ['14-eros', { walk: true }], ['14-final', { game: 'final', until: g => g.game.burst > 0.3 }], ['14-final', { game: 'final', until: g => g.game.burst > 2 }]]) {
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
