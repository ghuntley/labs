// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles,
// saves, leaderboard, offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. LFOD_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.LFOD_URL ?? 'http://localhost:8766/games/live-free-or-die/';
const only = process.env.ONLY, live = !!process.env.LFOD_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.LFOD); }
  return p;
}
const playing = (p, key) => wait(p, key => LFOD.screen === 'play' && LFOD.game && !LFOD.wait && (!key || LFOD.game.scene.key === key), key);
const speaking = p => wait(p, () => LFOD.game.line && LFOD.sound.voices.now?.src && LFOD.sound.voices.now.v === LFOD.game.line.v);
const line = p => wait(p, () => LFOD.game.line && LFOD.game.lt > 0.3 && !document.getElementById('talk').hidden);
const said = p => ev(p, () => LFOD.game.heard.length);
const nextLine = (p, n) => wait(p, n => LFOD.game.heard.length > n, n);
const scene = async (p, key) => { await ev(p, key => { LFOD.launch(LFOD.SCENES.find(s => s.key === key).i); }, key); await playing(p, key); await ev(p, () => { LFOD.game.auto = false; }); };
// Straight into a mission, past its briefing.
const go = async (p, id, { brief = false, god = true } = {}) => {
  await ev(p, id => { if (id === 'free') LFOD.launchFree(); else LFOD.launch(LFOD.SCENES.find(s => s.play.includes(id)).i, null, id); }, id);
  await wait(p, id => LFOD.screen === 'play' && LFOD.game?.m?.id === id && !LFOD.wait && !document.getElementById('brief').hidden, id);
  await ev(p, god => { LFOD.game.m.god = god; }, god);
  if (brief) return;
  await ev(p, () => document.getElementById('fgo').click());
  await wait(p, () => LFOD.input.mode === 'play'); await frames(p);
};
// Screen point of a mission coordinate, found by probing the scene's own mapping.
const spot = (p, x, y) => ev(p, ([x, y]) => {
  const s = LFOD.view.scene, f = LFOD.view.free; let a = f.x + f.w / 2, b = f.y + f.h / 2;
  for (let i = 0; i < 12; i++) {
    const o = s.aim(a, b), u = s.aim(a + 4, b), v = s.aim(a, b + 4);
    const j = [(u.x - o.x) / 4, (v.x - o.x) / 4, (u.y - o.y) / 4, (v.y - o.y) / 4], det = j[0] * j[3] - j[1] * j[2], dx = x - o.x, dy = y - o.y;
    a += (j[3] * dx - j[1] * dy) / det; b += (j[0] * dy - j[2] * dx) / det;
  }
  return [a, b];
}, [x, y]);
const centre = p => ev(p, () => { const f = LFOD.view.free; return [f.x + f.w / 2, f.y + f.h / 2]; });
// A mark that can be picked and is not under a panel.
const mark = (p, skip) => ev(p, skip => {
  const k = LFOD.hud.list.find(k => k.id !== skip && !k.small && document.elementFromPoint(k.x, k.y)?.id === 'scene' && LFOD.hud.pick(k.x, k.y, true) === k.id);
  return k && { id: k.id, x: k.x, y: k.y };
}, skip);
// Hold the chopping marker on the sweet spot so a slow frame cannot miss it.
const holdChop = p => ev(p, () => { const m = LFOD.game.m, t = m.tick.bind(m); m.tick = (dt, i) => { m.ph = 0.5; t(1e-4, i); m.cool = 0; }; });
const cells = (p, n) => ev(p, n => { const m = LFOD.game.m, s = LFOD.view.scene; return m.lines[0].sol.slice(0, n).map(c => { const w = s.at(c, 1), q = LFOD.view.S.project(w.x, w.y, w.z); return [q.x, q.y]; }); }, n);
const act = id => `#actions [data-act="${id}"]`;

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(ch\d+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!LFOD.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1.skywatch');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => LFOD.view.opts.shake), 0);
    await wait(a, () => LFOD.sound.c?.state === 'running' && LFOD.sound.cur && Math.abs(LFOD.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a); assert.deepEqual(packs.sort(), ['ch0', 'ch1']);
    assert.ok(await ev(a, () => Math.abs(LFOD.game.dur - LFOD.sound.voices.len(LFOD.game.line) - LFOD.T.lineGapS) < 1e-6 && document.getElementById('talktext').textContent === LFOD.game.line.t));
    const n0 = await ev(a, () => { LFOD.game.lt = LFOD.game.dur; return LFOD.game.heard.length; });
    await nextLine(a, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => LFOD.game.auto), false);
    await line(a); const n1 = await said(a);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => LFOD.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => LFOD.prefs.voice), 0.8);
    const frozen = await ev(a, () => LFOD.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => LFOD.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await a.keyboard.press('Space'); await nextLine(a, n1);
    await a.keyboard.press('KeyJ'); await a.waitForSelector('#dlg-journal[open] .entry');
    await a.click('#dlg-journal .entry button >> nth=0'); await wait(a, () => LFOD.sound.voices.now?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.keyboard.press('KeyX'); await a.waitForSelector('#brief:not([hidden])');
    assert.equal(await ev(a, () => LFOD.sound.voices.speaking), false);

    // sorting by click and by number key
    await a.click('#fgo'); await wait(a, () => LFOD.game.m.cur);
    await wait(a, () => LFOD.sound.voices.now?.src);
    let bin = await ev(a, () => LFOD.game.m.cur.kind.bin);
    await a.click(`${act('bin')} >> nth=${bin}`); await wait(a, () => LFOD.game.m.right === 1);
    await wait(a, () => LFOD.game.m.cur && !document.querySelector('#actions button').disabled);
    bin = await ev(a, () => LFOD.game.m.cur.kind.bin); await a.keyboard.press(`Digit${bin + 1}`); await wait(a, () => LFOD.game.m.right === 2);
    await ev(a, () => LFOD.game.m.win(1)); await a.waitForSelector('#result:not([hidden])');
    assert.equal(await a.textContent('#rstars'), '★★★');
    await a.click('#rgo'); await line(a); await a.click('#skiptalk'); await playing(a, '1.anomaly');

    // tracking with the mouse
    await line(a); await a.click('#skiptalk'); await a.click('#fgo'); await wait(a, () => LFOD.input.mode === 'play'); await frames(a);
    const [tx, ty] = await ev(a, () => LFOD.game.m.truth(LFOD.game.m.k));
    await a.mouse.click(...await spot(a, tx, ty)); await wait(a, () => LFOD.game.m.errs.length === 1);
    await ev(a, () => LFOD.game.m.lose('Test failure.')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => LFOD.game.tries === 1 && LFOD.input.mode === 'play');
    await a.click('#pause'); await a.click('#skipgame'); await wait(a, () => !LFOD.game.m);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 28);
    await a.click('[data-ch="2"]'); await a.click('[data-scene=porch]'); await playing(a, '2.porch');
    await line(a); await a.keyboard.press('KeyX'); await a.waitForSelector('#choices button');
    await a.keyboard.press('Digit2'); await wait(a, () => !LFOD.game.ask && LFOD.game.line);

    await go(a, 'firewood'); await holdChop(a); await a.keyboard.press('Space'); await wait(a, () => LFOD.game.m.n === 1);
    await a.mouse.click(...await centre(a)); await wait(a, () => LFOD.game.m.n === 2);

    await go(a, 'deal4'); await a.click(act('read')); await wait(a, () => LFOD.game.m.p.known);
    await a.keyboard.press('Tab'); await wait(a, () => LFOD.game.m.sel === 1);
    await a.keyboard.press('Digit1'); await wait(a, () => LFOD.game.m.round === 2);

    await go(a, 'industry1'); await a.click(`${act('build')}:not(:disabled) >> nth=0`); await wait(a, () => Object.keys(LFOD.game.m.built).length === 1);
    const k = await mark(a, 'r0'); await a.mouse.click(k.x, k.y); await wait(a, id => LFOD.game.m.sel === id, k.id);
    const [cx, cy] = await centre(a);
    await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx + 80, cy, { steps: 5 }); await a.mouse.up();
    await wait(a, () => Math.abs(LFOD.view.orbit.yaw) > 0.2);

    await go(a, 'heat1'); const h = await spot(a, 0.5, 0.3);
    await a.mouse.move(...h); await a.mouse.down(); await wait(a, () => LFOD.game.m.on && Math.abs(LFOD.game.m.cx - 0.5) < 0.1); await a.mouse.up(); await wait(a, () => !LFOD.game.m.on);

    await go(a, 'spin'); await a.keyboard.down('Space'); await a.keyboard.down('KeyE'); await wait(a, () => LFOD.game.m.up && LFOD.game.m.on); await a.keyboard.up('Space'); await a.keyboard.up('KeyE');

    await go(a, 'ascent');
    await a.keyboard.down('KeyD'); await wait(a, () => LFOD.game.m.p.yaw < -0.2); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => LFOD.game.m.boosting); await a.keyboard.up('Space');
    await a.keyboard.press('KeyE'); await wait(a, () => LFOD.game.m.dodgeCd > 0);

    await go(a, 'troy'); await wait(a, () => LFOD.game.m.foes.length > 0 && LFOD.hud.list.length > 0);
    await a.keyboard.press('Tab'); await wait(a, () => LFOD.game.m.focus);
    await a.click(act('lance')); await wait(a, () => LFOD.game.m.troy.charge < 1);

    await go(a, 'smuggle'); await a.click(act('go')); await wait(a, () => LFOD.game.m.u.to !== null);
    await a.click(act('hide')); await wait(a, () => LFOD.game.m.u.hide);

    await go(a, 'refit'); await a.click(`${act('fit')} >> nth=1`); await wait(a, () => LFOD.game.m.moves === 1); await a.click(act('undo')); await wait(a, () => !LFOD.game.m.hist.length);
    await go(a, 'fitout'); const path = await cells(a, 4);
    await a.mouse.move(...path[0]); await a.mouse.down(); for (const c of path.slice(1)) await a.mouse.move(...c, { steps: 4 }); await a.mouse.up();
    await wait(a, () => LFOD.game.m.lines[0].path.length === 4);

    await scene(a, '28.epilogue'); await line(a); await a.click('#skiptalk'); await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 28 complete/);
    await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/84 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, log, pause, sorting, tracking, retry, choice, timing, trade, industry, forge, flight, battle, operations, engineering, ending, saves OK');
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
    await m.tap('#play'); await playing(m, '1.skywatch');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await ev(m, () => { LFOD.game.auto = false; });
    await line(m); const i0 = await said(m);
    await m.tap('#next'); await nextLine(m, i0);
    await line(m); await m.tap('#skiptalk'); await m.tap('#fgo');
    await wait(m, () => LFOD.game.m.cur);
    await m.tap(`${act('bin')} >> nth=${await ev(m, () => LFOD.game.m.cur.kind.bin)}`); await wait(m, () => LFOD.game.m.right === 1);

    await scene(m, '2.porch'); await line(m); await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => !LFOD.game.ask);
    await go(m, 'firewood'); await holdChop(m); await touch('touchStart', await centre(m)); await touch('touchEnd'); await wait(m, () => LFOD.game.m.n === 1);

    // steer and boost at once
    await go(m, 'ascent');
    const A = await mid('#t-a', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], A);
    await wait(m, () => LFOD.game.m.p.yaw < -0.2 && LFOD.game.m.boosting);
    assert.equal(await m.getAttribute('#t-a', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => LFOD.input.tx === 0 && !LFOD.input.th.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => LFOD.input.tx === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    // aim with one thumb and swap mirrors with the other
    await go(m, 'shape'); const h = await spot(m, 0.4, 0);
    await touch('touchStart', h); await wait(m, () => LFOD.game.m.on && LFOD.game.m.cx > 0.3);
    await touch('touchStart', h, await mid('#t-b')); await wait(m, () => LFOD.game.m.swaps === 1); await touch('touchEnd');

    await go(m, 'spin'); await touch('touchStart', await mid('#t-a', 0)); await touch('touchStart', await mid('#t-a', 0), await mid('#t-b', 1));
    await wait(m, () => LFOD.game.m.up && LFOD.game.m.on); await touch('touchEnd');

    await go(m, 'comet'); const [px, py] = await centre(m);
    await touch('touchStart', [px, py]); await touch('touchMove', [px - 30, py]); await touch('touchMove', [px - 60, py]); await touch('touchStart', [px - 60, py], await mid('#t-a'));
    await wait(m, () => LFOD.game.m.ix < -0.3 && LFOD.game.m.on); await touch('touchEnd');

    await go(m, 'samples'); const it = await ev(m, () => ({ x: LFOD.game.m.items[0].x, y: LFOD.game.m.items[0].y })); const s = await spot(m, it.x, it.y);
    await touch('touchStart', [s[0] - 40, s[1]]); await touch('touchMove', [s[0] - 20, s[1]]); await touch('touchMove', s); await touch('touchEnd');
    await wait(m, () => LFOD.game.m.sig > 0.6); assert.equal(await ev(m, () => LFOD.game.m.found + LFOD.game.m.miss), 0, 'dragging only sweeps');
    await m.tap(act('probe')); await wait(m, () => LFOD.game.m.found === 1);

    await go(m, 'industry1'); const k = await mark(m, 'r0'); await m.touchscreen.tap(k.x, k.y); await wait(m, id => LFOD.game.m.sel === id, k.id);
    const [cx, cy] = await centre(m);
    await touch('touchStart', [cx, cy]); for (let x = 10; x < 100; x += 15) await touch('touchMove', [cx + x, cy]); await touch('touchEnd');
    await wait(m, () => Math.abs(LFOD.view.orbit.yaw) > 0.2);

    await go(m, 'billiards'); const a0 = await ev(m, () => LFOD.game.m.aimA), [bx, by] = await centre(m);
    await touch('touchStart', [bx, by]); await touch('touchMove', [bx + 30, by]); await touch('touchMove', [bx + 70, by]);
    await wait(m, a0 => Math.abs(LFOD.game.m.aimA - a0) > 0.02, a0); await touch('touchEnd');
    await go(m, 'fitout'); const path = await cells(m, 4);
    await touch('touchStart', path[0]); for (const c of path.slice(1)) await touch('touchMove', c); await touch('touchEnd');
    await wait(m, () => LFOD.game.m.lines[0].path.length === 4);
    // subtitles coming and going leave the board where it is
    const was = await cells(m, 1); await ev(m, () => { LFOD.game.skipCue(); LFOD.hud.bark(null); document.getElementById('hint').textContent = ''; LFOD.layout(); }); await frames(m);
    assert.deepEqual(await cells(m, 1), was, 'the board holds still when subtitles go');

    await go(m, 'tub');
    await touch('touchStart', await mid('#t-b')); await touch('touchEnd'); await wait(m, () => LFOD.game.m.dodgeCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invertFly'); assert.equal(await ev(m, () => LFOD.prefs.invertFly), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => LFOD.hud.w === 844); await frames(m);
    for (const id of ['#t-a', '#t-b', '#t-c', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue', 'progress is kept from the first scene');
    await m.tap('#chapters'); await m.tap('[data-ch="28"]'); await m.tap('[data-scene=epilogue]'); await playing(m, '28.epilogue');
    await m.context().close();
    console.log('touch: scrolling, dialogue, choice, timing, steer+boost, cancel, aim+swap, two holds, drag+haul, sweep, pick, orbit, routing, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.LFOD_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.dataset.act || e.className || e.tagName;
      const off = r => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;
      const parts = ['tl', 'banner', 'hint', 'caption', 'bark', 'party', 'feed', 'said', 'choices', 'talkbar', 'stick', 't-a', 't-b', 't-c', 'pause', 'journalbtn', 'net']
        .map($).filter(e => seen(e) && box(e).width > 0 && box(e).height > 0 && (e.id !== 'banner' || e.classList.contains('on')));
      for (const e of parts) {
        const r = box(e);
        if (off(r)) out.push(`${name(e)} off screen`);
        // words are docked to an edge; a long sheet of choices may rise from the bottom
        const cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
        if (!e.closest('#talk, #side') && cx > 0.3 && cx < 0.7 && cy > 0.34 && cy < 0.66) out.push(`${name(e)} floats in the middle`);
        for (const f of parts) if (parts.indexOf(f) > parts.indexOf(e) && !e.contains(f) && !f.contains(e) && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      if (seen($('talk')) && H - box($('talk')).bottom > 60) out.push('dialogue floats away from the edge');
      for (const e of [$('tabs'), $('sidebody'), ...document.querySelectorAll('.card .panel')].filter(seen)) {
        const r = box(e), gap = Math.min(W - r.right, H - r.bottom, e.closest('.card') ? r.top : 1e9, e.closest('#hud.flying') ? 0 : 1e9);
        if (gap > Math.max(W, H) * 0.08 && !(e.id === 'tabs' && H > W)) out.push(`${name(e)} floats away from the edge`);
        if (off(r)) out.push(`${name(e)} off screen`);
        for (const f of parts) if (hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b)) continue;
        const r = box(b), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
        const clip = b.closest('.scroll, #tabs'); if (clip) { const c = box(clip); if (y < c.top || y > c.bottom || x < c.left || x > c.right) continue; }
        if (!b.contains(document.elementFromPoint(x, y))) out.push(`${name(b)} covered`);
      }
      return out;
    };
    const company = on => {
      const L = LFOD.link;
      if (on) { L.status = 'live'; L.world = { work: 10, built: 1, until: 0, raid: { live: false, by: [] } }; L.peers.set(90, { id: 90, name: 'Crew 4f2a', place: L.place, g: 0.4, x: 0, y: 0, z: 0, yaw: 0, rgb: [0.4, 0.9, 0.8], buf: [] }); L.peers.set(91, { id: 91, name: 'Crew 77b1', place: 40, g: 0, x: 0, y: 0, z: 0, yaw: 0, rgb: [1, 0.6, 0.8], buf: [] }); }
      else { L.status = 'off'; L.world = null; L.peers.clear(); }
      L.on.status();
    };
    const settle = async p => { await ev(p, () => { LFOD.hud.t = 0; }); await frames(p); await ev(p, () => LFOD.layout()); await frames(p); if (shots) await p.waitForTimeout(600); };
    const states = ['line', 'ask', 'brief', 'result', 'skywatch', 'track', 'tribute', 'firewood', 'deal4', 'samples', 'auction', 'market1', 'land', 'industry4', 'shape', 'drill', 'spin', 'comet', 'billiards', 'vda', 'tub', 'ascent', 'troy', 'research', 'refit', 'repair', 'fitout', 'free'];
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true });
      await ev(p, draw => { const c = LFOD.hud.g; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) LFOD.view.R.render = () => {}; }, !!shots);
      const longest = await ev(p, async () => {
        const { loadScene, linesOf } = await import('./js/campaign.js'); let talk = { t: '' }, cue = { t: '' };
        for (const s of LFOD.SCENES) { const sc = await loadScene(s.i); for (const l of linesOf(sc)) if (l.w !== 'n' && l.t.length > talk.t.length) talk = l; for (const st of sc.steps) for (const l of Object.values(st.cues || {}).flat()) if (l.w !== 'n' && l.t.length > cue.t.length) cue = l; }
        return { talk, cue };
      });
      for (const kind of (process.env.LFOD_KINDS?.split(',') || states)) {
        const mission = !['line', 'ask', 'brief', 'result'].includes(kind);
        if (kind === 'line' || kind === 'ask') {
          await scene(p, '2.porch'); await line(p);
          await ev(p, ([kind, l]) => { LFOD.hud.unbanner(); if (kind === 'ask') LFOD.game.skip(); else LFOD.hud.line(l, false); }, [kind, longest.talk]);
        } else if (kind === 'brief') await go(p, 'industry2', { brief: true });
        else if (kind === 'result') { await go(p, 'troy'); await ev(p, () => { Object.assign(LFOD.game.m.stats, { Destroyed: 12, Intercepted: 40, 'Impacts on Earth': 2 }); LFOD.game.m.win(1); }); await p.waitForSelector('#result:not([hidden])'); }
        else {
          await go(p, kind);
          await ev(p, l => {
            const g = LFOD.game, m = g.m, h = LFOD.hud;
            for (let i = 0; i < 30 * 6 && !m.over; i++) { m.step(1 / 30, m.drive(1 / 30)); m.events.length = 0; }
            if (m.focus === null && m.foes?.length) m.act('next');
            m.step = () => {}; g.q = []; g.cue = { l, dur: 1e6 }; h.bark(l, false);
            h.hint(document.getElementById('hint').textContent || 'Follow the gold marker.', 1e6);
          }, longest.cue);
        }
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => LFOD.hud.w === w && LFOD.hud.h === h, [width, height]);
          if (mission) await ev(p, () => { document.getElementById('notes').textContent = ''; LFOD.hud.note('Acceptable terms are on the table. Close, or push your luck.', 'good'); });
          await settle(p);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
          if (kind === 'brief' || kind === 'result') continue;
          await ev(p, company, true); await settle(p);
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
      for (const [name, q] of [['iPhone 14', process.env.LFOD_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(120000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + `?debug&q=${q}`); await screen(w, 'title'); await wait(w, () => window.LFOD && LFOD.view.scene);
        assert.equal(await ev(w, () => LFOD.input.device), 'touch');
        await w.tap('#settings'); await w.tap('#o-invertFly'); await w.tap('#o-invertFly'); await w.tap('#dlg-settings [data-close]');
        await w.tap('#play'); await playing(w, '1.skywatch');
        await wait(w, () => LFOD.link.status === 'live');
        await wait(w, () => LFOD.game.line && LFOD.sound.c);
        // the recorded voice decodes here; whether it may sound depends on the host
        assert.ok(await ev(w, async () => (await LFOD.sound.voices.decode(LFOD.sound.c, LFOD.game.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { LFOD.game.auto = false; }); await line(w);
        const i0 = await said(w);
        await w.tap('#next'); await nextLine(w, i0);
        await line(w); await w.tap('#skiptalk'); await w.tap('#fgo'); await wait(w, () => LFOD.game.m.cur);
        await w.tap(`${act('bin')} >> nth=${await ev(w, () => LFOD.game.m.cur.kind.bin)}`); await wait(w, () => LFOD.game.m.right === 1);
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await go(w, 'firewood'); await holdChop(w); await drag('#scene', 0, 0); await wait(w, () => LFOD.game.m.n === 1);
        await go(w, 'deal1'); await w.tap(act('read')); await wait(w, () => LFOD.game.m.p.known);
        await go(w, 'heat1'); await drag('#scene', 0, 0, true); await wait(w, () => LFOD.game.m.on); await lift();
        await go(w, 'industry1'); await drag('#scene', -80, 0); await wait(w, () => Math.abs(LFOD.view.orbit.yaw) > 0.2);
        await go(w, 'ascent'); await drag('#stickzone', 50, 0, true); await drag('#t-a', 0, 0, true);
        await wait(w, () => LFOD.game.m.p.yaw < -0.1 && LFOD.game.m.boosting); await lift();
        await go(w, 'sapl1'); await w.tap(act('split')); await wait(w, () => LFOD.game.m.split);
        await ev(w, () => LFOD.game.m.win(1)); await w.waitForSelector('#result:not([hidden])'); await w.tap('#rgo'); await screen(w, 'select');
        await w.reload(); await screen(w, 'title'); assert.match(await w.textContent('#chapsub'), / 3\//);
        await w.tap('#chapters'); await w.tap('[data-ch="28"]'); await w.tap('[data-scene=epilogue]'); await playing(w, '28.epilogue');
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await ctx.close();
        console.log(`webkit ${name}: settings, live, voice, dialogue, trade, forge, industry, flight, battle, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'free'); await wait(p1, () => LFOD.link.status === 'live');
    await go(p2, 'free');
    for (const p of [p1, p2]) { await wait(p, () => LFOD.link.here.length >= 1 && LFOD.view.peers.length >= 1 && LFOD.game.m.shared); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { LFOD.game.m.n.mirrors += 20; LFOD.game.m.n.collector += 2; });
    await wait(p1, () => LFOD.link.here.some(q => q.b === 5));
    await ev(p1, () => { const m = LFOD.game.m, f = m.aid.bind(m); m.aid = k => { window.helped = true; f(k); }; });
    // a passing raid takes the button first; answer it and carry on
    await wait(p2, () => !LFOD.link.world.raid.live || (LFOD.link.answer(), false));
    await p2.waitForSelector('#give:text("Send supplies")'); await p2.click('#give');
    await wait(p1, () => window.helped);
    await p2.click(act('give')); await wait(p1, () => LFOD.link.world.work > 0 || LFOD.link.world.built > 0);
    // Other visitors may share the public room, so follow this crew in particular.
    const other = await ev(p2, () => LFOD.link.seat);
    await go(p2, 'ascent'); await wait(p1, s => { const q = LFOD.link.peers.get(s); return q && q.place >= 128 && q.place < 255; }, other);
    const who = await ev(p1, s => LFOD.link.peers.get(s).name, other);
    await p1.click('#pause'); await p1.click(`#follow button:has-text("Join ${who}:")`); await playing(p1);
    await wait(p1, () => LFOD.link.here.length >= 1);
    const seat = await ev(p1, () => LFOD.link.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !LFOD.link.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => LFOD.link.peers.size >= 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, shared frontier, supplies, common work, follow, pause and rejoin OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await scene(r, '2.woods'); await line(r); await r.click('#skiptalk'); await r.click('#fgo');
    await wait(r, () => LFOD.progress.step === 1);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /woodsman/);
    await r.click('#play'); await playing(r, '2.woods');
    assert.equal(await ev(r, () => LFOD.game.m.id), 'firewood');
    await r.click('#fskip'); await ev(r, () => { LFOD.game.auto = false; LFOD.game.advance(); LFOD.game.advance(); });
    await line(r); const text = await ev(r, () => LFOD.game.line.t);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, '2.woods');
    assert.equal(await ev(r, () => LFOD.game.line.t), text);
    await r.context().close();
    console.log('resume: autosave within a scene OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 480, height: 270 } }, { query: '?debug', offline: true });
    await wait(q, () => LFOD.view.scene);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => LFOD.view.R.level === 'low' && LFOD.view.scene);
    await q.click('#dlg-settings [data-close]'); await go(q, 'heat1'); await frames(q);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.mission('tub', { seed: 4, skip: 8, hud: true, cam: { on: 'player', d: 80, a: [0, 1] } });
      A.skip(4); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 3); assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('17.sapl', { set: 'high', cues: ['lance'] }); const len = await A.speak('All by itself', { ch: 1 }); A.step(); return len > 0 && (await A.mix(A.cues(), 0.2)).length > 1000; }));
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
