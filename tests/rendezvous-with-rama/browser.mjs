// Real keyboard, mouse and multi-touch input, voices, two live profiles, autosave,
// leaderboard, offline play, phone and tablet layouts, WebKit and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH. RAMA_WEBKIT=1 adds the WebKit pass.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.RAMA_URL ?? 'http://localhost:8766/games/rendezvous-with-rama/';
const only = process.env.ONLY, live = !!process.env.RAMA_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1024, height: 576 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
async function open(opts = desk, { offline = false, query = '?debug&q=min', on = browser } = {}) {
  const ctx = await on.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.RAMA); }
  return p;
}
const playing = (p, i) => wait(p, i => RAMA.screen === 'play' && RAMA.game && (i === undefined || RAMA.game.beat.i === i) && document.getElementById('hud').dataset.state, i);
const hush = async p => { await ev(p, () => { const g = RAMA.game; g.skip(); while (g.choice) { g.choose(g.choice.l.a.findIndex(a => a.ok)); g.skip(); } }); await wait(p, () => RAMA.input.mode === 'play'); };
// Jump to the first scene of a mode and kind or set.
const go = async (p, mode, k = '') => {
  const i = await ev(p, ([mode, k]) => { const b = RAMA.BEATS.find(b => b.mode === mode && (!k || b.o.kind === k || b.set === k)); RAMA.launch(b.i); return b.i; }, [mode, k]);
  await playing(p, i); if (mode !== 'talk') await hush(p); return i;
};
const near = p => ev(p, () => { const g = RAMA.game, t = g.next, m = g.m; Object.assign(m.p, { x: t.x, z: t.z + 1.5, yaw: 0, pitch: 0 }); m.p.y = m.L.ground(m.p.x, m.p.z); return t.id; });
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
const answer = p => ev(p, () => { const c = RAMA.game.choice; return c.order.indexOf(c.l.a.findIndex(a => a.ok)); });
// Queue two long lines so that a slow test frame cannot outlast them.
const chatter = async p => { await ev(p, () => { const g = RAMA.game, ls = g.beat.ch.lines.filter(l => l.t && !l.title).slice(-2); g.skip(); g.say(ls); g.lineDur = 60; }); await p.waitForSelector('#talk:not([hidden])'); await wait(p, () => RAMA.game.lineT > 0.3); };
const win = p => ev(p, () => { const g = RAMA.game; g.skip(); for (const t of g.required) { g.complete(t); g.skip(); while (g.choice) { g.choose(g.choice.l.a.findIndex(a => a.ok)); g.skip(); } } while (g.choice) { g.choose(g.choice.l.a.findIndex(a => a.ok)); g.skip(); } g.skip(); });

