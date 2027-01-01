// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.AFTERBURNER_URL ?? 'http://localhost:8766/games/afterburner/';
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.BV?.game); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const start = async (p, id, how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => BV.game && BV.game.time > 0.2); };
const god = p => peek(p, () => { BV.game.opts.god = true; });
const skip = (p, t) => peek(p, t => { const g = BV.game; g.w.t0 = g.now - t * 1000; }, t);
const die = p => peek(p, () => { const g = BV.game; g.opts.god = false; g.lives = 1; g.p.invuln = 0; g.hurt(999, 'Missile from Hunter', [0, 0, 50]); });
// Steer with real keys toward a reachable target until something locks.
async function hunt(p) {
  const held = new Set();
  const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } else if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
  let chase = -1;
  for (const until = Date.now() + 25000; Date.now() < until;) {
    const d = await peek(p, id => {
      const g = BV.game; if (g.locks.some(l => !l.e.isCover)) return null;
      const ok = [...g.targets()].filter(e => {
        if (e.isCover || e.pos[2] < 120 || e.pos[2] > 600) return false;
        const [x, y] = g.aimFor(e.pos); return Math.abs(x) < 0.95 && Math.abs(y) < 0.95;
      });
      const e = ok.find(e => e.id === id) || ok.sort((a, b) => g.offAim(a) - g.offAim(b))[0];
      if (!e) return [-g.p.x, -g.p.y, -1];
      const [x, y] = g.aimFor(e.pos); return [x * 24 - g.p.x, y * 12 - g.p.y, e.id];
    }, chase);
    if (!d) break;
    chase = d[2];
    await set('KeyD', d[0] > 2); await set('KeyA', d[0] < -2); await set('KeyW', d[1] > 1.5); await set('KeyS', d[1] < -1.5);
    await p.waitForTimeout(50);
  }
  for (const k of held) await p.keyboard.up(k);
  assert.ok(await peek(p, () => BV.game.locks.length > 0), 'locked a target');
}

