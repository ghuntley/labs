// Real touch, keyboard, two live profiles, offline play and capture determinism.
// Run against an empty serve-realtime: CHROME=... NODE_PATH=... node tests/tax-advisor/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { CLAIMS } from '../../games/tax-advisor/src/rules.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.TAX_URL ?? 'http://localhost:8766/games/tax-advisor/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, query = '?debug&seed=4&tutorial=0', { offline = false } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) { await p.route('**/sdk/labs.js', r => r.abort()); await p.route('**/realtime/**', r => r.abort()); }
  await p.goto(base + query);
  await p.waitForSelector('body[data-screen=title]');
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const until = (p, want) => p.waitForFunction(w => Object.entries(w).every(([k, v]) => document.body.dataset[k] === String(v)), want);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
async function swipe(s, [x, y], [x2, y2], end = 'touchEnd') {
  await touch(s, 'touchStart', [x, y]);
  for (let i = 1; i <= 8; i++) await touch(s, 'touchMove', [x + (x2 - x) * i / 8, y + (y2 - y) * i / 8]);
  await touch(s, end);
}
const btn = (p, n) => p.evaluate(n => { const L = __tax.view.L, b = L.btn[n]; return [(b.x + b.w / 2) * L.k, (b.y + b.h / 2) * L.k]; }, n);
// Put a known, settled card on the desk and return its centre.
async function stage(p, truth, lane = 0) {
  const id = CLAIMS.filter(c => c.truth === truth && !c.bot)[lane + 3].id;
  await p.evaluate(([id, lane]) => {
    const { g, S } = __tax; S.skipIntro(g); g.spawnT = 1e9; g.goal = 50; g.dealt = Math.max(g.dealt, 6);
    g.cards = g.cards.filter(c => c.lane !== lane);
    const c = S.deal(g, { claim: id, kind: 'post', lane, gold: false }); c.age = 1; c.left = c.fuse = 60;
  }, [id, lane]);
  await p.waitForTimeout(450);
  return p.evaluate(lane => { const { g, view } = __tax; const c = g.cards.find(c => c.lane === lane), v = view.vis.get(c.uid); return [v.x * view.L.k, v.y * view.L.k]; }, lane);
}
const judged = async p => Number(await data(p, 'judged'));
const settle = p => p.evaluate(() => { __tax.g.spawnT = 1e9; });

