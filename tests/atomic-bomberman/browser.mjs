// Real touch, keyboard and two-profile checks against an empty serve-realtime.
// CHROME=... NODE_PATH=... node tests/atomic-bomberman/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BOMBER_URL ?? 'http://localhost:8766/games/atomic-bomberman/';
const only = process.env.BOMBER_ONLY; // 'online' for a quick live smoke test
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open({ mobile = false, offline = false, query = '', viewport } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: viewport ?? { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
    : { viewport: viewport ?? { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor() { super(); window.__ac = this; window.__loops = 0; }
      createBufferSource() { const n = super.createBufferSource(), go = n.start.bind(n); n.start = (...a) => { if (n.loop && n.buffer?.duration > 10) window.__loops++; return go(...a); }; return n; }
    };
  });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await p.waitForSelector('body[data-screen=title]');
  return p;
}
const data = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, k, v, timeout) => p.waitForFunction(([k, v]) => document.body.dataset[k] === v, [k, String(v)], { timeout });
const center = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const touch = (s, type, pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const sleep = ms => new Promise(r => setTimeout(r, ms));

try {
  if (!only) {
    // ---- phone, offline
    const m = await open({ mobile: true, offline: true });
    const cdp = await m.context().newCDPSession(m);
    await m.tap('#helpBtn'); await until(m, 'screen', 'help');
    const [hx, hy] = await center(m, '#helpBody');
    await touch(cdp, 'touchStart', [[hx, hy + 150]]);
    for (let i = 1; i <= 12; i++) { await touch(cdp, 'touchMove', [[hx, hy + 150 - i * 25]]); await sleep(16); }
    await touch(cdp, 'touchEnd', []);
    await m.waitForFunction(() => document.getElementById('helpBody').scrollTop > 80);
    await m.tap('#helpBack'); await until(m, 'screen', 'title');

    await m.tap('#roomBtn'); await m.tap('#codeIn'); await m.keyboard.type('abcd2345');
    assert.equal(await m.inputValue('#codeIn'), 'abcd2345');
    await m.tap('#joinBtn');
    await m.waitForFunction(() => document.getElementById('roomErr').textContent.length > 0);
    await m.tap('#roomBack');

    await m.tap('#playBtn'); await until(m, 'phase', 'play');
    assert.ok(await m.isVisible('#touch'));
    const [sx, sy] = await center(m, '#stick'), [bx, by] = await center(m, '#btnBomb');
    const start = await data(m);
    // Steer and bomb at the same time with two thumbs.
    await touch(cdp, 'touchStart', [[sx, sy, 1]]);
    await touch(cdp, 'touchMove', [[sx + 20, sy, 1]]);
    await touch(cdp, 'touchMove', [[sx + 45, sy, 1]]);
    await touch(cdp, 'touchStart', [[sx + 45, sy, 1], [bx, by, 2]]);
    await m.waitForFunction(() => document.querySelector('#kit b')?.textContent === '0/1');
    await touch(cdp, 'touchEnd', [[bx, by, 2]]).catch(() => {});
    await touch(cdp, 'touchMove', [[sx + 45, sy, 1]]);
    await m.waitForFunction(x => +document.body.dataset.px > x + 0.5, +start.px);
    await touch(cdp, 'touchEnd', []);
    await sleep(100);
    const a = (await data(m)).px; await sleep(200);
    assert.equal((await data(m)).px, a, 'stops when the thumb lifts');
    // A cancelled touch must not stick.
    await touch(cdp, 'touchStart', [[sx, sy, 1]]); await touch(cdp, 'touchMove', [[sx - 45, sy, 1]]);
    await touch(cdp, 'touchCancel', []); await sleep(100);
    const c1 = (await data(m)).px; await sleep(200);
    assert.equal((await data(m)).px, c1);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);
    await m.tap('#muteBtn svg');
    assert.equal(await m.getAttribute('#muteBtn', 'aria-pressed'), 'true');
    await m.setViewportSize({ width: 844, height: 390 }); await sleep(200);
    const bb = await m.locator('#btnBomb').boundingBox();
    assert.ok(bb.x + bb.width <= 844 && bb.y + bb.height <= 390);
    await m.tap('#pauseBtn'); await until(m, 'screen', 'pause');
    await m.tap('#pauseSet'); await m.tap('[data-key=reduced]');
    assert.ok(await m.evaluate(() => document.body.classList.contains('reduced')));
    await m.tap('#setBack'); await m.tap('#quitBtn'); await until(m, 'screen', 'title');
    // Quick match keeps playing with no server.
    await m.tap('#quickBtn'); await until(m, 'phase', 'play'); await until(m, 'net', 'offline');
    await m.context().close();
    console.log('ok touch: scroll, text entry, two-thumb play, cancel, rotate, offline quick match');

    // ---- desktop keyboard through a whole short match
    const d = await open({ offline: true, query: '?quickround=8' });
    await d.click('#setupBtn');
    for (let i = 0; i < 6; i++) await d.click('[aria-label="Decrease Bombers"]');
    await d.click('#setupGo'); await until(d, 'phase', 'play');
    assert.equal((await data(d)).players, '2');
    await d.waitForFunction(() => window.__ac?.state === 'running' && window.__loops > 0);
    await d.keyboard.down('ArrowRight'); await sleep(250); await d.keyboard.up('ArrowRight');
    assert.ok(+(await data(d)).px > 0.5);
    await d.keyboard.press('Escape'); await until(d, 'screen', 'pause');
    const frozen = (await data(d)).px; await sleep(200); assert.equal((await data(d)).px, frozen);
    await d.keyboard.press('Escape'); await until(d, 'screen', 'play');
    for (let i = 0; i < 6; i++) {
      await until(d, 'phase', 'play');
      await d.keyboard.press('Space');
      await until(d, 'screen', 'scores', 30000);
      if ((await data(d)).phase === 'final') break;
      await d.click('#nextBtn');
    }
    assert.equal(await d.textContent('#nextBtn'), 'Rematch');
    assert.equal(await d.locator('#scoreList li').count(), 2);
    await d.click('#nextBtn'); await until(d, 'round', 1); await until(d, 'screen', 'play');
    await d.context().close();
    console.log('ok desktop: setup, move, pause, full match, rematch');

    // ---- deterministic capture
    const t = await open({ query: '?trailer=1', viewport: { width: 960, height: 540 } });
    const reqs = []; t.on('request', r => reqs.push(r.url()));
    await t.waitForFunction(() => window.__TRAILER__);
    const shoot = () => t.evaluate(() => { const T = window.__TRAILER__; T.scene({ arena: 'mine', seed: 11, warmup: 3 }); const s = T.step(1 / 60, 60); return JSON.stringify(s.players) + s.t.toFixed(3); });
    assert.equal(await shoot(), await shoot());
    assert.ok(!reqs.some(u => /\/(sdk|realtime)\//.test(u)));
    await t.context().close();
    console.log('ok trailer hook is deterministic and offline');
  }

  // ---- two profiles in quick match
  const A = await open(), B = await open({ mobile: true });
  await A.click('#quickBtn'); await until(A, 'net', 'waiting');
  await B.tap('#quickBtn');
  await until(A, 'online', true); await until(B, 'online', true);
  await until(A, 'phase', 'play'); await until(B, 'phase', 'play');
  const [da, db] = [await data(A), await data(B)];
  assert.equal(da.arena, db.arena); assert.equal(da.players, '10');
  assert.notEqual(da.px + da.py, db.px + db.py);
  await A.keyboard.press('Space');
  await A.waitForFunction(() => document.querySelector('#kit b')?.textContent.startsWith('0/'));
  // Standing on the bomb: both screens agree that A is out.
  await A.waitForFunction(() => document.body.dataset.state !== 'alive');
  await B.waitForFunction(() => document.querySelector('#roster li').classList.contains('dead'));
  await A.context().close(); await B.context().close();
  console.log('ok quick match across two profiles');

  // ---- private room
  const H = await open(), G = await open();
  await H.click('#roomBtn'); await H.click('#createBtn');
  await H.waitForSelector('#lobby:not([hidden])');
  const code = await H.textContent('#codeOut');
  assert.match(code, /^[A-Z0-9]{8}$/);
  assert.ok(await H.isDisabled('#startBtn'));
  await G.click('#roomBtn'); await G.fill('#codeIn', code); await G.click('#joinBtn');
  await H.waitForFunction(() => document.querySelectorAll('#lobbyList li').length === 2);
  await H.click('#startBtn');
  await until(H, 'online', true); await until(G, 'online', true);
  await until(G, 'phase', 'play');
  assert.equal((await data(G)).arena, (await data(H)).arena);
  await G.keyboard.press('Space');
  await H.waitForFunction(() => document.querySelectorAll('#roster li')[1].classList.contains('dead'));
  await G.context().close(); await H.context().close();
  console.log('ok private room across two profiles');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
