// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.INCEPTION_URL ?? 'http://localhost:8766/games/inception/';
const only = process.env.ONLY;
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.TLD?.game); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => TLD.game.time > 0.2); };
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
const warp = (p, x, y = 0) => peek(p, ([x, y]) => { TLD.game.hero.place(x, y); TLD.view.snap = true; }, [x, y]);
const stage = (p, o) => peek(p, async o => { const { stage } = await import('./js/trailer.js'); await TLD.view.load(TLD.game.contract, o.lvl || 0); stage(TLD.game, o); TLD.view.reset(); TLD.game.hero.god = true; }, o);
const fell = p => peek(p, () => { const h = TLD.game.hero; h.god = false; h.inv = 0; h.sinceDash = 9; h.st = 'move'; h.hp = 1; h.hurt(50, h.x + 1, h.y, 'Marksman'); });
// software rendering makes input timing coarse; the real windows are unit tested
const widen = p => peek(p, () => { TLD.T.kickWindowS = 1.1; });
const part = n => !only || only.split(',').includes(n);

try {
  // ---------------------------------------------------------------- desktop
  if (part('desktop')) {
    const a = await open();
    assert.equal(await peek(a, () => !!TLD.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open');
    await a.waitForSelector('#labs-feed:text("Live")');
    await a.check('#labs-publish');
    await a.click('#labs-close');
    await a.click('#contracts [data-i="1"]', { force: true });
    assert.match(await a.textContent('#brief'), /to unlock/);
    await a.click('#roles [data-i="3"]');
    assert.match(await a.textContent('#roleinfo'), /Breach/);
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    assert.equal(await peek(a, () => TLD.view.opts.shake), 0);
    await a.click('#k-dash'); await a.keyboard.press('KeyZ');
    assert.match(await a.textContent('#k-dash'), /Z/);
    await a.keyboard.press('Escape');
    await wait(a, () => !document.querySelector('dialog[open]'));

    await start(a, '#solo');
    assert.equal(await a.textContent('#rolename'), 'Point Man');
    await wait(a, () => TLD.sound.ctx?.state === 'running');
    await a.waitForSelector('#hint[data-id=move]');
    await hold(a, 'KeyD', () => TLD.game.hero.x > 6);
    await a.keyboard.press('Space'); await wait(a, () => TLD.game.hero.stats.jumps === 1);
    await a.keyboard.press('KeyZ'); await wait(a, () => TLD.game.hero.stats.dashes === 1);
    await a.mouse.click(700, 360); await wait(a, () => TLD.game.hero.stats.strikes === 1);

    // fold the first bridge
    await hold(a, 'KeyD', () => TLD.game.near?.o.type === 'seam');
    await a.waitForSelector('#prompt:has-text("Fold a bridge")');
    await wait(a, () => TLD.game.hero.b.ground && Math.abs(TLD.game.hero.b.vx) < 0.1);
    await a.keyboard.press('KeyE');
    await wait(a, () => TLD.game.W.levels[0].on(0));
    await wait(a, () => document.getElementById('score').textContent === '100');

    // fight with real keys
    await peek(a, () => { TLD.game.hero.god = true; });
    await warp(a, 52);
    for (let i = 0; i < 200 && !(await peek(a, () => TLD.game.W.stats.kills > 0)); i++) {
      const d = await peek(a, () => { const g = TLD.game, f = g.W.foes.find(f => f.k === 'agent' && f.st !== 'dead'); return f ? f.x - g.hero.x : null; });
      if (d === null) { await a.waitForTimeout(100); continue; }
      const k = d > 0 ? 'KeyD' : 'KeyA';
      await a.keyboard.down(k); await a.waitForTimeout(Math.abs(d) > 2 ? 120 : 30); await a.keyboard.up(k);
      await a.keyboard.press('KeyJ'); await a.waitForTimeout(120);
    }
    assert.ok(await peek(a, () => TLD.game.W.stats.kills > 0));
    await a.keyboard.press('KeyQ'); await wait(a, () => TLD.game.hero.cd.skill > 0);

    // the totem opens the false wall
    await warp(a, 82);
    await a.keyboard.press('KeyR'); await wait(a, () => !TLD.game.W.levels[0].on(1));

    // pause freezes the world
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await peek(a, () => TLD.game.time);
    await a.waitForTimeout(400);
    assert.equal(await peek(a, () => TLD.game.time), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // the hotel: call the van and walk up the wall
    await stage(a, { lvl: 1, x: 50, y: 0 });
    await wait(a, () => document.getElementById('hud').dataset.goal === 'roll');
    assert.equal(await hud(a, 'dil'), '3');
    assert.match(await a.textContent('#ab-call'), /Roll/);
    await a.keyboard.press('KeyF');
    await wait(a, () => TLD.game.hero.b.g === 1 && TLD.game.hero.b.ground);
    await hold(a, 'KeyD', () => TLD.game.hero.b.g === 0 && TLD.game.hero.y > 12);

    // falling names its cause, drops into Limbo and comes back
    await peek(a, () => TLD.view.load(0, 3).then(() => 0));
    await fell(a);
    assert.match(await a.textContent('#banner'), /Marksman|Limbo/);
    await wait(a, () => document.getElementById('hud').dataset.lvl === '3');
    await warp(a, 60, 2.6);
    await hold(a, 'KeyD', () => !TLD.game.inLimbo);
    assert.equal(await peek(a, () => TLD.game.hero.hp), 150);

    // the citadel, the Shade, the vault and the kick
    await stage(a, { lvl: 2, x: 30, y: 0 });
    await wait(a, () => TLD.game.callInfo?.kind === 'quake');
    await a.keyboard.press('KeyF'); await wait(a, () => !TLD.game.W.levels[2].on(0));
    await peek(a, () => { const g = TLD.game, A = g.W.levels[2].L.arena; g.W.levels[2].pending = []; g.W.foes = []; g.hero.place(A.x0 + 10, A.y); });
    await a.waitForSelector('#boss:visible');
    await peek(a, () => { const g = TLD.game, f = g.W.foes.find(f => f.k === 'shade'); g.W.damage(f, 1e5, g.me); g.W.quick = true; });
    await wait(a, () => document.getElementById('hud').dataset.goal === 'vaults');
    await peek(a, () => { TLD.game.hero.cd.totem = 0; });
    await a.waitForTimeout(1500);
    await a.keyboard.press('KeyR'); await wait(a, () => TLD.game.W.levels[2].revealed);
    await peek(a, () => { const g = TLD.game, L = g.W.levels[2].L, v = L.objs.find(o => o.truth); g.hero.place(v.x, v.y); });
    await a.waitForSelector('#prompt:has-text("Plant the idea")');
    await a.waitForTimeout(300);
    await a.click('#prompt');
    await wait(a, () => TLD.game.W.phase === 1);
    await peek(a, () => { const g = TLD.game, L = g.W.levels[2].L, k = L.objs[L.kick]; g.W.quick = false; g.hero.place(k.x - 2, k.y); });
    await a.waitForSelector('#kickui:visible');
    await widen(a); await wait(a, () => TLD.game.W.kick.at - TLD.game.W.t < 0.5);
    await a.keyboard.press('KeyE');
    await wait(a, () => TLD.game.me.kick >= 2);
    await screen(a, 'results');
    assert.equal(await a.getAttribute('#results', 'data-won'), '1');
    assert.match(await a.textContent('#runlock'), /Casimir Rook/);
    await a.click('#labs-results');
    await a.waitForSelector('#labs-rows li[data-mine=true]');
    await a.click('#labs-close');
    await a.waitForTimeout(600);
    await a.click('#next'); await screen(a, 'play');
    assert.equal(await peek(a, () => TLD.game.contract), 1);
    // running out of sedative loses
    await peek(a, () => { TLD.game.W.sedative = 0.2; });
    await screen(a, 'results');
    assert.equal(await a.textContent('#rrank'), 'F');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.getAttribute('#contracts [data-i="1"]', 'aria-checked'), 'true');
    await a.click('#totempick'); assert.match(await a.textContent('#totempick'), /Loaded Die/);
    await a.context().close();
    console.log('desktop: audio, roles, remap, movement, fold, combat, totem, pause, gravity, Limbo, quake, boss, kick, leaderboard, loss, save OK');
  }

  // ---------------------------------------------------------------- touch, offline
  if (part('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const press = async sel => { await touch('touchStart', await mid(sel)); await m.waitForTimeout(60); await touch('touchEnd'); };
    await m.tap('#help');
    await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 600]);
    for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#roles [data-i="1"]');
    await start(m, '#play', 'tap');
    await m.waitForSelector('#net:text("OFFLINE")');
    assert.ok(!(await m.isVisible('#t-call')));
    // steer with one thumb while jumping with the other
    const jump = await mid('#t-jump', 1);
    await touch('touchStart', [60, 720]);
    await touch('touchMove', [80, 720]); await touch('touchMove', [110, 720]);
    await wait(m, () => TLD.game.hero.b.vx > 3);
    await touch('touchStart', [110, 720], jump);
    await wait(m, () => TLD.game.hero.stats.jumps === 1 && TLD.input.touch.x > 0.5 && TLD.game.hero.y > 1.5);
    await touch('touchMove', [10, 720], jump);
    await wait(m, () => TLD.game.hero.b.vx < -2);
    await touch('touchEnd');
    await wait(m, () => TLD.input.touch.x === 0 && !TLD.input.touch.held.size);
    await press('#t-strike'); await wait(m, () => TLD.game.hero.stats.strikes === 1);
    await press('#t-dash'); await wait(m, () => TLD.game.hero.stats.dashes === 1);
    await press('#t-skill'); await wait(m, () => TLD.game.W.levels[0].slabs.length === 1);
    await press('#t-totem'); await wait(m, () => TLD.game.hero.cd.totem > 0);
    await touch('touchStart', [60, 720]); await touch('touchMove', [100, 700]); await touch('touchCancel');
    await wait(m, () => TLD.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await peek(m, () => visualViewport.scale), 1);
    await warp(m, 24);
    await m.waitForSelector('#t-use:visible'); await press('#t-use');
    await wait(m, () => TLD.game.W.levels[0].on(0));
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-captions');
    assert.equal(await peek(m, () => TLD.hud.opts.captions), true);
    await m.tap('#dlg-settings [data-close]');
    await m.tap('#resume'); await screen(m, 'play');
    await stage(m, { lvl: 1, x: 50, y: 0 });
    await m.waitForSelector('#t-call:visible');
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await m.setViewportSize(size);
      await wait(m, w => TLD.view.cw === w, size.width);
      for (const id of ['#t-jump', '#t-strike', '#t-dash', '#t-skill', '#t-totem', '#t-call', '#pause']) {
        const [x, y] = await mid(id);
        assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable at ${size.width}`);
      }
    }
    await press('#t-call'); await wait(m, () => TLD.game.hero.b.g === 1);
    await m.waitForSelector('#caption:visible');
    await stage(m, { lvl: 2, x: 430, phase: 2 });
    await m.waitForSelector('#t-strike:has-text("Kick")');
    await widen(m); await wait(m, () => TLD.game.W.kick.at - TLD.game.W.t < 0.5);
    await press('#t-strike'); await wait(m, () => TLD.game.me.kick >= 2);
    await screen(m, 'results');
    await m.waitForTimeout(600);
    await m.tap('#again'); await screen(m, 'play');
    await m.context().close();
    console.log('touch: scrolling, steer+jump, strike, dash, skill, totem, cancel, use, settings, landscape, roll, kick, offline OK');
  }

  // ---------------------------------------------------------------- two profiles
  if (part('live')) {
    const small = { viewport: { width: 960, height: 540 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1, '#play'); await wait(p1, () => document.getElementById('hud').dataset.online === '1');
    await stage(p1, { lvl: 1, x: 50, y: 0 }); await p1.waitForTimeout(500);
    await start(p2, '#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("LIVE · 2 DREAMERS")'); await peek(p, () => { TLD.game.hero.god = true; }); }
    assert.notEqual(await hud(p1, 'role'), await hud(p2, 'role'));
    assert.equal(await hud(p2, 'lvl'), '1');
    const other = () => TLD.game.W.crew.find(c => c.owner && c !== TLD.game.me).x;
    const x0 = await peek(p1, other);
    await hold(p2, 'KeyD', x => TLD.game.hero.x > x + 4, x0);
    await wait(p1, x => TLD.game.W.crew.find(c => c.owner && c !== TLD.game.me).x > x + 3, x0);
    await p1.waitForSelector('.tagm', { state: 'attached' });
    await p2.keyboard.press('KeyV'); await p1.waitForSelector('.toast:has-text("signals")');
    // p2 rises to hold the van; p1's call turns gravity and pays p2
    await warp(p2, 2.5); await p2.waitForTimeout(400);
    await p2.keyboard.press('KeyE');
    await wait(p2, () => document.getElementById('hud').dataset.goal === 'guard');
    await p1.keyboard.press('KeyF');
    await wait(p1, () => TLD.game.hero.b.g === 1);
    await wait(p2, () => TLD.game.W.levels[1].rooms[0] === 1 && TLD.game.me.score === 150);
    await peek(p1, () => { TLD.game.hero.hp = 40; });
    await p2.keyboard.press('KeyF');
    await wait(p1, () => TLD.game.hero.hp >= 75);
    // a fall seen from the other side
    await fell(p2);
    await p1.waitForSelector('.toast:has-text("fell into Limbo")');
    // pausing frees the seat; resuming rejoins
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /carries on/);
    await wait(p1, () => document.getElementById('hud').dataset.shared === '0' && TLD.game.W.front === 1);
    await p2.click('#resume');
    await p1.waitForSelector('#net:text("LIVE · 2 DREAMERS")');
    for (const p of [p1, p2]) await peek(p, () => { TLD.game.hero.god = true; TLD.setPilot(true); });
    for (const p of [p1, p2]) await wait(p, () => TLD.game.W.levels[1].whispers >= 1, null, 60000);
    await p2.context().close();
    await wait(p1, () => document.getElementById('hud').dataset.shared === '0' && TLD.game.W.levels[1].whispers >= 1);
    await p1.context().close();
    console.log('crew: join, roles, movement, signal, split levels, cross-level roll, assist, steady, Limbo, pause, rejoin, shared whisper OK');
  }

  // ---------------------------------------------------------------- text entry on touch
  if (part('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc');
    assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
  }

  // ---------------------------------------------------------------- picture
  if (part('gfx')) {
    const g = await open({ viewport: { width: 480, height: 270 } }, { offline: true, query: '?debug&q=medium' });
    const missing = [];
    g.on('response', r => { if (r.url().includes('/assets/') && r.status() >= 400) missing.push(r.url()); });
    assert.equal(await g.getAttribute('body', 'data-quality'), 'medium');
    // every level draws something with contrast, without GL errors
    const look = () => peek(g, () => {
      const V = TLD.view, gl = V.R.gl; V.draw(TLD.game, 0.016, 0.016); V.fade = 0; V.trans = null; V.draw(TLD.game, 0.016, 0.016);
      const w = V.R.ow, h = V.R.oh, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let s = 0, s2 = 0, n = 0; for (let i = 0; i < px.length; i += 64) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; s += l; s2 += l * l; n++; }
      return { mean: s / n, sd: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), err: gl.getError(), figs: V.figs.size };
    });
    await start(g, '#solo');
    for (const o of [{ lvl: 0, x: 60 }, { lvl: 1, x: 12 }, { lvl: 2, x: 20 }, { lvl: 3 }]) {
      await stage(g, o);
      await wait(g, l => document.getElementById('hud').dataset.scene === String(l), o.lvl);
      const r = await look();
      assert.ok(r.err === 0 && r.mean > 12 && r.mean < 240 && r.sd > 8 && r.figs > 0, `level ${o.lvl}: ${JSON.stringify(r)}`);
    }
    // switching quality mid-run keeps the run
    await g.keyboard.press('Escape'); await screen(g, 'paused');
    const t0 = await peek(g, () => TLD.game.time);
    await g.click('#settings2');
    for (const q of ['high', 'low']) {
      await g.selectOption('#o-quality', q);
      assert.equal(await g.getAttribute('body', 'data-quality'), q);
      await wait(g, () => !!TLD.view.S, null, 60000);
      const r = await look(); assert.ok(r.err === 0 && r.sd > 8, `${q}: ${JSON.stringify(r)}`);
    }
    await g.click('#dlg-settings [data-close]'); await g.click('#resume');
    await wait(g, t => TLD.game.time > t, t0);
    assert.equal(await peek(g, () => document.querySelectorAll('canvas#scene').length), 1);
    await g.keyboard.press('Escape'); await g.click('#help2');
    await g.click('#licences summary');
    await g.waitForSelector('#licences pre:has-text("Microsoft")');
    assert.deepEqual(missing, []);
    await g.context().close();
    console.log('gfx: four levels drawn, live quality switch, credits OK');
  }

  // ---------------------------------------------------------------- capture
  if (part('capture')) {
    const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=min' });
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(() => {
      const A = window.__TRAILER__;
      A.setup({ lvl: 1, x: 74, seed: 4, skip: 1 });
      for (let i = 0; i < 90; i++) A.step(1 / 60);
      return { s: A.state(), cues: A.cues().map(c => c.name), drawn: !!A.view.S && A.view.figs.size > 0 };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0 && one.drawn);
    assert.deepEqual(one, two);
    assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
