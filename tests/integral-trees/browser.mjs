// Real keyboard, mouse and multi-touch input, voices, saved progress, two live profiles,
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
// ONLY=desktop,resume,touch,live,graphics,capture runs a subset.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.INTEGRAL_URL ?? 'http://localhost:8766/games/integral-trees/';
const only = process.env.ONLY?.split(',');
const want = k => !only || only.includes(k);
const local = /^http:\/\/(localhost|127\.)/.test(url); // never publish test scores to a live board
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 500 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]:not([data-loading])`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const frames = p => peek(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.IT); }
  return p;
}
const go = async (p, c, b = 0) => { await peek(p, ([c, b]) => { IT.startChapter(c, b); }, [c, b]); await wait(p, ([c, b]) => IT.screen === 'play' && !IT.busy && IT.ch?.n === c && IT.ch.i === b, [c, b]); };
const aim = (p, i = 0) => peek(p, async i => { const M = await import('./core/math.js'), c = IT.ch, o = c.objectives()[i]; c.me.q = M.qlook(M.sub(o.p, c.me.p)); c.me.pq = [...c.me.q]; }, i);
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
// Let the autopilot finish the chapter at once, leaving the last step to the game.
const finish = async p => {
  await peek(p, () => {
    const c = IT.ch; c.quick = true; if (c.line) c.line.dur = 0;
    for (let i = 0; i < 40000 && c.state !== 'done'; i++) { c.sim.god = true; IT.autopilot(c, 1 / 30); c.sim.step(1 / 30); c.sim.events.length = 0; c.events = c.events.filter(e => e.k === 'done'); }
  });
  await screen(p, 'result');
};
const win = async p => { await peek(p, () => { IT.war.m.score[IT.war.me.team] = 1; IT.war.m.end(); }); await screen(p, 'result'); };
const pause = async p => { await p.keyboard.press('Escape'); await screen(p, 'paused'); };

try {
  if (want('desktop')) {
    const a = await open();
    assert.equal(await peek(a, () => !!IT.sound.ctx), false, 'no audio before a gesture');
    assert.match(await a.title(), /The Integral Trees/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")');
    if (local) await a.check('#labs-publish');
    await a.click('#labs-close');

    await a.click('#settings');
    await a.fill('#o-voice', '0.5'); await a.fill('#o-shake', '0'); await a.fill('#o-dof', '0.5');
    assert.deepEqual(await peek(a, () => [IT.sound.vol.voice, IT.view.opts.shake, IT.view.opts.dof]), [0.5, 0, 0.5]);
    await a.click('#k-dash'); await a.keyboard.press('KeyB'); assert.match(await a.textContent('#k-dash'), /B/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    // the prologue, voiced
    await a.click('#play'); await screen(a, 'play');
    await wait(a, () => IT.sound.ctx?.state === 'running');
    await wait(a, () => IT.sound.voices.now?.src && document.getElementById('sub').classList.contains('on'));
    assert.match(await a.textContent('#line'), /Smoke Ring/);
    await wait(a, () => !!IT.sound.cur);
    await peek(a, () => { window.q0 = [...IT.ch.me.q]; });
    await hold(a, 'ArrowLeft', () => IT.ch.me.q.some((v, i) => Math.abs(v - q0[i]) > 0.05));
    if (!(await peek(a, () => IT.input.locked))) { await a.mouse.click(640, 360); await wait(a, () => IT.input.locked || IT.input.noLock); }
    await peek(a, () => { window.q0 = [...IT.ch.me.q]; });
    await a.mouse.move(700, 360); await a.mouse.move(800, 380, { steps: 5 });
    await wait(a, () => IT.ch.me.q.some((v, i) => Math.abs(v - q0[i]) > 0.02));
    await a.keyboard.press('Enter'); await wait(a, () => !/dying star/.test(IT.ch.line?.text || ''));
    for (let i = 0; i < 3; i++) { await aim(a); await wait(a, i => IT.ch.tasks[0].n > i, i); }
    await pause(a); assert.ok(await peek(a, () => !IT.sound.voices.speaking), 'voices pause too');
    await a.click('#resume'); await screen(a, 'play');
    await finish(a); assert.equal(await a.textContent('#rkicker'), 'Prologue complete');
    assert.ok(+(await a.getAttribute('#result', 'data-score')) > 0);
    await a.click('#rgo'); await wait(a, () => IT.screen === 'play' && IT.ch?.n === 1);

    // flight and combat with keyboard and mouse
    await hold(a, 'KeyW', () => Math.hypot(...IT.ch.me.v) > 8);
    await hold(a, 'ShiftLeft', () => IT.ch.me.jetting);
    await a.keyboard.press('KeyB'); await wait(a, () => IT.ch.me.dashCd > 0);
    if (!(await peek(a, () => IT.input.locked))) { await a.mouse.click(640, 360); await wait(a, () => IT.input.locked); }
    await a.mouse.down(); await wait(a, () => IT.ch.me.cd > 0); await a.mouse.up();
    await a.keyboard.press('KeyT'); await wait(a, () => IT.view.third); await a.keyboard.press('KeyT'); await wait(a, () => !IT.view.third);
    await peek(a, () => { const b = IT.ch.sim.bodies.find(b => b.lore); IT.ch.me.p = [...b.p]; });
    await a.waitForSelector('#feed .gold');
    await go(a, 1, 3); await peek(a, () => { const c = IT.ch, b = c.active[0].items[0]; c.sim.god = true; c.me.p = c.w.free([b.p[0], b.p[1], b.p[2] + 40], 3); });
    await aim(a); await hold(a, 'KeyR', () => IT.ch.tasks[0].done);
    await a.waitForSelector('#boss:not([hidden])');
    await peek(a, () => { IT.ch.sim.god = false; IT.ch.sim.kill(IT.ch.me, null, 'x'); });
    await a.waitForSelector('#prompt:text("fallen")'); await wait(a, () => IT.ch.state === 'play' && IT.ch.me.alive);
    await pause(a); await a.click('#skipbeat'); await wait(a, () => IT.ch.state === 'end' || IT.ch.i === 4);
    await pause(a); await a.click('#quit'); await screen(a, 'title');
    await a.click('#journal'); await screen(a, 'journal'); assert.equal(await a.locator('.entry:not(.lost)').count(), 1); await a.keyboard.press('Escape');

    // offline skirmish and the leaderboard
    await a.click('#skirmish'); await screen(a, 'warmenu');
    await a.click('#classes [data-v="light"]'); await a.click('#sides [data-v="1"]'); await a.click('#gosolo'); await screen(a, 'play');
    assert.deepEqual(await peek(a, () => [IT.war.me.cls, IT.war.me.team]), ['light', 1]);
    await a.waitForSelector('#net:text("Offline")');
    await a.keyboard.press('Digit2'); await wait(a, () => IT.war.me.wi === 1);
    await a.keyboard.press('Digit5'); await wait(a, () => IT.war.m.orders[1]?.c === 'defend');
    await pause(a); await a.click('#pcalls [data-v="0"]'); await wait(a, () => IT.war.m.orders[1]?.c === 'attack');
    await pause(a); await a.click('#switch'); await wait(a, () => IT.war.me.team === 0);
    await peek(a, () => { IT.war.me.p = [...IT.war.m.flags[1].home]; }); await wait(a, () => IT.war.me.carryFlag || IT.war.m.flags[1].state);
    await peek(a, () => { IT.war.me.p = [...IT.war.m.flags[0].home]; }); await wait(a, () => IT.war.m.score[0] >= 1);
    await win(a); assert.equal(await a.textContent('#rtitle'), 'Victory');
    await a.click('#rquit'); await screen(a, 'title');
    if (local) {
      await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]');
      await a.selectOption('#labs-category', 'chapter-v1'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    }
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue'); assert.match(await a.textContent('#record'), /1\/23 chapters · Chapter 1: Quinn Tuft · 1\/1 battles won/);
    assert.equal(await peek(a, () => IT.prefs.keys.dash[0]), 'KeyB');
    await a.context().close();
    console.log('desktop: audio, voices, settings, remap, mouse, keyboard, flight, combat, falling, journal, skirmish, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await r.waitForSelector('.labs-offline');
    await r.click('#chapters'); assert.equal(await r.locator('.ch').count(), 23);
    await r.click('[data-ch="9"]'); await screen(r, 'play');
    await peek(r, () => { IT.ch.score = 321; IT.ch.enter(2); }); await wait(r, () => IT.save.beat === 2);
    await r.reload(); await screen(r, 'title');
    assert.match(await r.textContent('#playsub'), /Chapter 9: The Raft · part 3 of 5/);
    await r.click('#play'); await wait(r, () => IT.screen === 'play' && IT.ch.n === 9 && IT.ch.i === 2 && IT.ch.score === 321);
    await go(r, 22, 6); await finish(r); assert.equal(await r.textContent('#rgolabel'), 'To the skirmish');
    await r.click('#rgo'); await screen(r, 'warmenu'); await r.click('#golive'); await screen(r, 'play');
    await r.waitForSelector('#net:text("Offline")'); await wait(r, () => IT.war.sim.t > 1);
    await r.context().close();
    console.log('resume: same moment and score after reload, end of the story, offline live play OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b && b.width >= 43.5 && b.height >= 43.5, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await screen(m, 'chapters');
    await touch('touchStart', [195, 700]); for (let y = 690; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.tap('#chaptermenu [data-back]');
    await m.tap('#skirmish'); await m.tap('#gosolo'); await screen(m, 'play');
    await peek(m, () => { IT.war.me.shield = 999; IT.prefs.autoFire = false; });
    // steer, jet and look all at once
    const [x, y] = await mid('#stick'); const S = [x, y - 50, 0], J = await mid('[data-act=jet]', 1);
    await touch('touchStart', [x, y, 0]); await touch('touchMove', [x, y - 25, 0]); await touch('touchMove', S);
    await wait(m, () => IT.war.me.in.mz > 0.5);
    await touch('touchStart', S, J); await wait(m, () => IT.war.me.jetting && IT.war.me.in.mz > 0.5);
    await peek(m, () => { window.q0 = [...IT.war.me.q]; });
    await touch('touchStart', S, J, [300, 400, 2]); for (let i = 1; i <= 5; i++) await touch('touchMove', S, J, [300 - i * 10, 400, 2]);
    await wait(m, () => IT.war.me.q.some((v, i) => Math.abs(v - q0[i]) > 0.05));
    assert.equal(await peek(m, () => visualViewport.scale), 1);
    await touch('touchEnd'); await wait(m, () => !IT.input.touch.y && !IT.input.touch.held.size);
    // fire while steering with the same thumb; a cancelled touch lets go
    const F = await mid('#t-fire', 3); await touch('touchStart', F); await wait(m, () => IT.war.me.ammo[0] < 20);
    await touch('touchCancel'); await wait(m, () => !IT.input.touch.held.size);
    await m.tap('[data-act=swap]'); await wait(m, () => IT.war.me.wi === 1);
    await m.tap('#q-cam svg'); await wait(m, () => IT.view.third);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-subs'); assert.equal(await peek(m, () => IT.hud.subs), false); await m.tap('#o-subs');
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => document.getElementById('hud').dataset.lay === 'short'); await frames(m);
    const [x2, y2] = await mid('#stick'); await touch('touchStart', [x2, y2]); await touch('touchMove', [x2 + 50, y2]); await wait(m, () => IT.war.me.in.mx > 0.5); await touch('touchEnd');
    await win(m); await m.tap('#rquit'); await screen(m, 'title');
    await m.context().close();

    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    console.log('touch: scrolling, taps, simultaneous controls, cancel, settings, rotation, text entry OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    for (const p of [p1, p2]) await wait(p, () => IT.link.client);
    await p1.click('#skirmish'); await p1.click('#golive'); await screen(p1, 'play');
    await p1.waitForSelector('#net:text("Live · waiting for rivals")');
    await p2.click('#skirmish'); await p2.click('#golive');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 players")'); await wait(p, () => IT.war.mirror && !IT.busy && IT.war.m.players.length === 10); }
    const s1 = await peek(p1, () => IT.war.me.seat), s2 = await peek(p2, () => IT.war.me.seat);
    assert.notEqual(await peek(p1, () => IT.war.me.team), await peek(p2, () => IT.war.me.team));
    for (const p of [p1, p2]) await peek(p, () => { window.seen = []; const h = IT.view.onEvent.bind(IT.view); IT.view.onEvent = (e, s) => { seen.push(e); h(e, s); }; });
    const y0 = await peek(p1, () => IT.war.me.p[1]);
    await hold(p1, 'Space', y => IT.war.me.p[1] > y + 15, y0);
    await wait(p2, ([s, y]) => IT.war.m.players.find(b => b.seat === s).p[1] > y + 12, [s1, y0]);
    await p1.keyboard.press('KeyJ'); await wait(p2, s => seen.some(e => e.k === 'fire' && IT.war.sim.get(e.id)?.seat === s), s1);
    await p2.keyboard.press('Digit4'); await wait(p2, () => seen.some(e => e.k === 'call'));
    await wait(p1, () => IT.war.me.shield <= 0);
    await peek(p1, s => IT.war.m.report(IT.war.m.players.find(b => b.seat === s), 40), s2);
    await wait(p2, () => IT.war.me.hp <= IT.war.me.max - 40);
    await peek(p1, s => IT.war.m.report(IT.war.m.players.find(b => b.seat === s), 150), s2);
    await wait(p2, () => !IT.war.me.alive); await wait(p1, () => IT.war.me.kills === 1);
    await wait(p2, () => IT.war.me.alive && IT.war.me.hp === IT.war.me.max);
    // pausing frees the seat; resuming rejoins
    await pause(p2); await wait(p1, () => !IT.war.mirror); await p1.waitForSelector('#net:text("Live · waiting for rivals")');
    await p2.click('#resume'); for (const p of [p1, p2]) await wait(p, () => IT.war.mirror && !IT.busy);
    for (const p of [p2, p1]) { await pause(p); await p.click('#quit'); await screen(p, 'title'); await p.context().close(); }
    console.log('live: waiting, shared match, movement, fire, orders, hits, respawn, pause and rejoin OK');
  }

  if (want('graphics')) {
    // Every quality path compiles: relief, occlusion, bounce light, volumetrics and depth of field.
    const g = await open({ viewport: { width: 480, height: 270 } }, { offline: true });
    await wait(g, () => IT.demo);
    const lit = () => peek(g, () => {
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
      IT.view.fade = 0; IT.view.draw(null, 1, 0.016, { focus: 50, aperture: 1 }); IT.view.draw(null, 1, 0.016, { focus: 50, aperture: 1 });
      x.drawImage(document.getElementById('scene'), 0, 0, 32, 32);
      const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072;
    });
    assert.ok(await lit() > 10);
    for (const q of ['medium', 'high']) {
      await peek(g, async q => { const R = IT.view.R; R.setQuality(q); await IT.view.load(IT.demo.w, 'gold'); }, q);
      assert.ok(await lit() > 10, q);
      assert.ok(await peek(g, () => !!IT.view.R.scene.environment && IT.view.R.sun.castShadow));
    }
    assert.ok(await peek(g, () => !!IT.view.R.post.vol && !!IT.view.R.post.giRT));
    await g.context().close();
    console.log('graphics: minimal, medium and high render OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.trailer);
    const shoot = () => f.evaluate(async () => {
      await trailer.setup({ arena: 1, seed: 4, skip: 12, hud: true }); trailer.skip(3); trailer.step();
      return { p: trailer.war.m.players.map(b => b.p.map(Math.round)), log: trailer.log.map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.log.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    // People face the way their body does: right shoulder on the right of the forward axis.
    const facing = await f.evaluate(async () => {
      await trailer.setup({ ch: 21, beat: 'kendy', script: () => {} });
      const at = (e, n) => e.g.worldToLocal(e.fig.bone(n).getWorldPosition(new trailer.THREE.Vector3()));
      return [...trailer.view.ents.values()].filter(e => e.holder && e.fig).map(e => at(e, 'upperArmR').x - at(e, 'upperArmL').x);
    });
    assert.ok(facing.length > 2 && facing.every(x => x > 0.1), `people face forward: ${facing}`);
    await f.context().close();
    console.log('capture: deterministic and offline, people face forward OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
