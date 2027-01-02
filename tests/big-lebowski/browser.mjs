// Real keyboard, mouse and multi-touch input, voices, two live profiles, saves, resuming,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
// WEBKIT=1 (or a path to WebKit) runs the iPhone and iPad checks in Safari's engine instead.
// BL_SMOKE=1 publishes no scores. ONLY=desk,touch narrows the run.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BL_URL ?? 'http://localhost:8766/games/big-lebowski/';
const WK = process.env.WEBKIT;
const only = process.env.ONLY ?? (WK ? 'safari' : null), live = !!process.env.BL_SMOKE;
const browser = WK ? await webkit.launch(WK === '1' ? {} : { executablePath: WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (only ? only.split(',').includes(k) : k !== 'safari');
const CH = 1;

// A fixed proving ground played in place of chapter 2, borrowing that chapter's recorded lines.
async function sandbox(CH) {
  const real = await BL.loadChapter(CH);
  const all = Object.values(real.blocks).flat().filter(l => l.k === 'say');
  const long = all.filter(l => l.text.length > 40 && l.text.length < 70 && !l.fx && /^(dude|walter)$/.test(l.who)), pool = long.length >= 4 ? long : all;
  const L = (i, how) => ({ ...pool[i % pool.length], how });
  const lines = { a: [L(0), L(1), L(2, 'cue')], b: [L(3), L(0, 'cut')], c: [L(1), L(2)], d: [L(3)] };
  const far = g => g.rel('start', 0, 9), near = (g, dx) => g.w.free(g.rel('start', dx, 5));
  const steps = {
    card: g => g.card('Somewhere out west', { sub: 'A long way from anywhere', sec: 1e6 }),
    talk: function* (g) { g.vars.grades = yield g.talk('a'); yield 1e6; },
    cut: function* (g) { g.vars.grades = yield g.talk('b'); yield 1e6; },
    choose: function* (g) { g.vars.pick = yield g.choose([{ text: 'Ask about the rug', q: 1 }, { text: 'Let it slide and order another round for everybody at the table', q: 2 }, { text: 'Say nothing', q: 0 }], { prompt: 'What now?' }); g.mark('chosen'); yield 1e6; },
    doc: function* (g) { yield g.read('A note', 'Back in five minutes.\n\nLeave the briefcase by the door and do not wait around.'); g.vars.read = 1; yield 1e6; },
    walk: g => g.go(far(g), 'Walk over to the far side of the lot'),
    explore: g => g.explore([{ at: near(g, -3), label: 'Look at the first thing' }, { at: near(g, 3), label: 'Look at the second thing' }, { at: near(g, 0), label: 'A third thing' }], { goal: 'Have a look around' }),
    timing: g => g.timing({ n: 3, verb: 'Swing', goal: 'Time it right' }),
    mash: g => g.mash({ sec: 6, verb: 'Push' }),
    dodge: g => g.dodge({ n: 20, warn: 5 }),
    scrub: g => g.scrub({ n: 30 }),
    mix: g => g.mix({}),
    rhythm: g => g.rhythm({ n: 40, lanes: 3 }),
    abide: g => g.abide({ say: 'c' }),
    both: g => g.play({ kind: 'both', mode: 'move', buttons: { act: 'Hop', alt: 'Duck' }, goal: 'Steer and hop', update(dt, i, g) { g.vars.x = i.x; g.vars.y = i.y; if (i.held) g.vars.held = 1; if (i.alt) g.vars.alt = 1; }, auto: () => ({}) }),
    drive: function* (g) { g.me.board('car', 0); yield g.drive({ car: 'car', from: 5, goal: 'Drive down the road', limit: 300 }); },
    bowl: g => g.bowl({ rolls: 1, quick: true, onRoll: g => { g.vars.rolled = 1; } }),
  };
  const scenes = Object.entries(steps).map(([id, run]) => ({ id, title: id, set: id === 'bowl' ? 'alley' : 'lot', look: 'day', music: 'theme', amb: 'suburb', quiet: true,
    me: id === 'bowl' ? ['dude', 'lane0'] : ['dude', 'start'], cast: id === 'bowl' || id === 'drive' ? {} : { walter: 'start@1.5,1.5,3.6' },
    props: id === 'drive' ? { car: ['torino', 'start'] } : {}, *run(g) { g.mark(id); yield run(g); yield 1e6; } }));
  BL.override(CH, { lines, scenes });
  window.STEPS = Object.keys(steps);
}

async function open(opts = desk, { offline = false, query = '?debug&q=min', box = true } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.BL); if (box) await ev(p, sandbox, CH); }
  return p;
}
const reload = async p => { await p.reload(); await screen(p, 'title'); await wait(p, () => window.BL); await ev(p, sandbox, CH); };
const playing = (p, i = -1) => wait(p, i => BL.screen === 'play' && BL.game?.mode === 'play' && BL.stage.g === BL.game && (i < 0 || BL.game.ch.i === i), i);
const go = async (p, step, ch = CH) => {
  await ev(p, ([s, ch]) => BL.launch(ch, STEPS.indexOf(s)), [step, ch]);
  await wait(p, ([s, ch]) => BL.screen === 'play' && BL.game?.sc.id === s && BL.game.ch.i === ch && BL.stage.g === BL.game && BL.game.time > 0.1, [step, ch]);
};
const finish = p => ev(p, () => { const g = BL.game; g.si = g.ch.scenes.length - 1; g.finish(); });
const pos = p => ev(p, () => [BL.game.me.b.x, BL.game.me.b.z]);
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => Math.hypot(BL.game.me.b.x - x, BL.game.me.b.z - z) > d, [x, z, d]);
const toItem = (p, i = 0) => ev(p, i => { const g = BL.game, it = g.items[i]; g.me.b.place({ ...g.w.free({ ...it.p }), ry: 0 }); }, i);
const ready = p => wait(p, () => BL.game.dlg?.t > 0.35);
const onBeat = p => wait(p, () => BL.game.cueS && BL.game.cueS.t > BL.game.cueS.at - 0.08);
const asked = p => wait(p, () => BL.game.ask?.t > 0.4);
const voiced = p => ev(p, () => !!BL.voices.pack);

