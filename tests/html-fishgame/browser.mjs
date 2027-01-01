// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FISHGAME_URL ?? 'http://localhost:8766/games/html-fishgame/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1024, height: 576 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.FISH?.game); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const line = (p, st) => wait(p, st => FISH.game.line.st === st, st);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => FISH.game.t > 0.2); };
const warp = (p, x, z, yaw = 0) => peek(p, ([x, z, yaw]) => { const g = FISH.game; g.cutLine(true); Object.assign(g.p, { x, z, y: FISH.I.ground(x, z), yaw, pitch: 0, vx: 0, vz: 0 }); }, [x, z, yaw]);
const toShop = p => peek(p, () => { const [x, z] = FISH.I.shopPt(0, 3.4), g = FISH.game; g.cutLine(true); Object.assign(g.p, { x, z, y: FISH.I.ground(x, z) }); });
const aimAt = p => peek(p, () => { const g = FISH.game, f = g.hittable()[0]; if (!f) return false; g.p.yaw = Math.atan2(f.x - g.p.x, f.z - g.p.z); g.p.pitch = Math.atan2(f.y + f.h * 0.5 - g.eye, Math.hypot(f.x - g.p.x, f.z - g.p.z)); return true; });
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
const pause = async p => { await p.keyboard.press('Escape'); await screen(p, 'paused'); await p.waitForTimeout(350); };
const part = n => !only || only.split(',').includes(n);

