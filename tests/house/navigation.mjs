// node tests/surf/serve.mjs 8000, then run with CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { places, roomAt } from '../../srv/house/walk.js';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function open(phone) {
  const viewport = phone ? { width: 390, height: 844 } : { width: 1024, height: 720 };
  const page = await browser.newPage({ viewport, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Observe the actual Three camera, not the controller's intended pose. No public test API.
  await page.route('**/house.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + '\nwindow.camera = () => scene.camera;' });
  });
  await page.goto(process.env.HOUSE_URL || 'http://127.0.0.1:8000/house/');
  await page.waitForSelector('#loading', { state: 'detached' });
  return page;
}

async function pose(page) {
  return page.evaluate(() => {
    const c = window.camera();
    const f = c.getWorldDirection(c.position.clone());
    const length = Math.hypot(f.x, f.z);
    return { x: c.position.x, z: c.position.z, yaw: c.rotation.y, pitch: c.rotation.x,
      order: c.rotation.order, fx: f.x / length, fz: f.z / length };
  });
}
const near = (a, b, tolerance = .001) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
async function checkPlan(page) {
  await page.waitForSelector('#sheet #drawing img[src]');
  const p = await pose(page);
  const dot = await page.evaluate(async () => {
    const img = document.querySelector('#drawing img');
    const svg = new DOMParser().parseFromString(await (await fetch(img.src)).text(), 'image/svg+xml');
    const [x, z, w, h] = svg.documentElement.getAttribute('viewBox').split(' ').map(Number);
    const box = img.getBoundingClientRect();
    const el = document.querySelector('#person');
    const rect = el.getBoundingClientRect();
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { visible: !el.hidden, x: (x + w * (rect.x - box.x) / box.width) / 100,
      z: (z + h * (rect.y - box.y) / box.height) / 100, fx: -m.c, fz: -m.d };
  });
  assert.ok(dot.visible);
  near(dot.x, p.x, .01); near(dot.z, p.z, .01);
  near(dot.fx, p.fx); near(dot.fz, p.fz);
}

async function look(page, gesture, label) {
  for (const [dx, dy] of [[56, 0], [-56, 0], [0, -56], [0, 56]]) {
    const a = await pose(page);
    await gesture(dx, dy);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const b = await pose(page);
    assert.equal(b.order, 'YXZ');
    near(b.x, a.x); near(b.z, a.z);
    const turn = b.yaw - a.yaw, tilt = b.pitch - a.pitch;
    assert.ok(dx ? turn * dx < 0 : Math.abs(turn) < .001, `${label} dx=${dx}, yaw change=${turn}`);
    assert.ok(dy ? tilt * dy < 0 : Math.abs(tilt) < .001, `${label} dy=${dy}, pitch change=${tilt}`);
  }
  console.log(`${label}: right, left, up, down`);
}

async function walk(page, input, release, forward, right, label) {
  const a = await pose(page);
  await input();
  await page.waitForFunction(({ x, z }) => {
    const p = window.camera().position;
    return Math.hypot(p.x - x, p.z - z) > .08;
  }, a);
  await release();
  await page.waitForFunction(() => {
    const p = window.camera().position, prev = window.lastPosition;
    window.lastPosition = p.clone();
    return prev && p.equals(prev);
  });
  const b = await pose(page);
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  near((dx * a.fx + dz * a.fz) / length, forward);
  near((dz * a.fx - dx * a.fz) / length, right);
  near(a.yaw, b.yaw);
  console.log(`${label}: correct camera-relative displacement`);
}

