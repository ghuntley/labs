// Real keyboard, mouse, touch and gamepad input through bowling and the chapter games.
//   node tests/big-lebowski/lanes/input.mjs [outdir]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from '../tools/shot.mjs';
import { serve } from '../tools/serve.mjs';

const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const server = await serve(0), url = `http://localhost:${server.address().port}/games/big-lebowski/?debug&q=${process.env.Q || 'min'}`;
const browser = await launch(), errors = [];

async function sandbox() {
  const G = await import('./js/acts/lanes/games.js'), { brawl } = await import('./js/acts/lanes/brawl.js');
  const done = (g, r) => { g.vars.r = r; };
  const steps = {
    bowl: function* (g) { done(g, yield g.bowl({ rolls: 3, quick: true, onRoll: (g, r) => (g.vars.rolls ||= []).push(r) })); },
    easy: function* (g) { done(g, yield g.bowl({ rolls: 1, quick: true, teach: 'easy' })); },
    brawl: function* (g) { g.a('franz').place([1.3, 0, -1.57]); g.me.place([-1.3, 0, 1.57]); done(g, yield brawl(g, { foe: 'franz', at: [0, 0], yaw: 0 })); },
    tug: function* (g) { done(g, yield G.tug(g, { goal: 'Pick', left: 'Eight', right: 'Zero', l: '8', r: '0' })); },
    work: function* (g) { done(g, yield G.work(g, { n: 4, goal: 'Rub' })); },
    smother: function* (g) { done(g, yield G.smother(g, { n: 1 })); },
    swirl: function* (g) { done(g, yield G.swirl(g, { sec: 6 })); },
  };
  const scenes = Object.entries(steps).map(([id, run]) => {
    const alley = id === 'bowl' || id === 'easy';
    return { id, title: id, set: alley ? 'alley' : 'lot', look: 'night', quiet: true, me: ['dude', alley ? 'lane0' : 'start'], cast: id === 'brawl' ? { franz: 'start' } : {},
      gfx: alley ? undefined : () => import('./js/acts/lanes/gfx/brawl.js'), *run(g) { yield run(g); yield 1e6; } };
  });
  BL.override(1, { lines: '', scenes });
  window.STEPS = Object.keys(steps);
}

async function open(opts) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => {
    window.PAD = { id: 'test', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => (window.PAD.connected ? [window.PAD] : []);
  });
  await p.goto(url);
  await p.waitForFunction(() => window.BL && document.body.dataset.screen === 'title');
  await p.evaluate(sandbox);
  return p;
}
const go = async (p, id) => {
  await p.evaluate(id => BL.launch(1, STEPS.indexOf(id)), id);
  await p.waitForFunction(id => BL.screen === 'play' && BL.game?.sc.id === id && BL.stage.g === BL.game && BL.game.game?.t > 0.3 && BL.input.enabled, id);
};
const ev = (p, f, a) => p.evaluate(f, a);
const wait = (p, f, a) => p.waitForFunction(f, a);
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 85 });
const ctl = p => ev(p, () => { const c = BL.game.state.lanes?.bowl0?.run.ctl; return c && { phase: c.phase, ...c.I }; });
const aiming = p => wait(p, () => BL.game.state.lanes?.bowl0?.run.ctl?.t > 0.3);
const phase = (p, ph) => wait(p, ph => BL.game.state.lanes?.bowl0?.run.ctl?.phase === ph, ph);
const rolled = (p, n) => wait(p, n => (BL.game.vars.rolls?.length || 0) >= n, n);
const result = async p => { await wait(p, () => BL.game.vars.r); return ev(p, () => BL.game.vars.r); };

