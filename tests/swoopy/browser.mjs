// Against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/swoopy/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SWOOPY_URL ?? 'http://localhost:8766/games/swoopy/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', ...(process.env.SWOOPY_GL_ARGS?.split(' ') ?? [])] });
const errors = [];

async function open({ phone = false, offline = false, query = '?debug&seed=5' } = {}) {
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 960, height: 540 } });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', ws => ws.on('framereceived', ({ payload }) => { if (String(payload).includes('"t":"error"')) errors.push(String(payload)); }));
  if (offline) await page.route('**/sdk/labs.js', r => r.abort());
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints });
  const centre = sel => page.locator(sel).evaluate(n => {
    const r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 44 || r.height < 44 || !n.contains(document.elementFromPoint(x, y))) throw Error(`cannot tap ${n.id || n.className}`);
    return { x, y };
  });
  const tap = async sel => {
    if (!phone) return page.click(sel);
    await page.waitForSelector(sel, { state: 'visible' });
    await page.waitForTimeout(350); // let the panel settle
    await touch('Start', await centre(sel)); await touch('End');
  };
  const screen = s => page.waitForSelector(`body[data-screen=${s}]`);
  const game = fn => page.evaluate(`(${fn})(window.__swoopy)`);
  const until = (fn, arg) => page.waitForFunction(fn, arg);
  await page.goto(url + query);
  await screen('title');
  if (!offline) await until(() => window.__swoopy?.flock);
  return { page, context, touch, centre, tap, screen, game, until };
}

