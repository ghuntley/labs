// Timing windows and forgiveness rules, checked just inside and just outside each window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { TUNE } from '../../../games/the-matrix/combat/tuning.js';

const V = TUNE.move, D = TUNE.defend, M = TUNE.melee;
const LEDGE = { floor: null, killY: -50, colliders: [{ box: [0, -1, -5, 20, 2, 10] }] };

// A foe winding up an attack on the player, advanced until `left` seconds remain.
async function incoming(move, left, o = {}) {
  const h = await setup({ fight: open(), ...o });
  const e = h.dummy({ at: [0, 0, 1.2], windupMul: o.windupMul || 1 });
  await h.run(0.1);
  h.c.command(e, move);
  await h.until(() => !e.f.tele || e.f.tele.left <= left, 3);
  return { h, e };
}

// ---------------------------------------------------------------- movement
async function offLedge(delay) {
  const h = await setup({ kit: 'fighter', set: LEDGE, at: [0, 0, -1, 0] });
  h.g.input.my = 1;
  assert.ok(await h.until(() => !h.p.grounded, 3));
  await h.run(delay); await h.tap('jump');
  return h.of('jump').length;
}
test('coyote time: a jump just after leaving a ledge works, a late one does not', async () => {
  assert.equal(await offLedge(V.coyoteMs / 1000 - 0.05), 1);
  assert.equal(await offLedge(V.coyoteMs / 1000 + 0.08), 0);
});

async function landIn() {
  const h = await setup({ kit: 'fighter' }); await h.tap('jump'); const t0 = h.g.time;
  await h.until(() => h.p.grounded, 3); return h.g.time - t0;
}
test('jump buffering: an early press before landing is kept, a very early one is dropped', async () => {
  const air = await landIn();
  for (const [early, want] of [[V.jumpBufferMs / 1000 - 0.05, 2], [V.jumpBufferMs / 1000 + 0.15, 1]]) {
    const h = await setup({ kit: 'fighter' }); await h.tap('jump'); await h.run(air - early); await h.tap('jump', early + 0.1);
    assert.equal(h.of('jump').length, want, `pressed ${early}s early`);
  }
});

test('jump height matches tuning and a tap hops lower than a hold', async () => {
  const peak = async hold => {
    const h = await setup({ kit: 'fighter' }); let top = 0; h.g.input.press('jump');
    await h.run(1.2, i => { if (i === Math.round(hold * 60)) h.g.input.release('jump'); top = Math.max(top, h.p.pos[1]); });
    return top;
  };
  const full = await peak(1), short = await peak(0.05);
  assert.ok(Math.abs(full - V.jumpHeightM) < 0.15, `peak ${full}`);
  assert.ok(short < full * 0.8);
});

test('running reaches speed quickly and stops sooner', async () => {
  const h = await setup({ kit: 'fighter' }); h.g.input.my = 1; await h.run(V.accelSec + 0.05);
  assert.ok(h.p.speed > V.jogMps * 0.95); h.g.input.my = 0; await h.run(V.decelSec + 0.05);
  assert.equal(h.p.speed, 0);
});

test('traversal: vault, slide, wall run, leap and flight', async () => {
  let h = await setup({ set: { colliders: [{ box: [0, 0.5, 1, 4, 1, 0.5] }] } });
  h.g.input.my = 1; await h.tap('jump', 1); assert.equal(h.of('vault').length, 1); assert.ok(h.p.pos[2] > 1.5);

  h = await setup(); h.g.input.my = 1; h.g.input.press('sprint'); await h.run(0.6); await h.tap('crouch', 0.1);
  assert.equal(h.p.f.state, 'slide'); await h.run(V.slideSec); assert.equal(h.p.f.state, 'idle');

  h = await setup({ set: { colliders: [{ box: [1, 3, 20, 0.5, 6, 60] }] } });
  h.g.input.my = 1; h.g.input.press('sprint'); await h.run(0.6); await h.tap('jump', 0.5);
  assert.equal(h.of('wallrun')[0]?.side, 'l');
  await h.tap('jump', 0.05); assert.equal(h.of('walljump').length, 1);

  h = await setup({ set: { floor: null, colliders: [{ box: [0, -1, -5, 20, 2, 10] }, { box: [0, -1, 20, 20, 2, 16] }] }, at: [0, 0, -1.5, 0] });
  h.g.input.my = 1; await h.run(0.1); await h.tap('jump'); await h.until(() => h.of('land').length, 4);
  assert.equal(h.of('leap').length, 1); assert.ok(h.p.pos[2] > 12 && h.p.pos[1] === 0);

  h = await setup({ kit: 'one' }); h.g.input.press('jump'); await h.run(1);
  assert.equal(h.p.mode, 'fly'); assert.ok(h.p.pos[1] > 2);
  h.g.input.release('jump'); h.g.input.press('dodge'); await h.until(() => h.p.mode === 'ground', 4); assert.equal(h.p.mode, 'ground');
});

