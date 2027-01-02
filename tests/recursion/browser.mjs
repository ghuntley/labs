// Real keyboard, mouse and multi-touch input, saved progress, voices, two live profiles,
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH. RC_GFX picks a backend.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.RECURSION_URL ?? 'http://localhost:8766/games/recursion/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min&voice=0', manual = true, route } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  if (manual) await ctx.addInitScript(() => { if (!localStorage.getItem('recursion.prefs-v1')) localStorage.setItem('recursion.prefs-v1', JSON.stringify({ autoText: false })); });
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  if (route) await route(p);
  await p.goto(url + query + (process.env.RC_GFX ? `&gfx=${process.env.RC_GFX}` : ''));
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.RC); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = (p, m) => wait(p, m => !RC.busy && RC.game?.mode === m && document.getElementById('hud').dataset.mode === m, m);
const goto = async (p, c, s, k = 0) => { await ev(p, ([c, s, k]) => { RC.startGame(c, s, { step: k }); }, [c, s, k]); await wait(p, ([c, s, k]) => !RC.busy && RC.game?.ch.n === c && RC.game.si === s && RC.game.stepI === k && RC.game.mode !== 'load' && document.getElementById('hud').dataset.step === String(k), [c, s, k]); };
const near = (p, i = 0) => ev(p, i => { const g = RC.game || RC.kase, t = g.targets()[i]; g.p.x = t.x; g.p.z = t.z; g.grace = 0; return t.i; }, i);
const finish = async p => { await ev(p, () => { const g = RC.game; g.score = Math.max(g.score, 500); g.si = g.ch.scenes.length - 1; g.stepI = 99; g.next(); }); await screen(p, 'result'); };
const pos = p => ev(p, () => { const g = RC.game || RC.kase; return [g.p.x, g.p.z]; });
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => { const g = RC.game || RC.kase; return Math.hypot(g.p.x - x, g.p.z - z) > d; }, [x, z, d]);
const hold = async (p, k, fn, arg) => { await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); };
const line = p => ev(p, () => RC.game.line?.t);
const nextLine = async (p, how = () => p.keyboard.press('KeyE')) => { const l = await line(p); await wait(p, () => RC.game.lt > 0.2); await how(); await wait(p, l => RC.game.line?.t !== l, l); };
const right = p => ev(p, () => RC.game.eng.opts.findIndex(o => o.right));
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!RC.sound.syn), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#about'); assert.match(await a.textContent('#sheetb'), /Blake Crouch/); await a.click('#close');
    await a.click('#settings'); await a.fill('#o-shake', '0');
    await a.click('#k-signal'); await a.keyboard.press('KeyH'); assert.match(await a.textContent('#k-signal'), /H/);
    await a.keyboard.press('Escape'); await a.waitForSelector('#sheet', { state: 'hidden' });

    await a.click('#play'); await mode(a, 'say');
    assert.equal(await ev(a, () => RC.view.opt.shake), 0);
    await wait(a, () => RC.sound.syn?.c.state === 'running' && RC.sound.syn.moodName === 'noir');
    await nextLine(a); await nextLine(a, () => a.mouse.click(640, 300));
    await mode(a, 'explore'); assert.match(await a.textContent('#goalt'), /where the call came from/);
    const at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    const yaw = await ev(a, () => RC.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => RC.view.yaw < y - 0.2, yaw);
    // click the objective in the list to walk there
    await a.click('#todo button'); await mode(a, 'say');
    for (let i = 0; i < 3; i++) await nextLine(a, () => a.click('#skip'));
    await mode(a, 'explore'); await near(a); await a.click('#prompt'); await mode(a, 'say'); await nextLine(a);
    await wait(a, () => RC.game.si === 1 && !RC.busy); await mode(a, 'say');
    assert.equal(await ev(a, () => RC.save.sc), 1);
    await a.hover('#skip'); await a.mouse.down(); await mode(a, 'explore'); await a.mouse.up();
    await near(a); await a.waitForSelector('#prompt'); await a.keyboard.press('KeyE'); await a.waitForSelector('#toast:has-text("visitor log")');
    await a.keyboard.press('Escape'); await screen(a, 'paused'); assert.match(await a.textContent('#clues'), /visitor log/);
    const frozen = await ev(a, () => RC.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => RC.game.t), frozen);
    await a.click('#recap'); assert.ok(await a.locator('#sheetb p').count() > 3); await a.click('#close'); await a.click('#resume');

    // deduction and choice
    await goto(a, 1, 1, 3); let r = await right(a); await a.waitForTimeout(600);
    await a.click(`#opts button:nth-child(${(r + 1) % 3 + 1})`); await a.waitForSelector('#opts .hint');
    await a.waitForTimeout(800); await a.keyboard.press(`Digit${r + 1}`); await wait(a, () => RC.game.eng.i === 1);
    await a.click('#pauseb'); await a.click('#skipg'); await mode(a, 'say');
    await ev(a, () => RC.game.skipTalk()); await mode(a, 'choose'); await a.waitForTimeout(600);
    await a.keyboard.press('ArrowDown'); await a.keyboard.press('ArrowDown'); await a.keyboard.press('Enter');
    await wait(a, () => RC.game.line?.t.startsWith('I lost my daughter'));

    // echo sight, sorting, mapping, holding, running, sneaking
    await goto(a, 3, 0, 1); await a.keyboard.press('KeyQ'); await wait(a, () => RC.game.echo && document.body.classList.contains('echo'));
    await a.click('#echob'); await wait(a, () => !RC.game.echo);
    await goto(a, 3, 1, 1); r = await right(a); await a.waitForTimeout(600); await a.keyboard.press(r ? 'ArrowRight' : 'ArrowLeft'); await wait(a, () => RC.game.stats.right === 1);
    await goto(a, 6, 0, 1); await hold(a, 'KeyD', () => RC.game.eng.x > 2);
    await a.mouse.move(640, 360); await a.mouse.down(); await a.mouse.move(640, 280, { steps: 4 }); await wait(a, () => RC.game.eng.z < -1.5); await a.mouse.up();
    await ev(a, () => { RC.game.auto = true; }); await wait(a, () => RC.game.cue); await wait(a, () => RC.game.closing);
    await a.hover('#skip'); await a.mouse.down(); await wait(a, () => !RC.game.eng && !RC.view.cv && !RC.busy); await a.mouse.up(); await ev(a, () => { RC.game.auto = false; });
    await goto(a, 6, 1, 1); await hold(a, 'Space', () => RC.game.eng.y > 0.6);
    await goto(a, 9, 1, 1); for (let i = 0; i < 40 && await ev(a, () => RC.game.eng.f < 0.1); i++) { await a.mouse.click(640, 300); await a.waitForTimeout(80); } assert.ok(await ev(a, () => RC.game.eng.f >= 0.1));
    await goto(a, 9, 2, 0); await hold(a, 'KeyA', () => RC.game.eng.x < -1); await a.keyboard.press('Space'); await wait(a, () => RC.game.eng.boost > 0);
    await ev(a, () => { RC.game.eng.s = RC.game.eng.len - 3; }); await wait(a, () => RC.game.si === 3 && !RC.busy && !RC.view.cv);
    await goto(a, 15, 2, 0); await hold(a, 'KeyW', () => RC.game.eng.progress > 0.03);
    await ev(a, () => RC.skipGame()); await wait(a, () => RC.game.si === 3 && !RC.busy);

    // chapters, finishing, leaderboard, persistence
    await a.click('#pauseb'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); assert.equal(await a.locator('.chs button').count(), 23);
    await a.click('[data-ch="2"]'); await mode(a, 'say'); await finish(a);
    assert.match(await a.textContent('#resk'), /Chapter 2 complete/);
    await a.click('#next'); await wait(a, () => RC.game?.ch.n === 3 && !RC.busy);
    await a.click('#pauseb'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playt'), 'Continue'); assert.match(await a.textContent('#chaps'), /1 of 23/);
    await goto(a, 23, 0); await finish(a); assert.equal(await a.textContent('#resk'), 'The end');
    await a.context().close();
    console.log('desktop: audio, settings, remap, dialogue, movement, every set piece, pause, chapters, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.RC); assert.equal(await r.textContent('#playt'), 'Continue'); await r.click('#play'); await wait(r, () => !RC.busy && RC.game && RC.game.mode !== 'load'); };
    await r.click('#play'); await mode(r, 'say'); await nextLine(r); const l = await line(r); await r.waitForTimeout(100);
    await again(); assert.equal(await line(r), l, 'resumes on the same line');
    await goto(r, 1, 1, 1); await near(r); await r.waitForSelector('#prompt'); await r.keyboard.press('KeyE'); await wait(r, () => RC.game.score === 100);
    await r.click('#pauseb'); await r.click('#quit'); await screen(r, 'title'); assert.match(await r.textContent('#plays'), /Forty-one floors/);
    await ev(r, () => localStorage.removeItem('recursion.mark-v1')); // the shared save alone is enough
    await again(); await mode(r, 'explore');
    assert.deepEqual(await ev(r, () => [RC.game.score, RC.game.spots[0].done, RC.game.found.length]), [100, true, 1]);
    await r.click('#pauseb'); await r.click('#restart'); await mode(r, 'say'); assert.equal(await ev(r, () => RC.game.stepI), 0);
    await r.context().close();
    console.log('resume: same line, finished objectives, score, shared save, restart OK');
  }

  if (want('voice')) {
    const packs = new Set();
    const v = await open(desk, { offline: true, query: '?debug&q=min', manual: false, route: p => p.on('request', q => { const m = /assets\/voice\/(ch\d+)/.exec(q.url()); if (m) packs.add(m[1]); }) });
    const speaking = () => wait(v, () => RC.sound.speaking && RC.sound.ctx.currentTime - RC.sound.cur.t0 > 0.3);
    await v.click('#play'); await mode(v, 'say'); await speaking();
    assert.deepEqual([...packs], ['ch1'], 'only the chapter being played is fetched');
    assert.match(await v.textContent('#line'), /^November in Manhattan/); await wait(v, () => RC.sound.ducked);
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const held = await ev(v, () => RC.sound.cur.pos); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => RC.sound.cur.pos), held); assert.equal(await ev(v, () => RC.sound.speaking), false);
    await v.click('#resume'); await wait(v, h => RC.sound.speaking && RC.sound.ctx.currentTime - RC.sound.cur.t0 > h, held);
    await wait(v, () => RC.game.line?.t.startsWith('Detective Barry')); await speaking();
    await nextLine(v); await mode(v, 'explore'); await wait(v, () => !RC.sound.cur);
    await near(v); await v.waitForSelector('#prompt'); await v.keyboard.press('KeyE'); await speaking();
    await wait(v, () => RC.view.mouth && RC.view.speaking);
    await goto(v, 1, 1, 3); await speaking(); assert.equal(await ev(v, () => RC.sound.cur.line.w), 'ann');
    await goto(v, 1, 1, 2);
    await v.click('#pauseb'); await v.click('#psettings'); await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(RC.sound.vbox.gain.value - 0.6) < 0.02);
    await v.click('#o-subtitles'); await v.click('#close'); await v.click('#resume');
    await wait(v, () => document.getElementById('sub').classList.contains('mute'));
    await v.click('#pauseb'); await v.click('#psettings'); await v.fill('#o-voice', '0'); await v.click('#close'); await v.click('#resume');
    await wait(v, () => !RC.sound.cur && !document.getElementById('sub').classList.contains('mute'));
    assert.ok(await v.isVisible('#line'), 'text returns when voices are off');
    await v.context().close();
    const x = await open(desk, { offline: true, query: '?debug&q=min', manual: false, route: p => p.route(/assets\/voice\//, q => q.fulfill({ status: 404, body: '' })) });
    await x.click('#play'); await mode(x, 'say'); await wait(x, () => RC.sound.state === 'failed' && !RC.game.line?.t.startsWith('November'));
    await x.context().close();
    console.log('voice: per-chapter loading, auto advance, pause, skip, lip sync, settings, fallback OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#about'); await m.waitForSelector('#sheet');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('sheetb').scrollTop > 50); await m.waitForTimeout(1200); await m.tap('#close');
    await m.tap('#play'); await mode(m, 'say');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await nextLine(m, () => m.touchscreen.tap(195, 400));
    await touch('touchStart', await mid('#skip')); await mode(m, 'explore'); await touch('touchEnd');
    await m.waitForSelector('#touch');

    // stick, look and act at once
    const at = await pos(m), [sx, sy] = await mid('#stick'), act = await mid('#t-act', 1), yaw = await ev(m, () => RC.view.yaw);
    await touch('touchStart', [sx, sy]); await touch('touchMove', [sx, sy - 20]); await touch('touchMove', [sx, sy - 55]);
    await wait(m, () => RC.input.sy > 0.9 && RC.game.p.speed > 4);
    await touch('touchStart', [sx, sy - 55], act); await wait(m, () => RC.input.btn && RC.input.sy > 0.9);
    await touch('touchStart', [sx, sy - 55], act, [300, 400, 2]); await touch('touchMove', [sx, sy - 55], act, [270, 400, 2]); await touch('touchMove', [sx, sy - 55], act, [240, 400, 2]);
    await wait(m, y => RC.view.yaw > y + 0.1, yaw);
    await moved(m, at); await touch('touchEnd'); await wait(m, () => RC.input.sy === 0 && !RC.input.btn);
    await touch('touchStart', [sx, sy]); await touch('touchMove', [sx + 30, sy - 30]); await touch('touchCancel'); await wait(m, () => RC.input.sx === 0);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await near(m); await m.waitForSelector('#prompt'); await m.tap('#t-act'); await mode(m, 'say');

    await goto(m, 3, 0, 1); await m.tap('#echob'); await wait(m, () => RC.game.echo);
    await goto(m, 3, 1, 1); const r = await right(m); await m.waitForTimeout(600);
    await touch('touchStart', [195, 300]); for (let i = 1; i <= 6; i++) await touch('touchMove', [195 + (r ? 1 : -1) * i * 25, 300]); await touch('touchEnd');
    await wait(m, () => RC.game.stats.right === 1);
    await goto(m, 6, 1, 1); await touch('touchStart', [195, 300]); await wait(m, () => RC.game.eng.y > 0.6); await touch('touchEnd'); await wait(m, () => !RC.input.held);
    await goto(m, 9, 2, 0); await m.tap('#t-act'); await wait(m, () => RC.game.eng.boost > 0);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => RC.view.R.cw === 844);
    for (const id of ['#t-act', '#stick', '#pauseb']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await m.tap('#pauseb svg'); await screen(m, 'paused');
    await m.tap('#psettings'); await m.tap('#o-invert'); assert.equal(await ev(m, () => RC.prefs.invert), true);
    await m.tap('#close'); await m.tap('#resume'); await screen(m, 'play');
    await finish(m); await m.tap('#home'); await screen(m, 'title');

    // an offline case with Gwen
    await m.tap('#coop'); await wait(m, () => RC.kase?.K && !RC.busy && !RC.shared);
    await near(m); await m.waitForSelector('#prompt'); await m.tap('#t-act'); await wait(m, () => RC.kase.me.score > 0);
    await m.tap('#echob'); await wait(m, () => RC.kase.side === 1);
    await m.tap('#nameb'); const who = await ev(m, () => RC.kase.K.who); await m.tap(`#opts button:nth-child(${who + 1})`);
    await wait(m, () => RC.kase.K.st === 1 && RC.save.solved === 1);
    await m.context().close();
    console.log('touch: scrolling, taps, hold to skip, multi-touch, swipe, hold, landscape, offline case OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#play'); await wait(p1, () => RC.link.live && !RC.busy); await p2.click('#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("2 timelines live")'); await wait(p, () => [...RC.view.peers.values()].some(e => e.f)); }
    await ev(p2, () => RC.game.skipTalk()); await mode(p2, 'explore');
    await p2.keyboard.down('KeyW'); await wait(p1, () => [...RC.view.peers.values()][0].z < 5.5); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('#toast:has-text("Check this one")');
    for (let i = 1; i <= 4; i++) { await ev(p2, () => RC.link.charge(3)); await wait(p2, i => RC.link.world?.surges > 0 || RC.link.world?.link >= i * 3, i); }
    for (const p of [p1, p2]) await p.waitForSelector('#linkl:has-text("+50%")');

    for (const p of [p1, p2]) { await p.click('#pauseb'); await p.click('#quit'); await p.click('#coop'); await wait(p, () => RC.kase?.K && RC.shared && !RC.busy); }
    for (const p of [p1, p2]) await wait(p, () => !RC.kase.solo && RC.view.peers.size === 1 && document.querySelectorAll('#crew li').length === 2);
    assert.equal(await ev(p1, () => RC.kase.round), await ev(p2, () => RC.kase.round));
    assert.notEqual(await ev(p1, () => RC.kase.side), await ev(p2, () => RC.kase.side));
    const i = await ev(p1, () => RC.kase.K.ev.findIndex(e => e[2] >= 0));
    for (const p of [p1, p2]) { await ev(p, i => { const s = RC.kase.sites[i]; RC.kase.p.x = s.x; RC.kase.p.z = s.z; }, i); await p.waitForSelector('#prompt'); await p.keyboard.press('KeyE'); }
    for (const p of [p1, p2]) await wait(p, () => RC.kase.known.some(v => v >= 0));
    const who = await ev(p2, () => RC.kase.K.who);
    await p2.keyboard.press('KeyN'); await p2.click(`#opts button:nth-child(${(who + 1) % 4 + 1})`); await wait(p1, () => RC.kase.K.out > 0);
    await p1.keyboard.press('KeyN'); await p1.click(`#opts button:nth-child(${who + 1})`);
    for (const p of [p1, p2]) await wait(p, () => RC.kase.K.st === 1 && RC.save.solved === 1);
    await p2.context().close(); await wait(p1, () => RC.kase.solo);
    await p1.context().close();
    console.log('live: echoes, movement, signals, resonance, shared case OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug&voice=0', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => RC.view.R.tier === 'low' && RC.view.K && !RC.view.loading); await q.click('#close');
    await goto(q, 6, 0, 1);
    await q.click('#pauseb'); await q.click('#psettings'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => RC.view.R.tier === 'min' && RC.view.cv && !RC.busy);
    await q.click('#close'); await q.click('#resume'); await hold(q, 'KeyD', () => RC.game.eng.x > 1);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, out = [];
      await A.scene({ ch: 1, id: 'office', step: 'explore', hud: true }); A.skip(2); A.step(1 / 60); out.push(A.state(), A.cues().map(c => c.name));
      await A.scene({ ch: 9, id: 'chase', step: 'run', at: 3 }); A.skip(2); A.step(1 / 60, 0.5); out.push(A.state(), A.cues().map(c => c.name));
      await A.coop({ hud: true }); A.skip(1); A.step(); out.push(A.state());
      return out;
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one[2].kind, 'run'); assert.equal(one[4].mode, 'case');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => {
      const A = window.__TRAILER__; await A.scene({ ch: 1, line: 'I have FMS', hud: true });
      const l = await A.line(1, 'I have FMS'); A.skip(0.3); A.step(1 / 60);
      const pcm = atob(await A.audio({ sec: 1.5, rate: 22050, moods: [[0, 'noir']], cues: [{ t: 0.1, name: 'shift' }], voices: [{ t: 0, ch: 1, text: 'I have FMS' }] }));
      let loud = 0; for (let i = 1; i < pcm.length; i += 2) { const b = pcm.charCodeAt(i); if (b > 8 && b < 248) loud++; }
      return l.sec > 0.5 && l.who === 'ann' && A.view.speaking && loud > 100;
    }), 'trailer mixes voices');
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
