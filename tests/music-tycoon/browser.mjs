// Real touch, keyboard, saves and two live profiles. Run against serve-realtime:
//   CHROME=... NODE_PATH=.../node_modules node tests/music-tycoon/browser.mjs
// MUSIC_URL points it elsewhere; MUSIC_LIVE_ONLY=1 skips the leaderboard post (for production).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.MUSIC_URL ?? 'http://localhost:8766/games/music-tycoon/';
const prod = !!process.env.MUSIC_LIVE_ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1366, height: 800 } };

async function open(opts, query = '?debug&seed=11', { offline = false } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(base + query);
  await p.waitForSelector('body[data-ready]');
  return p;
}
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);
const until = (p, k, v) => p.waitForFunction(([k, v]) => document.body.dataset[k] === String(v), [k, v]);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const box = (p, sel) => p.locator(sel).first().boundingBox();
const rate = (p, r) => p.evaluate(r => { window.__ct.rate = r; }, r);
const calm = p => p.evaluate(() => { const s = window.__ct.game.s; s.eventAt = 1e5; });
const begin = async (p, how = 'click') => { await p[how]('#b-new'); await p[how]('#b-begin'); await until(p, 'screen', 'play'); await calm(p); };
async function finishSong(p, how = 'click') {
  await rate(p, 12);
  for (let i = 0; i < 3; i++) { await until(p, 'modal', 'stage'); await until(p, 'stage', i); await p[how]('#b-go'); }
  await until(p, 'modal', 'review'); await rate(p, 1);
  await p[how]('#b-done'); await p.waitForSelector('#notesBox .notes'); await p[how]('#b-done');
  await until(p, 'modal', '');
}

