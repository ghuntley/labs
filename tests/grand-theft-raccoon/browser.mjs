// Run against an otherwise empty local serve-realtime instance. No debug
// teleportation or synthetic DOM click shortcuts: drive actual pointer inputs.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.RACCOON_URL || 'http://localhost:8766/games/grand-theft-raccoon/';
assert.equal(new URL(url).hostname, 'localhost');
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
const errors = [];
async function open(mobile = false, offline = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 760, height: 460 },
    hasTouch: mobile,
    isMobile: mobile,
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (e) => {
    if (/Shader Error|GL_INVALID|WebGL context lost/i.test(e.text())) errors.push(e.text());
  });
  if (offline) await page.route('**/sdk/labs.js', (route) => route.abort());
  await page.goto(url);
  await page.waitForSelector('#play:enabled');
  return page;
}
async function wait(page, predicate) {
  await page.waitForFunction(predicate, null, { timeout: 45000 });
}
const info = (page) => page.locator('#hud').evaluate((el) => ({ ...el.dataset }));
async function touch() {
  const p = await open(true, true),
    cdp = await p.context().newCDPSession(p);
  const mid = async (id, n) => {
    const r = await p.locator('#' + id).boundingBox();
    assert.ok(r.width >= 44 && r.height >= 44, id);
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: n };
  };
  const fingers = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints });
  await p.tap('#settings');
  assert.equal(await p.inputValue('#quality'), 'Mobile-60');
  await p.tap('#set-music');
  assert.equal(await p.getAttribute('#set-music', 'aria-pressed'), 'true');
  const r = await p.locator('#options').boundingBox();
  const at = { x: r.x + 34, y: r.y + r.height - 13, id: 2 };
  await fingers('Start', at);
  for (let i = 1; i <= 9; i++) await fingers('Move', { ...at, y: at.y - i * 27 });
  await fingers('End');
  await wait(p, () => document.getElementById('options').scrollTop > 0);
  await p.tap('#resume');
  await p.tap('#play');
  await wait(p, () => document.body.dataset.screen === 'play');
  await p.tap('#grab');
  await wait(p, () => document.getElementById('hud').dataset.tips === '1');
  assert.equal((await info(p)).online, '0');
  const stick = await mid('stick', 11),
    jump = await mid('jump', 12),
    up = { ...stick, y: stick.y - 50 };
  await fingers('Start', stick);
  await fingers('Move', up);
  await fingers('Start', up, jump);
  await wait(p, () => document.getElementById('hud').dataset.hops === '1');
  assert.equal(await p.getAttribute('#stick', 'aria-pressed'), 'true');
  assert.equal(await p.getAttribute('#jump', 'aria-pressed'), 'true');
  await fingers('End');
  await wait(p, () => !document.querySelector('[data-game-controls] [aria-pressed=true]'));
  await p.setViewportSize({ width: 844, height: 390 });
  for (const k of ['jump', 'honk', 'grab', 'ride', 'stick']) {
    const pt = await mid(k, 1);
    assert.ok(pt.x > 0 && pt.x < 844 && pt.y > 0 && pt.y < 390);
  }
  await fingers('Start', await mid('stick', 8));
  await fingers('Cancel');
  await p.tap('#honk');
  await wait(p, () => document.getElementById('hud').dataset.horns === '1');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await p.tap('#pause');
  await p.tap('#resume');
  await p.close();
  console.log('offline, options scrolling, genuine multi-touch, rotate and cancel passed');
}
async function start() {
  const p = await open();
  await p.click('#play');
  await wait(p, () => document.getElementById('hud').dataset.online === '1');
  return p;
}
async function crew() {
  const a = await start();
  await a.keyboard.press('e');
  await wait(a, () => document.getElementById('hud').dataset.snacks === '3');
  const b = await start();
  await wait(b, () => document.getElementById('hud').dataset.tipped === '1');
  assert.equal((await info(a)).seed, (await info(b)).seed);
  await wait(a, () => document.querySelector('#tags span'));
  await b.keyboard.press('f');
  await wait(b, () => document.getElementById('hud').dataset.ride === '2');
  await wait(a, () => !document.getElementById('prompt').textContent.includes('Skateboard'));
  await b.keyboard.press('f');
  await wait(b, () => document.getElementById('hud').dataset.ride === '0');
  await a.keyboard.down('w');
  await wait(a, () => document.getElementById('prompt').textContent.includes('Crack'));
  await a.keyboard.up('w');
  await a.keyboard.press('e');
  await wait(b, () => document.getElementById('hud').dataset.stage === '1');
  await b.keyboard.press('h');
  await wait(a, () => document.getElementById('hud').dataset.stage === '2');
  await a.keyboard.press('e');
  await wait(b, () => document.getElementById('hud').dataset.stage === '3');
  await a.keyboard.down('w');
  await wait(a, () => document.getElementById('prompt').textContent.includes('Deliver'));
  await a.keyboard.up('w');
  await a.keyboard.press('e');
  await wait(b, () => document.getElementById('hud').dataset.jobs === '1');
  const final = await info(b);
  assert.ok(+final.cash >= 505);
  assert.equal(final.heat, '0');
  assert.equal(final.stage, '0');
  await b.keyboard.press('Escape');
  await wait(a, () => document.getElementById('hud').dataset.crew === '1');
  await b.click('#resume');
  await wait(a, () => document.getElementById('hud').dataset.crew === '2');
  await wait(b, () => document.getElementById('hud').dataset.jobs === '1');
  assert.equal((await info(b)).cash, final.cash);
  await a.close();
  await b.close();
  console.log('independent crew, late tip, car ownership, distraction, full heist and rejoin passed');
}
try {
  await touch();
  await crew();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
