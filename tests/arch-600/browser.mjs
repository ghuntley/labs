// Against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/arch-600/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { ROPE_BARS, height } from '../../games/arch-600/js/race.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ARCH_URL || 'http://localhost:8766/games/arch-600/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const errors = [];
async function player(width, height, phone = true) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
  page.on('pageerror', err => errors.push(err.message));
  const samples = [];
  page.on('websocket', socket => socket.on('framereceived', ({ payload }) => {
    const message = JSON.parse(payload);
    if (message.t === 'room.snapshot' && message.view.members.length === 2) samples.push(message.view);
  }));
  const cdp = await page.context().newCDPSession(page);
  const center = id => page.locator(id).evaluate(node => {
    const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 44 || r.height < 44 || !node.contains(document.elementFromPoint(x, y))) throw Error(`Cannot tap ${node.id} on ${document.body.dataset.screen} / ${document.querySelector('#hud').dataset.state}`);
    return { x, y };
  });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => {
    if (!phone) return page.locator(id).click();
    await touch('touchStart', await center(id)); await touch('touchEnd');
  };
  const screen = name => page.waitForSelector(`body[data-screen=${name}]`);
  const peers = n => page.waitForSelector(`#hud[data-peers="${n}"]`);
  const open = async () => { await page.goto(url); await page.waitForSelector('#scene[data-engine]'); };
  const pressed = async keys => {
    const { active, state } = await page.evaluate(() => ({
      active: [...document.querySelectorAll('.pad.down[aria-pressed=true]')].map(p => p.id).join(''),
      state: document.querySelector('#hud').dataset.state,
    }));
    assert.equal(active, keys, `expected ${keys} while ${state}; got ${active}`);
  };
  const points = keys => Promise.all([...keys].map(async (key, i) => ({ ...await center(`#${key}`), id: i + 1 })));
  async function chord(keys, down) {
    for (const key of keys) await page.keyboard[down ? 'down' : 'up'](key);
  }
  async function climb(bar) {
    const keys = bar % 2 ? 'qp' : 'wo';
    assert.equal(await page.locator('#controls .next').evaluateAll(nodes => nodes.map(n => n.id).join('')), keys);
    if (phone) await touch('touchStart', ...await points(keys)); else await chord(keys, true);
    await pressed(keys);
    await page.waitForFunction(b => document.querySelector('#bar').textContent === String(b), bar, { timeout: 6500 });
    if (phone) await touch('touchEnd'); else await chord(keys, false);
    await pressed('');
  }
  const inspect = async (insets = {}) => {
    assert.deepEqual(await page.locator('#controls button').evaluateAll(buttons => buttons.map(b => b.id)), ['q', 'w', 'o', 'p', 'look']);
    for (const id of ['#q', '#w', '#o', '#p', '#camera', '#pause', '#look']) await center(id);
    await page.waitForFunction(() => {
      const c = document.querySelector('#scene');
      return c.clientHeight === Math.floor(visualViewport.height) && Math.abs(c.width / c.height - c.clientWidth / c.clientHeight) < .01;
    });
    const report = await page.evaluate(({ left = 0, right = 0, top = 0, bottom = 0 }) => {
      const problems = [], rects = [];
      const canvas = document.querySelector('#scene'), gl = canvas.getContext('webgl2');
      if (!gl.drawingBufferWidth || !gl.drawingBufferHeight || gl.isContextLost() ||
        canvas.width > canvas.clientWidth * 2 || canvas.height > canvas.clientHeight * 2) problems.push('GL buffer');
      for (const el of document.querySelectorAll('#hud, #prompt, #swing, #combo, #call, #labels')) {
        if (getComputedStyle(el).pointerEvents !== 'none') problems.push(`${el.id} eats hits`);
      }
      const [q, w, o, p] = Array.from(document.querySelectorAll('.pad'), el => el.getBoundingClientRect());
      const eye = document.querySelector('#look').getBoundingClientRect();
      if ([w, o, p].some(r => r.top !== q.top || r.width !== q.width || r.height !== q.height) ||
        Math.abs((w.left - q.right) - (p.left - o.right)) > 1) problems.push('uneven thumb pairs');
      if (eye.bottom >= p.top || Math.abs(eye.left + eye.right - p.left - p.right) > 1) problems.push('Look not above right thumb');
      if (document.querySelector('.pad :not(b), #hud[data-left], #hud[data-right]')) problems.push('extra hand indicators');
      for (const el of document.querySelectorAll('.pad, #swing, #prompt, #hud nav, #look, .race, .progress, #safety, .track, #combo, #gust')) {
        if (!el.getClientRects().length) continue;
        const rect = el.getBoundingClientRect(), name = el.id || el.className;
        if (rect.left < left || rect.right > visualViewport.width - right || rect.top < top || rect.bottom > visualViewport.height - bottom) problems.push(`${name} clipped`);
        if (el.matches('.pad') && (rect.width < 62 || rect.height < 66)) problems.push(`${name} too small`);
        for (const [other, b] of rects) if (b.left < rect.right && b.right > rect.left && b.top < rect.bottom && b.bottom > rect.top) problems.push(`${other} overlaps ${name}`);
        rects.push([name, rect]);
      }
      for (const el of document.querySelectorAll('#scene, #controls button')) {
        const css = getComputedStyle(el);
        if (css.touchAction !== 'none' || css.userSelect !== 'none' || css.webkitUserSelect !== 'none') problems.push(`${el.id} is zoomable/selectable`);
        for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
          if (el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))) problems.push(type);
        }
      }
      if (getComputedStyle(document.querySelector('#pause')).touchAction !== 'manipulation') problems.push('UI touch action');
      if (document.documentElement.scrollWidth !== innerWidth || document.body.scrollWidth !== innerWidth || visualViewport.scale !== 1) problems.push('overflow or zoom');
      return problems;
    }, insets);
    assert.deepEqual(report, []);
  };
  return { page, cdp, center, touch, tap, open, screen, peers, inspect, climb, pressed, points, chord, samples };
}

