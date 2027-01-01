// Real keyboard, mouse and multi-touch input, two live profiles, the
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TRENCH_URL ?? 'http://localhost:8766/games/trench-dawn/';
const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname); // never publish test scores to production
const gl = process.env.ANGLE ? ['--use-gl=angle', `--use-angle=${process.env.ANGLE}`] : [];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...gl] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min&seed=11&kind=own' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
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
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const touch = (s, type, pts = [], timestamp) => s.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { await p.waitForSelector(sel); const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
// Clear the night's script so that staged moments stay put.
const calm = p => peek(p, () => { const w = trench.w; w.queue = []; w.phantomT = 1e9; trench.skipCard(); for (const m of Object.values(w.men)) m.fireT = 1e9; });
const stage = p => peek(p, () => {
  const w = trench.w; w.spawnRaid({ n: 1, resolve: 5, near: true });
  const e = w.raiders.at(-1); Object.assign(e, { x: 1.5, z: -13, tx: 1.5, state: 'rush', t: 99, speed: 0.02 });
  w.morale = 90;
});
const target = p => peek(p, () => { const t = trench.w.targets().find(t => t.kind === 'raider'); return trench.view.project(t.x, t.y, t.z); });
const finish = async (p, won = true) => { await peek(p, won => { trench.w.t = Math.max(trench.w.t, won ? trench.T.nightSec : 100); trench.finish(won); trench.showOver(); }, won); await until(p, { screen: 'over' }); };

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  // A brief tap carries its own timestamps so that a slow test machine cannot stretch it.
  const tapAt = async (sel, ms = 60) => { const [x, y] = await mid(m, sel), t0 = Date.now() / 1000; await touch(cdp, 'touchStart', [[x, y, 9]], t0); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd', [], ms < 200 ? t0 + ms / 1000 : undefined); };

  await m.tap('#help');
  await wait(m, () => window.sounds > 0);
  const [sx, sy] = await mid(m, '#helpMenu');
  await touch(cdp, 'touchStart', [[sx, sy + 150]]);
  for (let i = 1; i <= 15; i++) await touch(cdp, 'touchMove', [[sx, sy + 150 - i * 20]]);
  await touch(cdp, 'touchEnd');
  await wait(m, () => document.getElementById('helpMenu').scrollTop > 50);
  await m.tap('#helpMenu [data-close]');
  await m.tap('#mute'); assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true'); await m.tap('#mute');
  await m.tap('#book'); assert.equal(await m.locator('#fates li').count(), 8); await m.tap('#bookMenu [data-close]');

  await m.tap('#play'); await until(m, { screen: 'play', mode: 'live', net: 'offline', ammo: 10 });
  await calm(m);
  // Drag to aim with one thumb and fire with the other.
  const fire = await mid(m, '#bFire');
  await touch(cdp, 'touchStart', [[150, 450, 1]]);
  for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[150 + i * 12, 450, 1]]);
  await wait(m, () => trench.view.look.yaw < -0.05);
  await touch(cdp, 'touchStart', [[222, 450, 1], [...fire, 2]]);
  await until(m, { ammo: 9 });
  await touch(cdp, 'touchMove', [[180, 450, 1], [...fire, 2]]);
  const y1 = await peek(m, () => trench.view.look.yaw);
  await touch(cdp, 'touchMove', [[120, 450, 1], [...fire, 2]]);
  await wait(m, y1 => trench.view.look.yaw > y1 + 0.05, y1);
  await touch(cdp, 'touchCancel');
  assert.equal(await peek(m, () => visualViewport.scale), 1);

  await tapAt('#bFlare'); await until(m, { flares: 2 });
  await tapAt('#bMask'); await until(m, { mask: 1 }); await m.waitForTimeout(900); await tapAt('#bMask'); await until(m, { mask: 0 });
  await tapAt('#bStance'); await until(m, { up: 0 });
  await tapAt('#bReload'); await wait(m, () => trench.w.p.loaded === 5);

  await tapAt('#compass [data-face=dugout]'); await until(m, { face: 'dugout' });
  await tapAt('[data-id=talk]'); await until(m, { known: 1 });
  // A long hold let go early is abandoned.
  await peek(m, () => trench.w.bleed());
  await tapAt('[data-id=dress]', 700); await until(m, { act: '' });
  assert.equal(await peek(m, () => trench.w.p.dressings), 2);
  await tapAt('[data-id=dress]'); await wait(m, () => !trench.w.officer.bleeding);

  await tapAt('#compass [data-face=left]'); await until(m, { face: 'left' });
  const pump = await mid(m, '[data-id=pump]'), w0 = await peek(m, () => trench.w.water);
  await touch(cdp, 'touchStart', [[...pump, 3]]);
  await wait(m, w0 => trench.w.water < w0 - 0.02, w0);
  await touch(cdp, 'touchEnd'); await until(m, { act: '' });

  // Over the top.
  await tapAt('#compass [data-face=front]'); await until(m, { face: 'front', up: 1 });
  await peek(m, () => trench.w.startVoice()); await until(m, { voice: 'calling' });
  await tapAt('[data-id=ask]'); await wait(m, () => trench.w.voice.log.length > 0);
  await tapAt('#bNotes'); await m.waitForSelector('#clues li'); await tapAt('#bNotes');
  await tapAt('[data-id=goout]', 1500); await until(m, { out: 1 });
  const fwd = await mid(m, '#mvFwd');
  await touch(cdp, 'touchStart', [[...fwd, 4]]);
  await wait(m, () => trench.w.out.s > 0.03);
  await touch(cdp, 'touchCancel'); await wait(m, () => trench.w.out.move === 0);
  await peek(m, () => { trench.w.out.s = 0.995; trench.w.out.flareT = 99; });
  await touch(cdp, 'touchStart', [[...fwd, 4]]); await wait(m, () => trench.w.out.phase === 'reach'); await touch(cdp, 'touchEnd');
  await tapAt('[data-id=reach]'); await until(m, { voice: 'carried' });
  await peek(m, () => { trench.w.out.s = 0.005; });
  await touch(cdp, 'touchStart', [[...await mid(m, '#mvBack'), 5]]); await until(m, { voice: 'saved', out: 0 }); await touch(cdp, 'touchEnd');

  await m.setViewportSize({ width: 844, height: 390 });
  await tapAt('#compass [data-face=front]'); await until(m, { up: 1 });
  await wait(m, () => trench.w.p.stance === 1);
  await tapAt('#bFire'); await wait(m, () => trench.w.stats.shots === 2);
  await m.tap('#pause'); await until(m, { screen: 'paused' });
  await m.tap('#resume'); await until(m, { screen: 'play' });
  await finish(m, true);
  assert.match(await m.textContent('#story'), /dragged him in/);
  await m.reload(); await until(m, { screen: 'title', watches: 1 });
  assert.match(await m.textContent('#record'), /1 watch kept/);
  await m.context().close();
  console.log('Phone offline: audio, scrolling, two-thumb aim and fire, kit, actions, rescue, landscape, saved record OK');

  // ---------- desktop keyboard, mouse and leaderboard ----------
  const a = await open(desk);
  await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); if (local) await a.check('#labs-publish'); await a.click('#labs-close');
  await a.click('#settings');
  await a.fill('#oShake', '0'); assert.equal(await peek(a, () => trench.view.prefs.shake), 0);
  await a.click('#keys summary'); await a.click('#keyList button:nth-child(10)'); await a.keyboard.press('KeyH');
  assert.equal(await a.textContent('#bMask kbd'), 'H');
  await a.click('#settingsMenu [data-close]');

  await a.click('#solo'); await until(a, { screen: 'play', net: 'solo' }); await calm(a);
  await a.keyboard.press('KeyH'); await until(a, { mask: 1 }); await a.waitForTimeout(900); await a.keyboard.press('KeyH'); await until(a, { mask: 0 });
  await stage(a); await a.waitForTimeout(500);
  let t = await target(a); await a.mouse.move(t.x, t.y); await a.waitForTimeout(300); t = await target(a);
  await a.mouse.click(t.x, t.y);
  await wait(a, () => trench.w.stats.hits === 1);
  await a.mouse.click(640, 300, { button: 'right' }); await until(a, { up: 0 });
  await a.keyboard.press('KeyR'); await wait(a, () => trench.w.p.loaded === 5);
  await a.keyboard.press('KeyC'); await until(a, { up: 1 });
  await a.keyboard.press('KeyF'); await until(a, { flares: 2 });

  await a.keyboard.press('KeyD'); await until(a, { face: 'right' });
  await wait(a, () => trench.hud.acts?.[0]?.id);
  const idx = await peek(a, () => trench.hud.acts.findIndex(x => x.id === 'search') + 1);
  await a.keyboard.down('Digit' + idx); await until(a, { ammo: 12 }); await a.keyboard.up('Digit' + idx);
  await a.keyboard.press('KeyS'); await until(a, { face: 'dugout' });
  await wait(a, () => trench.hud.acts?.[0]?.id === 'talk');
  await a.keyboard.press('KeyE'); await until(a, { known: 1 });
  await a.keyboard.press('KeyN'); await wait(a, () => /Password/.test(document.getElementById('known').textContent)); await a.keyboard.press('KeyN');

  // Hand to hand.
  await a.keyboard.press('KeyA'); await until(a, { face: 'left' });
  await peek(a, () => { const w = trench.w; w.spawnRaid({ n: 1, near: true }); Object.assign(w.raiders.at(-1), { x: -5, z: -2.5, tx: -5, state: 'climb', t: 0.01 }); });
  await a.waitForSelector('#struggle');
  for (let i = 0; i < 4; i++) { await a.keyboard.press('Space'); await a.waitForTimeout(300); }
  await wait(a, () => !trench.w.struggle && trench.w.stats.closeCalls === 1);

  await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
  const frozen = await peek(a, () => trench.w.t); await a.waitForTimeout(400);
  assert.equal(await peek(a, () => trench.w.t), frozen);
  await a.keyboard.press('Escape'); await until(a, { screen: 'play' });

  // The real ending, played through.
  await peek(a, () => { trench.w.t = trench.T.nightSec - 0.2; });
  await until(a, { screen: 'ending', result: 'dawn' });
  await until(a, { screen: 'over', watches: 1 });
  const score = (await ds(a)).best;
  if (local) {
    await a.click('#labs-results');
    await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
    await a.click('#labs-close');
  }
  await a.click('#home'); await until(a, { screen: 'title' });
  console.log('Desktop: rebinding, mouse aim, keyboard, struggle, pause, dawn' + (local ? ' and opt-in score publication' : '') + ' OK');

  // ---------- two profiles ----------
  const b = await open(phone);
  await a.click('#play'); await until(a, { net: 'open', peers: 0 }); await calm(a);
  await b.tap('#play');
  await until(a, { net: 'live', peers: 1 }); await until(b, { net: 'live', peers: 1 }); await calm(b);
  assert.match(await a.textContent('#netText'), /2 players/);
  await a.waitForSelector('#postR.live'); await b.waitForSelector('#postL.live');
  await a.waitForTimeout(500);

  await a.keyboard.press('KeyD'); await until(a, { face: 'right' });
  await a.click('[data-id="aid:rounds"]');
  await until(a, { ammo: 7 }); await until(b, { ammo: 13 });

  await peek(b, () => trench.cmd('flare', { x: 0 }));
  await wait(a, () => trench.w.flares.some(f => f.by === 'right'));

  await stage(b);
  await wait(a, () => /under attack/.test(document.getElementById('postR').textContent));
  await a.keyboard.press('KeyW'); await until(a, { face: 'front' });
  await a.click('[data-id="cover:right"]');
  await wait(b, () => trench.w.raids[0].resolve < 5);

  await peek(a, () => trench.w.startGas(true));
  await a.keyboard.press('KeyD'); await a.click('[data-id=gong]');
  await wait(b, () => trench.w.flags.gasWarned > 0);

  await peek(b, () => trench.w.startVoice());
  await b.tap('#compass [data-face=left]'); await b.tap('[data-id=seek]');
  await a.click('[data-id=answer]');
  await wait(b, () => trench.w.voice.helped);

  // Pausing leaves the line; carrying on rejoins it.
  await b.tap('#pause'); await until(a, { peers: 0, net: 'open' });
  await b.tap('#resume'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
  await peek(b, () => trench.finish(false));
  await wait(a, () => /fallen/.test(document.getElementById('postR').textContent));
  await b.context().close(); await until(a, { peers: 0 });
  await a.context().close();
  console.log('Two profiles: shared line, rounds, flares, covering fire, gas warning, listening, pause and rejoin, a fallen post OK');

  // ---------- text entry on a phone ----------
  const c = await open(phone);
  await c.tap('#labs-open'); await c.tap('#labs-progress'); await c.tap('#labs-devices summary');
  await c.tap('#labs-code'); await c.keyboard.type('abc');
  assert.equal(await c.inputValue('#labs-code'), 'abc');
  await c.context().close();

  // ---------- capture ----------
  const f = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1&q=min'); await wait(f, () => !!window.__TRAILER__);
  const take = () => f.evaluate(() => {
    const T = window.__TRAILER__; T.reset({ seed: 5, at: 100, auto: true });
    for (let i = 0; i < 20; i++) T.step(1 / 60, 3);
    return [T.state(), T.events().map(e => e.type).join()];
  });
  assert.deepEqual(await take(), await take());
  assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
