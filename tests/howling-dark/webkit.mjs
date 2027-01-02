// iPhone and iPad in WebKit: taps, movement, dialogue, combat, puzzles, voices and saves.
// Needs serve-realtime and playwright-core with its WebKit build (`npx playwright install webkit`).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HOWLING_DARK_URL ?? 'http://localhost:8766/games/howling-dark/';
const q = process.env.QUALITY ?? 'min';
const browser = await webkit.launch();
const errors = [];
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const playing = (p, n) => wait(p, n => HD.screen === 'play' && HD.game && (!n || HD.game.ch.n === n) && document.getElementById('hud').dataset.state, n);
const go = async (p, n, step = 0, skip = true) => {
  await ev(p, ([n, step]) => { HD.launch(n - 1, step); }, [n, step]); await playing(p, n);
  await ev(p, skip => { HD.game.god = true; HD.game.auto = false; if (skip) HD.game.skipTalk(); }, skip);
  if (skip) await wait(p, () => document.getElementById('talk').hidden);
};
// WebKit has no multi-touch driver here, so held and dragged fingers are pointer events.
const finger = (p, type, sel, id, dx = 0, dy = 0) => ev(p, ([type, sel, id, dx, dy]) => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect(), F = (window.F ||= {});
  const [x, y] = (F[id] ||= [r.left + r.width / 2, r.top + r.height / 2]);
  e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x + dx, clientY: y + dy, bubbles: true, cancelable: true }));
  if (type === 'pointerup') delete F[id];
}, [type, sel, id, dx, dy]);
const edges = async (p, what) => {
  await p.waitForTimeout(500);
  const bad = await ev(p, () => [...document.querySelectorAll('#hud *')].filter(e => {
    if (e.closest('#board, #result') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect(), box = e.closest('#choices')?.getBoundingClientRect(); if (box && (r.bottom > box.bottom + 2 || r.top < box.top - 2)) return false;
    const x = (r.left + r.width / 2) / innerWidth, y = (r.top + r.height / 2) / innerHeight;
    return r.width > 0 && x > 0.36 && x < 0.64 && y > 0.4 && y < 0.6;
  }).map(e => e.id || e.className || e.textContent));
  assert.deepEqual(bad, [], `text in the middle of the view: ${what}`);
};
const fits = async (p, sel) => {
  const b = await p.locator(sel).first().boundingBox(), v = p.viewportSize();
  assert.ok(b && b.x >= -1 && b.y >= -1 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1, `${sel} fits on screen`);
};

// Draws an interior and open country and reports what was lit.
const drawn = () => (async () => {
  const A = window.__TRAILER__, R = A.view.R, out = [];
  for (const [n, step] of [[1, 3], [34, 3]]) {
    await A.scene(n, { step, idle: true }); A.skip(0.5); A.step(1 / 60);
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(R.canvas, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    let relief = 0, decals = 0;
    A.view.sc.root.traverse(o => { if (o.material?.userData?.u?.uRelief?.value.x > 0) relief++; if (o.material?.polygonOffset) decals++; });
    out.push({ env: A.game.L.id, light: sum / (64 * 36 * 3), relief, decals, q: R.q, vol: !!R.post.volRT, gi: !!R.post.giRT, dof: R.post.grade.uDof.value.y });
  }
  return out;
})();

try {
  // iPhones choose medium quality, so its shaders must compile here
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 200, height: 320 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
    p.setDefaultTimeout(240000);
    p.on('pageerror', e => errors.push(`render: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error') errors.push(`render: ${m.text().slice(0, 400)}`); });
    await p.goto(`${url}?trailer=1&q=medium`); await wait(p, () => window.__TRAILER__);
    for (const s of await p.evaluate(drawn)) assert.ok(s.light > 12 && s.light < 230 && s.relief > 0 && s.decals === 1, `${s.env} is drawn at medium quality (${s.light})`);
    await ctx.close(); console.log('medium quality: OK');
    if (process.env.ONLY === 'render') { assert.deepEqual(errors, []); await browser.close(); process.exit(0); }
  }
  for (const name of ['iPhone 13', 'iPhone 13 landscape', 'iPhone SE', 'iPad (gen 7)']) {
    const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1 }), p = await ctx.newPage();
    p.setDefaultTimeout(90000);
    p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    p.on('response', r => { if (r.status() >= 400 && r.url().includes('/games/howling-dark/')) errors.push(`${r.status()} ${r.url()}`); });
    await p.goto(`${url}?debug&q=${q}`); await screen(p, 'title'); await wait(p, () => window.HD);
    await fits(p, '#play');
    await p.tap('#settings'); await p.tap('#o-hints'); await p.tap('#o-hints'); await p.tap('#dlg-settings [data-close]');
    await p.tap('#play'); await playing(p, 1);
    await p.waitForSelector('#touch:not([hidden])');
    await wait(p, () => HD.link.status === 'live');
    // voices decode wherever the engine can play sound
    if (await ev(p, () => !!window.OfflineAudioContext)) assert.ok(await ev(p, async () => { const c = HD.CHAPTERS[0]; const b = await HD.sound.pack(c).clip(new OfflineAudioContext(1, 4410, 44100), c.open.v); return b?.duration > 1; }), 'voices decode');
    await edges(p, `${name} walking`);

    await finger(p, 'pointerdown', '#stickzone', 1); await finger(p, 'pointermove', '#stickzone', 1, 0, -50);
    await wait(p, () => HD.game.p.speed > 1); await finger(p, 'pointerup', '#stickzone', 1);

    await ev(p, () => { const g = HD.game, m = g.marks.find(m => !m.done); g.auto = false; g.place(m.x + 0.8, m.z + 0.8); });
    await p.waitForSelector('#prompt:not([hidden])');
    await ev(p, () => { const g = HD.game; g.bark = HD.CHAPTERS.flatMap(c => c.lore).reduce((a, b) => (b.t.length > a.t.length ? b : a)); g.barkT = 30; g.events.push({ type: 'bark', l: g.bark }); });
    await p.waitForSelector('#bark.on'); await edges(p, `${name} prompt`);
    await p.tap('#prompt'); await p.waitForSelector('#talk:not([hidden])'); await edges(p, `${name} dialogue`);
    await wait(p, () => HD.game.talk.t > 0.2); await p.tap('#next'); await wait(p, () => !HD.game.talk);

    await go(p, 4, 2, false); await p.tap('#skiptalk'); await p.waitForSelector('#choices button');
    await edges(p, `${name} choice`); await fits(p, '#choices button');
    await p.tap('#choices button >> nth=0'); await wait(p, () => HD.game.line && !HD.game.line.menu);

    await go(p, 5); await p.waitForSelector('#t-act:not([hidden])');
    for (const a of ['act', 'alt', 'dodge', 'special', 'art']) await fits(p, `[data-act=${a}]`);
    await finger(p, 'pointerdown', '#stickzone', 1); await finger(p, 'pointermove', '#stickzone', 1, 50, 0);
    await finger(p, 'pointerdown', '#t-act', 2);
    await wait(p, () => HD.game.p.comboT > 0 && HD.input.touch.x > 0.3);
    await finger(p, 'pointerup', '#t-act', 2); await finger(p, 'pointerup', '#stickzone', 1);
    await edges(p, `${name} fighting`);

    await go(p, 12, 0); await p.waitForSelector('#board:not([hidden])'); await fits(p, '#board .panel');
    await p.tap('#board .star.can >> nth=0'); await wait(p, () => HD.game.trial.path.length === 2);
    await go(p, 6, 0); await p.waitForSelector('#focuspad:not([hidden])');
    const v = p.viewportSize();
    for (let i = 0; i < 3; i++) await p.touchscreen.tap(v.width / 2, v.height / 2);
    await wait(p, () => HD.game.trial.v > 0.15);

    await go(p, 8, 0, false); await p.waitForSelector('#talk:not([hidden])');
    await ev(p, () => HD.game.advance()); const held = await ev(p, () => HD.game.line.t);
    await p.tap('#pause'); await screen(p, 'paused');
    await p.reload(); await screen(p, 'title'); assert.equal(await p.textContent('#playlabel'), 'Continue');
    await p.tap('#play'); await playing(p, 8); assert.equal(await ev(p, () => HD.game.line?.t), held);
    await p.tap('#sheetbtn'); await p.waitForSelector('#dlg-sheet[open]'); await p.tap('[data-k=art0]'); await p.tap('#dlg-sheet [data-close]'); await screen(p, 'play');
    await ctx.close();
    console.log(`${name}: OK`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