// Every piece of text drawn over play must hug an edge, stay on screen and clear the touch controls.
const stray = [];
const edges = async (p, what) => {
  await p.waitForTimeout(250);
  const bad = await ev(p, () => {
    const W = innerWidth, H = innerHeight, out = [], seen = [];
    const box = e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
    const hit = (a, b, m = 2) => a.left < b.right - m && a.right > b.left + m && a.top < b.bottom - m && a.bottom > b.top + m;
    const mid = { left: W * 0.32, right: W * 0.68, top: H * 0.36, bottom: H * 0.64 };
    for (const id of ['obj', 'banner', 'warn', 'hint', 'prompt', 'tr', 'meters', 'talkmain', 'talkbar', 'choices']) {
      const e = document.getElementById(id), r = box(e); if (!r || !e.textContent.trim()) continue;
      if (hit(r, mid, 0)) out.push(`${id} in the middle`);
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${id} off screen`);
      seen.push([id, r]);
    }
    const rig = document.getElementById('rig'); if (box(rig) && rig.scrollHeight > rig.clientHeight + 2) out.push('rig clipped');
    for (const e of document.querySelectorAll('#rig, #pads button')) { const r = box(e); if (r) seen.push([e.id || e.dataset.act, r]); }
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) if (hit(seen[i][1], seen[j][1], 4) && !(seen[i][0] === 'tr' && seen[j][0] === 'rig')) out.push(`${seen[i][0]} over ${seen[j][0]}`);
    return out;
  });
  for (const b of bad) stray.push(`${what}: ${b}`);
};

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!RAMA.sound.c), false, 'no audio before a gesture');

    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 0);
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => RAMA.view.opts.shake), 0);
    await wait(a, () => RAMA.sound.c?.state === 'running' && RAMA.sound.cur);
    await wait(a, () => RAMA.sound.spoken > 0 && RAMA.game.voiced);
    await wait(a, () => Math.abs(RAMA.sound.vox.gain.value - 0.92) < 0.02);
    await chatter(a); const v0 = await ev(a, () => RAMA.game.line.v);
    await a.keyboard.press('Enter'); await wait(a, v => RAMA.game.line?.v !== v, v0);
    await chatter(a);
    await a.click('#skiptalk'); await wait(a, () => !RAMA.game.line && !RAMA.sound.line);

    // observe with the keys
    await hold(a, 'KeyD', () => Math.abs(RAMA.game.m.p.yaw - RAMA.game.m.yaw0) > 0.05);
    await ev(a, () => { const g = RAMA.game, p = g.m.p, t = g.next; p.yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z)); p.pitch = Math.atan2(t.y - p.y, Math.hypot(t.x - p.x, t.z - p.z)); });
    await wait(a, () => RAMA.game.tasks[0].done);

    // autosave inside a scene survives a reload
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#play'); await playing(a, 0);
    assert.ok(await ev(a, () => RAMA.game.tasks[0].done && RAMA.game.score >= 100));
    await win(a); await playing(a, 1); await win(a); await playing(a, 2); await hush(a);

    // instruments by mouse and key
    await a.click('[data-card="1"]'); await wait(a, () => RAMA.game.m.miss === 1); await wait(a, () => RAMA.game.m.cool === 0);
    await a.click('[data-card="0"]'); await wait(a, () => RAMA.game.tasks[0].done);
    await a.keyboard.press('Digit' + (1 + await ev(a, () => RAMA.hud.rig.left.indexOf(1)))); await wait(a, () => RAMA.game.tasks[1].done);
    await a.click('[data-card="2"]'); await wait(a, () => RAMA.game.phase === 'end'); await a.keyboard.press('KeyX');
    await a.waitForSelector('#result:not([hidden])');
    assert.match(await a.textContent('#rkicker'), /Chapter 1 complete/); assert.ok(await a.locator('#rnotes .entry').count() >= 1);
    // the narrator reads the field notes, and can be stopped
    await wait(a, () => RAMA.sound.line?.src && RAMA.sound.line.i === RAMA.game.beat.ch.notes[0].v && document.querySelector('#rnotes .entry.reading'));
    await a.click('#rnotes .listen'); await wait(a, () => !RAMA.sound.line && !RAMA.prefs.notes);
    await a.click('#rgo'); await playing(a, 3);

    await go(a, 'rig', 'tune');
    const r = await ev(a, () => ({ ...RAMA.hud.rig.rect(), goal: RAMA.game.next.goal }));
    await a.mouse.move(r.x, r.y); await a.mouse.down(); await a.mouse.move(r.x + (r.goal * 2 - 1) * r.sx, r.y, { steps: 4 });
    await wait(a, () => RAMA.game.tasks[0].done); await a.mouse.up();

    // on foot
    await go(a, 'walk', 'paris');
    const z0 = await ev(a, () => RAMA.game.m.p.z);
    await hold(a, 'KeyW', z => RAMA.game.m.p.z < z - 1, z0);
    const y0 = await ev(a, () => RAMA.game.m.p.yaw);
    await a.mouse.move(500, 250); await a.mouse.down(); await a.mouse.move(600, 250, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(RAMA.game.m.p.yaw - y) > 0.2, y0);
    await a.keyboard.press('Space'); await wait(a, () => !RAMA.game.m.p.ground);
    const id = await near(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, id => RAMA.game.task(id).done, id);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .said'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => RAMA.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => RAMA.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // a question answered by number key
    await go(a, 'talk', 'council'); await a.keyboard.press('KeyX'); await a.waitForSelector('#choices button');
    await a.keyboard.press('Digit' + (1 + await answer(a))); await wait(a, () => RAMA.game.stats.answers === 1);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist [data-ch]').count(), 46);
    await a.click('[data-ch="4"]'); await a.click('[data-beat="11"]'); await playing(a, 11); await hush(a);
    await hold(a, 'KeyE', () => RAMA.game.m.p.vy < -8);
    await ev(a, () => RAMA.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => RAMA.screen === 'play' && RAMA.game && !RAMA.game.failed && RAMA.game.fails === 1);

    await go(a, 'fly', 'cross'); await hold(a, 'KeyD', () => RAMA.game.m.bank < -0.2); await hold(a, 'Space', () => RAMA.game.m.v < 6);
    await go(a, 'sail', 'cross'); await hold(a, 'KeyW', () => RAMA.game.m.p.v > 3);
    await go(a, 'stairs', 'slide'); await wait(a, () => RAMA.game.m.v > 8); await hold(a, 'KeyE', () => RAMA.game.m.v < 5);
    await go(a, 'eva', 'lock'); await hold(a, 'KeyW', () => RAMA.game.m.p.z < 0);
    await go(a, 'fall'); await a.keyboard.press('KeyE'); await wait(a, () => RAMA.game.m.stage === 'air');

    await ev(a, () => { RAMA.launch(RAMA.BEATS.length - 1); }); await playing(a, 124); await win(a);
    await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/46 chapters/);
    await a.context().close();
    console.log('desktop: voices, settings, observation, autosave, instruments, walking, log, pause, questions, chapters, retry, vehicles, ending OK');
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
    await m.tap('#play'); await playing(m, 0);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await chatter(m); await m.tap('#skiptalk'); await wait(m, () => !RAMA.game.line);

    await go(m, 'eva', 'hub');
    const rise = await mid('[data-act=alt]', 1);
    await touch('touchStart', [90, 640]); await touch('touchMove', [100, 630]); await touch('touchMove', [120, 600]);
    await touch('touchStart', [120, 600], rise);
    await wait(m, () => RAMA.game.m.p.speed > 1 && RAMA.game.m.p.vy > 0.5);
    assert.equal(await m.getAttribute('[data-act=alt]', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => RAMA.input.touch.x === 0 && !RAMA.input.touch.held.size);
    await touch('touchStart', [90, 640]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => RAMA.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'walk', 'paris');
    const y0 = await ev(m, () => RAMA.game.m.p.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(RAMA.game.m.p.yaw - y) > 0.2, y0);
    await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => !RAMA.game.m.p.ground);
    const id = await near(m); await m.waitForSelector('#prompt:not([hidden])');
    await m.tap('#prompt'); await wait(m, id => RAMA.game.task(id).done, id);
    await chatter(m);
    const v0 = await ev(m, () => RAMA.game.line.v); await m.tap('#next'); await wait(m, v => RAMA.game.line?.v !== v, v0);

    await go(m, 'rig', 'tune');
    const r = await ev(m, () => ({ ...RAMA.hud.rig.rect(), goal: RAMA.game.next.goal }));
    await touch('touchStart', [r.x, r.y]); await touch('touchMove', [r.x + (r.goal * 2 - 1) * r.sx, r.y]);
    await wait(m, () => RAMA.game.tasks[0].done); await touch('touchEnd');
    await go(m, 'rig', 'order'); await m.tap('[data-card="0"]'); await wait(m, () => RAMA.game.tasks[0].done);

    await go(m, 'fly', 'cross');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => RAMA.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => RAMA.hud.w === 844);
    for (const id of ['[data-act=alt]', '[data-act=run]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="6"]'); await m.tap('[data-beat="16"]'); await playing(m, 16);
    assert.ok(await m.isHidden('#touch'));
    await m.tap('#skiptalk'); await m.tap(`#choices button >> nth=${await answer(m)}`); await wait(m, () => RAMA.game.stats.answers === 1);
    await m.context().close();
    console.log('touch: scrolling, move+rise, cancel, look, jump, prompt, dialogue, instruments, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    for (const [touch, sizes] of [[1, [[390, 844], [844, 390], [390, 664], [750, 340], [360, 640], [640, 360], [820, 1180], [1180, 820]]], [0, [[1280, 720], [900, 600]]]]) {
      const p = await open({ viewport: { width: sizes[0][0], height: sizes[0][1] }, hasTouch: !!touch, isMobile: !!touch }, { offline: true });
      const each = async (what, f) => { for (const [width, height] of sizes) { await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => RAMA.hud.w === w && RAMA.hud.h === h, [width, height]); await (f ? f(`${what} at ${width}x${height}`) : edges(p, `${what} at ${width}x${height}`)); } };
      await each('menu', async at => { for (const id of ['#play', '#chapters', '#survey', '#settings']) { await p.locator(id).scrollIntoViewIfNeeded(); const b = await p.locator(id).boundingBox(); assert.ok(b.y >= -1 && b.y + b.height <= p.viewportSize().height + 1, `${id} ${at}`); } });
      await ev(p, () => { RAMA.launch(0); }); await playing(p, 0);
      // only the overlay matters here
      await ev(p, () => { RAMA.view.R.render = () => {}; RAMA.view.capture = () => {}; }); await each('opening');
      await go(p, 'walk', 'camp'); await chatter(p); await ev(p, () => { RAMA.hud.bannerT = 0.01; }); await each('walk');
      await near(p); await p.waitForSelector('#prompt:not([hidden])'); await each('prompt');
      // a full crew, as the live link would show it
      await ev(p, () => {
        const $ = id => document.getElementById(id); RAMA.hud.vis = ((v) => (id, on) => v.call(RAMA.hud, id, id === 'party' || id === 'flare' || on))(RAMA.hud.vis);
        $('party').hidden = $('flare').hidden = false; $('flare').textContent = 'Answer roll call (G)'; $('flare').classList.add('call');
        $('roster').innerHTML = '<li><span>Explorer 1a2b3c4d</span><span>To Sail the Cylindrical Sea</span></li>'.repeat(5);
      });
      await each('crew', async at => { await ev(p, () => { for (let i = 0; i < 3; i++) RAMA.hud.feed('The inner swarm +150'); }); await edges(p, at); });
      await go(p, 'fly', 'storm'); await chatter(p); await ev(p, () => { RAMA.hud.bannerT = 0.01; RAMA.hud.warn('Gust! Ease off the pedals.'); RAMA.hud.warnT = 60; }); await each('flight');
      await go(p, 'eva', 'hub'); await chatter(p); await each('spacewalk');
      await go(p, 'talk', 'council'); await ev(p, () => { RAMA.game.manual = true; }); await each('dialogue');
      await ev(p, () => RAMA.game.skip()); await p.waitForSelector('#choices button'); await each('question');
      await go(p, 'rig', 'throw'); await ev(p, () => { RAMA.game.complete('aim'); RAMA.game.skip(); RAMA.hud.warn('Hold longer for a harder throw'); RAMA.hud.warnT = 60; });
      await wait(p, () => /Hold longer/.test(document.getElementById('rigkeys').textContent)); await each('throw');
      await go(p, 'rig', 'trace'); await chatter(p); await each('instrument');
      await ev(p, () => { RAMA.launch(18); }); await playing(p, 18); await hush(p); await chatter(p); await each('cards');
      await win(p); await p.waitForSelector('#result:not([hidden])');
      await each('result', async at => {
        const { width: W, height: H } = p.viewportSize(), b = await p.locator('#result .panel').boundingBox(), go = await p.locator('#rgo').boundingBox();
        if (b.x < W * 0.55 && b.y < H * 0.42) stray.push(`${at}: result in the middle`);
        if (go.y + go.height > H + 1 || go.x + go.width > W + 1) stray.push(`${at}: continue off screen`);
      });
      await p.context().close();
    }
    assert.deepEqual(stray, []);
    console.log('layout: text stays on the edges on phones, tablets and desktop OK');
  }

  if (process.env.RAMA_WEBKIT && want('webkit')) {
    const wk = await webkit.launch();
    try {
      for (const d of ['iPhone 13', 'iPad (gen 7)']) {
        const p = await open({ ...devices[d], deviceScaleFactor: 1 }, { on: wk, query: '?debug&q=low' });
        await p.tap('#play'); await playing(p, 0);
        await wait(p, () => RAMA.sound.spoken > 0);
        await chatter(p); await p.tap('#skiptalk'); await wait(p, () => !RAMA.game.line);
        await go(p, 'walk', 'paris'); const id = await near(p); await p.waitForSelector('#prompt:not([hidden])');
        await p.tap('#t-act'); await wait(p, id => RAMA.game.task(id).done, id);
        await go(p, 'rig', 'order'); await p.tap('[data-card="0"]'); await wait(p, () => RAMA.game.tasks[0].done);
        await go(p, 'fly', 'cross'); await go(p, 'talk', 'council');
        await p.tap('#skiptalk'); await p.tap(`#choices button >> nth=${await answer(p)}`); await wait(p, () => RAMA.game.stats.answers === 1);
        await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#quit'); await screen(p, 'title');
        await p.reload(); await screen(p, 'title'); assert.equal(await p.textContent('#playlabel'), 'Continue');
        await p.context().close();
      }
    } finally { await wk.close(); }
    console.log('webkit: iPhone and iPad play, voices and saves OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'walk', 'paris'); await wait(p1, () => RAMA.link.status === 'live');
    await go(p2, 'walk', 'paris');
    for (const p of [p1, p2]) { await wait(p, () => RAMA.link.peers.size >= 1 && RAMA.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { RAMA.game.m.p.x = 7; });
    await wait(p1, () => [...RAMA.link.peers.values()].some(q => Math.abs(q.x - 7) < 0.3));
    // A roll call may be open by now and take the same button: answer it, then send the flare.
    for (let i = 0; i < 3 && !(await ev(p2, () => RAMA.link.n.k)); i++) { await p2.click('#flare'); await wait(p2, () => RAMA.link.n.k || !RAMA.link.world?.call.live); }
    await wait(p1, () => RAMA.game.boost > 0);
    await wait(p1, () => RAMA.link.world.chart > 0);
    await ev(p2, () => { RAMA.game.complete(RAMA.game.next); }); await wait(p1, () => RAMA.game.tasks[0].done);
    const i = await go(p2, 'sail', 'cross'); await wait(p1, () => RAMA.view.peerFigs.size === 0 || RAMA.link.here.length < RAMA.link.peers.size);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, i);
    await wait(p2, () => RAMA.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => RAMA.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => RAMA.link.here.length === 1);
    for (const p of [p1, p2]) { await ev(p, () => { RAMA.launch(200); }); await playing(p, 200); await wait(p, () => RAMA.link.n.n > 0); }
    await ev(p1, () => { RAMA.game.complete('s3'); }); await wait(p2, () => RAMA.game.task('s3').done);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, flare, shared work, follow, pause, rejoin and survey OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => RAMA.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => RAMA.view.R.level === 'low');
    await q.click('#o-subs'); await q.click('#dlg-settings [data-close]');
    await ev(q, () => { RAMA.launch(0); }); await playing(q, 0); await chatter(q); await wait(q, () => document.getElementById('talk').classList.contains('nosubs'));
    await q.context().close();
    console.log('text entry, subtitles and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, i = A.BEATS.findIndex(b => b.mode === 'sail'), s0 = await A.scene(i, { seed: 4, skip: 5, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n), voice: A.find('Chapter one').dur };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2 && one.voice > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    const empty = await f.evaluate(async () => { // everyone named in a conversation is there to be seen
      const A = window.__TRAILER__, out = [], seen = new Set();
      for (const b of A.BEATS) {
        if (b.mode !== 'talk' || !b.o.cast || seen.has(b.set)) continue; seen.add(b.set);
        await A.scene(b.i, { warm: 0 }); const st = A.view.st; if (!(A.view.figs.length || st.seated?.length)) out.push(b.set);
        if (st.L && !st.L.face) for (const { c } of A.view.figs) if (Math.abs(Math.sin(c.yaw - Math.atan2(st.eye.x - c.x, st.eye.z - c.z))) > 0.01 || Math.cos(c.yaw - Math.atan2(st.eye.x - c.x, st.eye.z - c.z)) < 0) out.push(b.set + ' turned away');
      }
      return out;
    });
    assert.deepEqual(empty, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }

  if (want('render') && !live) {
    // Every shader of the full renderer compiles, and each kind of place draws something.
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=high' });
    await wait(f, () => window.__TRAILER__);
    const r = await f.evaluate(async () => {
      const A = window.__TRAILER__, v = A.view, c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d', { willReadFrequently: true });
      const pick = (mode, set, k) => A.BEATS.findIndex(b => b.mode === mode && b.set === set && (!k || b.o.kind === k || b.o.at === k || b.o.props?.includes(k)));
      const dark = [], seen = {};
      for (const i of [pick('scan', 'earth', 'track'), pick('ship', 'deep', 'approach'), pick('talk', 'bridge'), pick('eva', 'pole'), pick('walk', 'camp', 'camp'), pick('stairs', 'stairs', 'slide'), pick('sail', 'sea', 'cross'), pick('walk', 'newyork'), pick('fly', 'air', 'cross'), pick('walk', 'south', 'fields'), pick('walk', 'london'), pick('walk', 'temple')]) {
        await A.scene(i, { idle: true, cam: i === pick('talk', 'bridge') ? { a: 0, d: 3, dof: 0.006 } : null }); A.step(1 / 60);
        x.drawImage(v.R.canvas, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2];
        if (s / (32 * 18 * 3) < 1) dark.push(i);
        const P = v.R.grade.uPost.value; if (P.y > 0) seen.gi = 1; if (P.z > 0) seen.vol = 1; if (P.w > 0) seen.dof = 1; if (v.R.near.environment) seen.env = 1;
      }
      v.setQuality('low'); A.step(1 / 60);
      return { dark, seen: Object.keys(seen).sort().join() };
    });
    assert.deepEqual(r, { dark: [], seen: 'dof,env,gi,vol' });
    await f.context().close();
    console.log('render: full quality draws every kind of place OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
