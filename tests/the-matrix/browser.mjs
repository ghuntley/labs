// Real keyboard, mouse and multi-touch input, saved progress, two live profiles,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const pw = createRequire(import.meta.url)('playwright-core'), { chromium } = pw;
const url = process.env.MX_URL ?? 'http://localhost:8766/games/the-matrix/';
const only = process.env.ONLY, live = !!process.env.LIVE_SMOKE, shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', ...(!process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.TMO || 90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout }).catch(async e => { console.log('timed out waiting for', String(fn), await p.evaluate(() => ({ s: __MX__.screen, st: __MX__.g?.state, ch: __MX__.g?.chapter?.id, live: __MX__.live.status, err: __MX__.err, w: __MX__.net?.w })).catch(() => 0), errors); throw e; });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const playing = (p, ch) => wait(p, ch => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.realTime > 0.1 && !__MX__.g.loading, ch);
const range = async (p, b = 0) => { await ev(p, b => __MX__.range(b), b); await wait(p, b => __MX__.g.beat === b && __MX__.g.player && !__MX__.g.loading && __MX__.g.setId === 'construct', b); };
const go = async (p, ch, b = 0) => { await ev(p, ([ch, b]) => __MX__.play(ch, b), [ch, b]); await playing(p, /^(spar|siege)$/.test(ch) ? ch + '-v1' : ch); };
const finish = p => ev(p, () => { const g = __MX__.g; g.score(500); g.beat = g.chapter.beats.length - 1; g.state = 'play'; g.nextBeat(); });
const done = async p => { await ev(p, () => __MX__.toTitle?.()); await p.waitForTimeout(300); await p.context().close(); };
const want = k => !only || only.split(',').includes(k);
// Text in the HUD must stay out of the middle of the screen and inside the viewport.
const edges = async (p, what) => {
  await p.waitForTimeout(450);
  const bad = await ev(p, async () => {
    const { inClear } = await import('./core/layout.js'), g = __MX__.g, out = [], thumbs = __MX__.dev.device === 'touch' && !g.cine;
    const walk = document.createTreeWalker(document.getElementById('hud'), NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const e = n.parentElement; if (!n.textContent.trim() || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const b of r.getClientRects()) if (b.width && (inClear(innerWidth, innerHeight, b.x, b.y + 3, b.width, b.height - 6, thumbs) || b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1)) out.push(`${e.closest('[id]').id}: ${n.textContent.slice(0, 30)}`);
    }
    return out;
  });
  assert.deepEqual(bad, [], `HUD text placement: ${what}`);
};

