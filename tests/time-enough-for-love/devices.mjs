// Phones, tablets and desktop: every control can be reached and no words sit in
// the middle of the screen. iPhone and iPad run in WebKit when it is installed.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
//   ONLY=iphone,android,ipad,desk,shaders TEFL_URL=... node tests/time-enough-for-love/devices.mjs
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TEFL_URL ?? 'http://localhost:8766/games/time-enough-for-love/';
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
  const parts = ['#tl', '#tr .row', '#party', '#toast', '#targets', '#vitals', '#banner', '#warn', '#prompt', '#bark', '#hint', '#gauge', '#rite', '#standing', '#talkwho', '#talktext', '#tell', '#choices', '#talkbar']
    .map(s => [s, document.querySelector(s)]).map(([s, e]) => [s, e, seen(e)]).filter(([, e, r]) => r && (e.textContent.trim() || e.tagName === 'CANVAS'));
  for (const [s, e, r] of parts) {
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) { if (s !== '#gauge') bad.push(`${s} is off screen`); }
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
    // Stand-in travellers, to see that the interface holds up in company too.
    const company = on => p.evaluate(on => {
      const L = TEFL.link; L.peers.clear(); L.live = on; L.world = on ? { hearth: 5, cache: 3, storm: { live: false, by: [] } } : null;
      if (on) { L.client ||= { now: () => 0 }; for (let i = 0; i < 3; i++) L.peers.set('p' + i, { id: 'p' + i, name: 'Traveller 4f2' + i, buf: [], scene: i ? 20 : L.scene, g: 0.4, x: 500, y: 0, z: 500, yaw: 0, speed: 0 }); }
      L.status = on ? 'live' : 'off'; L.on.status();
    }, on);
    const check = async (what, menu) => {
      if (process.env.VERBOSE) console.log(what);
      for (const on of menu || what === 'opening' ? [false] : [false, true]) {
        if (on) await company(true);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(([w, h]) => TEFL.hud.w === w && TEFL.hud.h === h, [width, height]);
          await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          for (const f of await p.evaluate(audit, menu)) found.push(`${width}x${height} ${what}${on ? ' in company' : ''}: ${f}`);
        }
        if (on) await company(false);
      }
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    };
    const go = async (id, kind) => {
      await p.evaluate(id => { TEFL.launch(id === 'cross' ? 200 : TEFL.SCENES.findIndex(s => s.id === id)); }, id);
      await wait(id => TEFL.screen === 'play' && document.body.dataset.scene === id && document.body.dataset.mode, id);
      await p.evaluate(() => { TEFL.game.god = true; TEFL.game.auto = false; });
      if (kind) await wait(kind => {
        const g = TEFL.game, b = new TEFL.Bot(g, { talkS: 0 });
        for (let i = 0; i < 3000 && g.kind !== kind && !g.loading; i++) g.step(1 / 60, b.think(1 / 60));
        return g.kind === kind && document.body.dataset.mode === kind;
      }, kind);
      await p.evaluate(() => { TEFL.hud.unbanner(); });
    };
    const say = () => p.evaluate(() => { const g = TEFL.game; g.bark = null; g.barkGap = 0; g.barks = [{ ...g.mode.s.barks[0], at: 0 }]; g.o.dur = () => 600; });

    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await p.goto(url + '?debug&q=min');
    await wait(() => window.TEFL && TEFL.screen === 'title');
    assert.equal(await p.evaluate(() => TEFL.input.device), touch ? 'touch' : 'keys');
    await check('title', '#title');
    await press('#chapters'); await check('chapters', '#select'); await press('#back');

    // voices decode in this engine
    await press('#play'); await wait(() => TEFL.screen === 'play' && TEFL.game.talk);
    await p.evaluate(() => { TEFL.game.auto = false; });
    await wait(() => TEFL.sound.c && TEFL.sound.voices.blob);
    assert.ok(await p.evaluate(async () => (await TEFL.sound.voices.buffer(TEFL.sound.c, TEFL.game.talk.l.id))?.duration > 1), 'voice decodes');
    await check('opening');
    // from here on only the interface matters
    await p.evaluate(() => { TEFL.view.R.render = () => {}; });
    await p.evaluate(() => TEFL.hud.unbanner()); await check('dialogue');

    await go('10.1', 'choice'); await check('answers', null);
    await press('#insight'); await p.waitForSelector('#choices button.sure');
    await press('#choices button.sure'); await wait(() => TEFL.game.parley.score === 1);

    await go('9.2', 'explore'); await check('explore');
    const [x0, z0] = await p.evaluate(() => [TEFL.game.p.x, TEFL.game.p.z]);
    await press('#targets button'); await wait(([x, z]) => Math.hypot(TEFL.game.p.x - x, TEFL.game.p.z - z) > 1, [x0, z0]);
    await go('9.2', 'explore');
    await p.evaluate(() => { const g = TEFL.game, s = g.openSpots[0]; g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
    await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
    await press('#prompt'); await wait(() => TEFL.game.stats.spots > 0);

    await go('8.2', 'trek'); await p.evaluate(() => { TEFL.game.barks = []; }); await check('wagon');
    if (touch) { await press('#t-act'); await wait(() => TEFL.game.mode.started); }
    await say(); await p.waitForSelector('#bark.on'); await check('subtitles');
    await p.evaluate(() => TEFL.hud.warn('Lopers on the right! Hold Shift', 600)); await check('warning');
    await press('#pause'); await check('pause', '#pausemenu'); await press('#resume');

    await go('8.4', 'rite'); await say(); await p.waitForSelector('#bark.on'); await check('task');
    await go('6.1', 'fly'); await check('flight');
    await go('cross', 'trek'); await check('wagon train');
    await go('2.3', 'sneak'); await check('stealth');
    await go('2.3'); await p.evaluate(() => { const g = TEFL.game; g.add(500); g.talk = null; g.finish(); });
    await p.waitForSelector('#result:not([hidden])'); await check('result', '#result');
    assert.deepEqual(found, [], label);
    console.log(`${label} (${engine}): ${sizes.map(s => s.join('x')).join(', ')} OK`);
  } finally { await browser.close(); }
}