try {
  // ---------------------------------------------------------------- desktop
  const a = await open();
  assert.equal(await peek(a, () => !!BV.sound.ctx), false, 'no audio before a gesture');
  await a.click('#labs-open');
  await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish');
  await a.click('#labs-close');
  await a.click('#hangar');
  await a.click('#liveries button:nth-child(2)');
  assert.equal(await peek(a, () => BV.view.settings.livery), 1);
  assert.ok(await a.isDisabled('#stagesel button:nth-child(2)'));
  await a.click('#dlg-hangar [data-close]');
  await a.click('#settings');
  await a.fill('#o-shake', '0');
  await a.click('#k-roll'); await a.keyboard.press('KeyT');
  assert.match(await a.textContent('#k-roll'), /T/);
  await a.keyboard.press('Escape');
  await wait(a, () => !document.querySelector('dialog[open]'));

  await start(a, '#solo');
  assert.equal(await a.textContent('#net'), 'SOLO');
  assert.equal(await peek(a, () => BV.view.settings.shake), 0);
  await wait(a, () => BV.sound.ctx?.state === 'running' && BV.sound.cur && BV.sound.loops.engine);
  await god(a);
  await a.keyboard.down('KeyD'); await wait(a, () => BV.game.p.x > 8); await a.keyboard.up('KeyD');
  await a.keyboard.down('ArrowLeft'); await wait(a, () => BV.game.p.x < 0); await a.keyboard.up('ArrowLeft');
  await a.keyboard.down('KeyW'); await wait(a, () => BV.game.p.y > 5); await a.keyboard.up('KeyW');
  await a.keyboard.down('Space'); await wait(a, () => BV.game.stats.shots > 4); await a.keyboard.up('Space');
  const shots = await peek(a, () => BV.game.stats.shots);
  await a.mouse.move(600, 400); await a.mouse.down();
  await wait(a, n => BV.game.stats.shots > n + 3, shots); await a.mouse.up();
  await a.keyboard.press('KeyT'); await wait(a, () => BV.game.stats.rolls === 1);
  await a.keyboard.down('ShiftLeft'); await wait(a, () => BV.game.p.boosting && BV.game.speed > 320); await a.keyboard.up('ShiftLeft');
  await hunt(a);
  await a.keyboard.press('KeyK');
  await wait(a, () => BV.game.stats.missiles > 0);
  await wait(a, () => +document.getElementById('hud').dataset.score > 0);
  await a.keyboard.press('Escape'); await screen(a, 'paused');
  const frozen = await peek(a, () => BV.game.time);
  await a.waitForTimeout(400);
  assert.equal(await peek(a, () => BV.game.time), frozen);
  await a.keyboard.press('Escape'); await screen(a, 'play');
  await a.keyboard.press('KeyM'); assert.equal(await peek(a, () => BV.sound.muted), true);
  await a.keyboard.press('KeyM');
  // stage clear and the crossing into the canyon
  await skip(a, 67.5);
  await a.waitForSelector('#tally.on');
  await skip(a, 76.5);
  await wait(a, () => document.getElementById('hud').dataset.stage === '1' && BV.view.stage === 1);
  assert.match(await a.textContent('#stagename'), /Ember Canyon/);
  await die(a);
  await screen(a, 'results');
  assert.match(await a.textContent('#rkicker'), /MISSILE FROM HUNTER/);
  assert.ok(+(await a.getAttribute('#results', 'data-score')) >= 2000);
  await a.click('#labs-results');
  await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-close');
  await a.waitForTimeout(600);
  await a.click('#continue'); await screen(a, 'play');
  await wait(a, () => BV.game?.n === 1 && BV.game.score === 0 && BV.game.lives === 3);
  await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await screen(a, 'title');
  assert.match(await a.textContent('#record'), /BEST/);
  await a.click('#hangar'); await a.click('#stagesel button:nth-child(2)');
  assert.match(await a.textContent('#solo'), /Ember Canyon/);
  await a.context().close();
  console.log('desktop: audio, keys, remap, mouse, lock and kill, pause, stage change, results, leaderboard, unlock OK');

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
  await god(m);
  assert.equal(await m.textContent('#net'), 'OFFLINE');
  assert.ok(await m.isVisible('#t-missile'));
  // steer with one thumb while burning and firing with the other
  const burn = await mid('#t-boost', 1), gun = await mid('#t-fire', 2);
  await touch('touchStart', [90, 650]);
  await touch('touchMove', [120, 650]); await touch('touchMove', [150, 640]);
  await touch('touchStart', [150, 640], burn);
  await touch('touchStart', [150, 640], burn, gun);
  await wait(m, () => BV.game.p.x > 10 && BV.game.p.boosting && BV.game.p.firing);
  assert.equal(await m.getAttribute('#t-boost', 'aria-pressed'), 'true');
  await touch('touchMove', [40, 640], burn, gun);
  await wait(m, () => BV.game.p.vx < -10);
  await touch('touchEnd');
  await wait(m, () => !BV.game.p.boosting && BV.input.touch.x === 0 && !BV.input.touch.held.size);
  await m.tap('#t-roll svg');
  await wait(m, () => BV.game.stats.rolls === 1);
  await touch('touchStart', [90, 650]); await touch('touchMove', [130, 600]); await touch('touchCancel');
  await wait(m, () => BV.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  await wait(m, () => BV.game.locks.length > 0, null, 40000);
  await m.tap('#t-missile');
  await wait(m, () => BV.game.stats.missiles > 0);
  await m.tap('#pause svg'); await screen(m, 'paused');
  await m.tap('#settings2'); await m.tap('#o-autoFire');
  assert.equal(await peek(m, () => BV.game.opts.autoFire), false);
  await m.tap('#dlg-settings [data-close]');
  await m.tap('#resume'); await screen(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 });
  await wait(m, () => BV.hud.w === 844);
  for (const id of ['#t-roll', '#t-boost', '#t-fire', '#t-missile', '#pause']) {
    const [x, y] = await mid(id);
    assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  await die(m); await screen(m, 'results');
  await m.waitForTimeout(600);
  await m.tap('#again'); await screen(m, 'play');
  await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
  await m.context().close();
  console.log('touch: scrolling, steer+burn+fire, roll, cancel, missiles, settings, landscape, offline OK');

  // ---------------------------------------------------------------- two profiles
  const small = { viewport: { width: 960, height: 540 } };
  const p1 = await open(small), p2 = await open(small);
  const online = p => wait(p, () => document.getElementById('hud').dataset.online === '1');
  await start(p1, '#play'); await online(p1); await god(p1);
  assert.equal(await hud(p1, 'squad'), '3');
  await start(p2, '#play'); await online(p2); await god(p2);
  for (const p of [p1, p2]) await p.waitForSelector('#net:text("LIVE · 2 PILOTS")');
  assert.equal(await hud(p1, 'seed'), await hud(p2, 'seed'));
  await wait(p1, () => [...BV.game.mates.values()].some(m => !m.bot));
  const mate = p => peek(p, () => { const m = [...BV.game.mates.values()][0]; return { x: m.x, boost: m.boost }; });
  const x0 = (await mate(p1)).x;
  await p2.keyboard.down('KeyD'); await p2.keyboard.down('ShiftLeft');
  await wait(p1, x => { const m = [...BV.game.mates.values()][0]; return m.x > x + 12 && m.boost; }, x0);
  await p2.keyboard.up('KeyD'); await p2.keyboard.up('ShiftLeft');
  // p1 wounds, p2 finishes: kill for p2, assist and crossfire credit shared.
  // Count from here, since a head-on collision may already have scored.
  const tally = p => peek(p, () => ({ ...BV.game.stats, down: BV.game.w.down }));
  await wait(p1, () => BV.game.enemies.some(e => e.kind === 'raider' && !e.dead && BV.game.t - e.def.t < 4));
  const was1 = await tally(p1), was2 = await tally(p2);
  const id = await peek(p1, () => { const g = BV.game, e = g.enemies.find(e => e.kind === 'raider' && !e.dead && g.t - e.def.t < 4); g.damage(e, 10); return e.id; });
  await wait(p2, id => { const e = BV.game.byId.get(id); return e && e.hp < e.max; }, id);
  await peek(p2, id => { BV.game.damage(BV.game.byId.get(id), 100); }, id);
  await wait(p1, ([id, n]) => !BV.game.byId.get(id) && BV.game.stats.assists === n + 1, [id, was1.assists]);
  await wait(p2, w => BV.game.stats.kills > w.kills && BV.game.stats.crossfires === w.crossfires + 1, was2);
  await wait(p1, n => +document.getElementById('hud').dataset.down > n, was1.down);
  // a real salvo from p2 shows on p1
  await peek(p1, () => { const g = BV.game, f = g.peerSalvo.bind(g); g.peerSalvo = (...a) => { window.sawSalvo = true; f(...a); }; });
  await hunt(p2); await p2.keyboard.press('KeyK');
  await wait(p1, () => window.sawSalvo);
  // p2 is threatened, p1 intercepts. A natural threat may have called cover already.
  await peek(p1, () => { const g = BV.game; for (const m of g.mates.values()) { m.cover = 0; m.wasThreat = false; } });
  await peek(p2, () => { BV.game.p.armor = 50; BV.game.fireThreat([0, 20, 1300], null); });
  await wait(p1, () => BV.game.threats.some(t => t.isCover && !t.dead));
  await peek(p1, () => { BV.game.damage(BV.game.threats.find(t => t.isCover && !t.dead), 40); });
  await wait(p2, () => BV.game.p.armor === 70);
  await wait(p1, () => BV.game.stats.saves === 1);
  // pausing frees the seat; resuming rejoins
  await p2.keyboard.press('Escape'); await screen(p2, 'paused');
  assert.match(await p2.textContent('#pausenote'), /squadron flies on/);
  await wait(p1, () => document.getElementById('hud').dataset.squad === '3');
  await p2.click('#resume');
  await p1.waitForSelector('#net:text("LIVE · 2 PILOTS")');
  await p2.context().close();
  await wait(p1, () => document.getElementById('hud').dataset.squad === '3');
  assert.ok(+(await hud(p1, 'score')) > 1000);
  // Alone again, pausing and resuming reopens the same fight with its progress.
  await wait(p1, () => BV.game.w.p.filter(q => q.s > 0).length === 1);
  const kept = await peek(p1, () => ({ seed: BV.game.seed, n: BV.game.n, down: BV.game.w.down }));
  await p1.keyboard.press('Escape'); await screen(p1, 'paused');
  await p1.click('#resume'); await online(p1);
  await wait(p1, k => BV.game.auth.seed === k.seed && !BV.game.auth.fresh && (BV.game.auth.n > k.n || BV.game.auth.down >= k.down), kept);
  await p1.keyboard.press('Escape'); await p1.waitForTimeout(300);
  await p1.context().close();
  console.log('squadron: join, shared seed, movement, crossfire kill, assist, salvo, rescue, pause, rejoin and kept progress OK');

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
  const shoot = () => f.evaluate(async () => {
    const A = window.__TRAILER__;
    const s0 = await A.setup({ stage: 0, seed: 4, skip: 6 });
    for (let i = 0; i < 120; i++) A.step(1 / 60);
    return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().filter(c => c.name).map(c => c.name) };
  });
  const one = await shoot(), two = await shoot();
  assert.ok(Math.abs(one.dt - 2) < 1e-3);
  assert.deepEqual(one, two);
  assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
