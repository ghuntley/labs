// Real keyboard, mouse and multi-touch input, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ANTIMEMETICS_URL ?? 'http://localhost:8766/games/antimemetics/';
const only = process.env.ONLY, live = !!process.env.ANTIMEMETICS_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.AM); }
  return p;
}
const playing = (p, key) => wait(p, key => AM.screen === 'play' && AM.game && (!key || AM.game.scene.key === key) && document.getElementById('hud').dataset.mode, key);
const beat = (p, k) => wait(p, k => AM.game?.beat?.k === k && document.getElementById('hud').dataset.beat === k, k);
// Start a scene at its n-th beat of a kind.
const go = async (p, key, k, n = 0) => {
  await ev(p, ([key, k, n]) => { const s = AM.SCENES.find(s => s.key === key); AM.launch(s.i, k ? s.beats.map((b, j) => (b.k === k ? j : -1)).filter(j => j >= 0)[n] : 0); }, [key, k, n]);
  await playing(p, key); if (k) await beat(p, k);
};
const skipTalk = async p => { await ev(p, () => AM.game.skipTalk()); };
const near = p => ev(p, () => { const g = AM.game, t = g.beat.targets.find(t => !t.done), q = g.L.stand(t.x, t.z); g.place(g.p, { x: q.x, z: q.z }); });
// Where the first mark is on screen, once the camera faces it.
const mark = async p => {
  await ev(p, () => { const g = AM.game, t = g.beat.targets.find(t => !t.done); AM.view.yaw = Math.atan2(t.x - g.p.x, t.z - g.p.z); AM.view.cut(); });
  await p.waitForTimeout(300);
  return (await wait(p, () => { const m = AM.hud.marks.find(m => document.elementFromPoint(m.x, m.y)?.id === 'scene'); return m && { x: m.x, y: m.y }; })).jsonValue();
};
// Hold targets still so that a slow test frame cannot miss them.
const still = async p => {
  await ev(p, () => { const B = AM.game.beat, { step } = B.def; B.t = Math.max(B.t, 5); B.def = { ...B.def, step: (g, B, dt, I) => step(g, B, 0, I) }; });
  await p.waitForTimeout(200);
  return ev(p, () => { const B = AM.game.beat, s = AM.view.moteScreen(B, B.want || B.motes.find(m => !m.done)); return { x: s.x, y: s.y }; });
};
const holdQte = p => ev(p, () => { const B = AM.game.beat; B.ready = 0; B.win = B.left = 600; });
const holdNote = p => ev(p, () => { const B = AM.game.beat, n = B.notes.find(n => !n.st), step = B.def.step; AM.sound.stopSong(); B.def = { ...B.def, step: (g, B, dt, I) => { if (!n.st) B.clock = n.t; step(g, B, dt, I); } }; return n.lane; });
const calm = p => ev(p, () => { const B = AM.game.beat; B.limit = B.left = 600; });
const ready = p => wait(p, () => AM.game.beat?.t > 0.4);
const finish = p => ev(p, () => { const g = AM.game; g.line = null; g.beat = null; g.add(100); g.finish(); });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!AM.sound.c), false, 'no audio before a gesture');
    assert.match(await a.textContent('#credit'), /Built with Fish Audio/);
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'prelude/archive');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => AM.view.opts.shake), 0);
    await wait(a, () => AM.sound.c?.state === 'running' && AM.sound.cur);

    // voiced narration, then skip ahead
    await a.waitForSelector('#talk:not([hidden])'); await wait(a, () => AM.sound.line?.s && AM.game.line.voiced);
    await wait(a, () => AM.game.line.t > 0.3); const l0 = await ev(a, () => AM.game.line.b.id);
    await a.keyboard.press('Space'); await wait(a, id => AM.game.line && AM.game.line.b.id !== id, l0);
    // leaving mid-conversation comes back to the same line
    const l1 = await ev(a, () => AM.game.line.b.id);
    await a.reload(); await screen(a, 'title'); await a.click('#play'); await wait(a, id => AM.game?.line?.b.id === id, l1);
    await wait(a, () => AM.sound.line?.s && AM.game.line.voiced);
    await a.keyboard.press('KeyK'); await beat(a, 'use'); await wait(a, () => !AM.sound.line);

    // walk, look, click a mark
    const p0 = await ev(a, () => ({ x: AM.game.p.x, z: AM.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(AM.game.p.x - p.x, AM.game.p.z - p.z) > 0.5, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => AM.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(AM.view.yaw - y) > 0.2, y0);
    const m = await mark(a); await a.mouse.click(m.x, m.y); await a.waitForSelector('#talk:not([hidden])');

    // case file and pause
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]'); await a.click('[data-tab=log]'); await a.waitForSelector('.logline'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => AM.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => AM.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.click('#skiptalk'); await beat(a, 'find');

    // investigate and write it down
    await near(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await a.waitForSelector('#talk:not([hidden])'); await a.keyboard.press('KeyK'); await beat(a, 'find');
    await a.waitForSelector('#facts li.fragile'); await a.keyboard.press('KeyF'); await a.waitForSelector('#facts li.kept');

    // autosave resumes at the same moment
    await wait(a, () => AM.progress.beat > 0);
    await a.reload(); await screen(a, 'title'); assert.equal(await a.textContent('#playlabel'), 'Continue');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#play'); await beat(a, 'find');

    // a timed choice by number key, remembered on the summary
    await go(a, 'prelude/archive', 'choice'); await calm(a); await a.waitForSelector('#timer:not([hidden])'); await ready(a);
    await a.keyboard.press('Digit1'); await wait(a, () => AM.game.flags.clerk_warn); await a.waitForSelector('#toast.on');
    await wait(a, () => AM.game.line); await a.keyboard.press('KeyK'); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rpicks'), /Leave a warning/); assert.ok(await a.locator('#rnotes .entry').count() >= 1);
    await a.click('#rgo'); await playing(a, 'induction/reception');
    assert.equal(await ev(a, () => AM.game.flags.clerk_warn), 1, 'consequences carry over');
    await finish(a); await playing(a, 'induction/office');

    // mnestic, seated looking, deduction, quick action
    await go(a, 'induction/office', 'dose'); await a.keyboard.press('KeyE'); await wait(a, () => AM.game.dose > 0);
    await wait(a, () => AM.game.line || AM.game.beat?.k === 'find'); await skipTalk(a); await beat(a, 'find');
    await a.click('#spots button >> nth=0'); await wait(a, () => AM.game.stats.found === 1);
    await go(a, 'induction/office', 'deduce'); await ready(a);
    const bad = await ev(a, () => AM.game.beat.opts.find(o => o.it.bad).i); await a.click(`[data-pick="${bad}"]`);
    await skipTalk(a); await a.waitForSelector(`[data-pick="${bad}"]:disabled`);
    // an earlier decision changes a later moment
    await go(a, 'induction/office', 'choice', 3); await calm(a); await ready(a); await a.keyboard.press('Digit1'); await wait(a, () => AM.game.flags.mocked_levene);
    await go(a, 'induction/office', 'act'); await holdQte(a);
    assert.ok(await ev(a, () => AM.game.fate > 1)); await a.waitForSelector('#toast.on:has-text("Levene is still smarting")'); await a.keyboard.press('KeyE'); await wait(a, () => AM.game.beat?.hit >= 0 || AM.game.beat?.k !== 'act');
    await go(a, 'induction/office', 'hold'); await a.keyboard.down('KeyE'); await wait(a, () => AM.game.beat.prog > 0.1); await a.keyboard.up('KeyE');

    // chapter list, keypad, failure and retry
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 18);
    await a.click('[data-ch=intro]'); await a.click('[data-scene=b8]'); await beat(a, 'flee');
    await ev(a, () => AM.game.fail('Test failure')); await a.waitForSelector('#warn.on'); await wait(a, () => !AM.game.failed && AM.game.fails === 1);
    await a.click('#pause'); await a.click('#skipbeat'); await beat(a, 'code');
    for (const d of await ev(a, () => AM.game.beat.code)) await a.keyboard.press('Digit' + d);
    await wait(a, () => AM.game.beat?.k !== 'code');

    // aiming, fighting, violin, driving, flight
    await go(a, 'green/inside', 'link'); let s = await still(a); await a.mouse.click(s.x, s.y); await wait(a, () => AM.game.beat.got === 1);
    await go(a, 'unforgettable/escapee', 'shoot'); s = await still(a); await a.mouse.click(s.x, s.y); await wait(a, () => AM.game.beat.got === 1);
    await go(a, 'ojai/house', 'fight'); await ev(a, () => { AM.game.beat.hp = 1e6; });
    await a.keyboard.press('KeyE'); await wait(a, () => AM.game.beat.combo === 1);
    await ev(a, () => { const g = AM.game, f = g.emit.bind(g); g.emit = (t, e) => { if (t === 'dodge') window.dodged = true; f(t, e); }; });
    await a.mouse.click(640, 360, { button: 'right' }); await wait(a, () => window.dodged);
    await go(a, 'hatered/stage', 'rhythm'); const lane = await holdNote(a); await a.keyboard.press(['KeyD', 'KeyF', 'KeyJ', 'KeyK'][lane]); await wait(a, () => AM.game.beat.hits === 1);
    await go(a, 'wild/limo', 'drive'); await a.keyboard.down('KeyD'); await wait(a, () => AM.game.beat.x > 1); await a.keyboard.up('KeyD');
    await go(a, 'tombstone/ascent', 'fly'); await a.keyboard.down('KeyE'); await wait(a, () => AM.game.beat.boost > 0.3); await a.keyboard.up('KeyE');

    await go(a, 'induction/office'); await finish(a); await a.waitForSelector('#rpicks .entry:has-text("Levene is still smarting")');
    await go(a, 'epilogue/cela'); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    assert.equal(await a.textContent('#etitle'), 'You chose people'); assert.match(await a.textContent('#estanding'), /Levene is still smarting/);
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /4\/71 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.click('#journal'); await a.click('[data-tab=picks]'); await a.waitForSelector('#jbody .entry:has-text("Levene is still smarting")');
    await a.context().close();
    console.log('desktop: voices, audio, settings, movement, look, dialogue, memory, autosave, choices, mnestics, deduction, quick actions, chapters, keypad, retry, aiming, combat, rhythm, driving, flight, ending OK');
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
    await m.tap('#play'); await playing(m, 'prelude/archive');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');

    await wait(m, () => AM.game.line?.t > 0.3); const l0 = await ev(m, () => AM.game.line.b.id);
    await m.tap('#next'); await wait(m, id => AM.game.line && AM.game.line.b.id !== id, l0);
    await m.tap('#skiptalk'); await beat(m, 'use');

    // stick, look, tap a mark
    const p0 = await ev(m, () => ({ x: AM.game.p.x, z: AM.game.p.z }));
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await wait(m, p => Math.hypot(AM.game.p.x - p.x, AM.game.p.z - p.z) > 0.5, p0);
    await touch('touchEnd'); await wait(m, () => AM.input.touch.y === 0 && !document.getElementById('stick').classList.contains('on'));
    const y0 = await ev(m, () => AM.view.yaw);
    await touch('touchStart', [320, 450]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(AM.view.yaw - y) > 0.2, y0);
    await near(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#skiptalk'); await beat(m, 'find');
    await ev(m, () => AM.game.learn('A fact', true)); await m.tap('#jot'); await m.waitForSelector('#facts li.kept');

    await go(m, 'prelude/archive', 'choice'); await calm(m); await ready(m);
    await m.tap('#choices button >> nth=1'); await wait(m, () => AM.game.flags.clerk_hide);

    await go(m, 'unforgettable/founding', 'find'); await m.tap('#dose'); await wait(m, () => AM.game.dose > 0);
    await go(m, 'induction/office', 'find'); await m.tap('#spots button >> nth=0'); await wait(m, () => AM.game.stats.found === 1);
    await go(m, 'induction/office', 'act'); await holdQte(m);
    await touch('touchStart', await mid('#qtebtn')); await touch('touchEnd'); await wait(m, () => AM.game.beat?.hit >= 0 || AM.game.beat?.k !== 'act');
    await go(m, 'induction/office', 'hold');
    await touch('touchStart', [195, 400]); await wait(m, () => AM.game.beat.prog > 0.1); await touch('touchEnd');

    // move and strike together
    await go(m, 'where/stairs', 'fight'); await ev(m, () => { AM.game.beat.hp = 1e6; });
    const hit = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [100, 690]); await touch('touchMove', [120, 670]);
    await touch('touchStart', [120, 670], hit);
    await wait(m, () => AM.game.beat.combo === 1 && AM.input.touch.x > 0);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => AM.input.touch.x === 0 && !AM.input.touch.held.size);
    await touch('touchStart', await mid('#t-alt')); await wait(m, () => AM.game.beat.dodge > 0 || AM.game.beat.dx !== undefined); await touch('touchEnd');
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => AM.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'unforgettable/lake', 'recall'); const s = await still(m); await m.touchscreen.tap(s.x, s.y); await wait(m, () => AM.game.beat.got === 1);
    await go(m, 'walkers/shore', 'sketch');
    const k = await ev(m, () => { const B = AM.game.beat, q = AM.view.moteScreen(B, B.motes[0]); return [q.x, q.y]; });
    await touch('touchStart', k); await wait(m, () => AM.game.beat.motes[0].k > 0.1); await touch('touchEnd');
    await go(m, 'intro/lift', 'code'); for (const d of await ev(m, () => AM.game.beat.code)) await m.tap(`#keys [data-d="${d}"]`); await wait(m, () => AM.game.beat?.k !== 'code');
    await go(m, 'hatered/stage', 'rhythm'); const lane = await holdNote(m);
    await touch('touchStart', await mid(`[data-lane="${lane}"]`)); await touch('touchEnd'); await wait(m, () => AM.game.beat.hits === 1);
    await go(m, 'wild/limo', 'drive');
    await touch('touchStart', [200, 600]); await touch('touchMove', [220, 600]); await touch('touchMove', [250, 600]);
    await wait(m, () => AM.game.beat.x > 1); await touch('touchEnd');

    await go(m, 'where/stairs', 'fight'); await ev(m, () => { AM.game.beat.hp = 1e6; });
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => AM.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    for (const [width, height] of [[844, 390], [820, 1180], [1180, 820]]) {
      await m.setViewportSize({ width, height }); await wait(m, w => AM.hud.w === w, width);
      for (const id of ['#t-act', '#t-alt', '#pause', '#journalbtn']) {
        const [x, y] = await mid(id);
        assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable at ${width}x${height}`);
      }
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch=induction]'); await m.tap('[data-scene=reception]'); await playing(m, 'induction/reception');
    await m.context().close();
    console.log('touch: scrolling, dialogue, stick, look, memory, choices, mnestics, quick actions, move+strike, cancel, aiming, sketching, keypad, rhythm, driving, settings, landscape, tablet, chapters, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'prelude/archive', 'find'); await wait(p1, () => AM.link.status === 'live');
    await go(p2, 'prelude/archive', 'find');
    for (const p of [p1, p2]) { await wait(p, () => AM.link.peers.size >= 1 && AM.view.peerV.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => { const g = AM.game, q = g.L.stand(g.p.x + 1.5, g.p.z + 1.5); g.place(g.p, q); return g.p.x; });
    await wait(p1, x => [...AM.link.peers.values()].some(q => Math.abs(q.x - x) < 0.2), x);
    await p2.click('#remind'); await wait(p1, () => AM.game.aid > 0);
    await wait(p1, () => AM.link.world.memory > 0);
    await ev(p2, () => { const g = AM.game, t = g.beat.targets[0]; g.place(g.p, g.L.stand(t.x, t.z)); g.touch(t); });
    await wait(p1, () => AM.game.beat.targets[0].shared);

    await go(p1, 'prelude/archive', 'choice'); await go(p2, 'prelude/archive', 'choice'); await calm(p1); await calm(p2); await ready(p2);
    await p2.click('#choices button >> nth=0'); await p1.waitForSelector('[data-pick="0"] em');

    await go(p2, 'induction/reception', 'find'); await wait(p1, () => AM.view.peerV.size === 0 || AM.link.here.length < AM.link.peers.size);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 'induction/reception');
    await wait(p2, () => AM.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => AM.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => AM.link.here.length === 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, reminders, shared memory, shared clues, decisions, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => AM.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => AM.view.R.level === 'low');
    await q.selectOption('#o-timer', 'off');
    await q.click('#dlg-settings [data-close]'); await go(q, 'prelude/archive', 'choice'); assert.ok(await q.isHidden('#timer'));
    await q.context().close();
    console.log('text entry, untimed choices and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('ojai/house', { seed: 4, beat: 'fight', hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    const v = await f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('prelude/archive', { line: 'Black River', cam: { d: [3, 2] } }); A.step(1 / 60); return A.cues()[0]; });
    assert.ok(v.voice);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
