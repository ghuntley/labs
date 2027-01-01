// Real keyboard and multi-touch input, two live profiles, the leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SEND_URL ?? 'http://localhost:8766/games/just-send-it/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.CHROME_ARGS?.split(' ').filter(Boolean) ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const data = (p, k) => p.evaluate(k => document.body.dataset[k], k);

async function open(opts = desk, { offline = false, query = '?debug&q=low&seed=42' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await helpers(p); }
  return p;
}
// Staging helpers so slow software rendering can't make timing checks flaky.
const helpers = p => peek(p, async () => {
  const sim = await import('./js/sim.js'), race = await import('./js/race.js'), bots = await import('./js/bots.js');
  const J = window.__jsi;
  window.J = J;
  J.T.lessonScale = 1;
  window.put = (s, x = 0) => { const me = J.G.race.me; me.used.clear(); me.seen.clear(); sim.placeAt(me, s); me.x = x; me.mercy = 0; J.view.cam.init = false; };
  window.before = (type, o = {}) => {
    const t = J.G.race.course.things.find(t => t.type === type && !t.loose && (o.leg === undefined || t.leg === o.leg) && (o.n === undefined || t.i === o.n));
    put(t.s - (o.d ?? 40), t.type === 'gap' ? t.kickX : t.x); return t.s;
  };
  window.alone = () => race.setBotCount(J.G.race, 0);
  window.pilot = on => { const r = J.G.race; if (on) r.brains.set(r.me, bots.createBrain(r.me, { skill: 1, dither: 0, seed: 3 })); else r.brains.delete(r.me); };
  window.chainDue = () => { const me = J.G.race.me, c = sim.nextChain(me); return !!c && c.at - me.flight.t < 0.2; };
  window.skipTo = race.skipTo;
});
const start = async (p, id, how = 'click') => {
  await p[how](id); await screen(p, 'play');
  await peek(p, () => { const r = J.G.race; if (r.mode === 'solo') r.t = Math.max(r.t, -0.2); });
  await wait(p, () => J.G.race.t > 0.1);
};
const finish = p => peek(p, () => put(J.G.race.course.length - 6));