// Text drawn over the middle of the picture, and controls that fall off the screen or under one another.
const layout = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, hud = document.getElementById('hud'), bad = [];
  const core = [W * 0.38, H * 0.4, W * 0.62, H * 0.6];
  const seen = e => (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true }) : e.getClientRects().length > 0);
  const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    const clip = n.parentElement.closest('.scroll, #choices, #choicelist')?.getBoundingClientRect();
    for (const r of range.getClientRects()) {
      if (clip && (r.top >= clip.bottom || r.bottom <= clip.top)) continue;
      if (r.right > core[0] && r.left < core[2] && r.bottom > core[1] && r.top < core[3]) { bad.push('middle: ' + n.data.slice(0, 40)); break; }
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { bad.push('offscreen: ' + n.data.slice(0, 40)); break; }
    }
  }
  for (const b of hud.querySelectorAll('button')) {
    if (!seen(b)) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, clip = b.closest('.scroll, #choices, #choicelist')?.getBoundingClientRect();
    if (clip && (y > clip.bottom || y < clip.top)) continue;
    if (b.closest('#result') === null && !document.getElementById('result').hidden) continue;
    if (!b.contains(document.elementFromPoint(x, y))) bad.push('covered: ' + (b.id || b.textContent.slice(0, 30)));
  }
  const boxes = ['tl', 'tr', 'dock', 'pads'].map(id => document.getElementById(id)).filter(seen).map(e => [e.id, [...e.children].filter(seen).map(k => k.getBoundingClientRect()).filter(r => r.height)]);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
    if (boxes[i][1].some(a => boxes[j][1].some(b => a.width && b.width && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2))) bad.push(`overlap: ${boxes[i][0]} ${boxes[j][0]}`);
  return bad;
});

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!BL.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await wait(a, () => BL.sound.c?.state === 'running' && BL.sound.cur?.n === 'theme');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 0);
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => BL.stage.opts.shake), 0);
    assert.ok(await voiced(a), 'the first chapter has voices');

    await go(a, 'talk'); await a.waitForSelector('#subs:not([hidden])');
    await wait(a, () => BL.voices.cur?.sp === BL.game.dlg && BL.sound.duck);
    assert.ok(await ev(a, () => Math.abs(BL.game.dlg.dur - BL.voices.cur.c.b.duration) < 0.2));
    await wait(a, () => { const f = BL.game.dlg?.who && BL.stage.fig(BL.game.dlg.who.id); return f?.perf.state === 'speak' && f.perf.line.real && f.lips?.open > 0.2; });
    assert.ok(await ev(a, () => BL.view.shot.on && !!BL.view.shot.subject), 'the renderer knows who is in shot');
    await wait(a, () => BL.sound.bedCur && BL.sound.syn.samples.step);
    await ready(a); await ev(a, () => { window.first = BL.game.dlg; }); await a.keyboard.press('Space'); await wait(a, () => BL.game.dlg !== window.first);
    await ready(a); await a.mouse.click(640, 300);
    await a.waitForSelector('#cue:not([hidden])'); await onBeat(a); await a.keyboard.press('Space');
    await wait(a, () => BL.game.stats.perfect + BL.game.stats.good === 1);
    await a.click('#skip'); await wait(a, () => BL.game.vars.grades && !BL.voices.cur);
    await go(a, 'cut'); await onBeat(a); await a.click('#cue'); await wait(a, () => BL.game.stats.perfect + BL.game.stats.good === 1);

    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => BL.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => BL.game.time), frozen);
    await a.click('#log'); await a.waitForSelector('#dlg-log[open] #logbody b'); await a.click('#dlg-log [data-close]');
    await a.keyboard.press('Escape'); await screen(a, 'play');

    await go(a, 'walk');
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => BL.stage.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(BL.stage.yaw - y) > 0.2, y0);
    await go(a, 'explore'); await toItem(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => BL.game.used === 1);

    await go(a, 'timing'); await ev(a, () => { const G = BL.game.game; G.period = 1e9; G.pos = G.at; });
    await a.waitForTimeout(400); await a.keyboard.press('Space'); await wait(a, () => BL.game.game.hits === 1);
    await go(a, 'dodge'); await a.keyboard.press('KeyA'); await wait(a, () => BL.game.game.at === 0);
    await go(a, 'scrub'); await a.mouse.move(400, 300); await a.mouse.down();
    for (let i = 0; i < 4; i++) await a.mouse.move(i % 2 ? 400 : 800, 300, { steps: 6 });
    await a.mouse.up(); await wait(a, () => BL.game.game.v > 0.05);
    await go(a, 'mix'); await a.waitForTimeout(200); await a.keyboard.down('Space'); await wait(a, () => BL.game.game.v > 0.2 && BL.sound.loops.pour?.g); await a.keyboard.up('Space'); await wait(a, () => BL.game.game.i === 1);
    await go(a, 'drive'); await a.keyboard.down('KeyW'); await wait(a, () => BL.game.game.car.v > 3); await a.keyboard.up('KeyW');
    await go(a, 'doc'); await a.waitForSelector('#doc:not([hidden])'); await a.waitForTimeout(700); await a.click('#docclose'); await wait(a, () => BL.game.vars.read);
    await go(a, 'choose'); await asked(a); await a.keyboard.press('Digit2'); await wait(a, () => BL.game.vars.pick === 1);
    await ev(a, () => BL.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => BL.game?.mode === 'play' && BL.game.fails === 1 && BL.game.vars.pick === 1);
    await go(a, 'bowl');
    for (let i = 0; i < 80 && !(await ev(a, () => BL.game.vars.rolled)); i++) { await a.keyboard.down('Space'); await a.waitForTimeout(350); await a.keyboard.up('Space'); await a.waitForTimeout(250); }
    assert.ok(await ev(a, () => BL.game.vars.rolled), 'a ball can be rolled from the keyboard');
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    await a.click('#rgo'); await playing(a, CH + 1);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 23); assert.equal(await a.locator('#chaplist li.done').count(), 1);
    await a.click(`[data-ch="${CH}"]`); await a.click('[data-sc="2"]'); await wait(a, () => BL.game?.sc.id === 'cut');
    await ev(a, () => BL.launch(22)); await playing(a, 22); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await reload(a);
    assert.match(await a.textContent('#record'), /2\/23 chapters/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: audio, voices, settings, timing, cutting in, pause, movement, look, games, driving, bowling, retry, chapters, ending, saves OK');
  }

  if (want('resume')) {
    for (const offline of [false, true]) {
      const r = await open(small, { offline });
      assert.equal(await r.textContent('#playlabel'), 'Start');
      await go(r, 'choose'); await asked(r); await r.click('#choicelist button >> nth=2');
      await wait(r, () => JSON.parse(localStorage.getItem('big-lebowski.bookmark-v1'))?.until === 1);
      await reload(r); await wait(r, () => document.getElementById('playlabel').textContent === 'Continue');
      await r.click('#play'); await playing(r, CH);
      assert.deepEqual(await ev(r, () => [BL.game.sc.id, BL.game.vars.pick]), ['choose', 2]);
      await go(r, 'walk'); await r.click('#pause'); assert.match(await r.textContent('#pausenote'), /saved/); await r.click('#quit'); await screen(r, 'title');
      await reload(r); await r.click('#play'); await playing(r, CH);
      assert.equal(await ev(r, () => BL.game.sc.id), 'walk');
      await r.context().close();
    }
    console.log('resume: mid-scene autosave survives reload, online and offline OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { await m.waitForSelector(sel); const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${sel} is ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(200); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 0);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');

    await go(m, 'talk'); await ready(m); assert.ok(await m.isHidden('#touch'));
    await ev(m, () => { window.first = BL.game.dlg; }); await m.touchscreen.tap(195, 400); await wait(m, () => BL.game.dlg !== window.first);
    await ready(m); await m.touchscreen.tap(195, 400);
    await onBeat(m); await touch('touchStart', await mid('#cue')); await touch('touchEnd'); await wait(m, () => BL.game.stats.perfect + BL.game.stats.good === 1);
    await m.tap('#skip'); await wait(m, () => BL.game.vars.grades);
    await go(m, 'choose'); await asked(m); await m.tap('#choicelist button >> nth=0'); await wait(m, () => BL.game.vars.pick === 0);

    await go(m, 'walk'); await m.waitForSelector('#touch:not([hidden])');
    const p0 = await pos(m);
    await touch('touchStart', [90, 720]); await touch('touchMove', [90, 700]); await touch('touchMove', [90, 670]);
    await moved(m, p0); await touch('touchEnd'); await wait(m, () => BL.input.touch.y === 0);
    await touch('touchStart', [90, 720]); await touch('touchMove', [120, 670]); await touch('touchCancel');
    await wait(m, () => BL.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    const y0 = await ev(m, () => BL.stage.yaw);
    await touch('touchStart', [320, 450]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(BL.stage.yaw - y) > 0.2, y0);

    await go(m, 'both');
    const act = await mid('[data-act=act]', 1);
    await touch('touchStart', [90, 720]); await touch('touchMove', [90, 700]); await touch('touchMove', [90, 670]);
    await touch('touchStart', [90, 670], act);
    await wait(m, () => BL.game.vars.held && BL.game.vars.y > 0.5);
    assert.equal(await m.getAttribute('[data-act=act]', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => BL.input.touch.y === 0 && !BL.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => BL.game.vars.alt);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => BL.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => BL.hud.W === 844);
    for (const id of ['[data-act=act]', '[data-act=alt]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.setViewportSize({ width: 390, height: 844 }); await wait(m, () => BL.hud.W === 390);
    await go(m, 'explore'); await toItem(m); await m.tap('#prompt'); await wait(m, () => BL.game.used === 1);
    await go(m, 'mash');
    await touch('touchStart', await mid('[data-act=act]')); await wait(m, () => BL.game.game.v > 0.2); await touch('touchEnd'); await wait(m, () => !BL.input.touch.held.size);
    await go(m, 'dodge');
    await touch('touchStart', [300, 450]); await touch('touchMove', [240, 450]); await touch('touchEnd'); await wait(m, () => BL.game.game.at === 0);
    await go(m, 'drive');
    await touch('touchStart', [90, 720]); await touch('touchMove', [90, 660]); await wait(m, () => BL.game.game.car.v > 2); await touch('touchEnd');
    await go(m, 'doc'); await m.waitForTimeout(700); await m.tap('#docclose'); await wait(m, () => BL.game.vars.read);

    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap(`[data-ch="${CH}"]`); await m.tap('[data-sc="0"]'); await wait(m, () => BL.game?.sc.id === 'card');
    await m.context().close();
    console.log('touch: scrolling, dialogue, cues, choices, walking, cancel, look, steer+act, settings, landscape, prompt, hold, swipe, drive, chapters, offline OK');
  }

  if (want('layout')) {
    const sizes = [[1280, 720, 0], [1920, 1080, 0], [390, 844, 1], [844, 390, 1], [360, 640, 1], [667, 375, 1], [820, 1180, 1], [1180, 820, 1]];
    const faults = [];
    for (const touch of [0, 1]) {
      const mine = sizes.filter(s => s[2] === touch);
      const p = await open({ viewport: { width: mine[0][0], height: mine[0][1] }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }, { offline: true });
      const check = async what => {
        await ev(p, () => { const g = BL.game; g.update = () => {}; });
        for (const [width, height] of mine) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => BL.hud.W === w && BL.hud.H === h, [width, height]);
          await ev(p, () => { BL.hud.subFor = null; BL.hud.update(BL.game, 0, BL.input.device, BL.stage, false); for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish(); });
          for (const f of await layout(p)) faults.push(`${width}x${height} ${what}: ${f}`);
          if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${what}-${width}x${height}.png` });
        }
      };
      const long = 'The wind had dropped over the desert, and for a while nobody said a word; then, quite suddenly, somebody asked whose turn it was to bowl.';
      const stretch = () => ev(p, t => { const s = BL.game.dlg || BL.game.bg; if (s) { s.line = { ...s.line, text: t }; s.t = 0.1; } }, long);
      const over = () => ev(p, t => { const g = BL.game; g.bg = { line: { ...g.ch.blocks.a[0], text: t }, name: 'Walter', t: 0.1, dur: 100, bg: true }; }, long);
      await go(p, 'card'); await check('card');
      await go(p, 'talk'); await stretch(); await check('talk');
      await go(p, 'cut'); await stretch(); await ev(p, t => { BL.game.cueS.line = { ...BL.game.cueS.line, text: t }; BL.hud.cueFor = null; }, long); await check('cut');
      await go(p, 'choose'); await check('choose');
      await go(p, 'doc'); await check('doc');
      await go(p, 'explore'); await toItem(p); await p.waitForSelector('#prompt:not([hidden])'); await over();
      await ev(p, () => BL.hud.banner('Chapter 2', 'Tied the Room Together', 'At the lanes', 1e6)); await check('explore');
      for (const s of ['timing', 'rhythm', 'mix', 'both', 'drive']) { await go(p, s); await over(); await check(s); }
      await go(p, 'bowl'); await wait(p, () => BL.game.game); await p.waitForTimeout(800);
      await ev(p, () => { BL.game.hud.panel = { kind: 'table', title: 'League', rows: [['You', 120, true], ['Walter', 98], ['Donny', 140], ['Smokey', 77]] }; }); await check('bowl');
      await go(p, 'walk'); await finish(p); await p.waitForSelector('#result:not([hidden])'); await check('result');
      await p.context().close();
    }
    assert.ok(!faults.length, faults.join('\n'));
    console.log('layout: words stay at the edges on desktop, phone and tablet OK');
  }

  if (want('safari')) {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const s = await open({ ...devices[name], deviceScaleFactor: 1 }, { query: '?debug&q=low' });
      await s.tap('#m-solo'); await s.tap('#play'); await playing(s, 0);
      await go(s, 'talk'); await wait(s, () => BL.sound.c?.state === 'running' && BL.voices.cur?.sp === BL.game.dlg);
      await go(s, 'explore'); await toItem(s); await s.tap('#prompt'); await wait(s, () => BL.game.used === 1);
      await go(s, 'walk'); await s.waitForSelector('#touch:not([hidden])');
      const p0 = await pos(s);
      await ev(s, () => {
        const z = document.getElementById('stickzone'), fire = (type, x, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
        const y = innerHeight - 150; fire('pointerdown', 80, y); fire('pointermove', 80, y - 50); window.lift = () => fire('pointerup', 80, y - 50);
      });
      await moved(s, p0); await ev(s, () => window.lift());
      assert.deepEqual(await layout(s), []);
      await s.tap('#pause'); await s.tap('#settings2'); await s.selectOption('#o-quality', 'medium');
      await wait(s, () => BL.view.qname === 'medium' && BL.stage.g === BL.game);
      await s.tap('#dlg-settings [data-close]'); await s.tap('#resume'); await screen(s, 'play');
      await go(s, 'choose'); await asked(s); await s.tap('#choicelist button >> nth=0'); await wait(s, () => BL.game.vars.pick === 0);
      await reload(s); await wait(s, () => document.getElementById('playlabel').textContent === 'Continue');
      await s.tap('#play'); await playing(s, CH);
      await s.context().close();
    }
    console.log('safari: iPhone and iPad audio, voices, touch, quality switch, choices and resuming OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'explore'); await wait(p1, () => BL.link.status === 'live');
    await go(p2, 'explore');
    for (const p of [p1, p2]) { await wait(p, () => BL.net.peers.size >= 1 && BL.stage.peers.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (BL.game.me.b.x += 1.5));
    await wait(p1, x => [...BL.net.peers.values()].some(q => Math.abs(q.x - x) < 0.3), x);
    await toItem(p2); await p2.waitForSelector('#prompt:not([hidden])'); await p2.keyboard.press('KeyE');
    await wait(p1, () => BL.game.used === 1);
    await ev(p1, () => { BL.game.mellow = 0.2; });
    await p2.click('#aid'); await wait(p1, () => BL.game.mellow > 0.4);
    await wait(p1, () => BL.link.world.vibes > 0);
    await go(p2, 'walk'); await wait(p1, () => BL.stage.peers.size === 0 && [...BL.net.peers.values()][0]?.sc === STEPS.indexOf('walk'));
    await p1.click('#pause'); await p1.click('#follow button'); await wait(p1, () => BL.game?.sc.id === 'walk');
    await wait(p2, () => BL.stage.peers.size >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => BL.net.peers.size === 0);
    await p2.click('#resume'); await wait(p1, () => BL.net.peers.size === 1);
    for (const p of [p1, p2]) { await ev(p, () => BL.launchLeague()); await playing(p, 63); await wait(p, () => BL.link.status === 'live'); }
    for (const p of [p1, p2]) await wait(p, () => document.getElementById('net').textContent === 'Live · 2');
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, shared finds, rounds, follow, pause and rejoin, league night OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => BL.demo);
    await go(q, 'drive'); await q.click('#pause'); await q.click('#settings2');
    await q.selectOption('#o-quality', 'medium'); await wait(q, () => BL.view.qname === 'medium' && BL.stage.g === BL.game);
    q.on('console', m => { if (/Texture marked for update/.test(m.text())) errors.push(m.text()); });
    await q.selectOption('#o-quality', 'low'); await wait(q, () => BL.view.qname === 'low' && BL.stage.g === BL.game);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('tied', 0, { skip: 2, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n || c.voice) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await ev(f, async () => (await window.__TRAILER__.mix([{ t: 0, n: 'strike' }, { t: 0.2, n: 'hit' }], 1, 8000)).length > 1000));
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }

  if (want('render')) {
    for (const q of ['low', 'medium', 'high']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      f.on('console', m => { if (/Texture marked for update/.test(m.text())) errors.push(`${q}: ${m.text()}`); });
      await wait(f, () => window.__TRAILER__);
      for (const set of ['alley', 'lot', 'bungalow', ...(q === 'high' ? [] : ['alley'])]) {
        const r = await ev(f, async set => {
          const A = window.__TRAILER__, V = A.view, gl = V.r.getContext();
          await A.preview({ set, look: 'day', me: ['dude', 'start'], cam: { on: 'me', a: 2.6, d: 3, h: 1.6 } }); A.skip(1); A.step(1 / 60);
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let sum = 0, sq = 0; for (let k = 0; k < px.length; k += 4) { const l = (px[k] + px[k + 1] + px[k + 2]) / 3; sum += l; sq += l * l; }
          const n = W * H, mean = sum / n;
          let samplers = 0, lit = 0, flat = 0;
          for (const p of V.r.info.programs) {
            let c = 0;
            for (let k = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; k >= 0; k--) { const u = gl.getActiveUniform(p.program, k); if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(u.type)) c += u.size; }
            samplers = Math.max(samplers, c);
          }
          V.world.traverse(o => { if (o.userData.m && o.material.isMeshStandardMaterial && o.material.normalMap) lit++; if (o.material?.isMeshLambertMaterial) flat++; });
          return { mean, spread: Math.sqrt(sq / n - mean * mean), samplers, lit, flat, env: !!V.scene.environment, post: !!V.post };
        }, set);
        const at = `${q} ${set}: ${JSON.stringify(r)}`;
        assert.ok(r.mean > 4 && r.mean < 235 && r.spread > 4, at);
        assert.ok(r.samplers <= 16 && r.lit > 3 && !r.flat && r.env && r.post, at);
      }
      await f.context().close();
    }
    console.log('render: physically based picture at low, medium and high within WebGL 2 limits OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
