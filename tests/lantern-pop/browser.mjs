// Use an empty serve-realtime on localhost; Playwright contexts have distinct guest cookies.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { shoot, start } from '../../games/lantern-pop/js/rules.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.LANTERN_URL ?? 'http://localhost:8766/games/lantern-pop/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { width: 390, height: 844 };
async function open(offline = false, viewport = phone) {
  const p = await browser.newPage({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  p.setDefaultTimeout(9000);
  p.on('pageerror', err => errors.push(err.message));
  await p.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        window.audio = this;
        window.sources = [];
      }
      createBufferSource() {
        const node = super.createBufferSource();
        window.sources.push(node);
        return node;
      }
    };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url);
  await p.waitForSelector(`[data-live=${offline ? 'false' : 'true'}]`);
  return p;
}
const wait = (p, match) =>
  p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), match);
const stat = (p, k) => p.evaluate(n => document.body.dataset[n], k);
const ledger = p => p.locator('#roster b').allTextContents();
const touch = (session, type, ...points) =>
  session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
const stagePoint = (p, x, y) =>
  p.evaluate(
    ([x, y]) => {
      const r = document.querySelector('#stage').getBoundingClientRect();
      return [r.left + (x * r.width) / 480, r.top + (y * r.height) / 816];
    },
    [x, y]
  );