// The fuller shaders a phone gets by default must compile in each engine.
async function shaders(engine) {
  const browser = await launch(engine);
  try {
    const p = await (await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 320, height: 200 }, deviceScaleFactor: 1 })).newPage();
    p.setDefaultTimeout(180000);
    p.on('pageerror', e => errors.push(`${engine}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${engine}: ${m.text().slice(0, 400)}`); });
    await p.goto(url + '?trailer=1&q=medium'); await p.waitForFunction(() => window.__TRAILER__);
    for (const [level, id] of [['medium', '7.2'], ['medium', '7.1'], ['low', '13.2']]) {
      const bad = await p.evaluate(async ([level, id]) => {
        const A = window.__TRAILER__, V = A.view; if (V.R.level !== level) V.setQuality(level);
        await A.scene(id, { skip: 1 }); A.step(1 / 60);
        return V.R.r.info.programs.filter(q => q.diagnostics && !q.diagnostics.runnable).length + (V.R.gl.isContextLost() ? 1 : 0);
      }, [level, id]);
      assert.equal(bad, 0, `${engine} ${level} ${id}`);
    }
    console.log(`${engine}: phone shaders OK`);
  } finally { await browser.close(); }
}

const hasWebkit = existsSync(webkit.executablePath());
if (!hasWebkit) console.log('WebKit is not installed; using Chromium for Apple devices');
for (const [label, engine, device, sizes] of RUNS) if (!only || only.includes(label)) await run(label, engine === 'webkit' && !hasWebkit ? 'chromium' : engine, device, sizes);
if (!only || only.includes('shaders')) for (const engine of hasWebkit ? ['webkit', 'chromium'] : ['chromium']) await shaders(engine);
assert.deepEqual(errors, []);
