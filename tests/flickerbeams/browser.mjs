// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FLICKERBEAMS_URL ?? 'http://localhost:8766/games/flickerbeams/';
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.FB?.game); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => {
  await p[how](id);
  await wait(p, () => ['cards', 'play'].includes(FB.screen));
  if (await peek(p, () => FB.screen === 'cards')) await p[how]('#skip');
  await screen(p, 'play'); await wait(p, () => FB.game && FB.game.time > 0.2);
};
const warp = (p, x, z) => peek(p, ([x, z]) => { FB.game.warp(x, z); }, [x, z]);
const arm = (p, prog = {}) => peek(p, prog => { const g = FB.game; g.save.gun = 1; Object.assign(g.realm.prog, { sw: 1 }, prog); g.realm.refresh(); }, prog);
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };

try {
  // ---------------------------------------------------------------- desktop
  const a = await open();
  assert.equal(await peek(a, () => !!FB.sound.ctx), false, 'no audio before a gesture');
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#settings');
  await a.fill('#o-shake', '0');
  assert.equal(await peek(a, () => FB.view.opts.shake), 0);
  await a.click('#k-dash'); await a.keyboard.press('KeyT');
  assert.match(await a.textContent('#k-dash'), /T/);
  await a.keyboard.press('Escape');
  await wait(a, () => !document.querySelector('dialog[open]'));

  await a.click('#solo'); await screen(a, 'cards');
  assert.equal(await a.textContent('#cardbig'), 'VESPER');
  await a.waitForTimeout(400); await a.click('#cards');
  assert.equal(await a.textContent('#cardbig'), 'ONE NIGHT');
  await a.click('#skip'); await screen(a, 'play');
  await wait(a, () => FB.sound.ctx?.state === 'running');
  await a.waitForSelector('#hint[data-id=move]');

  // a memory, read and kept
  await warp(a, 152, 249.5); await a.waitForSelector('#prompt:visible');
  await a.keyboard.press('KeyE'); await screen(a, 'talk');
  assert.match(await a.textContent('#talktext'), /cradles/);
  await a.waitForTimeout(350); await a.keyboard.press('KeyE'); await screen(a, 'play');

  await hold(a, 'KeyW', () => FB.game.p.z < 242);
  await warp(a, 150, 223.5);
  await a.keyboard.down('KeyW'); await a.keyboard.press('KeyT'); await wait(a, () => FB.game.p.z < 219); await a.keyboard.up('KeyW');
  assert.equal(await peek(a, () => FB.game.stats.dashes), 1);

  // cut a mannequin with keys, then with the mouse
  await warp(a, 150, 196);
  await a.keyboard.down('KeyW'); await a.waitForTimeout(50); await a.keyboard.up('KeyW');
  await a.keyboard.press('KeyJ');
  await wait(a, () => FB.game.R.foes.some(f => f.hp < f.max));
  await a.waitForTimeout(500);
  await a.mouse.click(700, 360);
  await wait(a, () => FB.game.stats.slashes === 2);

  // take the sidearm and shoot the switch
  await warp(a, 150, 180); await wait(a, () => FB.game.hasGun);
  await warp(a, 157, 176.5); await a.waitForTimeout(900);
  const [sx, sy] = await peek(a, () => { const s = FB.world.switches[0], o = FB.view.R.project(s.x, 1, s.z); return [o[0] * innerWidth, o[1] * innerHeight]; });
  await a.mouse.move(sx, sy); await a.mouse.click(sx, sy, { button: 'right' });
  await wait(a, () => FB.game.R.prog.sw & 1);

  // first fight, with real keys
  await warp(a, 150, 160); await peek(a, () => { FB.game.opts.god = true; });
  await wait(a, () => FB.game.R.foes.some(f => f.enc === 0 && f.st !== 'spawn'));
  for (let i = 0; i < 200 && !(await peek(a, () => FB.game.R.prog.clr & 1)); i++) {
    const d = await peek(a, () => { const g = FB.game, f = g.R.foes.find(f => f.enc === 0); return f && [f.x - g.p.x, f.z - g.p.z]; });
    if (!d) { await a.waitForTimeout(150); continue; }
    const keys = [Math.abs(d[0]) > 1 && (d[0] > 0 ? 'KeyD' : 'KeyA'), Math.abs(d[1]) > 1 && (d[1] > 0 ? 'KeyS' : 'KeyW')].filter(Boolean);
    for (const k of keys) await a.keyboard.down(k);
    await a.waitForTimeout(Math.hypot(...d) > 2.5 ? 150 : 30);
    await a.keyboard.press('KeyJ');
    for (const k of keys) await a.keyboard.up(k);
    await a.waitForTimeout(80);
  }
  await wait(a, () => document.getElementById('hud').dataset.clr === '1');
  assert.ok(+(await hud(a, 'score')) > 0);

  // pause freezes the world
  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => FB.game.time);
  await a.waitForTimeout(400);
  assert.equal(await peek(a, () => FB.game.time), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');

  // the court: lamplighter, tinker, waylamps
  await warp(a, 150, 139); await wait(a, () => FB.game.R.prog.pads & 1);
  await warp(a, 142, 125.5); await wait(a, () => FB.game.near?.kind === 'npc');
  await a.click('#prompt'); await screen(a, 'talk');
  await a.keyboard.press('Escape'); await screen(a, 'play');
  await peek(a, () => { FB.game.save.cache = 0b11; });
  await warp(a, 160, 125); await wait(a, () => FB.game.near?.kind === 'forge');
  await a.keyboard.press('KeyE'); await screen(a, 'chart');
  await a.click('[data-up=mirror]');
  assert.ok(await peek(a, () => FB.game.has('mirror')));
  assert.equal(await a.textContent('#fil2'), '1');
  await a.click('#tab-mem'); assert.equal(await a.locator('.mem:not(.locked)').count(), 1);
  await peek(a, () => { FB.game.realm.prog.pads |= 2; });
  await a.click('#tab-map'); await a.click('[data-pad="1"]'); await screen(a, 'play');
  await wait(a, () => document.getElementById('hud').dataset.region === '2');

  // falling names its cause and returns to a waylamp
  await peek(a, () => { const g = FB.game; g.opts.god = false; g.p.hp = 1; g.p.inv = 0; g.p.iframe = 0; g.hurt('Warden', 0, 0); });
  await a.waitForSelector('#downtext:text("Warden")');
  await wait(a, () => FB.game.p.st === 'move' && FB.game.p.hp === FB.game.maxHp);

  await a.click('#pause'); await a.click('#quit'); await screen(a, 'results');
  assert.ok(+(await a.getAttribute('#results', 'data-score')) > 0);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.waitForTimeout(600);
  await a.click('#again'); await screen(a, 'play');
  await wait(a, () => FB.game.score === 0 && FB.game.has('mirror'));
  await a.click('#pause'); await a.click('#quit'); await screen(a, 'results');
  await a.reload(); await screen(a, 'title');
  assert.equal(await a.textContent('#playlabel'), 'Continue');
  assert.match(await a.textContent('#record'), /1\/6 memories/);
  await a.context().close();
  console.log('desktop: audio, remap, intro, memory, dash, combat, sidearm, pause, tinker, travel, death, leaderboard, save OK');

  // ---------------------------------------------------------------- the ending
  const e = await open(desk, { query: '?debug&q=min&nointro' });
  await start(e, '#solo');
  await arm(e, { keys: 63, bosses: 3, clr: 1023 });
  await peek(e, () => { FB.game.opts.god = true; FB.game.realm.hpScale = 0.02; FB.game.warp(150, 36); FB.setPilot(true); });
  await e.waitForSelector('#boss:visible');
  assert.match(await e.textContent('#bossname'), /Solenne/);
  await wait(e, () => FB.screen === 'cards', null, 60000);
  assert.equal(await e.textContent('#cardbig'), '19:41');
  await e.click('#skip'); await screen(e, 'results');
  assert.equal(await e.getAttribute('#results', 'data-won'), '1');
  await e.waitForTimeout(600); await e.click('#again'); await screen(e, 'play');
  assert.equal(await peek(e, () => FB.game.R.prog.bosses), 0);
  await e.context().close();
  console.log('ending: warden bar, dawn cards, results, new crossing OK');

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
  await m.waitForSelector('#net:text("OFFLINE")');
  assert.ok(await m.isVisible('#t-slash')); assert.ok(!(await m.isVisible('#t-shoot')));
  // steer with one thumb while cutting with the other
  await warp(m, 150, 200);
  const cut = await mid('#t-slash', 1);
  await touch('touchStart', [90, 700]);
  await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
  await wait(m, () => FB.game.p.vx > 3);
  await touch('touchStart', [140, 700], cut);
  await wait(m, () => FB.game.stats.slashes >= 1 && FB.input.touch.x > 0.5);
  await touch('touchMove', [40, 700], cut);
  await wait(m, () => FB.game.p.vx < -2);
  await touch('touchEnd');
  await wait(m, () => FB.input.touch.x === 0 && !FB.input.touch.held.size);
  await m.tap('#t-dash svg');
  await wait(m, () => FB.game.stats.dashes === 1);
  await touch('touchStart', [90, 700]); await touch('touchMove', [130, 660]); await touch('touchCancel');
  await wait(m, () => FB.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  await arm(m);
  await m.tap('#t-shoot'); await wait(m, () => FB.game.stats.shots === 1);
  await peek(m, () => { FB.game.p.hp = 2; });
  await m.tap('#t-heal'); await wait(m, () => FB.game.p.hp === FB.game.maxHp);
  await warp(m, 150, 139); await m.tap('#prompt'); await screen(m, 'chart');
  await m.tap('#tab-forge'); await m.tap('#chartclose'); await screen(m, 'play');
  await m.tap('#pause svg'); await screen(m, 'paused');
  await m.tap('#settings2'); await m.tap('#o-echo');
  assert.equal(await peek(m, () => FB.game.allies.size), 0);
  await m.tap('#dlg-settings [data-close]');
  await m.tap('#resume'); await screen(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 });
  await wait(m, () => FB.view.cw === 844);
  for (const id of ['#t-slash', '#t-dash', '#t-shoot', '#t-heal', '#pause', '#mapbtn']) {
    const [x, y] = await mid(id);
    assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'results');
  await m.waitForTimeout(600);
  await m.tap('#again'); await screen(m, 'play');
  await m.context().close();
  console.log('touch: scrolling, steer+cut, dash, cancel, fire, repair, chart, settings, landscape, offline OK');

  // ---------------------------------------------------------------- two profiles
  const small = { viewport: { width: 960, height: 540 } }, q = { query: '?debug&q=min&nointro' };
  const p1 = await open(small, q), p2 = await open(small, q);
  await start(p1, '#play'); await wait(p1, () => document.getElementById('hud').dataset.online === '1');
  assert.equal(await hud(p1, 'allies'), '1', 'an echo keeps company');
  await arm(p1); await warp(p1, 150, 172); await p1.waitForTimeout(400);
  await start(p2, '#play');
  for (const p of [p1, p2]) { await p.waitForSelector('#net:text("LIVE · 2 LIGHTS")'); await peek(p, () => { FB.game.opts.god = true; }); }
  await wait(p2, () => Math.abs(FB.game.p.z - 172) < 4);
  const z0 = await peek(p1, () => [...FB.game.allies.values()][0].z);
  await hold(p2, 'KeyS', z => FB.game.p.z > z + 4, z0);
  await wait(p1, z => [...FB.game.allies.values()][0].z > z + 3, z0);
  // a real cut from p2 shows on p1
  await peek(p1, () => { const g = FB.game, f = g.ev.bind(g); g.ev = (t, o) => { if (t === 'allySlash') window.sawCut = true; f(t, o); }; });
  await p2.keyboard.press('KeyJ'); await wait(p1, () => window.sawCut);
  // p1 starts a fight and p2 is drawn in
  await warp(p1, 150, 160);
  for (const p of [p1, p2]) await wait(p, () => document.getElementById('hud').dataset.enc === '0');
  await wait(p1, () => FB.game.R.foes.some(f => f.enc === 0 && f.st !== 'spawn'));
  const id = await peek(p1, () => { const g = FB.game, f = g.R.foes.find(f => f.enc === 0); g.R.damage(g.me, f.id, 5); return f.id; });
  await wait(p2, id => { const f = FB.game.R.foe(id); return f && f.hp < f.max; }, id);
  await peek(p2, id => { FB.game.R.damage(FB.game.me, id, 60); }, id);
  await wait(p2, () => FB.game.stats.kills === 1 && FB.game.stats.res === 1);
  await wait(p1, () => FB.game.stats.kills === 1);
  // p2 falls and p1 relights her
  await peek(p2, () => { const g = FB.game; g.opts.god = false; g.p.hp = 1; g.p.inv = 0; g.hurt('Mite', 0, 0); });
  await wait(p1, () => [...FB.game.allies.values()][0].down);
  await peek(p1, () => { const o = [...FB.game.allies.values()][0]; FB.game.warp(o.x, o.z); });
  await wait(p2, () => FB.game.p.st !== 'down' && FB.game.p.hp > 0);
  await peek(p2, () => { FB.game.opts.god = true; });
  await wait(p1, () => FB.game.stats.revives === 1);
  for (const p of [p1, p2]) await peek(p, () => FB.setPilot(true));
  for (const p of [p1, p2]) await wait(p, () => document.getElementById('hud').dataset.clr === '1', null, 60000);
  for (const p of [p1, p2]) await peek(p, () => FB.setPilot(false));
  // pausing frees the seat; resuming rejoins
  await p2.keyboard.press('Escape'); await screen(p2, 'paused');
  assert.match(await p2.textContent('#pausenote'), /sisters carry on/);
  await wait(p1, () => document.getElementById('hud').dataset.shared === '0' && FB.game.R.prog.clr === 1);
  await p2.click('#resume');
  await p1.waitForSelector('#net:text("LIVE · 2 LIGHTS")');
  await p2.context().close();
  await wait(p1, () => document.getElementById('hud').dataset.shared === '0');
  await p1.keyboard.press('Escape'); await p1.waitForTimeout(300);
  await p1.context().close();
  console.log('company: join, movement, flourish, shared fight, resonance, revival, clear, pause and rejoin OK');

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
    A.setup({ x: 72, z: 104, seed: 4, skip: 2, echoes: 2 });
    for (let i = 0; i < 90; i++) A.step(1 / 60);
    return { s: A.state(), cues: A.cues().map(c => c.name) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(one.cues.length > 0);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