async function desktop() {
  const page = await open(false);
  await page.click('#prev');
  await page.waitForSelector('#room:text("Approach")');
  await page.click('#plans');
  await checkPlan(page);
  await page.click('#home');
  await page.waitForSelector('#room:text("Living")');
  await page.click('#plans');
  await checkPlan(page);
  const drag = async (dx, dy) => {
    await page.mouse.move(200, 280); await page.mouse.down();
    await page.mouse.move(200 + dx, 280 + dy); await page.mouse.up();
    await checkPlan(page);
  };
  await look(page, drag, 'Mouse drag');
  for (const place of places.filter(p => p.level < 2)) {
    await page.click(`#sheet .tabs button:nth-child(${place.level + 1})`);
    await page.click(`#pins button[aria-label="${place.name}"]`);
    await page.waitForFunction(name => document.querySelector('#room').textContent === name, place.name);
    const p = await pose(page);
    near(p.x, place.x); near(p.z, place.z); near(p.yaw, place.yaw);
    assert.equal(roomAt(p.x + p.fx * .5, p.z + p.fz * .5, place.level), place);
    await page.click('#plans');
    await checkPlan(page);
  }
  console.log('Both plans: all room pins, positions and headings');
  await page.click('#sheet .tabs button:first-child');
  await page.click('#pins [aria-label="Workshop"]');
  await page.click('#plans');
  await drag(108, -42);
  for (const [key, f, r] of [['w', 1, 0], ['s', -1, 0], ['a', 0, -1], ['d', 0, 1],
    ['ArrowUp', 1, 0], ['ArrowDown', -1, 0], ['ArrowLeft', 0, -1], ['ArrowRight', 0, 1]]) {
    await walk(page, () => page.keyboard.down(key), () => page.keyboard.up(key), f, r, key);
    await checkPlan(page);
  }
  await page.click('#plans');
  await page.mouse.move(350, 300);
  await page.keyboard.press('l');
  await page.waitForFunction(() => document.pointerLockElement === document.querySelector('#view'));
  let x = 350, y = 300;
  await look(page, (dx, dy) => page.mouse.move(x += dx, y += dy), 'Pointer lock');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.pointerLockElement);
  await page.close();
}

async function mobile() {
  const page = await open(true);
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const swipe = async (dx, dy) => {
    await touch('touchStart', { x: 272, y: 300 });
    await touch('touchMove', { x: 272 + dx, y: 300 + dy });
    // Lift at rest rather than flinging and suppressing the next native UI tap.
    await page.waitForTimeout(120);
    await touch('touchEnd');
  };
  await look(page, swipe, 'Touch look');
  await page.tap('#plans'); await checkPlan(page);
  await page.tap('#pins [aria-label="Workshop"]');
  await page.waitForSelector('#room:text("Workshop")');
  const box = await page.locator('#stick').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (const [f, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    await walk(page, async () => {
      await touch('touchStart', { x, y });
      await touch('touchMove', { x: x + r * 34, y: y - f * 34 });
    }, () => touch('touchEnd'), f, r, `Stick ${f},${r}`);
  }
  const before = await pose(page);
  const stick = { id: 1, x, y: y - 34 };
  await touch('touchStart', stick);
  await touch('touchStart', stick, { id: 2, x: 250, y: 300 });
  await touch('touchMove', stick, { id: 2, x: 295, y: 300 });
  await page.waitForFunction(({ x, yaw }) => window.camera().position.x < x && window.camera().rotation.y < yaw, before);
  await touch('touchEnd');
  await swipe(0, 150);
  const target = await page.evaluate(() => {
    const c = window.camera();
    const f = c.getWorldDirection(c.position.clone()).setY(0).normalize();
    const point = c.position.clone().addScaledVector(f, 1.6).setY(0);
    point.x -= f.z * .24; point.z += f.x * .24;
    const pixel = point.clone().project(c);
    return { x: point.x, z: point.z, u: (1 + pixel.x) * innerWidth / 2, v: (1 - pixel.y) * innerHeight / 2 };
  });
  await page.touchscreen.tap(target.u, target.v);
  await page.waitForFunction(({ x, z }) => {
    const p = window.camera().position;
    return Math.hypot(p.x - x, p.z - z) < .04;
  }, target);
  await page.tap('#plans'); await checkPlan(page);
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  console.log('Tap reached projected floor point');
  await page.close();
}

try {
  await desktop();
  await mobile();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