try {
  const a = await open(),
    finger = await a.context().newCDPSession(a);
  assert.equal(await a.evaluate(() => !!window.audio), false);
  // Shrink, rotate, scroll a long modal with a real finger, then tap a nested icon.
  await a.setViewportSize({ width: 844, height: 390 });
  await a.tap('#settings');
  await a.tap('#guide');
  await touch(finger, 'touchStart', [421, 272]);
  for (let y = 258; y >= 69; y -= 13) await touch(finger, 'touchMove', [421, y]);
  await touch(finger, 'touchEnd');
  await a.waitForFunction(() => document.getElementById('menu').scrollTop > 30);
  await a.tap('#back');
  await a.setViewportSize(phone);
  await a.tap('#mute svg');
  assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'true');
  await a.tap('#mute');
  await a.waitForFunction(
    () => window.audio?.state === 'running' && window.sources.some(s => s.loop && s.buffer.duration > 50)
  );
  await a.tap('#settings');
  await a.tap('#music');
  await a.tap('#sfx');
  await a.tap('#reduced');
  assert.equal(await a.isDisabled('#flash'), true);
  assert.equal(await a.inputValue('#shake'), '0');
  await a.tap('#sfx');
  await a.tap('#music');
  await a.tap('#back');
  const next = await stagePoint(a, 348, 673),
    raccoon = await stagePoint(a, 137, 651);
  await a.touchscreen.tap(...next);
  await wait(a, { current: 2, next: 1 });
  await a.touchscreen.tap(...raccoon);
  await wait(a, { current: 1, next: 2 });
  await touch(finger, 'touchStart', [30, 350]);
  await touch(finger, 'touchMove', [300, 410]);
  await touch(finger, 'touchMove', [195, 734]);
  await touch(finger, 'touchEnd');
  await touch(finger, 'touchStart', [85, 355], next);
  await touch(finger, 'touchMove', [58, 315], next);
  await touch(finger, 'touchCancel');
  await wait(a, { shots: 0, current: 2 });
  assert.equal(await a.evaluate(() => visualViewport.scale), 1);
  await a.keyboard.press('s');
  await wait(a, { current: 1 });
  await touch(finger, 'touchStart', [235, 397]);
  await touch(finger, 'touchMove', [195, 390]);
  await touch(finger, 'touchEnd');
  await wait(a, { shots: 1, ready: true });
  assert.equal(await a.textContent('#score'), '150');
  console.log(
    'Mobile: loop started, audio and motion toggles, scrolling, cancel, two-finger swap and drag-release OK'
  );

  const b = await open();
  await wait(a, { players: 2, mine: true });
  await wait(b, { players: 2, mine: false });
  assert.deepEqual(await ledger(b), ['150', '0']);
  await b.keyboard.press('Enter');
  await a.keyboard.press('Space');
  await wait(b, { current: 3 });
  await a.keyboard.press('Space');
  await wait(b, { current: 2 });
  const pt = await stagePoint(a, 192, 350);
  await touch(finger, 'touchStart', pt);
  await b.waitForFunction(() => +document.body.dataset.angle < -150);
  assert.equal(await stat(a, 'angle'), await stat(b, 'angle'));
  await touch(finger, 'touchEnd');
  await wait(b, { mine: true, shots: 2, ready: true });
  await wait(a, { mine: false, shots: 2 });
  assert.deepEqual(await ledger(b), ['222', '0']);
  const target = await stagePoint(b, 40, 400);
  await b.touchscreen.tap(...target);
  await wait(a, { mine: true, ready: true, shots: 3 });
  assert.deepEqual(await ledger(a), await ledger(b));
  const c = await open();
  await wait(c, { players: 3, shots: 3 });
  await wait(b, { players: 3 });
  assert.deepEqual(await ledger(a), await ledger(c));
  assert.equal(await c.textContent('#score'), await b.textContent('#score'));
  assert.equal(await c.getAttribute('#lives', 'data-count'), await a.getAttribute('#lives', 'data-count'));
  await a.close();
  await wait(b, { mine: true, players: 2 });
  await b.close();
  await wait(c, { players: 1, ready: true });
  await c.keyboard.press('ArrowUp');
  await wait(c, { shots: 4 });
  await c.close();
  console.log(
    'Three independent profiles: late join, ghost, out-of-turn block, cascade, per-player scores and disconnect handoff OK'
  );

  const p = await open(true, { width: 1280, height: 800 });
  await p.mouse.move(560, 339);
  await p.mouse.click(560, 339, { button: 'right' });
  await wait(p, { current: 2 });
  await p.keyboard.press('Space');
  await wait(p, { current: 1 });
  const original = Number(await stat(p, 'angle'));
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(a => Number(document.body.dataset.angle) > a, original);
  const angle = Number(await stat(p, 'angle'));
  await p.keyboard.press('a');
  await p.waitForFunction(a => Number(document.body.dataset.angle) < a, angle);
  let g = start();
  // Drive a real clear with deliberate multi-bank shots calculated independently
  // of the rendered page. Both desktop and touch projection use the same units.
  for (const [a, swap] of [
    [-1050, false],
    [-1050, false],
    [-150, true],
    [-1140, false],
    [870, false],
    [-1140, false],
    [-1140, true],
    [-1050, false],
    [-780, false],
    [-1140, false],
    [-960, false],
  ]) {
    await wait(p, { ready: true, shots: g.shots });
    if (swap) await p.keyboard.press('s');
    const [x, y] = await stagePoint(p, 240 + 180 * Math.sin(a / 1000), 628 - 180 * Math.cos(a / 1000));
    await p.mouse.click(x, y);
    g = shoot(g, a, swap).g;
    await wait(p, { shots: g.shots });
    assert.equal(Number((await p.textContent('#score')).replaceAll(',', '')), g.score);
  }
  assert.equal(await p.textContent('#stageNo'), '2');
  await p.close();
  const q = await open(true);
  await q.keyboard.press('Enter');
  for (let i = 1; i < 9; i++) {
    await wait(q, { ready: true, shots: i });
    await q.keyboard.press('Enter');
  }
  await wait(q, { screen: 'over' });
  await q.tap('#retry');
  await wait(q, { screen: 'play', ready: true, shots: 0 });
  assert.equal(await q.textContent('#score'), '0');
  await q.close();
  console.log('Blocked SDK: mouse, keyboard, manual stage clear, touch retry OK');
  const film = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const requests = [];
  film.on('request', request => requests.push(request.url()));
  await film.goto(url + '?trailer=1');
  await film.waitForFunction(() => !!window.__LANTERN__);
  assert.equal(await film.isVisible('nav'), false);
  const scene = await film.evaluate(() => {
    const api = window.__LANTERN__;
    api.aim(-1050);
    api.shoot();
    api.step();
    const airborne = document.getElementById('score').textContent;
    for (let i = 1; i < 60; i++) api.step();
    return { ...api.state(), airborne, landed: document.getElementById('score').textContent };
  });
  assert.equal(scene.airborne, '0');
  assert.equal(scene.landed, '165');
  assert.ok(Math.abs(scene.time - 1) < 1e-6);
  assert.equal(scene.game.score, 165);
  assert.equal(
    requests.some(path => path.includes('/sdk/') || path.includes('/realtime/')),
    false
  );
  console.log('Silent 1080p trailer: 60 explicit frames advance a real bank shot exactly one second');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
