// Real touch, keyboard and mouse, saving, the leaderboard, two live profiles,
// offline play and deterministic capture. Needs an empty serve-realtime:
//   CHROME=... NODE_PATH=... node tests/bunker-crawl/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BUNKER_URL ?? 'http://localhost:8766/games/bunker-crawl/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.CHROME_ARGS?.split(' ').filter(Boolean) ?? [])] });
const errors = [];

async function open({ phone = false, offline = false, query = '?debug&seed=5' } = {}) {
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 960, height: 540 } });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !offline) errors.push(m.text()); });
  page.on('websocket', ws => ws.on('framereceived', ({ payload }) => { if (String(payload).includes('"t":"error"')) errors.push(String(payload)); }));
  if (offline) await page.route('**/sdk/labs.js', r => r.abort());
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints });
  const centre = sel => page.locator(sel).first().evaluate(n => {
    const r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (n.offsetWidth < 44 || n.offsetHeight < 44 || !n.contains(document.elementFromPoint(x, y))) throw Error(`cannot tap ${n.id || n.className} (${n.offsetWidth}x${n.offsetHeight})`);
    return { x, y };
  });
  const tap = async sel => {
    if (!phone) return page.locator(sel).first().click();
    await page.locator(sel).first().waitFor({ state: 'visible' });
    await page.locator(sel).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await touch('Start', await centre(sel)); await touch('End');
  };
  const swipe = async (sel, dy = -240) => {
    const b = await page.locator(sel).boundingBox(), f = { x: b.x + b.width / 2, y: b.y + b.height - 30, id: 1 };
    await touch('Start', f);
    for (let i = 1; i <= 10; i++) await touch('Move', { ...f, y: f.y + (dy * i) / 10 });
    await touch('End');
    await page.waitForFunction(s => document.querySelector(s).scrollTop > 0, sel);
    await page.waitForTimeout(1200); // a tap during a fling only stops it
  };
  const screen = s => page.waitForSelector(`body[data-screen=${s}]`);
  const game = (fn, arg) => page.evaluate(`(${fn})(window.__td, ${JSON.stringify(arg ?? null)})`);
  const until = (fn, arg) => page.waitForFunction(`(${fn})(window.__td, ${JSON.stringify(arg ?? null)})`);
  const pos = () => game(t => ({ x: t.g.p.x, z: t.g.p.z }));
  await page.goto(url + query);
  await screen('title');
  if (!offline) await until(t => t.room);
  return { page, context, touch, centre, tap, swipe, screen, game, until, pos };
}

