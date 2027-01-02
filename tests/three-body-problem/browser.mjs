// Real keyboard, mouse and multi-touch input, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TBP_URL ?? 'http://localhost:8766/games/three-body-problem/';
const only = process.env.ONLY, live = !!process.env.TBP_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.TBP); }
  return p;
}
const playing = (p, key) => wait(p, key => TBP.screen === 'play' && TBP.game && (!key || TBP.game.scene.key === key) && document.getElementById('hud').dataset.mode, key);
const beat = (p, k) => wait(p, k => TBP.game?.beat?.k === k && document.getElementById('hud').dataset.beat === k, k);
// Start a scene at its n-th beat of a kind.
const go = async (p, key, k, n = 0) => {
  await ev(p, ([key, k, n]) => { const s = TBP.SCENES.find(s => s.key === key); TBP.launch(s.i, k ? s.beats.map((b, j) => (b.k === k ? j : -1)).filter(j => j >= 0)[n] : 0); }, [key, k, n]);
  await playing(p, key); if (k) await beat(p, k);
};
const skipTalk = async p => { await ev(p, () => TBP.game.skipTalk()); };
const near = p => ev(p, () => { const g = TBP.game, t = g.beat.targets.find(t => !t.done), q = g.L.stand(t.x, t.z); g.place(g.p, { x: q.x, z: q.z }); });
// Where the first mark is on screen, once the camera faces it.
const mark = async p => {
  await ev(p, () => { const g = TBP.game, t = g.beat.targets.find(t => !t.done); TBP.view.yaw = Math.atan2(t.x - g.p.x, t.z - g.p.z); TBP.view.cut(); });
  await p.waitForTimeout(300);
  return (await wait(p, () => { const m = TBP.hud.marks.find(m => document.elementFromPoint(m.x, m.y)?.id === 'scene'); return m && { x: m.x, y: m.y }; })).jsonValue();
};
// Hold targets still so that a slow test frame cannot miss them.
const still = async p => {
  await ev(p, () => { const B = TBP.game.beat, { step } = B.def; B.t = Math.max(B.t, 5); B.def = { ...B.def, step: (g, B, dt, I) => step(g, B, 0, I) }; });
  await p.waitForTimeout(200);
  return ev(p, () => { const B = TBP.game.beat, s = TBP.view.moteScreen(B, B.want || B.motes.find(m => !m.done)); return { x: s.x, y: s.y }; });
};
const holdQte = p => ev(p, () => { const B = TBP.game.beat; B.ready = 0; B.win = B.left = 600; });
// Hold the needle of the zither on the mark.
const holdNeedle = p => ev(p, () => { const B = TBP.game.beat, step = B.def.step; B.cool = 0; B.def = { ...B.def, step: (g, B, dt, I) => { B.x = B.at; step(g, B, dt, I); } }; });
const onScreen = (p, x, y) => ev(p, ([x, y]) => { const s = TBP.view.moteScreen(TBP.game.beat, { x, y }); return [s.x, s.y]; }, [x, y]);
const calm = p => ev(p, () => { const B = TBP.game.beat; B.limit = B.left = 600; });
const ready = p => wait(p, () => TBP.game.beat?.t > 0.4);
const finish = p => ev(p, () => { const g = TBP.game; g.line = null; g.beat = null; g.add(100); g.finish(); });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!TBP.sound.c), false, 'no audio before a gesture');
    assert.match(await a.textContent('#credit'), /Built with Fish Audio/);
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'madness/campus');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => TBP.view.opts.shake), 0);
    await wait(a, () => TBP.sound.c?.state === 'running' && TBP.sound.cur);

    // voiced narration, then skip ahead
    await a.waitForSelector('#talk:not([hidden])'); await wait(a, () => TBP.sound.line?.s && TBP.game.line.voiced);
    await wait(a, () => TBP.game.line.t > 0.3); const l0 = await ev(a, () => TBP.game.line.b.id);
    await a.keyboard.press('Space'); await wait(a, id => TBP.game.line && TBP.game.line.b.id !== id, l0);
    // leaving mid-conversation comes back to the same line
    const l1 = await ev(a, () => TBP.game.line.b.id);
    await a.reload(); await screen(a, 'title'); await a.click('#play'); await wait(a, id => TBP.game?.line?.b.id === id, l1);
    await wait(a, () => TBP.sound.line?.s && TBP.game.line.voiced);
    await a.keyboard.press('KeyK'); await beat(a, 'go'); await wait(a, () => !TBP.sound.line);

    // walk, look, click a mark
    const p0 = await ev(a, () => ({ x: TBP.game.p.x, z: TBP.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(TBP.game.p.x - p.x, TBP.game.p.z - p.z) > 0.5, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => TBP.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(TBP.view.yaw - y) > 0.2, y0);
    await ev(a, () => { const g = TBP.game; g.place(g.p, { x: g.p.x, z: 16 }); TBP.view.cut(); });
    const m = await mark(a); await a.mouse.click(m.x, m.y); await a.waitForSelector('#talk:not([hidden])');

    // archive and pause
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]'); await a.waitForSelector('#jbody .entry'); await a.click('[data-tab=log]'); await a.waitForSelector('.logline'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => TBP.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => TBP.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.click('#skiptalk'); await playing(a, 'madness/stage');

    // a timed choice by number key
    await go(a, 'madness/stage', 'choice'); await calm(a); await a.waitForSelector('#timer:not([hidden])'); await ready(a);
    await a.keyboard.press('Digit2'); await wait(a, () => TBP.game.flags.called_out); await a.waitForSelector('#toast.on');

    // investigate and take notes
    await go(a, 'madness/ruan', 'find');
    await near(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await a.waitForSelector('#talk:not([hidden])'); await a.keyboard.press('KeyK'); await beat(a, 'find');
    await a.waitForSelector('#facts li');

    // autosave resumes at the same moment
    await wait(a, () => TBP.progress.beat > 0);
    await a.reload(); await screen(a, 'title'); assert.equal(await a.textContent('#playlabel'), 'Continue');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#play'); await beat(a, 'find');

    // the summary remembers
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rpicks'), /Call out to him/); assert.ok(await a.locator('#rnotes .entry').count() >= 1);
    await a.click('#rgo'); await playing(a, 'spring/forest');
    assert.equal(await ev(a, () => TBP.game.flags.called_out), 1, 'consequences carry over');
    await finish(a); await playing(a, 'spring/hut');

    // an earlier decision changes a later moment
    await go(a, 'spring/cell', 'recall');
    assert.ok(await ev(a, () => TBP.game.fate > 1)); await a.waitForSelector('#toast.on:has-text("You called out to him once")');
    let s = await still(a); await a.mouse.click(s.x, s.y); await wait(a, () => TBP.game.beat.got === 1);

    // seated looking, deduction, countdown, quick action
    await go(a, 'redcoast1/heli', 'find'); await a.click('#spots button >> nth=0'); await wait(a, () => TBP.game.stats.found === 1);
    await go(a, 'shooter/home', 'deduce'); await ready(a);
    const bad = await ev(a, () => TBP.game.beat.opts.find(o => o.it.bad).i); await a.click(`[data-pick="${bad}"]`);
    await skipTalk(a); await a.waitForSelector(`[data-pick="${bad}"]:disabled`);
    await go(a, 'shooter/lab', 'press'); await a.waitForSelector('#count:not([hidden])'); assert.match(await a.textContent('#count'), /^1173:/);
    await a.keyboard.press('KeyE'); await wait(a, () => TBP.game.beat?.k !== 'press');
    await go(a, 'rebellion/standoff', 'act'); await holdQte(a);
    await a.keyboard.press('KeyE'); await wait(a, () => TBP.game.beat?.hit >= 0 || TBP.game.beat?.k !== 'act');
    await go(a, 'spring/hut', 'hold'); await a.keyboard.down('KeyE'); await wait(a, () => TBP.game.beat.prog > 0.1); await a.keyboard.up('KeyE');

    // chapter list, failure and retry, Morse
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 32);
    await a.click('[data-ch=bugs]'); await a.click('[data-scene=highway]'); await beat(a, 'drive');
    await a.keyboard.down('KeyD'); await wait(a, () => TBP.game.beat.x > 1); await a.keyboard.up('KeyD');
    await ev(a, () => TBP.game.fail('Test failure')); await a.waitForSelector('#warn.on'); await wait(a, () => !TBP.game.failed && TBP.game.fails === 1);
    await go(a, 'flicker/miyunlab', 'find');
    await a.click('#pause'); await a.click('#skipbeat'); await skipTalk(a); await beat(a, 'morse');
    for (const d of await ev(a, () => TBP.game.beat.code)) await a.keyboard.press('Digit' + d);
    await wait(a, () => TBP.game.beat?.k !== 'morse');

    // aiming and instruments
    await go(a, 'dashi/moat', 'link'); s = await still(a); await a.mouse.click(s.x, s.y); await wait(a, () => TBP.game.beat.got === 1);
    await go(a, 'sophon/unfold', 'shoot'); s = await still(a); await a.mouse.click(s.x, s.y); await wait(a, () => TBP.game.beat.got === 1);
    await go(a, 'mozi/summit', 'track'); s = await still(a); await a.mouse.move(s.x - 5, s.y); await a.mouse.move(s.x, s.y); await wait(a, () => TBP.game.beat.on);
    await go(a, 'redcoast2/monitor', 'tune');
    await a.keyboard.down('KeyD'); await wait(a, () => TBP.game.beat.x > 0.55); await a.keyboard.up('KeyD');
    const tx = await ev(a, () => TBP.game.beat.x);
    await a.mouse.move(700, 360); await a.mouse.down(); await a.mouse.move(560, 360, { steps: 6 }); await a.mouse.up(); await wait(a, x => TBP.game.beat.x < x - 0.05, tx);
    await go(a, 'pool/flat', 'pool');
    const aim = await ev(a, () => { const B = TBP.game.beat, q = TBP.view.moteScreen(B, { x: (B.cue.x + Math.cos(B.line)) / 1.1, y: (B.cue.y + Math.sin(B.line)) / 0.55 }); return [q.x, q.y]; });
    await a.mouse.click(...aim); await wait(a, () => TBP.game.beat?.got === 1 || TBP.game.beat?.k !== 'pool');
    await go(a, 'copernicus/gothic', 'orbit');
    for (const [i, x, y] of [[1, -0.5, -0.3], [2, 0.5, -0.2], [3, 0, 0.5]]) { await a.mouse.click(...await onScreen(a, x, y)); await wait(a, i => TBP.game.beat.got === i, i); }
    await go(a, 'problem/temple', 'orbit', 1); await wait(a, () => TBP.game.beat.w > 0.6);
    await a.keyboard.press('Digit' + (1 + await ev(a, () => TBP.game.beat.best))); await wait(a, () => TBP.game.beat.got === 1);
    await go(a, 'newton/qinhall', 'gates'); await ready(a);
    await a.click(`[data-pick="${await ev(a, () => TBP.game.beat.want)}"]`); await wait(a, () => TBP.game.beat.got === 1);
    await go(a, 'guzheng/canal', 'zither'); await holdNeedle(a); await a.keyboard.press('KeyE'); await wait(a, () => TBP.game.beat.got === 1);
    await go(a, 'kingwen/waste', 'trek'); await a.waitForSelector('#g1label:text("Warmth")');
    await go(a, 'redcoast5/signal', 'fly'); await a.keyboard.down('KeyE'); await wait(a, () => TBP.game.beat.boost > 0.3); await a.keyboard.up('KeyE');

    await go(a, 'spring/cell'); await finish(a); await a.waitForSelector('#rpicks .entry:has-text("You called out to him once")');
    await go(a, 'ruins/ruins'); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    assert.equal(await a.textContent('#etitle'), 'You chose people'); assert.match(await a.textContent('#estanding'), /You called out to him once/);
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /5\/88 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.click('#journal'); await a.click('[data-tab=picks]'); await a.waitForSelector('#jbody .entry:has-text("You called out to him once")');
    await a.context().close();
    console.log('desktop: voices, audio, settings, movement, look, dialogue, notes, autosave, choices, consequences, deduction, countdown, quick actions, chapters, Morse, retry, aiming, tracking, receiver, pool, orbits, gates, zither, driving, flight, ending OK');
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
    await m.tap('#play'); await playing(m, 'madness/campus');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');

    await wait(m, () => TBP.game.line?.t > 0.3); const l0 = await ev(m, () => TBP.game.line.b.id);
    await m.tap('#next'); await wait(m, id => TBP.game.line && TBP.game.line.b.id !== id, l0);
    await m.tap('#skiptalk'); await beat(m, 'go');

    // stick, look, tap a mark
    const p0 = await ev(m, () => ({ x: TBP.game.p.x, z: TBP.game.p.z }));
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await wait(m, p => Math.hypot(TBP.game.p.x - p.x, TBP.game.p.z - p.z) > 0.5, p0);
    await touch('touchEnd'); await wait(m, () => TBP.input.touch.y === 0 && !document.getElementById('stick').classList.contains('on'));
    const y0 = await ev(m, () => TBP.view.yaw);
    await touch('touchStart', [320, 450]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(TBP.view.yaw - y) > 0.2, y0);
    await go(m, 'madness/ruan', 'find');
    await near(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#skiptalk'); await beat(m, 'find'); await m.waitForSelector('#facts li');

    await go(m, 'madness/stage', 'choice'); await calm(m); await ready(m);
    await m.tap('#choices button >> nth=1'); await wait(m, () => TBP.game.flags.called_out);

    await go(m, 'redcoast1/heli', 'find'); await m.tap('#spots button >> nth=0'); await wait(m, () => TBP.game.stats.found === 1);
    await go(m, 'rebellion/standoff', 'act'); await holdQte(m);
    await touch('touchStart', await mid('#qtebtn')); await touch('touchEnd'); await wait(m, () => TBP.game.beat?.hit >= 0 || TBP.game.beat?.k !== 'act');
    await go(m, 'spring/hut', 'hold');
    await touch('touchStart', [195, 400]); await wait(m, () => TBP.game.beat.prog > 0.1); await touch('touchEnd');

    // steer and boost together
    await go(m, 'redcoast5/signal', 'fly');
    const hit = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [100, 690]); await touch('touchMove', [120, 670]);
    await touch('touchStart', [120, 670], hit);
    await wait(m, () => TBP.game.beat.boost > 0.2 && TBP.input.touch.x > 0);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => TBP.input.touch.x === 0 && !TBP.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => TBP.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    const drag = async (x0, x1, y = 420) => { await touch('touchStart', [x0, y]); for (let i = 1; i <= 8; i++) await touch('touchMove', [x0 + (x1 - x0) * i / 8, y]); await touch('touchEnd'); };
    await go(m, 'spring/cell', 'recall'); let s = await still(m); await m.touchscreen.tap(s.x, s.y); await wait(m, () => TBP.game.beat.got === 1);
    await go(m, 'shooter/city', 'sketch');
    const k = await ev(m, () => { const B = TBP.game.beat, q = TBP.view.moteScreen(B, B.motes[0]); return [q.x, q.y]; });
    await touch('touchStart', k); await wait(m, () => TBP.game.beat.motes[0].k > 0.1); await touch('touchEnd');
    await go(m, 'mozi/summit', 'track'); s = await still(m);
    await touch('touchStart', [s.x - 30, s.y]); await touch('touchMove', [s.x, s.y]); await wait(m, () => TBP.game.beat.on); await touch('touchEnd');
    await go(m, 'flicker/miyunlab', 'morse'); for (const d of await ev(m, () => TBP.game.beat.code)) await m.tap(`#keys [data-d="${d}"]`); await wait(m, () => TBP.game.beat?.k !== 'morse');
    await go(m, 'redcoast2/monitor', 'tune'); await drag(150, 250); await wait(m, () => TBP.game.beat.x > 0.6);
    await go(m, 'pool/flat', 'pool'); const a0 = await ev(m, () => TBP.game.beat.a); await drag(150, 250); await wait(m, a => TBP.game.beat.a < a - 0.05, a0);
    await touch('touchStart', await mid('#qtebtn')); await wait(m, () => TBP.game.beat.power > 0.2); await touch('touchEnd'); await wait(m, () => TBP.game.beat.st === 'roll');
    await go(m, 'copernicus/gothic', 'orbit'); await m.touchscreen.tap(...await onScreen(m, 0.4, 0.3)); await wait(m, () => TBP.game.beat.got === 1);
    await go(m, 'problem/temple', 'orbit', 1); await wait(m, () => TBP.game.beat.w > 0.6);
    const best = await ev(m, () => TBP.game.beat.best), cell = await onScreen(m, 0, (1 - best) * 2 / 3);
    await m.touchscreen.tap(...cell); await wait(m, b => TBP.game.beat.sel === b && TBP.game.beat.picked, best);
    await m.touchscreen.tap(...cell); await wait(m, () => TBP.game.beat.got === 1);
    await go(m, 'guzheng/canal', 'zither'); await holdNeedle(m); await m.touchscreen.tap(195, 400); await wait(m, () => TBP.game.beat.got === 1);
    await go(m, 'bugs/highway', 'drive');
    await touch('touchStart', [200, 600]); await touch('touchMove', [220, 600]); await touch('touchMove', [250, 600]);
    await wait(m, () => TBP.game.beat.x > 1); await touch('touchEnd');

    await ev(m, () => { TBP.game.beat.hp = 1e6; });
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => TBP.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    for (const [width, height] of [[844, 390], [820, 1180], [1180, 820]]) {
      await m.setViewportSize({ width, height }); await wait(m, w => TBP.hud.w === w, width);
      for (const id of ['#t-act', '#pause', '#journalbtn']) {
        const [x, y] = await mid(id);
        assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable at ${width}x${height}`);
      }
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch=spring]'); await m.tap('[data-scene=hut]'); await playing(m, 'spring/hut');
    await m.context().close();
    console.log('touch: scrolling, dialogue, stick, look, notes, choices, quick actions, steer+boost, cancel, aiming, photography, tracking, Morse, receiver, pool, orbits, zither, driving, settings, landscape, tablet, chapters, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'second/factions', 'find'); await wait(p1, () => TBP.link.status === 'live');
    await go(p2, 'second/factions', 'find');
    for (const p of [p1, p2]) { await wait(p, () => TBP.link.peers.size >= 1 && TBP.view.peerV.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => { const g = TBP.game, q = g.L.stand(g.p.x + 1.5, g.p.z + 1.5); g.place(g.p, q); return g.p.x; });
    await wait(p1, x => [...TBP.link.peers.values()].some(q => Math.abs(q.x - x) < 0.2), x);
    await p2.click('#signalbtn'); await wait(p1, () => TBP.game.aid > 0);
    await wait(p1, () => TBP.link.world.data > 0);
    await ev(p2, () => { const g = TBP.game, t = g.beat.targets[0]; g.place(g.p, g.L.stand(t.x, t.z)); g.touch(t); });
    await wait(p1, () => TBP.game.beat.targets[0].shared);

    await go(p1, 'frontiers/hallway', 'choice'); await go(p2, 'frontiers/hallway', 'choice'); await calm(p1); await calm(p2); await ready(p2);
    await p2.click('#choices button >> nth=0'); await p1.waitForSelector('[data-pick="0"] em');

    await go(p2, 'madness/ruan', 'find'); await wait(p1, () => TBP.view.peerV.size === 0 || TBP.link.here.length < TBP.link.peers.size);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 'madness/ruan');
    await wait(p2, () => TBP.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => TBP.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => TBP.link.here.length === 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, signals, shared data, shared clues, decisions, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => TBP.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => TBP.view.R.level === 'low');
    await q.selectOption('#o-timer', 'off');
    await q.click('#dlg-settings [data-close]'); await go(q, 'frontiers/hallway', 'choice'); assert.ok(await q.isHidden('#timer'));
    await q.context().close();
    console.log('text entry, untimed choices and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('pool/flat', { seed: 4, beat: 'pool', hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    const v = await f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('madness/campus', { line: 'Beijing', cam: { d: [3, 2] } }); A.step(1 / 60); return A.cues()[0]; });
    assert.ok(v.voice);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
