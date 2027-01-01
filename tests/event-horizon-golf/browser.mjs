// Against an empty serve-realtime, with CHROME set and playwright-core on NODE_PATH.
// Real touch input offline, keyboard play on desktop, two live profiles and a private match.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.GOLF_URL || 'http://localhost:8766/games/event-horizon-golf/';
assert.equal(new URL(url).hostname, 'localhost');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ width = 960, height = 600, mobile = false, offline = false, query = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  if (offline) await page.route('**/sdk/labs.js', r => r.abort());
  await page.goto(url + query);
  await page.waitForSelector('body[data-screen=title]');
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const center = sel => page.locator(sel).first().evaluate(n => {
    const b = n.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (b.width < 44 || b.height < 44 || !n.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable ${n.id || n.className}`);
    return { x, y };
  });
  const tap = async sel => { await page.waitForSelector(sel); await page.waitForTimeout(350); await touch('touchStart', await center(sel)); await touch('touchEnd'); };
  const phase = p => page.waitForSelector(`body[data-phase=${p}]`);
  const screen = s => page.waitForSelector(`body[data-screen=${s}]`);
  const data = k => page.evaluate(k => document.body.dataset[k], k);
  return { page, context, touch, tap, center, phase, screen, data };
}

// The pull vector that produces a given shot, or the caddie's line.
const pullFor = (page, into = false) => page.evaluate(into => {
  const G = window.__ehg, c = G.stage.c, l = G.play.lie;
  let a, p;
  if (into) { const h = c.bodies.find(b => b.kind === 'hole'); a = Math.atan2(h.y - l.y, h.x - l.x); p = 850; }
  else { const s = G.solve(); a = (s.a / 7200) * Math.PI * 2; p = s.p; }
  const o = G.toScreen(l.x, l.y), q = G.toScreen(l.x + Math.cos(a) * 50, l.y + Math.sin(a) * 50);
  const n = Math.hypot(q.x - o.x, q.y - o.y);
  const full = Math.min(260, Math.max(150, Math.min(innerWidth, innerHeight) * 0.3));
  const L = 14 + (p / 1000) * (full - 14);
  return { x: (-(q.x - o.x) / n) * L, y: (-(q.y - o.y) / n) * L };
}, into);

async function holeOut(t) {
  for (let i = 0; i < 10; i++) {
    await t.page.waitForFunction(() => ['aim', 'over', 'wait'].includes(document.body.dataset.phase));
    if ((await t.data('phase')) !== 'aim') return;
    await t.page.evaluate(() => window.__ehg.shootRaw(window.__ehg.best()));
  }
}

try {
  // ---- phone, offline
  const m = await open({ width: 390, height: 700, mobile: true, offline: true });
  await m.tap('#openSettings');
  await m.page.waitForSelector('body[data-modal=settings]');
  await m.touch('touchStart', { x: 100, y: 560 });
  for (let y = 540; y >= 260; y -= 20) await m.touch('touchMove', { x: 100, y });
  await m.touch('touchEnd');
  await m.page.waitForFunction(() => document.querySelector('#settings .panel').scrollTop > 50);
  await m.page.evaluate(() => (document.querySelector('#settings .panel').scrollTop = 0));
  await m.tap('#settings [data-close]');

  await m.tap('#openCourse');
  await m.page.waitForSelector('body[data-modal=select]');
  await m.page.waitForTimeout(400);
  const card = await m.page.locator('.holeCard').nth(2).boundingBox();
  await m.touch('touchStart', { x: card.x + 60, y: card.y + 50 });
  for (let k = 1; k <= 8; k++) await m.touch('touchMove', { x: card.x + 60, y: card.y + 50 - k * 25 });
  await m.touch('touchEnd');
  await m.page.waitForFunction(() => document.querySelector('#select .panel').scrollTop > 50);
  await m.tap('#select [data-close]').catch(async () => { await m.page.evaluate(() => (document.querySelector('#select .panel').scrollTop = 0)); await m.tap('#select [data-close]'); });

  await m.tap('#playFriends');
  await m.tap('#codeIn');
  await m.page.keyboard.type('abcd');
  assert.equal(await m.page.inputValue('#codeIn'), 'abcd');
  assert.ok(await m.page.isDisabled('#btnCreate'));
  await m.tap('#friends [data-close]');

  await m.tap('#playTour');
  await m.screen('play');
  await m.page.waitForTimeout(700);
  await m.touch('touchStart', { x: 200, y: 400 }); await m.touch('touchEnd');
  await m.phase('aim');

  const drag = async (v, end = 'touchEnd', back = false) => {
    const x0 = 195, y0 = 360;
    await m.touch('touchStart', { x: x0, y: y0, id: 1 });
    for (let k = 1; k <= 6; k++) await m.touch('touchMove', { x: x0 + (v.x * k) / 6, y: y0 + (v.y * k) / 6, id: 1 });
    await m.page.waitForSelector('#aimInfo:not([hidden])');
    // a second finger must not disturb the aim
    await m.touch('touchStart', { x: x0 + v.x, y: y0 + v.y, id: 1 }, { x: 60, y: 250, id: 2 });
    await m.touch('touchMove', { x: x0 + v.x, y: y0 + v.y, id: 1 }, { x: 80, y: 270, id: 2 });
    if (back) await m.touch('touchMove', { x: x0, y: y0, id: 1 }, { x: 80, y: 270, id: 2 });
    await m.touch(end);
  };
  await drag({ x: 0, y: 90 }, 'touchCancel');
  await drag({ x: 0, y: 90 }, 'touchEnd', true);
  await m.page.waitForTimeout(300);
  assert.equal(await m.data('strokes'), '0', 'cancelled drags do not shoot');
  assert.equal(await m.page.evaluate(() => visualViewport.scale), 1);

  await drag(await pullFor(m.page));
  await m.phase('fly');
  assert.equal(await m.data('strokes'), '1');
  await m.tap('#btnDrop').catch(() => {});
  await m.page.waitForFunction(() => ['aim', 'over'].includes(document.body.dataset.phase));

  await m.tap('#btnPause'); await m.screen('paused');
  await m.tap('#btnQuit'); await m.screen('title');
  await m.tap('#playLive'); await m.screen('play');
  await m.page.waitForFunction(() => document.querySelectorAll('#board li').length === 4);
  assert.equal(await m.page.textContent('#liveCount'), 'Offline');
  await m.context.close();
  console.log('touch ok');

  // ---- desktop keyboard, then two live profiles
  const a = await open();
  await a.page.click('#playTour');
  await a.screen('play');
  await a.page.keyboard.press('Space');
  await a.phase('aim');
  await a.page.keyboard.press('KeyH');
  await a.page.waitForSelector('body[data-aim=set]');
  await a.page.keyboard.press('Space');
  await a.phase('fly');
  await a.page.keyboard.press('Escape'); await a.screen('paused');
  await a.page.click('#btnQuit'); await a.screen('title');

  const b = await open({ width: 800, height: 500 });
  await a.page.click('#playLive');
  await a.page.waitForSelector('body[data-live="1"]');
  await b.page.click('#playLive');
  await Promise.all([a, b].map(t => t.page.waitForSelector('body[data-live="2"]')));
  await Promise.all([a, b].map(t => t.phase('aim')));
  assert.equal(await a.data('hole'), await b.data('hole'));

  const v = await pullFor(b.page, true);
  await b.page.mouse.move(400, 250); await b.page.mouse.down();
  await b.page.mouse.move(400 + v.x, 250 + v.y, { steps: 6 });
  await a.page.waitForFunction(() => [...window.__ehg.rivals.values()].some(r => r.r.aim));
  await b.page.mouse.up();
  await a.page.waitForFunction(() => [...window.__ehg.rivals.values()].some(r => r.flight));
  await a.page.waitForFunction(() => [...window.__ehg.rivals.values()].some(r => r.r.out > 0));
  await b.page.waitForFunction(() => document.body.dataset.phase === 'aim');
  const [seen, real] = await Promise.all([
    a.page.evaluate(() => { const s = [...window.__ehg.rivals.values()][0].r.state; return s.e; }),
    b.page.evaluate(() => [Math.round(window.__ehg.play.lie.x * 10), Math.round(window.__ehg.play.lie.y * 10)]),
  ]);
  assert.deepEqual(seen, real, 'peers agree on the lie');
  assert.equal(await a.page.evaluate(() => window.__ehg.arena.mass), await b.page.evaluate(() => window.__ehg.arena.mass));

  await a.page.keyboard.press('Digit2');
  await b.page.waitForFunction(() => [...window.__ehg.rivals.values()].some(r => r.a.emote?.k === 1));

  await holeOut(a);
  await b.page.waitForFunction(() => window.__ehg.arena.w.first > 0 && window.__ehg.arena.left <= 35000);
  await b.page.click('#btnPause'); await b.page.click('#btnConcede');
  await Promise.all([a, b].map(t => t.page.waitForSelector('#tally:not([hidden])')));
  const totals = t => t.page.$$eval('#tRows li b', n => n.map(x => x.textContent));
  assert.deepEqual(await totals(a), await totals(b));
  assert.equal(await a.page.textContent('#tTitle'), 'You take the hole');
  await Promise.all([a, b].map(t => t.page.click('#tLeave')));
  await Promise.all([a, b].map(t => t.screen('title')));
  console.log('live ok');

  // ---- private match
  await a.page.click('#playFriends');
  await a.page.click('#btnCreate');
  await a.page.waitForSelector('#frLobby:not([hidden])');
  const code = await a.page.textContent('#roomCode');
  await b.page.click('#playFriends');
  await b.page.fill('#codeIn', code);
  await b.page.click('#btnJoin');
  await a.page.click('#btnStart');
  await Promise.all([a, b].map(t => t.page.waitForSelector('body[data-mode=match][data-phase=aim]')));
  assert.equal(await a.data('hole'), await b.data('hole'));
  await b.page.click('#btnPause'); await b.page.click('#btnQuit');
  await a.phase('final');
  assert.match(await a.page.textContent('#tNext'), /left/);
  console.log('match ok');

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