try {
  // ---- phone: menus, scrolling, real touch controls ----
  const a = await open({ phone: true });
  assert.ok(await a.page.evaluate(() => document.body.classList.contains('touch')));
  await a.tap('#help');
  await a.page.waitForSelector('#dlgHelp[open]');
  await a.page.waitForTimeout(300);
  const box = await a.page.locator('#dlgHelp .scroll').boundingBox();
  const f = { x: box.x + box.width / 2, y: box.y + box.height - 40, id: 1 };
  await a.touch('Start', f);
  for (let i = 1; i <= 10; i++) await a.touch('Move', { ...f, y: f.y - i * 30 });
  await a.touch('End');
  await a.until(() => document.querySelector('#dlgHelp .scroll').scrollTop > 0);
  await a.tap('#dlgHelp [data-close]');
  await a.until(() => !document.querySelector('dialog[open]'));

  await a.tap('#settings');
  await a.page.locator('input[name=shake]').fill('0');
  await a.tap('#dlgSettings [data-close]');
  assert.equal(await a.game(s => s.view.comfort.shake), 0);

  await a.tap('#play');
  await a.screen('play');
  await a.page.waitForSelector('#radar:not([hidden])');
  // Two fingers at once: one swoops, the other drops.
  const mid = { x: 195, y: 420, id: 1 }, drop = { ...(await a.centre('#drop')), id: 2 };
  await a.touch('Start', mid);
  await a.until(() => window.__swoopy.g.dives === 1);
  await a.touch('Start', mid, drop);
  await a.until(() => window.__swoopy.g.poops === 9);
  await a.touch('Move', { ...mid, x: 230 }, drop);
  await a.touch('End');
  assert.equal(await a.game(s => s.g.dives), 1);
  assert.equal(await a.page.evaluate(() => visualViewport.scale), 1);
  await a.until(() => window.__swoopy.g.bird.state === 'hover');
  await a.touch('Start', mid); await a.touch('End');
  await a.until(() => window.__swoopy.g.t - window.__swoopy.g.bird.since > 0.3);
  await a.touch('Start', mid); await a.touch('Cancel');
  assert.ok(await a.game(s => s.g.bird.pulled || s.g.dives > 2), 'second tap pulls up');

  await a.game(s => { s.g.charge = 100; s.g.charged = true; });
  await a.page.waitForSelector('#boost.ready');
  await a.tap('#boost');
  await a.until(() => window.__swoopy.g.stamps === 1);

  await a.page.setViewportSize({ width: 844, height: 390 });
  await a.until(() => window.__swoopy.view.w === 844);
  await a.tap('#pause');
  await a.screen('paused');
  const frozen = await a.game(s => s.g.t);
  await a.page.waitForTimeout(400);
  assert.equal(await a.game(s => s.g.t), frozen);
  await a.game(s => { s.g.score = Math.max(s.g.score, 500); s.g.swoops = 25; });
  await a.tap('#quit');
  await a.screen('result');
  assert.match(await a.page.textContent('#resBest'), /New best/);
  assert.equal(await a.page.locator('#unlocks .unlock').count(), 1);
  await a.page.waitForTimeout(700);
  await a.tap('#again');
  await a.screen('play');
  assert.equal(await a.game(s => s.g.score), 0);
  await a.tap('#pause'); await a.tap('#quit'); await a.screen('result'); await a.tap('#home'); await a.screen('title');
  assert.match(await a.page.textContent('#record'), /Best/);
  await a.page.setViewportSize({ width: 390, height: 844 });

  // ---- desktop keyboard ----
  const b = await open();
  await b.page.keyboard.press('Enter');
  await b.screen('play');
  await b.page.keyboard.press('Space');
  await b.until(() => window.__swoopy.g.dives === 1);
  await b.page.keyboard.press('KeyS');
  await b.until(() => window.__swoopy.g.poops === 9);
  await b.page.keyboard.press('Escape'); await b.screen('paused');
  await b.page.keyboard.press('Escape'); await b.screen('play');
  await b.game(s => { s.g.lives = 0; s.g.cause = 'cyclist'; s.finish(); });
  await b.screen('result');
  assert.match(await b.page.textContent('#cause'), /Larry/);
  await b.tap('#home'); await b.screen('title');

  // ---- two profiles in the public flock ----
  await b.tap('#race');
  await b.until(() => window.__swoopy.race?.round > 0);
  await a.tap('#race');
  for (const p of [a, b]) await p.page.waitForSelector('#hud[data-live="2"]');
  assert.equal(await a.game(s => s.race.seed), await b.game(s => s.race.seed));
  await b.until(() => document.getElementById('hud').dataset.state === 'live');
  await b.game(s => { s.g.score = 1230; });
  await a.until(() => [...document.querySelectorAll('#board li:not(.me)')].some(li => li.textContent.includes('1,230')));
  await a.until(() => window.__swoopy.flock.list.some(p => p.visible));
  assert.ok(Math.abs((await a.game(s => s.g.t)) - (await b.game(s => s.g.t))) < 2.5, 'shared clock');
  for (const p of [a, b]) { await p.tap('#pause'); await p.tap('#quit'); await p.screen('title'); }

  // ---- private room with typed code ----
  await b.tap('#mates'); await b.tap('#create');
  await b.page.waitForSelector('#lobbyRoom:not([hidden])');
  const code = await b.page.textContent('#roomCode');
  assert.match(code, /^[A-Z0-9]{8}$/);
  assert.ok(await b.page.isDisabled('#start'));
  await a.tap('#mates'); await a.tap('#code');
  await a.page.keyboard.type(code.toLowerCase());
  await a.tap('#join');
  await b.until(() => document.querySelectorAll('#members li').length === 2);
  assert.ok(await a.page.isHidden('#start'));
  await b.tap('#start');
  for (const p of [a, b]) await p.screen('play');
  assert.equal(await a.game(s => s.race.seed), await b.game(s => s.race.seed));
  await a.until(() => document.getElementById('hud').dataset.state === 'live');
  await a.touch('Start', mid); await a.touch('End');
  await b.until(() => window.__swoopy.flock.list.some(p => p.visible && p.swoop));
  await a.tap('#pause'); await a.tap('#quit'); await a.screen('title');
  await b.screen('result');
  assert.match(await b.page.textContent('#resKicker'), /cut short/);
  await a.context.close(); await b.context.close();

  // ---- no network at all ----
  const c = await open({ offline: true });
  await c.tap('#mates'); await c.tap('#create');
  assert.match(await c.page.textContent('#lobbyMsg'), /offline/);
  await c.tap('#lobbyBack');
  await c.tap('#race');
  await c.until(() => document.getElementById('hud').dataset.state === 'live' && document.querySelectorAll('#board li').length === 4);
  assert.equal(await c.page.textContent('#live'), 'Offline');
  await c.game(s => { s.race.t0 -= 200000; });
  await c.screen('result');
  assert.equal(await c.page.locator('#final li').count(), 4);
  await c.context.close();

  // ---- deterministic capture ----
  const t = await browser.newPage({ viewport: { width: 480, height: 270 } });
  t.on('pageerror', e => errors.push(e.message));
  await t.goto(url + '?trailer=1&q=low');
  await t.waitForFunction(() => window.__TRAILER__, null, { timeout: 45000 });
  const shoot = () => t.evaluate(() => { const d = window.__TRAILER__; d.reset({ seed: 4 }); d.skip(6); return d.step(); });
  assert.deepEqual(await shoot(), await shoot());

  assert.deepEqual(errors, []);
  console.log('swoopy browser ok');
} finally {
  await browser.close();
}
