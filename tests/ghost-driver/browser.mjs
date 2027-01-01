// Real keyboard and multi-touch input, two live profiles, the leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.GHOST_URL ?? 'http://localhost:8766/games/ghost-driver/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => GD.game.time > 0.2); };
const safe = p => peek(p, () => { const g = GD.game; g.opts.god = true; g.opts.noCops = true; g.cops = []; g.cleared = () => true; g.cars = []; g.rifts = []; g.p.spirit = 100; g.p.x = 0; });
const die = p => peek(p, () => { const g = GD.game; g.opts.god = false; g.p.hp = 0; g.bust('Rammed by a cruiser'); });

try {
  // ---------------------------------------------------------------- desktop
  const a = await open();
  assert.equal(await peek(a, () => !!GD.sound.ctx), false, 'no audio before a gesture');
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#garage');
  assert.ok(await a.isDisabled('#chsel button:nth-child(2)'));
  assert.ok(await a.isDisabled('#finishes button:nth-child(2)'));
  await a.click('#dlg-garage [data-close]');
  await a.click('#settings');
  await a.fill('#o-shake', '0');
  await a.click('#k-vanish'); await a.keyboard.press('KeyT');
  assert.match(await a.textContent('#k-vanish'), /T/);
  await a.keyboard.press('Escape');
  await wait(a, () => !document.querySelector('dialog[open]'));

  await start(a, '#solo');
  assert.equal(await a.textContent('#net'), 'SOLO');
  assert.equal(await peek(a, () => GD.view.settings.shake), 0);
  await a.waitForSelector('#tape.on');
  await a.waitForSelector('#caption.on');
  await wait(a, () => GD.sound.ctx?.state === 'running' && GD.sound.cur && GD.sound.loops.engine && GD.sound.voiceBuf);
  await a.keyboard.press('Enter');
  await wait(a, () => GD.game.phase === 'run');
  await safe(a);
  await a.keyboard.down('KeyD'); await wait(a, () => GD.game.p.x > 4); await a.keyboard.up('KeyD');
  await a.keyboard.down('ArrowLeft'); await wait(a, () => GD.game.p.x < -2); await a.keyboard.up('ArrowLeft');
  await a.keyboard.press('KeyT'); await wait(a, () => GD.game.stats.vanishes === 1);
  // surge through a cruiser
  await peek(a, () => { const g = GD.game; g.p.vanishT = 0; g.spawnCop('cruiser', { s: g.p.s + 2, x: g.p.x + 3, state: 'stalk' }); });
  await a.keyboard.down('ShiftLeft'); await wait(a, () => GD.game.p.surge && GD.game.stats.takedowns === 1 && GD.game.mph() > 300); await a.keyboard.up('ShiftLeft');
  await wait(a, () => !GD.game.p.surge && +document.getElementById('hud').dataset.score > 400);
  // feint
  await peek(a, () => { const g = GD.game; g.attackT = 99; g.spawnCop('cruiser', { s: g.p.s - 6, x: g.p.x + 4, state: 'stalk' }); });
  await a.keyboard.down('KeyS'); await wait(a, () => GD.game.p.feintArmed); await a.keyboard.up('KeyS');
  await wait(a, () => GD.game.stats.feints === 1);
  await a.keyboard.press('KeyC'); assert.equal(await peek(a, () => GD.view.settings.camMode), 1);
  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => GD.game.time);
  await a.waitForTimeout(400);
  assert.equal(await peek(a, () => GD.game.time), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');
  await a.keyboard.press('KeyM'); assert.equal(await peek(a, () => GD.sound.muted), true);
  await a.keyboard.press('KeyM');
  await peek(a, () => { const g = GD.game; g.p.s = g.prevS = 5150; g.stats.takedowns = 25; });
  await wait(a, () => document.getElementById('hud').dataset.chapter === '1');
  assert.equal(await a.textContent('#chname'), 'Point Mugu');
  await die(a);
  await screen(a, 'results');
  assert.match(await a.textContent('#rkicker'), /Rammed by a cruiser/);
  assert.match(await a.textContent('#runlock'), /Ember/);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.waitForTimeout(800);
  await a.click('#continue'); await screen(a, 'play');
  await wait(a, () => GD.game.chapter === 1 && GD.game.p.alive);
  await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await screen(a, 'title');
  assert.match(await a.textContent('#record'), /Best/);
  await a.click('#garage'); await a.click('#finishes button:nth-child(2)'); await a.click('#chsel button:nth-child(2)');
  assert.equal(await peek(a, () => GD.view.settings.finish), 1);
  assert.match(await a.textContent('#solo'), /Point Mugu/);
  await a.click('#dlg-garage [data-close]');
  // the escape and the endless continuation
  await peek(a, () => { GD.prefs.intro = false; GD.launch('solo', 4); });
  await wait(a, () => GD.game.fence);
  await peek(a, () => { const g = GD.game; g.p.s = g.prevS = g.fence.s - 60; g.cars = []; });
  await a.keyboard.press('Space');
  await wait(a, () => GD.game.phase === 'escape');
  await peek(a, () => { GD.game.phaseT = 99; });
  await screen(a, 'results');
  assert.equal(await a.textContent('#rtitle'), 'Escaped');
  await a.click('#continue'); await screen(a, 'play');
  await wait(a, () => GD.game.chapter === 5);
  await a.context().close();
  console.log('desktop: audio, voice, keys, remap, powers, feint, pause, chapters, results, leaderboard, unlocks, escape OK');

  // ---------------------------------------------------------------- touch, offline
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
  await m.tap('#help');
  await m.waitForSelector('#dlg-help[open]');
  await touch('touchStart', [195, 600]);
  for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]);
  await touch('touchEnd');
  await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
  await m.tap('#dlg-help [data-close]');
  await start(m, '#play', 'tap');
  await wait(m, () => GD.game.phase === 'run');
  await safe(m);
  assert.match(await m.textContent('#net'), /OFFLINE/);
  const surge = await mid('#t-surge', 1), van = await mid('#t-vanish', 2);
  await touch('touchStart', [150, 600]);
  await touch('touchMove', [180, 600]); await touch('touchMove', [215, 600]);
  await touch('touchStart', [215, 600], surge);
  await wait(m, () => GD.game.p.x > 3 && GD.game.p.surge);
  assert.equal(await m.getAttribute('#t-surge', 'aria-pressed'), 'true');
  await touch('touchStart', [215, 600], surge, van);
  await wait(m, () => GD.game.stats.vanishes === 1);
  await touch('touchMove', [100, 600], surge, van);
  await wait(m, () => GD.game.p.vx < -8);
  await touch('touchEnd');
  await wait(m, () => !GD.game.p.surge && GD.input.touch.x === 0 && !GD.input.touch.held.size);
  await touch('touchStart', [150, 600]); await touch('touchMove', [190, 600]); await touch('touchCancel');
  await wait(m, () => GD.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
  const br = await mid('#t-brake');
  await touch('touchStart', br); await wait(m, () => GD.game.p.brake); await touch('touchEnd');
  await wait(m, () => !GD.game.p.brake);
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  await m.tap('#pause svg'); await screen(m, 'paused');
  await m.tap('#settings2'); await m.tap('#o-arrows');
  await m.tap('#dlg-settings [data-close]');
  await m.tap('#resume'); await screen(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 });
  await wait(m, () => GD.hud.w === 844);
  for (const id of ['#t-surge', '#t-vanish', '#t-brake', '#pause', '[data-act=left]', '[data-act=right]']) {
    const [x, y] = await mid(id);
    assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  const L = await mid('[data-act=left]'), Rt = await mid('[data-act=right]');
  await touch('touchStart', L); await wait(m, () => GD.game.p.steer === -1);
  await touch('touchMove', Rt); await wait(m, () => GD.game.p.steer === 1);
  await touch('touchEnd'); await wait(m, () => GD.game.p.steer === 0);
  // the heat ends on a podium
  await peek(m, () => { GD.game.localNow = GD.game.w.end - 200; });
  await m.waitForSelector('#podium:not([hidden])');
  assert.equal(await m.locator('#plist li').count(), 4);
  await m.tap('#pleave'); await screen(m, 'title');
  await start(m, '#solo', 'tap');
  await die(m); await screen(m, 'results');
  await m.tap('#again'); await screen(m, 'play');
  await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
  await m.context().close();
  console.log('touch: scrolling, steer+surge+vanish, cancel, brake, arrows, landscape, podium, offline OK');

  // ---------------------------------------------------------------- two profiles
  const small = { viewport: { width: 960, height: 540 } };
  const p1 = await open(small), p2 = await open(small);
  const online = p => wait(p, () => document.getElementById('hud').dataset.online === '1');
  await start(p1, '#play'); await online(p1); await safe(p1);
  assert.equal(await hud(p1, 'pack'), '4');
  await start(p2, '#play'); await online(p2); await safe(p2);
  for (const p of [p1, p2]) { await p.waitForSelector('#net:text("LIVE · 2 GHOSTS")'); await wait(p, () => GD.game.phase === 'run'); await safe(p); }
  assert.equal(await hud(p1, 'seed'), await hud(p2, 'seed'));
  await wait(p1, () => { const m = [...GD.game.mates.values()][0]; return m && !m.bot && !(m.f & 4); });
  await p2.keyboard.down('KeyD'); await p2.keyboard.down('ShiftLeft');
  await wait(p1, () => { const m = [...GD.game.mates.values()][0]; return m.x > 3 && (m.f & 1); });
  await p2.keyboard.up('KeyD'); await p2.keyboard.up('ShiftLeft');
  // p2 is in trouble; p1 vanishes to cover
  await peek(p2, () => { GD.game.p.hp = 30; });
  await wait(p1, () => GD.game.coverTarget());
  await p1.keyboard.press('Space');
  await wait(p2, () => GD.game.p.hp >= 45);
  await wait(p1, () => GD.game.stats.covers === 1);
  // drive into the next relic
  await peek(p1, () => { const g = GD.game, r = g.relics.find(r => !r.got && r.s > g.p.s + 50); window.rel = r.i; const f = g.step.bind(g); g.step = (dt, i) => f(dt, r.got ? i : { ...i, steer: Math.max(-1, Math.min(1, (r.x - g.p.x) * 0.5)) }); });
  await wait(p1, () => GD.game.stats.relics === 1, null, 20000);
  const ri = await peek(p1, () => window.rel);
  await wait(p2, i => GD.game.relics[i].got > 0, ri);
  // pausing frees the seat; resuming rejoins
  await p2.keyboard.press('Escape'); await screen(p2, 'paused');
  assert.match(await p2.textContent('#pausenote'), /pack drives on/);
  await wait(p1, () => document.getElementById('hud').dataset.pack === '4');
  await p2.click('#resume');
  await p1.waitForSelector('#net:text("LIVE · 2 GHOSTS")');
  await p2.context().close();
  await wait(p1, () => document.getElementById('hud').dataset.pack === '4');
  await p1.keyboard.press('Escape'); await p1.waitForTimeout(300);
  await p1.context().close();
  console.log('pack: join, shared seed, movement, cover, contested relic, pause and rejoin OK');

  // ---------------------------------------------------------------- text entry on touch
  const t = await open(phone);
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await t.context().close();

  // ---------------------------------------------------------------- capture
  const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=min' });
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  await f.reload(); await wait(f, () => window.__TRAILER__);
  const shoot = () => f.evaluate(() => {
    const A = window.__TRAILER__;
    const s0 = A.setup({ chapter: 1, seed: 4, skip: 6, warm: 0.2 });
    for (let i = 0; i < 20; i++) A.step(1 / 30);
    return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().filter(c => c.name).map(c => c.name) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(Math.abs(one.dt - 20 / 30) < 1e-3);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
