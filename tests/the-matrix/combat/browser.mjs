// Plays both standalone modes with real keyboard, mouse and touch input and a mocked gamepad.
//   node tests/the-matrix/combat/browser.mjs [--out /tmp/combat-live] [--root <repo>] [--only desk|touch|pad]
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const A = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const { serve } = await import(pathToFileURL(resolve(A.root || resolve(import.meta.dirname, '../../..'), 'tests/the-matrix/tools/serve.mjs')));
const out = A.out || '/tmp/combat-live'; mkdirSync(out, { recursive: true });
const srv = await serve(0), url = `http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${A.q || 'min'}`;
// Mesa llvmpipe is several times faster than SwiftShader where it is installed.
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...GL] });
const errors = [];

async function open(opts, init) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(90000);
  if (init) await ctx.addInitScript(init);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if ((m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) || /^combat/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  return p;
}
const ev = (p, fn, a) => p.evaluate(fn, a);
const wait = (p, fn, a) => p.waitForFunction(fn, a, { timeout: 90000 }).catch(async e => { console.log('timed out:', String(fn), await ev(p, () => ({ s: __MX__.screen, st: __MX__.g?.state, f: __MX__.g?.player?.f?.state, err: __MX__.g?.errors }))); throw e; });
const snap = (p, n) => p.screenshot({ path: `${out}/${n}.png`, timeout: 120000 });
const fighting = p => wait(p, () => __MX__.g?.combat.enc && __MX__.g.combat.enemies.length > 0 && __MX__.g.free);
const choose = async (p, n, how = 'click') => { await p.waitForSelector('#choices:not([hidden]) button'); await p.waitForTimeout(400); await p[how](`#choices button:nth-of-type(${n})`); };
const count = (p, k) => wait(p, k => __MX__.g.combat.counts[k] > 0, k);
const wipe = p => ev(p, () => { const g = __MX__.g, e = g.combat.enc; e.pending.length = 0; for (const f of g.combat.enemies) g.combat.kill(f, g.player); });
// Hold the wave still beyond the first piece of cover and stand the hero behind it.
const toCover = (p, z) => ev(p, z => {
  const g = __MX__.g; g.player.invulnerable = true; g.combat.enc.pending.length = 0;
  for (const e of g.combat.enemies) { g.combat.interrupt(e); e.hp = e.maxHp = 1e5; e.f.passive = true; e.place([e.pos[0] * 0.5, 0, 12]); }
  g.combat.spawnFoe({ type: 'soldier', at: [0, 0, 12], hp: 1e5, hold: true, wait: 999, join: true });
  g.player.place([0, 0, z, 0]); g.cam.follow({ snap: true, yaw: 0 });
}, z);
const cuesOn = p => ev(p, () => getComputedStyle(document.getElementById('combat-cues')).visibility === 'visible');

