// Real keyboard, mouse and multi-touch input, voices, set pieces, resuming,
// the layout on phones, tablets and desktops, WebKit, two live profiles,
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HOL_URL ?? 'http://localhost:8766/games/house-of-leaves/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min', mute = false, on = browser } = {}) {
  const ctx = await on.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  if (mute) await p.route(/\/assets\/v\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.HOL); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const playing = (p, key) => wait(p, key => HOL.screen === 'play' && HOL.sim.t > 0.2 && (!key || HOL.sim.scene.key === key), key);
const start = async (p, id, how = 'click') => { await p[how](id); await playing(p); };
const go = async (p, c, k, key) => { await ev(p, ([c, k]) => HOL.begin(false, c, k), [c, k]); await playing(p, key); };
const want = k => !only || only.split(',').includes(k);
const closeDlg = async (p, id, how = 'click') => { await p[how](`#${id} [data-close]`); await wait(p, () => !document.querySelector('dialog[open]')); };
const finish = p => ev(p, () => HOL.sim.remoteStep(99));
// jump to an objective, 'key/step', and stand beside it
const stage = async (p, at, dx = 0, dz = 0) => {
  const [key, i] = at.split('/');
  await ev(p, key => { const s = HOL.CHAPTERS.flatMap(c => c.scenes).find(s => s.key === key); HOL.begin(false, s.ch, s.k); }, key);
  await playing(p, key);
  await ev(p, ([i, dx, dz]) => { const g = HOL.sim; g.o.god = true; g.o.pace = false; if (i) g.remoteStep(i - 1); g.queue.length = 0; g.skipLine(); const t = g.target(); g.place(t.x + dx, t.z + dz); }, [+i, dx, dz]);
};
const piece = (p, k) => wait(p, k => document.getElementById('hud').dataset.piece === k, k);
// text that strays into the middle of the view or off the screen
const stray = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, bad = [], hud = document.getElementById('hud'), walk = document.createTreeWalker(document.getElementById('dock'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode, host = t.parentElement; if (!t.textContent.trim()) continue;
    if ((host.closest('#tl,#bl') && /staged|aiming/.test(hud.className)) || (host.closest('#lc') && /aiming/.test(hud.className))) continue;
    const r = document.createRange(); r.selectNodeContents(t); const q = r.getBoundingClientRect(); if (!q.width) continue;
    const what = `${host.closest('[id]').id}: ${t.textContent.slice(0, 24)}`;
    if (q.right > W * 0.3 && q.left < W * 0.7 && q.bottom > H * 0.33 && q.top < H * 0.67) bad.push('middle ' + what);
    if (q.right > W + 1 || q.left < -1 || q.bottom > H + 1 || q.top < -1) bad.push('offscreen ' + what);
  }
  return bad;
});

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!HOL.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.6'); await a.uncheck('#o-lock');
    await a.click('#k-flare'); await a.keyboard.press('KeyB');
    assert.match(await a.textContent('#k-flare'), /B/);
    await closeDlg(a, 'dlg-settings');

    await start(a, '#solo');
    assert.equal(await a.textContent('#net'), 'ALONE');
    assert.equal(await ev(a, () => HOL.view.opts.shake), 0);
    // the first line is spoken, with its subtitle, and the score ducks under it
    await wait(a, () => HOL.voices.cur?.src && HOL.voices.pos() > 0.3);
    assert.equal(await a.getAttribute('#hud', 'data-voice'), 'Johnny');
    assert.match(await a.textContent('#line'), /nightmares/);
    assert.ok(await ev(a, () => HOL.sound.talk && Math.abs(HOL.sound.vox.gain.value - 0.69) < 0.01));
    assert.ok(await ev(a, () => Math.abs(HOL.voices.cur.buf.duration - HOL.sim.line.secs) < 0.2));
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => [HOL.sim.t, HOL.voices.kept.at]); assert.equal(await ev(a, () => HOL.voices.cur), null);
    await a.waitForTimeout(400); assert.equal(await ev(a, () => HOL.sim.t), frozen[0]);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await wait(a, at => HOL.voices.cur?.src && HOL.voices.pos() > at, frozen[1]);
    await ev(a, () => { window.first = HOL.voices.cur; });
    await a.keyboard.press('KeyE'); await wait(a, () => HOL.voices.cur && HOL.voices.cur !== window.first && HOL.voices.cur.src);

    await a.keyboard.down('KeyW'); await wait(a, () => HOL.sim.p.speed > 3); await a.keyboard.up('KeyW');
    const yaw = await ev(a, () => HOL.view.cam.yaw);
    await a.mouse.move(640, 300); await a.mouse.down(); await a.mouse.move(800, 300, { steps: 8 }); await a.mouse.up();
    await wait(a, y => Math.abs(HOL.view.cam.yaw - y) > 0.2, yaw);
    await a.mouse.click(640, 300); await wait(a, () => HOL.sim.p.comboT < 5);
    await a.keyboard.press('Space'); await wait(a, () => HOL.sim.p.dodgeCd > 0);
    await wait(a, () => HOL.sim.p.st === 'move');
    await a.keyboard.press('KeyQ'); await wait(a, () => HOL.sim.p.charge < 70);
    await wait(a, () => HOL.sim.p.st === 'move');
    await a.keyboard.press('KeyR'); await wait(a, () => HOL.sim.p.callCd > 0);
    await wait(a, () => HOL.sim.p.st === 'move');
    await a.keyboard.press('KeyB'); await wait(a, () => HOL.sim.flares.length === 1);

    // walk up to the first objective for real, then read a page
    await ev(a, () => { const g = HOL.sim, o = g.objs.find(o => o.kind === 'page'); g.queue.length = 0; g.skipLine(); g.place(o.x + 0.5, o.z); });
    await wait(a, () => HOL.sim.focus?.kind === 'page'); await a.waitForSelector('#prompt:visible');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#pagecard:visible');
    await wait(a, () => HOL.sim.line?.note && HOL.voices.cur?.src);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]');
    await a.click('.entry .hear'); await wait(a, () => HOL.voices.cur?.src && !HOL.voices.cur.line);
    assert.equal(await a.getAttribute('.entry .hear', 'aria-pressed'), 'true');
    await closeDlg(a, 'dlg-journal'); await screen(a, 'play');
    await wait(a, () => HOL.voices.cur?.line?.note && HOL.voices.cur.src);

    await ev(a, () => HOL.setPilot(true, { skip: true })); await wait(a, () => HOL.sim.si >= 1); await ev(a, () => HOL.setPilot(false));
    await finish(a); await a.click('#skip'); await playing(a, '0.1');
    // a choice, asked aloud
    await ev(a, () => { const g = HOL.sim; g.remoteStep(4); g.queue.length = 0; g.skipLine(); g.useObj(g.step.obj); });
    await a.waitForSelector('#choice:visible'); await wait(a, () => HOL.sim.line?.ask && HOL.voices.cur?.src);
    await a.click('#choiceopts button'); await wait(a, () => !HOL.sim.choice && HOL.sim.line && !HOL.sim.line.ask);
    await a.click('#skip'); await playing(a, '0.2');
    await finish(a); await a.click('#skip'); await screen(a, 'results');
    assert.ok(+(await a.getAttribute('#results', 'data-score')) > 500);
    assert.equal(await ev(a, () => HOL.voices.cur), null);
    await a.click('.perk'); assert.ok(await ev(a, () => HOL.data.perks.length > 0));
    await a.waitForTimeout(600); await a.click('#next'); await playing(a, 'I.0');
    await wait(a, () => HOL.voices.cur?.ch === 1 && HOL.voices.cur.src);
    await a.keyboard.press('KeyM'); await wait(a, () => !HOL.voices.cur && !HOL.voices.on);
    await a.keyboard.press('KeyM');
    await ev(a, () => { HOL.sim.complete(HOL.sim.step); HOL.sim.complete(HOL.sim.step); });
    await a.keyboard.press('Escape'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    await wait(a, () => document.getElementById('playlbl').textContent === 'Continue');
    assert.match(await a.textContent('#contentsub'), /1 of 30 chapters · 1\//);
    assert.equal(await ev(a, () => HOL.prefs.voice), 0.6);
    // the exact objective survives a reload
    await start(a, '#solo'); await playing(a, 'I.0'); assert.equal(await ev(a, () => HOL.sim.si), 2); assert.ok(await ev(a, () => HOL.sim.resumed && HOL.run.score >= 200));
    await a.keyboard.press('Escape'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#contents'); assert.equal(await a.locator('.tocrow').count(), 30); await a.waitForSelector('#tocresume');
    await a.click('.tocrow[data-c="20"]'); await a.click('.scenes [data-k="2"]'); await playing(a, 'XX.2');
    await wait(a, () => HOL.voices.cur?.ch === 20 && HOL.voices.cur.src);
    await a.context().close();
    console.log('desktop: voices, settings, remap, keys, mouse, pages, journal, choice, results, leaderboard, persistence, resuming, contents OK');
  }

  if (want('pieces')) {
    const a = await open({ viewport: { width: 960, height: 540 } }, { offline: true, mute: true });
    await ev(a, () => { HOL.prefs.lock = false; });
    // measure
    await stage(a, '0.2/1'); await a.waitForSelector('#prompt:visible'); await a.keyboard.press('KeyE'); await piece(a, 'measure');
    await ev(a, () => { const g = HOL.sim, s = g.step; g.place((s.obj.x + s.pos.x) / 2, (s.obj.z + s.pos.z) / 2); });
    await wait(a, () => /^[1-9]\d* ft/.test(document.getElementById('gval').textContent));
    await ev(a, () => HOL.sim.place(HOL.sim.step.pos.x, HOL.sim.step.pos.z)); await wait(a, () => HOL.sim.si === 2);
    // rhythm
    await ev(a, () => { const g = HOL.sim; g.queue.length = 0; g.place(g.step.obj.x + 0.8, g.step.obj.z); });
    await wait(a, () => HOL.sim.focus?.kind === 'work'); await a.keyboard.press('KeyE'); await piece(a, 'rhythm');
    for (let i = 0; i < 40 && await ev(a, () => HOL.sim.si === 2); i++) { await a.keyboard.press('KeyE'); await a.waitForTimeout(420); }
    assert.equal(await ev(a, () => HOL.sim.si), 3);
    // conversation
    await stage(a, '0.0/3'); await piece(a, 'talk'); await a.waitForSelector('#line:visible');
    for (let i = 0; i < 60 && await ev(a, () => !!HOL.sim.staged); i++) { await a.keyboard.press('KeyE'); await a.waitForTimeout(250); }
    assert.ok(await ev(a, () => HOL.sim.ending));
    // photograph
    await stage(a, 'I.0/0', 0, 1); await wait(a, () => HOL.sim.focus?.frame); await a.keyboard.press('KeyE'); await a.waitForSelector('#finder:visible');
    await wait(a, () => HOL.sim.si === 1);
    // search by ear
    await stage(a, 'I.1/2', 0, 0); await ev(a, () => { const g = HOL.sim, o = g.target(), q = g.L.path.find(q => Math.hypot(q.x - o.x, q.z - o.z) > 10); g.place(q.x, q.z); });
    await a.waitForSelector('#gauge.seek'); await a.keyboard.press('KeyR'); await wait(a, () => HOL.sim.target().seen > HOL.sim.t);
    // carry
    await stage(a, 'II.0/1'); await wait(a, () => HOL.sim.focus?.kind === 'load'); await a.keyboard.press('KeyE'); await piece(a, 'carry');
    await ev(a, () => HOL.sim.place(HOL.sim.step.pos.x, HOL.sim.step.pos.z)); await wait(a, () => !HOL.sim.p.carry && HOL.sim.si === 2);
    // hide
    await stage(a, 'XIII.1/2'); await ev(a, () => { const g = HOL.sim; g.place(g.step.home.x, g.step.home.z); }); await a.waitForSelector('#gauge.watch');
    // a great foe
    await stage(a, 'IX.1/2'); await ev(a, () => { const g = HOL.sim; if (g.step.wave < 0) g.wave(g.step); }); await a.waitForSelector('#boss:visible');
    // much left to say: the way on waits
    await stage(a, '0.1/1'); await ev(a, () => { const g = HOL.sim; g.o.pace = true; g.say(['One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.']); g.complete(g.step); });
    await piece(a, 'listen'); assert.equal(await a.textContent('#goaltext'), 'Listen');
    for (let i = 0; i < 12 && await ev(a, () => HOL.sim.listening); i++) { await a.keyboard.press('KeyE'); await a.waitForTimeout(150); }
    assert.equal(await ev(a, () => HOL.sim.step?.i), 2);
    await a.context().close();
    console.log('set pieces: measure, rhythm, conversation, photograph, search, carry, hide, boss, listening OK');
  }

  if (want('layout')) {
    const sizes = [[1280, 720, 0], [390, 844, 1], [844, 390, 1], [360, 640, 1], [820, 1180, 1], [1180, 820, 1], [1280, 720, 0, 1.3], [390, 844, 1, 1.3]];
    for (const [width, height, touch, text = 1] of sizes) {
      const p = await open({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }, { query: '?trailer=1&q=min' });
      await wait(p, () => window.__TRAILER__); await ev(p, k => document.documentElement.style.setProperty('--u', k), text);
      for (const st of ['play', 'boss', 'work', 'measure', 'choice', 'card', 'talk', 'aim', 'down', 'listen']) {
        await ev(p, async ([st, touch]) => {
          const A = window.__TRAILER__, h = A.hud;
          document.body.classList.toggle('touch', touch); document.getElementById('touch').hidden = !touch; document.body.classList.remove('choosing');
          const [scene, step] = { play: ['0.1', 0], boss: ['IX.1', 2], work: ['XII.0', 1], measure: ['IV.1', 1], choice: ['XI.0', 4], card: ['0.0', 0], talk: ['I.0', 6], aim: ['II.0', 0], down: ['0.1', 0], listen: ['0.1', 0] }[st];
          await A.setup({ scene, step, hud: true, idle: true, lines: true, warm: 0.1 });
          const g = A.sim, s = g.step; g.queue.length = 0; g.line = null;
          const long = 'Karen: {warm: x} I waited a long time for this. A house, a garden, all of us in one place. Is that really so much to ask? Just promise me you will stay this time.';
          const page = g.objs.find(o => o.kind === 'page');
          if (st === 'play') { h.banner('XVIII · Ash Tree Lane', 'The Five and a Half Minute Hallway', 'Continuing as Johnny'); document.getElementById('goaltext').textContent = 'Drill and run fishing line through the walls'; h.dirty = true; h.hint('x', 'Press <kbd>E</kbd> to interact with the things around you.', 9, true); h.toast('Flare found'); h.opts.captions = true; h.caption('A low growl, far off'); g.say([long, long, long, long]); g.place(page.x, page.z); }
          if (st === 'boss') { g.place(s.pos.x, s.pos.z + 3); g.wave(s); h.hint('x', 'Press <kbd>J</kbd> to strike. <kbd>Space</kbd> dodges through red warnings.', 9, true); h.toast('Perfect dodge'); h.toast('The expedition\'s beacon flares. Everyone is restored and strengthened.'); g.say([long]); }
          if (st === 'work') { g.place(s.obj.x + 1, s.obj.z + 1); g.useObj(s.obj); s.got = 2; g.say([long]); }
          if (st === 'measure') { g.place(s.obj.x, s.obj.z); g.useObj(s.obj); g.place((s.obj.x + s.pos.x) / 2, (s.obj.z + s.pos.z) / 2); }
          if (st === 'choice') { g.place(s.obj.x, s.obj.z); g.useObj(s.obj); }
          if (st === 'card') g.useObj(page);
          if (st === 'talk') g.place(s.pos.x, s.pos.z + 2);
          if (st === 'aim') g.useObj(s.objs[0]);
          if (st === 'down') { g.o.god = false; g.hurt(999, null); }
          if (st === 'listen') { g.o.pace = true; g.say([long, long, long, long, long, long]); g.complete(s); }
          A.dry(() => { for (let i = 0; i < 12; i++) A.step(1 / 30); });
          h.update(g, A.view, 0.01, { score: 1250, pages: 'Pages 1/3', net: 'EXPEDITION · 4', live: true, roster: ['Reader 4f2a · here', 'Reader 91bc · down', 'Reader 07de · XIII'], ping: touch, beacon: 0.4, join: 'Join Reader 07de' });
          for (const an of document.getAnimations()) if (an.effect.getTiming().iterations !== Infinity && an.effect.target.id !== 'banner') an.finish();
        }, [st, !!touch]);
        assert.deepEqual(await stray(p), [], `${st} at ${width}x${height}`);
      }
      await p.context().close();
    }
    console.log('layout: text stays at the edges on desktop, phones and tablets OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await closeDlg(m, 'dlg-help', 'tap');
    await start(m, '#play', 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'OFFLINE');
    await wait(m, () => HOL.voices.cur?.src);
    const strike = await mid('#t-strike', 1);
    await touch('touchStart', [80, 700]); await touch('touchMove', [80, 680]); await touch('touchMove', [80, 655]);
    await wait(m, () => HOL.sim.p.speed > 2);
    await touch('touchStart', [80, 655], strike);
    await wait(m, () => HOL.sim.p.comboT < 5 && HOL.input.stick.y > 0.5 && HOL.input.held('strike'));
    await touch('touchMove', [40, 700], strike); await wait(m, () => HOL.input.stick.x < -0.3);
    await touch('touchEnd');
    await wait(m, () => HOL.input.stick.x === 0 && !HOL.input.touchHeld.size && !HOL.input.held('strike'));
    const yaw = await ev(m, () => HOL.view.cam.yaw);
    await touch('touchStart', [250, 350]); for (let x = 260; x < 340; x += 10) await touch('touchMove', [x, 350]); await touch('touchEnd');
    await wait(m, y => Math.abs(HOL.view.cam.yaw - y) > 0.2, yaw);
    await touch('touchStart', [80, 700]); await touch('touchMove', [120, 680]); await touch('touchCancel');
    await wait(m, () => HOL.input.stick.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await wait(m, () => HOL.sim.p.st === 'move');
    await m.tap('#t-dodge'); await wait(m, () => HOL.sim.p.dodgeCd > 0);
    await wait(m, () => HOL.sim.p.st === 'move');
    await m.tap('#t-call'); await wait(m, () => HOL.sim.p.callCd > 0);
    await ev(m, () => { const g = HOL.sim, o = g.objs.find(o => o.kind === 'page'); g.place(o.x + 0.5, o.z); });
    await m.tap('#t-use'); await wait(m, () => HOL.sim.stats.pages === 1);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => HOL.prefs.invert), true);
    await closeDlg(m, 'dlg-settings', 'tap'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(500);
    for (const id of ['#t-strike', '#t-dodge', '#t-flash', '#t-call', '#t-flare', '#pause', '#jbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#contents2'); await m.tap('.tocrow[data-c="6"]'); await m.tap('#tocgo'); await playing(m, 'VI.0');
    assert.ok(await m.isHidden('#t-strike'));
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, move+strike, look, cancel, dodge, call, use, settings, landscape, contents, offline OK');
  }

  if (want('tablet')) {
    const m = await open({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, { offline: true, mute: true });
    await start(m, '#solo', 'tap');
    await m.waitForSelector('#t-strike:visible');
    await stage(m, '0.2/2', 0.8, 0); await m.tap('#t-use'); await piece(m, 'rhythm');
    await m.waitForTimeout(500); await m.tap('#t-use'); await wait(m, () => HOL.sim.step.n > 0);
    await stage(m, 'I.0/0', 0, 1); await m.tap('#t-use'); await wait(m, () => HOL.sim.si === 1);
    await stage(m, '0.0/3'); await piece(m, 'talk'); await ev(m, () => { window.first = HOL.sim.line; }); await m.tap('#skip'); await wait(m, () => HOL.sim.line !== window.first);
    await m.setViewportSize({ width: 1180, height: 820 }); await stage(m, '0.1/5'); await m.tap('#t-use'); await m.tap('#choiceopts button'); await wait(m, () => HOL.sim.ending);
    await m.context().close();
    console.log('tablet: rhythm, photograph, conversation, rotation, choice OK');
  }

  if (want('webkit')) {
    let wk = null;
    try { wk = await webkit.launch(); } catch (e) { if (process.env.NEED_WEBKIT) throw e; console.log('webkit: not installed, skipped'); }
    if (wk) try {
      const m = await open({ ...devices['iPhone 13'], deviceScaleFactor: 1 }, { on: wk, offline: true });
      await m.tap('#help'); await m.waitForSelector('#dlg-help[open]'); await closeDlg(m, 'dlg-help', 'tap');
      await start(m, '#solo', 'tap');
      assert.equal(await ev(m, () => HOL.input.device), 'touch');
      await wait(m, () => HOL.voices.cur?.src && HOL.voices.pos() > 0.2);
      await m.tap('#t-dodge'); await wait(m, () => HOL.sim.p.dodgeCd > 0);
      // WebKit has no multi-touch driver, so the stick is pushed with pointer events
      await ev(m, () => { const z = document.getElementById('stickzone'), f = (type, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: 80, clientY: y, bubbles: true, isPrimary: true })); f('pointerdown', 600); f('pointermove', 550); });
      await wait(m, () => HOL.sim.p.speed > 2);
      await ev(m, () => document.getElementById('stickzone').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true })));
      await wait(m, () => HOL.input.stick.y === 0);
      await stage(m, '0.1/5'); await m.tap('#t-use'); await m.tap('#choiceopts button'); await wait(m, () => HOL.sim.ending);
      await stage(m, 'VII.2/1'); await wait(m, () => HOL.sim.t > 3); assert.equal(await ev(m, () => HOL.view.R.gl.getError()), 0);
      await m.tap('#pause'); await screen(m, 'paused'); await m.tap('#quit'); await screen(m, 'title');
      await m.reload(); await screen(m, 'title'); await wait(m, () => document.getElementById('playlbl').textContent === 'Continue');
      await m.context().close();
      // the fuller look iPhones start with
      const g = await open({ viewport: { width: 320, height: 180 } }, { on: wk, query: '?trailer=1&q=medium' });
      await wait(g, () => window.__TRAILER__);
      assert.deepEqual(await ev(g, async () => { const A = window.__TRAILER__, R = A.view.R; await A.setup({ scene: 'II.2', warm: 0.2 }); A.step(1 / 30); return [!!R.hasRelief, A.view.world.decals > 0, R.gl.getError()]; }), [true, true, 0]);
      await g.context().close();
      console.log('webkit: iPhone menus, voices, touch, choice, rendering, resuming OK');
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1, '#play'); await wait(p1, () => HOL.link.status === 'live');
    await ev(p1, () => HOL.sim.complete(HOL.sim.step));
    await start(p2, '#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("EXPEDITION · 2")'); await wait(p, () => HOL.sim.peers.size === 1); }
    await wait(p2, () => HOL.sim.si === 1);
    await ev(p2, () => { const g = HOL.sim; g.useObj(g.step.objs[0]); }); await wait(p1, () => HOL.sim.steps[1].objs[0].done);
    const at = await ev(p1, () => { const g = HOL.sim; g.place(g.p.x + 3, g.p.z + 3); return [g.p.x, g.p.z]; });
    await wait(p2, ([x, z]) => { const q = [...HOL.sim.peers.values()][0]; return Math.hypot(q.x - x, q.z - z) < 0.5; }, at);
    for (const p of [p1, p2]) await ev(p, () => { const g = HOL.sim; g.o.god = true; g.allies.length = 0; window.f = g.spawn('keeper', g.p.x, g.p.z, { id: 150 }); window.f.cd = 1e9; });
    await ev(p1, () => HOL.sim.damage(window.f, 30, { light: true })); await wait(p2, () => window.f.hp < window.f.maxHp - 29);
    await ev(p2, () => HOL.sim.doFlare()); await wait(p1, () => HOL.sim.flares.some(f => f.remote));
    await p1.keyboard.press('KeyT'); await p2.waitForSelector('.toast:text("signals")');
    await ev(p2, () => { const g = HOL.sim; g.foes.length = 0; g.o.god = false; g.p.inv = 0; g.hurt(9999, null); });
    await ev(p1, () => { HOL.sim.foes.length = 0; });
    await wait(p1, () => [...HOL.sim.peers.values()][0].down);
    await ev(p1, () => { const q = [...HOL.sim.peers.values()][0]; HOL.sim.place(q.x + 0.6, q.z); });
    await wait(p1, () => HOL.sim.focus?.kind === 'revive'); await p1.keyboard.press('KeyE');
    await wait(p2, () => HOL.sim.p.st !== 'down' && HOL.sim.p.hp < HOL.sim.p.maxHp);
    await ev(p1, () => { const g = HOL.sim; while (g.step) g.complete(g.step); }); await ev(p1, () => HOL.sceneDone(false)); await playing(p1, '0.1');
    await wait(p2, () => HOL.sim.ending); await ev(p2, () => HOL.sceneDone(false)); await playing(p2, '0.1');
    await wait(p2, () => HOL.sim.peers.size === 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /carry on without you/);
    await wait(p1, () => HOL.sim.peers.size === 0);
    await p2.click('#resume'); await wait(p1, () => HOL.sim.peers.size === 1);
    await ev(p2, () => HOL.begin(true, 3, 0)); await playing(p2, 'III.0');
    await p1.click('#joinbtn'); await playing(p1, 'III.0'); await wait(p1, () => HOL.sim.peers.size === 1);
    await p2.context().close(); await wait(p1, () => HOL.sim.peers.size === 0 && HOL.link.count === 1);
    await p1.context().close();
    console.log('expedition: carried progress, shared objectives, movement, damage, flares, signals, revive, next scene, pause, rejoin, follow OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    // quality switching without a pinned level, and subtitles when voices cannot load
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true, mute: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => document.body.dataset.quality === 'low'); await q.selectOption('#o-quality', 'medium');
    await wait(q, () => document.body.dataset.quality === 'medium' && HOL.view.R.hasRelief);
    await q.fill('#o-dof', '0'); assert.equal(await ev(q, () => HOL.view.opts.dof), 0); await q.fill('#o-dof', '1');
    await q.selectOption('#o-quality', 'min'); await closeDlg(q, 'dlg-settings');
    await start(q, '#solo'); await q.waitForSelector('#line:visible'); assert.equal(await ev(q, () => HOL.sim.line.secs), undefined);
    await go(q, 7, 2, 'VII.2');
    await q.context().close();
    console.log('text entry, live quality switching and voiceless fallback OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ scene: 'VII.1', step: 3, at: [3, 0, 4], skip: 1, hud: true });
      A.dry(() => { for (let i = 0; i < 180; i++) A.step(1 / 60); }); A.step(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 1); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
