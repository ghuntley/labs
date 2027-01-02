// Real keyboard, mouse and multi-touch input, voices, saves, layout on every screen shape,
// two live profiles, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
// SB_URL picks the server, SB_SMOKE=1 publishes no scores, ONLY=desk,touch picks parts, WEBKIT=1 runs the Safari checks.
import assert from 'node:assert/strict';
import { pw, chrome, GL } from './tools/browser.mjs';
const { chromium, webkit, devices } = pw();
const url = process.env.SB_URL ?? 'http://localhost:8766/games/spaceballs/';
const WK = process.env.WEBKIT, only = process.env.ONLY ?? (WK ? 'safari' : null), smoke = !!process.env.SB_SMOKE;
const browser = WK ? await webkit.launch(WK === '1' ? {} : { executablePath: WK }) : await chromium.launch({ executablePath: chrome(), args: ['--no-sandbox', '--ignore-gpu-blocklist', ...GL] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const B = { talk: 0, walk: 1, choose: 2, act: 3, meter: 4, lanes: 5, keys: 6, press: 7, fail: 8 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (only ? only.split(',').includes(k) : k !== 'safari');
async function open(opts = desk, { offline = false, query = '?q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'menu');
  return p;
}
const playing = (p, ch, i) => wait(p, ([ch, i]) => { const g = __SB__.g; return __SB__.screen === 'play' && g && !g.loading && g.setId && (!ch || g.ch.id === ch) && (i === undefined || g.sceneI === i); }, [ch, i]);
const bench = async (p, k) => { await ev(p, i => { __SB__.bench(i); }, B[k]); await playing(p, 'bench', B[k]); };
const done = (p, k) => wait(p, k => __SB__.g.vars.done === k, k);
const go = async (p, ch, i = 0) => { await ev(p, ([ch, i]) => { __SB__.launch(ch, i); }, [ch, i]); await playing(p, ch, i); };
const pos = p => ev(p, () => [__SB__.g.player.x, __SB__.g.player.z]);
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => Math.hypot(__SB__.g.player.x - x, __SB__.g.player.z - z) > d, [x, z, d]);
const finish = p => ev(p, () => { const g = __SB__.g; g.award(2500, 'test'); g.sceneI = g.ch.scenes.length - 1; g.clearState(); g.next(); });
const voiced = p => ev(p, () => Object.keys(__SB__.g.durs).length > 0);
const frames = (p, n = 3) => ev(p, n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);

// Text across the middle of the picture, off the screen, or controls out of reach.
const layout = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, hud = document.getElementById('hud'), bad = [], core = [W * 0.38, H * 0.4, W * 0.62, H * 0.6];
  const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).opacity !== '0' && !e.closest('#titlecard:not(.on)');
  const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.right > core[0] && r.left < core[2] && r.bottom > core[1] && r.top < core[3]) { bad.push('middle: ' + n.data.slice(0, 40)); break; }
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { bad.push('offscreen: ' + n.data.slice(0, 40)); break; }
    }
  }
  for (const b of hud.querySelectorAll('button, #cue')) {
    if (!seen(b)) continue; const r = b.getBoundingClientRect();
    if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) bad.push('covered: ' + (b.id || b.textContent.slice(0, 30)));
  }
  const boxes = ['#tl', '#tr .row', '#bottom > *', '#panel', '#screenbox', '.tb', '#skip', '#slate'].flatMap(s => [...document.querySelectorAll(s)]).filter(seen).map(e => [e.id || e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [n, a] = boxes[i], [m, b] = boxes[j]; if (a.left < b.right - 3 && b.left < a.right - 3 && a.top < b.bottom - 3 && b.top < a.bottom - 3) bad.push(`overlap: ${n} ${m}`); }
  return bad;
});