try {
  if (!A.only || A.only === 'desk') {
    const p = await open({ viewport: { width: 1280, height: 720 } });
    await p.click('#help'); assert.match(await p.textContent('#helptext'), /chevron/); await p.keyboard.press('Escape');
    await p.click('#programs'); assert.equal(await p.locator('[data-mode=arena]').count(), 0); await snap(p, 'programs');
    await p.click('[data-mode=ladder]');
    await p.waitForSelector('#choices:not([hidden]) button'); await snap(p, 'ladder-pick');
    await choose(p, 2); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.cast), 'trinity');
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    await p.keyboard.press('KeyJ'); await count(p, 'light'); await p.waitForTimeout(500);
    await p.keyboard.press('KeyK'); await count(p, 'heavy'); await p.waitForTimeout(700);
    await p.keyboard.press('KeyC'); await count(p, 'dodge'); await p.waitForTimeout(600);
    await p.keyboard.down('KeyF'); await wait(p, () => __MX__.g.player.f.blocking); await p.keyboard.up('KeyF');
    await p.mouse.click(640, 360); await wait(p, () => __MX__.g.combat.counts.light > 1);
    await wait(p, () => __MX__.g.combat.enemies.some(e => e.f.tele)); assert.ok(await cuesOn(p)); await snap(p, 'ladder-fight');
    await wipe(p); await wait(p, () => !__MX__.g.combat.enc); await wait(p, () => getComputedStyle(document.getElementById('combat-cues')).visibility === 'hidden');
    await wait(p, () => JSON.parse(localStorage.getItem('the-matrix.combat-v1') || '{}')['ladder.warmup'] > 0);
    await wait(p, () => __MX__.g.beat === 1); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.cast), 'trinity');
    await ev(p, () => { __MX__.g.combat.kill(__MX__.g.player, __MX__.g.combat.enemies[0]); });
    await p.waitForSelector('body[data-screen=result]', { state: 'attached' }); assert.match(await p.textContent('#rtext'), /bout 2/); await snap(p, 'ladder-lost');
    await p.waitForTimeout(400); await p.click('#rnext'); await fighting(p); assert.equal(await ev(p, () => __MX__.g.beat), 1);
    await ev(p, () => __MX__.toTitle()); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
    console.log('ladder: menu, fighter choice, strikes, dodge, block, cues, record, next bout, defeat and retry OK');

    await p.click('#programs'); await p.click('[data-mode=survival]'); await choose(p, 1); await fighting(p);
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    const ammo = await ev(p, () => __MX__.g.player.f.ammo);
    for (let i = 0; i < 6; i++) { await p.keyboard.press('KeyJ'); await p.waitForTimeout(150); }
    await wait(p, a => __MX__.g.player.f.ammo < a, ammo); await snap(p, 'survival-fight');
    await p.keyboard.press('KeyX'); await wait(p, () => __MX__.g.player.f.reload > 0);
    await p.keyboard.press('KeyQ'); await wait(p, () => __MX__.g.combat.focusing); await p.waitForTimeout(300); await p.keyboard.press('KeyQ'); await wait(p, () => !__MX__.g.combat.focusing);
    await p.keyboard.press('KeyG'); await wait(p, () => __MX__.g.player.weapon === 'fists'); await p.waitForTimeout(500); await p.keyboard.press('KeyG'); await wait(p, () => __MX__.g.player.weapon === 'dual_pistol');
    await wait(p, () => __MX__.g.player.f.state === 'idle'); await toCover(p, 5.6);
    await p.keyboard.press('KeyZ'); await wait(p, () => __MX__.g.player.f.shelter && __MX__.g.player.f.shelter.enter <= 0);
    await p.keyboard.down('KeyJ'); await wait(p, () => __MX__.g.player.f.shelter?.peek); await snap(p, 'survival-cover'); await p.keyboard.up('KeyJ');
    await p.keyboard.down('KeyS'); await wait(p, () => !__MX__.g.player.f.shelter); await p.keyboard.up('KeyS');
    await wipe(p); await p.waitForSelector('#choices:not([hidden]) button'); await snap(p, 'survival-perk'); await choose(p, 1);
    await wait(p, () => /wave 2/i.test(__MX__.g.combat.enc?.spec.text || ''));
    await ev(p, () => { __MX__.g.combat.kill(__MX__.g.player, null); });
    await p.waitForSelector('body[data-screen=result]', { state: 'attached' }); await snap(p, 'survival-end');
    assert.match(await p.textContent('#rstats'), /Waves cleared1 \/ 20/); assert.match(await p.textContent('#rtext'), /held out for 1 wave/);
    assert.equal(await ev(p, () => JSON.parse(localStorage.getItem('the-matrix.combat-v1'))['survival.wave']), 1);
    await p.context().close();
    console.log('survival: loadout, firing, reload, bullet time, swap, cover, upgrade, end of run OK');
  }
  if (!A.only || A.only === 'touch') {
    const p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async sel => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, 1]; };
    await p.tap('#programs'); await p.tap('[data-mode=survival]'); await choose(p, 2, 'tap'); await fighting(p);
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    await p.waitForSelector('[data-act=attack]'); const hit = await mid('[data-act=attack]');
    await touch('touchStart', [100, 300]); await touch('touchMove', [70, 300]); await touch('touchStart', [70, 300], hit);
    await wait(p, () => __MX__.g.player.f.shots > 3 && __MX__.dev.stick[0] < -0.2); await snap(p, 'touch-fight'); await touch('touchEnd');
    await wait(p, () => !__MX__.dev.held.size);
    await p.tap('[data-act=dodge]'); await wait(p, () => __MX__.g.combat.counts.dodge + __MX__.g.combat.counts.dive > 0);
    await wait(p, () => __MX__.g.player.f.state === 'idle' && !(__MX__.g.player.f.dodgeCool > 0)); await toCover(p, 6.2);
    await wait(p, () => __MX__.g.combat.hud.prompts.some(q => q.kind === 'cover' && q.action === 'dodge'));
    await p.tap('[data-act=dodge]'); await wait(p, () => __MX__.g.player.f.shelter && __MX__.g.player.f.shelter.enter <= 0); await snap(p, 'touch-cover');
    await p.waitForTimeout(400); await p.tap('[data-act=dodge]'); await wait(p, () => !__MX__.g.player.f.shelter);
    await ev(p, () => { __MX__.g.player.place([0, 0, 0, 0]); });
    await wait(p, () => __MX__.g.player.f.state === 'idle'); await ev(p, () => { __MX__.g.combat.pickups = []; __MX__.g.combat.enc.spec.drops = false; }); await p.tap('[data-act=swap]'); await wait(p, () => __MX__.g.player.weapon === 'fists');
    await p.waitForSelector('[data-act=special]'); await p.tap('[data-act=attack]'); await count(p, 'light'); await snap(p, 'touch-melee');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(800); await snap(p, 'touch-portrait');
    await p.context().close();
    console.log('touch: move and fire together, dodge, cover, swap, strike OK');
  }
  if (!A.only || A.only === 'pad') {
    const p = await open({ viewport: { width: 1280, height: 720 } }, () => {
      const pad = window.__pad = { id: 'Mock pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], rumbles: 0,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
        vibrationActuator: { type: 'dual-rumble', playEffect() { pad.rumbles++; return Promise.resolve('complete'); } } };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    });
    const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
    const set = async (b, on) => { await ev(p, ([i, on]) => { Object.assign(__pad.buttons[i], { pressed: on, touched: on, value: on ? 1 : 0 }); __pad.timestamp++; }, [B[b], on]); await wait(p, ([i, on]) => !!__MX__.dev.padPrev[i] === on, [B[b], on]); };
    const press = async b => { await set(b, true); await p.waitForTimeout(60); await set(b, false); };
    const stick = (i, x, y) => ev(p, ([i, x, y]) => { __pad.axes[i] = x; __pad.axes[i + 1] = y; }, [i, x, y]);
    const idle = () => wait(p, () => __MX__.g.player.f.state === 'idle' && !(__MX__.g.player.f.dodgeCool > 0));
    const focusOn = async sel => { for (let i = 0; i < 20; i++) { if (await ev(p, s => document.activeElement?.matches(s), sel)) return; await press('DOWN'); } assert.fail(`pad could not reach ${sel}`); };
    const pick = async n => { await p.waitForSelector('#choices:not([hidden]) button'); await p.waitForTimeout(500); for (let i = 0; i < n; i++) await press('DOWN'); await press('A'); await wait(p, () => !__MX__.g.ui.choices); };
    const launch = async id => { await focusOn('#programs'); await press('A'); await p.waitForSelector(`[data-mode=${id}]`); await focusOn(`[data-mode=${id}]`); await press('A'); };

    // melee
    await launch('ladder'); await pick(2); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.cast), 'morpheus');
    assert.equal(await ev(p, () => __MX__.g.input.device), 'pad');
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    const at = await ev(p, () => [...__MX__.g.player.pos]);
    await stick(0, 0.9, 0); await wait(p, a => Math.hypot(__MX__.g.player.pos[0] - a[0], __MX__.g.player.pos[2] - a[2]) > 0.8, at); await stick(0, 0, 0);
    await press('X'); await count(p, 'light'); await idle();
    await press('RT'); await wait(p, () => __MX__.g.combat.counts.light > 1); await idle();      // no bullet time yet, so RT strikes
    await press('RB'); await count(p, 'heavy'); await idle();
    await press('B'); await count(p, 'dodge'); await idle();
    await set('LB', true); await wait(p, () => __MX__.g.player.f.blocking); await set('LB', false); await wait(p, () => !__MX__.g.player.f.blocking);
    await set('LT', true); await wait(p, () => __MX__.g.player.f.blocking); await set('LT', false);
    await press('R3'); await wait(p, () => __MX__.g.player.f.lock); await press('R3'); await wait(p, () => !__MX__.g.player.f.lock);
    // a real counter against a telegraphed strike
    await ev(p, () => { const g = __MX__.g, e = g.combat.enemies[0]; g.combat.interrupt(e); e.place(g.player.at(0, 0, 1.4)); g.combat.command(e, 'cross'); e.f.dur = 3; e.f.tele.left = 0.5; const u = g.combat.update.bind(g.combat); g.__hold = true; g.combat.update = (a, b) => { if (g.__hold && e.f.tele) { e.f.st = 0; e.f.tele.left = 0.4; } return u(a, b); }; });
    await snap(p, 'pad-melee');
    await press('LB'); await count(p, 'counter'); await ev(p, () => { __MX__.g.__hold = false; });
    await ev(p, () => { const g = __MX__.g; g.player.invulnerable = false; g.player.f.inv = 0; g.combat.damage(g.player, 5, g.combat.enemies[0], { kind: 'melee' }); g.player.invulnerable = true; });
    assert.ok(await ev(p, () => __pad.rumbles > 0), 'rumble on a hit');
    await press('START'); await p.waitForSelector('body[data-screen=paused]', { state: 'attached' }); await press('B'); await p.waitForSelector('body[data-screen=play]', { state: 'attached' });
    await ev(p, () => __MX__.toTitle()); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
    console.log('pad: menus, choice, move, strikes, dodge, block, lock-on, counter, rumble, pause OK');

    // guns
    await launch('survival'); await pick(1); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.weapon), 'smg');
    await toCover(p, 0);
    await wait(p, () => __MX__.g.input.label('focus') === '↑' && __MX__.g.input.label('attack') === 'RT');
    assert.doesNotMatch(await p.textContent('#keys'), /Bullet time RT/);
    await ev(p, () => __MX__.g.combat.hintOnce('probe', 'Press {focus} now', 3)); await wait(p, () => document.getElementById('hint').textContent === 'Press ↑ now');
    const yaw = await ev(p, () => __MX__.g.cam.yaw);
    await stick(2, 0.8, 0); await wait(p, y => Math.abs(__MX__.g.cam.yaw - y) > 0.3, yaw); await stick(2, 0, 0);
    await ev(p, () => { __MX__.g.cam.yaw = 0; });
    await stick(0, -0.9, 0); await wait(p, () => __MX__.g.input.mx < -0.5); await press('L3'); await wait(p, () => __MX__.g.player.f.sprinting && !__MX__.g.input.down.sprint); await stick(0, 0, 0); await wait(p, () => !__MX__.g.player.f.sprinting);
    await ev(p, () => { __MX__.g.player.place([0, 0, 0, 0]); __MX__.g.cam.follow({ snap: true, yaw: 0 }); });
    await set('LT', true); await wait(p, () => __MX__.g.player.f.aiming);
    await set('RT', true); await wait(p, () => __MX__.g.player.f.shots > 4 && __MX__.g.combat.enc.dealt > 0); await snap(p, 'pad-aim'); await set('RT', false); await set('LT', false);
    await press('DOWN'); await wait(p, () => __MX__.g.player.f.reload > 0); await wait(p, () => !(__MX__.g.player.f.reload > 0));
    await press('UP'); await wait(p, () => __MX__.g.combat.focusing); await p.waitForTimeout(300); await press('UP'); await wait(p, () => !__MX__.g.combat.focusing);
    // dive: fire, strafe and dodge together
    await set('RT', true); await stick(0, 0.9, 0); await p.waitForTimeout(200); await press('B'); await count(p, 'dive'); await set('RT', false); await stick(0, 0, 0); await idle();
    // cover
    await ev(p, () => { const g = __MX__.g; g.player.place([0, 0, 5.6, 0]); g.cam.follow({ snap: true, yaw: 0 }); });
    await wait(p, () => __MX__.g.combat.hud.prompts.some(q => q.kind === 'cover' && q.action === 'interact'));
    await press('Y'); await wait(p, () => __MX__.g.player.f.shelter && __MX__.g.player.f.shelter.enter <= 0); await snap(p, 'pad-cover');
    await set('RT', true); await wait(p, () => __MX__.g.player.f.shelter?.peek); await set('RT', false);
    await press('LEFT'); await wait(p, () => !__MX__.g.player.f.shelter);
    await press('RIGHT'); await wait(p, () => __MX__.g.player.weapon === 'fists'); await p.waitForTimeout(500);
    await ev(p, () => { __MX__.g.combat.focus = 1; }); await press('RT'); await wait(p, () => __MX__.g.combat.focusing); await press('RT'); await wait(p, () => !__MX__.g.combat.focusing);
    await wipe(p); await pick(0);
    await wait(p, () => /wave 2/i.test(__MX__.g.combat.enc?.spec.text || ''));
    await ev(p, () => { __MX__.g.combat.kill(__MX__.g.player, null); });
    await p.waitForSelector('body[data-screen=result]', { state: 'attached' }); await p.waitForTimeout(500);
    await focusOn('#rnext'); await press('A'); await p.waitForSelector('#choices:not([hidden]) button');
    await p.context().close();
    console.log('pad: look, sprint, aim and fire, reload, bullet time, dive, cover, swap, upgrade, play again OK');
  }
} finally { await browser.close(); srv.close(); }
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
process.exit(0);
