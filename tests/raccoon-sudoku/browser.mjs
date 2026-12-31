// node --test tests/raccoon-sudoku/browser.mjs against an empty serve-realtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cells, patch, solve } from '../../games/raccoon-sudoku/js/sudoku.js';
import { rules } from '../../games/raccoon-sudoku/js/tuning.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.PAW_URL ?? 'http://localhost:8766/games/raccoon-sudoku/';
assert.equal(new URL(url).hostname, 'localhost');
const cell = (i, id = 'board') => `#${id} [data-cell="${i}"]`;
const key = n => `#numbers [data-digit="${n}"]`;

async function open(t, mobile, offline = false) {
  const page = await t.browser.newPage(mobile ? {
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
  } : { viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(8500);
  page.on('pageerror', err => t.errors.push(err.message));
  let latest;
  page.on('websocket', ws => ws.on('framereceived', ({ payload }) => {
    const packet = JSON.parse(payload);
    if (packet.t === 'room.snapshot') latest = packet.view;
    if (packet.t === 'error') t.errors.push(packet.code);
  }));
  if (offline) {
    await page.route('**/sdk/labs.js', r => r.abort());
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } }));
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const center = selector => page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable ${el.id}`);
    return { x, y };
  });
  const tap = async selector => {
    if (!mobile) return page.click(selector);
    await page.waitForSelector(selector);
    await touch('touchStart', await center(selector)); await touch('touchEnd');
  };
  const wait = selector => page.waitForSelector(selector);
  const grid = () => page.locator('#board button').evaluateAll(nodes => nodes.map(n => Number(n.dataset.digit)));
  await page.goto(url);
  await page.waitForSelector(key(1), { state: 'attached' });
  return { page, touch, center, tap, wait, grid, view: () => latest };
}

async function seat(t) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const errors = [];
  t.after(async () => { await browser.close(); assert.deepEqual(errors, []); });
  return { browser, errors };
}
async function charge(p, minimum) {
  const grid = await p.grid(), solution = solve(grid);
  assert.ok(solution);
  for (const i of cells.filter(i => !grid[i])) {
    if (p.view().match.charge >= minimum) return;
    await p.tap(cell(i)); await p.tap(key(solution[i]));
    await p.wait(`${cell(i)}.placed`);
  }
  assert.fail('no charge');
}

test('two profiles: private lobby → real placements → sonar → targeted hit → shield/ink → cleanse → forfeit', async t => {
  const env = await seat(t), a = await open(env, true), b = await open(env, false);
  await a.tap('#friends'); await a.tap('#host'); await a.wait('#room-code:visible');
  const code = await a.page.textContent('#room-code');
  assert.match(code, /^[A-Z2-9]{8}$/);
  await b.tap('#friends'); await b.page.fill('#code', code); await b.tap('#join');
  await a.wait('#start:enabled'); await a.tap('#start');
  for (const p of [a,b]) await p.wait('body[data-screen=play]');
  assert.equal(a.view().roomId, b.view().roomId);
  assert.notEqual(a.view().match.me, b.view().match.me);
  assert.notDeepEqual(await a.grid(), await b.grid());
  await Promise.all([charge(a, 4), charge(b, 2)]);
  for (const p of [a,b]) {
    assert.ok(p.view().members.every(m => m.state === null));
    assert.equal(p.view().match.players[1 - p.view().match.me].radar, '?'.repeat(81));
    assert.ok(!('solution' in p.view().match));
  }
  await a.tap('#to-radar'); await a.wait('#radar');
  const enemy = await b.grid();
  // Prefer a newly placed digit for the contact, rather than a given.
  const exposed = cells.filter(i => enemy[i] && patch[i].some(j => !enemy[j]));
  const filled = exposed.find(i => b.view().match.clues[i] === '0') ?? exposed[0];
  const empty = patch[filled].find(i => !enemy[i]);
  const bank = a.view().match.charge;
  await a.tap(cell(empty, 'radar'));
  await a.wait(`${cell(empty, 'radar')}[data-mark=o]`);
  await a.wait(`${cell(filled, 'radar')}[data-mark="!"]`);
  await b.wait('#notice:text("missed")');
  assert.equal(b.view().match.incoming.damage, 0);
  assert.equal(a.view().match.charge, bank - rules.shot);
  assert.equal(b.view().match.players[0].radar, '?'.repeat(81));
  await a.page.waitForTimeout(rules.reloadMs);
  await a.tap(cell(filled, 'radar'));
  await a.wait(`${cell(filled, 'radar')}[data-mark=x]`);
  await b.wait(`${cell(filled)}.ink`);
  assert.equal(a.view().match.receipt.kind, 'hit');
  assert.equal(a.view().match.charge, bank - 2 * rules.shot);
  assert.deepEqual(a.view().match.players.map(p => p.hp), [7,6]);
  assert.deepEqual(b.view().match.players.map(p => p.hp), [7,6]);
  assert.equal(b.view().match.incoming.serial, a.view().match.receipt.serial);
  assert.deepEqual(b.view().match.ink, patch[filled]);
  assert.equal(await b.page.locator('.ink').count(), patch[filled].length);
  const solution = solve(enemy);
  await b.tap(cell(empty)); await b.page.keyboard.press(String(solution[empty]));
  await b.wait(`${cell(empty)}.placed`);
  assert.equal(await b.page.locator('.ink').count(), 0);
  await b.tap('#pause'); await b.tap('#quit');
  await a.wait('#result-title:text("You win!")');
  assert.equal(a.view().match.reason, 'standing');
  await a.tap('#home');
  await Promise.all([a.tap('#quick'), b.tap('#quick')]);
  for (const p of [a,b]) await p.wait('#mode:text("2 live")');
  assert.equal(a.view().mode, 'quick-v1');
  assert.equal(a.view().roomId, b.view().roomId);
  assert.equal(a.view().match.charge, 0);
  await a.tap('#pause'); await a.tap('#quit');
  await b.wait('#result-title:text("You win!")');
});

test('offline touch, text, scroll, simultaneous drag + notes, cancellation, pause, retry and keyboard', async t => {
  const p = await open(await seat(t), true, true), { page, tap, wait, touch, center } = p;
  await tap('#friends'); await tap('#code'); await page.keyboard.type('ABCDEFGH');
  assert.equal(await page.inputValue('#code'), 'ABCDEFGH');
  await tap('#invite .close');
  await page.setViewportSize({ width: 375, height: 600 });
  await tap('#help');
  await touch('touchStart', { x: 158, y: 409 });
  for (let i = 0; i < 12; i++) await touch('touchMove', { x: 158, y: 385 - i * 22 });
  await touch('touchEnd');
  await page.waitForFunction(() => document.getElementById('manual').scrollTop > 10);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await tap('#quick'); await wait('#mode:text("Solo vs AI")');
  const grid = await p.grid(), answer = solve(grid), holes = cells.filter(i => !grid[i]);
  await tap('#notes'); await wait('#notes[aria-pressed=true]');
  const start = { ...await center(cell(holes[0])), id: 1 }, end = { ...await center(cell(holes[2])), id: 1 };
  await touch('touchStart', start); await touch('touchMove', end);
  await touch('touchStart', end, { ...await center(key(6)), id: 2 });
  await wait(`${cell(holes[2])} .jots:has-text("6")`);
  await touch('touchCancel');
  await page.keyboard.press('Backspace'); await page.keyboard.press('n');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('s');
  await page.keyboard.press(String(answer[holes[2]]));
  await wait(`${cell(holes[2])}.placed`);
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  await tap('#pause'); await wait('#menu[open]');
  const paused = await page.textContent('time');
  await page.waitForTimeout(1100); assert.equal(await page.textContent('time'), paused);
  await tap('#restart'); await wait('#solved:text("0 / 40")');
  await page.setViewportSize({ width: 844, height: 390 });
  await center('#notes'); await center('#splash');
});