// ---------------------------------------------------------------- striking
test('a light strike lands on the next few frames and freezes both fighters briefly', async () => {
  const h = await setup({ fight: open() }); const e = h.dummy();
  await h.tap('attack'); assert.equal(h.p.f.state, 'attack');
  assert.ok(await h.until(() => e.hp < 500, M.lightContactSec + 0.05));
  assert.ok(e.f.stop > 0 && h.p.f.stop > 0);
  await h.run(0.2); assert.equal(h.p.f.stop, 0);
});

test('action buffering chains a strike pressed during recovery', async () => {
  const h = await setup({ fight: open() }); h.dummy();
  await h.tap('attack'); const mv = h.p.f.mv;
  await h.until(() => mv.t >= mv.hits[0] - 0.02, 1); await h.tap('attack');
  assert.ok(h.p.f.queue); await h.run(0.5);
  assert.equal(h.c.counts.light, 2);
});

test('strings reset after the combo window and heavies depend on the string', async () => {
  const h = await setup({ fight: open() }); h.dummy({ hp: 5000 });
  const next = async k => { await h.until(() => h.p.f.state === 'idle', 2); await h.tap(k); return h.p.f.mv.id; };
  assert.equal(await next('attack'), 'jab'); assert.equal(await next('attack'), 'cross');
  assert.equal(await next('heavy'), 'uppercut');
  assert.ok(await h.until(() => h.of('launch').length, 1));
  await h.run(M.comboResetSec + 2);
  assert.equal(await next('heavy'), 'kick_side');
});

test('magnetism closes the gap to a foe in the pressed direction', async () => {
  const h = await setup({ fight: open() }); const a = h.dummy({ at: [5, 0, 0] }), b = h.dummy({ at: [-3, 0, 0] });
  h.g.setMove(1, 0); await h.tap('attack'); h.g.setMove(0, 0); await h.run(0.8);
  assert.ok(a.hp < 500); assert.equal(b.hp, 500);
});

// ---------------------------------------------------------------- defence
test('counter window: early press is a counter, late press is a perfect parry', async () => {
  let { h, e } = await incoming('cross', D.parryPerfectMs / 1000 + 0.15);
  await h.tap('counter', 0.6);
  assert.equal(h.of('counter').length, 1); assert.equal(h.of('parry').length, 0); assert.equal(h.p.hp, 100); assert.ok(e.hp < 500);
  ({ h, e } = await incoming('cross', D.parryPerfectMs / 1000 - 0.06));
  await h.tap('counter', 0.6);
  assert.equal(h.of('parry').length, 1); assert.equal(h.c.counts.counter, 1); assert.ok(h.p.f.riposte > 0);
});

test('countering before the window opens does nothing', async () => {
  const { h, e } = await incoming('cross', 9, { windupMul: 2.2 });
  assert.ok(e.f.tele.left > D.counterWindowMs / 1000 + 0.2);
  await h.tap('counter', 0.05); assert.equal(h.of('counter').length, 0);
  await h.run(1.5); assert.ok(h.p.hp < 100);
});

test('difficulty widens and narrows the parry window', async () => {
  const at = D.parryPerfectMs / 1000 * 1.3;
  let { h } = await incoming('cross', at, { difficulty: 0 }); await h.tap('counter'); assert.equal(h.of('parry').length, 1);
  ({ h } = await incoming('cross', at, { difficulty: 2 })); await h.tap('counter'); assert.equal(h.of('parry').length, 0); assert.equal(h.of('counter').length, 1);
});

test('unblockable attacks ignore counters and blocks but can be dodged', async () => {
  let { h } = await incoming('haymaker', 0.3);
  await h.tap('counter'); h.g.input.press('aim'); await h.run(0.8); assert.ok(h.p.hp < 100);
  ({ h } = await incoming('haymaker', 0.15));
  await h.tap('dodge', 1.5); assert.equal(h.p.hp, 100); assert.equal(h.of('perfectDodge').length, 1);
});

test('holding block absorbs most of a hit', async () => {
  const { h } = await incoming('cross', 9);
  h.g.input.press('aim'); await h.run(1);
  assert.equal(h.of('block').length, 1); assert.ok(h.p.hp > 98);
});

