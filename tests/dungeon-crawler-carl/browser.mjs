// Real keyboard, mouse and multi-touch input, voiced dialogue, two live profiles,
// saves, leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
// ENGINE=webkit ONLY=mobile runs the phone and tablet checks in WebKit.
// ONLY=render draws every set with full effects.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.DCC_URL ?? 'http://localhost:8766/games/dungeon-crawler-carl/';
const only = process.env.ONLY, live = !!process.env.DCC_SMOKE; // smoke runs publish no scores
const webkit = process.env.ENGINE === 'webkit';
const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const mode = (p, m) => p.waitForSelector(`body[data-mode=${m}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => only ? only.split(',').includes(k) : webkit ? k === 'mobile' : k !== 'render';
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.DCC); }
  return p;
}
const playing = (p, ch) => wait(p, ch => DCC.screen === 'play' && DCC.game && (!ch || DCC.game.ch.n === ch) && +document.getElementById('hud').dataset.ch === DCC.game.ch.n, ch);
const hush = p => ev(p, () => { while (DCC.game.mode === 'talk') DCC.game.skipTalk(); });
async function go(p, ch, beat = 0, talk = false) {
  await ev(p, ([ch, beat]) => { DCC.launch(ch, { beat }); }, [ch, beat]); await playing(p, ch);
  await ev(p, () => { DCC.game.god = true; DCC.game.noFeats = true; });
  if (!talk) { await hush(p); await wait(p, () => document.body.dataset.mode === DCC.game.mode); }
}
const toTarget = p => ev(p, () => { const g = DCC.game, o = g.goalPoint(); g.place(o.x + 1, o.z); });
const lineAge = p => wait(p, () => DCC.scenes.line === DCC.game.line && DCC.scenes.t > 0.2);
const moved = (p, [x, z]) => wait(p, ([x, z]) => Math.hypot(DCC.game.p.x - x, DCC.game.p.z - z) > 0.8, [x, z]);
const pos = p => ev(p, () => [DCC.game.p.x, DCC.game.p.z]);
const finish = p => ev(p, () => { const g = DCC.game; g.queueL = []; g.line = null; g.score(100); g.endChapter(); });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!DCC.sound.ctx), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('[data-m=solo]'); await a.click('#play'); await playing(a, 1);
    assert.equal(await ev(a, () => DCC.view.opts.shake), 0); assert.equal(await ev(a, () => DCC.sound.vol.voice), 0.8);

    // voiced dialogue: the chapter pack loads, the line plays and moves on by itself
    await mode(a, 'talk');
    await ev(a, () => { const o = DCC.scenes.o, auto = o.auto; window.hold = true; o.auto = () => !window.hold && auto(); }); // hold lines while they are examined
    await wait(a, () => {
      const s = DCC.sound; if (s.ctx?.state !== 'running' || !s.packs['01']?.buf || !(s.voicePos > 0.3)) return false;
      window.clip = s.speaking.L; window.voiced = document.getElementById('talkbox').classList.contains('voiced'); window.peak = 0; window.meter = setInterval(() => { window.peak = Math.max(window.peak, s.level()); }, 20);
      return true;
    });
    assert.ok(await ev(a, () => window.voiced));
    assert.ok((await a.textContent('#talktext')).length > 20);
    // on a slow machine the line may be over before it is looked at, so play it again
    const again = at => ev(a, at => { const v = DCC.sound.speaking; if (v.src && !v.over) v.src.stop(); v.over = false; DCC.scenes.t = 0.2; DCC.scenes.after = 0; DCC.sound.start(v, Math.max(0, at < 0 ? v.d + at : at)); }, at);
    await again(0);
    await wait(a, () => window.peak > 0.02); await ev(a, () => clearInterval(window.meter));
    await again(-0.3);
    await ev(a, () => { window.first = DCC.game.line; window.hold = false; });
    await wait(a, () => { if (DCC.game.line === window.first) return false; window.hold = true; return true; });
    await ev(a, () => document.getElementById('auto').addEventListener('click', () => { window.hold = false; }, { capture: true, once: true }));
    await a.click('#auto'); assert.equal(await ev(a, () => DCC.prefs.auto), false);
    await lineAge(a); await ev(a, () => { window.second = DCC.game.line; });
    // browsers without Ogg Opus get the same audio from the bundled decoder
    const [nat, soft] = await ev(a, async () => { const s = DCC.sound, L = window.clip, was = s.soft, one = await s.decode(L); s.soft = true; s.clips.clear(); const two = await s.decode(L); s.soft = was; s.clips.clear(); return [one.duration, two.duration]; });
    assert.ok(Math.abs(nat - soft) < 0.1, `${nat} vs ${soft}`);
    await a.keyboard.press('Escape'); await screen(a, 'paused'); assert.ok(await ev(a, () => DCC.sound.paused));
    const frozen = await ev(a, () => DCC.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => DCC.game.time), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.keyboard.press('Space'); await wait(a, () => DCC.game.line !== window.second);
    await lineAge(a);
    await a.click('#skip'); await mode(a, 'play');

    const p0 = await pos(a);
    await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => DCC.view.cam.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(720, 300, { steps: 6 }); await a.mouse.up();
    await wait(a, y => Math.abs(DCC.view.cam.yaw - y) > 0.2, y0);
    await toTarget(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await mode(a, 'talk');
    await lineAge(a); await ev(a, () => { window.third = DCC.game.line; }); await a.click('#talkbox'); await wait(a, () => DCC.game.line !== window.third);

    await finish(a); await a.waitForSelector('#end:not([hidden])');
    await a.click('#next'); await playing(a, 2);

    // gear, a strike and a choice by number key
    await a.click('#btn-pause'); await a.click('#quit'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title'); await wait(a, () => window.DCC);
    assert.match(await a.textContent('#record'), /Chapter 2 of 48/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.click('#chapters'); assert.equal(await a.locator('.chs button').count(), 48);
    assert.ok(await a.isDisabled('#chlist [data-ch="6"]')); await a.check('#unlockall'); await a.click('#chlist [data-ch="6"]'); await playing(a, 6);
    await hush(a); await mode(a, 'play');
    await a.keyboard.press('Tab'); await mode(a, 'menu');
    for (const id of ['cloak', 'trollskin']) await a.click(`#menubody [data-k=${id}]`);
    await a.click('#menuclose'); await wait(a, () => DCC.game.mode !== 'menu');
    await hush(a); await wait(a, () => DCC.game.goal?.verb === 'heavy' && DCC.game.mode === 'play');
    await a.keyboard.press('KeyK'); await wait(a, () => DCC.game.goal.done || DCC.game.bi > 2);
    await hush(a); await mode(a, 'ask'); await wait(a, () => DCC.scenes.t0 > 0.3);
    await a.keyboard.press('Digit1'); await mode(a, 'talk');

    await go(a, 7, 3); await mode(a, 'boxes'); await wait(a, () => DCC.scenes.t0 > 0.3);
    await a.click('#openbox'); await a.waitForSelector('#boxloot li');
    if (await a.isVisible('#openall')) await a.click('#openall');
    while (await ev(a, () => DCC.game.boxesLeft > 0)) await a.click('#openbox');
    await a.click('#openbox'); await wait(a, () => DCC.game.mode !== 'boxes');

    // combat
    await go(a, 13, 4); await ev(a, () => { DCC.game.goal.engaged = true; }); await wait(a, () => DCC.game.foes().length > 0);
    await a.mouse.click(640, 360); await wait(a, () => DCC.game.p.lastSwing > 0);
    await wait(a, () => !DCC.game.p.mv); await a.keyboard.press('KeyF'); await wait(a, () => DCC.game.p.cds.stomp > 0);
    await wait(a, () => !DCC.game.p.mv); await a.keyboard.press('Space'); await wait(a, () => DCC.game.p.rollAt > 0);
    await ev(a, () => { DCC.game.p.hp = 20; }); await a.keyboard.press('KeyH'); await wait(a, () => DCC.game.p.cds.heal > 0);
    await a.keyboard.press('KeyT'); await wait(a, () => DCC.game.p.cds.taunt > 0);
    await a.click('#btn-menu'); await mode(a, 'menu'); await a.click('#menubody [data-k=str]'); assert.equal(await ev(a, () => DCC.game.s.pts.str), 1);
    for (const t of await a.$$eval('#tabs button', b => b.map(x => x.dataset.tab))) { await a.click(`#tabs [data-tab=${t}]`); assert.ok((await a.textContent('#menubody')).length > 10, t); }
    await a.keyboard.press('Tab'); await mode(a, 'play');
    await ev(a, () => DCC.game.fail('Test failure')); await a.waitForSelector('#dead:not([hidden])');
    await a.click('#retry'); await wait(a, () => DCC.game.mode === 'play' && DCC.game.s.deaths === 1);

    await go(a, 21, 1); await a.waitForSelector('#ridehud:not([hidden])');
    await a.keyboard.down('KeyD'); await wait(a, () => Math.abs(DCC.game.ride.x) > 1.5); await a.keyboard.up('KeyD');
    await a.keyboard.press('Space'); await wait(a, () => DCC.game.ride.heat > 0);
    await go(a, 40, 3); await wait(a, () => DCC.view.ride?.back); await wait(a, () => !DCC.view.ride.back);
    await a.mouse.click(640, 360); await wait(a, () => DCC.game.ride.bombs === 1);

    await go(a, 32, 6); await mode(a, 'craft');
    await ev(a, () => { const g = DCC.game, f = g.craftHit.bind(g); g.craftHit = () => { g.goal.pos = g.goal.zone; f(); }; });
    await a.click('#crafthit'); await wait(a, () => DCC.game.goal.n === 1);

    await go(a, 48); await finish(a); await a.waitForSelector('#end:not([hidden])');
    assert.equal(await a.textContent('#endtitle'), 'To be continued'); await a.click('#endquit'); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /Crawl complete/);
    await a.context().close();
    console.log('desktop: voices, settings, dialogue, pause, movement, look, interaction, saves, chapters, gear, choice, loot, combat, retry, riding, crafting, ending OK');
  }

  if (want('save')) {
    for (const offline of [false, true]) {
      const a = await open(small, { offline });
      if (!offline) await a.waitForSelector('#labs-open');
      await a.click('[data-m=solo]');
      await a.click('#chapters'); await a.check('#unlockall'); await a.click('#chlist [data-ch="13"]'); await playing(a, 13);
      // walk forward a few steps with the real controls
      for (let i = 0; i < 40 && await ev(a, () => DCC.game.bi < 2 || DCC.game.mode !== 'play'); i++) {
        const m = await ev(a, () => DCC.game.mode);
        if (m === 'talk') { await lineAge(a); await a.click('#skip'); }
        else if (m === 'play') { await a.keyboard.press('Escape'); await a.click('#skipstep'); }
        else if (m === 'ask') { await wait(a, () => DCC.scenes.t0 > 0.3); await a.click('#choices button'); }
        else await ev(a, () => { const g = DCC.game; if (g.mode === 'boxes') g.closeBoxes(); else g.finishGoal(); });
        await a.waitForTimeout(100);
      }
      await mode(a, 'play');
      await a.click('#btn-menu'); await mode(a, 'menu'); await a.click('#menubody [data-k=dex]'); await a.click('#menuclose'); await mode(a, 'play');
      const before = await ev(a, () => ({ bi: DCC.game.bi, kind: DCC.game.goal.kind, set: DCC.game.set, gold: Math.floor(DCC.game.snap.s.gold) }));
      assert.ok(before.bi >= 2);
      await wait(a, bi => document.body.dataset.saved === `13.${bi}`, before.bi);
      await a.waitForTimeout(500);
      // closing the tab mid-fight loses nothing
      await a.reload(); await screen(a, 'title'); await wait(a, () => window.DCC);
      assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#playsub'), /Chapter 13 .*%/);
      await a.click('#play'); await playing(a, 13); await mode(a, 'play');
      assert.deepEqual(await ev(a, () => ({ bi: DCC.game.bi, kind: DCC.game.goal.kind, set: DCC.game.set, gold: Math.floor(DCC.game.snap.s.gold) })), before);
      assert.equal(await ev(a, () => DCC.game.s.pts.dex), 1);
      await a.click('#btn-pause'); assert.match(await a.textContent('#pausenote'), /saves automatically/);
      await a.click('#restart'); await wait(a, () => DCC.screen === 'play' && DCC.game.bi === 0 && document.body.dataset.saved === '13.0');
      await a.context().close();
    }
    console.log('save: mid-chapter autosave and resume, online and offline OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43 && b.height >= 43, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 1); await mode(m, 'talk');
    await lineAge(m); await ev(m, () => { window.first = DCC.game.line; });
    await m.tap('#talkbox'); await wait(m, () => DCC.game.line !== window.first);
    await lineAge(m); await ev(m, () => { window.first = DCC.game.line; });
    await touch('touchStart', [300, 300]); await touch('touchEnd'); await wait(m, () => DCC.game.line !== window.first);
    await m.tap('#skip'); await mode(m, 'play');
    await toTarget(m); await m.waitForSelector('#prompt:not([hidden])'); await m.tap('#prompt'); await mode(m, 'talk');

    await go(m, 13, 4); await wait(m, () => /Offline/.test(document.getElementById('net').textContent));
    await ev(m, () => { const q = DCC.game.goal; q.engaged = true; q.spawnT = 1e9; q.queue = ['rat']; });
    await m.waitForSelector('#t-light');
    const fist = await mid('#t-light', 1);
    await touch('touchStart', [80, 600]); await touch('touchMove', [80, 580]); await touch('touchMove', [80, 550]);
    await wait(m, () => DCC.game.p.speed > 1);
    await touch('touchStart', [80, 550], fist);
    await wait(m, () => DCC.game.p.lastSwing > 0 && DCC.input.stick.y !== 0 && DCC.input.held.has('light'));
    await touch('touchEnd'); await wait(m, () => DCC.input.stick.y === 0 && !DCC.input.held.size);
    await wait(m, () => !DCC.game.p.mv);
    await touch('touchStart', await mid('#t-roll')); await touch('touchEnd'); await wait(m, () => DCC.game.p.rollAt > 0);
    await touch('touchStart', [80, 600]); await touch('touchMove', [110, 560]); await touch('touchCancel');
    await wait(m, () => DCC.input.stick.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await wait(m, () => !DCC.game.p.mv);
    for (let i = 0; i < 4 && !(await m.$('#hotbar [data-act=taunt]')); i++) { await touch('touchStart', await mid('#hotbar [data-act=more]')); await touch('touchEnd'); await m.waitForTimeout(100); }
    await touch('touchStart', await mid('#hotbar [data-act=taunt]')); await touch('touchEnd'); await wait(m, () => DCC.game.p.cds.taunt > 0);

    const y0 = await ev(m, () => DCC.view.cam.yaw);
    await touch('touchStart', [330, 380]); for (let x = 320; x > 220; x -= 15) await touch('touchMove', [x, 380]); await touch('touchEnd');
    await wait(m, y => Math.abs(DCC.view.cam.yaw - y) > 0.2, y0);

    await m.tap('#btn-menu'); await mode(m, 'menu'); await m.tap('#tabs [data-tab=codex]');
    await touch('touchStart', [195, 600]); for (let y = 590; y > 300; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('menubody').scrollTop > 50);
    await m.tap('#menuclose'); await mode(m, 'play');

    await m.tap('#btn-pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-subs'); assert.equal(await ev(m, () => DCC.prefs.subs), false);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => DCC.stage.w === 844);
    for (const id of ['#t-light', '#t-heavy', '#t-stomp', '#t-roll', '#btn-pause', '#btn-menu', '#hotbar button:first-child']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#btn-pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('#unlockall'); await m.tap('#chlist [data-ch="13"]'); await playing(m, 13);
    await go(m, 13, 3); await mode(m, 'ask'); await wait(m, () => DCC.scenes.t0 > 0.3);
    await m.tap('#choices button >> nth=0'); await mode(m, 'talk');
    await go(m, 40, 3); await m.waitForSelector('#t-light[aria-label="Drop bomb"]');
    await touch('touchStart', await mid('#t-light')); await touch('touchEnd'); await wait(m, () => DCC.game.ride.bombs === 1);
    await m.context().close();
    console.log('touch: scrolling, dialogue, prompt, move+punch, dodge, cancel, hotbar, look, menu, settings, landscape, chapters, offline OK');
  }

  if (want('mobile')) {
    for (const [width, height] of [[390, 844], [844, 390], [820, 1180]]) {
      const m = await open({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, { offline: true });
      assert.ok(await ev(m, () => document.body.classList.contains('touch')));
      await m.tap('#settings'); await m.tap('#o-hints'); await m.tap('#dlg-settings [data-close]');
      await m.tap('#play'); await playing(m, 1); await mode(m, 'talk');
      await wait(m, () => DCC.sound.ctx?.state === 'running' && DCC.sound.voicePos > 0.2);
      await lineAge(m); await ev(m, () => { window.first = DCC.game.line; });
      await m.tap('#talkbox'); await wait(m, () => DCC.game.line !== window.first);
      await m.tap('#skip'); await mode(m, 'play');
      // drag on the left half to walk
      const p0 = await pos(m), sx = width * 0.2, sy = height * 0.7;
      const ptr = (type, x, y, id = 7) => ev(m, ([type, x, y, id]) => document.getElementById('surface').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 7, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, x, y, id]);
      await ptr('pointerdown', sx, sy); await ptr('pointermove', sx, sy - 50); await moved(m, p0); await ptr('pointerup', sx, sy - 50);
      await toTarget(m); await m.waitForSelector('#prompt:not([hidden])'); await m.tap('#prompt'); await mode(m, 'talk');
      await go(m, 13, 4); await ev(m, () => { const q = DCC.game.goal; q.engaged = true; q.spawnT = 1e9; q.queue = ['rat']; });
      await m.tap('#t-light'); await wait(m, () => DCC.game.p.lastSwing > 0);
      await wait(m, () => !DCC.game.p.mv); await m.tap('#t-roll'); await wait(m, () => DCC.game.p.rollAt > 0);
      await m.tap('#btn-menu'); await mode(m, 'menu'); await m.tap('#menubody [data-k=str]'); await m.tap('#menuclose'); await mode(m, 'play');
      await go(m, 13, 3); await mode(m, 'ask'); await wait(m, () => DCC.scenes.t0 > 0.3); await m.tap('#choices button >> nth=0'); await mode(m, 'talk');
      await go(m, 7, 3); await mode(m, 'boxes'); await wait(m, () => DCC.scenes.t0 > 0.3); await m.tap('#openbox'); await m.waitForSelector('#boxloot li');
      await go(m, 32, 6); await mode(m, 'craft');
      await ev(m, () => { const g = DCC.game, f = g.craftHit.bind(g); g.craftHit = () => { g.goal.pos = g.goal.zone; f(); }; });
      await m.tap('#crafthit'); await wait(m, () => DCC.game.goal.n === 1);
      await m.tap('#btn-pause'); await screen(m, 'paused'); await m.tap('#quit'); await screen(m, 'title');
      assert.equal(await m.textContent('#playlabel'), 'Continue');
      await m.context().close();
    }
    console.log(`mobile (${webkit ? 'webkit' : 'chromium'}): phone upright and sideways, tablet OK`);
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 13, 0); await wait(p1, () => DCC.link.status === 'live');
    await go(p2, 13, 0);
    for (const p of [p1, p2]) await wait(p, () => DCC.coop.humans >= 1 && [...DCC.coop.peers.values()].some(q => !q.ai && q.body?.same));
    await p1.waitForSelector('#roster li.human');
    const x = await ev(p2, () => { const g = DCC.game; g.place(g.p.x + 3, g.p.z + 3); return g.p.z; });
    await wait(p1, z => [...DCC.coop.peers.values()].some(q => Math.abs(q.z - z) < 0.3), x);
    const pots = await ev(p1, () => DCC.S.count(DCC.game.s, 'potion'));
    await ev(p2, () => { DCC.coop.giftAt = -99; }); await wait(p2, () => !document.getElementById('btn-gift').disabled);
    await p2.click('#btn-gift'); await wait(p1, n => DCC.S.count(DCC.game.s, 'potion') > n, pots);
    await ev(p2, () => { DCC.game.hypeGain = (DCC.game.hypeGain || 0) + 30; });
    await wait(p1, () => DCC.coop.w.hype > 0 || DCC.coop.w.rounds > 0);
    await ev(p1, () => { const g = DCC.game; g.spawnFoe('llama', g.p.x + 4, g.p.z + 4, { hpK: 20 }); const f = DCC.coop.assist.bind(DCC.coop); DCC.coop.assist = (...a) => { window.aided = true; f(...a); }; });
    await ev(p2, () => { DCC.game.dealt += 60; }); await wait(p1, () => window.aided);
    await p2.click('#btn-pause'); await p2.click('#quit'); await screen(p2, 'title');
    if (!live) await wait(p1, () => DCC.coop.humans === 0);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, gifts, shared hype, assist and leaving OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    // automatic quality that has given up a preset takes effect with the next set
    await go(q, 8, 1); await ev(q, () => { DCC.ease('min'); DCC.game.loadSet(DCC.game.set, DCC.game.lay); });
    await wait(q, () => DCC.stage.qname === 'min' && DCC.view.L === DCC.game.L && DCC.hud.view === DCC.view);
    await q.reload(); await screen(q, 'title'); await wait(q, () => window.DCC);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => DCC.stage.qname === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 8, 1); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ ch: 13, beat: 4, seed: 4, skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name || c.voice || c.text) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 1.5); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // every set, with the full lighting and post-processing that phones and desktops get
    for (const q of (process.env.QUALITIES || 'medium,high').split(',')) {
      const f = await open({ viewport: { width: 480, height: 270 } }, { query: `?trailer=1&q=${q}` });
      await wait(f, () => window.__TRAILER__);
      const dark = await f.evaluate(async () => {
        const A = window.__TRAILER__, seen = new Set(), dark = [], c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d', { willReadFrequently: true });
        for (const ch of A.CHAPTERS) {
          let key = ch.set + ch.lay;
          for (const [i, b] of ch.beats.entries()) {
            for (const k of [...(b.start || []), ...(b.pre || [])]) if (k[0] === 'set') key = k[1] + (k[2]?.lay || 'room');
            const tag = b.t === 'ride' ? key + 'ride' + i : key;
            if (!seen.has(tag)) {
              seen.add(tag); await A.setup({ ch: ch.n, beat: i, warm: 0.1, until: g => g.mode !== 'play' || g.goal }); A.skip(0.3); A.step();
              x.drawImage(A.stage.canvas, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let sum = 0; for (let j = 0; j < d.length; j += 4) sum += d[j] + d[j + 1] + d[j + 2];
              if (sum / (d.length / 4) / 3 < 6) dark.push(`${ch.n}.${i} ${tag}`);
            }
            for (const k of b.post || []) if (k[0] === 'set') key = k[1] + (k[2]?.lay || 'room');
          }
        }
        return dark;
      });
      assert.deepEqual(dark, [], `${q}: black frames`);
      await f.context().close();
    }
    console.log('render: every set draws at full quality OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
