// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.XWING_URL ?? 'http://localhost:8766/games/xwing/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.XW?.demo); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => XW.game?.time > 0.2); };
// Skip the intro and park in open sky, invulnerable.
const ready = p => ev(p, () => { const g = XW.game; g.god = true; if (g.b) { g.b.stT = 0; } g.p.protect = 0; g.p.pos.y = Math.max(g.p.pos.y, 900); });
// Put a passive target dead ahead.
const target = (p, d = 450) => ev(p, async d => {
  const B = await import('./core/battle.js'), g = XW.game, s = g.p;
  g.b.en = []; g.b.spawnT = 1e9;
  const x = s.pos.x + s.f.x * d, y = s.pos.y + s.f.y * d, z = s.pos.z + s.f.z * d;
  const e = B.spawn(g.b, 0, x, y, z, x + s.f.x * 9000, y + s.f.y * 9000, z + s.f.z * 9000); e.mode = B.AI.EXTEND; e.mt = 1e9; e.sp = 150;
  s.target = e.id; s.manual = 30; return e.id;
}, d);
const win = p => ev(p, () => { const b = XW.game.b; b.ph = 2; b.st = 1; b.prog = b.goal; b.pilots[0].score += 500; b.pilots[0].kills += 3; });
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!XW.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-target'); await a.keyboard.press('KeyG');
    assert.match(await a.textContent('#k-target'), /G/);
    await a.selectOption('#o-quality', 'low'); assert.equal(await a.getAttribute('#scene', 'data-quality'), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await start(a, '#solo');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => XW.view.opts.shake), 0);
    await wait(a, () => XW.sound.ctx?.state === 'running' && XW.sound.cur?.name === 'battle' && XW.sound.loops.engine);
    await ready(a);
    await a.keyboard.down('KeyD'); await wait(a, () => XW.game.p.yr > 0.8); await a.keyboard.up('KeyD');
    await a.keyboard.down('ArrowLeft'); await wait(a, () => XW.game.p.yr < -0.8); await a.keyboard.up('ArrowLeft');
    await a.keyboard.down('KeyW'); await wait(a, () => XW.game.p.pr > 0.8); await a.keyboard.up('KeyW');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => XW.game.p.boosting && XW.game.p.speed > 200); await a.keyboard.up('ShiftLeft');
    await a.keyboard.down('KeyC'); await wait(a, () => XW.game.p.braking); await a.keyboard.up('KeyC');
    await a.keyboard.press('KeyE'); await wait(a, () => XW.game.p.evadeCd > 0);
    await a.keyboard.down('Space'); await wait(a, () => XW.game.total.shots > 3); await a.keyboard.up('Space');
    // mouse steering and firing
    await a.mouse.move(640, 360); await a.mouse.move(900, 360, { steps: 8 });
    await wait(a, () => XW.input.mouseOn && XW.game.p.yr > 0.5);
    await a.mouse.move(640, 360, { steps: 4 }); await wait(a, () => Math.abs(XW.game.p.yr) < 0.05 && Math.abs(XW.game.p.pr) < 0.05);
    await ev(a, () => { XW.game.p.pos.y = 1000; });
    await target(a);
    await a.mouse.down(); await wait(a, () => XW.game.total.kills > 0); await a.mouse.up();
    await wait(a, () => +document.getElementById('score').textContent.replace(/,/g, '') >= 100);
    await target(a, 800); await wait(a, () => XW.game.p.lock >= 1);
    await a.mouse.click(640, 360, { button: 'right' }); await wait(a, () => XW.game.p.torps === 2);
    await wait(a, () => XW.game.total.kills > 1);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => XW.game.time); await a.waitForTimeout(400); assert.equal(await ev(a, () => XW.game.time), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await win(a);
    await a.waitForSelector('#debrief:not([hidden])');
    assert.equal(await a.getAttribute('#debrief', 'data-won'), '1');
    await a.click('#dgo');
    await wait(a, () => XW.game.n === 1 && XW.view.si === 1 && document.getElementById('debrief').hidden && XW.input.enabled);
    await wait(a, () => document.getElementById('sector').textContent.startsWith('The Shattered Halo'));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/3 battles won/);
    await a.click('#sectors [data-sector="2"]'); await wait(a, () => XW.view.si === 2 && XW.demo);
    await start(a, '#solo'); assert.equal(await ev(a, () => XW.game.n), 2);
    await a.context().close();
    console.log('desktop: audio, settings, remap, keys, mouse, kill, torpedo, pause, victory, next battle, leaderboard, persistence OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await start(m, '#play', 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await ready(m); await ev(m, () => { XW.prefs.autoFire = false; });
    const boost = await mid('[data-act=boost]', 1), fire = await mid('#t-fire', 2);
    await touch('touchStart', [80, 600]); await touch('touchMove', [110, 600]); await touch('touchMove', [140, 600]);
    await touch('touchStart', [140, 600], boost); await touch('touchStart', [140, 600], boost, fire);
    await wait(m, () => XW.game.p.yr > 0.5 && XW.game.p.boosting && XW.game.p.firing);
    assert.equal(await m.getAttribute('[data-act=boost]', 'aria-pressed'), 'true');
    await touch('touchMove', [40, 600], boost, fire); await wait(m, () => XW.game.p.yr < -0.5);
    await touch('touchEnd');
    await wait(m, () => !XW.game.p.boosting && !XW.game.p.firing && XW.input.touch.x === 0 && !XW.input.touch.held.size);
    await m.tap('[data-act=evade] svg'); await wait(m, () => XW.game.p.evadeCd > 0);
    await touch('touchStart', [80, 600]); await touch('touchMove', [120, 560]); await touch('touchCancel');
    await wait(m, () => XW.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await wait(m, () => XW.game.p.evadeT < 0 && Math.abs(XW.game.p.yr) < 0.05);
    await ev(m, () => { XW.prefs.autoFire = true; XW.game.p.pos.y = 1000; });
    await target(m, 700); await wait(m, () => XW.game.total.kills > 0); // auto-fire
    await ev(m, () => { XW.prefs.autoFire = false; });
    await target(m, 800); await wait(m, () => XW.game.p.lock >= 1);
    await m.tap('[data-act=torpedo]'); await wait(m, () => XW.game.p.torps === 2);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => XW.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => XW.hud.w === 844);
    for (const id of ['#t-fire', '[data-act=boost]', '[data-act=evade]', '[data-act=torpedo]', '[data-act=target]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await win(m); await m.waitForSelector('#debrief:not([hidden])'); await m.waitForTimeout(700);
    assert.ok(await m.isHidden('#touch'));
    await m.tap('#dquit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, steer+boost+fire, evade, cancel, auto-fire, torpedo, settings, landscape, offline OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1, '#play'); await wait(p1, () => XW.link.status === 'live'); await ready(p1);
    await ev(p1, () => { XW.game.b.prog = 2; });
    await wait(p1, () => XW.link.room.view.members.some(m => m.online && m.state?.c[2] === 2));
    assert.equal(await ev(p1, () => XW.game.net), null);
    await start(p2, '#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 pilots")'); await ev(p, () => { XW.game.god = true; }); }
    assert.equal(await ev(p2, () => XW.game.view.pr), 2);
    assert.equal(await ev(p1, () => XW.game.view.g), await ev(p2, () => XW.game.view.g));
    await wait(p1, () => [...XW.game.mates.values()].some(m => !m.bot));
    await p2.keyboard.down('ShiftLeft'); await wait(p1, () => [...XW.game.mates.values()][0].boost); await p2.keyboard.up('ShiftLeft');
    await wait(p1, () => XW.game.view.st === 1 && XW.game.view.e.length > 0);
    const id = await ev(p1, () => { const id = XW.game.view.e[0][0]; XW.game.send([0, id, 10]); return id; });
    await wait(p2, id => XW.game.view.e.find(e => e[0] === id)?.[9] < 100, id);
    await ev(p2, id => XW.game.send([0, id, 300]), id);
    await wait(p2, () => XW.game.me[4] === 1); await wait(p1, () => XW.game.me[5] === 1 && XW.game.view.pr === 3);
    await ev(p1, () => { const g = XW.game, f = g.peerTorpedo.bind(g); g.peerTorpedo = (...a) => { window.sawTorp = true; f(...a); }; });
    await p2.keyboard.press('KeyF'); await wait(p1, () => window.sawTorp);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /flies on without you/);
    await wait(p1, () => !XW.game.net && XW.game.b && XW.game.view.pr === 3);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 pilots")');
    assert.equal(await ev(p2, () => XW.game.view.pr), 3);
    await p2.context().close();
    await wait(p1, () => !XW.game.net && XW.game.mates.size === 2);
    await p1.context().close();
    console.log('squadron: carried progress, shared battle, movement, assist, torpedo relay, pause, rejoin, handback OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    // quality switching without a pinned level
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => XW.view.R.level === 'low' && XW.view.env); await q.selectOption('#o-quality', 'medium');
    await wait(q, () => XW.view.R.level === 'medium'); await q.click('#dlg-settings [data-close]');
    await start(q, '#solo'); await q.waitForTimeout(1000);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ stage: 0, seed: 4, skip: 8, hud: true });
      A.skip(3); A.step(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 3) < 0.05); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
