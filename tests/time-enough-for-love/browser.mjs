// Real keyboard, mouse and multi-touch input, two live profiles, autosave and
// resume, leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TEFL_URL ?? 'http://localhost:8766/games/time-enough-for-love/';
const only = process.env.ONLY, live = !!process.env.TEFL_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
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
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.TEFL); }
  return p;
}
const playing = (p, id) => wait(p, id => TEFL.screen === 'play' && TEFL.game && (!id || document.body.dataset.scene === id) && document.body.dataset.mode, id);
const go = async (p, id) => { await ev(p, id => { TEFL.launch(id === 'cross' ? 200 : TEFL.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { TEFL.game.god = true; }); };
// Hurry past dialogue to the next thing that needs the player.
const ahead = (p, kind) => wait(p, kind => { const g = TEFL.game; if (g.talk) g.skipTalk(); if (g.wait > 0) g.wait = 0.001; return g.kind === kind && document.body.dataset.mode === kind; }, kind);
const toSpot = p => ev(p, () => { const g = TEFL.game, s = g.openSpots.find(s => s.sp.steps.some(x => x.t === 'say')) || g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
const end = p => ev(p, () => { const g = TEFL.game; g.add(500); g.talk = g.choice = g.mode = g.explore = g.parley = null; g.finish(); });
// Answer every question well until the fight begins.
const fight = p => wait(p, () => { const g = TEFL.game; if (g.talk) g.skipTalk(); if (g.choice) g.choose(g.choice.opts.find(o => o.g > 0).i); return g.kind === 'duel' && document.body.dataset.mode === 'duel'; });
const good = p => ev(p, () => TEFL.game.choice.opts.findIndex(o => o.g > 0));

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!TEFL.sound.c), false, 'no audio before a gesture');
    assert.equal(await a.textContent('#playlabel'), 'Begin');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1.1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => TEFL.view.opts.shake), 0);
    await wait(a, () => TEFL.sound.c?.state === 'running' && TEFL.sound.say);
    const first = await a.textContent('#talktext'); assert.ok(first.length > 20);
    await wait(a, () => TEFL.game.talk.t > 0.3); await a.keyboard.press('Space'); await wait(a, f => document.getElementById('talktext').textContent !== f, first);
    await a.keyboard.press('KeyX'); await ahead(a, 'sneak');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => TEFL.game.mode.creep); await a.keyboard.up('ShiftLeft');
    await end(a); await playing(a, '1.2');

    // walking, looking, interacting
    await go(a, '4.2'); await ahead(a, 'explore');
    const [x0, z0] = await ev(a, () => [TEFL.game.p.x, TEFL.game.p.z]);
    await a.keyboard.down('KeyW'); await wait(a, ([x, z]) => Math.hypot(TEFL.game.p.x - x, TEFL.game.p.z - z) > 1, [x0, z0]); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => TEFL.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(TEFL.view.yaw - y) > 0.2, y0);
    await a.waitForSelector('#targets button');
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]');
    if (!await a.locator('#jbody .entry').count()) await a.click('#jbody button');
    await a.waitForSelector('#jbody .entry');
    await a.click('#jbody .listen'); await wait(a, () => TEFL.sound.say && document.querySelector('#jbody .listen[aria-pressed=true]'));
    await a.click('#dlg-journal [data-close]'); await wait(a, () => !TEFL.sound.say);
    await screen(a, 'paused'); const frozen = await ev(a, () => TEFL.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => TEFL.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // parley, then leave and come back to the same round
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 14);
    await a.click('[data-ch="2"]'); await a.click('[data-scene="2.1"]'); await playing(a, '2.1');
    await a.click('#skiptalk'); await a.waitForSelector('#choices button');
    assert.equal(await a.textContent('#stlabel'), 'Wisdom withheld');
    await a.click('#insight'); await a.waitForSelector('#choices button.sure');
    await a.keyboard.press(`Digit${await good(a) + 1}`); await wait(a, () => TEFL.game.parley.score === 1);
    await ahead(a, 'choice');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#playsub'), /The wrong window/);
    await a.click('#play'); await playing(a, '2.1');
    assert.deepEqual(await ev(a, () => [TEFL.game.parley.i, TEFL.game.parley.score]), [1, 1]);
    await a.click('#choices button >> nth=0'); await wait(a, () => TEFL.game.parley.log.length === 2);

    // driving the wagon, failing, retrying
    await go(a, '8.2'); await ahead(a, 'trek');
    await a.keyboard.down('KeyW'); await wait(a, () => TEFL.game.mode.d > 2); await a.keyboard.up('KeyW');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => TEFL.game.mode.bracing); await a.keyboard.up('ShiftLeft');
    await ev(a, () => { TEFL.game.mode.hp = 40; }); await a.keyboard.press('KeyE'); await wait(a, () => TEFL.game.mode.rations === 0 && TEFL.game.mode.hp > 60);
    await ev(a, () => TEFL.game.mode.join(80));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#play'); await playing(a, '8.2');
    assert.ok(await ev(a, () => TEFL.game.mode.d >= 79), 'resumed partway along the trail');
    await ev(a, () => TEFL.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => TEFL.screen === 'play' && !TEFL.game.failed && TEFL.game.fails === 1);

    // a task held with the mouse, a duel, a flight
    await go(a, '3.1'); await ahead(a, 'rite');
    const r = await a.locator('#ritecv').boundingBox();
    await a.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await a.mouse.down(); await wait(a, () => TEFL.game.mode.vy > 0.2); await a.mouse.up();
    await go(a, '3.2'); await fight(a);
    await a.keyboard.press('Space'); await wait(a, () => TEFL.game.p.act === 'strike' || TEFL.game.p.key > 0);
    // a frame drawn between leaving the bridge and building the flight must not strand the rings
    await go(a, '6.1'); await wait(a, () => TEFL.game.talk);
    await ev(a, () => { TEFL.game.skipTalk(); TEFL.view.render(TEFL.game, 1 / 60); });
    await ahead(a, 'fly'); await wait(a, () => TEFL.view.g === TEFL.game && TEFL.game.mode.gates.some(g => TEFL.view.objs.has(g.prop)));
    await a.keyboard.down('KeyD'); await wait(a, () => TEFL.game.mode.off > 3); await a.keyboard.up('KeyD');
    await a.keyboard.press('ShiftLeft'); await wait(a, () => TEFL.game.mode.cd > 0);

    await go(a, '14.6'); await end(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/54 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voice, settings, movement, look, dialogue, notebook, pause, chapters, wits, resume, wagon, retry, task, duel, flight, ending, saves OK');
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
    await m.tap('#play'); await playing(m, '1.1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => TEFL.game.talk?.t > 0.3); const l0 = await ev(m, () => TEFL.game.talk.l.id);
    await m.tap('#next'); await wait(m, l => TEFL.game.talk?.l.id !== l, l0);

    // steer and hold firm at once
    await go(m, '8.2'); await ahead(m, 'trek');
    const alt = await mid('[data-act=alt]', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [90, 630]); await touch('touchMove', [95, 600]);
    await wait(m, () => TEFL.game.mode.started && TEFL.game.mode.v > 0.5);
    await touch('touchStart', [95, 600], alt);
    await wait(m, () => TEFL.game.mode.bracing && TEFL.input.touch.y > 0.5);
    assert.equal(await m.getAttribute('[data-act=alt]', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => TEFL.input.touch.y === 0 && !TEFL.input.touch.held.size && !TEFL.game.mode.bracing);
    await ev(m, () => { TEFL.game.mode.hp = 40; });
    await touch('touchStart', await mid('[data-act=use]')); await touch('touchEnd'); await wait(m, () => TEFL.game.mode.rations === 0);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => TEFL.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '4.2'); await ahead(m, 'explore');
    const y0 = await ev(m, () => TEFL.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(TEFL.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, '3.1'); await ahead(m, 'rite');
    await touch('touchStart', await mid('#ritecv')); await wait(m, () => TEFL.game.mode.vy > 0.2); await touch('touchEnd'); await wait(m, () => !TEFL.input.touch.held.size);

    await go(m, '8.2'); await ahead(m, 'trek');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => TEFL.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => TEFL.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=use]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="11"]'); await m.tap('[data-scene="11.2"]'); await playing(m, '11.2');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => TEFL.game.parley.log.length === 1);
    await m.context().close();
    console.log('touch: scrolling, dialogue, steer+hold, drink, cancel, look, task, settings, landscape, chapters, wits, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#cross'); await playing(p1, 'cross'); await wait(p1, () => TEFL.link.status === 'live');
    await ev(p1, () => { TEFL.game.god = true; TEFL.game.mode.join(100); TEFL.link.flush(); });
    await p2.click('#cross'); await playing(p2, 'cross'); await ev(p2, () => { TEFL.game.god = true; });
    for (const p of [p1, p2]) { await wait(p, () => TEFL.link.peers.size >= 1 && TEFL.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await wait(p2, () => TEFL.game.mode.d > 80); // caught up with the leader
    await wait(p1, () => TEFL.game.company && TEFL.game.mode.guides.every(a => a.hidden));
    await ev(p1, () => { TEFL.game.mode.hp = 40; });
    await wait(p2, () => !TEFL.link.world.storm.live);
    await p2.click('#share'); await wait(p1, () => TEFL.game.mode.hp >= 60);
    await wait(p1, () => TEFL.link.world.hearth > 0 || TEFL.link.world.embers > 0);
    await ev(p2, () => { TEFL.link.bump('p'); TEFL.game.mode.rations = 0; });
    await wait(p2, () => TEFL.link.world.cache > 0);
    await p2.keyboard.press('KeyE'); await wait(p2, () => TEFL.game.mode.rations === 1);
    await go(p2, '4.2'); await wait(p1, () => TEFL.link.here.length < TEFL.link.peers.size);
    if (!live) {
      await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, '4.2');
      await wait(p2, () => TEFL.link.here.length >= 1);
      await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => TEFL.link.here.length === 0);
      await p2.click('#resume'); await wait(p1, () => TEFL.link.here.length === 1);
    }
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, catch-up, company, shared water, campfire, common store, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => TEFL.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => TEFL.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '2.1'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('render')) {
    // Relief, decals, clutter, contact shadows and light shafts at the fuller settings.
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=high' });
    f.setDefaultTimeout(180000); await wait(f, () => window.__TRAILER__);
    for (const [level, id] of [['high', '7.2'], ['high', '11.5'], ['medium', '13.2'], ['low', '7.1']]) {
      const r = await f.evaluate(async ([level, id]) => {
        const A = window.__TRAILER__, V = A.view; if (V.R.level !== level) V.setQuality(level);
        await A.scene(id, { skip: 1 }); A.step(1 / 60);
        let shelled = 0, bits = 0, decals = 0;
        V.st.root.traverse(o => { if (o.geometry?.attributes.aShell) shelled++; else if (o.isInstancedMesh && o.material.customProgramCacheKey?.() === 'bits') bits += o.count; else if (o.renderOrder === 2 || o.renderOrder === 3) decals++; });
        const bad = V.R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length;
        // one invalid pixel in the sky would black out the light of the whole scene
        const invalid = rt => { if (!V.R.floatOK || !rt) return 0; const b = new Uint16Array(rt.width * rt.height * 4); V.R.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, b); let n = 0; for (const v of b) if ((v & 0x7c00) === 0x7c00) n++; return n; };
        return { shelled, bits, decals, bad, invalid: invalid(V.R.envRT) + invalid(V.R.post.scene), contacts: V.contacts.n, shafts: (V.R.post.shafts || []).length, env: !!V.R.scene.environment, dof: V.R.post.grade.uDof.value.y };
      }, [level, id]);
      assert.equal(r.bad, 0, `${id} shaders`); assert.equal(r.invalid, 0, `${id} invalid pixels`); assert.ok(r.env && r.shelled > 3 && r.bits > 0 && r.decals > 0 && r.contacts > 0, `${id} ${JSON.stringify(r)}`);
      if (id === '7.2' || id === '13.2') assert.ok(r.shafts > 0, `${id} shafts`);
    }
    await f.context().close();
    console.log('render: relief, decals, clutter, contact shadows and light shafts OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('8.2', { seed: 4, until: 'play', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