async function phoneBoot() {
  const { page, cdp, center, tap, screen, touch, points, pressed, inspect } = await player(390, 844);
  // Hold the module past the trusted click. Remove all gameplay touch pointers:
  // a dropped second pointer in Safari must not affect either thumb.
  let load;
  const gate = new Promise(resolve => { load = resolve; });
  await page.route('**/js/main.js*', async route => { await gate; await route.continue(); });
  await page.addInitScript(() => {
    window.contexts = [];
    window.webkitAudioContext = class extends AudioContext {
      constructor() { super(); window.contexts.push(this); }
      resume() { this.unlocked = navigator.userActivation.isActive; return super.resume(); }
    };
    window.AudioContext = undefined;
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      window.addEventListener(type, e => {
        if (e.pointerType === 'touch' && e.composedPath().some(n => n.matches?.('#controls, #scene'))) e.stopImmediatePropagation();
      }, true);
    }
  });
  const portrait = { top: 47, bottom: 34 }, landscape = { left: 47, right: 47, bottom: 21 };
  const safe = insets => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom: 0, ...insets } });
  await safe(portrait);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await tap('#play');
  assert.equal(await page.textContent('#play span'), 'Loading…');
  assert.ok(await page.evaluate(() => window.contexts[0]?.unlocked));
  load(); await screen('hud'); await inspect(portrait);
  await page.waitForFunction(() => window.contexts[0].state === 'running');
  assert.equal(await page.evaluate(() => window.contexts.length), 1);
  const qp = await points('qp'), wo = await points('wo');
  for (let bar = 1; bar <= 6; bar++) {
    await touch(bar === 1 ? 'touchStart' : 'touchMove', ...(bar % 2 ? qp : wo));
    await pressed(bar % 2 ? 'qp' : 'wo');
    await page.waitForFunction(n => Number(document.querySelector('#bar').textContent) === n, bar, { timeout: 6500 });
  }
  await touch('touchCancel'); await pressed('');
  await tap('#pause'); await screen('paused');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('body[data-motion=reduced] #motion[aria-pressed=false]');
  await tap('#motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForSelector('body[data-motion=reduced] #motion[aria-pressed=true]');
  await tap('#restart'); await screen('hud');
  // Real, timestamped TouchEvents, not .click() or emulated keyboard edges.
  await page.evaluate(() => {
    window.taps = [];
    document.addEventListener('touchend', e => {
      if (e.isTrusted && e.defaultPrevented) window.taps.push(e.timeStamp);
    });
  });
  const time = Date.now() / 1000;
  for (const [i, pair] of [qp, wo, qp, wo].entries()) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair, timestamp: time + i * .07 });
    await pressed(i % 2 ? 'wo' : 'qp');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: time + i * .07 + .03 });
    await pressed('');
  }
  const taps = await page.evaluate(() => window.taps);
  assert.ok(taps.length >= 4 && taps.at(-1) - taps[0] < 350);
  await tap('#camera'); await page.waitForSelector('#hud[data-camera=pov]');
  const drag = { x: 195, y: 300, id: 8 };
  await touch('touchStart', qp[0], drag); await touch('touchMove', qp[0], { ...drag, y: 400 });
  await pressed('q'); await page.waitForSelector('#look.down');
  await touch('touchEnd'); await pressed(''); await page.waitForSelector('#look:not(.down)');
  const eye = { ...await center('#look'), id: 7 };
  await touch('touchStart', qp[1], eye); await page.waitForSelector('#look.down');
  await touch('touchMove', { ...eye, id: qp[1].id }, { ...qp[1], id: eye.id });
  await pressed('p'); await page.waitForSelector('#look.down');
  await touch('touchCancel'); await pressed(''); await page.waitForSelector('#look:not(.down)');
  await tap('#pause'); await tap('#restart');
  // Safari's toolbar can shrink only the visual viewport, without rotation.
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, 'height', { value: 664, configurable: true });
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await inspect(portrait);
  await page.evaluate(() => { delete visualViewport.height; });
  await safe(landscape);
  await page.setViewportSize({ width: 844, height: 300 }); await inspect(landscape);
  await safe({});
  await page.setViewportSize({ width: 320, height: 460 }); await inspect();
  // iOS can evict the GL context on a backgrounded tab. Resume only after
  // the renderer is usable again, with no inherited touches.
  await touch('touchStart', ...await points('qp'));
  await page.evaluate(() => {
    window.loss = document.querySelector('#scene').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await screen('paused'); await touch('touchEnd'); await pressed('');
  await page.evaluate(() => window.loss.restoreContext());
  await page.waitForSelector('#error', { state: 'hidden' });
  await tap('#resume'); await screen('hud'); await inspect();
  await page.reload(); await page.waitForSelector('body[data-motion=reduced] #play');
  await tap('#play'); await tap('#pause'); await tap('#motion');
  await page.waitForSelector('body[data-motion=full] #motion[aria-pressed=false]');
  await page.close();
  console.log('OK: deferred start, gesture audio, six two-thumb slide catches, rapid pairs, camera/drag, independent Look, safe areas, toolbar and motion settings');
}
try {
  await phoneBoot();
  const a = await player(390, 844), b = await player(1280, 720, false);
  await a.open(); await a.tap('#how');
  await a.touch('touchStart', { x: 195, y: 540 });
  for (const y of [510, 450, 370, 300]) await a.touch('touchMove', { x: 195, y });
  await a.touch('touchEnd');
  await a.page.waitForFunction(() => document.querySelector('#help').scrollTop > 0);
  await a.page.locator('#help .close').scrollIntoViewIfNeeded();
  await a.tap('#help .close'); await a.tap('#sound'); await a.tap('#leaders');
  await a.tap('#publish'); await a.tap('#boards .close'); await a.tap('#play'); await a.screen('hud'); await a.inspect();
  assert.equal(await a.page.textContent('#bar'), '0');
  await b.open(); await b.tap('#play'); await b.screen('hud'); await b.inspect();
  await Promise.all([a.peers(1), b.peers(1)]);
  await b.page.keyboard.press('c'); await b.page.keyboard.press('Shift');
  assert.equal(await b.page.textContent('#timer'), '0:00.00'); await b.pressed('');
  await b.tap('#camera'); await b.page.waitForSelector('#hud[data-camera=pov]'); await b.page.keyboard.press('v');
  await b.page.waitForSelector('#hud[data-camera=drone]');
  await a.climb(1);
  await b.page.waitForFunction(() => document.querySelector('#position').textContent === '2/2');
  assert.match(await b.page.locator('#labels div:visible').first().innerText(), /· 1/);
  await a.tap('#pause'); await a.screen('paused'); await b.peers(0);
  await a.tap('#resume'); await a.screen('hud'); await b.peers(1);
  const all = await a.points('qwop');
  const remoteCatch = b.page.waitForFunction(() => document.querySelector('#dots .falling') && /↓ [1-3] m/.test(document.querySelector('#labels').textContent));
  await a.touch('touchStart', ...all); await a.pressed('qwop');
  await a.page.waitForFunction(() => document.querySelector('#hud[data-state=rescue][data-roped=true]') && !document.querySelector('#q').getClientRects().length);
  await a.touch('touchEnd'); await a.pressed(''); await remoteCatch;
  await a.page.waitForSelector('#hud[data-state=swing][data-next="1"]');
  assert.equal(await a.page.textContent('#bar'), '1');
  await a.inspect(); await b.peers(1);
  for (let bar = 2; bar <= ROPE_BARS + 1; bar++) await a.climb(bar);
  await a.page.waitForSelector('#hud[data-roped=false] #call .ropeOff');
  assert.equal(await a.page.textContent('#safety'), 'Free solo'); await a.inspect();
  const remoteDive = b.page.waitForFunction(() => document.querySelector('#dots .falling') && /↓ (?:[5-9]\d|1\d\d) m/.test(document.querySelector('#labels').textContent));
  await a.chord('qwop', true);
  await a.page.waitForFunction(() => document.querySelector('#hud[data-state=fall]') && !document.querySelector('#q').getClientRects().length);
  await a.chord('qwop', false); await remoteDive;
  await a.screen('result'); await b.peers(0);
  // Depending on the swing phase, either the torso or the pendulum tips first.
  assert.match(await a.page.textContent('#runInfo'), /^Wipeout · (Tangled up|Overbalanced)$/);
  assert.equal(await a.page.textContent('#finish'), `Bar ${ROPE_BARS + 1} / 600`);
  assert.equal(Number(await a.page.getAttribute('#hud', 'data-drop')), Math.round(height(ROPE_BARS + 1)));
  assert.equal(await a.page.evaluate(() => localStorage.getItem('labs.arch-600.bars-v3')), '31');
  assert.ok(b.samples.length && b.samples.every(view => view.mode === 'crossing-v3' && view.phase === 'running'));
  const poses = b.samples.flatMap(view => view.members.map(m => m.state).filter(s => s?.bar > 0));
  for (const k of ['armL', 'armR', 'legL', 'legR', 'pitch']) assert.ok(new Set(poses.map(p => p[k])).size > 5, k);
  assert.ok(poses.some(p => p.bar === 1 && p.drop > 120 && p.drop <= 250));
  assert.ok(poses.some(p => p.bar === 31 && p.drop > 10000 && p.left && p.right));
  await a.page.waitForFunction(() => document.querySelector('#receipt').textContent === 'Result submitted');
  await a.tap('#board'); await a.tap('#far');
  await a.page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Your rank:'));
  await a.tap('#boards .close'); await a.tap('#again'); await a.screen('hud'); await b.peers(1);
  assert.equal(await a.page.textContent('#bar'), '0'); assert.equal(await a.page.getAttribute('#hud', 'data-drop'), '0');
  await b.climb(1);
  const w = await b.center('#w');
  await b.page.mouse.move(w.x, w.y); await b.page.mouse.down(); await b.page.keyboard.down('o');
  await b.pressed('wo'); await b.page.mouse.move(640, 360);
  await b.page.waitForFunction(() => document.querySelector('#bar').textContent === '2');
  await b.page.mouse.up(); await b.pressed('o'); await b.page.keyboard.up('o'); await b.pressed('');
  await b.page.close();
  console.log('OK: 31 touch transfers, desktop keyboard and mouse, two live profiles, articulated snapshots, rope rescue, unclip, plunge, publication and retry');

  // IDs survive extra fingers, drags off the pad, cancellation and a second
  // owner (keyboard) of a still-held touch control.
  await a.page.keyboard.down('q');
  await a.touch('touchStart', all[0], all[3]); await a.pressed('qp');
  await a.touch('touchCancel'); await a.pressed('q'); await a.page.keyboard.up('q'); await a.pressed('');
  // Add the second arm last so time spent checking individual fingers on
  // a slow GPU doesn't deliberately trigger another tangle.
  const order = [all[2], all[3], all[0], all[1]];
  for (const [i, keys] of ['o', 'op', 'qop', 'qwop'].entries()) {
    await a.touch('touchStart', ...order.slice(0, i + 1)); await a.pressed(keys);
  }
  await a.touch('touchMove', ...order.map(p => ({ ...p, y: p.y - 100 }))); await a.pressed('qwop');
  await a.touch('touchCancel'); await a.pressed('');
  await a.page.keyboard.press('r'); await a.screen('hud');
  const pinch = (type, spread) => a.touch(type, { x: 195 - spread, y: 380, id: 11 }, { x: 195 + spread, y: 380, id: 12 });
  await pinch('touchStart', 12); await pinch('touchMove', 70); await pinch('touchMove', 134); await a.touch('touchEnd');
  for (let i = 0; i < 2; i++) { await a.touch('touchStart', { x: 195, y: 380 }); await a.touch('touchEnd'); }
  await a.inspect();
  await a.chord('wo', true); await a.page.evaluate(() => window.dispatchEvent(new Event('blur'))); await a.pressed(''); await a.chord('wo', false);
  await a.page.keyboard.press('r'); await a.climb(1); await a.page.keyboard.press('r'); await a.peers(0);
  assert.equal(await a.page.textContent('#bar'), '0');
  await a.page.keyboard.press('m'); assert.equal(await a.page.getAttribute('#sound', 'aria-pressed'), 'true');
  await a.page.close();
  console.log('OK: four concurrent touches, mixed keyboard/pointer ownership, capture, cancel, blur, pinch, rapid taps, mute and quick restart');

  const solo = await player(375, 667);
  await solo.page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } });
    window.AudioContext = class { constructor() { throw Error('denied'); } };
    window.ResizeObserver = undefined;
    HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.close = undefined;
  });
  await solo.page.route('**/realtime/**', route => route.abort());
  await solo.open(); await solo.tap('#how'); await solo.tap('#help .close');
  await solo.tap('#play'); await solo.screen('hud'); await solo.inspect();
  await solo.page.setViewportSize({ width: 844, height: 390 });
  await solo.page.waitForFunction(() => innerWidth === 844); await solo.inspect();
  await solo.climb(1); assert.equal(await solo.page.innerText('#online'), 'SOLO');
  await solo.page.context().setOffline(true); await solo.page.unroute('**/realtime/**'); await solo.page.context().setOffline(false);
  await solo.climb(2); await solo.page.waitForFunction(() => document.querySelector('#online').textContent === 'Live');
  assert.equal(await solo.page.textContent('#bar'), '2'); await solo.climb(3);
  // The streak ends, but the planted hand stays put through the entire rest.
  const restStart = await solo.page.evaluate(() => performance.now());
  await solo.page.waitForFunction(start => {
    const { state, next, drop } = document.querySelector('#hud').dataset;
    if (state !== 'swing' || next !== '1' || drop !== '0') throw Error(`Unexpected ${state} while resting`);
    return performance.now() - start >= 6000 && document.querySelector('#combo').hidden;
  }, restStart);
  assert.equal(await solo.page.textContent('#bar'), '3'); await solo.climb(4);
  await solo.tap('#pause'); await solo.tap('#bank'); await solo.screen('result');
  await solo.page.keyboard.press('r'); await solo.screen('hud'); assert.equal(await solo.page.textContent('#bar'), '0');
  await solo.page.close();
  console.log('OK: denied storage, dead API, local progress, automatic admission, orientation change, rest and banking');

  const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  let requests = 0;
  stage.on('request', req => { if (req.url().includes('/realtime/') || req.url().includes('/sdk/')) requests++; });
  stage.on('pageerror', err => errors.push(err.message));
  await stage.goto(`${url}?trailer=1`); await stage.waitForFunction(() => !!window.__TRAILER__);
  const [first, second] = await stage.evaluate(() => {
    const d = window.__TRAILER__;
    const frame = () => {
      d.reset({ mode: 'drone', climber: { bar: 299 }, rivals: [{ bar: 302, rate: 1 }] });
      for (const key of 'qop') d.action(key);
      d.step(.6);
      if (d.state().bar !== 302 || d.canvas.width !== 1920 || d.canvas.height !== 1080) throw Error('Capture setup failed');
      return d.canvas.toDataURL();
    };
    const a = frame();
    d.climber({ bar: 300 }); for (const key of 'qwop') d.action(key);
    if (d.step(2.3).pose.drop < 50 || !d.step(1.5).impact || d.state().pose.drop !== 216) throw Error('Missing freefall');
    d.climber({ bar: 598, rate: 4 }); d.camera('finish'); d.step(1); d.camera('wide'); d.render();
    return [a, frame()];
  });
  assert.ok(first.length > 50000 && first === second);
  assert.equal(await stage.locator('button:visible').count(), 0);
  assert.equal(requests, 0); assert.deepEqual(errors, []);
  console.log('OK: deterministic pixel-identical 1920×1080 reset after finish, no UI or network');
} finally { await browser.close(); }
