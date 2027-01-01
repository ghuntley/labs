// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH. ONLY=desktop,touch runs a subset.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BANNERBREAK_URL ?? 'http://localhost:8766/games/medieval-battlebit/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const small = { viewport: { width: 960, height: 540 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { offline = false, query = '?debug&q=min&nolock&seed=7' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.BB); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => BB.game && BB.game.time > 0.2); };
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
// Stand on the flat ground of the home camp, facing east, with the bots sent away.
const muster = p => peek(p, () => {
  const g = BB.game, s = g.sim;
  for (const m of s.men) if (!m.seat) { if (m.veh >= 0) s.leaveVehicle(m); m.st = 0; m.respawnT = 1e9; }
  Object.assign(g.p, { x: -150, y: 5, z: -20, yaw: -Math.PI / 2, pitch: 0, vx: 0, vz: 0 }); g.p.push(); g.me.shieldT = 0;
});
const plant = (p, i, d, cls = 1, hp) => peek(p, ([i, d, cls, hp]) => {
  const g = BB.game, s = g.sim, m = s.men[i], x = g.p.x - Math.sin(g.p.yaw) * d, z = g.p.z - Math.cos(g.p.yaw) * d;
  m.cls = cls; s.place(m, x, z, g.p.yaw + Math.PI); Object.assign(m, { x, z, y: g.p.y, shieldT: 0, stagT: 1e9 }); if (hp) m.hp = hp; s.rehash();
  return i;
}, [i, d, cls, hp]);

const only = process.env.ONLY?.split(','), part = n => !only || only.includes(n);

