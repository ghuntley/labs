// Against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/arch-600/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { ROPE_BARS, height, limbs } from '../../games/arch-600/js/race.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ARCH_URL || 'http://localhost:8766/games/arch-600/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const errors = [];
async function player(width, height, phone = true) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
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
  async function climb(bar, useTouch = false) {
    const keys = bar % 2 ? 'qp' : 'wo';
    assert.equal(await page.locator('#controls .next').evaluateAll(nodes => nodes.map(n => n.id).join('')), keys);
    if (useTouch) await touch('touchStart', ...await points(keys)); else await chord(keys, true);
    await pressed(keys);
    await page.waitForFunction(b => document.querySelector('#bar').textContent === String(b), bar, { timeout: 6500 });
    if (useTouch) await touch('touchEnd'); else await chord(keys, false);
    await pressed('');
  }
  const inspect = async () => {
    for (const id of ['#q', '#w', '#o', '#p', '#chalk', '#camera', '#pause', '#look']) await center(id);
    const report = await page.evaluate(() => {
      const problems = [];
      const rects = [];
      for (const el of document.querySelectorAll('.pad, #swing, #prompt, #hud nav, #chalk, #look, .race, .progress, #safety, .track, #combo, #gust')) {
        if (!el.getClientRects().length) continue;
        const rect = el.getBoundingClientRect(), name = el.id || el.className;
        if (rect.left < 0 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight) problems.push(`${name} clipped`);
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
    });
    assert.deepEqual(report, []);
  };
  return { page, touch, tap, open, screen, peers, inspect, climb, pressed, points, chord, samples };
}
try {
  const a = await player(390, 844), b = await player(1280, 720, false);
  await a.open(); await a.tap('#how'); await a.tap('#help .close'); await a.tap('#sound'); await a.tap('#leaders');
  await a.tap('#publish'); await a.tap('#boards .close'); await a.tap('#play'); await a.screen('hud'); await a.inspect();
  assert.equal(await a.page.textContent('#bar'), '0');
  await b.open(); await b.tap('#play'); await b.screen('hud'); await b.inspect();
  await Promise.all([a.peers(1), b.peers(1)]);
  await b.tap('#camera'); await b.page.waitForSelector('#hud[data-camera=pov]'); await b.page.keyboard.press('v');
  await b.page.waitForSelector('#hud[data-camera=drone]');
  await a.climb(1, true);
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
  await a.inspect(); await b.peers(1); await a.climb(2, true);
  for (let bar = 3; bar <= ROPE_BARS + 1; bar++) await a.climb(bar);
  await a.page.waitForSelector('#hud[data-roped=false] #call .ropeOff');
  assert.equal(await a.page.textContent('#safety'), 'Free solo'); await a.inspect();
  const remoteDive = b.page.waitForFunction(() => document.querySelector('#dots .falling') && /↓ (?:[5-9]\d|1\d\d) m/.test(document.querySelector('#labels').textContent));
  await a.chord('qwop', true);
  await a.page.waitForFunction(() => document.querySelector('#hud[data-state=fall]') && !document.querySelector('#q').getClientRects().length);
  await a.chord('qwop', false); await remoteDive;
  await a.screen('result'); await b.peers(0);
  assert.match(await a.page.textContent('#runInfo'), /Wipeout · Tangled up/);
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
  await b.page.close();
  console.log('OK: 31 transfers, desktop and phone layouts, two live profiles, articulated snapshots, rope rescue, unclip, plunge, publication and retry');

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
  await a.page.keyboard.press('r'); await a.climb(1, true); await a.page.keyboard.press('r'); await a.peers(0);
  assert.equal(await a.page.textContent('#bar'), '0');
  await a.page.keyboard.press('m'); assert.equal(await a.page.getAttribute('#sound', 'aria-pressed'), 'true');
  await a.page.close();
  console.log('OK: four concurrent touches, mixed keyboard/pointer ownership, capture, cancel, blur, pinch, rapid taps, mute and quick restart');

  const solo = await player(375, 667);
  await solo.page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } }));
  await solo.page.route('**/realtime/**', route => route.abort());
  await solo.open(); await solo.tap('#play'); await solo.screen('hud'); await solo.inspect();
  await solo.page.setViewportSize({ width: 844, height: 390 });
  await solo.page.waitForFunction(() => innerWidth === 844); await solo.inspect();
  await solo.climb(1); assert.equal(await solo.page.innerText('#online'), 'SOLO');
  await solo.page.context().setOffline(true); await solo.page.unroute('**/realtime/**'); await solo.page.context().setOffline(false);
  await solo.climb(2); await solo.page.waitForFunction(() => document.querySelector('#online').textContent === 'Live');
  assert.equal(await solo.page.textContent('#bar'), '2'); await solo.climb(3);
  await solo.page.waitForSelector('#hud[data-state=rescue]'); // Hang until grip is exhausted.
  await solo.page.waitForSelector('#hud[data-state=swing][data-next="1"]');
  assert.equal(await solo.page.textContent('#bar'), '3'); await solo.climb(4);
  await solo.tap('#pause'); await solo.tap('#bank'); await solo.screen('result');
  await solo.page.keyboard.press('r'); await solo.screen('hud'); assert.equal(await solo.page.textContent('#bar'), '0');
  await solo.page.close();
  console.log('OK: denied storage, dead API, local progress, automatic admission, orientation change, grip exhaustion and banking');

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
