// Real keyboard, mouse and multi-touch input, voices, two live profiles, the leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
// Device flows use Android profiles in Chromium. BROWSER=webkit plays the same flows in WebKit with iPhone and iPad profiles.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.POG_URL ?? 'http://localhost:8766/games/player-of-games/';
const only = process.env.ONLY, engine = process.env.BROWSER || 'chromium', webkit = engine === 'webkit';
const browser = webkit ? await pw.webkit.launch()
  : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const sheet = (p, s) => p.waitForSelector(`body[data-sheet=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
// Chrome-only input injection is left out under WebKit.
const want = k => (only ? only.split(',').includes(k) : !webkit || !['touch', 'capture', 'text'].includes(k)) && !(webkit && k === 'touch');
const myTurn = p => wait(p, () => { const g = POG.app.session; return g?.kind === 'azad' && g.rows && g.mine && !g.busy && !document.body.dataset.loading; });
const settle = p => wait(p, () => { const s = POG.app.stage; return Math.abs(s.cam.size - s.goal.size) < 0.05 && Math.abs(s.cam.yaw - s.goal.yaw) < 0.01 && Math.abs(s.cam.x - s.goal.x) < 0.05; });
// A movable piece and a free destination, both clear of the HUD.
const pickMove = p => ev(p, () => {
  const g = POG.app.session, A = POG.A, clear = q => document.elementFromPoint(q.x, q.y)?.id === 'scene';
  for (const pc of g.s.pc.filter(q => g.canAct(q) && q.k !== 0)) {
    const a = g.view.screen(pc.c, 0.4); if (!clear(a) || g.cellAt(a.x, a.y) !== pc.c) continue;
    g.select(pc); let to = null;
    for (const [c, o] of g.reach) { if (o.blocked || o.atk) continue; const b = g.view.screen(c); if (clear(b) && g.cellAt(b.x, b.y) === c) { to = { c, x: b.x, y: b.y }; break; } }
    g.deselect(); if (to) return { id: pc.id, from: { x: a.x, y: a.y }, to };
  }
  return null;
});
const freeGame = async (p, how = 'click') => {
  await ev(p, () => { POG.app.seed = () => 2; });
  await p[how]('#free'); await sheet(p, 'free'); await p[how]('#go'); await screen(p, 'play'); await myTurn(p); await settle(p);
};
const winNow = p => ev(p, () => { const g = POG.app.session; g.s.pl[0].glory += 500; POG.A.finish(g.s); g.flush(); g.run(); });
const talk = p => wait(p, () => document.body.dataset.talk === '1');

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!POG.app.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.7');
    await a.click('#k-end'); await a.keyboard.press('KeyG'); assert.match(await a.textContent('#k-end'), /G/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    // story with voices
    await a.click('#play'); await talk(a);
    await wait(a, () => document.body.dataset.voice === 'play');
    assert.equal(await a.getAttribute('#autoplay', 'aria-pressed'), 'true');
    await wait(a, () => POG.app.sound.bed.gain.value < 0.7);
    const first = await a.textContent('#text');
    await a.keyboard.press('Escape'); await wait(a, () => document.body.dataset.voice === 'held');
    await a.click('#resume'); await wait(a, () => document.body.dataset.voice === 'play');
    await a.click('#autoplay'); assert.equal(await a.getAttribute('#autoplay', 'aria-pressed'), 'false');
    await wait(a, () => document.getElementById('talk').classList.contains('full'));
    await a.click('#replay'); await wait(a, () => +document.body.dataset.voiced >= 2 && document.body.dataset.voice === 'play');
    await a.click('#talk'); await wait(a, t => document.getElementById('text').textContent !== t, first);
    // earlier lines can be read and heard again
    await a.click('#s-log'); await a.waitForSelector('dialog[open] .said');
    assert.ok((await a.textContent('#dlg-body')).includes(first));
    await a.click('.said'); await wait(a, () => POG.app.sound.voice.cur?.aside && document.body.dataset.voice === 'play');
    await a.click('#dlg-close'); await wait(a, () => !POG.app.sound.voice.cur?.aside && document.body.dataset.voice === 'play');
    await a.click('#skip'); await sheet(a, 'brief');
    assert.equal(await ev(a, () => document.body.dataset.voice), '');
    await a.click('#go'); await screen(a, 'play');
    await wait(a, () => POG.app.session.phase === 'play');
    await wait(a, () => document.getElementById('h-say').textContent.includes('striped') && document.body.dataset.voice === 'play');
    await ev(a, () => { POG.app.session.auto = true; POG.app.session.clock.speed = 6; POG.app.session.view.speed = 6; POG.app.session.startTurn(); });
    await sheet(a, 'result'); await a.waitForTimeout(500); await a.click('#go');
    await talk(a); await a.click('#skip'); await wait(a, () => document.body.dataset.talk === 'choice');
    await a.keyboard.press('Digit1'); await talk(a);
    await a.click('#pause2'); await a.click('#quit'); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/);

    // Azad by mouse and keyboard
    await freeGame(a);
    assert.equal(await ev(a, () => POG.app.stage.opts.shake), 0);
    const m = await pickMove(a); assert.ok(m);
    await a.mouse.click(m.from.x, m.from.y); await wait(a, id => POG.app.session.sel === id, m.id);
    await a.mouse.click(m.to.x, m.to.y); await wait(a, m => POG.A.byId(POG.app.session.s, m.id).c === m.to.c, m);
    await myTurn(a); await wait(a, () => POG.app.session.said);
    // a redraw between press and release must not swallow the click
    await a.hover('#undo'); await a.mouse.down(); await ev(a, () => POG.app.session.refresh()); await a.mouse.up();
    await wait(a, () => POG.app.session.s.orders === 3);
    await a.keyboard.press('KeyH'); await wait(a, () => document.getElementById('h-say').textContent.includes('Counsel'));
    await a.keyboard.press('Enter'); await wait(a, () => POG.app.session.stats.moves === 2); await myTurn(a);
    await a.keyboard.press('Tab'); await wait(a, () => POG.app.session.sel >= 0);
    await a.keyboard.press('Escape'); await wait(a, () => POG.app.session.sel < 0);
    const yaw = await ev(a, () => POG.app.stage.goal.yaw); await a.keyboard.press('KeyR'); await wait(a, y => POG.app.stage.goal.yaw > y, yaw);
    await a.keyboard.press('KeyG'); await wait(a, () => POG.app.session.s.turn === 1 || POG.app.session.s.round === 2);
    await a.keyboard.press('Escape'); await a.waitForSelector('#resume');
    const frozen = await ev(a, () => POG.app.stage.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => POG.app.stage.time), frozen);
    await a.keyboard.press('Escape'); await wait(a, () => !POG.app.paused);
    await myTurn(a); await winNow(a); await sheet(a, 'result');
    assert.equal(await a.getAttribute('#sheet', 'data-won'), '1');
    await a.waitForTimeout(500); await a.click('#alt1'); await sheet(a, 'free'); await a.click('#alt1'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/); assert.equal(await ev(a, () => POG.app.data.wins), 1);
    await a.context().close();
    console.log('desktop: settings, remap, voices, ducking, pause, story, encounter, mouse and keys, undo, hint, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const a = await open({ viewport: { width: 960, height: 600 } }, { offline: true });
    await ev(a, () => POG.app.setPref('auto', false));
    const next = async () => { const t = await a.textContent('#text'); await wait(a, () => document.getElementById('talk').classList.contains('full')); await a.click('#talk'); await wait(a, t => document.getElementById('text').textContent !== t, t); };
    // the exact line survives a reload
    await a.click('#play'); await talk(a); await next(); await next();
    const line = await a.textContent('#text');
    await a.reload(); await screen(a, 'title'); assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#play'); await talk(a); assert.equal(await a.textContent('#text'), line);
    // and so does a game in progress
    await a.click('#skip'); await sheet(a, 'brief'); await a.click('#go');
    await wait(a, () => POG.app.session?.phase === 'play');
    await a.keyboard.press('KeyE'); await wait(a, () => POG.app.session.s.turn === 2 && POG.app.session.phase === 'play');
    await a.reload(); await screen(a, 'title'); assert.match(await a.textContent('#play'), /in progress/);
    await a.click('#play'); await sheet(a, 'brief'); assert.match(await a.textContent('#go'), /Resume/); await a.click('#go');
    await wait(a, () => POG.app.session?.phase === 'play'); assert.equal(await ev(a, () => POG.app.session.s.turn), 2);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await freeGame(a); await a.click('#end'); await wait(a, () => POG.app.session.s.round === 2); await myTurn(a);
    const seq = await ev(a, () => POG.app.session.s.seq);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#free'); await a.click('[data-f=resume-free]'); await screen(a, 'play'); await myTurn(a);
    assert.equal(await ev(a, () => POG.app.session.s.seq), seq);
    await a.context().close();
    console.log('resume: exact line, story encounter and free board OK');
  }

  if (want('cycle')) {
    const a = await open({ viewport: { width: 960, height: 600 } }, { offline: true });
    await a.click('#cycle'); await sheet(a, 'cycle'); await a.click('[data-f="doc1"]'); await a.click('#go');
    await sheet(a, 'prep'); await a.click('[data-prep=drill]'); await wait(a, () => document.querySelector('.days').dataset.days === '1');
    await a.click('[data-tab=side]'); await a.waitForSelector('.fieldlist'); await a.click('#go');
    await screen(a, 'play'); await myTurn(a); assert.equal(await ev(a, () => POG.app.session.s.orders), 4);
    await winNow(a); await sheet(a, 'result'); await a.waitForTimeout(500); await a.click('#go');
    await sheet(a, 'draft'); await a.click('[data-draft]');
    await sheet(a, 'event'); await a.locator('[data-choice]:not(:disabled)').last().click();
    await sheet(a, 'prep'); await a.click('#alt1'); await screen(a, 'title');
    assert.match(await a.textContent('#cycle'), /Resume/);
    await a.click('#career'); await sheet(a, 'career'); assert.match(await a.textContent('#sheet'), /1\/1/);
    await a.click('#alt1'); await screen(a, 'title');
    // a lesser game on the board and one at the table
    await a.click('#free'); await a.click('[data-tab=games]'); await a.click('[data-game=deploy]'); await sheet(a, 'brief'); await a.click('#go');
    await wait(a, () => POG.app.session?.phase === 'play'); await settle(a);
    const c = await ev(a, () => { const g = POG.app.session; for (const q of g.legal()) { if (q.to === undefined || q.from !== undefined || q.mode) continue; const s = g.view.screen(q.to); if (document.elementFromPoint(s.x, s.y)?.id === 'scene' && g.pickAt(s.x, s.y) === q.to) return s; } });
    await a.mouse.click(c.x, c.y); await wait(a, () => POG.app.session.s.ply > 0 || POG.app.session.back.length > 0);
    await a.click('#pause'); await a.click('#concede'); await sheet(a, 'result'); await a.waitForTimeout(500); await a.click('#alt1');
    await a.click('[data-game=elements]'); await a.click('#go');
    for (const n of [1, 2]) {
      await a.click('#hud [data-act]');
      await wait(a, n => +document.querySelector('#hud').dataset.ply === n && document.querySelector('#hud').dataset.phase === 'play', n);
    }
    await a.keyboard.press('ArrowRight'); await a.keyboard.press('Enter');
    await wait(a, () => +document.querySelector('#hud').dataset.ply === 3 && document.querySelector('#hud').dataset.phase === 'play');
    await a.context().close();
    console.log('cycle: loadout, preparation, victory, draft, event, resume, career, lesser games OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    await m.tap('#help'); await m.waitForSelector('dialog[open]');
    await touch('touchStart', [195, 600]); for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('dlg-body').scrollTop > 50);
    await m.tap('#dlg-close svg'); await wait(m, () => !document.querySelector('dialog[open]'));
    await m.tap('#play'); await talk(m); await wait(m, () => document.body.dataset.voice === 'play');
    const t0 = await m.textContent('#text');
    await wait(m, () => document.getElementById('talk').classList.contains('full'));
    await m.tap('#talk'); await wait(m, t => document.getElementById('text').textContent !== t, t0);
    await m.tap('#pause2'); await m.tap('#quit'); await screen(m, 'title');

    await freeGame(m, 'tap');
    const mv = await pickMove(m); assert.ok(mv);
    await m.touchscreen.tap(mv.from.x, mv.from.y); await wait(m, id => POG.app.session.sel === id, mv.id);
    await m.touchscreen.tap(mv.to.x, mv.to.y); await wait(m, m => POG.A.byId(POG.app.session.s, m.id).c === m.to.c, mv);
    await myTurn(m);
    // drag to pan, pinch to zoom, twist to turn
    const cam = () => ev(m, () => ({ ...POG.app.stage.goal }));
    let c0 = await cam();
    await touch('touchStart', [200, 400]); for (let i = 1; i <= 8; i++) await touch('touchMove', [200 + i * 10, 400]); await touch('touchEnd');
    assert.notEqual((await cam()).x, c0.x);
    c0 = await cam();
    await touch('touchStart', [160, 400, 1]); await touch('touchStart', [160, 400, 1], [240, 400, 2]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [160 - i * 8, 400 - i * 3, 1], [240 + i * 8, 400 + i * 3, 2]);
    await touch('touchEnd');
    const c1 = await cam(); assert.ok(c1.size < c0.size && c1.yaw !== c0.yaw);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await touch('touchStart', [200, 400]); await touch('touchMove', [230, 420]); await touch('touchCancel');
    await wait(m, () => POG.app.input.ptr.size === 0);
    await m.tap('#hint'); await m.waitForSelector('#confirm, #h-say.on');
    if (await m.isVisible('#confirm')) { await m.tap('#confirm'); await wait(m, () => POG.app.session.stats.moves === 2); }
    await myTurn(m); await m.tap('#end'); await wait(m, () => !POG.app.session.mine || POG.app.session.s.round > 1);
    await m.tap('#pause svg'); await m.tap('#p-settings'); await m.tap('#o-marks'); assert.equal(await ev(m, () => POG.app.prefs.marks), true);
    await m.tap('#dlg-close'); await m.tap('#resume');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => POG.app.stage.w === 844); await myTurn(m);
    await wait(m, () => document.getElementById('hud').dataset.phase === 'play');
    for (const id of ['#end', '#hint', '#pause', '#hand button']) {
      const b = await ev(m, id => document.querySelector(id)?.getBoundingClientRect().toJSON(), id);
      assert.ok(b && b.width > 0 && b.x >= 0 && b.y >= 0 && b.right <= 845 && b.bottom <= 391, `${id} on screen in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#live'); await m.tap('#go'); await screen(m, 'play'); await wait(m, () => document.body.dataset.net === 'off');
    await m.context().close();
    console.log('touch: scrolling, story, select and move, pan, pinch, twist, cancel, hint, settings, landscape, offline OK');
  }

  if (want('devices')) {
    const profile = (name, width, height) => ({ ...pw.devices[name], viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const list = webkit ? [['iPhone 13', 390, 664], ['iPhone 13 landscape', 750, 342], ['iPad (gen 7)', 810, 1080]] : [['Pixel 7', 412, 839], ['Pixel 7 landscape', 863, 360], ['Galaxy Tab S4', 712, 1138]];
    for (const [name, w, h] of list) {
      const m = await open(profile(name, w, h), { offline: true });
      await ev(m, () => { POG.app.setPref('auto', false); POG.app.setPref('fast', true); });
      // the story, by touch
      await m.tap('#play'); await talk(m);
      await wait(m, () => document.body.dataset.voice === 'play');
      const t0 = await m.textContent('#text');
      await wait(m, () => document.getElementById('talk').classList.contains('full'));
      await m.tap('#talk'); await wait(m, t => document.getElementById('text').textContent !== t, t0);
      await m.tap('#skip'); await sheet(m, 'brief'); await m.tap('#go'); await screen(m, 'play');
      await wait(m, () => POG.app.session?.phase === 'play'); await settle(m);
      // an encounter: move and end the turn
      const to = await ev(m, () => { const g = POG.app.session; for (const [c, o] of g.reach) { if (o.blocked || g.s.marks.some(k => k.c === c)) continue; const q = g.view.screen(c); if (document.elementFromPoint(q.x, q.y)?.id === 'scene' && g.view.pick(q.x, q.y) === c) return { c, x: q.x, y: q.y, id: g.sel }; } });
      assert.ok(to, 'a reachable hex');
      await m.touchscreen.tap(to.x, to.y); await wait(m, t => POG.app.session.s.u.find(u => u.id === t.id).c === t.c, to);
      await wait(m, () => !POG.app.session.busy);
      await m.tap('#end'); await wait(m, () => POG.app.session.s.turn === 2 && POG.app.session.phase === 'play');
      await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
      assert.match(await m.textContent('#play'), /in progress/);
      // Azad
      await freeGame(m, 'tap');
      const mv = await pickMove(m); assert.ok(mv);
      await m.touchscreen.tap(mv.from.x, mv.from.y); await wait(m, id => POG.app.session.sel === id, mv.id);
      await m.touchscreen.tap(mv.to.x, mv.to.y); await wait(m, m => POG.A.byId(POG.app.session.s, m.id).c === m.to.c, mv);
      await myTurn(m); await m.tap('#undo'); await wait(m, () => POG.app.session.s.orders === 3);
      await m.tap('#hand button'); await m.waitForSelector('#h-info.on'); await m.tap('#hand button.sel');
      await m.tap('#end'); await wait(m, () => !POG.app.session.mine || POG.app.session.s.round > 1);
      await myTurn(m); await winNow(m); await sheet(m, 'result'); await m.waitForTimeout(600); await m.tap('#alt1'); await sheet(m, 'free');
      // a card game
      await m.tap('[data-tab=games]'); await m.tap('[data-game=stratagem]'); await sheet(m, 'brief'); await m.tap('#go');
      await wait(m, () => POG.app.session?.phase === 'play');
      await m.tap('#hud [data-act]'); await wait(m, () => POG.app.session.s.round === 1 && POG.app.session.phase === 'play');
      await m.tap('#rules'); await m.tap('#dlg-close');
      await m.context().close();
      console.log(`${engine} ${name}: story, encounter, Azad, result and cards by touch OK`);
    }
  }

  if (want('live')) {
    const small = { viewport: { width: 960, height: 600 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#live'); await p1.click('#go'); await screen(p1, 'play'); await wait(p1, () => document.body.dataset.net === 'waiting');
    assert.equal(await ev(p1, () => !!POG.app.session.net), false);
    await p2.click('#live'); await p2.click('#go');
    for (const p of [p1, p2]) await wait(p, () => document.body.dataset.net === 'live' && POG.app.session?.net && POG.app.session.rows);
    assert.equal(await ev(p1, () => POG.app.session.me), 0); assert.equal(await ev(p2, () => POG.app.session.me), 1);
    await myTurn(p1); await settle(p1);
    const mv = await pickMove(p1);
    await p1.mouse.click(mv.from.x, mv.from.y); await wait(p1, () => POG.app.session.sel >= 0); await p1.mouse.click(mv.to.x, mv.to.y);
    await wait(p2, m => POG.A.byId(POG.app.session.s, m.id)?.c === m.to.c, mv);
    await myTurn(p1); await p1.click('#end'); await myTurn(p2);
    await p2.click('#salute'); await p2.click('#salutes button'); await wait(p1, () => document.getElementById('h-say').textContent.includes('Well played'));
    await p2.click('#pause'); await wait(p1, () => !POG.app.session.net && document.body.dataset.net === 'waiting');
    await p2.click('#resume');
    for (const p of [p1, p2]) await wait(p, () => document.body.dataset.net === 'live' && POG.app.session?.net && POG.app.session.rows);
    const seat = await ev(p2, () => POG.app.session.me);
    await p2.click('#salute'); await p2.click('#resign'); assert.equal(await ev(p2, i => !!POG.app.session.s.pl[i].out, seat), false, 'resigning asks twice');
    await p2.click('#resign'); await wait(p1, i => !!POG.app.session.s.pl[i].out, seat);
    await p2.context().close(); await p1.context().close();
    console.log('live: local start, shared table, moves, turns, salutes, pause, rejoin, resign OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'min'); await wait(q, () => POG.app.stage.level === 'min');
    await q.selectOption('#o-quality', 'medium'); await wait(q, () => POG.app.stage.level === 'medium');
    await q.click('#dlg-close'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.azad({ seed: 4, turns: 6 }); await A.skip(4);
      return { s: A.state(), seq: A.game.s.seq, cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('lounge', ['gurgeh', 'yay']); const l = await A.speak('Keep up, Gurgeh', 'yay'); await A.step(); return l.dur > 0.5; }));
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // Every quality tier compiles its shaders and draws a picture, and shedding cost mid-scene is safe.
    const r = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=low' });
    await wait(r, () => window.__TRAILER__, null, 120000);
    const look = () => ev(r, async () => {
      const X = window.__TRAILER__, st = X.st; await X.step();
      const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d'); g.drawImage(st.canvas, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data; let s = 0, q = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; q += v * v; }
      const n = d.length / 4, bad = st.renderer.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length;
      return { mean: s / n, spread: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)), bad, relief: st.relief, post: !!st.post };
    });
    const fine = (l, what) => assert.ok(l.bad === 0 && l.mean > 8 && l.spread > 4, `${what}: ${JSON.stringify(l)}`);
    for (const q of ['low', 'medium', 'high']) {
      await ev(r, async q => { const X = window.__TRAILER__; X.st.setQuality(q); await X.scene('cellar', ['gurgeh', 'chamlis'], { warm: 0.2 }); }, q);
      const dressed = await ev(r, () => { const p = window.__TRAILER__.view.place; return { decals: p.decals, clutter: p.clutter, occ: !!p.occ }; });
      assert.ok(dressed.decals > 0 && dressed.clutter > 0 && dressed.occ, `${q} dressing: ${JSON.stringify(dressed)}`);
      const l = await look(); fine(l, q + ' set'); assert.equal(l.relief, q); assert.equal(l.post, q !== 'low');
      await ev(r, () => window.__TRAILER__.azad({ turns: 2 })); fine(await look(), q + ' board');
      await ev(r, () => window.__TRAILER__.tactics('hike')); fine(await look(), q + ' ground');
    }
    await ev(r, () => { const st = window.__TRAILER__.st; st.ease(); st.ease(); });
    const eased = await look(); fine(eased, 'eased'); assert.equal(eased.relief, 'low');
    await ev(r, () => window.__TRAILER__.st.setQuality('min')); fine(await look(), 'min');
    await r.context().close();
    console.log(`${engine} render: low, medium and high tiers, dressing, cost shedding OK`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