try {
  if (part('desktop')) {
    const a = await open();
    assert.equal(await a.title(), 'html_fishgame');
    assert.equal(await peek(a, () => !!FISH.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); assert.equal(await peek(a, () => FISH.view.opts.shake), 0);
    await a.click('#k-dash'); await a.keyboard.press('KeyT'); assert.match(await a.textContent('#k-dash'), /T/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await start(a, '#solo');
    await wait(a, () => FISH.sound.ctx?.state === 'running');
    await a.waitForSelector('#hinttext:text("cast")');
    await peek(a, () => { FISH.game.o.quick = true; });

    // walk, look, dodge
    await warp(a, 0, 18);
    await hold(a, 'KeyW', () => FISH.game.p.z > 19.5);
    await hold(a, 'ArrowLeft', () => FISH.game.p.yaw > 0.3);
    await a.keyboard.press('KeyT'); await wait(a, () => FISH.game.stats.dodges === 1);
    await a.keyboard.press('Space'); await wait(a, () => !FISH.game.p.ground);

    // first catch with the mouse: hold, release, hook, reel
    await warp(a, 0, 20.5);
    await wait(a, () => !!document.pointerLockElement);
    const y0 = await peek(a, () => FISH.game.p.yaw);
    await a.mouse.move(500, 300); await a.mouse.move(480, 300);
    await wait(a, y => FISH.game.p.yaw !== y, y0);
    await warp(a, 0, 20.5);
    await a.mouse.down(); await wait(a, () => FISH.game.line.charge > 0.5);
    await a.waitForSelector('#castbox:visible');
    await a.mouse.up(); await line(a, 'bite');
    await a.mouse.down(); await line(a, 'reel');
    await a.waitForSelector('#reelbox:visible');
    await wait(a, () => FISH.game.line.st !== 'reel'); await a.mouse.up();
    await a.waitForSelector('#catchcard:visible');
    assert.match(await a.textContent('#cname'), /Sardine/);
    await wait(a, () => +document.getElementById('coins').textContent > 0);

    // second catch fights back
    await peek(a, () => { FISH.game.o.god = true; });
    await a.keyboard.press('KeyJ'); await line(a, 'bite');
    await a.keyboard.down('KeyJ'); await line(a, 'reel');
    await wait(a, () => FISH.game.line.st !== 'reel'); await a.keyboard.up('KeyJ');
    await wait(a, () => document.getElementById('hud').dataset.held === 'gun');
    await a.waitForSelector('#bname:text("Fight!")', { state: 'attached' });
    for (let i = 0; i < 150 && (await hud(a, 'kills')) === '0'; i++) { await aimAt(a); await a.mouse.down(); await a.mouse.up(); await a.waitForTimeout(220); }
    assert.equal(await hud(a, 'kills'), '1');
    await wait(a, () => FISH.game.p.held === 'rod');

    // pause freezes the world
    await pause(a);
    const frozen = await peek(a, () => FISH.game.t); await a.waitForTimeout(400); assert.equal(await peek(a, () => FISH.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // shop
    await peek(a, () => FISH.game.earn(400));
    await toShop(a); await a.waitForSelector('#prompt:visible');
    await a.keyboard.press('KeyE'); await screen(a, 'shop');
    await wait(a, () => !document.pointerLockElement);
    await a.click('#tab-tackle'); await a.click('#buy-cast');
    assert.equal(await peek(a, () => FISH.game.lv('cast')), 1);
    assert.match(await a.textContent('#maesays'), /Coral Reef/);
    await a.click('#tab-angler'); await a.click('#buy-health'); assert.equal(await peek(a, () => FISH.game.st.maxHp), 125);
    await a.click('#tab-guns'); await a.click('#buy-smg'); assert.equal(await peek(a, () => FISH.game.p.gun), 1);
    await a.click('#buy-minigun'); assert.equal(await peek(a, () => FISH.game.owns(4)), false);
    await a.click('#tab-lures'); await a.click('#buy-lure1', { force: true }); assert.match(await a.textContent('#maesays'), /more in Shallows/);
    await a.click('#asktip');
    await a.click('#shopdone'); await screen(a, 'play');
    await a.keyboard.press('Digit3'); await wait(a, () => FISH.game.p.held === 'gun');
    await hold(a, 'KeyJ', () => FISH.game.p.ammo[1] < 30);
    await a.keyboard.press('KeyR'); await wait(a, () => FISH.game.p.ammo[1] === 36);

    // log and map
    await a.keyboard.press('Tab'); await screen(a, 'log');
    assert.equal(await a.locator('.entry:not(.unknown)').count(), 2);
    await a.click('#tab-map'); await a.waitForSelector('#mapc'); await a.click('#tab-stats');
    await a.click('#logclose'); await screen(a, 'play');

    // going down names the culprit
    await peek(a, () => { for (const n of FISH.npcs) n.remove(); FISH.game.knockDown('Petty Puffer'); });
    await a.waitForSelector('#downtext:text("Petty Puffer")');
    await wait(a, () => !FISH.game.p.down && FISH.game.p.hp === 125);

    await pause(a); await a.click('#quit'); await screen(a, 'results');
    assert.ok(+(await a.getAttribute('#results', 'data-score')) > 400);
    await a.click('#labs-results'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.waitForTimeout(700); await a.click('#again'); await screen(a, 'play');
    assert.ok(await peek(a, () => FISH.game.stats.score === 0 && FISH.game.owns(1)));
    await pause(a); await a.click('#quit'); await screen(a, 'results');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Keep fishing');
    assert.match(await a.textContent('#record'), /2\/26 species/);
    await a.context().close();
    console.log('desktop: audio, remap, move, cast, reel, fight, pause, shop, log, down, leaderboard, save OK');
  }

  if (part('ending')) {
    const e = await open();
    await start(e, '#solo');
    await peek(e, () => { const g = FISH.game; g.o.god = true; g.save.k = 7; g.save.g = 31; g.equip(4); const f = g.spawnFoe('boss', 0, 14, { hpK: 0.05 }); f.yaw = 0; });
    await e.waitForSelector('#boss:visible'); assert.match(await e.textContent('#bossname'), /Chompers/);
    await peek(e, () => FISH.setPilot({ shop: false }));
    await wait(e, () => FISH.screen === 'results', null, 60000);
    assert.equal(await e.getAttribute('#results', 'data-won'), '1');
    await e.waitForTimeout(700); await e.click('#again'); await screen(e, 'play');
    assert.equal(await peek(e, () => FISH.game.save.b), 1);
    await e.context().close();
    console.log('ending: boss bar, victory, carry on OK');
  }

  if (part('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 600]); for (let y = 590; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await start(m, '#play', 'tap');
    await m.waitForSelector('#net:text("Offline")');
    await peek(m, () => { Object.assign(FISH.game.o, { quick: true, god: true }); });
    await warp(m, 0, 18);

    // steer with one thumb and look with the other
    await touch('touchStart', [80, 700]); await touch('touchMove', [80, 680]); await touch('touchMove', [80, 650]);
    await wait(m, () => FISH.game.p.vz > 3);
    await touch('touchStart', [80, 650], [250, 450, 1]);
    for (let x = 260; x <= 320; x += 15) await touch('touchMove', [80, 650], [x, 450, 1]);
    await wait(m, () => FISH.game.p.yaw < -0.2 && FISH.input.stick[1] > 0.5);
    await touch('touchEnd');
    await wait(m, () => FISH.input.stick[1] === 0 && !FISH.input.ptr.size);

    // cast, hook and reel by thumb
    await warp(m, 0, 20.5);
    const fire = await mid('#t-fire');
    await touch('touchStart', fire); await wait(m, () => FISH.game.line.charge > 0.4); await touch('touchEnd');
    await line(m, 'bite'); await m.waitForSelector('#t-fire[data-mode=bite]');
    await touch('touchStart', fire); await line(m, 'reel');
    await wait(m, () => FISH.game.line.st !== 'reel'); await touch('touchEnd');
    await wait(m, () => FISH.game.stats.catches === 1);

    // steer and fire together
    await m.tap('#t-swap svg'); await wait(m, () => FISH.game.p.held === 'gun');
    await m.waitForSelector('#t-fire[data-mode=gun]');
    await touch('touchStart', [80, 700]); await touch('touchMove', [120, 700]);
    await touch('touchStart', [120, 700], fire);
    await wait(m, () => FISH.game.stats.shots >= 2 && FISH.input.stick[0] > 0.3);
    await touch('touchEnd'); await wait(m, () => !FISH.input.isDown('fire'));
    await m.tap('#t-reload'); await wait(m, () => FISH.game.p.ammo[0] === 12);
    await m.tap('#t-dash'); await wait(m, () => FISH.game.stats.dodges === 1);
    await touch('touchStart', [80, 700]); await touch('touchMove', [120, 680]); await touch('touchCancel');
    await wait(m, () => FISH.input.stick[0] === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await peek(m, () => visualViewport.scale), 1);

    await peek(m, () => FISH.game.earn(200));
    await toShop(m); await m.tap('#prompt'); await screen(m, 'shop');
    await m.tap('#tab-tackle'); await m.tap('#buy-bait'); assert.equal(await peek(m, () => FISH.game.lv('bait')), 1);
    await m.tap('#shopclose'); await screen(m, 'play');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-locals'); assert.equal(await peek(m, () => FISH.game.allies.size), 0);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');

    const reachable = async tag => {
      await peek(m, () => { const g = FISH.game; g.save.g = 7; g.p.frenzy = 100; g.press('gun'); });
      await m.waitForSelector('#t-frenzy:visible');
      for (const id of ['#t-fire', '#t-jump', '#t-dash', '#t-reload', '#t-swap', '#t-aim', '#t-next', '#t-frenzy', '#pause', '#logbtn']) {
        const [x, y] = await mid(id);
        assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in ${tag}`);
      }
    };
    await reachable('portrait');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => FISH.view.w === 844);
    await reachable('landscape');
    await m.tap('#t-frenzy'); await wait(m, () => FISH.game.p.frenzyT > 0);
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'results');
    await m.waitForTimeout(700); await m.tap('#again'); await screen(m, 'play');
    await m.context().close();
    console.log('touch: scrolling, steer+look, cast, reel, steer+fire, cancel, shop, settings, landscape, offline OK');

    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
  }

  if (part('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1, '#play'); await wait(p1, () => document.getElementById('hud').dataset.online === '1');
    assert.equal(await hud(p1, 'allies'), '2', 'locals keep company');
    await warp(p1, -2, 19);
    await start(p2, '#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 anglers")'); await peek(p, () => { Object.assign(FISH.game.o, { god: true, quick: true, holdFire: true }); }); }
    assert.equal(await peek(p1, () => FISH.npcs.length), 0);
    await warp(p2, 2, 16);
    await wait(p1, () => Math.abs([...FISH.game.allies.values()][0].z - 16) < 0.5);
    await hold(p2, 'KeyW', () => FISH.game.p.z > 19);
    await wait(p1, () => [...FISH.game.allies.values()][0].z > 18.5);
    await peek(p1, () => { const g = FISH.game, f = g.ev.bind(g); window.seen = {}; g.ev = (t, o) => { window.seen[t] = (window.seen[t] || 0) + 1; return f(t, o); }; });
    await p2.keyboard.press('KeyG'); await wait(p1, () => window.seen.emote);
    // p2 lands a fighter; p1 sees it fly out and helps knock it out
    await peek(p2, () => { FISH.game.force = [{ id: 'snapper', hostile: true }]; FISH.setPilot({ shop: false, hold: true, still: true, noDodge: true, home: { x: 2, z: 20 } }); });
    await wait(p1, () => window.seen.allyYank);
    await wait(p1, () => FISH.game.fish.some(f => f.remote && f.st !== 'rise'));
    await peek(p2, () => { const f = FISH.game.foes()[0]; FISH.game.damage(f, f.maxHp * 0.4, { by: 'me' }); });
    await wait(p1, () => FISH.game.fish.some(f => f.remote && f.hp < f.maxHp * 0.7));
    await p1.keyboard.press('KeyQ'); await p1.keyboard.down('KeyJ');
    for (let i = 0; i < 200 && !(await peek(p1, () => FISH.game.stats.helps)); i++) { await aimAt(p1); await p1.waitForTimeout(100); }
    await p1.keyboard.up('KeyJ');
    assert.equal(await peek(p1, () => FISH.game.stats.helps), 1);
    await wait(p2, () => FISH.game.stats.kills === 1 && FISH.game.live.w.tide >= 1);
    await peek(p2, () => FISH.setPilot(null));
    // p2 goes down and p1 helps them up
    await peek(p2, () => FISH.game.knockDown('test'));
    await wait(p1, () => [...FISH.game.allies.values()][0].down);
    await peek(p1, () => { const o = [...FISH.game.allies.values()][0]; Object.assign(FISH.game.p, { x: o.x + 1, z: o.z }); });
    await wait(p2, () => !FISH.game.p.down);
    await wait(p1, () => FISH.game.stats.revives === 1);
    // the shared tide wakes King Krab
    for (let i = 0; i < 12 && !(await peek(p1, () => !!FISH.game.raid)); i++) { await peek(p1, () => { FISH.link.a += 3; }); await peek(p2, () => { FISH.link.a += 3; }); await p1.waitForTimeout(400); }
    for (const p of [p1, p2]) await wait(p, () => document.getElementById('hud').dataset.boss === 'raid');
    for (let i = 0; i < 100 && (await peek(p1, () => !!FISH.game.raid)); i++) { for (const p of [p1, p2]) await peek(p, () => { const g = FISH.game; if (g.raid) g.damage(g.raid, g.power * 3, { by: 'me' }); }); await p1.waitForTimeout(200); }
    for (const p of [p1, p2]) await wait(p, () => FISH.game.stats.raids === 1);
    // pausing frees the seat; resuming rejoins
    await pause(p2); assert.match(await p2.textContent('#pausenote'), /keep fishing/);
    await wait(p1, () => document.getElementById('hud').dataset.shared === '0' && FISH.npcs.length === 2);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 anglers")');
    await p2.context().close();
    await wait(p1, () => document.getElementById('hud').dataset.shared === '0');
    await p1.context().close();
    console.log('live: join, movement, emote, shared catch and fight, revive, King Krab, pause and rejoin OK');
  }

  if (part('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(() => {
      const A = window.__TRAILER__;
      A.setup({ seed: 4, gun: 2, hud: true, npcs: [{}], warm: 0.2, prep: g => g.spawnFoe('tuna', 0, 25, { now: true }) });
      A.dry(() => { for (let i = 0; i < 90; i++) A.step(1 / 60); }); A.step();
      return { s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
