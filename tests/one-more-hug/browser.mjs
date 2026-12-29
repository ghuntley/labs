// Run on an empty local nursery with CHROME set and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { chart } from '../../games/one-more-hug/js/songs.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HUG_URL ?? 'http://localhost:8766/games/one-more-hug/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const phone = { width: 390, height: 844 }, landscape = { width: 844, height: 390 };
const errors = [];
async function open(offline = false) {
  const page = await browser.newPage({ viewport: phone, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Observe real Web Audio without replacing its clock or oscillators.
    window.AudioContext = class extends AudioContext {
      constructor(options) { super(options); window.audioCtx = this; window.tones = 0; }
      createOscillator() { window.tones++; return super.createOscillator(); }
    };
  });
  if (offline) {
    await page.route('**/sdk/labs.js', route => route.abort());
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('Unavailable'); } }));
  }
  await page.goto(url);
  return page;
}
const live = (page, count) => page.waitForFunction(n => document.querySelector('#live').textContent === `${n} live`, count);
const screen = (page, name) => page.waitForSelector(`body[data-screen="${name}"]`);
const points = (...pairs) => pairs.map(([x, y], id) => ({ x, y, id }));
const touch = (session, type, touchPoints = []) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
const beat = (page, cue, stars) => page.waitForFunction(([kind, count]) =>
  document.querySelector('#pad.on-beat')?.dataset.cue === kind &&
  (count == null || Number(document.querySelector('#stars').textContent) === count), [cue, stars]);