try {
  if (want('desk')) {
    const a = await open();
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#mSettings'); await a.fill('[data-k=shake]', '0'); await a.fill('[data-k=voice]', '0.8');
    await a.keyboard.press('Escape'); await screen(a, 'menu');
    assert.equal(await ev(a, () => __SB__.V.opts.shake), 0);
    await a.click('#mHelp'); await a.waitForSelector('#helpBody kbd'); await a.click('#help .back');
    await a.click('#mCredits'); await wait(a, () => document.getElementById('creditBody').textContent.length > 20); await a.click('#credits .back');

    await a.click('#mScenes'); assert.equal(await a.locator('.chap').count(), 30);
    await a.click('.chap[data-ch=gunners]'); await a.click('.subscenes button:nth-child(3)'); await playing(a, 'gunners', 2);
    await wait(a, () => __SB__.g.control === 'walk' && !__SB__.g.cutscene);
    const p0 = await pos(a); await a.keyboard.down('KeyS'); await moved(a, p0); await a.keyboard.up('KeyS');
    const y0 = await ev(a, () => __SB__.g.cam.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(720, 300, { steps: 6 }); await a.mouse.up();
    await wait(a, y => Math.abs(__SB__.g.cam.yaw - y) > 0.2, y0);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const t0 = await ev(a, () => __SB__.g.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => __SB__.g.time), t0);
    await a.click('#pSkip'); await playing(a, 'gunners', 3);
    await wait(a, () => __SB__.g.line);
    if (await voiced(a)) { await wait(a, () => __SB__.mix.played > 0); assert.ok(await ev(a, () => Math.abs(__SB__.mix.vox.gain.value - 0.8) < 0.01)); }
    // hold to skip a cutscene
    await wait(a, () => __SB__.g.cutscene); await a.keyboard.down('KeyX'); await wait(a, () => __SB__.g.leaving || __SB__.g.done || !__SB__.g.cutscene); await a.keyboard.up('KeyX');
    await screen(a, 'results'); assert.match(await a.textContent('#rScore'), /^\$[1-9]/);
    await a.click('#rNext'); await playing(a, 'deal', 0);
    await a.click('#pauseBtn'); await a.click('#pQuit'); await screen(a, 'menu');
    assert.match(await a.textContent('#mStats'), /1 of 30/);
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }

    await bench(a, 'talk'); await wait(a, () => __SB__.g.line?.t > 0.3); await a.keyboard.press('Space');
    await wait(a, () => __SB__.g.cue && __SB__.g.cue.t > __SB__.g.cue.lead - 0.12); await a.keyboard.press('Space');
    await wait(a, () => __SB__.g.stats.perfect + __SB__.g.stats.good === 1);
    await bench(a, 'walk'); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE'); await done(a, 'walk');
    await bench(a, 'choose'); await a.click('#choices button >> nth=0'); await wait(a, () => __SB__.g.vars.pick === 1);
    await bench(a, 'keys'); await a.waitForSelector('#panel .keys button'); await frames(a, 2); for (const k of '12345') { await a.keyboard.press('Digit' + k); await frames(a, 2); } await done(a, 'keys');
    await bench(a, 'press'); await a.waitForSelector('#cue:not([hidden])'); const c = await a.locator('#cue').boundingBox();
    await a.mouse.move(c.x + 20, c.y + 20); await a.mouse.down(); await done(a, 'press'); await a.mouse.up();
    await bench(a, 'act'); await a.mouse.click(640, 300); await wait(a, () => __SB__.g.activity.s.hits === 1);
    await ev(a, () => { __SB__.g.fail('Cut! Test.'); }); await a.waitForSelector('#slate:not([hidden])'); await wait(a, () => !__SB__.g.failed && __SB__.g.stats.fails === 1 && __SB__.g.activity);
    await a.reload(); await screen(a, 'menu'); assert.match(await a.textContent('#mContinue'), /Continue/);
    await a.click('#mContinue'); await playing(a, 'deal', 0);
    await a.context().close();
    console.log('desktop: settings, help, credits, scene selection, voices, walking, looking, pause, skip, results, timing, prompts, choices, keypad, hold, retry, resume OK');
  }

  if (want('offline')) {
    const r = await open(small, { offline: true });
    await r.click('#mPlay'); await playing(r, 'arrival', 0);
    await go(r, 'beam', 1); await finish(r); await screen(r, 'results');
    await r.reload(); await screen(r, 'menu'); assert.match(await r.textContent('#mStats'), /1 of 30/);
    await r.click('#mContinue'); await playing(r, 'gunners', 0);
    await r.context().close();
    console.log('offline: play and saves without the network OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { await m.locator(sel).first().waitFor(); const b = await m.locator(sel).first().boundingBox(); assert.ok(b.width >= 40 && b.height >= 40, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const tap = async sel => { await touch('touchStart', await mid(sel)); await frames(m, 2); await touch('touchEnd'); };
    await m.tap('#mScenes'); await m.waitForSelector('.chap');
    await touch('touchStart', [195, 700]); for (let y = 690; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(200); await touch('touchEnd');
    await wait(m, () => document.getElementById('sceneList').scrollTop > 50);
    await m.tap('#scenes .back'); await m.tap('#mPlay'); await playing(m, 'arrival', 0);

    await bench(m, 'talk'); await wait(m, () => __SB__.g.line?.t > 0.3); assert.ok(await m.isHidden('#touch'));
    await m.touchscreen.tap(195, 400); await wait(m, () => __SB__.g.cue);
    await touch('touchStart', await mid('#cue')); await touch('touchEnd'); await wait(m, () => !__SB__.g.cue);
    await touch('touchStart', await mid('#skip')); await done(m, 'talk'); await touch('touchEnd');

    await bench(m, 'act'); await m.waitForSelector('#touch:not([hidden])');
    const act = await mid('.tb[data-btn=a]'), p0 = await pos(m);
    await touch('touchStart', [90, 720]); await touch('touchMove', [90, 700]); await touch('touchMove', [90, 670]);
    await touch('touchStart', [90, 670], act);
    await moved(m, p0); await wait(m, () => __SB__.g.activity.s.held && __SB__.g.activity.s.y > 0.5);
    await touch('touchEnd'); await wait(m, () => !__SB__.g.activity.s.held && __SB__.ctl.touch.y === 0);
    await touch('touchStart', [90, 720]); await touch('touchMove', [120, 680]); await touch('touchCancel');
    await wait(m, () => __SB__.ctl.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    const y0 = await ev(m, () => __SB__.g.cam.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(__SB__.g.cam.yaw - y) > 0.2, y0);
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await bench(m, 'walk'); await m.waitForSelector('#prompt:not([hidden])'); await tap('#prompt'); await done(m, 'walk');
    await bench(m, 'choose'); await m.tap('#choices button >> nth=2'); await wait(m, () => __SB__.g.vars.pick === 0);
    await bench(m, 'keys'); for (let i = 1; i <= 5; i++) { await tap(`#panel .keys button:nth-child(${i})`); await frames(m, 2); } await done(m, 'keys');
    await bench(m, 'press'); await m.waitForSelector('#cue:not([hidden])'); await touch('touchStart', await mid('#cue')); await done(m, 'press'); await touch('touchEnd');

    await m.tap('#pauseBtn'); await screen(m, 'paused');
    await m.tap('#pSettings'); await m.tap('[data-k=invert]'); assert.equal(await ev(m, () => __SB__.prefs.invert), true);
    await m.tap('#settings .back'); await m.tap('#pResume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => __SB__.hud.w === 844);
    await bench(m, 'act'); await frames(m);
    for (const id of ['.tb[data-btn=a]', '.tb[data-btn=b]', '.tb[data-btn=c]', '#pauseBtn']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await m.tap('#pauseBtn'); await m.tap('#pQuit'); await screen(m, 'menu');
    await m.context().close();
    console.log('touch: scrolling, dialogue, timing, skip, move+fire, cancel, look, prompts, choices, keypad, hold, settings, landscape OK');
  }

  if (want('layout')) {
    const faults = [];
    for (const [touch, sizes] of [[0, [[1280, 720], [1920, 1080], [1024, 640]]], [1, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]]) {
      const p = await open({ viewport: { width: sizes[0][0], height: sizes[0][1] }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }, { offline: true });
      for (const k of Object.keys(B)) {
        await bench(p, k);
        await ev(p, k => { const g = __SB__.g; if (['act', 'meter', 'lanes', 'walk', 'keys'].includes(k)) g.bark('hi.1'); if (g.line) g.line.dur = 1e6; if (g.ui.hint) g.ui.hint.t = 1e6; }, k);
        await frames(p);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => __SB__.hud.w === w && __SB__.hud.h === h, [width, height]); await frames(p, 2);
          await ev(p, () => { for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.currentTime = 600; });
          for (const f of await layout(p)) faults.push(`${width}x${height} ${k}: ${f}`);
          if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${k}-${width}x${height}.png` });
        }
      }
      await p.context().close();
    }
    assert.ok(!faults.length, faults.join('\n'));
    console.log('layout: words stay at the edges on desktop, phone and tablet OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'gunners', 2); await wait(p1, () => __SB__.live.link.status === 'live');
    await go(p2, 'gunners', 2);
    for (const p of [p1, p2]) { await wait(p, () => __SB__.live.link.peers.size >= 1 && __SB__.V.peers.length >= 1); await p.waitForSelector('#live:not([hidden])'); }
    const z = await ev(p2, () => (__SB__.g.player.z -= 1.5));
    await wait(p1, z => __SB__.V.peers.some(q => Math.abs(q.z - z) < 0.3), z);
    await p2.click('#cheer'); await wait(p1, () => __SB__.g.score >= 100);
    await ev(p1, () => __SB__.g.rate('perfect')); await wait(p2, () => __SB__.live.link.world.box >= 3);
    await go(p2, 'beam', 2); await wait(p1, () => __SB__.V.peers.length === 0 && [...__SB__.live.link.peers.values()].some(q => q.ch === 3));
    await p1.click('#pauseBtn'); await p1.click('#pJoin button'); await playing(p1, 'beam', 0);
    await wait(p2, () => [...__SB__.live.link.peers.values()].some(q => q.ch === 3));
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, stunt doubles on set, cheers, shared laughs and joining a friend OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 480, height: 270 } }, { query: '?x=1', offline: true });
    await go(q, 'gunners', 2); await q.click('#pauseBtn'); await q.click('#pSettings');
    await q.selectOption('[data-k=quality]', 'low'); await wait(q, () => __SB__.V.R.level === 'low');
    await q.click('#settings .back'); await q.click('#pRetry'); await playing(q, 'gunners', 2); await frames(q, 5);
    await q.context().close();
    console.log('text entry and quality switching OK');
  }

  if (want('safari')) {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const s = await open({ ...devices[name], deviceScaleFactor: 1 }, { query: '?q=low' });
      await s.tap('#mScenes'); await s.tap('.chap[data-ch=gunners]'); await s.tap('.subscenes button:nth-child(3)'); await playing(s, 'gunners', 2);
      if (await voiced(s)) { await ev(s, () => __SB__.g.bark('plea.1')); await wait(s, () => __SB__.mix.played > 0); }
      await s.waitForSelector('#touch:not([hidden])');
      const p0 = await pos(s);
      await ev(s, () => { const z = document.getElementById('stickzone'), fire = (type, x, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true })); const y = innerHeight - 150; fire('pointerdown', 80, y); fire('pointermove', 80, y + 50); window.lift = () => fire('pointerup', 80, y + 50); });
      await moved(s, p0); await ev(s, () => window.lift());
      assert.deepEqual(await layout(s), []);
      await bench(s, 'choose'); await s.tap('#choices button >> nth=0'); await wait(s, () => __SB__.g.vars.pick === 1);
      await s.reload(); await screen(s, 'menu'); await s.tap('#mContinue'); await playing(s, 'gunners', 2);
      await s.context().close();
    }
    console.log('safari: iPhone and iPad voices, touch, choices and resuming OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => { const A = window.__TRAILER__; await A.open({ ch: 'arrival', scene: 3, hud: true }); await A.until('g.activity'); await A.skip(0.5); await A.step(1 / 30, 10); const i = A.info(); return { t: i.t, scene: i.scene, act: i.act, log: A.log.map(l => l.sfx || l.id || l.music), x: A.g.cam.pos.x }; });
    const one = await shoot(), two = await shoot();
    assert.ok(one.act && one.log.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
