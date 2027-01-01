// Real keyboard and multi-touch input, two live profiles, the leaderboard,
// offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ND_URL ?? 'http://localhost:8766/games/nd-journey/';
const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname); // never publish test scores to production
const only = process.env.ONLY;
const gl = process.env.ANGLE ? ['--use-gl=angle', `--use-angle=${process.env.ANGLE}`] : [];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...gl] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min&seed=5' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (!local) p.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await p.addInitScript(() => {
    window.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  await until(p, { screen: 'title' });
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const touch = (s, type, pts = []) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { await p.waitForSelector(sel); const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const toDoor = p => ev(p, () => { const g = nd.me.ahead(); nd.view.intro = 0; nd.warp(g.at); nd.me.focus = g.axis; return g.dir; });
// Game controls pulse while hinted, so tap where a thumb would.
const tap = async (p, sel) => p.touchscreen.tap(...await mid(p, sel));
const want = s => !only || only.split(',').includes(s);

try {
  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    await m.tap('#help');
    await wait(m, () => window.sounds > 0);
    const [sx, sy] = await mid(m, '#helpMenu');
    await touch(cdp, 'touchStart', [[sx, sy + 200]]);
    for (let i = 1; i <= 15; i++) await touch(cdp, 'touchMove', [[sx, sy + 200 - i * 22]]);
    await touch(cdp, 'touchEnd');
    await wait(m, () => document.getElementById('helpMenu').scrollTop > 50);
    await ev(m, () => { document.getElementById('helpMenu').scrollTop = 0; });
    await m.tap('#helpMenu header [data-close]');
    await m.tap('#who'); await m.tap('#crew .mate:nth-child(2)');
    assert.equal(await ev(m, () => nd.prefs.look), 1); await m.tap('#crewMenu [data-close]');

    await m.tap('#play'); await until(m, { screen: 'play', mode: 'leg', dims: 4 });
    // Sober shift is refused.
    await toDoor(m); await ev(m, () => nd.warp([-6, 0, 0, 0]));
    await tap(m, '#bPlus'); assert.equal((await ds(m)).shifts, '0');
    // Walk with the left thumb while the right one draws on the bong.
    const ripAt = await mid(m, '#bRip'), x0 = await ev(m, () => nd.me.p[0]);
    await touch(cdp, 'touchStart', [[90, 700, 1]]);
    for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [[90 + i * 10, 700, 1]]);
    await wait(m, x0 => nd.me.p[0] > x0 + 1, x0);
    await touch(cdp, 'touchStart', [[140, 700, 1], [...ripAt, 2]]);
    await wait(m, () => nd.me.charge > 0.3 && nd.me.input.x > 0.5);
    await touch(cdp, 'touchMove', [[90, 650, 1], [...ripAt, 2]]);
    await wait(m, () => nd.me.input.y > 0.5);
    await touch(cdp, 'touchEnd', []);
    await until(m, { rips: 1, charging: 0 });
    await wait(m, () => nd.me.input.x === 0 && nd.me.input.y === 0 && nd.me.lift > 0);
    // A cancelled touch lets go too.
    await touch(cdp, 'touchStart', [[90, 700, 3]]); await touch(cdp, 'touchMove', [[60, 700, 3]]);
    await wait(m, () => nd.me.input.x < 0); await touch(cdp, 'touchCancel'); await wait(m, () => nd.me.input.x === 0);
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await ev(m, () => { nd.me.lift = 15; }); await toDoor(m);
    await tap(m, '#bPlus'); await until(m, { shifts: 1, h: '1,0', focus: 'V' });
    // The rack answers even with the other thumb down on the stick.
    const ax = await mid(m, '#axes .axis[data-k="2"]');
    await touch(cdp, 'touchStart', [[60, 760, 4]]); await touch(cdp, 'touchStart', [[60, 760, 4], [...ax, 5]]);
    await until(m, { focus: 'W' }); await touch(cdp, 'touchEnd', []);
    await wait(m, () => !nd.me.shift); await tap(m, '#bMinus'); await until(m, { shifts: 2, h: '0,0' });

    await m.setViewportSize({ width: 844, height: 390 });
    await ev(m, () => { nd.me.lift = 15; }); await toDoor(m); await m.waitForTimeout(300);
    for (const id of ['#bRip', '#bPlus', '#bMinus', '#pause', '#rack']) { const b = await m.locator(id).boundingBox(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 845 && b.y + b.height <= 391, id + ' on screen'); }
    await tap(m, '#bPlus'); await until(m, { shifts: 3 });
    await m.tap('#pause'); await until(m, { screen: 'paused' });
    await m.tap('#resume'); await until(m, { screen: 'play' });
    await ev(m, () => nd.finish()); await until(m, { screen: 'results', unlocked: 1 });
    await m.waitForTimeout(700); await m.tap('#next'); await until(m, { screen: 'play', dims: 5, leg: 1 });
    assert.equal(await m.locator('#axes .axis').count(), 3);

    // Deep space on a small screen keeps a usable rack.
    await ev(m, () => nd.startLeg(8)); await until(m, { dims: 12 }); await m.waitForTimeout(400);
    const vis = await m.locator('#axes .axis:visible').count(); assert.ok(vis >= 3 && vis <= 5);

    await ev(m, () => nd.startRace()); await until(m, { mode: 'race', net: 'offline', racers: 4 });
    await m.reload(); await until(m, { screen: 'title', unlocked: 1 });
    assert.match(await m.textContent('#play'), /Continue/); assert.match(await m.textContent('#record'), /1\/9 legs/);
    await m.context().close();
    console.log('Phone offline: audio, scrolling, crew, stick + rip together, cancel, shifting, rack, landscape, progress, offline race OK');
  }

  if (want('desk')) {
    const a = await open(desk);
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); if (local) await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#oShake', '0'); assert.equal(await ev(a, () => nd.view.prefs.shake), 0);
    await a.click('#keys summary'); await a.click('#keyList [data-a=plus]'); await a.keyboard.press('KeyH');
    await a.click('#settingsMenu > [data-close]');
    await a.click('#legsBtn'); assert.equal(await a.locator('#legList .leg:enabled').count(), 1); await a.click('#legList .leg');
    await until(a, { screen: 'play', dims: 4 });
    assert.equal(await a.textContent('#bPlus kbd'), 'H');
    const x0 = await ev(a, () => nd.me.p[0]);
    await a.keyboard.down('KeyD'); await wait(a, x0 => nd.me.p[0] > x0 + 3, x0); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => nd.me.charge > 0.68); await a.keyboard.up('Space');
    await until(a, { rips: 1 }); assert.ok(await ev(a, () => nd.me.lift > 8));
    await wait(a, () => nd.view.layerInfo.length > 0 && nd.view.dots.count > 0);
    // Overdo it.
    await a.waitForTimeout(400); await a.keyboard.down('Space'); await wait(a, () => nd.me.stats.coughs === 1); await a.keyboard.up('Space');
    await wait(a, () => nd.me.stun <= 0);
    await toDoor(a); await a.keyboard.press('KeyH'); await until(a, { shifts: 1, h: '1,0' });
    await wait(a, () => !nd.me.shift); await a.keyboard.press('Digit1'); await until(a, { focus: 'W' });
    await a.keyboard.press('KeyQ'); await until(a, { shifts: 2, h: '0,0' });
    await a.click('#axes .axis[data-k="3"]'); await until(a, { focus: 'V' });

    await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
    const t = await ev(a, () => nd.run.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => nd.run.t), t);
    await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
    await a.keyboard.press('KeyM'); assert.equal(await ev(a, () => nd.prefs.muted), true); await a.keyboard.press('KeyM');

    // Play the rest for real, quickly.
    await ev(a, () => { nd.auto(true); nd.speed(6); });
    await until(a, { screen: 'results' }); await ev(a, () => nd.speed(1));
    assert.equal(await a.locator('#goals li.ok').count() >= 2, true);
    await a.waitForTimeout(700); await a.click('#home'); await until(a, { screen: 'title' });

    await a.click('#endless'); await until(a, { mode: 'drift', dims: 4 });
    await ev(a, () => nd.finish()); await until(a, { screen: 'play', dims: 5 });
    await ev(a, () => { nd.drift.clock = 0.2; }); await until(a, { screen: 'results' });
    const score = (await ds(a)).result; assert.ok(+score > 1000); assert.equal((await ds(a)).best, score);
    if (local) { await a.click('#labs-results'); await a.waitForSelector(`#labs-rows li[data-score="${score}"]`); await a.click('#labs-close'); }
    await a.context().close();
    console.log('Desktop: rebinding, walking, clean rip, cough, shifting, pause, full leg, endless drift' + (local ? ', published score' : '') + ' OK');
  }

  if (want('live')) {
    const a = await open(desk), b = await open(phone);
    await a.click('#race'); await until(a, { net: 'open', peers: 0, racers: 4 });
    const course = await ev(a, () => nd.race.w.course);
    await b.tap('#race');
    await until(a, { net: 'live', peers: 1, racers: 2 }); await until(b, { net: 'live', peers: 1, racers: 2 });
    assert.equal(await ev(a, () => nd.race.w.course), course, 'founder keeps their course');
    assert.equal(await ev(b, () => nd.race.level.spec.seed), course);
    assert.match(await a.textContent('#netText'), /2 players/);
    // B walks; A sees it.
    await ev(b, () => { nd.auto(true); }); await b.waitForTimeout(1500); await ev(b, () => { nd.auto(false); nd.run.clearInput(nd.me); });
    await wait(b, () => !nd.me.shift && Math.hypot(nd.me.vx, nd.me.vy) === 0);
    const pb = await ev(b, () => nd.me.p);
    await wait(a, pb => { const q = [...nd.race.peers.values()][0]; return q && q.p.every((v, i) => Math.abs(v - pb[i]) < 0.3); }, pb);
    // Shared smoke and shared haze.
    await wait(a, () => +document.body.dataset.heat > 0);
    await ev(a, pb => { nd.warp(pb); nd.me.lift = 0; }, pb);
    await ev(b, () => { nd.me.cool = 0; nd.me.charge = 0.8; nd.run.exhale(nd.me, 'clean'); });
    await wait(a, () => nd.run.clouds.some(c => c.owner !== 'me'));
    await ev(a, () => nd.warp(nd.run.clouds.find(c => c.owner !== 'me').p));
    await wait(a, () => nd.me.lift > 0.5);
    await wait(b, () => nd.race.entry().sh >= 1);
    // Emote.
    await b.tap('#emotes button'); await wait(a, () => nd.hud.says.some(s => s.cls === 'emote'));
    // One pie between them.
    await wait(a, () => nd.race.now - nd.race.w.t0 > 4500);
    await ev(b, () => nd.warp(nd.run.prize.p)); await until(b, { pie: 'me' }); await until(a, { pie: 'other' });
    await ev(a, () => nd.finish()); await until(a, { place: 1 });
    await wait(b, () => /finished 1st/.test(document.getElementById('feed').textContent));
    await ev(b, () => nd.finish());
    await until(a, { screen: 'results' }); await until(b, { screen: 'results' });
    assert.match(await a.textContent('#rTitle'), /Champion/); assert.match(await b.textContent('#rTitle'), /Runner-up/);
    assert.equal(await a.locator('#podium li').count(), 2);
    await until(a, { screen: 'play', round: 2, dims: 5 }); await until(b, { screen: 'play', round: 2, dims: 5 });
    // Pausing steps out; resuming steps back in.
    await b.tap('#pause'); await until(a, { peers: 0, net: 'open' });
    await b.tap('#resume'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
    await b.context().close(); await until(a, { peers: 0 });
    await a.context().close();
    console.log('Two profiles: shared course, movement, smoke, haze, emotes, pie, placings, next round, pause and rejoin OK');

    const c = await open(phone);
    await c.tap('#labs-open'); await c.tap('#labs-progress'); await c.tap('#labs-devices summary');
    await c.tap('#labs-code'); await c.keyboard.type('abc'); assert.equal(await c.inputValue('#labs-code'), 'abc');
    await c.context().close();
  }

  if (want('capture')) {
    const f = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    f.on('pageerror', e => errors.push(e.message));
    await f.goto(url + '?trailer=1&q=min'); await wait(f, () => !!window.__TRAILER__);
    const take = () => f.evaluate(() => { const T = window.__TRAILER__; T.reset({ leg: 2, rivals: 2 }); T.warm(2); for (let i = 0; i < 5; i++) T.step(1 / 60, 4); return [T.state(), T.events().map(e => e.type).join()]; });
    const one = await take(); assert.ok(one[0].prog > 0); assert.deepEqual(one, await take());
    assert.deepEqual(net, []);
    console.log('Trailer hook: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