try {
  // ── Phone, offline: menus, scrolling, swipes, taps, multi-touch.
  const m = await open(phone, undefined, { offline: true });
  const f = await m.context().newCDPSession(m);
  await m.tap('#openBook');
  await m.tap('.tab:nth-child(2)');
  assert.equal(await m.getAttribute('.tab:nth-child(2)', 'aria-selected'), 'true');
  await swipe(f, [195, 650], [195, 300]);
  await m.waitForFunction(() => document.querySelector('#book .sheet').scrollTop > 50);
  await m.evaluate(() => document.querySelector('#book .sheet').scrollTop = 0);
  await m.tap('#book [data-close]');
  await m.tap('#openSettings');
  await m.tap('#sBig');
  assert.equal(await m.evaluate(() => __tax.view.bigText), true);
  await m.tap('#sBig');
  await m.tap('#settings .big');
  await m.tap('#play');
  await until(m, { screen: 'brief' });
  await m.tap('#start');
  await until(m, { screen: 'play', live: false, mates: 1 });

  let c = await stage(m, false);
  await swipe(f, c, [c[0] - 30, c[1]], 'touchCancel');
  await touch(f, 'touchStart', c); await touch(f, 'touchMove', [c[0] - 150, c[1]]); await touch(f, 'touchCancel');
  assert.equal(await judged(m), 0, 'cancelled drags do nothing');
  await swipe(f, c, [c[0] - 140, c[1] + 5]);
  await until(m, { judged: 1, streak: 1 });
  c = await stage(m, true);
  await swipe(f, c, [c[0] + 140, c[1]]);
  await until(m, { judged: 2, streak: 2 });
  await stage(m, true);
  await m.touchscreen.tap(...await btn(m, 'look'));
  await until(m, { lookups: 1 });
  await m.touchscreen.tap(...await btn(m, 'file'));
  await until(m, { judged: 3 });
  // One thumb holds a card while the other taps Approve.
  c = await stage(m, true);
  const fb = await btn(m, 'file');
  await touch(f, 'touchStart', c);
  await touch(f, 'touchStart', c, fb);
  await until(m, { judged: 4 });
  await touch(f, 'touchEnd');
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  // Swipe up passes to the computer colleague.
  c = await stage(m, true);
  await swipe(f, c, [c[0], c[1] - 130]);
  await until(m, { cards: 0 });
  assert.equal(await judged(m), 4);
  // A wrong call explains itself.
  await stage(m, false);
  await m.touchscreen.tap(...await btn(m, 'file'));
  await until(m, { fix: true, hearts: 4 });
  await m.waitForTimeout(900);
  await m.touchscreen.tap(195, 420);
  await until(m, { fix: false });
  // Fact check by touch.
  await m.evaluate(() => { __tax.g.spawnT = 1e9; __tax.S.startReview(__tax.g); });
  await m.waitForTimeout(600);
  const lines = await m.evaluate(async () => {
    const { CLAIMS } = await import('./src/rules.js'); const { g, view } = __tax, k = view.L.k;
    return view.hits.filter(h => h.id === 'line' && !CLAIMS[g.review.lines[h.i].claim].truth).map(h => [(h.x + h.w / 2) * k, (h.y + h.h / 2) * k]);
  });
  for (const l of lines) await m.touchscreen.tap(...l);
  await m.touchscreen.tap(...await btn(m, 'file'));
  await until(m, { review: 'done' });
  assert.ok(await m.evaluate(() => __tax.g.review.perfect));
  await m.touchscreen.tap(...await btn(m, 'pause'));
  await until(m, { screen: 'pause' });
  await m.setViewportSize({ width: 844, height: 390 });
  await m.tap('#resume');
  await until(m, { screen: 'play', review: '' });
  await stage(m, false);
  const sizes = await m.evaluate(() => Object.values(__tax.view.L.btn).map(b => Math.min(b.w, b.h) * __tax.view.L.k));
  assert.ok(sizes.every(s => s >= 40), `landscape targets ${sizes}`);
  await m.touchscreen.tap(...await btn(m, 'shred'));
  await until(m, { cards: 0 });
  await m.context().close();
  console.log('ok touch');

  // ── Two profiles in one live firm.
  const a = await open(desk), b = await open(phone);
  for (const p of [a, b]) { await p.click('#play'); await p.click('#start'); }
  await until(a, { live: true, mates: 1 }); await until(b, { live: true, mates: 1 });
  await stage(a, true); await stage(b, true);
  await a.evaluate(() => { __tax.g.focus = __tax.g.cards[0].uid; });
  const hp0 = Number(await data(b, 'wave'));
  await a.keyboard.press('ArrowRight'); await settle(a);
  await b.waitForFunction(h => Number(document.body.dataset.wave) === h - 1, hp0);
  await stage(a, false);
  await a.keyboard.press('KeyE'); await settle(a);
  await b.waitForFunction(() => __tax.office.w.passes.length === 1);
  await b.evaluate(() => { const { g } = __tax; g.cards = []; g.spawnT = 0; });
  await b.waitForFunction(() => __tax.g.cards.some(c => c.from && c.age > 0.5));
  await b.touchscreen.tap(...await btn(b, 'shred'));
  for (const p of [a, b]) await p.waitForFunction(() => __tax.g.total.assists === 1);
  // Text entry in the shared panel keeps working; leaving returns the other to a computer colleague.
  await b.evaluate(() => { __tax.g.spawnT = 1e9; });
  await a.keyboard.press('Escape');
  await until(a, { screen: 'pause', seated: false });
  await until(b, { live: false, mates: 1 });
  assert.ok(await b.evaluate(() => __tax.office.mates()[0].bot));
  await a.click('#resume');
  await until(a, { live: true }); await until(b, { live: true });
  await b.context().close(); await a.context().close();
  console.log('ok live');

  // ── A full season by keyboard, saved locally and published on opt-in.
  const k = await open(desk, '?debug&seed=21&tutorial=1');
  await k.click('#labs-open');
  await k.check('#labs-publish');
  await k.click('#labs-close');
  await k.click('#play');
  await until(k, { screen: 'play' });
  const finish = () => k.evaluate(async () => {
    const { CLAIMS } = await import('./src/rules.js');
    const { g, S, act } = __tax;
    for (let i = 0; i < 20000 && document.body.dataset.screen === 'play'; i++) {
      if (g.phase === 'outro' || g.phase === 'intro') { g.phaseT = 99; }
      S.step(g, 0.1);
      if (g.review && !g.review.done && g.review.age > 0.5) { g.review.lines.forEach((l, j) => { if (!CLAIMS[l.claim].truth) S.strike(g, j); }); S.submitReview(g); }
      const c = S.focused(g);
      if (c && c.age > 0.4) { if (c.lesson === 'lookup' && !c.looked) act('look'); act(CLAIMS[c.claim].truth ? 'file' : 'shred'); }
      else act('none');
    }
  });
  for (let s = 0; s < 4; s++) {
    await finish(); await until(k, { screen: 'clear' });
    await k.waitForTimeout(450); await k.keyboard.press('Digit1');
    await until(k, { screen: 'brief' }); await k.keyboard.press('Enter'); await until(k, { screen: 'play', shift: s + 1 });
  }
  await finish(); await until(k, { screen: 'end' });
  const score = Number(await k.getAttribute('#endScore', 'data-value'));
  assert.ok(score > 1000);
  await k.click('#labs-results');
  await k.waitForSelector(`#labs-rows li[data-score="${score}"]`);
  await k.click('#labs-progress');
  await k.click('#labs-devices summary');
  await k.fill('#labs-code', 'abc');
  assert.equal(await k.inputValue('#labs-code'), 'abc');
  await k.click('#labs-close');
  await k.reload(); await until(k, { screen: 'title' });
  assert.match(await k.textContent('#record'), /15\/15/);
  await k.context().close();
  console.log('ok season');

  // ── Capture hook is deterministic.
  const grab = async () => {
    const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '?trailer=1'); await p.waitForFunction(() => window.__TRAILER__);
    const out = await p.evaluate(() => { const t = __TRAILER__; t.setup({ shift: 2, mates: ['A', 'B'] }); t.deal('meals', false); t.deal('gig', true, { kind: 'bot' }); t.frames(40); t.call(0); t.mate(1); t.frames(20); return [t.state(), t.canvas.toDataURL()]; });
    await p.context().close(); return out;
  };
  const [one, two] = [await grab(), await grab()];
  assert.deepEqual(one[0], two[0]); assert.ok(one[0].score > 0); assert.equal(one[1], two[1]);
  console.log('ok capture');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
