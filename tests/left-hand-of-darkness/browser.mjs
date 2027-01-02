// Real keyboard, mouse and multi-touch input, two live profiles, autosave and
// resume, leaderboard, offline play, deterministic capture and the richer render presets.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.LHD_URL ?? 'http://localhost:8766/games/left-hand-of-darkness/';
const only = process.env.ONLY, live = !!process.env.LHD_SMOKE; // smoke runs publish no scores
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.LHD); }
  return p;
}
const playing = (p, id) => wait(p, id => LHD.screen === 'play' && LHD.game && (!id || document.body.dataset.scene === id) && document.body.dataset.mode, id);
const go = async (p, id) => { await ev(p, id => { LHD.launch(id === 'cross' ? 200 : LHD.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { LHD.game.god = true; }); };
// Hurry past dialogue to the next thing that needs the player.
const ahead = (p, kind) => wait(p, kind => { const g = LHD.game; if (g.talk) g.skipTalk(); if (g.wait > 0) g.wait = 0.001; return g.kind === kind && document.body.dataset.mode === kind; }, kind);
const toSpot = p => ev(p, () => { const g = LHD.game, s = g.openSpots.find(s => s.sp.steps.some(x => x.t === 'say')) || g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
const end = p => ev(p, () => { const g = LHD.game; g.add(500); g.talk = g.choice = g.mode = g.explore = g.parley = null; g.finish(); });
const good = p => ev(p, () => LHD.game.choice.opts.findIndex(o => o.g > 0));

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!LHD.sound.c), false, 'no audio before a gesture');
    assert.equal(await a.textContent('#playlabel'), 'Begin');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, '1.1');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => LHD.view.opts.shake), 0);
    await wait(a, () => LHD.sound.c?.state === 'running' && LHD.sound.say);
    const first = await a.textContent('#talktext'); assert.ok(first.length > 20);
    await wait(a, () => LHD.game.talk.t > 0.3); await a.keyboard.press('Space'); await wait(a, f => document.getElementById('talktext').textContent !== f, first);
    await a.keyboard.press('KeyX'); await ahead(a, 'march');
    await a.keyboard.down('KeyD'); await wait(a, () => LHD.game.mode.off > 0.8); await a.keyboard.up('KeyD');
    await end(a); await playing(a, '1.2');

    // walking, looking, interacting
    await go(a, '1.4'); await ahead(a, 'explore');
    const [x0, z0] = await ev(a, () => [LHD.game.p.x, LHD.game.p.z]);
    await a.keyboard.down('KeyW'); await wait(a, ([x, z]) => Math.hypot(LHD.game.p.x - x, LHD.game.p.z - z) > 1, [x0, z0]); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => LHD.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(LHD.view.yaw - y) > 0.2, y0);
    await a.waitForSelector('#targets button');
    await toSpot(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open]');
    if (!await a.locator('#jbody .entry').count()) await a.click('#jbody button');
    await a.waitForSelector('#jbody .entry'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => LHD.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => LHD.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // parley, then leave and come back to the same round
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 20);
    await a.click('[data-scene="1.5"]'); await playing(a, '1.5');
    await a.click('#skiptalk'); await a.waitForSelector('#choices button');
    await a.click('#insight'); await a.waitForSelector('#choices button.sure');
    await a.keyboard.press(`Digit${await good(a) + 1}`); await wait(a, () => LHD.game.parley.score === 1);
    await ahead(a, 'choice');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#playsub'), /By the hearth/);
    await a.click('#play'); await playing(a, '1.5');
    assert.deepEqual(await ev(a, () => [LHD.game.parley.i, LHD.game.parley.score]), [1, 1]);
    await a.click('#choices button >> nth=0'); await wait(a, () => LHD.game.parley.log.length === 2);

    // hauling, failing, retrying
    await go(a, '18.3'); await ahead(a, 'trek');
    await a.keyboard.down('KeyW'); await wait(a, () => LHD.game.mode.d > 2); await a.keyboard.up('KeyW');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => LHD.game.mode.bracing); await a.keyboard.up('ShiftLeft');
    await ev(a, () => { LHD.game.mode.hp = 40; }); await a.keyboard.press('KeyE'); await wait(a, () => LHD.game.mode.rations === 0 && LHD.game.mode.hp > 60);
    await ev(a, () => LHD.game.mode.join(80));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#play'); await playing(a, '18.3');
    assert.ok(await ev(a, () => LHD.game.mode.d >= 79), 'resumed partway along the haul');
    await ev(a, () => LHD.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => LHD.screen === 'play' && !LHD.game.failed && LHD.game.fails === 1);

    // a trial held with the mouse, a duel, skis
    await go(a, '11.2'); await ahead(a, 'rite');
    const r = await a.locator('#ritecv').boundingBox();
    await a.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await a.mouse.down(); await wait(a, () => LHD.game.mode.vy > 0.2); await a.mouse.up();
    await go(a, '9.4'); await ahead(a, 'duel');
    await a.keyboard.press('Space'); await wait(a, () => LHD.game.p.act === 'strike' || LHD.game.p.key > 0);
    await go(a, '16.1'); await ahead(a, 'ski');
    await a.keyboard.press('Space'); await wait(a, () => LHD.game.mode.cd > 0);

    await go(a, '20.6'); await end(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/107 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: voice, settings, movement, look, dialogue, journal, pause, chapters, parley, resume, haul, retry, trial, duel, ski, ending, saves OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    // a tap during a fling only stops the fling
    await ev(m, () => new Promise(done => { const e = document.querySelector('#dlg-help .scroll'); let y = -1, still = 0; const f = () => { still = e.scrollTop === y ? still + 1 : 0; y = e.scrollTop; if (still > 5) done(); else setTimeout(f, 60); }; f(); }));
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, '1.1');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => LHD.game.talk?.t > 0.3); const l0 = await ev(m, () => LHD.game.talk.l.id);
    await m.tap('#next'); await wait(m, l => LHD.game.talk?.l.id !== l, l0);

    // steer and brace at once
    await go(m, '18.3'); await ahead(m, 'trek');
    const alt = await mid('[data-act=alt]', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [90, 630]); await touch('touchMove', [95, 600]);
    await wait(m, () => LHD.game.mode.started && LHD.game.mode.v > 0.5);
    await touch('touchStart', [95, 600], alt);
    await wait(m, () => LHD.game.mode.bracing && LHD.input.touch.y > 0.5);
    assert.equal(await m.getAttribute('[data-act=alt]', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => LHD.input.touch.y === 0 && !LHD.input.touch.held.size && !LHD.game.mode.bracing);
    await ev(m, () => { LHD.game.mode.hp = 40; });
    await touch('touchStart', await mid('[data-act=use]')); await touch('touchEnd'); await wait(m, () => LHD.game.mode.rations === 0);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => LHD.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, '1.4'); await ahead(m, 'explore');
    const y0 = await ev(m, () => LHD.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(LHD.view.yaw - y) > 0.2, y0);
    await toSpot(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));

    await go(m, '11.2'); await ahead(m, 'rite');
    await touch('touchStart', await mid('#ritecv')); await wait(m, () => LHD.game.mode.vy > 0.2); await touch('touchEnd'); await wait(m, () => !LHD.input.touch.held.size);

    await go(m, '18.3'); await ahead(m, 'trek');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => LHD.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => LHD.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=use]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="15"]'); await m.tap('[data-scene="15.1"]'); await playing(m, '15.1');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => LHD.game.parley.log.length === 1);
    await m.context().close();
    console.log('touch: scrolling, dialogue, steer+brace, eat, cancel, look, trial, settings, landscape, chapters, parley, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#cross'); await playing(p1, 'cross'); await wait(p1, () => LHD.link.status === 'live');
    await ev(p1, () => { LHD.game.god = true; LHD.game.mode.join(100); LHD.link.flush(); });
    await p2.click('#cross'); await playing(p2, 'cross'); await ev(p2, () => { LHD.game.god = true; });
    for (const p of [p1, p2]) { await wait(p, () => LHD.link.peers.size >= 1 && LHD.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await wait(p2, () => LHD.game.mode.d > 80); // caught up with the leader
    await wait(p1, () => LHD.game.company && LHD.game.mode.guides.every(a => a.hidden));
    await ev(p1, () => { LHD.game.mode.hp = 40; });
    await wait(p2, () => !LHD.link.world.storm.live);
    await p2.click('#share'); await wait(p1, () => LHD.game.mode.hp >= 60);
    await wait(p1, () => LHD.link.world.hearth > 0 || LHD.link.world.embers > 0);
    await ev(p2, () => { LHD.link.bump('p'); LHD.game.mode.rations = 0; });
    await wait(p2, () => LHD.link.world.cache > 0);
    await p2.keyboard.press('KeyE'); await wait(p2, () => LHD.game.mode.rations === 1);
    await go(p2, '1.4'); await wait(p1, () => LHD.link.here.length < LHD.link.peers.size);
    if (!live) {
      await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, '1.4');
      await wait(p2, () => LHD.link.here.length >= 1);
      await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => LHD.link.here.length === 0);
      await p2.click('#resume'); await wait(p1, () => LHD.link.here.length === 1);
    }
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, catch-up, company, shared warmth, hearth, common cache, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => LHD.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => LHD.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, '1.5'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('18.3', { seed: 4, until: 'play', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // every richer preset compiles its shaders and draws a lit picture, indoors and out
    for (const q of ['low', 'medium', 'high']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      f.setDefaultTimeout(180000); await wait(f, () => window.__TRAILER__);
      for (const id of ['4.4', '7.1']) {
        const r = await f.evaluate(async id => {
          const A = window.__TRAILER__; await A.scene(id, { warm: 0.2 }); A.step(1 / 60);
          const v = A.view, R = v.R, gl = R.gl, px = new Uint8Array(R.w * R.h * 4);
          R.render(1 / 60, v.focus); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
          const bad = R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).map(p => p.cacheKey);
          return { mean: sum / (px.length / 4) / 3, bad, dressed: v.st.dressed?.decals.length || 0, shades: v.shades?.n || 0, beams: R.beams.length, lit: !!R.post.rayRT && !!R.post.aoRT && R.q.dof > 0 };
        }, id);
        assert.deepEqual(r.bad, [], `${q} ${id}`); assert.ok(r.mean > 12 && r.mean < 240, `${q} ${id} brightness ${r.mean}`);
        assert.ok(r.dressed > 0 && r.shades > 0, `${q} ${id} dressing`); if (id === '4.4') assert.ok(r.beams > 0); assert.ok(r.lit, `${q} post effects`);
      }
      // a falling cinder bursts into view, dims with flashes off and clears away
      const c = await f.evaluate(() => {
        const A = window.__TRAILER__, v = A.view, R = v.R, g = A.game, gl = R.gl;
        const read = () => { const px = new Uint8Array(R.w * R.h * 4); R.render(0, v.focus); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        const at = R.cam.getWorldDirection(new A.THREE.Vector3()).multiplyScalar(9).add(R.cam.position);
        const burst = flash => {
          v.opts.flash = flash; R.flashes = []; v.fx.clear(); v.fx.update(0);
          const before = read();
          v.handle(g, { type: 'cinder', x: at.x, y: at.y - 2.4, z: at.z }); v.fx.update(0.2);
          const lit = R.flashes.length, after = read(); let gain = 0;
          for (let i = 0; i < after.length; i += 4) gain += Math.max(0, after[i] - before[i]);
          v.fx.update(3);
          return { lit, gain: gain / (after.length / 4), left: v.fx.temp.filter(t => t.blast).length };
        };
        const full = burst(1), calm = burst(0);
        return { full, calm, bad: R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length };
      });
      assert.equal(c.bad, 0, `${q} burst shader`); assert.ok(c.full.gain > 1, `${q} burst shows ${c.full.gain}`);
      assert.ok(c.calm.gain < c.full.gain && c.calm.lit === 0, `${q} burst dims with flashes off`); assert.equal(c.full.left + c.calm.left, 0, `${q} burst clears`);
      await f.context().close();
    }
    console.log('render: low, medium and high presets and cinder bursts OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