try {
  // ------------------------------------------------------------ keyboard, mouse, gamepad
  const p = await open({ viewport: { width: 1280, height: 720 } });
  await go(p, 'bowl'); await aiming(p); await p.waitForSelector('#track:not([hidden])');
  let c0 = await ctl(p);
  await p.keyboard.down('KeyD'); await wait(p, t => BL.game.state.lanes.bowl0.run.ctl.I.target > t + 0.05, c0.target); await p.keyboard.up('KeyD');
  await p.keyboard.down('KeyA'); await wait(p, t => BL.game.state.lanes.bowl0.run.ctl.I.target < t + 0.02, c0.target); await p.keyboard.up('KeyA');
  await p.keyboard.down('KeyW'); await wait(p, t => BL.game.state.lanes.bowl0.run.ctl.I.from > t + 0.05, c0.from); await p.keyboard.up('KeyW');
  await shot(p, 'desk-aim');
  await p.keyboard.press('Space'); await phase(p, 'power'); await p.waitForTimeout(450); await shot(p, 'desk-power');
  await p.keyboard.press('Space'); await phase(p, 'hook'); await p.waitForTimeout(300); await shot(p, 'desk-hook');
  await p.keyboard.press('Space'); await rolled(p, 1);
  console.log('keyboard: aim, stance, power and hook');

  await aiming(p);
  await p.mouse.click(640, 300); await phase(p, 'power'); await rolled(p, 2);
  console.log('mouse: a click starts the meters, which never hang');

  await aiming(p); c0 = await ctl(p);
  const pad = (i, on) => ev(p, ([i, on]) => { PAD.connected = true; PAD.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [i, on]);
  const tapPad = async i => { await pad(i, true); await p.waitForTimeout(150); await pad(i, false); await p.waitForTimeout(150); };
  await ev(p, () => { PAD.connected = true; PAD.axes[0] = -1; });
  await wait(p, t => BL.input.device === 'pad' && BL.game.state.lanes.bowl0.run.ctl.I.target < t - 0.05, c0.target);
  await ev(p, () => { PAD.axes[0] = 0; });
  await p.waitForTimeout(200);
  assert.ok(await ev(p, () => !!BL.game.hud.track), 'the aim meter stays up for a gamepad');
  await tapPad(0); await phase(p, 'power'); await p.waitForTimeout(300); await tapPad(0); await phase(p, 'hook'); await p.waitForTimeout(300); await tapPad(0);
  await result(p);
  await ev(p, () => { PAD.connected = false; });
  console.log('gamepad: aim and throw');

  await go(p, 'brawl');
  await p.keyboard.press('Space'); await wait(p, () => BL.game.state.brawl.stats.swings === 1);
  const x0 = await ev(p, () => BL.game.state.brawl.me.z);
  await p.keyboard.down('KeyW'); await wait(p, z => BL.game.state.brawl.me.z > z + 0.3, x0); await p.keyboard.up('KeyW');
  await p.keyboard.press('KeyQ'); await wait(p, () => BL.game.state.brawl.me.sinceDodge < 1);
  await go(p, 'tug'); await p.keyboard.down('KeyD'); assert.equal((await result(p)).side, 1); await p.keyboard.up('KeyD');
  await go(p, 'work'); for (let i = 0; i < 20 && !(await ev(p, () => BL.game.vars.r)); i++) { await p.keyboard.down(i % 2 ? 'KeyA' : 'KeyD'); await p.waitForTimeout(120); await p.keyboard.up(i % 2 ? 'KeyA' : 'KeyD'); } await result(p);
  await go(p, 'smother'); await wait(p, () => BL.game.game.ringing); await p.keyboard.down('Space'); assert.equal((await result(p)).hits, 1); await p.keyboard.up('Space');
  await go(p, 'swirl');
  await p.mouse.move(700, 300); await p.mouse.down();
  for (let i = 0; i < 30; i++) { await p.mouse.move(700 + Math.cos(i / 2) * 60, 300 + Math.sin(i / 2) * 60); await p.waitForTimeout(30); }
  await wait(p, () => BL.game.game.w > 3); await p.mouse.up();
  console.log('keyboard and mouse: brawl, tug, rub, muffle, swirl');
  await p.context().close();

  // ------------------------------------------------------------ touch
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const swipe = async (f, n = 10, ms = 16) => { await touch('touchStart', f(0)); for (let i = 1; i <= n; i++) { await touch('touchMove', f(i / n)); await m.waitForTimeout(ms); } await touch('touchEnd'); };
  const mid = async sel => { await m.waitForSelector(sel); const b = await m.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

  await go(m, 'bowl'); await aiming(m); await shot(m, 'touch-aim');
  c0 = await ctl(m);
  await swipe(u => [150 + u * 60, 500]); await wait(m, t => BL.game.state.lanes.bowl0.run.ctl.I.from > t + 0.03, c0.from);
  await swipe(u => [195 + Math.sin(u * Math.PI) * 60, 650 - u * 350]);
  await rolled(m, 1);
  const L = await ev(m, () => BL.game.vars.rolls[0].launch);
  assert.ok(L.rev > 260, `a curved swipe hooks (${JSON.stringify(L)})`);
  await aiming(m); await m.touchscreen.tap(195, 450);
  await touch('touchStart', await mid('[data-act=act]')); await touch('touchEnd'); await phase(m, 'power'); await shot(m, 'touch-power');
  await m.waitForTimeout(300); await touch('touchStart', await mid('[data-act=act]')); await touch('touchEnd'); await phase(m, 'hook');
  await m.waitForTimeout(300); await touch('touchStart', await mid('[data-act=act]')); await touch('touchEnd'); await rolled(m, 2);
  await go(m, 'easy'); await aiming(m); await touch('touchStart', await mid('[data-act=act]')); await touch('touchEnd'); await result(m);
  console.log('touch: slide, curved swipe, meter fallback, one-button throw');

  await go(m, 'brawl'); await shot(m, 'touch-brawl');
  const act = [...await mid('[data-act=act]'), 1], z0 = await ev(m, () => BL.game.state.brawl.me.z);
  await touch('touchStart', [90, 720]); await touch('touchMove', [90, 700]); await touch('touchMove', [90, 670]);
  await wait(m, z => BL.game.state.brawl.me.z > z + 0.3, z0);
  await touch('touchStart', [90, 670], act); await wait(m, () => BL.game.state.brawl.stats.swings === 1); await touch('touchEnd');
  await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => BL.game.state.brawl.me.sinceDodge < 1);
  await go(m, 'tug'); await touch('touchStart', [120, 720]); await touch('touchMove', [100, 720]); await touch('touchMove', [60, 720]);
  assert.equal((await result(m)).side, -1); await touch('touchEnd');
  await go(m, 'work'); await swipe(u => [100 + Math.abs(((u * 6) % 2) - 1) * 200, 400], 40); await result(m);
  await go(m, 'smother'); await wait(m, () => BL.game.game.ringing); await touch('touchStart', await mid('[data-act=act]')); assert.equal((await result(m)).hits, 1); await touch('touchEnd');
  await go(m, 'swirl'); await touch('touchStart', [120, 700]);
  for (let i = 0; i < 24; i++) { await touch('touchMove', [120 + Math.cos(i / 2) * 50, 700 + Math.sin(i / 2) * 50]); await m.waitForTimeout(30); }
  await wait(m, () => BL.game.game.w > 3); await touch('touchEnd');
  console.log('touch: steer and swing together, dodge, tug, rub, muffle, swirl');
  await m.context().close();
  assert.deepEqual(errors, []);
  console.log('input OK');
} finally { await browser.close(); server.close(); }
