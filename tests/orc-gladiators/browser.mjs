// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ORC_URL ?? 'http://localhost:8766/games/orc-gladiators/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.OG?.game); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const is = (p, k, v, timeout) => wait(p, ([k, v]) => document.getElementById('hud').dataset[k] === String(v), [k, v], timeout).catch(e => { throw new Error(`${k}=${v}: ${e.message}`); });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout }).catch(async e => {
  const st = await p.evaluate(() => ({ ...document.getElementById('hud').dataset, screen: document.body.dataset.screen, err: document.getElementById('error').textContent, link: window.OG?.link?.status })).catch(() => ({}));
  throw new Error(`${e.message} waiting for ${fn} ${JSON.stringify(st)} ${errors.join('; ')}`);
});
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => OG.game.time > 0.2); };
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
// A sturdy, passive foe in front of the player, with the rest of the wave held back.
const dummy = (p, d = 2.5, type = 'footman') => peek(p, ([d, type]) => {
  const g = OG.game, s = g.sim, h = g.me;
  for (const o of s.heroes) if (o !== h) s.remove(o);
  s.party = 1; if (s.phase === 'prep') s.startWave();
  s.spawnT = 1e9; for (const f of s.foes) s.remove(f);
  h.x = 0; h.z = 5; h.face = Math.PI; OG.view.cam.yaw = Math.PI; OG.view.cam.snap = true;
  const f = s.addMob(type, 0, 5 - d - 0.7); f.maxHp = f.hp = 50000; f.lock = 1e9; f.face = 0;
  return f.id;
}, [d, type]);
const clearWave = p => peek(p, () => { const s = OG.game.sim; s.queue = []; for (const f of s.foes) s.kill(f, OG.game.me); });
const wipe = p => peek(p, () => { const s = OG.game.sim; if (s.phase === 'prep') s.startWave(); for (const h of s.heroes) { h.lastHurt = 'Pit Wolf'; s.kill(h, null); } });
const onScreen = (p, id) => peek(p, id => { const e = OG.view.ents.get(id), o = {}; OG.view.project(e.x, e.a.height * 0.5, e.z, o); return [o.x, o.y]; }, id);
const part = n => !only || only.split(',').includes(n);