try {
  // ---- phone: menus, creation, real touch controls ----
  const a = await open({ phone: true });
  assert.ok(await a.page.evaluate(() => document.body.classList.contains('touch')));
  await a.tap('#help');
  await a.page.waitForSelector('#dlgHelp[open]');
  await a.swipe('#helpBody');
  await a.tap('#dlgHelp [data-close]');
  await a.until(() => !document.querySelector('dialog[open]'));
  await a.tap('#settings');
  await a.page.locator('input[name=shake]').fill('0');
  await a.tap('#dlgSettings [data-close]');
  assert.equal(await a.game(t => t.view.comfort.shake), 0);

  await a.tap('#play'); await a.screen('create');
  await a.tap('.cls[data-cls="0"]');
  await a.until(() => document.getElementById('create').dataset.cls === '0');
  await a.swipe('#createBody');
  await a.tap('[data-step=quirks]');
  await a.tap('#createBody .card');
  await a.page.waitForSelector('#createBody .card.sel');
  await a.tap('[data-step=look]');
  const before = await a.page.textContent('[data-look=hair] output');
  await a.tap('[data-look=hair] button:last-child');
  await a.until((_, b) => document.querySelector('[data-look=hair] output').textContent !== b, before);
  await a.tap('#createGo'); await a.screen('play');
  assert.equal(await a.game(t => t.hero.quirks.length), 1);
  await a.until(t => t.sound.stems.fight);

  // One thumb steers while the other attacks, then dodges.
  const p0 = await a.pos();
  const stick = { x: 90, y: 540, id: 1 }, held = { ...stick, x: 150 };
  await a.touch('Start', stick);
  await a.touch('Move', { ...stick, x: 120 }); await a.touch('Move', held);
  await a.until((t, p) => Math.hypot(t.g.p.x - p.x, t.g.p.z - p.z) > 0.5, p0);
  const atk = { ...(await a.centre('#abAttack')), id: 2 };
  await a.touch('Start', held, atk);
  await a.until(t => t.g.input.attack && Math.hypot(t.g.input.mx, t.g.input.mz) > 0.5);
  await a.touch('End', atk);
  await a.until(t => !t.g.input.attack && Math.hypot(t.g.input.mx, t.g.input.mz) > 0.5);
  const dodge = { ...(await a.centre('#abDodge')), id: 3 };
  await a.touch('Start', held, dodge);
  await a.until(t => t.g.p.dodgeN < t.g.p.s.dodges);
  await a.touch('End');
  await a.until(t => !t.g.input.mx && !t.g.input.mz && !t.g.p.act);
  assert.equal(await a.page.evaluate(() => visualViewport.scale), 1);
  await a.touch('Start', stick); await a.touch('Move', held); await a.touch('Cancel');
  await a.until(t => !t.g.input.mx && !t.g.input.mz);

  // Drag a skill to aim it; a self-cast skill fires on press.
  const sk = { ...(await a.centre('#ab0')), id: 4 };
  await a.touch('Start', sk);
  await a.touch('Move', { ...sk, y: sk.y - 40 }); await a.touch('Move', { ...sk, y: sk.y - 80 });
  assert.equal(await a.game(t => t.g.p.cds[0]), 0);
  await a.touch('End');
  await a.until(t => t.g.p.cds[0] > 0);
  await a.until(t => !t.g.p.act);
  await a.touch('Start', { ...(await a.centre('#ab1')), id: 5 });
  await a.until(t => t.g.p.cds[1] > 0);
  await a.touch('End');
  await a.game(t => { t.g.p.hp = t.g.p.s.maxHp / 2; });
  await a.tap('#abFlask');
  await a.until(t => t.g.p.flasks < t.g.p.s.flasks);
  await a.game(t => { const c = t.g.chests[0]; t.g.p.x = c.x; t.g.p.z = c.z; t.g.god = true; });
  await a.tap('#abUse');
  await a.until(t => t.g.chests[0].open);

  // Build a survivor mid-run.
  await a.game(t => t.give());
  await a.tap('#openGear');
  await a.tap('#sheet .grid .cell');
  await a.tap('#equip');
  await a.page.waitForSelector('#sheet .detail .tag');
  await a.tap('#sheet [data-tab=skills]');
  await a.tap('#sheet .node.can');
  const free = await a.game(t => t.H.skillFree(t.hero));
  await a.tap('#learn');
  await a.until((t, n) => t.H.skillFree(t.hero) === n - 1, free);
  await a.tap('#sheetClose');
  await a.until(() => document.getElementById('sheet').hidden);

  // Down, up, rotate, pause.
  await a.game(t => t.down());
  await a.screen('dead');
  assert.match(await a.page.textContent('#deadBy'), /Felled by/);
  await a.tap('#respawn'); await a.screen('play');
  await a.game(t => { t.g.god = true; });
  await a.page.setViewportSize({ width: 844, height: 390 });
  await a.until(t => t.view.w === 844);
  for (const id of ['#abAttack', '#ab0', '#ab3', '#abDodge', '#abFlask', '#pause']) await a.centre(id);
  await a.tap('#pause'); await a.screen('paused');
  const frozen = await a.game(t => t.g.t);
  await a.page.waitForTimeout(400);
  assert.equal(await a.game(t => t.g.t), frozen);
  await a.tap('#resume'); await a.screen('play');
  await a.game(t => { t.clear(); t.finish(); });
  await a.screen('result');
  assert.match(await a.page.textContent('#resBest'), /New best/);
  await a.page.waitForTimeout(700);
  await a.tap('#home'); await a.screen('camp');
  await a.page.setViewportSize({ width: 390, height: 844 });
  await a.until(t => t.view.w === 390);

  // Camp: every tab opens, a building goes up, progress survives a reload.
  await a.tap('#campNav [data-tab=camp]');
  const lv0 = await a.game(t => t.hero.camp[0]);
  await a.tap('[data-build=fire]');
  await a.until((t, n) => t.hero.camp[0] === n + 1, lv0);
  for (const tab of ['gear', 'stats', 'skills', 'forge', 'pet', 'mods', 'brew', 'shop', 'look', 'codex']) {
    await a.tap(`#sheet [data-tab=${tab}]`);
    await a.page.waitForSelector(`#sheet[data-tab=${tab}]`);
  }
  await a.tap('#sheet [data-tab=shop]');
  await a.tap('#sheet .ware .cell'); await a.tap('#buy');
  await a.tap('#sheet [data-tab=forge]');
  await a.tap('#sheet .doll .cell'); await a.tap('#upgrade');
  await a.tap('#sheetClose');
  const saved = await a.game(t => t.H.pack(t.hero));
  await a.page.waitForTimeout(500);
  await a.page.reload(); await a.screen('title');
  assert.deepEqual(await a.game(t => t.H.pack(t.hero)), saved);
  assert.equal(await a.page.textContent('#playLbl'), 'Continue');
  await a.until(t => t.room);

  // ---- desktop: keyboard, mouse, leaderboard ----
  const b = await open({ query: '?debug&seed=77' });
  await b.tap('#ranks');
  await b.page.waitForSelector('#labs-feed:text("Live")');
  await b.page.check('#labs-publish'); await b.tap('#labs-close');
  await b.page.evaluate(() => document.activeElement.blur());
  await b.page.keyboard.press('Enter'); await b.screen('create');
  await b.tap('.cls[data-cls="1"]'); await b.tap('#createGo'); await b.screen('play');
  const q0 = await b.pos();
  await b.page.keyboard.down('KeyD');
  await b.until((t, p) => Math.hypot(t.g.p.x - p.x, t.g.p.z - p.z) > 0.8, q0);
  await b.page.keyboard.up('KeyD');
  await b.page.keyboard.press('Digit1');
  await b.until(t => t.g.p.cds[0] > 0);
  await b.page.keyboard.press('Space');
  await b.until(t => t.g.p.dodgeN < t.g.p.s.dodges);
  await b.page.mouse.click(480, 200);
  await b.until(t => t.g.p.path || t.g.p.goal || t.g.p.act);
  await b.page.keyboard.press('KeyK'); await b.page.waitForSelector('#sheet[data-tab=skills]');
  await b.page.keyboard.press('KeyC'); await b.page.waitForSelector('#sheet[data-tab=stats]');
  await b.page.keyboard.press('Escape'); await b.until(() => document.getElementById('sheet').hidden);
  await b.page.keyboard.press('Escape'); await b.screen('paused');
  await b.tap('#pauseSettings');
  await b.tap('[aria-label="Rebind Flask"]'); await b.page.keyboard.press('KeyH');
  assert.equal(await b.game(t => t.prefs.keys.flask), 'KeyH');
  await b.page.selectOption('select[name=quality]', 'medium');
  await b.page.waitForSelector('#scene[data-quality=medium]');
  await b.page.selectOption('select[name=quality]', 'auto');
  await b.tap('#dlgSettings [data-close]');
  await b.tap('#resume'); await b.screen('play');
  await b.game(t => { t.clear(); t.finish(); });
  await b.screen('result');
  await b.page.waitForTimeout(700);
  await b.tap('#again'); await b.until(t => t.g.floor === 2 && document.body.dataset.screen === 'play');
  await b.tap('#pause'); await b.tap('#quit'); await b.screen('camp');
  await b.tap('#campRanks');
  await b.page.waitForSelector('#labs-rows li[data-mine=true]');
  await b.tap('#labs-close');
  await b.tap('#plan');
  await b.tap('[data-floor="1"]');
  await b.page.click('#planBody .chip:has-text("1 AI crewmate")');
  await b.tap('#planGo'); await b.screen('play');
  assert.deepEqual(await b.game(t => [t.g.floor, t.g.allies.length]), [1, 1]);
  await b.tap('#pause'); await b.tap('#quit'); await b.screen('camp');

  // ---- two profiles in one live descent ----
  await a.tap('#coop');
  await a.until(t => t.crew?.live);
  assert.equal(await a.game(t => t.g.allies.filter(x => !x.remote).length), 1, 'AI company while alone');
  await b.tap('#campCoop');
  for (const p of [a, b]) await p.page.waitForSelector('#hud[data-live="2"]');
  assert.deepEqual(await a.game(t => [t.g.seed, t.g.floor]), await b.game(t => [t.g.seed, t.g.floor]));
  await b.page.waitForSelector('#crewList li[data-remote="1"]');
  for (const p of [a, b]) await p.game(t => { t.g.god = true; });
  await a.game(t => t.hurt(3, 0.5));
  await b.until(t => { const e = t.g.roster[3]; return e.hp < e.maxHp * 0.8; });
  await b.game(t => t.hurt(3, 5));
  await a.until(t => t.g.roster[3].dead);
  await a.game(t => { const c = t.g.chests[0]; t.g.p.x = c.x; t.g.p.z = c.z; t.act('use'); });
  await b.until(t => t.g.chests[0].open);
  await b.until(t => { const o = t.g.allies[0], c = t.g.chests[0]; return Math.hypot(o.x - c.x, o.z - c.z) < 1; });
  await b.game(t => { const o = t.g.allies[0]; t.g.p.x = o.x; t.g.p.z = o.z; });
  await a.until(t => Math.hypot(t.g.allies[0].x - t.g.p.x, t.g.allies[0].z - t.g.p.z) < 1.5);
  await a.tap('#abRally');
  await b.until(t => t.g.p.buffs.some(x => x.id === 'rally'));
  await b.game(t => t.down());
  await a.until(t => t.g.allies[0].dead);
  await b.until(t => !t.g.p.dead);
  await b.screen('play');
  await b.game(t => { t.g.god = true; });
  const floor = await a.game(t => t.g.floor);
  await a.game(t => t.clear());
  for (const p of [a, b]) await p.until(t => t.g.open);
  for (const p of [a, b]) await p.game(t => t.finish());
  for (const p of [a, b]) await p.until((t, f) => t.g.floor === f + 1 && t.crew.live && t.crew.humans === 1, floor);
  await b.tap('#pause'); await b.tap('#quit'); await b.screen('camp');
  await a.page.waitForSelector('#hud[data-live="1"]');
  await a.until(t => t.g.allies.length === 1 && !t.g.allies[0].remote);
  await a.tap('#pause'); await a.tap('#quit'); await a.screen('camp');
  await a.context.close(); await b.context.close();

  // ---- no network at all ----
  const c = await open({ offline: true });
  await c.tap('#coop'); await c.tap('#createGo'); await c.screen('play');
  assert.equal(await c.page.textContent('#live'), 'Offline');
  assert.equal(await c.game(t => t.g.allies.length), 1);
  await c.game(t => { t.clear(); t.finish(); });
  await c.screen('result');
  await c.page.reload(); await c.screen('title');
  assert.equal(await c.game(t => t.hero.cleared), 1);
  await c.context.close();

  // ---- deterministic capture ----
  const t = await browser.newPage({ viewport: { width: 480, height: 270 } });
  t.on('pageerror', e => errors.push(e.message));
  await t.goto(url + '?trailer=1&q=low');
  await t.waitForFunction(() => window.__TRAILER__, null, { timeout: 45000 });
  const shoot = () => t.evaluate(() => { const d = window.__TRAILER__; d.reset({ seed: 4, near: 2, hud: 'full' }); d.skip(3); d.step(); return [d.state(), d.events().length]; });
  const one = await shoot();
  assert.ok(one[1] > 0);
  assert.deepEqual(await shoot(), one);
  await t.evaluate(() => { const d = window.__TRAILER__; d.reset({ scene: 'camp' }); d.sheet('skills'); d.step(); });

  assert.deepEqual(errors, []);
  console.log('bunker-crawl browser ok');
} finally {
  await browser.close();
}
