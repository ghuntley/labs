// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.CRYPTO_URL ?? 'http://localhost:8766/games/cryptonomicon/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.CN); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = (p, m) => wait(p, m => CN.G.mode === m && !CN.G.busy, m);
const card = (p, k) => p.waitForSelector(`#card[data-kind=${k}]:not([hidden])`);
const want = k => !only || only.split(',').includes(k);
const chapter = async (p, id, step = 0) => { await ev(p, ([id, step]) => CN.startChapter(id, step), [id, step]); await mode(p, 'explore'); };
const op = async (p, m, kind, arg) => { await ev(p, ([m, kind, arg]) => { CN.playSingle(CN.MISSIONS.find(d => d.mode === m && d.kind === kind && (!arg || d.arg === arg))); }, [m, kind, arg]); await mode(p, 'mission'); };
const near = p => ev(p, () => CN.G.ex.placeNear());
const solve = p => ev(p, () => { const m = CN.G.m; for (let i = 0; i < 500 && !m.over; i++) { m.solve(); m.touch(); m.update(0.5, {}); } });
// finish the dig quickly through the real rules
const finishDig = p => ev(p, () => {
  const m = CN.G.m, w = m.src.w;
  for (let i = 0; i < 8 && w.ph === 1; i++) { const k = w.c.findIndex(c => c[0] < 3); w.c[k] = [2, 12, 0]; m.send(4, k); m.send(5, 0); }
});

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!CN.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-guide'); await a.keyboard.press('KeyV');
    assert.match(await a.textContent('#k-guide'), /V/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.uncheck('#online');

    await a.click('#play'); await mode(a, 'explore');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => CN.W.shake), 0);
    await wait(a, () => CN.sound.ctx?.state === 'running' && CN.sound.cur);
    const z0 = await ev(a, () => CN.G.ex.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => CN.G.ex.p.z < z - 2, z0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => CN.W.orbit.yaw);
    await a.mouse.move(640, 400); await a.mouse.down(); await a.mouse.move(760, 400, { steps: 6 }); await a.mouse.up();
    await wait(a, y => CN.W.orbit.yaw < y - 0.3, y0);
    await a.keyboard.press('KeyV'); await wait(a, () => CN.G.ex.guided);
    await mode(a, 'talk');
    await a.click('#tnotes summary'); await wait(a, () => CN.save.notes.length > 0);
    await ev(a, () => CN.finishTyping()); await a.click('#tnext');
    await wait(a, () => CN.G.step >= 1);
    await a.keyboard.press('ArrowLeft'); await wait(a, () => CN.G.step === 0);
    await ev(a, () => CN.finishTyping()); await a.keyboard.press('KeyE'); await wait(a, () => CN.G.step === 1);
    await a.keyboard.press('Tab'); await a.waitForSelector('#jbody article'); await a.click('#dlg-journal [data-close]');
    await ev(a, () => CN.finishTyping()); await a.keyboard.press('KeyE'); await card(a, 'brief');
    await a.click('#cgo'); await mode(a, 'mission');
    await a.keyboard.down('KeyD'); await wait(a, () => CN.G.m.x > 2); await a.keyboard.up('KeyD');
    await a.keyboard.down('KeyW'); await wait(a, () => CN.G.m.boosting); await a.keyboard.up('KeyW');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => CN.G.m.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => CN.G.m.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => CN.G.m.lose('Test failure.')); await card(a, 'lost');
    await a.click('#cretry'); await wait(a, () => CN.G.mode === 'mission' && !CN.G.busy && CN.G.m.status === 'play' && CN.G.attempt === 1);
    await ev(a, () => { CN.G.m.s = CN.G.m.len - 1; }); await card(a, 'won');
    await a.click('#cnext'); await mode(a, 'explore');
    await near(a); await a.click('#prompt'); await mode(a, 'talk');
    await ev(a, () => CN.finishTyping()); await a.click('#tnext'); await card(a, 'chapter');
    await a.click('#cnext'); await wait(a, () => CN.G.ch.id === 1 && !CN.G.busy && CN.G.mode === 'explore');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue.*Chapter 1/);

    // a cipher by hand
    await a.click('#chapters'); await a.click('#chfilter button:text("Randy")');
    assert.ok(await a.locator('#chlist .chap').count() < 60);
    await a.click('.chap[data-ch="2"]'); await mode(a, 'explore');
    await ev(a, () => CN.startChapter(2, CN.CHAPTERS[2].missions[0].i)); await mode(a, 'explore');
    await near(a); await a.keyboard.press('KeyE'); await a.click('#cgo'); await mode(a, 'mission');
    const right = () => ev(a, () => CN.G.m.truth[CN.G.m.sel]);
    await a.click('#dhint'); assert.equal(await ev(a, () => CN.G.intel), 1);
    const before = await ev(a, () => CN.G.m.right);
    await a.keyboard.press('Key' + await right()); assert.equal(await ev(a, () => CN.G.m.right), before + 1);
    await a.click(`#dbody .key:text-is("${await right()}")`); assert.equal(await ev(a, () => CN.G.m.right), before + 2);
    while (!(await ev(a, () => CN.G.m.over))) await a.keyboard.press('Key' + await right());
    await card(a, 'won'); await a.click('#cnext'); await mode(a, 'explore');
    // a question
    await ev(a, () => CN.startChapter(2, CN.CHAPTERS[2].steps.findIndex(s => s.t === 'q'))); await mode(a, 'explore');
    await near(a); await a.keyboard.press('KeyE'); await mode(a, 'talk');
    assert.ok(await a.isDisabled('#tnext'));
    const ans = await ev(a, () => CN.G.ch.steps[CN.G.step].a);
    await a.locator('#tchoices button', { hasText: ans[1] }).click(); assert.ok(await a.isDisabled('#tnext'));
    await a.locator('#tchoices button', { hasText: ans[0] }).click(); await a.click('#tnext');

    // combat with mouse and keys
    await op(a, 'field', 'assault', 'raider');
    await ev(a, () => { const m = CN.G.m; m.o.god = true; m.waveT = 1e9; m.allies = []; CN.G.view.allies.forEach(x => CN.W.drop(x)); CN.G.view.allies = []; const y = CN.W.orbit.yaw; const f = m.spawnFoe(m.nav.snap(m.p.x + Math.sin(y) * 8, m.p.z + Math.cos(y) * 8), 'rifle'); f.st = 'stun'; f.t = 99; });
    await a.mouse.move(640, 360); await a.mouse.down(); await wait(a, () => CN.G.m.kills === 1); await a.mouse.up();
    await a.keyboard.press('Space'); await wait(a, () => CN.G.m.p.rollCd > 0);
    await a.keyboard.press('KeyQ'); await wait(a, () => CN.G.m.p.nade > 0);
    await a.keyboard.press('KeyR'); await wait(a, () => CN.G.m.p.reload > 0);

    // tunnelling by clicking the cut-away
    await op(a, 'tunnel', 'dig', 'incline'); await a.waitForTimeout(300);
    const [cx, cy, b0] = await ev(a, () => { const m = CN.G.m, i = m.nextRoute().path[0], [x, y] = CN.G.view.xy(i), q = CN.W.project(x, y, 0.8); return [q.x, q.y, m.budget]; });
    await a.mouse.click(cx, cy); await wait(a, b => CN.G.m.budget < b, b0);

    // the dig and its leaderboard
    await ev(a, () => CN.toTitle()); await screen(a, 'title');
    await a.click('#dig'); await mode(a, 'dig');
    await ev(a, () => { Object.assign(CN.G.m.p, { x: -24, z: 15 }); });
    await a.keyboard.press('KeyE'); await a.waitForSelector('#puzzle:not([hidden])');
    await a.locator('#puzzle button', { hasText: await ev(a, () => CN.G.m.puzzle.word) }).click();
    await wait(a, () => CN.G.m.score > 0);
    await ev(a, () => { Object.assign(CN.G.m.p, CN.G.m.pos(0)); });
    await a.keyboard.down('KeyE'); await wait(a, () => CN.G.m.src.w.c[0][1] >= 2); await a.keyboard.up('KeyE');
    await ev(a, () => { CN.G.m.src.w.c[0][0] = 2; }); await a.waitForTimeout(600);
    await a.keyboard.press('KeyE'); await wait(a, () => CN.G.m.carrying === 0);
    await ev(a, () => { Object.assign(CN.G.m.p, { x: 0, z: 25 }); }); await wait(a, () => document.getElementById('hud').dataset.banked === '1');
    await finishDig(a); await wait(a, () => CN.save.dig > 0);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/104 chapters.*best dig/);
    await a.context().close();
    console.log('desktop: audio, settings, remap, walking, reading, drive, retry, cipher, quiz, combat, tunnel, dig, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    await r.click('#play'); await mode(r, 'explore');
    await near(r); await r.keyboard.press('KeyE'); await mode(r, 'talk');
    await ev(r, () => CN.finishTyping()); await r.click('#tnext'); await wait(r, () => CN.G.step === 1);
    await ev(r, () => CN.finishTyping()); await r.click('#tnext'); await card(r, 'brief'); await r.click('#cgo'); await mode(r, 'mission');
    await ev(r, () => CN.G.m.win()); await card(r, 'won');
    // closing the page on the victory card keeps the win
    await r.reload(); await screen(r, 'title');
    assert.match(await r.textContent('#play'), /Continue.*Prologue.*p\. 8/);
    await r.click('#play'); await mode(r, 'explore');
    assert.equal(await ev(r, () => CN.G.step), 3); assert.equal(await ev(r, () => CN.G.run.stars.length), 1); assert.ok(await ev(r, () => CN.G.run.score > 0));
    // visiting another chapter leaves this bookmark in place
    await r.click('#pause'); await r.click('#chapters2'); await r.click('.chap[data-ch="1"]'); await wait(r, () => CN.G.ch.id === 1 && !CN.G.busy);
    await r.click('#pause'); await r.click('#chapters2'); assert.match(await r.textContent('.chap[data-ch="0"]'), /Resume at 4/);
    await r.click('.chap[data-ch="0"]'); await wait(r, () => CN.G.ch.id === 0 && !CN.G.busy); assert.equal(await ev(r, () => CN.G.step), 3);
    await r.click('#pause'); await r.click('#restart'); assert.equal(await ev(r, () => CN.G.step), 3, 'restarting asks twice');
    await r.click('#restart'); await wait(r, () => CN.G.step === 0 && !CN.G.busy && CN.G.mode === 'explore');
    // winning the operation that ends a chapter banks the whole chapter
    const last = await ev(r, () => { const c = CN.CHAPTERS.find(c => c.steps.at(-1).t === 'm'); CN.startChapter(c.id, c.steps.length - 1); return c.id; });
    await wait(r, id => CN.G.ch.id === id && !CN.G.busy, last); await mode(r, 'explore');
    await ev(r, () => CN.interact()); await r.click('#cgo'); await mode(r, 'mission');
    await ev(r, () => CN.G.m.win()); await card(r, 'won');
    await r.reload(); await screen(r, 'title');
    assert.deepEqual(await ev(r, id => [CN.save.ch, CN.save.st, CN.save.done[id] !== '0'], last), [last + 1, 0, true]);
    await r.context().close();
    console.log('resume: autosave mid-chapter, banked win, per-chapter bookmarks, restart, banked chapter OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\w+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaking = (who, kind = 'talk') => wait(v, ([who, kind]) => CN.voice.run?.o.kind === kind && CN.voice.speaking && (!who || CN.voice.speaking.who === who), [who, kind]);
    await v.click('#settings'); await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(CN.sound.voice.gain.value - 0.5 * CN.T.voiceGain) < 0.02);
    await v.click('#dlg-settings [data-close]');
    assert.deepEqual(packs, [], 'no voices load before a chapter');
    await v.click('#play'); await mode(v, 'explore'); await speaking('narr', 'title');
    assert.ok(packs.includes('0') && packs.every(k => k === '0' || k === 'barks'), 'only this chapter loads');
    await near(v); await v.keyboard.press('KeyE'); await mode(v, 'talk'); await speaking('narr');
    assert.equal(await v.textContent('#twho'), 'Narrator'); assert.ok(await ev(v, () => CN.sound.talking));
    // the recorded voice is audible on the voice bus
    await ev(v, () => { const a = CN.sound.ctx.createAnalyser(); CN.sound.voice.connect(a); window.peak = () => { const d = new Float32Array(2048); a.getFloatTimeDomainData(d); return Math.max(...d); }; });
    await wait(v, () => window.peak() > 0.02);
    await v.click('#ttext .ln[data-who=wiley]'); await speaking('wiley');
    assert.equal(await v.textContent('#twho'), 'Private Wiley'); assert.match(await v.textContent('#ttext .now'), /Hang on tight/);
    await wait(v, () => CN.G.ex.cast.get('Private Wiley').state === 'clip');
    await speaking('shaftoe');
    await v.click('#ttext .ln[data-who=narr]'); await speaking('narr');
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const at = await ev(v, () => CN.voice.progress); await v.waitForTimeout(500); assert.equal(await ev(v, () => CN.voice.progress), at, 'pause holds the voice');
    await v.click('#settings2'); await v.uncheck('#o-subs'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await v.waitForSelector('#tpeek'); assert.ok(await v.isHidden('#ttext')); await v.click('#tpeek'); assert.ok(await v.isVisible('#ttext'));
    await v.evaluate(() => { CN.prefs.subs = true; });
    await v.keyboard.press('KeyV'); await speaking('narr');
    // notes and the journal interrupt a passage, which then picks up again
    await v.click('#tnotes summary'); await speaking('narr', 'notes'); await v.click('#tnotes summary'); await speaking('narr');
    await v.keyboard.press('Tab'); await v.click('#jbody .jplay'); await speaking('narr', 'journal');
    await v.click('#dlg-journal [data-close]'); await speaking('narr');
    // listening mode turns the page
    await v.click('#ttext .ln[data-who=shaftoe]'); await v.click('#tlisten'); await wait(v, () => CN.G.step === 1, null, 25000);
    await speaking('narr'); await v.click('#tlisten');
    await v.click('#tnext'); await card(v, 'brief'); await speaking('narr', 'goal');
    await v.click('#cgo'); await mode(v, 'mission'); await ev(v, () => CN.G.m.win()); await card(v, 'won');
    await speaking('shaftoe', 'bark'); await v.waitForSelector('#subs.on'); assert.match(await v.textContent('#subs'), /Bobby Shaftoe/);
    await v.click('#cnext'); await mode(v, 'explore');
    // volume at zero falls back to plain reading
    await v.evaluate(() => { CN.prefs.voice = 0; }); await near(v); await v.keyboard.press('KeyE'); await mode(v, 'talk');
    assert.ok(await v.isHidden('#treplay')); assert.equal(await ev(v, () => CN.voice.busy), false);
    await v.keyboard.press('KeyE'); assert.match(await v.textContent('#ttext'), /blizzard of banknotes/);
    await v.context().close();
    // a missing pack leaves the text readable
    const w = await open(phone, { offline: true });
    await w.route(/assets\/voice\//, r => r.abort());
    await w.tap('#listenbox'); await w.tap('#play'); await mode(w, 'talk');
    await wait(w, () => /Kiukiang Road/.test(document.getElementById('ttext').textContent));
    if (await ev(w, () => CN.G.typing != null)) await w.tap('#tnext');
    await w.tap('#tnext'); await wait(w, () => CN.G.step === 1);
    await w.context().close();
    console.log('voice: per-chapter loading, playback, speakers, pause, subtitles, notes, journal, listening mode, barks, fallback OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    // a tap during the fling only stops it
    await ev(m, () => new Promise(done => { const l = document.getElementById('chlist'); let y = -1, n = 0; const f = () => { n = l.scrollTop === y ? n + 1 : 0; y = l.scrollTop; n > 8 ? done() : setTimeout(f, 50); }; f(); }));
    await m.tap('#dlg-chapters [data-close]');
    await m.tap('#play'); await mode(m, 'explore');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    const run = await mid('[data-act=sprint]', 1);
    await touch('touchStart', [80, 650]); await touch('touchMove', [80, 620]); await touch('touchMove', [80, 590]);
    await touch('touchStart', [80, 590], run);
    await wait(m, () => CN.G.ex.p.speed > 5 && CN.input.held.has('sprint'));
    assert.equal(await m.getAttribute('[data-act=sprint]', 'aria-pressed'), 'true');
    await touch('touchEnd');
    await wait(m, () => CN.G.ex.p.speed < 0.5 && CN.input.stick.id === null && !CN.input.held.size);
    await touch('touchStart', [80, 650]); await touch('touchMove', [120, 610]); await touch('touchCancel');
    await wait(m, () => CN.input.stick.id === null && !document.getElementById('stick').classList.contains('on'));
    const y0 = await ev(m, () => CN.W.orbit.yaw);
    await touch('touchStart', [250, 400]); for (let x = 260; x < 360; x += 20) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => CN.W.orbit.yaw < y - 0.3, y0);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await near(m); await m.tap('#prompt'); await mode(m, 'talk');
    assert.ok(await m.isHidden('#touch'));
    await ev(m, () => CN.finishTyping()); await m.tap('#tnext'); await wait(m, () => CN.G.step === 1);

    await op(m, 'field', 'assault', 'raider');
    await ev(m, () => { const g = CN.G.m; g.o.god = true; g.waveT = 1e9; g.allies = []; CN.G.view.allies.forEach(x => CN.W.drop(x)); CN.G.view.allies = []; const y = CN.W.orbit.yaw; const f = g.spawnFoe(g.nav.snap(g.p.x + Math.sin(y) * 10, g.p.z + Math.cos(y) * 10), 'rifle'); f.st = 'stun'; f.t = 99; });
    const fire = await mid('[data-act=fire]', 1);
    await touch('touchStart', [80, 650]); await touch('touchMove', [110, 650]); await touch('touchStart', [110, 650], fire);
    await wait(m, () => CN.G.m.kills === 1 && CN.G.m.p.speed > 1);
    await touch('touchEnd'); await wait(m, () => !CN.input.held.size);
    await m.tap('[data-act=roll]'); await wait(m, () => CN.G.m.p.rollCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => CN.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => CN.W.W === 844);
    for (const id of ['[data-act=fire]', '[data-act=roll]', '[data-act=alt]', '[data-act=sprint]', '#pause', '#net']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.setViewportSize({ width: 390, height: 844 });
    await op(m, 'cipher', 'pad');
    const c = await ev(m, () => CN.G.m.out[0]);
    await m.locator('#dbody .opt', { hasText: c }).first().tap(); await wait(m, () => CN.G.m.i === 1);
    await solve(m); await card(m, 'won'); await m.tap('#cnext'); await screen(m, 'title');
    await m.waitForSelector('#dlg-ops[open]');
    await m.context().close();
    console.log('touch: scrolling, walk+run, cancel, look, reading, move+fire, roll, settings, landscape, cipher, offline OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#play'); await mode(p1, 'explore'); await wait(p1, () => CN.link.status === 'live');
    await chapter(p2, 28);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 readers")');
    await p2.waitForSelector('#crew li:has-text("Prologue")');
    await p2.click('#net'); await p2.click('#crewbody button:text("Follow")');
    await wait(p2, () => CN.G.ch.id === 0 && !CN.G.busy);
    for (const p of [p1, p2]) await wait(p, () => document.getElementById('hud').dataset.near === '1');
    await p1.keyboard.down('KeyW'); await wait(p2, () => [...CN.link.peers.values()][0].speed > 1); await p1.keyboard.up('KeyW');
    await p1.keyboard.press('KeyT'); await p2.waitForSelector('.toast:has-text("signalled")');
    await ev(p1, () => CN.advance()); await wait(p2, () => CN.G.step === 1);
    await ev(p1, () => CN.advance()); await wait(p2, () => CN.G.step === 2);
    for (const p of [p1, p2]) { await ev(p, () => CN.interact()); await p.click('#cgo'); await mode(p, 'mission'); }
    await ev(p1, () => CN.G.m.win());
    await card(p2, 'won'); await wait(p2, () => CN.G.intel === 2);
    // into the dig together
    await ev(p1, () => CN.startDig()); await mode(p1, 'dig');
    await p2.click('#cnext'); await mode(p2, 'dig');
    for (const p of [p1, p2]) await wait(p, () => CN.G.m.src.w?.p.filter(r => r[0] > 0 && r[3] === 3).length === 2 && CN.G.m.round > 0);
    assert.equal(await ev(p1, () => CN.G.m.round), await ev(p2, () => CN.G.m.round));
    await ev(p1, () => { Object.assign(CN.G.m.p, { x: -24, z: 15 }); });
    await p1.keyboard.press('KeyE'); await p1.waitForSelector('#puzzle:not([hidden])');
    await p1.keyboard.press('Digit' + (1 + await ev(p1, () => CN.G.m.puzzle.opts.indexOf(CN.G.m.puzzle.word))));
    await wait(p2, () => CN.G.m.src.w.c[0][0] === 1 && CN.G.view.caches[0]?.b);
    for (const p of [p1, p2]) { await ev(p, () => { Object.assign(CN.G.m.p, CN.G.m.pos(0)); }); await p.keyboard.down('KeyE'); }
    await wait(p2, () => CN.G.m.src.w.c[0][0] === 2);
    for (const p of [p1, p2]) await p.keyboard.up('KeyE');
    await p2.waitForTimeout(700); await p2.keyboard.press('KeyE');
    await wait(p1, () => [...CN.link.peers.values()][0].f & 1);
    await ev(p2, () => { Object.assign(CN.G.m.p, { x: 0, z: 25 }); });
    await wait(p1, () => document.getElementById('hud').dataset.banked === '1');
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => CN.link.peers.size === 0 && CN.G.m.src.w.p.filter(r => r[0] < 0).length === 2);
    await p2.click('#resume'); await wait(p2, () => CN.G.m.src.w === CN.link.world && CN.G.m.src.w.c[0]?.[0] === 4);
    await p2.context().close(); await p1.context().close();
    console.log('live: presence, following, movement, signals, shared result, intel, shared dig, leave and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    // quality switching without a pinned level
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => CN.W.R.tier === 'low' && !CN.G.busy && CN.W.set); await q.click('#dlg-settings [data-close]');
    await q.click('#play'); await mode(q, 'explore');
    await q.click('#pause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => CN.W.R.tier === 'min' && !CN.G.busy && CN.G.ex); await q.click('#dlg-settings [data-close]'); await q.click('#resume');
    await q.waitForTimeout(500);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('render')) {
    // every tier compiles its shaders and draws a lit, varied picture with physically based materials
    for (const tier of (process.env.TIERS || 'min,low,medium').split(',')) {
      const p = await open({ viewport: { width: 480, height: 270 } }, { query: `?trailer=1&q=${tier}` });
      await wait(p, () => window.__TRAILER__);
      for (const [set, v] of [['shanghai', {}], ['study', {}], ['forest', { kind: 'snow' }], ['sub', {}], ['deck', {}], ['gorge', { gold: true }]]) {
        const r = await ev(p, async ([set, v]) => {
          const A = window.__TRAILER__, W = A.W; await A.setup({ set, v });
          const S = W.set, y = S.height(S.spawn.x, S.spawn.z); await A.actor('Bobby Shaftoe', S.spawn.x, S.spawn.z - 2, 0);
          A.camera({ from: [S.spawn.x + 0.5, y + 2, S.spawn.z + (S.indoor ? 0 : 2)], at: [S.spawn.x, y + 1.3, S.spawn.z - 4], dof: 0.6 });
          A.step(1 / 60); A.step(1 / 60);
          const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(W.R.canvas, 0, 0, 64, 36);
          const d = g.getImageData(0, 0, 64, 36).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; s2 += l * l; }
          const n = d.length / 4, mean = s / n; let pbr = 0, other = 0, relief = 0;
          W.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (m.isMeshStandardMaterial) pbr++; else if (!m.isMeshBasicMaterial && !m.isShaderMaterial) other++; } if (o.geometry.attributes.shell?.array.some((x, i) => i % 4 === 0 && x > 0)) relief++; });
          return { mean, sd: Math.sqrt(Math.max(0, s2 / n - mean * mean)), pbr, other, relief, errs: W.R.shaderErrors, contact: !!S.root.getObjectByName('contact'), decals: !!S.root.getObjectByName('decals'), lens: W.R.lens.k, field: !!W.R.field };
        }, [set, v]);
        const at = `${tier} ${set} ${JSON.stringify(r)}`;
        assert.equal(r.errs, 0, at); assert.equal(r.other, 0, at); assert.ok(r.pbr > 2 && r.relief > 0, at);
        assert.ok(r.mean > 8 && r.mean < 245 && r.sd > 6, at); assert.ok(r.contact, at);
        if (set === 'shanghai') assert.ok(r.decals, at);
        if (tier !== 'min') assert.ok(r.lens > 0.3, at);
        assert.equal(r.field, tier !== 'min', at);
      }
      for (const m of ['drive', 'tunnel']) {
        const errs = await ev(p, async m => { const A = window.__TRAILER__; await A.setup({ op: A.find(m), skip: 1 }); A.step(1 / 60); return A.W.R.shaderErrors; }, m);
        assert.equal(errs, 0, `${tier} ${m}`);
      }
      await p.context().close();
    }
    const p = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug&q=low', offline: true });
    await p.click('#settings'); await p.fill('#o-dof', '0'); await p.click('#dlg-settings [data-close]');
    await wait(p, () => CN.W.R.lens.user === 0);
    await p.context().close();
    console.log('render: shaders, physically based materials, relief and depth of field OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.setup({ op: A.find('field', 'assault', 'raider'), seed: 4, skip: 3, hud: true });
      A.skip(3); A.step(1 / 60);
      const s = A.state(); return { t: A.clock, x: s.at.x, z: s.at.z, ammo: s.at.ammo, cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
