// With serve-realtime running, point NODE_PATH at a temporary playwright-core
// install. Uses real CDP touch sequences; no click(), synthetic DOM events or
// test-only hooks into the game. Only talks to the throwaway loopback service.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const url = `http://localhost:${Number(process.env.PORT) || 8766}/games/decks-please/`;
const errors = [];
async function device(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(6000);
  page.on('pageerror', err => errors.push(err.message));
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const center = selector => page.locator(selector).evaluate(button => {
    const r = button.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.height < 44 || r.width < 44 || !button.contains(document.elementFromPoint(x, y))) {
      const hit = document.elementFromPoint(x, y);
      throw Error(`Unreachable button: ${button.outerHTML.slice(0, 100)} ${JSON.stringify(r)} hit ${hit?.outerHTML.slice(0, 90)}`);
    }
    return { x, y };
  });
  const tap = async selector => {
    await touch('touchStart', await center(selector));
    await touch('touchEnd');
  };
  const view = screen => page.waitForSelector(`#game[data-screen="${screen}"]`);
  const audit = async () => {
    const broken = await page.evaluate(async () => {
      // Sample settled paper; the stamp intentionally overshoots on impact.
      await Promise.allSettled(document.getAnimations().map(a => a.finished));
      const visible = Array.from(document.querySelectorAll('#game button, .line, .hud .metric, article, .decision, .sheet'))
        .filter(el => el.getClientRects().length);
      const rects = visible.map(el => el.getBoundingClientRect());
      return visible.flatMap((el, i) => {
        const r = rects[i];
        const bad = r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1 ||
          el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2 ||
          (el.matches('button') && (r.height < 44 || r.width < 44)) ||
          visible.some((other, j) => !other.contains(el) && !el.contains(other) &&
            Math.min(r.right, rects[j].right) - Math.max(r.left, rects[j].left) > 1 &&
            Math.min(r.bottom, rects[j].bottom) - Math.max(r.top, rects[j].top) > 1);
        return bad ? [el.id || el.className] : [];
      });
    });
    assert.deepEqual(broken, [], `layout @ ${width}×${height}: ${broken.join()}`);
  };
  return { page, center, tap, touch, view, audit };
}
try {
  for (const [w, h, insets] of [[390, 844, '--top:47px;--bottom:34px'], [375, 667, ''],
    [844, 390, '--left:47px;--right:47px;--bottom:21px'], [1280, 800, '']]) {
    const { page, center, touch, tap, view, audit } = await device(w, h);
    const gate = Promise.withResolvers();
    await page.route('**/sdk/labs.js', async route => { await gate.promise; await route.continue(); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: `:root { ${insets} }` });
    await page.evaluate(() => document.fonts.ready);
    await view('title');
    await audit();
    // The SDK attaching with a finger down must not move PLAY or eat the tap.
    const point = await center('#play');
    await touch('touchStart', point);
    gate.resolve();
    await page.waitForSelector('#labs-open', { state: 'attached' });
    assert.deepEqual(await center('#play'), point);
    await touch('touchEnd');
    await view('review');
    await audit();
    await tap('#menu');
    await tap('#close');
    await tap('#audio');
    await tap('#audio');
    const pinch = (type, gap) => touch(type, { x: w / 2 - gap, y: h / 2, id: 1 }, { x: w / 2 + gap, y: h / 2, id: 2 });
    await pinch('touchStart', 12); await pinch('touchMove', 65); await pinch('touchMove', 114); await touch('touchEnd');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await tap('#inspect');
    await tap('[data-field=stage]');
    const swipe = async (selector, dx) => {
      const { x, y } = await center(selector);
      await touch('touchStart', { x, y });
      await touch('touchMove', { x: x + dx / 2, y });
      await touch('touchMove', { x: x + dx, y });
      await touch('touchEnd');
    };
    await swipe('[data-field=stage]', -80);
    assert.equal(await page.textContent('#deck [data-page][aria-pressed=true]'), 'Round');
    assert.equal(await page.textContent('#deck [data-pinned]'), 'Overview');
    assert.equal(await page.getAttribute('#game', 'data-picked'), '1');
    await swipe('[data-field=round]', 80);
    assert.equal(await page.getAttribute('[data-field=stage]', 'aria-pressed'), 'true');
    if (w < 1000) await tap('[data-doc="2"]');
    await tap('[data-field=r2]');
    assert.match(await page.textContent('#status'), /Stage still pinned/);
    await tap('[data-field=r1]');
    assert.equal(await page.textContent('#inspect'), 'Interrogate');
    await audit();
    await tap('#inspect');
    assert.match(await page.textContent('#pitch'), /26 chips/);
    const passPoint = await center('#pass');
    await touch('touchStart', passPoint); await touch('touchEnd');
    if (w < 1000) {
      // Next now occupies that same spot. A bouncing thumb must not skip the receipt.
      await touch('touchStart', passPoint); await touch('touchEnd');
      assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    }
    await view('verdict');
    assert.match(await page.textContent('#status'), /Correct · \+\$500/);
    await audit();
    await tap('#next');
    await tap('#deck [data-page="1"]');
    await audit();
    await tap('#wire');
    await view('verdict');
    assert.match(await page.textContent('.citation'), /loser round/);
    await tap('#next');
    await tap('#deck [data-page="2"]');
    await audit();
    if (w < 1000) await tap('[data-doc="1"]');
    await tap('#dossier [data-page="2"]');
    assert.match(await page.textContent('[data-field=diligence]'), /FBI/);
    await tap('#wire'); await tap('#next');
    await view('ledger');
    await audit();
    assert.equal(await page.textContent('.net strong'), '$500');
    await tap('#advance');
    await view('review');
    assert.equal(await page.textContent('#week'), 'Week 52');
    await audit();
    await tap('#menu');
    await page.locator('#quit').scrollIntoViewIfNeeded();
    await tap('#quit');
    await view('title');
    await audit();
    await page.reload();
    await view('title');
    assert.equal(await page.textContent('#selection'), 'Week 52');
    await tap('#earlier'); await tap('#play');
    assert.equal(await page.textContent('#week'), 'Week 51');
    await page.close();
    console.log('ok touch', w, h);
  }
  {
    const { page, tap, view } = await device(390, 844);
    await page.goto(url); await tap('#play');
    const keys = page.keyboard;
    await keys.press('1'); await keys.down('ArrowRight'); await keys.press('Escape');
    await page.waitForSelector('#info[open]');
    await tap('#motion'); await tap('#resume');
    await page.waitForTimeout(320);
    await keys.up('ArrowRight');
    assert.equal(await page.textContent('#deck [aria-pressed=true]'), 'Round', 'no repeats after pause');
    await keys.press('ArrowLeft'); await keys.press('ArrowDown'); await keys.press('ArrowDown');
    await keys.press('Enter');
    assert.equal(await page.getAttribute('[data-field=stage]', 'aria-pressed'), 'true');
    await keys.press('3'); await keys.press('Enter'); await keys.press('i'); await keys.press('p');
    await view('verdict');
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    assert.match(await page.textContent('.receipt'), /\$500/);
    await page.reload(); await view('title'); await tap('#help');
    assert.equal(await page.getAttribute('#motion', 'aria-pressed'), 'true');
    await tap('#motion');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('#motion:disabled[aria-pressed=true]');
    await tap('#close'); await tap('#play'); await tap('#wire');
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.close();
    console.log('ok keyboard, pause and reduced motion');
  }
  {
    const { page, view, tap } = await device(375, 667);
    await page.route('**/sdk/labs.js', route => route.abort());
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } });
      window.AudioContext = undefined;
    });
    await page.goto(url);
    await view('title'); await tap('#play');
    for (const call of ['pass', 'pass', 'wire']) { await tap('#' + call); await tap('#next'); }
    await tap('#home');
    assert.equal(await page.textContent('#selection'), 'Week 52');
    await tap('#endless');
    await view('review');
    assert.equal(await page.textContent('#week'), 'Endless');
    await page.close();
    console.log('ok no SDK, storage or audio');
  }
  {
    const { page, tap, view } = await device(390, 844);
    let scores = 0;
    page.on('request', req => { if (req.url().endsWith('/scores') && req.method() === 'POST') scores++; });
    await page.goto(url); await tap('#records');
    await page.waitForSelector('#labs-open'); await tap('#labs-open');
    await page.waitForFunction(() => document.getElementById('labs-feed').textContent === 'Live');
    await tap('label:has(#labs-publish)'); await tap('#labs-close'); await tap('#close');
    await tap('#play');
    for (const call of ['pass', 'pass', 'wire']) { await tap('#' + call); await tap('#next'); }
    await view('ledger'); await tap('#home'); await tap('#records'); await tap('#labs-open');
    await page.waitForSelector('#labs-rows [data-mine=true][data-score="1250"]');
    await tap('#labs-progress');
    assert.match(await page.textContent('#labs-current'), /Week 52/);
    assert.equal(scores, 1);
    await page.close();
    console.log('ok leaderboard and checkpoint');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