try {
  if (part('desk')) {
    const a = await open();
    assert.equal(await peek(a, () => !!OG.sound.ctx), false, 'no audio before a gesture');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    assert.equal(await peek(a, () => OG.view.opts.shake), 0);
    await a.click('#k-a8'); await a.keyboard.press('KeyH');
    assert.equal(await a.textContent('#k-a8'), 'H');
    await a.keyboard.press('Escape');
    await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#cls-bow'); assert.match(await a.textContent('#classinfo h2'), /Warbow/);
    await a.click('#cls-axe');
    await start(a, '#solo');
    await wait(a, () => OG.sound.ctx?.state === 'running' && !!OG.sound.buf.sfx);
    assert.equal(await hud(a, 'party'), '3');
    assert.equal(await a.textContent('#slot8 kbd'), 'H');
    await peek(a, () => { OG.game.sim.phaseT = 99; });

    // move, jump, steer with the mouse
    await hold(a, 'KeyW', () => OG.game.me.z < 9);
    await a.keyboard.press('Space'); await wait(a, () => OG.game.stats.jumps === 1);
    const yaw = await peek(a, () => OG.view.cam.yaw);
    await a.mouse.move(640, 400); await a.mouse.down({ button: 'right' }); await a.mouse.move(700, 400, { steps: 5 }); await a.mouse.move(760, 400, { steps: 5 });
    await wait(a, y => Math.abs(OG.view.cam.yaw - y) > 0.3 && Math.abs(Math.sin(OG.game.me.face - OG.view.cam.yaw)) < 0.05, yaw);
    await a.mouse.up({ button: 'right' });
    await a.mouse.wheel(0, 300); await wait(a, () => OG.view.cam.want > OG.T.camDistM);

    // a refusal is answered
    await a.keyboard.press('Digit1'); await a.waitForSelector('#error:text("No target")');

    await a.click('#ready'); await is(a, 'phase', 'fight');
    const id = await dummy(a);
    await wait(a, id => OG.view.ents.has(id), id); await a.waitForTimeout(300);
    const [x, y] = await onScreen(a, id);
    await a.mouse.click(x, y); await is(a, 'target', id);
    assert.equal(await a.textContent('#tf-name'), 'Gaol Footman');
    await a.keyboard.press('Digit1');
    await wait(a, id => OG.game.sim.unit(id).hp < 50000 && OG.game.me.res > 0, id);
    await a.waitForSelector('.fct');
    await wait(a, () => OG.game.me.gcd <= 0);
    await peek(a, () => { OG.game.me.res = 100; OG.game.sim.gainXp(100); });
    await a.click('#slot2'); await wait(a, () => OG.game.stats.casts === 2);
    // interrupt
    await peek(a, id => { const f = OG.game.sim.unit(id); f.cast = { id: 'mendfoe', t: 0, dur: 30, tid: id, kick: true }; }, id);
    await a.waitForSelector('#tf-cast.kick');
    await a.keyboard.press('KeyQ'); await wait(a, () => OG.game.sim.stats.interrupts === 1);
    await peek(a, () => { OG.game.me.hp = 500; });
    await a.keyboard.press('KeyH'); await wait(a, () => OG.game.me.hp > 900);
    await a.keyboard.press('ShiftLeft'); await wait(a, () => OG.game.stats.rolls === 1);
    await a.keyboard.press('Escape'); await is(a, 'target', 0);
    await a.keyboard.press('Tab'); await is(a, 'target', id);

    // pause freezes the world
    await a.click('#pause'); await screen(a, 'paused');
    const frozen = await peek(a, () => OG.game.sim.t); await a.waitForTimeout(400);
    assert.equal(await peek(a, () => OG.game.sim.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // spoils, trade, talents
    await clearWave(a); await is(a, 'wave', 1);
    await a.waitForSelector('#card0'); await a.waitForTimeout(500);
    await peek(a, () => { OG.game.me.offer = [0, 1, 2]; OG.game.me.gold = 600; OG.game.sim.phaseT = 99; OG.game.sim.gainXp(400); });
    await a.waitForSelector('#card0:has-text("Might")'); await a.waitForTimeout(500);
    await a.click('#card0'); await is(a, 'boons', 1);
    await a.click('#openshop');
    await a.click('[data-do="buy:weapon:0"]'); await is(a, 'weapon', 1);
    await a.click('[data-do="buy:trinket:2"]'); await wait(a, () => OG.game.me.trinkets.length === 1);
    await a.click('[data-do="sell:2"]'); await wait(a, () => OG.game.me.trinkets.length === 0);
    await a.click('#tab-talents'); await a.click('[data-do="learn:0:1"]'); await wait(a, () => OG.game.me.talents[0] === 1);
    await a.click('#tab-char'); await a.waitForSelector('#panelbody .stats');
    await a.keyboard.press('Escape'); await a.waitForSelector('#panel', { state: 'hidden' });

    // the run survives a reload
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#contsub'), /Ravager · wave 2/);
    await a.click('#labs-open');
    await a.waitForSelector('#labs-feed:text("Live")');
    await a.check('#labs-publish');
    await a.click('#labs-close');
    await start(a, '#continue'); await is(a, 'wave', 1); await is(a, 'weapon', 1);

    await wipe(a); await screen(a, 'results');
    assert.match(await a.textContent('#rwhy'), /Pit Wolf/);
    assert.ok(+(await a.getAttribute('#results', 'data-score')) > 0);
    await a.click('#labs-results');
    await a.waitForSelector('#labs-rows li[data-mine=true]');
    await a.click('#labs-close');
    await a.waitForTimeout(500);
    await a.click('#again'); await screen(a, 'play'); await is(a, 'wave', 0); await is(a, 'score', 0);
    await a.context().close();
    console.log('desktop: audio, remap, movement, mouse look, targeting, combat, interrupt, pause, spoils, trade, talents, save, leaderboard OK');
  }

  if (part('end')) {
    const e = await open();
    await peek(e, () => OG.start('solo', { wave: 11 })); await screen(e, 'play');
    await e.keyboard.press('KeyF');
    await e.waitForSelector('#boss:visible');
    assert.match(await e.textContent('#boss-name'), /Malrec/);
    await peek(e, () => { const s = OG.game.sim, b = s.unit(s.boss); b.hp = 10; s.damage(OG.game.me, b, 100); });
    await wait(e, () => { const s = OG.game.sim; return s.unit(s.boss).stood; });
    await peek(e, () => { const s = OG.game.sim, b = s.unit(s.boss); b.buffs = []; s.damage(OG.game.me, b, 1e7); });
    await screen(e, 'results');
    assert.equal(await e.getAttribute('#results', 'data-won'), '1');
    await e.waitForTimeout(500); await e.click('#home'); await screen(e, 'title');
    assert.match(await e.textContent('#record'), /Freed 1/);
    assert.equal(await e.locator('#starts button').count(), 4);
    await e.context().close();
    console.log('ending: boss bar, last stand, victory, unlocks OK');
  }

  if (part('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]);
    for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#cls-fang');
    await start(m, '#play', 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'OFFLINE');
    assert.equal(await hud(m, 'cls'), 'fang');
    const id = await dummy(m, 12);
    // run with one thumb, evade with the other
    const roll = await mid('#slot7', 1);
    await touch('touchStart', [90, 600]);
    await touch('touchMove', [110, 600]); await touch('touchMove', [140, 600]);
    await wait(m, () => OG.game.me.moving && OG.game.me.x > 0.5);
    await touch('touchStart', [140, 600], roll);
    await wait(m, () => OG.game.stats.rolls === 1 && OG.input.stick.x > 0.5);
    await touch('touchMove', [40, 600], roll);
    await wait(m, () => OG.game.vx < -2);
    await touch('touchEnd');
    await wait(m, () => OG.input.stick.id === null && !OG.game.me.moving);
    await touch('touchStart', [90, 600]); await touch('touchMove', [130, 560]); await touch('touchCancel');
    await wait(m, () => OG.input.stick.id === null);
    // look around
    const yaw = await peek(m, () => OG.view.cam.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 220; x -= 10) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(OG.view.cam.yaw - y) > 0.2, yaw);
    assert.equal(await peek(m, () => visualViewport.scale), 1);
    await m.tap('#t-jump'); await wait(m, () => OG.game.stats.jumps === 1);
    await m.tap('#t-tab'); await is(m, 'target', id);
    await m.tap('#slot1'); await wait(m, id => OG.game.sim.unit(id) && Math.hypot(OG.game.me.x - OG.game.sim.unit(id).x, OG.game.me.z - OG.game.sim.unit(id).z) < 4, id);
    await m.tap('#slot0'); await wait(m, id => OG.game.sim.unit(id).hp < 50000, id);
    await clearWave(m); await m.waitForSelector('#card2'); await m.waitForTimeout(500);
    await peek(m, () => { OG.game.sim.phaseT = 99; });
    await m.tap('#card2'); await m.tap('#openshop');
    await m.tap('[data-do="buy:scroll:2"]'); await wait(m, () => OG.game.me.scrolls[2] === 1);
    await m.tap('#panelclose');
    await m.tap('#pause'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-numbers');
    assert.equal(await peek(m, () => OG.hud.opts.numbers), false);
    await m.tap('#dlg-settings [data-close]');
    await m.tap('#resume'); await screen(m, 'play');
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await m.setViewportSize(size); await wait(m, w => OG.stage.w === w, size.width); await m.waitForTimeout(300);
      for (const sel of ['#slot0', '#slot4', '#slot9', '#t-tab', '#t-jump', '#pause', '#b-shop', '#ready', '#openshop']) {
        const b = await m.locator(sel).boundingBox();
        assert.ok(await peek(m, ([s, x, y]) => document.querySelector(s).contains(document.elementFromPoint(x, y)), [sel, b.x + b.width / 2, b.y + b.height / 2]), `${sel} reachable at ${size.width}`);
      }
    }
    await m.tap('#ready'); await is(m, 'phase', 'fight');
    await wipe(m); await screen(m, 'results'); await m.waitForTimeout(500);
    await m.tap('#again'); await screen(m, 'play');
    await m.context().close();
    console.log('touch: scrolling, run+evade, cancel, look, target, spoils, trade, settings, landscape, offline OK');
  }

  if (part('live')) {
    const small = { viewport: { width: 960, height: 540 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#cls-bow'); await p2.click('#cls-axe');
    await start(p1, '#play'); await p1.waitForSelector('#net:text("LIVE")');
    await start(p2, '#play');
    for (const p of [p1, p2]) { await is(p, 'shared', 1); await is(p, 'humans', 2); await is(p, 'party', 3); }
    const other = () => { const o = OG.game.sim.heroes.find(h => !h.bot && h !== OG.game.me); return o; };
    const id2 = await peek(p2, () => OG.game.me.id);
    assert.equal((await peek(p1, other)).id, id2);
    const z0 = await peek(p2, () => OG.game.me.z);
    await hold(p2, 'KeyW', z => OG.game.me.z < z - 3, z0);
    await wait(p1, ([id, z]) => OG.game.sim.unit(id).z < z - 2, [id2, z0]);
    await peek(p1, () => { const v = OG.view, f = v.handle.bind(v); window.seen = []; v.handle = ev => { for (const e of ev) window.seen.push(e.e + ':' + (e.s || 0)); f(ev); }; });
    await p2.keyboard.press('KeyG'); await wait(p1, id => seen.includes('emote:' + id), id2);
    await p1.click('#ready'); await p1.waitForSelector('#preptext:text("1/2 ready")');
    await p2.click('#ready');
    for (const p of [p1, p2]) await is(p, 'phase', 'fight');
    for (const p of [p1, p2]) await wait(p, () => OG.game.sim.foes.length > 0);
    // both strike, and each sees the other's damage on the shared foes
    const id1 = await peek(p1, () => OG.game.me.id);
    for (let i = 0; i < 40; i++) {
      await p1.keyboard.press('Digit1'); await p2.keyboard.press(i % 4 ? 'Digit1' : 'Digit2');
      if (await peek(p2, () => !OG.game.me.target)) await p2.keyboard.press('Tab');
      await p1.waitForTimeout(400);
      if (await peek(p1, ([a, b]) => OG.game.sim.unit(a).meter.dmg > 0 && OG.game.sim.unit(b).meter.dmg > 0, [id1, id2])) break;
    }
    await wait(p2, id => OG.game.sim.unit(id).meter.dmg > 0 && OG.game.me.meter.dmg > 0, id1);
    await wait(p1, id => seen.includes('act:' + id), id2);
    // the menu does not stop a shared fight
    await p2.click('#pause'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /goes on without you/);
    await p2.click('#resume'); await screen(p2, 'play');
    for (const p of [p1, p2]) await peek(p, () => { window.auto = setInterval(() => { const g = OG.game; g.autoChase = true; if (!g.target) g.tab(g.me.face); if (!g.sim.check(g.me, 1, g.me.target) && g.me.cls === 0) g.use(1); if (g.me.gcd <= 0) g.use(0); }, 300); });
    for (const p of [p1, p2]) await is(p, 'wave', 1, 120000);
    for (const p of [p1, p2]) { await peek(p, () => clearInterval(window.auto)); await p.waitForSelector('#card0'); }
    await p1.waitForTimeout(500);
    await peek(p1, () => OG.game.choose(0));
    await wait(p1, () => !OG.game.me.offer && !OG.game.me.chose);
    await p1.click('#openshop'); await p1.click('[data-do="buy:weapon:0"]'); await is(p1, 'weapon', 1);
    await wait(p2, id => OG.game.sim.unit(id).weapon === 1, id1);
    // leaving hands the run back
    await p2.click('#pause'); await p2.click('#quit'); await screen(p2, 'title');
    await is(p1, 'shared', 0); await is(p1, 'wave', 1); await is(p1, 'weapon', 1); await is(p1, 'party', 3);
    await p1.context().close(); await p2.context().close();
    console.log('live: join, movement, emote, ready check, shared fight, clear, spoils, trade, fall back OK');
  }

  if (part('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc');
    assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
  }

  if (part('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(() => {
      const A = window.__TRAILER__;
      A.setup({ wave: 3, seed: 4, skip: 6 });
      for (let i = 0; i < 60; i++) A.step(1 / 30, 1, i === 59);
      return { s: A.state(), cues: A.cues().map(c => c.name + c.t) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0);
    assert.deepEqual(one, two);
    assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
    await f.context().close();
  }

  if (part('hdr')) {
    // Invalid pixels in the HDR buffer show up as black specks or spread through bloom.
    const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=high' });
    await wait(f, () => window.__TRAILER__);
    const r = await f.evaluate(() => {
      const A = window.__TRAILER__, S = A.stage, rt = S.post.main;
      if (rt.texture.type !== A.THREE.HalfFloatType) return null;
      A.setup({ wave: 8, seed: 3, prep: g => {
        const s = g.sim; s.spawnT = 1e9;
        ['colossus', 'grukk', 'warden', 'brood', 'alpha', 'wolf'].forEach((t, i) => { const m = s.addMob(t, (i - 2.5) * 3, -6 - (i % 2) * 3); m.lock = 1e9; m.face = 0; });
        s.heroes.forEach((h, i) => { h.x = (i - 1.5) * 2.5; h.z = 2; h.puppet = true; h.face = 0; });
      }, cam: () => { S.camera.position.set(0, 3, 11); S.camera.lookAt(0, 2.5, -4); S.focus.set(0, 0, -2); } });
      const px = new Uint16Array(rt.width * rt.height * 4);
      let bad = 0, lit = 0;
      for (let k = 0; k < 3; k++) {
        A.dry(0.4); A.step(1 / 30, 1, true);
        S.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
        for (let i = 0; i < px.length; i++) { if ((i & 3) === 3) continue; if ((px[i] & 0x7c00) === 0x7c00) bad++; else if (px[i] > 0x2000) lit++; }
      }
      return { bad, lit };
    });
    if (r) { assert.equal(r.bad, 0, 'invalid HDR pixels'); assert.ok(r.lit > 10000, 'frame is lit'); }
    console.log('hdr: finite pixels on High OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