try {
  // ---------------------------------------------------------------- desktop
  const a = await open();
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#garage');
  assert.equal(await a.locator('#skins .skin').count(), 8);
  await a.click('#skins [data-skin="5"]', { force: true });
  assert.equal(await data(a, 'skin'), '0', 'locked racers stay locked');
  await a.click('#skins [data-skin="2"]');
  assert.equal(await a.textContent('#hero-name'), 'Ember');
  await a.click('#d-garage [data-close]');
  await a.click('#settings');
  await a.fill('#s-shake', '0'); await a.fill('#s-flash', '0');
  await a.click('#s-captions');
  await a.click('#binds button:nth-of-type(6)'); await a.keyboard.press('KeyK');
  assert.equal(await a.textContent('#binds button:nth-of-type(6)'), 'K');
  await a.keyboard.press('Escape');
  await wait(a, () => !document.querySelector('dialog[open]'));

  await a.click('#solo'); await screen(a, 'play');
  await a.waitForSelector('#caption:not([hidden])');
  assert.equal(await peek(a, () => J.view.settings.shake + J.view.settings.flash), 0);
  assert.equal(await peek(a, () => J.G.race.me.skin), 2);
  await wait(a, () => J.sound.running && J.sound.now?.name === 'suburb' && J.sound.bank.hop);
  await peek(a, () => { J.G.race.t = -0.1; }); await wait(a, () => J.G.race.t > 0.1);
  await peek(a, () => { alone(); J.T.fearlessSec = 5; J.T.chainOpenSec = 1; J.T.chainLateSec = 0.6; J.T.stallMaxSec = 30; });
  await a.keyboard.down('KeyD'); await wait(a, () => J.G.race.me.x > 3); await a.keyboard.up('KeyD');
  await a.keyboard.down('ArrowLeft'); await wait(a, () => J.G.race.me.x < -2); await a.keyboard.up('ArrowLeft');
  await a.keyboard.press('KeyK'); await wait(a, () => J.G.race.me.state === 'hop');
  await a.keyboard.press('KeyE'); await a.waitForSelector('.tag.say');
  // a decisive leap and a mid-air grab
  await peek(a, () => before('gap'));
  await a.waitForSelector('#prompt:not([hidden])');
  assert.equal(await a.textContent('#p-verb'), 'SEND IT!');
  await a.keyboard.press('Space');
  await wait(a, () => J.G.race.me.stats.fearless === 1 && J.G.race.me.state === 'fly');
  await wait(a, () => chainDue());
  await a.mouse.click(640, 400);
  await wait(a, () => J.G.race.me.stats.chains === 1);
  await wait(a, () => J.G.race.me.state === 'run');
  // hesitation
  await peek(a, () => before('wall', { d: 30 }));
  await a.waitForSelector('#thoughts:not([hidden])');
  await wait(a, () => document.getElementById('p-verb').textContent === 'JUST GO!');
  await a.keyboard.press('Space');
  await wait(a, () => J.G.race.me.stats.stalls === 1 && J.G.race.me.state !== 'stall');
  await a.waitForSelector('#thoughts', { state: 'hidden' });
  // pause freezes the race
  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => J.G.race.t);
  await a.waitForTimeout(400);
  assert.equal(await peek(a, () => J.G.race.t), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');
  await a.keyboard.press('KeyM'); assert.equal(await peek(a, () => J.sound.muted), true);
  await a.keyboard.press('KeyM');
  // the final leg
  await peek(a, () => { put(2500); J.G.race.boss.hp = 1; J.G.race.me.stats.fearless = 12; pilot(true); });
  await a.waitForSelector('#boss:not([hidden])');
  await wait(a, () => J.G.race.boss.hp === 0 && J.G.race.me.beatBoss);
  await finish(a);
  await screen(a, 'over');
  assert.equal(await a.textContent('#r-place'), '1st');
  assert.ok(await a.isVisible('#r-best'));
  assert.match(await a.textContent('#r-awards'), /Gus joined the crew/);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.click('#again'); await screen(a, 'play');
  assert.equal(await data(a, 'score'), '0');
  await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await screen(a, 'title'); await helpers(a);
  assert.match(await a.textContent('#record'), /Best .* 1 win/);
  assert.equal(await a.textContent('#hero-name'), 'Ember');
  await a.click('#hero-card'); await a.click('#skins [data-skin="3"]');
  assert.equal(await data(a, 'skin'), '3');
  await a.click('#d-garage [data-close]');
  // running out of time
  await start(a, '#solo');
  await peek(a, () => { J.G.race.endAt = J.G.race.t + 0.2; });
  await screen(a, 'over');
  assert.equal(await a.textContent('#r-title'), 'Out of time');
  await a.keyboard.press('KeyR'); await screen(a, 'play');
  await a.context().close();
  console.log('desktop: audio, keys, remap, leap, grab, stall, pause, boss, results, leaderboard, unlocks, timeout OK');

  // ---------------------------------------------------------------- touch, offline
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
  await m.tap('#help');
  await m.waitForSelector('#d-help[open]');
  await touch('touchStart', [195, 650]);
  for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
  await m.waitForTimeout(200); await touch('touchEnd');
  await wait(m, () => document.getElementById('help-body').scrollTop > 50);
  await m.waitForTimeout(500); // a tap during a fling only stops the fling
  await m.tap('#d-help [data-close]');
  await wait(m, () => !document.querySelector('dialog[open]'));
  await wait(m, () => /Offline/.test(document.getElementById('play-sub').textContent));
  await start(m, '#play', 'tap');
  await m.waitForSelector('#net:text("Offline")');
  await peek(m, () => { alone(); put(0, 0); });
  const L = await mid('[data-steer="-1"]', 0), R = await mid('[data-steer="1"]', 0), S = await mid('#t-send', 1), C = await mid('#t-cheer', 2);
  await touch('touchStart', R);
  await wait(m, () => J.G.race.me.x > 2);
  await touch('touchStart', R, S);
  await wait(m, () => J.G.pressed === 1 && J.input.steer === 1);
  await touch('touchMove', L, S);
  await wait(m, () => J.input.steer === -1 && J.G.race.me.x < 1);
  await touch('touchStart', L, S, C);
  await m.waitForSelector('.tag.say');
  await touch('touchEnd');
  await wait(m, () => J.input.steer === 0 && !J.input.pointers.size && !document.querySelector('.tc.down'));
  // drag steering above the pad, then a cancelled touch
  await touch('touchStart', [80, 500]); await touch('touchMove', [110, 500]); await touch('touchMove', [130, 500]);
  await wait(m, () => J.input.steer > 0.5);
  await touch('touchCancel');
  await wait(m, () => J.input.steer === 0);
  // send for real
  await peek(m, () => { J.T.stallMaxSec = 30; before('gap'); });
  await m.waitForSelector('#t-send.hot');
  await m.touchscreen.tap(S[0], S[1]);
  await wait(m, () => J.G.race.me.stats.sends === 1);
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  await m.tap('#pause svg'); await screen(m, 'paused');
  await m.tap('#p-settings'); await m.tap('#s-big');
  assert.ok(await peek(m, () => document.body.classList.contains('big')));
  await m.tap('#s-big');
  await m.tap('#d-settings [data-close]');
  await m.tap('#resume'); await screen(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 });
  await wait(m, () => J.view.w === 844);
  for (const id of ['#t-send', '#t-cheer', '#pause', '#mute', '[data-steer="-1"]', '[data-steer="1"]']) {
    const [x, y] = await mid(id);
    assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).closest('#steer-zone')?.contains(document.elementFromPoint(x, y)) ?? document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  await finish(m); await screen(m, 'over');
  await m.tap('#again'); await screen(m, 'play');
  await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
  await m.context().close();
  console.log('touch: scrolling, steer+send+cheer, drag, cancel, landscape, offline OK');

  // ---------------------------------------------------------------- two profiles
  const small = { viewport: { width: 800, height: 450 } };
  const p1 = await open(small, { query: '?debug&q=low&seed=101' }), p2 = await open(small, { query: '?debug&q=low&seed=202' });
  const online = p => wait(p, () => document.body.dataset.net === 'live');
  await p1.click('#play'); await online(p1);
  // Carry a race already under way into the empty room, so a finish is legal.
  await peek(p1, () => { J.live.leave(); const r = J.G.race; r.liveRound = null; skipTo(r, 100, r.course.crowns[6].s - 60); });
  await p1.waitForTimeout(500);
  await peek(p1, () => { J.live.played = null; J.live.play(); });
  await online(p1);
  await p2.click('#play'); await online(p2);
  for (const p of [p1, p2]) await p.waitForSelector('#net:text("LIVE · 2 players")');
  assert.equal(await data(p1, 'seed'), '101'); assert.equal(await data(p2, 'seed'), '101');
  await wait(p1, () => J.G.race.peers[0]?.ready && Math.abs(J.G.race.peers[0].s - J.G.race.me.s) < 200);
  await peek(p2, () => { J.G.race.me.mercy = 99; });
  await p2.keyboard.down('KeyD');
  await wait(p1, () => J.G.race.peers[0].x > 3);
  await p2.keyboard.up('KeyD');
  await p2.keyboard.press('KeyE');
  await wait(p1, () => J.hud.tags.get(J.G.race.peers[0].id)?.say === 'SEND IT!');
  // a contested crown
  await peek(p1, () => { const c = J.G.race.course.crowns[7]; put(c.s - 15, c.x); });
  await wait(p1, () => J.G.race.crowns[7] === 'me' && J.G.race.me.stats.crowns === 1);
  await wait(p2, () => /^p/.test(J.G.race.crowns[7] ?? ''));
  // shared damage to Iffy
  const hp = await peek(p2, () => J.G.race.boss.hp);
  assert.equal(hp, 17);
  await peek(p1, () => { J.G.race.me.stats.boss += 2; });
  await wait(p2, h => J.G.race.boss.hp === h - 2, hp);
  // pausing frees the seat; resuming rejoins the same race
  await p2.keyboard.press('Escape'); await screen(p2, 'paused');
  assert.match(await p2.textContent('#dp-note'), /carries on/);
  await wait(p1, () => J.G.race.peers.length === 0);
  const runs = await data(p2, 'runs');
  await p2.click('#resume');
  await p1.waitForSelector('#net:text("LIVE · 2 players")');
  assert.equal(await data(p2, 'runs'), runs);
  // finish together and queue again
  await finish(p1); await finish(p2);
  for (const p of [p1, p2]) { await screen(p, 'over'); await p.waitForSelector('#r-table li.live'); }
  await wait(p1, () => J.live.shared?.closed && J.live.shared.rows.every(r => r.f));
  await p1.click('#again'); await p2.click('#again');
  for (const p of [p1, p2]) { await screen(p, 'play'); await p.waitForSelector('#net:text("LIVE · 2 players")'); }
  assert.equal(await data(p1, 'seed'), await data(p2, 'seed'));
  assert.notEqual(await data(p1, 'seed'), '101');
  await p2.context().close();
  await wait(p1, () => J.G.race.peers.length === 0);
  await p1.keyboard.press('Escape'); await p1.waitForTimeout(300);
  await p1.context().close();
  console.log('live: join, shared seed, movement, cheers, crown, shared boss, pause and rejoin, finish, rematch OK');

  // ---------------------------------------------------------------- text entry on touch
  const t = await open(phone);
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await t.context().close();

  // ---------------------------------------------------------------- capture
  const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=low' });
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  await f.reload(); await wait(f, () => window.__TRAILER__);
  const shoot = () => f.evaluate(() => {
    const A = window.__TRAILER__;
    A.reset({ seed: 4, at: { type: 'gap', leg: 1, before: 50 } });
    A.until('call');
    const t0 = A.state().time;
    A.camera('orbit', { yaw: 0.5, yaw2: 1 });
    for (let i = 0; i < 12; i++) A.step(1 / 30);
    return { dt: A.state().time - t0, s: A.state(), cues: A.events().flatMap(e => e.cues.map(c => c[0])) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(Math.abs(one.dt - 0.4) < 1e-3);
  assert.ok(one.cues.length > 0);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
