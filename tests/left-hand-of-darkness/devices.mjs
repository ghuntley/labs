// Phones, tablets and desktop: every control can be reached, progress survives a
// reload and no words sit in the middle of the screen. iPhone and iPad run in WebKit when it is installed.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
//   ONLY=iphone,android,ipad,desk LHD_URL=... node tests/left-hand-of-darkness/devices.mjs
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.LHD_URL ?? 'http://localhost:8766/games/left-hand-of-darkness/';
const only = process.env.ONLY?.split(',');

const RUNS = [
  ['iphone', 'webkit', devices['iPhone 13'], [[390, 664], [750, 340], [375, 560]]],
  ['android', 'chromium', devices['Pixel 7'], [[412, 839], [839, 412], [360, 640]]],
  ['ipad', 'webkit', devices['iPad (gen 7)'], [[810, 1080], [1080, 810]]],
  ['desk', 'chromium', { viewport: { width: 1280, height: 720 } }, [[1280, 720], [1920, 1080], [1024, 640]]],
];
const errors = [];
const launch = engine => (engine === 'webkit' ? webkit.launch() : chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }));

// Runs in the page: what is wrong with the interface as it stands.
function audit(menu) {
  const W = innerWidth, H = innerHeight, bad = [];
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' ? r : null; };
  const name = e => e.id || e.textContent.trim().slice(0, 24);
  const root = document.querySelector(menu || '#hud');
  for (const b of root.querySelectorAll('button')) {
    const r = seen(b); if (!r || b.closest('#scenelist, #chaplist, #chapdetail')) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${name(b)} is off screen`);
    else if (!b.contains(document.elementFromPoint(x, y))) bad.push(`${name(b)} is covered`);
  }
  if (menu) return bad;
  for (const b of document.querySelectorAll('#touch:not([hidden]) button')) {
    const r = seen(b); if (r && !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) bad.push(`${name(b)} is covered`);
  }
  const parts = ['#tl', '#tr .row', '#party', '#toast', '#feed', '#targets', '#vitals', '#banner', '#warn', '#compass', '#prompt', '#bark', '#hint', '#judge.on', '#gauge', '#rite', '#standing', '#talkwho', '#talktext', '#tell', '#choices', '#talkbar']
    .map(s => [s, document.querySelector(s)]).filter(([, e]) => e).map(([s, e]) => [s, e, seen(e)]).filter(([, e, r]) => r && (e.textContent.trim() || e.tagName === 'CANVAS'));
  for (const [s, , r] of parts) if ((r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) && s !== '#gauge') bad.push(`${s} is off screen`);
  // no line of text, answers and setbacks included, reaches into the middle of the screen
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), astray = new Set();
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement; if (!n.textContent.trim() || !seen(e) || +getComputedStyle(e).opacity === 0) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const clip = e.closest('#talkbox')?.getBoundingClientRect();
    for (const r of range.getClientRects()) {
      if (!r.width || (clip && (r.bottom > clip.bottom + 2 || r.top < clip.top - 2))) continue;
      const cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
      const inside = Math.min(r.right / W, 0.64) - Math.max(r.left / W, 0.36) > 0.02 && cy > 0.38 && cy < 0.62;
      if (inside) astray.add(`${e.closest('[id]').id} reaches into the middle (${cx.toFixed(2)}, ${cy.toFixed(2)})`);
    }
  }
  bad.push(...astray);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const [a, ea, A] = parts[i], [b, eb, B] = parts[j];
    if (ea.contains(eb) || eb.contains(ea) || (a === '#judge.on' && b === '#gauge')) continue;
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 6 && h > 6) bad.push(`${a} overlaps ${b}`);
  }
  return bad;
}

async function run(label, engine, device, sizes) {
  const browser = await launch(engine), touch = !!device.hasTouch;
  try {
    const ctx = await browser.newContext({ ...device, deviceScaleFactor: 1 }), p = await ctx.newPage();
    p.setDefaultTimeout(90000);
    p.on('pageerror', e => errors.push(`${label}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    const press = sel => (touch ? p.tap(sel) : p.click(sel));
    const wait = (fn, arg) => p.waitForFunction(fn, arg);
    const found = [];
    const check = async (what, menu) => {
      if (process.env.VERBOSE) console.log(what);
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height }); await wait(([w, h]) => LHD.hud.w === w && LHD.hud.h === h, [width, height]);
        await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const f of await p.evaluate(audit, menu)) found.push(`${width}x${height} ${what}: ${f}`);
      }
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    };
    const go = async (id, kind) => {
      await p.evaluate(id => { LHD.launch(LHD.SCENES.findIndex(s => s.id === id)); }, id);
      await wait(id => LHD.screen === 'play' && document.body.dataset.scene === id && document.body.dataset.mode, id);
      await p.evaluate(() => { LHD.game.god = true; LHD.game.auto = false; });
      if (kind) await wait(kind => {
        const g = LHD.game, b = new LHD.Bot(g, { talkS: 0 });
        for (let i = 0; i < 3000 && g.kind !== kind && !g.loading; i++) g.step(1 / 60, b.think(1 / 60));
        return g.kind === kind && document.body.dataset.mode === kind;
      }, kind);
      await p.evaluate(() => { LHD.hud.unbanner(); });
    };
    // the longest line spoken on the move
    const say = () => p.evaluate(() => { const g = LHD.game; g.bark = null; g.barkGap = 0; g.o.dur = () => 600; g.barks = [{ t: 'say', w: 'estraven', e: 'calm', id: 'none', at: 0, x: 'Chiffewar raised me in peace. Still, after a winter on this world, face to face with the Ice, who could care for conquest?' }]; });
    const company = on => p.evaluate(on => {
      const L = LHD.link;
      if (!on) { delete L.update; L.peers.clear(); L.world = null; L.status = 'off'; return; }
      L.update = () => {}; L.status = 'live'; L.world = { hearth: 12, cache: 3, storm: { live: false, by: [] } };
      for (let i = 0; i < 5; i++) L.peers.set(i + 5, { id: i + 5, name: 'Traveller ' + i, scene: i ? 3 : L.scene, x: 0, y: 0, z: 0, yaw: 3, g: 0.1, a: 1, speed: 0, buf: [] });
    }, on);
    const middle = async () => { const { width, height } = p.viewportSize(); if (touch) await p.touchscreen.tap(width / 2, height * 0.45); else await p.mouse.click(width / 2, height * 0.45); };

    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await p.goto(url + '?debug&q=min');
    await wait(() => window.LHD && LHD.screen === 'title');
    assert.equal(await p.evaluate(() => LHD.input.device), touch ? 'touch' : 'keys');
    await check('title', '#title');
    await press('#chapters'); await check('chapters', '#select'); await press('#back');

    // voices decode in this engine
    await press('#play'); await wait(() => LHD.screen === 'play' && LHD.game.talk);
    await p.evaluate(() => { LHD.game.auto = false; });
    await wait(() => LHD.sound.c && LHD.sound.voices.blob);
    assert.ok(await p.evaluate(async () => (await LHD.sound.voices.buffer(LHD.sound.c, LHD.game.talk.l.id))?.duration > 1), 'voice decodes');
    await check('opening');
    // from here on only the interface matters
    await p.evaluate(() => { LHD.view.R.render = () => {}; });
    await p.evaluate(() => LHD.hud.unbanner()); await check('dialogue');
    await wait(() => LHD.game.talk.t > 0.3); const first = await p.evaluate(() => LHD.game.talk.l.id);
    await middle(); await wait(id => LHD.game.talk?.l.id !== id, first);

    await go('1.5', 'choice'); await check('answers');
    await press('#insight'); await p.waitForSelector('#choices button.sure');
    await press('#choices button.sure'); await wait(() => LHD.game.parley.score === 1);
    await p.evaluate(() => LHD.game.skipTalk()); await wait(() => LHD.game.choice && document.body.dataset.mode === 'choice');
    await check('long answers');

    // leaving and coming back resumes at the same question
    await p.reload(); await wait(() => window.LHD && LHD.screen === 'title');
    assert.equal(await p.textContent('#playlabel'), 'Continue');
    await p.evaluate(() => { LHD.view.R.render = () => {}; });
    await press('#play'); await wait(() => LHD.screen === 'play' && LHD.game.choice);
    assert.deepEqual(await p.evaluate(() => [document.body.dataset.scene, LHD.game.parley.i, LHD.game.parley.score]), ['1.5', 1, 1]);

    await go('1.2', 'explore'); await check('explore');
    const [x0, z0] = await p.evaluate(() => [LHD.game.p.x, LHD.game.p.z]);
    await press('#targets button'); await wait(([x, z]) => Math.hypot(LHD.game.p.x - x, LHD.game.p.z - z) > 1, [x0, z0]);
    if (touch) { await press('#t-act'); await wait(() => !LHD.game.going); await press('#t-act'); await wait(() => LHD.game.going); }
    await go('1.2', 'explore');
    await p.evaluate(() => { const g = LHD.game, s = g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
    await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
    await press('#prompt'); await wait(() => LHD.game.stats.spots > 0);

    await go('18.3', 'trek'); await p.evaluate(() => { LHD.game.barks = []; }); await check('haul');
    if (touch) { await press('#t-act'); await wait(() => LHD.game.mode.started); }
    await say(); await p.waitForSelector('#bark.on');
    await p.evaluate(() => { LHD.hud.verdict('In rhythm ×5'); LHD.hud.judgeT = 600; }); await check('subtitles');
    await p.evaluate(() => LHD.hud.warn('Gust from the left. Brace!', 600)); await check('warning');
    await p.evaluate(() => LHD.hud.unwarn());
    await company(true); await p.waitForSelector('#party:not([hidden])'); await check('company'); await company(false);
    await press('#pause'); await check('pause', '#pausemenu'); await press('#resume');
    await p.evaluate(() => LHD.game.fail('The wind took the last of your warmth'));
    await p.waitForSelector('#result.lost:not([hidden])'); await check('setback');
    await press('#rgo'); await wait(() => !LHD.game.failed);

    await go('1.2', 'rite'); await say(); await p.waitForSelector('#bark.on'); await check('trial');
    await go('15.2', 'sneak'); await say(); await p.waitForSelector('#bark.on'); await check('stealth');
    if (touch) { await press('[data-act=alt]'); await wait(() => LHD.game.mode.creep); await press('[data-act=alt]'); await wait(() => !LHD.game.mode.creep); }
    await go('9.4', 'duel'); await check('duel');
    await go('1.6'); await p.evaluate(() => { const g = LHD.game; g.add(500); g.talk = null; g.finish(); });
    await p.waitForSelector('#result:not([hidden])'); await check('result', '#result');
    assert.deepEqual(found, [], label);
    console.log(`${label} (${engine}): ${sizes.map(s => s.join('x')).join(', ')} OK`);
  } finally { await browser.close(); }
}

const hasWebkit = existsSync(webkit.executablePath());
if (!hasWebkit) console.log('WebKit is not installed; using Chromium for Apple devices');
for (const [label, engine, device, sizes] of RUNS) if (!only || only.includes(label)) await run(label, engine === 'webkit' && !hasWebkit ? 'chromium' : engine, device, sizes);
assert.deepEqual(errors, []);