try {
  // ---- Offline phone with real touch
  {
    const p = await open(phone, '?debug&seed=11', { offline: true });
    const cdp = await p.context().newCDPSession(p);
    await p.tap('#b-settings');
    await p.tap('#set-hints'); assert.equal(await p.isChecked('#set-hints'), false);
    await p.tap('#set-hints');
    // Native scrolling in a menu.
    let b = await box(p, '#card .cb');
    const x = b.x + 40, y = b.y + b.height - 60;
    await touch(cdp, 'touchStart', [x, y]);
    for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [x, y - i * 25]);
    await touch(cdp, 'touchEnd');
    await p.waitForFunction(() => document.querySelector('#card .cb').scrollTop > 60);
    await p.tap('#b-ok');
    await p.tap('#b-new');
    const name = await p.textContent('#setupName');
    await p.tap('#b-rollName svg'); assert.notEqual(await p.textContent('#setupName'), name);
    await p.tap('#b-begin'); await until(p, 'screen', 'play'); await calm(p);
    assert.equal(await p.evaluate(() => visualViewport.scale), 1);

    await p.tap('#d-compose'); await p.tap('#g-1'); await p.tap('#t-4'); await p.tap('#b-record');
    await until(p, 'modal', 'stage');
    // Drag a fader with a finger.
    b = await box(p, '#sl-0');
    await touch(cdp, 'touchStart', [b.x + b.width / 2, b.y + b.height / 2]);
    for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', [b.x + b.width / 2 + i * b.width * 0.05, b.y + b.height / 2]);
    await touch(cdp, 'touchEnd');
    assert.ok(await p.evaluate(() => window.__ct.game.s.job.sl[0]) >= 8, 'fader followed the finger');
    await p.tap('#b-go'); await until(p, 'modal', '');

    // Two thumbs catch two sparks at once.
    const pts = await p.evaluate(() => { const { game: g, view: v } = window.__ct; g.sparks = [{ id: 901, i: 0, age: 0, x: 0.1, y: 0.2 }, { id: 902, i: 0, age: 0, x: 0.9, y: 0.9 }]; g.sparkClock = 99; return g.sparks.map(s => v.toScreen(...v.sparkPos(s))); });
    await touch(cdp, 'touchStart', [...pts[0], 1]);
    await touch(cdp, 'touchStart', [...pts[0], 1], [...pts[1], 2]);
    await touch(cdp, 'touchEnd');
    assert.equal(await p.evaluate(() => window.__ct.game.s.job.sparks), 2);
    // A near miss inside the generous radius still counts; music is really playing.
    const near = await p.evaluate(() => { const { game: g, view: v } = window.__ct; g.sparks = [{ id: 903, i: 0, age: 0.5, x: 0.5, y: 0.5 }]; const [x, y] = v.toScreen(...v.sparkPos(g.sparks[0])); return [x + 40, y]; });
    await p.touchscreen.tap(...near);
    assert.equal(await p.evaluate(() => window.__ct.game.s.job.sparks), 3);
    await p.waitForFunction(() => window.__ct.audio.playing && window.__ct.audio.cur.gains.length === 3);
    await p.evaluate(() => { window.__ct.game.flow = 100; });
    await p.waitForSelector('#b-flow.ready'); await p.tap('#b-flow');
    await p.waitForFunction(() => window.__ct.game.flowLeft > 0);

    await rate(p, 12);
    for (let i = 1; i < 3; i++) { await until(p, 'stage', i); await until(p, 'modal', 'stage'); await p.tap('#b-go'); }
    await until(p, 'modal', 'review'); await rate(p, 1);
    await p.tap('#b-done'); await p.waitForSelector('#notesBox .notes'); await p.tap('#b-done');
    await until(p, 'releases', 1);

    await p.tap('#d-side');
    await p.tap('.hypeB[data-act]');
    await p.waitForFunction(() => window.__ct.game.s.stats.hypes === 1);
    await p.tap('#tab-chart'); await p.waitForSelector('#sidePanel .entry >> nth=5');
    await p.tap('#b-sideClose');
    assert.equal(await data(p, 'live'), 'false');

    // Progress survives a reload with no network at all.
    await p.tap('#b-menu'); await p.tap('#b-quit'); await until(p, 'screen', 'title');
    await p.reload(); await p.tap('#b-continue'); await until(p, 'releases', 1);
    await p.context().close();
    console.log('ok  offline phone: scroll, tap, fader drag, two-thumb sparks, flow, audio, review, hype, reload');
  }

  // ---- Landscape phone keeps everything reachable
  {
    const p = await open({ ...phone, viewport: { width: 844, height: 390 } }, '?debug&seed=3', { offline: true });
    await begin(p, 'tap');
    await p.tap('#d-compose'); await p.tap('#b-record'); await finishSong(p, 'tap');
    await p.tap('#d-research'); await p.tap('#r-tech-0'); await until(p, 'lab', 1);
    await p.context().close();
    console.log('ok  landscape phone');
  }

  // ---- Desktop keyboard: a compressed career from start to finish
  {
    const p = await open(desk, '?quick=30&seed=5', { offline: true });
    await p.focus('#b-new'); await p.keyboard.press('Enter');
    await until(p, 'modal', 'setup'); await p.keyboard.press('Enter'); await until(p, 'screen', 'play'); await calm(p);
    await rate(p, 1);
    await p.keyboard.press('r'); await p.click('#r-tech-0'); await until(p, 'lab', 1); await rate(p, 12);
    await p.keyboard.press('n'); await until(p, 'modal', 'compose');
    await p.click('#b-record'); await until(p, 'modal', 'stage');
    await p.focus('#sl-1'); await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(() => window.__ct.game.s.job.sl[1]), 6);
    await p.keyboard.press('Escape'); await until(p, 'modal', 'menu'); await p.keyboard.press('Escape'); await until(p, 'modal', 'stage');
    for (let i = 0; i < 3; i++) { await until(p, 'stage', i); await until(p, 'modal', 'stage'); await p.keyboard.press('Enter'); }
    await until(p, 'modal', 'review'); await p.waitForSelector('#notesBox .notes'); await p.keyboard.press('Enter');
    await p.keyboard.press('p'); await until(p, 'speed', 0); await p.keyboard.press('p'); await until(p, 'speed', 1);
    await p.keyboard.press('u'); await p.click('#b-move'); await until(p, 'tier', 1);
    await p.keyboard.press('b'); await p.click('#search-0'); await p.click('#hire-0'); await until(p, 'crew', 2); await p.keyboard.press('Escape');
    await rate(p, 1);
    await p.keyboard.press('g'); await p.click('#gig-0'); await until(p, 'job', 'gig');
    await p.evaluate(() => { window.__ct.rate = 40; });
    for (let i = 0; i < 100 && (await data(p, 'modal')) !== 'finale'; i++) { if (await p.locator('#b-ok').count()) await p.click('#b-ok').catch(() => {}); await p.waitForTimeout(200); }
    await until(p, 'modal', 'finale');
    assert.ok(+(await p.textContent('#finalScore')).replace(/,/g, '') > 0);
    await p.click('#b-endless'); await until(p, 'over', 0);
    await p.context().close();
    console.log('ok  desktop: keyboard, research, release, move, hire, gig, finale, free play');
  }

  // ---- Two live profiles
  {
    const a = await open(desk, '?debug&seed=21'), b = await open(phone, '?debug&seed=22');
    await begin(a); await begin(b, 'tap');
    await a.waitForFunction(() => +document.body.dataset.peers >= 1); await b.waitForFunction(() => +document.body.dataset.peers >= 1);
    const ida = await a.evaluate(() => window.__ct.link.me), idb = await b.evaluate(() => window.__ct.link.me);
    assert.equal(await a.evaluate(() => window.__ct.game.sceneTrend), await b.evaluate(() => window.__ct.game.sceneTrend));
    await a.click('#d-compose'); await a.click(`.guest[data-arg="${idb}"]`); await a.click('#b-record');
    await b.waitForFunction(id => window.__ct.link.others.find(o => o.id === id)?.w === 1, ida);
    const cashB = +(await data(b, 'cash'));
    await finishSong(a);
    await b.waitForFunction(() => window.__ct.game.s.stats.collabs === 1);
    assert.ok(+(await data(b, 'cash')) > cashB);
    await b.tap('#d-side');
    const row = `.entry[data-by="peer"]`;
    await b.waitForSelector(row);
    assert.match(await b.textContent(row), /ft\./);
    await b.tap(`${row} .hypeB`);
    await a.waitForFunction(() => window.__ct.link.chart.find(e => e.by === window.__ct.link.me)?.hy.length > 0);
    await b.tap(`${row} .playc`);
    await b.waitForFunction(() => window.__ct.audio.cur && window.__ct.listeningKey?.startsWith('s'));
    // Pausing leaves the scene; resuming rejoins.
    await a.click('#b-menu');
    await b.waitForFunction(id => !window.__ct.link.others.some(o => o.id === id), ida);
    await a.click('#b-resume');
    await a.waitForFunction(() => +document.body.dataset.peers >= 1);
    if (!prod) {
      await a.click('#b-menu'); await a.click('#b-retire'); await a.click('#b-yes');
      await a.click('#b-post'); await a.waitForSelector('#b-post:has-text("Posted")');
      await a.click('#b-totitle'); await a.click('#labs-open');
      await a.waitForSelector('#labs-rows li[data-mine="true"]');
      await a.click('#labs-progress'); await a.click('#labs-sync'); await a.click('#labs-confirm');
      await a.waitForSelector('#labs-panel[data-save="synced"]');
    }
    await a.context().close(); await b.context().close();
    console.log('ok  two live profiles: presence, shared trend, feature royalty, hype, listening, pause and rejoin' + (prod ? '' : ', leaderboard, sync'));
  }

  // ---- Text entry in the shared panel, and the capture hook
  {
    const p = await open(phone, '');
    await p.tap('#labs-open'); await p.tap('#labs-progress'); await p.tap('#labs-devices summary'); await p.tap('#labs-code');
    await p.keyboard.type('abc123'); assert.equal(await p.inputValue('#labs-code'), 'abc123');
    await p.context().close();

    const shots = [];
    for (let i = 0; i < 2; i++) {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }), t = await ctx.newPage(), net = [];
      t.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
      t.on('pageerror', e => errors.push(e.message));
      await t.goto(base + '?trailer=1'); await t.waitForFunction(() => window.__TRAILER__);
      const r = await t.evaluate(() => { const d = window.__TRAILER__; d.career({ seed: 7, year: 1980 }); d.record({ g: 9, t: 4 }); const p0 = d.state().progress; d.step(1 / 60, 60); return { adv: d.state().progress - p0, cash: d.state().cash, img: document.getElementById('view').toDataURL().length }; });
      assert.ok(r.adv > 0.03 && r.adv < 0.07, 'advanced ' + r.adv);
      assert.deepEqual(net, []); shots.push(r); await ctx.close();
    }
    assert.equal(shots[0].cash, shots[1].cash); assert.equal(shots[0].adv, shots[1].adv);
    console.log('ok  text entry; silent deterministic capture hook');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