test('perfect dodge only inside its window, and it slows time', async () => {
  let { h } = await incoming('haymaker', D.perfectDodgeMs / 1000 - 0.08);
  await h.tap('dodge'); assert.equal(h.of('perfectDodge').length, 1); assert.equal(h.g.scaleTarget, D.perfectSlowScale);
  await h.run(D.perfectSlowSec + 0.2); assert.equal(h.g.scaleTarget, 1);
  ({ h } = await incoming('haymaker', D.perfectDodgeMs / 1000 + 0.3));
  await h.tap('dodge', 1); assert.equal(h.of('perfectDodge').length, 0);
});

test('mercy frames stop a second light hit right after the first', async () => {
  const { h, e } = await incoming('cross', 0.05);
  await h.until(() => h.p.hp < 100, 1); const hp = h.p.hp;
  const { hitHero, foeMove } = await import('../../../games/the-matrix/combat/melee.js');
  assert.equal(hitHero(h.c, e, h.p, foeMove('cross'), 7), false); assert.equal(h.p.hp, hp);
  await h.run(D.mercySec + 0.1); assert.equal(hitHero(h.c, e, h.p, foeMove('cross'), 7), true);
});

test('mashing breaks a grab', async () => {
  const { h } = await incoming('grab', 0.05);
  assert.ok(await h.until(() => h.p.f.state === 'grabbed', 1));
  for (let i = 0; i < D.breakFreePresses; i++) await h.tap('attack', 0.05);
  assert.equal(h.of('breakFree')[0]?.escaped, true);
});

test('inputs after death and while control is off are ignored', async () => {
  const h = await setup({ fight: open({ noFail: true }) }); h.dummy();
  h.g.control('none'); await h.tap('attack', 0.2); assert.equal(h.c.counts.light, 0);
  h.g.control('walk'); h.c.kill(h.p, null); await h.tap('attack', 0.2); await h.tap('jump', 0.2);
  assert.equal(h.c.counts.light, 0); assert.equal(h.of('jump').length, 0);
});

// ---------------------------------------------------------------- contextual moves
test('throw, disarm, finisher, wall slam and guard break', async () => {
  let h = await setup({ fight: open() }); let e = h.dummy();
  await h.tap('interact', 1.2); assert.equal(h.c.counts.throw, 1); assert.ok(e.hp < 500);

  h = await setup({ fight: open() }); e = h.dummy({ type: 'cop' });
  await h.tap('heavy', 1); assert.equal(h.c.counts.disarm, 1); assert.equal(e.weapon, 'fists'); assert.equal(h.p.f.slots[0].weapon, 'pistol');

  h = await setup({ fight: open() }); e = h.dummy({ hp: 100 }); e.hp = 20;
  await h.tap('special'); await h.until(() => !e.alive, 3); assert.equal(h.c.counts.finisher, 1);

  h = await setup({ fight: open(), set: { colliders: [{ box: [0, 2, 3, 10, 4, 0.5] }] } }); e = h.dummy();
  await h.tap('heavy', 1); assert.equal(h.of('wallSlam').length, 1);

  h = await setup({ fight: open() }); e = h.dummy({ type: 'cop_melee', block: 1, guard: 30 });
  await h.tap('heavy', 0.8); assert.equal(h.of('guardBreak').length, 1);
});

// ---------------------------------------------------------------- time and guns
test('focus slows the world more than the player and drains', async () => {
  const h = await setup({ fight: open() }); h.c.focus = 1;
  await h.tap('focus', 0.6);
  assert.ok(Math.abs(h.g.scale - TUNE.focus.scale) < 0.02);
  assert.ok(Math.abs(h.g.scale * h.p.timeScale - TUNE.focus.playerScale) < 0.05);
  assert.ok(h.c.focus < 1);
  await h.run(1 / TUNE.focus.drainPerSec); assert.equal(h.c.focusing, false);
  h.c.focus = 0.05; await h.tap('focus'); assert.equal(h.c.focusing, false);
});

test('fire rate, reload and pickups', async () => {
  const h = await setup({ fight: open({ weapon: 'rifle' }) });
  h.g.input.press('attack'); await h.run(1); h.g.input.release('attack');
  const n = h.of('shot').length; assert.ok(n >= 11 && n <= 13, `${n} rounds`);
  await h.tap('reload'); assert.ok(h.p.f.reload > 0); await h.run(2); assert.equal(h.p.f.ammo, 30);
  h.c.addPickup('shotgun', [0.5, 0, 0.5]); await h.run(0.2); await h.tap('interact'); assert.equal(h.p.weapon, 'shotgun');
  await h.run(0.5); await h.tap('swap'); assert.notEqual(h.p.weapon, 'shotgun');
});