try {
  if (want('desk')) {
    const a = await open();
    await snap(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.click('#o-holdCombo');
    await a.click('#k-emote'); await a.keyboard.press('KeyU'); assert.match(await a.textContent('#k-emote'), /U/);
    await snap(a, 'settings');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#help'); assert.ok(await a.locator('#helptable tr').count() > 10); await a.click('#credits summary'); await wait(a, () => /three\.js/.test(document.getElementById('creditlist').textContent)); await a.click('#dlg-help [data-close]');

    await a.click('#play'); await playing(a, 'trace');
    assert.equal(await ev(a, () => __MX__.settings.shake), 0);
    await range(a);
    await a.keyboard.down('KeyW'); await wait(a, () => __MX__.g.player.pos[2] > 1); await a.keyboard.up('KeyW');
    await a.keyboard.press('Escape'); await screen(a, 'paused'); await snap(a, 'pause');
    const frozen = await ev(a, () => __MX__.g.realTime); await a.waitForTimeout(400); assert.equal(await ev(a, () => __MX__.g.realTime), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.keyboard.down('KeyW'); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.up('KeyW');
    await snap(a, 'prompt'); await edges(a, 'prompt');
    await a.waitForTimeout(250); await a.keyboard.press('KeyE');
    await a.waitForSelector('#choices:not([hidden]) button'); await a.waitForTimeout(300); await snap(a, 'choices'); await edges(a, 'choices');
    await a.click('#choices button:nth-child(2)'); await wait(a, () => __MX__.g.vars.pick === 1);
    await a.waitForSelector('#sub:not([hidden])'); await a.waitForTimeout(600); await snap(a, 'sub'); await edges(a, 'subtitles');
    await a.keyboard.press('Space'); await wait(a, () => __MX__.g.line?.id === 'r.2');
    await a.keyboard.down('KeyV'); await wait(a, () => !__MX__.g.cine); await a.keyboard.up('KeyV');
    await a.waitForSelector('#qte:not([hidden])'); await a.waitForTimeout(300); await snap(a, 'qte'); await edges(a, 'timed prompt'); await a.keyboard.press('Space');
    await wait(a, () => __MX__.g.beat === 1 && __MX__.g.combat.enemies.length === 1);
    await a.waitForSelector('#vitals:not([hidden])');
    for (let i = 0; i < 80 && await ev(a, () => __MX__.g.state === 'play'); i++) { await a.keyboard.press(i % 4 === 3 ? 'KeyK' : 'KeyJ'); await a.waitForTimeout(180); if (i === 3) await snap(a, 'fight'); }
    await screen(a, 'result'); assert.equal(await a.getAttribute('#result', 'data-kind'), 'done'); await snap(a, 'result');
    await a.waitForTimeout(400); await a.click('#rnext'); await playing(a, 'rooftops');
    await ev(a, () => { __MX__.g.fail('Test failure'); }); await screen(a, 'result'); assert.equal(await a.textContent('#rtext'), 'Test failure'); await snap(a, 'dead');
    await a.waitForTimeout(400); await a.click('#rnext'); await wait(a, () => __MX__.screen === 'play' && __MX__.g.state === 'play');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/29 cleared/); assert.match(await a.textContent('#playsub'), /^2\./);
    await a.click('#chapters'); assert.equal(await a.locator('.ch').count(), 29); await snap(a, 'chapters');
    await a.click('[data-scenes="dojo"]'); await a.waitForSelector('[data-scene="0"]'); await snap(a, 'scenes');
    await a.click('#chlist .back'); await a.click('[data-scenes="dojo"]'); await a.click('[data-scene="0"]'); await playing(a, 'dojo');
    // mouse look
    await range(a); await ev(a, () => { __MX__.settings.dragLook = true; });
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(720, 300, { steps: 6 }); await a.mouse.up();
    await wait(a, () => Math.abs(__MX__.g.cam.yaw) > 0.2);
    // leaving mid-chapter resumes at the same scene with the same choices
    assert.equal(await ev(a, () => __MX__.g.combat.tune.opts.holdToCombo), true);
    await ev(a, () => { const g = __MX__.g; g.vars.probe = 'kept'; g.carry.probe = 7; g.score(321); g.skipBeat(); });
    await wait(a, () => __MX__.data.b === 1);
    await ev(a, () => { __MX__.toTitle(); }); await screen(a, 'title');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#playsub'), /scene 2/);
    await a.click('#play'); await playing(a, 'dojo');
    assert.deepEqual(await ev(a, () => [__MX__.g.beat === Math.min(1, __MX__.g.chapter.beats.length - 1), __MX__.g.vars.probe, __MX__.g.carry.probe, __MX__.g.stats.score >= 321]), [true, 'kept', 7, true]);
    await a.context().close();
    console.log('desktop: settings, remap, credits, walking, pause, choices, subtitles, skip, prompt, melee, results, retry, persistence, mid-chapter resume, chapters, mouse look OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    await snap(m, 'm-title');
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.waitForTimeout(800); await m.tap('#dlg-chapters [data-close]'); await wait(m, () => !document.querySelector('dialog[open]'));
    await m.tap('#play'); await playing(m, 'trace');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await range(m);
    // walk and look together
    await touch('touchStart', [80, 720]); await touch('touchMove', [80, 700]); await touch('touchMove', [80, 670]);
    await touch('touchStart', [80, 670], [300, 400, 1]); await touch('touchMove', [80, 670], [270, 400, 1]); await touch('touchMove', [80, 670], [240, 400, 1]);
    await wait(m, () => __MX__.g.player.speed > 1 && Math.abs(__MX__.g.cam.yaw) > 0.15); await touch('touchEnd');
    await wait(m, () => __MX__.dev.stick[1] === 0);
    await touch('touchStart', [80, 720]); await touch('touchMove', [120, 700]); await touch('touchCancel');
    await wait(m, () => __MX__.dev.stick[0] === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await ev(m, () => __MX__.g.player.place([0, 0, 6]));
    await m.waitForSelector('[data-act=interact]'); await m.waitForTimeout(300); await snap(m, 'm-walk'); await edges(m, 'phone prompt'); await m.tap('[data-act=interact]');
    await m.waitForSelector('#choices:not([hidden]) button'); await m.waitForTimeout(300); await snap(m, 'm-choices'); await edges(m, 'phone choices'); await m.tap('#choices button');
    await wait(m, () => __MX__.g.line?.id === 'r.1' && __MX__.g.line.t > 0.4); await snap(m, 'm-sub'); await edges(m, 'phone subtitles');
    await m.touchscreen.tap(200, 400); await wait(m, () => __MX__.g.line?.id !== 'r.1');
    const sk = await mid('#skip', 0); await touch('touchStart', sk); await wait(m, () => !__MX__.g.cine); await touch('touchEnd');
    await m.waitForSelector('#qte:not([hidden])'); await edges(m, 'phone timed prompt'); await m.tap('#qte');
    await wait(m, () => __MX__.g.beat === 1 && __MX__.g.combat.enemies.length === 1);
    await ev(m, () => { __MX__.g.player.invulnerable = true; });
    // move and strike at once
    const hit = await mid('[data-act=attack]'); const seq = await ev(m, () => __MX__.g.player.actSeq);
    await touch('touchStart', [80, 720]); await touch('touchMove', [50, 720]); await touch('touchStart', [50, 720], hit);
    await wait(m, s => __MX__.g.player.actSeq > s && __MX__.dev.stick[0] < -0.2, seq);
    assert.equal(await m.getAttribute('[data-act=attack]', 'aria-pressed'), 'true'); await snap(m, 'm-fight'); await touch('touchEnd'); await edges(m, 'phone fight');
    await wait(m, () => !__MX__.dev.held.size);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-toggle'); assert.equal(await ev(m, () => __MX__.settings.toggle), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    // A phone browser with toolbars leaves little room above the thumbs.
    await m.setViewportSize({ width: 390, height: 664 });
    await ev(m, () => { const g = __MX__.g; g.hint('Strike as they wind up, then step aside before the next blow lands.', 20); g.ui.sub = { who: 'Morpheus', id: 'morpheus', text: 'This is the last door back. After this there is no turning around and no waking up at home as if none of this had ever happened to you.' }; });
    await wait(m, () => document.querySelector('#spill #hint')); await edges(m, 'crowded short phone'); await snap(m, 'm-crowded');
    await ev(m, () => { const g = __MX__.g; g.hint(''); g.ui.sub = null; }); await wait(m, () => document.querySelector('#bc #hint'));
    await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(500); await snap(m, 'm-land'); await edges(m, 'landscape fight');
    for (const id of ['[data-act=attack]', '[data-act=dodge]', '#pause']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await finish(m); await screen(m, 'result'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#rquit'); await screen(m, 'title'); await snap(m, 'm-land-title');
    await m.context().close();
    console.log('touch: scrolling, walk+look, cancel, interact, choices, skip, prompt, move+strike, settings, landscape, offline OK');
  }

  // Recorded dialogue plays, holds while paused and carries on.
  if (want('voice')) {
    const v = await open(small, { offline: true });
    await v.mouse.click(5, 5);
    await go(v, 'red-pill', 1);
    await ev(v, () => { __MX__.g.auto = true; });
    await wait(v, () => __MX__.audio.state.speaking && __MX__.g.line?.dur > 1.5);
    assert.ok(await ev(v, () => __MX__.audio.voiceDur('red-pill', __MX__.g.line.id) > 0));
    await ev(v, () => __MX__.pause()); assert.equal(await ev(v, () => __MX__.audio.state.paused), true);
    await ev(v, () => __MX__.resume()); await wait(v, () => __MX__.audio.state.speaking);
    const s = await ev(v, () => __MX__.audio.state); assert.equal(s.ctx, 'running'); assert.ok(!s.errors, JSON.stringify(s.errors));
    await v.context().close();
    console.log('voice: dialogue plays, pauses and resumes OK');
  }

  // Tablets in both orientations, and iPhone Safari through WebKit when it is installed.
  const handheld = async (b, opts, name) => {
    const ctx = await b.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(+process.env.TMO || 90000);
    p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    await p.goto(url + '?debug&q=min'); await screen(p, 'title');
    assert.equal(await ev(p, () => __MX__.dev.device), 'touch', name);
    await p.tap('#chapters'); await p.tap('[data-scenes="rooftops"]'); await p.waitForSelector('[data-scene="0"]'); await p.tap('#dlg-chapters [data-close]');
    await p.tap('#settings'); await p.tap('#o-captions'); await p.tap('#dlg-settings [data-close]');
    await p.tap('#play'); await playing(p, 'trace'); await range(p);
    // Hold the stick forward with pointer events, which every engine delivers.
    const { width: W, height: H } = opts.viewport;
    const ptr = (type, x, y) => ev(p, ([type, x, y]) => document.getElementById('stickzone').dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, x, y]);
    await ptr('pointerdown', 90, H - 120); await ptr('pointermove', 90, H - 175);
    await p.waitForSelector('#prompt:not([hidden])'); await ptr('pointerup', 90, H - 175);
    await edges(p, `${name} prompt`); await snap(p, `${name}-walk`);
    await p.tap('[data-act=interact]'); await p.waitForSelector('#choices:not([hidden]) button'); await edges(p, `${name} choices`);
    await p.tap('#choices button'); await p.waitForSelector('#sub:not([hidden])'); await edges(p, `${name} subtitles`);
    await ev(p, () => __MX__.g.skip()); await p.waitForSelector('#qte:not([hidden])'); await edges(p, `${name} timed prompt`); await p.tap('#qte');
    await wait(p, () => __MX__.g.beat === 1 && __MX__.g.combat.enemies.length === 1);
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    const seq = await ev(p, () => __MX__.g.player.actSeq); await p.tap('[data-act=attack]'); await wait(p, s => __MX__.g.player.actSeq > s, seq);
    await edges(p, `${name} fight`); await snap(p, `${name}-fight`);
    for (const b of await p.locator('#pads button').all()) { const r = await b.boundingBox(); assert.ok(r.width >= 43.5 && r.x >= 0 && r.x + r.width <= W && r.y + r.height <= H, `${name} pad fits`); }
    await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#quit'); await screen(p, 'title');
    await ctx.close();
  };
  if (want('tablet')) {
    await handheld(browser, { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, 'tablet');
    await handheld(browser, { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }, 'tablet-wide');
    console.log('tablet: portrait and landscape OK');
  }
  if (want('webkit')) {
    if (existsSync(pw.webkit.executablePath())) {
      const wk = await pw.webkit.launch();
      try { await handheld(wk, { ...pw.devices['iPhone 14'], deviceScaleFactor: 1 }, 'iphone'); await handheld(wk, { ...pw.devices['iPhone 14 landscape'], deviceScaleFactor: 1 }, 'iphone-wide'); }
      finally { await wk.close(); }
      console.log('webkit: iPhone portrait and landscape OK');
    } else console.log('webkit: skipped (playwright-core install webkit)');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'dojo'); await range(p1, 1); await wait(p1, () => __MX__.live.status === 'live');
    await go(p2, 'dojo'); await range(p2, 1);
    for (const p of [p1, p2]) { await ev(p, () => { __MX__.g.player.invulnerable = true; const f = __MX__.g.combat.enemies[0]; f.maxHp = f.hp = 2000; }); await wait(p, () => /Live · \d/.test(document.getElementById('net').textContent) && __MX__.g.remotes.size >= 1); }
    await p2.keyboard.down('KeyD'); await wait(p1, () => Math.abs([...__MX__.g.remotes.values()][0].pos[0]) > 0.8); await p2.keyboard.up('KeyD');
    await snap(p1, 'live');
    await ev(p2, () => { const g = __MX__.g; g.combat.damage(g.combat.enemies[0], 600, g.player); });
    await wait(p1, () => __MX__.g.combat.enemies[0].hp < 1990);
    await p2.keyboard.press('KeyB'); await wait(p1, () => /Follow me/.test(document.getElementById('feed').textContent));
    for (const p of [p1, p2]) await ev(p, () => { setInterval(() => { if (__MX__.net) __MX__.net.c += 8; }, 400); });
    for (const p of [p1, p2]) await wait(p, () => __MX__.net.surgeT > 0);
    await go(p1, 'jump'); await wait(p2, () => [...__MX__.net.peers.values()][0]?.s?.k >> 5 === 11);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => __MX__.net.peers.size === 0);
    await p2.click('#pcrew button'); await playing(p2, 'jump'); await wait(p1, () => __MX__.net.peers.size === 1);
    // sparring
    for (const p of [p1, p2]) await go(p, 'spar');
    for (const p of [p1, p2]) await wait(p, () => __MX__.net.w.ph === 2 && __MX__.net.foe);
    await snap(p1, 'spar');
    await ev(p1, () => { const g = __MX__.g; g.event('hit', { target: __MX__.net.foe, src: g.player, dmg: 30 }); });
    await wait(p2, () => __MX__.g.player.hp < __MX__.g.player.maxHp);
    // siege
    for (const p of [p1, p2]) { await go(p, 'siege'); await ev(p, () => { __MX__.g.player.invulnerable = true; }); }
    for (const p of [p1, p2]) await wait(p, () => __MX__.net.live && __MX__.net.foes.length > 0 && __MX__.g.remotes.size === 1);
    assert.equal(await ev(p1, () => __MX__.net.w.seed), await ev(p2, () => __MX__.net.w.seed));
    await ev(p1, () => { const g = __MX__.g, f = __MX__.net.foes[0]; g.combat.damage(f, f.maxHp * 2, g.player); });
    await wait(p2, () => !__MX__.net.foes[0].alive); await snap(p2, 'siege');
    await done(p2); await done(p1);
    console.log('live: shared scene, movement, shared damage, signals, surge, follow, sparring, siege OK');
  }

  if (want('solo')) {
    const s = await open(small, { offline: true, query: '?debug&q=min&auto=1' });
    await s.click('#programs'); await s.click('#roster button:nth-child(2)'); await snap(s, 'programs'); await s.click('[data-mode=siege]');
    await wait(s, () => __MX__.net?.best >= 1 && !__MX__.net.live, null, 150000);
    assert.equal(await ev(s, () => __MX__.g.player.cast), 'trinity');
    await s.context().close();
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-tier', 'low');
    await wait(q, () => __MX__.V.R.tier === 'low'); await q.click('#dlg-settings [data-close]');
    await go(q, 'range');
    await q.context().close();
    console.log('offline siege, text entry and quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.load('range', 1, { hud: true }); await A.step(1 / 30, 45);
      const s = A.state(); return { t: s.t.toFixed(3), state: s.state, cues: A.cues().map(c => c.name), pos: A.app.g.player.pos.map(v => v.toFixed(3)) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
