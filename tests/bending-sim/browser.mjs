// Real mouse, keyboard and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
// FOURFOLD_ONLY=desktop,touch,coop,capture runs a subset.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FOURFOLD_URL ?? 'http://localhost:8766/games/bending-sim/';
const only = process.env.FOURFOLD_ONLY?.split(',');
const want = k => !only || only.includes(k);
const local = /^http:\/\/(localhost|127\.)/.test(url); // never publish test scores to a live board
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.ff?.b); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const at = (p, x, y) => peek(p, ([x, y]) => ff.R.project(x, ff.R.heightAt(x, y), y).slice(0, 2), [x, y]);
const fill = p => peek(p, () => { ff.b.players.get(ff.me).chi = 100; });
const frames = p => peek(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function stroke(p, pts, ms = 800, button = 'left') {
  const s = []; for (const [x, y] of pts) s.push(await at(p, x, y));
  await p.mouse.move(...s[0]); await p.mouse.down({ button });
  const n = Math.max(1, Math.round(ms / 50 / (s.length - 1 || 1)));
  if (s.length === 1) await p.waitForTimeout(ms);
  for (let i = 1; i < s.length; i++) for (let k = 1; k <= n; k++) { await p.mouse.move(s[i - 1][0] + (s[i][0] - s[i - 1][0]) * k / n, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * k / n); await p.waitForTimeout(50); }
  await p.mouse.up({ button });
  await wait(p, () => !ff.b.players.get(ff.me).s);
}
const raze = p => peek(p, () => { for (const f of ff.b.forges) while (!f.dead) { f.ward = 0; ff.b.hurtForge(f, 1e6, 'lava', ff.me); } });

try {
  if (want('desktop')) {
    const a = await open();
    assert.equal(await peek(a, () => !!ff.sound.ctx), false, 'no audio before a gesture');
    assert.equal(await a.title(), 'Fourfold · Labs');
    await a.click('#labs-open');
    await a.waitForSelector('#labs-feed:text("Live")');
    if (local) await a.check('#labs-publish');
    await a.click('#labs-close');

    // settings and remapping
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    assert.equal(await peek(a, () => ff.V.shakeK), 0);
    await a.click('#binds summary'); await a.click('[data-a=t4]'); await a.keyboard.press('KeyR');
    assert.match(await a.textContent('#bindNote'), /Blaze is now R/);
    await a.keyboard.press('Escape');
    await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#valleys'); await screen(a, 'select');
    assert.equal(await a.locator('.level').count(), 6); assert.equal(await a.locator('.level:disabled').count(), 5);
    await a.click('.level[data-level="0"]'); await screen(a, 'play');
    await wait(a, () => ff.sound.ctx?.state === 'running');
    await wait(a, () => !!ff.sound.cur, null, 40000);
    await peek(a, () => { ff.b.hold = true; });

    // follow the first lesson with the mouse: breach the dam
    await a.waitForSelector('#guide:visible');
    assert.match(await a.textContent('#guideText'), /Cleave/);
    assert.equal(await data(a, 'tech'), 'cleave');
    await stroke(a, [[87, 22], [92, 30], [98, 42]], 1500);
    assert.ok(await peek(a, () => ff.b.players.get(0).chi < 100));
    await wait(a, () => ff.b.forges[0].tally.flood > 50);
    await a.waitForSelector('#feed .toast');

    // remapped key, right-drag sister technique, switching mid-stroke
    await fill(a);
    await a.keyboard.press('KeyR'); assert.equal(await data(a, 'tech'), 'blaze');
    await a.click('#tech-raise'); assert.equal(await data(a, 'tech'), 'raise');
    const h0 = await peek(a, () => ff.b.sim.h[47 * 128 + 40]);
    await stroke(a, [[40, 42], [40, 52]], 1200);
    assert.ok(await peek(a, h0 => ff.b.sim.h[47 * 128 + 40] > h0 + 1, h0), 'a wall rises');
    await fill(a);
    await a.mouse.move(...await at(a, 70, 60)); await a.mouse.down({ button: 'right' });
    await wait(a, () => ff.b.players.get(0).s?.tech === 3);
    await a.keyboard.press('Digit2');
    await wait(a, () => ff.b.players.get(0).s?.tech === 1);
    await a.mouse.up({ button: 'right' });
    await wait(a, () => !ff.b.players.get(0).s);

    // keyboard only
    await fill(a);
    const cx = await peek(a, () => ff.cur.x);
    await a.keyboard.down('KeyA'); await a.keyboard.down('Space');
    await wait(a, cx => ff.cur.x < cx - 4 && ff.b.players.get(0).s, cx);
    await a.keyboard.up('Space'); await a.keyboard.up('KeyA');
    await wait(a, () => !ff.b.players.get(0).s);

    // zoom and pan
    await a.mouse.move(640, 320); await a.mouse.wheel(0, -300);
    await wait(a, () => ff.V.tzoom > 1.2);
    await a.click('#bZoomOut'); await a.click('#bZoomOut'); await a.click('#bZoomOut');
    await wait(a, () => ff.V.tzoom === 1);

    // fight a column: freeze, then shatter
    await fill(a);
    await peek(a, () => { for (let i = 0; i < 4; i++) { const u = ff.b.spawn('grunt', 30 + i, 60); u.stun = 30; u.wet = 30; } });
    await a.click('#tech-frost'); await stroke(a, [[31.5, 60]], 1000);
    await wait(a, () => ff.b.units.some(u => u.frozen > 0));
    await a.click('#tech-raise'); await stroke(a, [[31.5, 60]], 200);
    await wait(a, () => ff.b.byCause.shatter > 0);

    // refusal, then ascension
    await a.keyboard.press('KeyF');
    await peek(a, () => ff.b.addHarmony(500));
    await a.click('#bAscend');
    await wait(a, () => ff.b.ascend > 0 && document.getElementById('chiText').textContent === '∞');

    // field guide pauses the fight
    await a.click('#bCodex'); await a.click('[data-tab=codex]');
    assert.ok(await a.locator('#helpBody .entry:not(.unknown)').count() >= 1);
    let t = await peek(a, () => ff.b.t); await a.waitForTimeout(400);
    assert.equal(await peek(a, () => ff.b.t), t);
    await a.click('#helpMenu [data-close]');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    t = await peek(a, () => ff.b.t); await a.waitForTimeout(400);
    assert.equal(await peek(a, () => ff.b.t), t);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // victory, leaderboard, next valley, defeat, retry
    await raze(a); await screen(a, 'result');
    assert.equal(await a.textContent('#resTitle'), 'Victory');
    if (local) {
      await a.click('#labs-results');
      await a.waitForSelector('#labs-rows li[data-mine=true]');
      await a.click('#labs-close');
    }
    await a.click('#next'); await screen(a, 'play');
    assert.equal(await data(a, 'level'), '1');
    await a.keyboard.press('KeyN'); await wait(a, () => ff.b.wave === 1);
    await peek(a, () => { ff.b.hurtTemple(500, { x: 15, y: 42, kind: 'runner' }); });
    await screen(a, 'result');
    assert.match(await a.textContent('#resWhy'), /Outriders did the most harm/);
    await a.click('#again'); await screen(a, 'play');
    await wait(a, () => ff.b.score === 0 && ff.b.temple.hp === ff.b.temple.max);
    await a.click('#bPause'); await a.click('#quit'); await screen(a, 'title');

    // sandbox
    await a.click('#sandbox'); await screen(a, 'play');
    await a.click('#sandboxBar button:text("Send soldiers")'); await wait(a, () => ff.b.units.length >= 10);
    await a.click('#sandboxBar button:text("Call a storm")'); await wait(a, () => ff.b.sim.stats.rain > 0);
    await a.click('#sandboxBar button:text("Next valley")'); await wait(a, () => ff.b.def.id === 'reedwater');

    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#play span'), 'Continue');
    assert.match(await a.textContent('#playSub'), /Emberwood/);
    assert.equal(await peek(a, () => ff.prefs.keys.t4), 'KeyR');
    await a.context().close();
    console.log('desktop: audio, remap, lesson, mouse, keyboard, zoom, combat, ascend, pause, victory, defeat, sandbox, save OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help');
    await m.waitForSelector('#helpMenu[open]');
    await touch('touchStart', [195, 650]);
    for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await touch('touchEnd');
    await wait(m, () => document.getElementById('helpBody').scrollTop > 50);
    await m.tap('[data-tab=foes]'); assert.equal(await m.locator('#helpBody .entry').count(), 7);
    await m.tap('#helpMenu [data-close]');

    await m.tap('#play'); await screen(m, 'play');
    await peek(m, () => { ff.b.hold = true; });
    await m.tap('#guideSkip'); await m.waitForSelector('#guide', { state: 'hidden' });
    await m.tap('#tech-raise svg');
    assert.equal(await data(m, 'tech'), 'raise');
    // a tap casts
    await m.touchscreen.tap(195, 400);
    await wait(m, () => ff.b.stats.strokes === 1 && !ff.b.players.get(0).s);
    await fill(m);
    // drag with one thumb, switch technique with the other
    await touch('touchStart', [120, 350]);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', [120 + i * 10, 350]); await m.waitForTimeout(60); }
    await wait(m, () => ff.b.players.get(0).s?.tech === 2 && ff.b.players.get(0).s.dist > 3);
    await touch('touchStart', [180, 350], await mid('#tech-blaze', 1));
    await wait(m, () => ff.b.players.get(0).s?.tech === 4);
    await touch('touchMove', [200, 380], await mid('#tech-blaze', 1));
    await touch('touchEnd');
    await wait(m, () => !ff.b.players.get(0).s && ff.input.ptrs.size === 0);
    // pinch zooms the camera without bending or zooming the page
    const before = await peek(m, () => ff.b.stats.strokes);
    await touch('touchStart', [160, 400, 0], [230, 400, 1]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [160 - i * 8, 400, 0], [230 + i * 8, 400, 1]);
    await touch('touchEnd');
    await wait(m, () => ff.V.tzoom > 1.5);
    assert.equal(await peek(m, () => ff.b.stats.strokes), before);
    assert.equal(await peek(m, () => visualViewport.scale), 1);
    // a cancelled touch lets go
    await fill(m);
    await touch('touchStart', [200, 420]); await wait(m, () => ff.b.players.get(0).s);
    await touch('touchCancel'); await wait(m, () => !ff.b.players.get(0).s);

    await m.tap('#bPause svg'); await screen(m, 'paused');
    await m.tap('#pauseSettings'); await m.tap('#o-captions');
    assert.equal(await peek(m, () => ff.prefs.captions), true);
    await m.tap('#settingsMenu [data-close]');
    await m.tap('#resume'); await screen(m, 'play');
    await peek(m, () => ff.b.addHarmony(500));
    await m.tap('#bAscend'); await wait(m, () => ff.b.ascend > 0);

    for (const [width, height] of [[390, 844], [844, 390], [360, 640]]) {
      await m.setViewportSize({ width, height }); await wait(m, w => ff.R.cssW === w, width); await frames(m);
      for (const id of ['#tech-surge', '#tech-vortex', '#tech-cleave', '#bPause', '#bCodex']) {
        const [x, y] = await mid(id);
        assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable at ${width}x${height}`);
      }
    }
    await m.setViewportSize({ width: 390, height: 844 });
    await raze(m); await screen(m, 'result');
    await m.tap('#home'); await screen(m, 'title');
    await m.tap('#coop'); await screen(m, 'play');
    await m.waitForSelector('#net:text("Offline · AI ally")');
    await wait(m, () => document.querySelectorAll('#allies li').length === 2 && ff.b.stats.strokes > 0);
    await m.tap('#bPing'); await m.touchscreen.tap(195, 400);
    await wait(m, () => ff.V.pings.length === 1);
    await m.context().close();
    console.log('touch: scrolling, tap, drag, switch mid-stroke, pinch, cancel, settings, layouts, offline co-op OK');

    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc');
    assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
  }

  if (want('coop')) {
    const small = { viewport: { width: 800, height: 600 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#coop'); await screen(p1, 'play');
    await p1.waitForSelector('#net:text("Live · waiting for allies")');
    await wait(p1, () => ff.b.mirror && ff.b.tick > 5 && document.querySelectorAll('#allies li').length === 2);
    await p2.click('#coop');
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 benders")');
    for (const p of [p1, p2]) await wait(p, () => ff.b.mirror && ff.b.players.size === 2 && [...ff.b.players.values()].every(q => !q.bot));
    assert.equal(await peek(p1, () => ff.b.def.id), await peek(p2, () => ff.b.def.id));
    const me1 = await peek(p1, () => ff.me), me2 = await peek(p2, () => ff.me);
    assert.notEqual(me1, me2);
    // find open, dry, level ground near the middle
    const [x, y] = await peek(p1, () => {
      const s = ff.b.sim; let best = null, bd = 1e9;
      for (let y = 20; y < 60; y += 2) for (let x = 30; x < 98; x += 2) {
        let ok = true; s.disc(x, y, 6, j => { if (s.w[j] > 0 || s.lava[j] > 0 || s.ice[j] > 0 || s.lock[j] || Math.abs(s.h[j] - s.h[y * 128 + x]) > 2) ok = false; });
        const d = Math.hypot(x - 64, y - 40); if (ok && d < bd) { bd = d; best = [x, y]; }
      }
      return best ?? [64, 50];
    });
    for (const p of [p1, p2]) await peek(p, () => { window.seen = []; const h = ff.V.handle.bind(ff.V); ff.V.handle = e => { seen.push(e.k); h(e); }; });
    await frames(p1); await frames(p2);
    const i = y * 128 + x, h0 = await peek(p2, i => ff.b.sim.h[i], i);
    // p1 raises a pillar; p2 sees it and answers with frost beside it
    await p1.keyboard.press('Digit3'); await p2.keyboard.press('Digit2');
    await p1.mouse.move(...await at(p1, x, y)); await p1.mouse.down();
    await wait(p2, id => ff.b.players.get(id).s?.tech === 2, me1);
    await p2.mouse.move(...await at(p2, x + 4, y)); await p2.mouse.down();
    for (const p of [p1, p2]) await wait(p, () => seen.includes('link'));
    await p1.waitForTimeout(800);
    await p1.mouse.up(); await p2.mouse.up();
    await wait(p2, ([i, h0]) => ff.b.sim.h[i] > h0 + 1.5, [i, h0]);
    for (const p of [p1, p2]) await wait(p, () => ff.b.score >= 100 && [...ff.b.players.values()].every(q => !q.s));
    // a ping crosses over
    await p2.mouse.move(...await at(p2, x, y)); await p2.keyboard.press('KeyG');
    await wait(p1, () => seen.includes('ping'));
    // both see the same invaders
    for (const p of [p1, p2]) await wait(p, () => ff.b.wave >= 1 && ff.b.units.length > 0, null, 40000);
    let shared = false;
    for (let k = 0; k < 20 && !shared; k++) {
      const ids = await peek(p1, () => ff.b.units.map(u => u.id));
      shared = await peek(p2, ids => ff.b.units.some(u => ids.includes(u.id)), ids);
      if (!shared) await p2.waitForTimeout(250);
    }
    assert.ok(shared, 'both see the same invaders');
    // pausing frees the seat and an AI ally steps in; resuming rejoins
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => ff.session.humans === 1 && [...ff.b.players.values()].some(q => q.bot));
    const round = await peek(p1, () => ff.session.round);
    await p2.click('#resume');
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 benders")');
    await wait(p2, () => ff.b.mirror);
    await wait(p2, ([i, h0, round]) => ff.session.round !== round || ff.b.sim.h[i] > h0 + 1, [i, h0, round]);
    await p2.keyboard.press('Escape'); await p2.click('#quit'); await screen(p2, 'title');
    await wait(p1, () => ff.session.humans === 1);
    await p2.context().close();
    await p1.keyboard.press('Escape'); await p1.click('#quit'); await screen(p1, 'title');
    await p1.context().close();
    console.log('co-op: join, shared strokes, resonance, shared terrain, ping, shared invaders, pause and rejoin OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=0' });
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(() => {
      const T = window.__TRAILER__;
      T.reset({ map: 1, seed: 4, skip: 2 });
      T.column('grunt', 70, 30, 80, 28, 6); T.cast(4, [[72, 22], [76, 34]], 1); T.cast(7, [[74, 28], [80, 28]], 1, 1);
      T.camera({ x: 76, z: 28, dist: 60, yaw: 0.3, pitch: 0.7 });
      T.step(1 / 20, 50);
      return { s: T.state(), ev: T.events().map(e => e.k) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.ev.includes('cast') && one.ev.includes('rx'));
    assert.deepEqual(one, two);
    assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