test('diving while firing slows time; near misses in slow motion pay focus', async () => {
  const h = await setup({ fight: open({ weapon: 'dual_smg' }) });
  h.g.input.press('attack'); await h.run(0.2); await h.tap('dodge'); h.g.input.release('attack');
  assert.equal(h.p.f.state, 'dive'); assert.equal(h.g.scaleTarget, TUNE.gun.diveScale);
  await h.run(3); assert.equal(h.p.f.state, 'idle');
  h.c.focus = 0.5; h.c.setFocus(true); await h.run(0.3);
  const x = h.p.pos[0] + 0.8; h.c.fireBullet([x, 1.2, 6], [x, 1.2, -6], { dmg: 5, speed: 40 });
  await h.run(1.5); assert.equal(h.c.counts.nearMiss, 1);
});

test('bullets break props and explosive props hurt bystanders', async () => {
  const h = await setup({ fight: open({ weapon: 'pistol' }), set: { props: { barrel: { pos: [0, 0, 8], size: [1, 2, 1], solid: true, breakable: true, hp: 10, explosive: true } } } });
  const e = h.dummy({ at: [2.5, 0, 9], hp: 300 });
  h.g.input.press('aim'); h.p.f.aimDir = [0, -0.08, 1]; await h.run(0.1); await h.tap('attack', 0.3);
  assert.ok(h.g.prop('barrel').broken); assert.ok(e.hp < 300);
});

test('staged bullet time orbits, then restores control and time', async () => {
  let done; const h = await setup({ run: g => { g.spawn('j', 'jones', 'far'); g.arm('j', 'deagle'); g.combat.bulletTime({ from: 'j', qte: false, dur: 2 }).then(r => { done = r; }); } });
  await h.run(1); assert.ok(h.g.scale < 0.1); assert.ok(h.c.bullets.length >= 3); assert.equal(h.g.cam.mode, 'custom');
  await h.run(1.5); assert.equal(done, true); assert.equal(h.g.scaleTarget, 1); assert.equal(h.g.cam.mode, 'follow'); assert.ok(h.g.free);
});

test('in-combat bullet evasion answers an aiming Agent', async () => {
  const h = await setup({ fight: open() }); h.foe({ type: 'agent', at: [0, 0, 10], style: 'gun' });
  assert.ok(await h.until(() => h.c.aimer(h.p), 6));
  await h.tap('dodge'); assert.equal(h.p.f.state, 'matrix');
  await h.run(TUNE.bulletTime.combatDurSec + 0.3); assert.notEqual(h.p.f.state, 'matrix'); assert.equal(h.g.scaleTarget, 1);
});

test('the One stops bullets, drops them and enters an Agent', async () => {
  const h = await setup({ kit: 'one', fight: open() });
  const e = h.foe({ type: 'agent', at: [0, 0, 10], style: 'gun' });
  assert.ok(await h.until(() => h.c.bullets.some(b => b.frozen), 8));
  await h.until(() => h.of('bulletsDropped').length, 5); assert.ok(h.of('bulletsDropped').length); assert.equal(h.p.hp, 100);
  await h.run(1); e.hp = e.maxHp * 0.4; await h.tap('special');
  let flash = 0; const f0 = h.g.flash.bind(h.g); h.g.flash = v => { flash = Math.max(flash, v); f0(v); };
  assert.ok(await h.until(() => !e.alive, 5)); assert.equal(h.c.counts.absorb, 1); assert.ok(h.p.visible);
  assert.ok(flash > 0 && flash <= 0.15, `burst flash ${flash}`);
});

test('checkpoints restart the current wave in place', async () => {
  const h = await setup({ fight: { checkpoint: true, waves: [{ foes: [{ type: 'thug', at: 'mid' }] }, { foes: [{ type: 'thug', at: 'mid' }] }] } });
  h.c.kill(h.c.enc.list[0], h.p); await h.run(0.1); assert.equal(h.c.enc.wave, 1);
  h.c.kill(h.p, h.c.enc.list[0]); await h.run(2);
  assert.ok(h.p.alive); assert.equal(h.g.state, 'play'); assert.equal(h.c.enc.wave, 1); assert.equal(h.c.enemies.length, 1);
});

test('the lock-on camera moves to the side with a clear view', async () => {
  const h = await setup({ fight: open(), set: { colliders: [{ cyl: [-1.3, 0, -1.2, 0.45, 5] }] } });
  const e = h.dummy({ type: 'sparring', at: [0, 0, 3] });
  h.c.lockOn(e); h.g.cam.yaw = 0.8; h.c.camera.side = 1;
  await h.run(2);
  assert.equal(h.c.camera.side, -1);
  assert.ok(h.g.world.clear(h.g.cam.pos, e.chest, 'cam'));
});