try {
  const a = await open(), b = await open();
  const session = await a.context().newCDPSession(a);
  await a.setViewportSize(landscape);
  assert.equal(await a.evaluate(() => !!window.audioCtx), false);
  await a.tap('#help');
  await a.waitForFunction(() => window.audioCtx?.state === 'running');
  await touch(session, 'touchStart', points([421, 280]));
  for (let y = 264; y > 63; y -= 16) await touch(session, 'touchMove', points([421, y]));
  await touch(session, 'touchEnd');
  await a.waitForFunction(() => document.querySelector('#manual').scrollTop > 55);
  await a.tap('#manual .primary');
  await a.setViewportSize(phone);
  await a.tap('#settings');
  await a.tap('#reduced');
  assert.equal(await a.isDisabled('#shake'), await a.isChecked('#reduced'));
  await a.tap('#prefs .primary');
  await a.tap('#play');
  await live(a, 1);
  await b.keyboard.press('Enter');
  await Promise.all([live(a, 2), live(b, 2)]);
  await b.waitForFunction(() => window.audioCtx?.state === 'running');
  // A real Perfect earns the other player's next missed pat, not a second hit for us.
  await beat(a, 'pat');
  await a.waitForTimeout(175);
  await a.touchscreen.tap(175, 560);
  await b.waitForSelector('#spare:visible');
  await b.waitForSelector('#feedback:text-is("Shared star!")');
  assert.equal(await b.textContent('#stars'), '1');
  await a.tap('#pause');
  await live(b, 1);
  await a.tap('#resume');
  await live(b, 2);
  assert.equal(await a.textContent('#stars'), '1');
  assert.equal(await b.isVisible('#spare'), false);
  await touch(session, 'touchStart', points([101, 320], [270, 420]));
  await touch(session, 'touchMove', points([72, 150], [300, 620]));
  assert.equal(await a.getAttribute('#pad', 'aria-pressed'), 'true');
  await touch(session, 'touchCancel');
  assert.equal(await a.getAttribute('#pad', 'aria-pressed'), 'false');
  assert.equal(await a.evaluate(() => visualViewport.scale), 1);
  await a.close(); await b.close();
  console.log('Two profiles: gift, pause/leave/rejoin, no replay; touch scroll, pinch and cancellation OK');

  const p = await open(true);
  const finger = await p.context().newCDPSession(p);
  await p.tap('#play');
  await screen(p, 'play');
  for (let i = 0; i < 11; i++) { await beat(p, 'pat', i); await p.touchscreen.tap(116, 509); }
  await beat(p, 'hug');
  await touch(finger, 'touchStart', points([120, 500]));
  await touch(finger, 'touchMove', points([370, 50]));
  await p.waitForSelector('#prompt:text-is("Keep holding…")');
  await beat(p, 'release');
  await touch(finger, 'touchEnd');
  await p.setViewportSize(landscape);
  for (let i = 0; i < 6; i++) { await beat(p, 'tuck', i + 13); await p.touchscreen.tap(611, 217); }
  await p.waitForSelector('#prompt:text-is("Shhh… don’t tap")');
  await screen(p, 'result');
  assert.equal(await p.textContent('#total'), '20 / 20');
  assert.equal(await p.textContent('#max-combo'), '20');
  assert.equal(await p.textContent('#miss'), '0 Miss');
  assert.ok(parseFloat(await p.textContent('#final-accuracy')) >= 60);
  assert.match(await p.textContent('#unlock'), /Unlocked: Rabbit on the Run/);
  assert.ok(await p.isVisible('#next'));
  assert.ok(await p.evaluate(() => window.tones > 100));
  assert.equal(await p.textContent('#live'), 'Solo');
  await p.tap('#retry');
  assert.equal(await p.textContent('#stars'), '0');
  await p.keyboard.press('Escape');
  await screen(p, 'paused');
  await p.tap('#quit');
  await screen(p, 'title');
  await p.close();
  console.log('Blocked SDK and storage: 20/20 via touch, captured hug, rotation, retry and quit OK');

  const k = await open();
  await k.tap('#setlist');
  assert.deepEqual(await k.locator('#levels button').allTextContents(), ['Easy', 'Medium', 'Hard', 'Expert']);
  assert.equal(await k.locator('#tracks :disabled').count(), 4);
  await k.tap('#levels button:text-is("Expert")');
  await k.reload();
  assert.equal(await k.textContent('#difficulty'), 'Expert');
  await k.keyboard.press('Enter');
  await live(k, 1);
  const score = chart(0, 3);
  assert.equal(await k.textContent('#target'), String(score.cues.length));
  const partner = await open();
  await partner.tap('#play');
  await Promise.all([live(k, 2), live(partner, 2)]);
  for (const [i, { kind }] of score.cues.entries()) {
    if (kind === 'quiet') break;
    await beat(k, kind, i);
    if (kind === 'hug') await k.keyboard.down('f');
    else if (kind === 'release') await k.keyboard.up('f');
    else await k.keyboard.press('f');
    if (i === 20) {
      await partner.waitForFunction(() => document.querySelector('#peers').textContent === '★21');
      assert.equal(await k.textContent('#multiplier'), '×4');
    }
  }
  await screen(k, 'result');
  await partner.close();
  assert.equal(await k.textContent('#max-combo'), String(score.cues.length));
  const best = await k.evaluate(() => JSON.parse(localStorage.getItem('one-more-hug.setlist-v1')).bests['0:3']);
  assert.equal(best.score, Number(await k.textContent('#final-score')));
  assert.equal(best.grade, await k.textContent('#grade'));
  assert.ok(Math.abs(best.accuracy - parseFloat(await k.textContent('#final-accuracy'))) < .101);
  await k.tap('#next');
  await k.waitForSelector('#playing-song:text-is("Rabbit on the Run · Expert")');
  await k.tap('#sound');
  await k.reload();
  await k.tap('#setlist');
  assert.equal(await k.locator('#tracks :disabled').count(), 3);
  assert.ok((await k.textContent('#song-0')).includes(`${best.score} pts`));
  await k.tap('#levels button:text-is("Easy")');
  assert.ok(await k.isEnabled('#song-1'));
  await k.tap('#song-1');
  await beat(k, 'pat');
  await k.touchscreen.tap(130, 450);
  await k.waitForSelector('#stars:text-is("1")');
  await k.close();
  assert.deepEqual(errors, []);
  console.log('Expert keyboard run, live verse rollover, saved bests, Next Song and muted Easy touch OK');
} finally { await browser.close(); }