try {
  // ---------------------------------------------------------------- desktop
  if (part('desktop')) {
  const a = await open();
  assert.equal(await peek(a, () => !!BB.sound.ctx), false, 'no audio before a gesture');
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#settings');
  await a.fill('#o-shake', '0');
  assert.equal(await peek(a, () => BB.view.opts.shake), 0);
  await a.click('[data-bind=gadget]'); await a.keyboard.press('KeyT');
  assert.match(await a.textContent('[data-bind=gadget]'), /T/);
  await a.keyboard.press('Escape');
  await wait(a, () => !document.querySelector('dialog[open]'));
  await a.click('#help'); assert.match(await a.textContent('#helpbody'), /Skywing/); await a.click('#dlg-help [data-close]');

  await a.click('#solo'); await screen(a, 'play');
  await wait(a, () => BB.sound.ctx?.state === 'running');
  await a.waitForSelector('#hint:visible');
  await wait(a, () => document.getElementById('hud').dataset.men === '96');
  assert.equal(await hud(a, 'cls'), 'knight');

  await muster(a);
  await hold(a, 'KeyW', () => BB.game.p.x > -147);
  await a.keyboard.press('Space'); await wait(a, () => BB.game.p.stats.jumps === 1);
  await wait(a, () => BB.game.p.grounded);
  const yaw0 = await peek(a, () => BB.game.p.yaw);
  await hold(a, 'ArrowLeft', y => BB.game.p.yaw > y + 0.2, yaw0);

  // cut a foe down with the mouse, guard with the right button
  await plant(a, 60, 2.5);
  await a.mouse.click(640, 360); await wait(a, () => BB.game.sim.men[60].hp < 100);
  await a.waitForTimeout(500); await a.mouse.click(640, 360);
  await wait(a, () => +document.getElementById('hud').dataset.kills === 1);
  await a.waitForSelector('#plist div:has-text("Enemy felled")');
  await a.waitForTimeout(500);
  await a.mouse.down({ button: 'right' }); await wait(a, () => BB.game.p.guard); await a.mouse.up({ button: 'right' });
  await a.keyboard.press('KeyT'); await wait(a, () => BB.game.p.stats.gadgets === 1);
  await a.waitForTimeout(600);
  await a.keyboard.press('KeyG'); await wait(a, () => document.getElementById('hud').dataset.throws === '1');
  await a.waitForTimeout(500);
  await a.keyboard.press('KeyX'); await wait(a, () => BB.game.p.slot === 1);
  await a.keyboard.press('Digit1'); await wait(a, () => BB.game.p.slot === 0);

  // orders, barrage, scoreboard
  await peek(a, () => { const p = BB.game.p; p.yaw = Math.atan2(-(0 - p.x), -(0 - p.z)); });
  await a.keyboard.press('KeyQ'); await wait(a, () => BB.game.squad.order === 2);
  await peek(a, () => { BB.game.squad.renown = 100; BB.game.p.pitch = -0.03; });
  await a.waitForSelector('#renown.ready');
  await a.keyboard.press('KeyB'); await wait(a, () => BB.game.squad.renown === 0);
  await a.keyboard.down('Tab'); await a.waitForSelector('#board tr.me'); await a.keyboard.up('Tab'); await a.waitForSelector('#board', { state: 'hidden' });
  await a.keyboard.press('KeyM'); await a.waitForSelector('#board'); await a.keyboard.press('KeyM'); await a.waitForSelector('#board', { state: 'hidden' });

  // take a banner
  await peek(a, () => { const g = BB.game; g.sim.points[1].cap = -0.9; Object.assign(g.p, { x: -84, y: 4, z: 62 }); g.p.push(); });
  await a.waitForSelector('#capture:visible');
  await wait(a, () => document.getElementById('hud').dataset.owned === '2');

  // pause freezes the world
  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => BB.game.time);
  await a.waitForTimeout(400);
  assert.equal(await peek(a, () => BB.game.time), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');

  // fall, give up, redeploy as a sapper in the ram
  await plant(a, 61, 5, 4);
  await peek(a, () => { const g = BB.game; g.me.shieldT = 0; g.me.hp = 5; g.sim.hurt(g.me, 60, g.sim.men[61], 0); });
  await a.waitForSelector('#downed:visible'); assert.match(await a.textContent('#dby'), /Struck down by/);
  await a.click('#giveup'); await screen(a, 'deploy');
  assert.match(await a.textContent('#killedby'), /Ranger/);
  await a.click('#classes2-sapper');
  await a.click('#spawnlist [data-at="11"]');
  await a.click('#go'); await screen(a, 'play');
  await wait(a, () => document.getElementById('hud').dataset.veh === 'ram');
  const rx = await peek(a, () => BB.game.p.x);
  await hold(a, 'KeyW', x => BB.game.p.x > x + 4, rx);
  await a.waitForTimeout(500); await a.keyboard.press('KeyJ'); await wait(a, () => BB.game.p.stats.shots === 1);
  await a.keyboard.press('KeyE'); await wait(a, () => document.getElementById('hud').dataset.veh === '');
  assert.equal(await hud(a, 'cls'), 'sapper');

  // victory, leaderboard, again
  await peek(a, () => { BB.game.sim.tickets[1] = 0; });
  await screen(a, 'results');
  assert.equal(await a.textContent('#rtitle'), 'Victory');
  assert.ok(+(await a.getAttribute('#results', 'data-score')) > 0);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.click('#again'); await screen(a, 'play');
  await wait(a, () => document.getElementById('hud').dataset.score === '0' && BB.game.p.cls === 2);
  await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await screen(a, 'title');
  assert.match(await a.textContent('#career'), /1 won of 1/);
  await a.context().close();
  console.log('desktop: audio, remap, movement, combat, orders, capture, pause, death, redeploy, engine, leaderboard, save OK');
  }

  // ---------------------------------------------------------------- pointer lock
  if (part('lock')) {
  const l = await open(small, { query: '?debug&q=min' });
  await start(l, '#solo');
  await wait(l, () => BB.input.locked);
  const ly = await peek(l, () => BB.game.p.yaw);
  await l.mouse.move(480, 270); await l.mouse.move(560, 270); await l.mouse.move(600, 270);
  await wait(l, y => BB.game.p.yaw !== y, ly);
  await peek(l, () => document.exitPointerLock()); await screen(l, 'paused');
  await l.context().close();
  console.log('pointer lock: look and release-to-pause OK');
  }

  // ---------------------------------------------------------------- touch, offline
  if (part('touch')) {
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
  await m.tap('#help');
  await m.waitForSelector('#dlg-help[open]');
  await touch('touchStart', [195, 600]);
  for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]);
  await touch('touchEnd');
  await wait(m, () => document.querySelector('#helpbody').scrollTop > 50);
  await m.waitForTimeout(800); // let the fling settle
  await m.tap('#dlg-help [data-close]');
  await m.tap('#classes-warden');
  await start(m, '#play', 'tap');
  await m.waitForSelector('#net:text("OFFLINE")');
  await muster(m);
  // steer with one thumb while firing with the other
  const fire = await mid('#t-fire', 1);
  await touch('touchStart', [90, 720]);
  await touch('touchMove', [90, 700]); await touch('touchMove', [90, 670]);
  await wait(m, () => BB.game.p.vx > 3);
  await touch('touchStart', [90, 670], fire);
  await wait(m, () => BB.game.p.stats.shots >= 2 && BB.input.touch.mz > 0.5);
  await touch('touchMove', [90, 770], fire);
  await wait(m, () => BB.game.p.vx < -2);
  await touch('touchEnd');
  await wait(m, () => BB.input.touch.mz === 0 && !BB.input.touch.held.size);
  // drag to look
  const my = await peek(m, () => BB.game.p.yaw);
  await touch('touchStart', [250, 400]); await touch('touchMove', [280, 400]); await touch('touchMove', [320, 400]); await touch('touchEnd');
  await wait(m, y => BB.game.p.yaw < y - 0.2, my);
  await touch('touchStart', [90, 720]); await touch('touchMove', [130, 680]); await touch('touchCancel');
  await wait(m, () => BB.input.touch.mx === 0 && !document.getElementById('stick').classList.contains('on'));
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  await m.tap('#t-reload'); await wait(m, () => BB.game.p.ammo[0].mag === 14);
  await m.tap('#t-aim'); await wait(m, () => BB.game.p.ads > 0.8); await m.tap('#t-aim'); await wait(m, () => BB.game.p.ads < 0.2);
  await m.tap('#t-gadget svg'); await wait(m, () => BB.game.sim.gads.length === 1);
  await m.waitForTimeout(500);
  await m.tap('#t-throw'); await wait(m, () => BB.game.p.stats.throws === 1);
  await m.waitForTimeout(500);
  await peek(m, () => { BB.game.me.hp = 60; BB.game.me.hurtT = BB.game.sim.t; });
  await m.tap('#t-bandage'); await wait(m, () => BB.game.me.hp >= 110);
  // one tap revives
  await plant(m, 3, 1.5);
  await peek(m, () => { Object.assign(BB.game.sim.men[3], { st: 2, hp: 0, downT: 20 }); });
  await m.tap('#t-use'); await wait(m, () => BB.game.me.rev === 1);
  await m.tap('#mapbtn'); await m.waitForSelector('#board tr.me'); await m.tap('#mapbtn'); await m.waitForSelector('#board', { state: 'hidden' });
  await m.tap('#pause svg'); await screen(m, 'paused');
  await m.tap('#settings2'); await m.tap('#o-hints');
  assert.equal(await peek(m, () => BB.hud.opts.hints), false);
  await m.tap('#dlg-settings [data-close]');
  await m.tap('#redeploy'); await screen(m, 'deploy');
  await m.tap('#classes2-ranger'); await m.tap('#go'); await screen(m, 'play');
  await wait(m, () => BB.game.p.cls === 4);
  await m.tap('#t-fire'); await wait(m, () => BB.game.p.stats.shots > 2 && BB.game.p.ammo[0].mag + BB.game.p.ammo[0].res < 31);
  await m.setViewportSize({ width: 844, height: 390 });
  await wait(m, () => BB.view.cw === 844);
  for (const id of ['#t-fire', '#t-aim', '#t-jump', '#t-gadget', '#t-throw', '#t-swap', '#t-bandage', '#t-order', '#t-crouch', '#pause', '#mapbtn']) {
    const [x, y] = await mid(id);
    assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  await peek(m, () => { BB.game.sim.tickets[0] = 0; });
  await screen(m, 'results'); assert.equal(await m.textContent('#rtitle'), 'Defeat');
  await m.tap('#again'); await screen(m, 'play');
  await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
  await m.context().close();
  console.log('touch: scroll, offline play, multi-touch, look, kit, revive, map, redeploy, landscape OK');
  }

  // ---------------------------------------------------------------- two live profiles
  if (part('live')) {
  const p1 = await open(small), p2 = await open(small);
  await p1.click('#classes-ranger'); await p2.click('#classes-warden');
  await start(p1, '#play');
  await p1.waitForSelector('#net:text("LIVE · 1 PLAYER")');
  await wait(p1, () => BB.game.live && BB.game.p.st === 1);
  await start(p2, '#play');
  for (const p of [p1, p2]) await p.waitForSelector('#net:text("LIVE · 2 PLAYERS")');
  await wait(p2, () => BB.game.live && BB.game.p.st === 1);
  await wait(p1, () => document.getElementById('hud').dataset.humans === '2');
  const i1 = await peek(p1, () => BB.game.me.i), i2 = await peek(p2, () => BB.game.me.i);
  assert.equal(await peek(p1, () => BB.game.me.squad), await peek(p2, () => BB.game.me.squad));
  await p1.waitForSelector('#squad li.human');
  const x2 = await peek(p2, () => BB.game.p.x);
  await peek(p2, () => { BB.game.p.yaw = -Math.PI / 2; });
  await hold(p2, 'KeyW', x => BB.game.p.x > x + 3, x2);
  await wait(p1, ([i, x]) => BB.game.world.men[i].x > x + 2, [i2, x2]);
  await p2.keyboard.press('KeyZ'); await wait(p1, () => BB.game.squad.order === 5);
  await p2.keyboard.press('KeyF'); await wait(p1, () => BB.game.world.gads.some(g => g.k === 1));
  // pausing frees the seat; resuming rejoins, this time on the other side
  await p2.keyboard.press('Escape'); await screen(p2, 'paused');
  assert.match(await p2.textContent('#pausenote'), /live battle/);
  await p1.waitForSelector('#net:text("LIVE · 1 PLAYER")');
  assert.equal(await peek(p2, () => BB.game.live), false);
  await peek(p2, () => { BB.prefs.side = 1; });
  await p2.click('#resume');
  await p1.waitForSelector('#net:text("LIVE · 2 PLAYERS")');
  await wait(p2, () => BB.game.live && BB.game.p.st === 1);
  const j2 = await peek(p2, () => BB.game.me.i);
  assert.notEqual(await peek(p1, () => BB.game.me.team), await peek(p2, () => BB.game.me.team));
  // meet in the open and trade blows
  const glide = (p, x, z) => peek(p, async ([x, z]) => {
    const P = BB.game.p;
    for (;;) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < 0.5) break; const k = Math.min(d, 6) / d; P.x += dx * k; P.z += dz * k; P.y = 30; P.vy = 0; await new Promise(r => setTimeout(r, 150)); }
  }, [x, z]);
  await Promise.all([glide(p1, -24, -114), glide(p2, -24, -102)]);
  for (const p of [p1, p2]) await wait(p, () => BB.game.p.grounded && !(BB.game.me.shieldT > 0));
  await wait(p1, i => Math.abs(BB.game.world.men[i].z + 102) < 1 && BB.game.world.men[i].y < 10, j2);
  await peek(p2, i => { const g = BB.game, track = g.track.bind(g); g.duel = 0; g.track = e => { if (e.type === 'hurt' && e.s === g.me.i && e.by === i) g.duel++; track(e); }; }, i1);
  for (let n = 0; n < 8 && await peek(p2, () => BB.game.p.st === 1); n++) {
    await wait(p1, () => BB.game.p.canAttack());
    await peek(p1, i => { const P = BB.game.p, o = BB.game.world.men[i], [x, y, z] = P.eyePos(); P.yaw = Math.atan2(-(o.x - x), -(o.z - z)); P.pitch = Math.atan2(o.y + 1.1 - y, Math.hypot(o.x - x, o.z - z)); }, j2);
    await p1.keyboard.down('KeyJ'); await wait(p1, () => BB.game.p.draw >= 1); await p1.keyboard.up('KeyJ');
    await p1.waitForTimeout(900);
  }
  assert.ok(await peek(p2, () => BB.game.duel > 0), 'arrows from one player wound the other');
  await wait(p2, () => BB.game.p.st !== 1);
  await wait(p1, () => +document.getElementById('hud').dataset.kills >= 1);
  await p2.context().close();
  await p1.waitForSelector('#net:text("LIVE · 1 PLAYER")');
  await p1.context().close();
  console.log('live: join, shared squad, movement, orders, gadgets, pause, rival sides, duel OK');
  }

  // ---------------------------------------------------------------- text entry on touch
  if (part('text')) {
  const t = await open(phone);
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await t.context().close();
  }

  // ---------------------------------------------------------------- capture
  if (part('capture')) {
  const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=min' });
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  await f.reload(); await wait(f, () => window.__TRAILER__);
  const shoot = () => f.evaluate(() => {
    const A = window.__TRAILER__;
    A.setup({ seed: 4, cls: 3, warm: 18, hud: true });
    A.dry(3, true); for (let i = 0; i < 20; i++) A.step(1 / 60);
    return { s: A.state(), cues: A.cues().map(c => c.name) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(one.cues.length > 0);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  }

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
