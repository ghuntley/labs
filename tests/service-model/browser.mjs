// Real keyboard, mouse and multi-touch input, voices, saves, two live profiles,
// offline play, edge-docked text on every screen size, Safari's engine and
// deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SERVICE_MODEL_URL ?? 'http://localhost:8766/games/service-model/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => !!window.SM?.demo); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id = '#play', how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => SM.game?.time > 0.2); };
const mode = (p, m) => p.waitForSelector(`#hud[data-mode=${m}]`, { state: 'attached' });
// Pass over cards and conversation until the valet is free to move.
const free = async p => {
  await ev(p, () => { const g = SM.game; for (let i = 0; i < 50 && g.locked; i++) { if (g.card) { g.card = null; g.complete(true); } else if (g.dlg) g.skipAll(); else break; } });
  await mode(p, 'free');
};
// Stand beside the current target.
const near = async p => {
  await ev(p, () => { const g = SM.game, t = g.S.tg.find(q => !q.done), [x, z] = g.G.free(t.x, t.z); g.place(g.p, [x, z, g.p.yaw]); });
  await p.waitForSelector('#prompt:not([hidden])', { state: 'attached' }); await p.waitForSelector('#t-use.live', { state: 'attached' });
};
const jump = async (p, ch, from = 0) => { await ev(p, ([ch, from]) => { SM.start(SM.CHAPTERS.findIndex(c => c.id === ch), from); }, [ch, from]); await wait(p, ch => SM.screen === 'play' && SM.game?.ch.id === ch && SM.game.time > 0.2, ch); };
const finish = p => ev(p, () => { const g = SM.game; g.dlg = g.ask = g.card = g.chore = null; g.add(500); g.si = g.ch.steps.length; g.S = null; g.finish(); });
const pos = p => ev(p, () => [SM.game.p.x, SM.game.p.z]);
const moved = (p, [x, z], d = 0.8) => wait(p, ([x, z, d]) => Math.hypot(SM.game.p.x - x, SM.game.p.z - z) > d, [x, z, d]);
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!SM.sound.ctx), false, 'no audio before a gesture');
    await a.click('#mode'); assert.equal(await a.getAttribute('#mode', 'aria-pressed'), 'false');
    await a.click('#settings');
    await a.fill('#set-shake', '0'); await a.fill('#set-voice', '0.8');
    await a.locator('#setbody .chip').nth(7).click(); await a.keyboard.press('KeyR');
    assert.equal(await ev(a, () => SM.prefs.keys.scan[0]), 'KeyR');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#credits'); await a.waitForSelector('#crbody h3'); await a.click('#dlg-credits [data-close]');

    await start(a);
    assert.equal(await ev(a, () => SM.view.opts.shake), 0);
    await wait(a, () => SM.sound.ctx?.state === 'running' && !!SM.sound.cur);
    await mode(a, 'cine'); await wait(a, () => SM.game.card?.t > 0.5); await a.keyboard.press('KeyE');
    // the narrator speaks, subtitled, and the story moves on by itself
    await mode(a, 'talk');
    await wait(a, () => !!SM.sound.line && SM.sound.line.dur > 1);
    assert.match(await a.textContent('#line'), /Charles activates/);
    assert.ok(await ev(a, () => SM.game.dlg.v > 1 && Math.abs(SM.sound.vol.voice - 0.8) < 0.01));
    await wait(a, () => SM.game.dlg?.i > 0 || !SM.game.dlg);
    await a.waitForSelector('#net:text("Household staff")');
    if (await ev(a, () => !!SM.game.dlg)) { await a.keyboard.press('KeyX'); await wait(a, () => !SM.game.dlg && !SM.sound.line); }
    await free(a);

    await wait(a, () => /\d+ m$/.test(document.querySelector('#goaldist')?.textContent || ''));
    let at = await pos(a);
    await a.keyboard.down('KeyW'); await moved(a, at, 1.2); await a.keyboard.up('KeyW');
    await wait(a, () => SM.game.p.speed < 0.2);
    at = await pos(a);
    await a.keyboard.down('KeyS'); await moved(a, at, 0.5); await a.keyboard.up('KeyS');
    const yaw = await ev(a, () => SM.view.cam.yaw);
    await a.mouse.move(640, 300); await a.mouse.down(); await a.mouse.move(760, 300, { steps: 6 }); await a.mouse.up();
    await wait(a, y => Math.abs(SM.view.cam.yaw - y) > 0.2, yaw);
    await a.keyboard.press('Space'); await wait(a, () => SM.game.p.dodgeN === 1);
    await a.keyboard.press('KeyR'); await wait(a, () => SM.game.p.scanT > 0);
    await a.keyboard.press('KeyG'); await wait(a, () => SM.game.p.gesture === 'bow');

    await near(a); await a.keyboard.press('KeyE');
    await wait(a, () => SM.game.stats.tasks === 1 && SM.game.score >= 100);
    await wait(a, () => +document.getElementById('score').textContent.replace(/,/g, '') >= 100);
    await free(a);
    // a record is read aloud and filed
    await ev(a, () => { const g = SM.game, r = g.records[0], [x, z] = g.G.free(r.x, r.z); g.place(g.p, [x, z, 0]); });
    await a.waitForSelector('#prompt[data-k=rec]:not([hidden])'); await a.click('#prompt');
    await a.waitForSelector('#recpanel:not([hidden])'); await wait(a, () => SM.sound.line?.kind === 'rec');
    await a.click('#recclose'); await wait(a, () => !SM.sound.line);

    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => SM.game.time); await a.waitForTimeout(400); assert.equal(await ev(a, () => SM.game.time), frozen);
    await a.click('#log2'); await a.waitForSelector('#dlg-log .rec button'); await a.click('#dlg-log [data-close]');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    const step = await ev(a, () => SM.game.si);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await start(a); assert.equal(await ev(a, () => SM.game.si), step);

    // careful work and questions
    await jump(a, 'c1', 5); await free(a); await near(a); await a.keyboard.press('KeyE'); await mode(a, 'chore');
    await wait(a, () => SM.game.chore.gap <= 0);
    await ev(a, () => { const C = SM.game.chore; C.c = 0.5; C.w = 1.2; C.pw = 1.2; });
    for (let i = 0; i < 2; i++) { await wait(a, () => !SM.game.chore || SM.game.chore.gap <= 0); await a.keyboard.press('KeyE'); await wait(a, i => !SM.game.chore || SM.game.chore.i > i, i); }
    await wait(a, () => SM.game.stats.perfect === 2);
    await jump(a, 'c1', 6);
    await ev(a, () => SM.game.skipAll()); await mode(a, 'ask'); await a.waitForTimeout(400);
    const [bad, good] = await ev(a, () => [SM.game.ask.opts.findIndex(o => !o.ok), SM.game.ask.opts.findIndex(o => o.ok)]);
    await a.click(`#opts [data-i="${bad}"]`); await wait(a, () => SM.game.stats.wrong === 1);
    await ev(a, () => SM.game.skipAll()); await mode(a, 'ask'); await a.waitForTimeout(400);
    await a.keyboard.press(`Digit${good + 1}`); await wait(a, () => SM.game.stats.right === 1);

    await finish(a); await screen(a, 'results');
    assert.match(await a.textContent('#rgrade'), /^[SABCD]$/);
    await a.click('#next'); await wait(a, () => SM.screen === 'play' && SM.game?.ch.id === 'c2');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#chapters'), /1\/36 chapters · 1 record ·/);
    await a.click('#archive'); await a.click('#logbody .rec button'); await wait(a, () => SM.sound.line?.kind === 'rec'); await a.click('#dlg-log [data-close]');
    await a.click('#chapters'); assert.equal(await a.locator('.ch:not(:disabled)').count(), 2);
    await a.click('#unlock'); assert.equal(await a.locator('.ch:not(:disabled)').count(), 36);
    await start(a, '.ch[data-ch="c4"]'); assert.equal(await ev(a, () => SM.game.ch.id), 'c4');
    await a.context().close();
    console.log('desktop: voices, settings, remap, keys, mouse, tasks, records, pause, resume, chores, answers, results, leaderboard, chapters OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 40 && b.height >= 40, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await start(m, '#play', 'tap');
    await mode(m, 'cine'); await wait(m, () => SM.game.card?.t > 0.5); await m.tap('#card');
    await mode(m, 'talk'); await wait(m, () => !!SM.sound.line);
    await m.tap('#t-use'); await wait(m, () => SM.game.dlg?.i !== 0);
    if (await m.isVisible('#skip')) await m.tap('#skip');
    await free(m);
    await wait(m, () => document.getElementById('net').textContent === 'Household staff');

    // walk with one thumb while dodging and scanning with the other
    const at = await pos(m), dodge = await mid('#t-dodge', 1), scan = await mid('#t-scan', 2);
    await touch('touchStart', [90, 640]); await touch('touchMove', [90, 620]); await touch('touchMove', [90, 590]);
    await moved(m, at, 0.4);
    await touch('touchStart', [90, 590], dodge); await touch('touchStart', [90, 590], dodge, scan);
    await wait(m, () => SM.game.p.dodgeN === 1 && SM.game.p.scanT > 0 && SM.input.stick.y > 0.5);
    await touch('touchEnd');
    await wait(m, () => SM.input.stick.id === null && !SM.input.btns.size && SM.game.p.speed < 0.2);
    await touch('touchStart', [90, 640]); await touch('touchMove', [130, 620]); await touch('touchCancel');
    await wait(m, () => SM.input.stick.x === 0 && !document.getElementById('stick').classList.contains('on'));
    const yaw = await ev(m, () => SM.view.cam.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(SM.view.cam.yaw - y) > 0.2, yaw);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await near(m); await m.tap('#t-use span'); await wait(m, () => SM.game.stats.tasks === 1);
    // closing the page mid-play loses nothing
    await free(m); const left = await ev(m, () => [SM.game.si, SM.game.p.x, SM.game.p.z, SM.game.score]);
    await m.reload(); await screen(m, 'title'); assert.match(await m.textContent('#play'), /Continue/);
    await start(m, '#play', 'tap');
    const back = await ev(m, () => [SM.game.si, SM.game.p.x, SM.game.p.z, SM.game.score, SM.game.stats.tasks]);
    assert.equal(back[0], left[0]); assert.ok(Math.hypot(back[1] - left[1], back[2] - left[2]) < 1); assert.equal(back[3], left[3]); assert.equal(back[4], 1);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#set-assist'); assert.equal(await ev(m, () => SM.prefs.assist), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await free(m);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => SM.view.cw === 844);
    for (const id of ['#t-use', '#t-dodge', '#t-scan', '#t-emote', '#pause', '#logbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await jump(m, 'c1', 6); await ev(m, () => SM.game.skipAll()); await mode(m, 'ask'); await m.waitForTimeout(400);
    const good = await ev(m, () => SM.game.ask.opts.findIndex(o => o.ok));
    await m.tap(`#opts [data-i="${good}"]`); await wait(m, () => SM.game.stats.right === 1);
    await finish(m); await screen(m, 'results');
    assert.ok(await m.isHidden('#touch'));
    await m.tap('#home'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, voices, walk+dodge+scan, cancel, look, use, autosave, settings, landscape, answers, offline OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1); await wait(p1, () => SM.rota.status === 'live'); await free(p1);
    await start(p2); await free(p2);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live rota · 2")');
    await wait(p1, () => SM.game.peers.size === 1);
    const x0 = await ev(p1, () => { const q = [...SM.game.peers.values()][0]; return [q.x, q.z]; });
    await p2.keyboard.down('KeyW'); await wait(p1, ([x, z]) => { const q = [...SM.game.peers.values()][0]; return Math.hypot(q.x - x, q.z - z) > 0.8; }, x0); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyG'); await wait(p1, () => [...SM.game.peers.values()][0].say === 'At your service');
    // assist a colleague
    await ev(p2, () => { SM.game.p.hp = 40; SM.game.p.hurtT = -1000; });
    await ev(p1, () => { const g = SM.game, q = [...g.peers.values()][0]; const [x, z] = g.G.free(q.x + 0.8, q.z); g.place(g.p, [x, z, Math.atan2(q.x - x, q.z - z)]); });
    await p1.waitForSelector('#prompt[data-k=help]:not([hidden])'); await p1.keyboard.press('KeyE');
    await wait(p2, () => SM.game.p.hp === 100 && SM.rota.w.aid === 15);
    // an odd job done by one rests for both
    await ev(p1, () => SM.game.emit('job', { i: 0, x: 0, y: 0, z: 0 }));
    await wait(p2, () => !SM.rota.jobReady(0));
    await wait(p2, () => document.getElementById('rotapct').textContent === 'Aid 27%');
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await p1.waitForSelector('#net:text("Live rota · alone")');
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live rota · 2")');
    await jump(p2, 'c3');
    await p1.click('#roster button'); await wait(p1, () => SM.screen === 'play' && SM.game?.ch.id === 'c3');
    await p2.context().close(); await p1.context().close();
    console.log('rota: shared district, movement, gestures, assistance, odd jobs, pause, rejoin, follow OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    // quality switching without a pinned level
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#set-quality', 'low');
    await wait(q, () => SM.view.R.qname === 'low' && !!SM.view.S && SM.view.g === SM.demo); await q.click('#dlg-settings [data-close]');
    await start(q); await q.waitForTimeout(1000);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('layout')) {
    // No words in the middle of the picture, on phones, tablets and desktops.
    const strays = p => ev(p, () => {
      const W = innerWidth, H = innerHeight, out = [], walk = document.createTreeWalker(document.getElementById('hud'), NodeFilter.SHOW_TEXT), r = document.createRange();
      for (let n; (n = walk.nextNode());) {
        if (!n.data.trim() || getComputedStyle(n.parentElement).visibility === 'hidden') continue;
        r.selectNodeContents(n);
        const clip = n.parentElement.closest('#opts')?.getBoundingClientRect();
        for (const q of r.getClientRects()) {
          if (!q.width || (clip && (q.bottom > clip.bottom + 1 || q.top < clip.top - 1))) continue;
          const id = n.parentElement.closest('[id]').id;
          if (q.right > W * 0.35 && q.left < W * 0.65 && q.bottom > H * 0.36 && q.top < H * 0.64) { out.push(`${id} in the middle: ${n.data.slice(0, 30)}`); break; }
          if (q.left < -1 || q.right > W + 1 || q.top < -1 || q.bottom > H + 1) { out.push(`${id} off screen: ${n.data.slice(0, 30)}`); break; }
        }
      }
      return out;
    });
    const sizes = [[1280, 720, false], [1024, 768, false], [390, 664, true], [360, 640, true], [750, 342, true], [667, 375, true], [820, 1180, true], [1180, 820, true]];
    for (const touch of [false, true]) {
      const mine = sizes.filter(s => s[2] === touch);
      const p = await open({ viewport: { width: mine[0][0], height: mine[0][1] }, hasTouch: touch, isMobile: touch }, { offline: true });
      for (const [w, h] of mine) {
        await p.setViewportSize({ width: w, height: h }); await wait(p, w => SM.view.cw === w, w);
        const check = async what => { await ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.waitForTimeout(450); assert.deepEqual(await strays(p), [], `${w}x${h} ${what}`); };
        await jump(p, 'c1'); await check('card');
        await ev(p, () => {
          const g = SM.game, all = SM.CHAPTERS.flatMap(c => c.steps.flatMap(s => s.say || [])).filter(l => l.text);
          window.LONG = all.reduce((a, b) => (b.text.length > a.text.length ? b : a)).text;
          g.card = null; g.complete(true); g.o.follow = false; g.dlg.list = [{ who: 'C', text: LONG }, { who: 'C', text: 'Indeed.' }]; g.dlg.i = -1; g.advance(); g.dlg.v = 60; g.dlg.dur = 60;
        });
        await check('dialogue');
        await free(p);
        await ev(p, () => { SM.hud.seen.clear(); SM.hud.teach('move'); SM.hud.toast('2 records detected nearby', 'note'); SM.hud.pts(150, 'Sound logic'); });
        await check('play');
        await ev(p, () => { const g = SM.game, t = g.S.tg[0], [x, z] = g.G.free(t.x, t.z); t.label = 'The ledger of travel arrangements'; g.place(g.p, [x, z, 0]); g.p.hp = 70; g.p.hurtT = 0; g.barks = [{ who: 'C', text: LONG, sp: g.speaker('C'), t: 60, dur: 60, v: 60 }]; });
        await check('remark and prompt');
        await ev(p, () => { const g = SM.game; g.barks = []; g.p.hp = 100; SM.hud.openRec(g.records.reduce((a, b) => (b.text.length > a.text.length ? b : a)), 60); SM.hud.announce('Chapter 1', g.ch.title); });
        await check('record');
        await ev(p, () => { SM.hud.closeRec(); SM.game.startChore({ x: 0, y: 0, z: 0, chore: 3, label: 'Lay out the clothes for the day' }, () => {}); });
        await check('chore');
        await ev(p, () => { const g = SM.game; g.endChore(); g.openAsk({ q: [{ who: 'C', text: LONG.slice(0, 120) }], opts: [{ text: 'Then I shall attend to Master as usual and await further word.' }, { text: 'File a query with the household.' }, { text: 'Disregard it.' }] }); });
        await check('question');
        await ev(p, () => SM.game.openOrder(SM.CHAPTERS.flatMap(c => c.steps).filter(s => s.t === 'order').reduce((a, b) => (b.items.join('').length > a.items.join('').length ? b : a))));
        await check('ordering');
        await ev(p, () => { const g = SM.game; g.ask = null; g.S.phase = 'main'; g.down = { t: 60, why: 'Your chassis took too much damage.' }; });
        await check('setback');
      }
      await p.context().close();
    }
    console.log(`layout: the middle of the screen stays clear in ${sizes.length} viewports OK`);
  }

  if (want('webkit')) {
    // iPhone and iPad in Safari's engine, when Playwright's WebKit is installed.
    let wk = null;
    try { wk = await webkit.launch(); } catch (e) { console.log('webkit: skipped, not installed'); }
    if (wk) try {
      for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), p = await ctx.newPage();
        p.setDefaultTimeout(90000); p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
        await p.goto(url + '?debug&q=min'); await screen(p, 'title');
        assert.equal(await ev(p, () => SM.input.device), 'touch');
        await start(p, '#play', 'tap');
        await mode(p, 'cine'); await wait(p, () => SM.game.card?.t > 0.5); await p.tap('#card');
        await mode(p, 'talk'); await wait(p, () => !!SM.sound.line);
        await p.tap('#sub'); await wait(p, () => SM.game.dlg?.i !== 0);
        await free(p);
        // walk with the stick while scanning
        const at = await pos(p);
        await ev(p, async () => {
          const fire = (el, type, x, y, id) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x, clientY: y }));
          const z = document.getElementById('stickzone'), s = document.getElementById('t-scan'), b = s.getBoundingClientRect(), x = 90, y = innerHeight - 90;
          fire(z, 'pointerdown', x, y, 11); fire(z, 'pointermove', x, y - 50, 11);
          fire(s, 'pointerdown', b.x + 20, b.y + 20, 12); fire(s, 'pointerup', b.x + 20, b.y + 20, 12);
          await new Promise(r => setTimeout(r, 700)); fire(z, 'pointerup', x, y - 50, 11);
        });
        await moved(p, at, 0.5); await wait(p, () => SM.game.p.scanT > 0);
        await ev(p, () => { const g = SM.game, t = g.S.tg.find(q => !q.done), [x, z] = g.G.free(t.x, t.z); g.place(g.p, [x, z, g.p.yaw]); });
        await p.waitForSelector('#t-use.live'); await p.tap('#t-use'); await wait(p, () => SM.game.stats.tasks === 1);
        await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#resume'); await screen(p, 'play');
        await jump(p, 'c1', 6); await ev(p, () => SM.game.skipAll()); await mode(p, 'ask'); await p.waitForTimeout(400);
        await p.tap(`#opts [data-i="${await ev(p, () => SM.game.ask.opts.findIndex(o => o.ok))}"]`); await wait(p, () => SM.game.stats.right === 1);
        await ctx.close();
        console.log(`webkit: ${name} voices, dialogue, walking, scanning, tasks, pause, answers OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('render')) {
    // The full renderer, indoors and out, on the phone tier and a desktop one.
    for (const q of ['low', 'medium']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      const warned = []; f.on('console', m => { if (m.type() === 'warning' && /relief|shader|link/.test(m.text())) warned.push(m.text()); });
      await f.reload(); await wait(f, () => !!window.__TRAILER__);
      for (const shot of ['morning', 'road']) {
        const r = await f.evaluate(async shot => {
          const A = window.__TRAILER__, R = A.view.R, gl = R.gl;
          await A.load(shot, { warm: 0.1 }); A.frame(1 / 60);
          const px = new Uint8Array(R.ow * R.oh * 4); gl.readPixels(0, 0, R.ow, R.oh, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let s = 0, s2 = 0; const n = px.length / 4;
          for (let i = 0; i < px.length; i += 4) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; s += l; s2 += l * l; }
          return { err: gl.getError(), relief: R.q.relief, ready: !!(R.set.hgt && R.faces && R.decals && R.wearT && R.rtAO && R.rtV), gi: !!R.rtAO?.tex2, mean: s / n, spread: Math.sqrt(s2 / n - (s / n) ** 2), rim: A.view.E.rimL?.[3] };
        }, shot);
        assert.deepEqual(warned, []);
        assert.equal(r.err, 0, `${q} ${shot}`); assert.ok(r.relief > 0 && r.ready && r.rim > 0, `${q} ${shot}: ${JSON.stringify(r)}`);
        assert.equal(r.gi, q !== 'low');
        assert.ok(r.mean > 15 && r.mean < 240 && r.spread > 10, `${q} ${shot}: ${JSON.stringify(r)}`);
      }
      await f.context().close();
    }
    console.log('render: relief, decals, occlusion and lit air on low and medium OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => !!window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.load(A.shots[0]);
      A.skip(1); A.frame(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), said: A.said().length };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 1) < 0.05); assert.equal(one.said, 1); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
