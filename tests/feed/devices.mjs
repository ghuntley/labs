// Phones, tablets and desktop: every control can be reached and no words sit in
// the middle of the screen. iPhone and iPad run in WebKit when it is installed.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
//   ONLY=iphone,android,ipad,desk FEED_URL=... SHOTS=dir node tests/feed/devices.mjs
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FEED_URL ?? 'http://localhost:8766/games/feed/';
const only = process.env.ONLY?.split(',');

const RUNS = [
  ['iphone', 'webkit', devices['iPhone 13'], [[390, 664], [750, 340]]],
  ['android', 'chromium', devices['Pixel 7'], [[412, 839], [839, 412], [360, 640]]],
  ['ipad', 'webkit', devices['iPad (gen 7)'], [[810, 1080], [1080, 810]]],
  ['desk', 'chromium', { viewport: { width: 1280, height: 720 } }, [[1280, 720], [1920, 1080], [1024, 640]]],
];
const errors = [];
const launch = engine => (engine === 'webkit' ? webkit.launch() : chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }));

// Runs in the page: what is wrong with the interface as it stands.
function audit(menu) {
  const W = innerWidth, H = innerHeight, bad = [];
  const seen = e => { if (!e) return null; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' ? r : null; };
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
  const parts = ['#tl', '#tr .row', '#profile', '#party', '#ads', '#toast', '#targets', '#vitals', '#banner', '#warn', '#prompt', '#bark', '#hint', '#judge.on', '#rite', '#sift', '#dance', '#standing', '#talkwho', '#talktext', '#choices', '#talkbar']
    .map(s => [s, document.querySelector(s)]).map(([s, e]) => [s, e, seen(e)]).filter(([, e, r]) => r && (e.textContent.trim() || e.querySelector('canvas')));
  for (const [s, e, r] of parts) {
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${s} is off screen`);
    // a docked sheet of answers may rise from the lower edge; nothing floats in the middle
    if (e.closest('#talk.choosing')) continue;
    const cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
    if (cx > 0.3 && cx < 0.7 && cy > 0.34 && cy < 0.66) bad.push(`${s} floats in the middle (${cx.toFixed(2)}, ${cy.toFixed(2)})`);
  }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const [a, ea, A] = parts[i], [b, eb, B] = parts[j];
    if (ea.contains(eb) || eb.contains(ea)) continue;
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 6 && h > 6) bad.push(`${a} overlaps ${b}`);
  }
  // offers and panels leave the thumbs free
  for (const t of ['#t-act', '[data-act=alt]', '#stick']) {
    const A = seen(document.querySelector(t)); if (!A) continue;
    for (const [b, , B] of parts) {
      if (b === '#judge.on') continue;
      const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (w > 6 && h > 6) bad.push(`${t} overlaps ${b}`);
    }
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
        await p.setViewportSize({ width, height }); await wait(([w, h]) => FEED.hud.w === w && FEED.hud.h === h, [width, height]);
        await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const bad = await p.evaluate(audit, menu);
        for (const f of bad) found.push(`${width}x${height} ${what}: ${f}`);
        if (process.env.SHOTS && (bad.length || process.env.ALL)) await p.screenshot({ path: `${process.env.SHOTS}/${label}-${width}x${height}-${what.replace(/ /g, '_')}.png` });
      }
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    };
    const go = async (id, kind) => {
      await p.evaluate(id => { FEED.launch(FEED.SCENES.findIndex(s => s.id === id)); }, id);
      await wait(id => FEED.screen === 'play' && document.body.dataset.scene === id && document.body.dataset.mode, id);
      await p.evaluate(() => { FEED.game.god = true; FEED.game.auto = false; });
      if (kind) await wait(kind => {
        const g = FEED.game, b = new FEED.Bot(g, { talkS: 0 });
        for (let i = 0; i < 3000 && g.kind !== kind && !g.loading; i++) g.step(1 / 60, b.think(1 / 60));
        return g.kind === kind && document.body.dataset.mode === kind;
      }, kind);
      await p.evaluate(() => { const g = FEED.game; FEED.hud.unbanner(); g.barks = []; g.feed.cards = []; g.feed.next = 1e9; if (g.mode) g.mode.minT = 0; });
    };
    const say = () => p.evaluate(() => { const g = FEED.game, l = g.mode.s.barks.reduce((a, b) => (b.x.length > a.x.length ? b : a)); g.bark = null; g.barkGap = 0; g.barks = [{ ...l, at: 0 }]; g.o.dur = () => 600; });
    const hush = () => p.evaluate(() => { FEED.game.barkT = 0.001; FEED.hud.hint(''); FEED.hud.unwarn(); });
    const offer = kind => p.evaluate(kind => { const f = FEED.game.feed; f.cards = []; f.p.credit = 1000; f.push(kind).life = 1e9; }, kind);
    const quiet = () => p.evaluate(() => { FEED.game.feed.cards = []; });
    const near = () => p.evaluate(() => { const g = FEED.game, s = g.mode ? g.mode.open[0] : g.openSpots[0]; g.p.x = s.x + (g.mode ? 0 : 0.8); g.p.z = s.z + (g.mode ? 0 : 0.8); });

    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await p.goto(url + '?debug&q=min');
    await wait(() => window.FEED && FEED.screen === 'title');
    assert.equal(await p.evaluate(() => FEED.input.device), touch ? 'touch' : 'keys');
    await check('title', '#title');
    await press('#chapters'); await check('episodes', '#select'); await press('#back');

    // voices decode in this engine
    await press('#play'); await wait(() => FEED.screen === 'play' && FEED.game.talk);
    await p.evaluate(() => { FEED.game.auto = false; });
    await wait(() => FEED.sound.c && FEED.sound.voices.blob);
    assert.ok(await p.evaluate(async () => (await FEED.sound.voices.buffer(FEED.sound.c, FEED.game.talk.l.id))?.duration > 1), 'voice decodes');
    await check('opening');
    // from here on only the interface matters
    await p.evaluate(() => { FEED.view.R.render = () => {}; });
    await p.addStyleTag({ content: '#hud * { animation: none !important; transition: none !important; } #loading.done { display: none; }' });
    await p.evaluate(() => FEED.hud.unbanner()); await check('dialogue');

    await go('7.7', 'choice'); await p.evaluate(() => { FEED.game.feed.p.aware = 60; FEED.hud.choose(FEED.game); }); await check('answers', null);
    await press('#insight'); await p.waitForSelector('#choices button.sure');
    await press('#choices button.sure'); await wait(() => FEED.game.chat.score === 1);

    await go('3.2', 'explore'); await check('explore');
    await offer('ad'); await check('explore with an offer');
    await press('#ads .yes'); await wait(() => FEED.game.stats.bought === 1);
    const [x0, z0] = await p.evaluate(() => [FEED.game.p.x, FEED.game.p.z]);
    await press('#targets button'); await wait(([x, z]) => Math.hypot(FEED.game.p.x - x, FEED.game.p.z - z) > 1, [x0, z0]);
    await go('3.2', 'explore'); await near();
    await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
    await offer('news'); await check('prompt with an offer');
    await press('#prompt'); await wait(() => FEED.game.stats.spots > 0);

    await go('6.3', 'fly'); await check('flight');
    if (touch) { await p.evaluate(() => { FEED.game.mode.boost = 100; }); await press('#t-act'); await wait(() => FEED.game.mode.boost < 100); }
    await say(); await p.waitForSelector('#bark.on'); await check('subtitles');
    await offer('crew'); await check('subtitles with an offer');
    await p.evaluate(() => FEED.hud.verdict('Gate ×4')); await p.evaluate(() => { FEED.hud.judgeT = 600; }); await check('verdict');
    await p.evaluate(() => { FEED.hud.judgeT = 0.01; FEED.hud.warn('Crosswind → steer against it', 600); }); await check('warning');
    await hush();
    // company on the feednet
    await p.evaluate(() => {
      const L = FEED.link, g = FEED.game; FEED.prefs.live = true;
      L.peers.set(9, { id: 9, name: 'User 1234', scene: 99, g: 0.5, x: 0, y: 0, z: 0, buf: [] });
      Object.assign(L, { live: true, status: 'live', world: { hype: 10, trend: 1, event: { live: false, by: [] } } });
      L.update = () => {};
    });
    await p.waitForSelector('#party:not([hidden])'); await check('flight with company');
    await p.evaluate(() => { const L = FEED.link; delete L.update; L.leave(); L.drop('off'); });
    await press('#pause'); await check('pause', '#pausemenu'); await press('#resume');

    await go('2.3', 'rite'); await say(); await p.waitForSelector('#bark.on'); await check('trial');
    for (const [id, what] of [['8.5', 'signing'], ['9.7', 'spotting'], ['11.5', 'limbo'], ['14.5', 'volley']]) {
      await go(id, 'rite');
      if (await p.evaluate(() => FEED.game.mode.s.barks?.length)) { await say(); await p.waitForSelector('#bark.on'); }
      await check(what);
    }
    for (const [id, what] of [['8.2', 'film cards'], ['13.5', 'petition cards']]) {
      await go(id, 'sift'); await wait(() => { const c = FEED.game.mode.card; if (c) c.life = 1e9; return c && c.t > 0.3; });
      await say(); await p.waitForSelector('#bark.on'); await check(what);
    }
    await go('15.7', 'choice'); await check('answers in the car');
    await go('10.4', 'sift'); await wait(() => { const c = FEED.game.mode.card; if (c) c.life = 1e9; return c && c.t > 0.3; });
    await say(); await p.waitForSelector('#bark.on'); await check('keep or skip');
    await press('#siftkeep'); await wait(() => FEED.game.mode.got === 1);
    await go('12.3', 'dance'); await say(); await p.waitForSelector('#bark.on'); await offer('ad'); await check('dance');
    await go('14.3', 'swarm'); await say(); await p.waitForSelector('#bark.on'); await check('swarm');
    await go('7.4', 'resist'); await check('mall'); await offer('ad'); await check('mall with an offer');
    await near(); await p.waitForSelector('#prompt:not([hidden])'); await check('browsing with an offer');
    await quiet(); await check('browsing');
    await go('3.6', 'roam'); await p.evaluate(() => { FEED.game.mode.grace = 1e9; }); await check('chase');
    await go('2.1', 'bounce'); await offer('ad'); await check('low gravity');
    await go('9.5', 'maze'); await check('maze');
    await go('14.2'); await wait(() => FEED.game.talk); await check('feed function');
    await go('1.3'); await p.evaluate(() => { const g = FEED.game; g.add(500); g.talk = null; g.finish(); });
    await p.waitForSelector('#result:not([hidden])'); await check('result', '#result');
    assert.deepEqual(found, [], label);
    console.log(`${label} (${engine}): ${sizes.map(s => s.join('x')).join(', ')} OK`);
  } finally { await browser.close(); }
}

const hasWebkit = existsSync(webkit.executablePath());
if (!hasWebkit) console.log('WebKit is not installed; using Chromium for Apple devices');
for (const [label, engine, device, sizes] of RUNS) if (!only || only.includes(label)) await run(label, engine === 'webkit' && !hasWebkit ? 'chromium' : engine, device, sizes);
assert.deepEqual(errors, []);
