// Real keyboard, mouse and multi-touch input, voices, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HOWLING_DARK_URL ?? 'http://localhost:8766/games/howling-dark/';
const only = process.env.ONLY, live = !!process.env.HOWLING_DARK_SMOKE; // smoke runs publish no scores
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
  p.on('response', r => { if (r.status() >= 400 && r.url().includes('/games/howling-dark/')) errors.push(`${r.status()} ${r.url()}`); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.HD); }
  return p;
}
const playing = (p, n) => wait(p, n => HD.screen === 'play' && HD.game && (!n || HD.game.ch.n === n) && document.getElementById('hud').dataset.state, n);
const go = async (p, n, step = 0, skip = true) => {
  await ev(p, ([n, step]) => { HD.launch(n - 1, step); }, [n, step]); await playing(p, n);
  await ev(p, skip => { HD.game.god = true; if (skip) HD.game.skipTalk(); }, skip);
  if (skip) await wait(p, () => document.getElementById('talk').hidden);
};
const toMark = p => ev(p, () => { const g = HD.game, m = g.marks.find(m => !m.done); g.place(m.x + 0.8, m.z + 0.8); });
const finish = p => wait(p, () => { const g = HD.game; if (HD.screen === 'play' && !g.done && g.phase !== 'load') g.skipStep(); return g.done; });
// No words over the middle of the view.
const edges = async (p, what) => {
  await p.waitForTimeout(400);
  const bad = await ev(p, () => [...document.querySelectorAll('#hud *')].filter(e => {
    if (e.closest('#board, #result') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect(), box = e.closest('#choices')?.getBoundingClientRect(); if (box && (r.bottom > box.bottom + 2 || r.top < box.top - 2)) return false;
    const x = (r.left + r.width / 2) / innerWidth, y = (r.top + r.height / 2) / innerHeight;
    return r.width > 0 && x > 0.36 && x < 0.64 && y > 0.4 && y < 0.6;
  }).map(e => e.id || e.className || e.textContent));
  assert.deepEqual(bad, [], `text in the middle of the view: ${what}`);
};

// Draws an interior and open country and reports what was lit.
const drawn = () => (async () => {
  const A = window.__TRAILER__, R = A.view.R, out = [];
  for (const [n, step] of [[1, 3], [34, 3]]) {
    await A.scene(n, { step, idle: true }); A.skip(0.5); A.step(1 / 60);
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(R.canvas, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    let relief = 0, decals = 0;
    A.view.sc.root.traverse(o => { if (o.material?.userData?.u?.uRelief?.value.x > 0) relief++; if (o.material?.polygonOffset) decals++; });
    out.push({ env: A.game.L.id, light: sum / (64 * 36 * 3), relief, decals, q: R.q, vol: !!R.post.volRT, gi: !!R.post.giRT, dof: R.post.grade.uDof.value.y });
  }
  return out;
})();

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!HD.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 1);
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => HD.view.opts.shake), 0);
    await wait(a, () => HD.sound.c?.state === 'running' && HD.sound.cur);
    await wait(a, () => Math.abs(HD.sound.vox.gain.value - 0.88) < 0.02);

    const z0 = await ev(a, () => HD.game.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => HD.game.p.z < z - 1, z0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => HD.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(HD.view.yaw - y) > 0.2, y0);

    // a voiced line with subtitles
    await wait(a, () => HD.sound.spoken >= 1 && HD.sound.src && HD.sound.src.buffer.duration > 1);
    await a.waitForSelector('#bark.on');
    await edges(a, 'walking');
    await toMark(a); await a.waitForSelector('#prompt:not([hidden])'); await edges(a, 'prompt');
    const said = await ev(a, () => HD.sound.spoken);
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await wait(a, n => HD.sound.spoken > n && HD.sound.src, said);
    assert.ok((await a.textContent('#talktext')).length > 10);
    await a.click('#auto'); assert.equal(await ev(a, () => HD.game.auto), false);
    await wait(a, () => HD.game.talk.t > 0.2); await a.keyboard.press('Space'); await wait(a, () => !HD.game.talk && !HD.sound.src);

    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry');
    const heard = await ev(a, () => HD.sound.spoken);
    await a.click('#dlg-journal .entry button >> nth=0'); await wait(a, n => HD.sound.spoken > n, heard);
    await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => HD.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => HD.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // a choice by number key, answered aloud
    await go(a, 4, 2, false); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('KeyX'); await a.waitForSelector('#choices button'); await edges(a, 'choice');
    await a.keyboard.press('Digit1'); await wait(a, () => HD.game.stats.mercy + HD.game.stats.guile + HD.game.stats.valor === 1 && HD.game.line && !HD.game.line.menu);
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    const panel = await a.locator('#result .panel').boundingBox();
    assert.ok(panel.x > 640 && panel.y >= 0 && panel.y + panel.height <= 720, 'the reckoning keeps to one side');
    await a.click('#rgo'); await playing(a, 5);
    await ev(a, () => { HD.game.god = true; HD.game.skipTalk(); }); await wait(a, () => HD.game.fighting && HD.game.alive.length);
    await ev(a, () => { for (const f of HD.game.foes) f.hp = f.maxHp = 5000; });
    await a.mouse.move(640, 360); await a.mouse.down(); await wait(a, () => HD.game.p.comboT > 0);
    await wait(a, () => HD.game.p.act === 'charge' && HD.game.p.full); await a.mouse.up(); await wait(a, () => HD.game.p.heavy);
    await edges(a, 'fighting');
    await ev(a, () => { HD.game.p.resolve = 100; }); await a.waitForSelector('#hud.ready');
    await a.keyboard.press('KeyV'); await wait(a, () => HD.game.p.resolve < 100);
    await a.keyboard.press('KeyQ'); await wait(a, () => HD.game.p.cd > 0);
    await a.keyboard.press('Space'); await wait(a, () => HD.game.p.sinceRoll < 2);
    await ev(a, () => { const g = HD.game, f = g.parry.bind(g); g.parry = () => { window.parried = true; f(); }; });
    await a.keyboard.press('KeyK'); await wait(a, () => window.parried);
    await ev(a, () => HD.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => HD.screen === 'play' && HD.game && !HD.game.failed && HD.game.fails === 1);

    // a reload resumes mid-conversation
    await go(a, 8, 0, false); await a.waitForSelector('#talk:not([hidden])');
    await ev(a, () => { HD.game.auto = false; HD.game.advance(); });
    const held = await ev(a, () => HD.game.line.t);
    await wait(a, () => JSON.parse(localStorage.getItem('howling-dark.mark-v1') || 'null')?.mark?.length);
    await a.reload(); await screen(a, 'title'); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.click('#play'); await playing(a, 8); assert.equal(await ev(a, () => HD.game.line?.t), held);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 6);
    await a.click('[data-part="5"]'); await a.click('[data-ch="80"]'); await playing(a, 80);
    // talents and arts
    await a.keyboard.press('KeyT'); await a.waitForSelector('#dlg-sheet[open] .talent');
    await a.click('[data-k=reset]'); await a.click('[data-k=poise]'); await a.click('[data-k=art1]');
    assert.equal(await ev(a, () => HD.game.art.id), 'quiet'); assert.equal(await ev(a, () => HD.progress.tal), 1);
    await a.click('#dlg-sheet [data-close]'); await screen(a, 'play');
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    const before = await ev(a, () => HD.sound.spoken); await a.click('#rgo'); await screen(a, 'ending');
    await wait(a, n => HD.sound.spoken > n, before); // the epilogue is read aloud
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/80 chapters/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: audio, voices, settings, movement, look, dialogue, choice, journal, pause, combat, retry, resume, talents, chapters, ending, saves OK');
  }

  if (want('trials')) {
    const t = await open(desk, { offline: true });
    // a star chart by mouse
    await go(t, 12, 0); await t.waitForSelector('#board[data-kind=chart]:not([hidden])');
    for (const i of (await ev(t, () => HD.game.trial.best.p)).slice(1)) await t.click(`#board [data-cell="${i}"]`);
    await wait(t, () => HD.game.si > 0 || HD.game.phase === 'post');
    // a cipher by keyboard
    await go(t, 23, 2); await t.waitForSelector('#board[data-kind=cipher]:not([hidden])');
    for (let k = 0; k < 40; k++) {
      const s = await ev(t, () => HD.game.trial && !HD.game.trial.done ? [...HD.game.trial.solve(), HD.game.trial.cur] : null); if (!s) break;
      const [i, d, cur] = s, rev = await ev(t, () => HD.game.trial.rev);
      await t.keyboard.press(i !== cur ? 'ArrowDown' : d > 0 ? 'ArrowRight' : 'ArrowLeft');
      await wait(t, r => !HD.game.trial || HD.game.trial.rev > r, rev);
    }
    await wait(t, () => HD.game.si > 2 || HD.game.phase === 'post');
    // druaja
    await go(t, 30, 2); await t.waitForSelector('#board[data-kind=druaja]:not([hidden])');
    await t.keyboard.press(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'KeyE'][await ev(t, () => HD.game.trial.solve())]);
    await wait(t, () => HD.game.trial.moves === 1);
    await t.click('#boardfoot [data-cell="50"]'); await wait(t, () => HD.game.trial.moves === 0);
    // deduction
    await go(t, 38, 1); await t.waitForSelector('#board[data-kind=deduce]:not([hidden])');
    const pair = await ev(t, () => { const D = HD.game.trial, i = D.items.findIndex(x => x.ok); return D.clues.map((c, j) => (c.i === i ? j : -1)).filter(j => j >= 0); });
    for (const j of pair) await t.click(`#board [data-cell="${j}"]`);
    await wait(t, () => HD.game.trial.got === 1 && HD.game.stats.right === 1);
    // holding steady
    await go(t, 7, 3); await t.waitForSelector('#focuspad:not([hidden])');
    await t.keyboard.down('Space'); await wait(t, () => HD.game.trial.vy > 0.2); await t.keyboard.up('Space'); await wait(t, () => HD.game.trial.vy < 0);
    // the Pit
    await t.click('#pause'); await t.click('#quit'); await t.click('#arena'); await playing(t, 99);
    await wait(t, () => HD.game.pit.n === 1 && HD.game.alive.length > 0);
    await ev(t, () => { HD.game.score = 300; HD.game.fail('Test'); }); await t.waitForSelector('#result:not([hidden])');
    assert.equal(await ev(t, () => HD.progress.pit), 300);
    await t.click('#rgo'); await wait(t, () => HD.screen === 'play' && HD.game && !HD.game.failed && HD.game.score === 0);
    await t.context().close();
    console.log('trials: chart, cipher, druaja, deduction, steady hand and the Pit OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.waitForTimeout(300); await touch('touchEnd'); // rest before lifting, or the next tap only stops the fling
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 1);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');

    const y0 = await ev(m, () => HD.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(HD.view.yaw - y) > 0.2, y0);
    await edges(m, 'phone walking');
    await toMark(m); await m.waitForSelector('#prompt:not([hidden])'); await edges(m, 'phone prompt'); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await edges(m, 'phone dialogue'); await wait(m, () => HD.game.talk.t > 0.2);
    await m.tap('#next'); await wait(m, () => !HD.game.talk);

    await go(m, 5);
    await m.waitForSelector('#t-act:not([hidden])');
    const hit = await mid('#t-act', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [110, 650]); await touch('touchMove', [140, 650]);
    await wait(m, () => HD.game.p.speed > 1);
    await touch('touchStart', [140, 650], hit);
    await wait(m, () => HD.game.p.comboT > 0 && HD.input.touch.x > 0.3);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => HD.input.touch.x === 0 && !HD.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=dodge]')); await touch('touchEnd'); await wait(m, () => HD.game.p.sinceRoll < 3);
    await edges(m, 'phone fighting');
    await ev(m, () => { HD.game.p.resolve = 100; });
    await touch('touchStart', await mid('[data-act=art]')); await touch('touchEnd'); await wait(m, () => HD.game.p.resolve < 100);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => HD.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-subs'); assert.equal(await ev(m, () => HD.prefs.subs), false);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => HD.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=dodge]', '[data-act=special]', '[data-act=art]', '#pause', '#journalbtn', '#sheetbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }

    // hold the closing ring on the mark so a slow frame cannot miss it
    await edges(m, 'landscape fighting');
    await go(m, 49, 2);
    await ev(m, () => { const g = HD.game, f = g.stepFocus.bind(g); g.stepFocus = (dt, i) => { g.focus.t = g.focus.per * 0.75; f(dt, i); }; });
    await touch('touchStart', [420, 200]); await touch('touchEnd'); await wait(m, () => HD.game.focus?.got === 1);

    await go(m, 6, 0); await m.waitForSelector('#focuspad:not([hidden])');
    for (let i = 0; i < 60 && await ev(m, () => !!HD.game.trial); i++) { await touch('touchStart', [420, 200]); await touch('touchEnd'); }
    assert.equal(await ev(m, () => !!HD.game.trial), false, 'tapping breaks free');
    await go(m, 12, 0); await m.tap('#board .star.can >> nth=0'); await wait(m, () => HD.game.trial.path.length === 2);

    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-part="1"]'); await m.tap('[data-ch="20"]'); await playing(m, 20);
    await go(m, 4, 2, false);
    await m.tap('#skiptalk'); await m.waitForSelector('#choices button'); await edges(m, 'landscape choice'); await m.tap('#choices button >> nth=0'); await wait(m, () => HD.game.line && !HD.game.line.menu);
    await m.context().close();
    console.log('touch: scrolling, look, dialogue, move+strike, dodge, cancel, settings, landscape, focus, chapters, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 5); await wait(p1, () => HD.link.status === 'live');
    await go(p2, 5);
    for (const p of [p1, p2]) { await wait(p, () => HD.link.peers.size >= 1 && HD.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { HD.game.p.x = 7; });
    await wait(p1, () => [...HD.link.peers.values()].some(q => Math.abs(q.x - 7) < 0.3));
    await ev(p1, () => { HD.game.p.hp = 40; HD.game.p.hurtT = -100; });
    await p2.click('#rally'); await wait(p1, () => HD.game.p.hp >= 60);
    await wait(p1, () => HD.link.world.faith > 0);
    await ev(p1, () => { const g = HD.game, f = g.aid.bind(g); g.aid = (...a) => { window.aided = true; f(...a); }; });
    await wait(p2, () => { HD.link.emit(1); return true; }); await wait(p1, () => window.aided);
    await go(p2, 3); await wait(p1, () => HD.view.peerFigs.size === 0 || HD.link.here.length < HD.link.peers.size);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 3);
    await wait(p2, () => HD.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => HD.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => HD.link.here.length === 1);
    // fighters meet in the Pit
    for (const p of [p1, p2]) { await ev(p, () => { HD.launch(100); }); await playing(p, 99); await ev(p, () => { HD.game.god = true; }); }
    await wait(p1, () => HD.link.here.some(q => q.scene === 100));
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, rally, resolve, aid, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => HD.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => HD.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 1, 2); await q.waitForTimeout(800);
    await q.context().close();
    const tab = await open({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, { offline: true });
    await tab.tap('#play'); await playing(tab, 1); await tab.waitForSelector('#touch:not([hidden])'); await edges(tab, 'tablet');
    await tab.tap('#sheetbtn'); await tab.waitForSelector('#dlg-sheet[open]'); await tab.tap('[data-k=art0]'); await tab.tap('#dlg-sheet [data-close]'); await screen(tab, 'play');
    await tab.setViewportSize({ width: 1180, height: 820 }); await wait(tab, () => HD.hud.w === 1180); await go(tab, 5); await edges(tab, 'tablet landscape');
    await tab.context().close();
    console.log('text entry, live quality switching and tablets OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.scene(5, { talk: 0 }); const said = await A.speak();
      const s0 = await A.scene(5, { seed: 4, skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { said, dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2 && one.said > 0.3); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic, voiced and offline OK');
  }

  if (want('render') && !live) {
    for (const [opts, q] of [[{ viewport: { width: 480, height: 270 } }, 'high'], [{ ...phone, viewport: { width: 240, height: 400 } }, 'medium']]) {
      const f = await open(opts, { query: `?trailer=1&q=${q}` }); f.setDefaultTimeout(180000); await wait(f, () => window.__TRAILER__);
      for (const s of await f.evaluate(drawn)) {
        assert.ok(s.light > 12 && s.light < 230, `${q} ${s.env} is lit (${s.light})`);
        assert.ok(s.relief > 0 && s.decals === 1 && s.dof > 0, `${q} ${s.env} has relief, decals and depth of field`);
        assert.equal(s.vol && s.gi, q === 'high'); if (q === 'medium') assert.ok(s.q.relief <= 8 && s.q.haze);
      }
      await f.context().close();
    }
    console.log('render: full effects on desktop, lighter on phones OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
