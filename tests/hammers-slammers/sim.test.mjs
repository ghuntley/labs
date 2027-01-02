import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../../games/hammers-slammers/core/sim.js';
import { World, BIOMES } from '../../games/hammers-slammers/core/world.js';
import { Bot } from '../../games/hammers-slammers/core/bot.js';
import { T } from '../../games/hammers-slammers/core/tuning.js';
import { UNITS, WEAPONS } from '../../games/hammers-slammers/core/units.js';
import { missionFor } from '../../games/hammers-slammers/core/missions.js';
import { CHAPTERS } from '../../games/hammers-slammers/core/story.js';

const DT = T.stepSec;
// A flat, empty proving ground.
const flat = new World(5, 'farm', 4, {});
flat.H.fill(0); flat.solids.length = 0; flat.grid.clear(); flat.trees = [];
for (const r of flat.road) r.y = 0;
const arena = (o = {}, opt = {}) => {
  const S = new Sim({ id: 't', seed: 3, map: 'farm', veh: 'tank', allies: [], noSurrender: true, phases: [{ k: 'move', goal: 'go', foes: {} }], ...o }, { world: flat, artyReady: true, ...opt });
  S.st.A = { x: 0, z: -5000, s: 0 }; // never arrives
  Object.assign(S.player, { x: 0, z: 0, y: 0, yaw: 0, tyaw: 0 }); S.input.aim = { x: 0, y: 3, z: -100 };
  return S;
};
const run = (S, sec, each) => { for (let i = 0; i < Math.round(sec / DT); i++) { each?.(i * DT); S.update(DT); } };
const tap = (S, k) => { S.input[k] = true; S.update(DT); S.input[k] = false; S.update(DT); };
const foe = (S, type, x, z, o = {}) => { const u = S.spawn(type, 1, x, z, o.yaw ?? Math.PI); u.group = S.phase; if (!o.armed) u.guns = []; else { u.ai.mode = 'attack'; u.ai.woke = -10; u.firstShot = true; for (const g of u.guns) g.cd = 0; } return Object.assign(u, o.set); };
const aim = (S, u) => { S.input.aim = { x: u.x, y: S.center(u), z: u.z }; S.input.target = u; S.player.tyaw = Math.atan2(-(u.x - S.player.x), -(u.z - S.player.z)); };
const seen = (S, t) => S.events.filter(e => e.t === t);

test('the hover tank accelerates, turns and drifts the same at any step rate', () => {
  const go = dt => { const S = arena(); S.input.throttle = 1; for (let t = 0; t < 3 - 1e-9; t += dt) S.update(dt); return S.player; };
  const a = go(1 / 60), b = go(1 / 30);
  assert.ok(a.speed > UNITS.tank.speed * 0.95 && a.z < -50);
  assert.ok(Math.abs(a.z - b.z) < 3, `${a.z} vs ${b.z}`);
  const S = arena(); S.input.steer = 1; run(S, 0.5); assert.ok(S.player.yaw > 0.5, 'positive steer turns left');
});

test('a jink throws the hull sideways, has a cooldown and buffers an early press', () => {
  const S = arena(), P = S.player;
  tap(S, 'jink'); run(S, 0.4); assert.ok(Math.abs(P.x) > 6);
  tap(S, 'jink'); assert.equal(seen(S, 'jink').length, 1); assert.equal(seen(S, 'deny').length, 1);
  P.jinkCd = T.jinkBufferSec * 0.6; tap(S, 'jink'); run(S, 0.3); assert.equal(seen(S, 'jink').length, 2, 'buffered');
  P.jinkCd = T.jinkBufferSec + 0.3; tap(S, 'jink'); run(S, 0.8); assert.equal(seen(S, 'jink').length, 2, 'too early');
});

test('the main gun respects its cooldown, buffers a press and overheats', () => {
  const S = arena(), G = S.player.main;
  tap(S, 'fire'); assert.equal(S.stats.shots, 1);
  tap(S, 'fire'); assert.equal(S.stats.shots, 1);
  G.cd = T.fireBufferSec / 2; tap(S, 'fire'); run(S, 0.3); assert.equal(S.stats.shots, 2);
  S.input.fire = true; S.input.holdRepeat = true; run(S, 8);
  assert.ok(seen(S, 'overheat').length >= 1);
  S.input.fire = false; run(S, T.overheatLockSec + 0.1); assert.ok(G.lock <= 0);
});

test('rear armor is weaker than the front and repeated hits wear it down', () => {
  const hit = yaw => { const S = arena(), u = foe(S, 'sabre', 0, -100, { yaw }); const a = S.damage(u, 100, S.player, { w: WEAPONS.main20 }); return [a, S.damage(u, 100, S.player, { w: WEAPONS.main20 })]; };
  const [f, f2] = hit(Math.PI), [s] = hit(Math.PI / 2), [r] = hit(0);
  assert.ok(f < s && s < r); assert.ok(f2 > f);
  assert.equal(Math.round(f), Math.round(100 * T.frontArmorFactor));
});

test('aim assist bends a near miss onto the target', () => {
  const shoot = on => { T.on.aimAssist = on; const S = arena(), u = foe(S, 't11', 0, -200); S.input.aim = { x: 9, y: S.center(u), z: -200 }; tap(S, 'fire'); T.on.aimAssist = true; return u.hp < u.maxHp; };
  assert.equal(shoot(true), true); assert.equal(shoot(false), false);
});

test('heavy enemy fire is telegraphed, limited, and beaten by a late jink', () => {
  const S = arena({}, { god: true });
  for (let i = 0; i < 8; i++) foe(S, 'gladius', -140 + i * 40, -150, { armed: true });
  let most = 0; run(S, 3, () => { most = Math.max(most, S.activeTelegraphs()); });
  assert.ok(most > 0 && most <= T.maxTelegraphs, `${most}`);
  assert.ok(seen(S, 'telegraph').every(e => e.g.tele0 >= 0.8));

  const D = arena(), u = foe(D, 'gladius', 0, -150, { armed: true }), g = u.guns[0];
  for (let i = 0; i < 300 && !(g.tele > 0 && g.tele < 0.3); i++) D.update(DT);
  assert.ok(g.tele > 0);
  tap(D, 'jink'); run(D, 0.5);
  assert.equal(D.player.hp, D.player.maxHp); assert.equal(D.stats.dodges, 1);
  assert.ok(D.player.jinkCd < T.jinkCooldownSec * 0.5, 'a perfect dodge refunds most of the cooldown');
});

test('one hit cannot destroy a healthy tank, and the crew repairs up to a cap', () => {
  const S = arena(), P = S.player, src = foe(S, 't11', 0, -100);
  S.damage(P, 5000, src, { w: WEAPONS.coil }); assert.ok(P.alive && P.hp >= 1);
  run(S, T.repairDelaySec - 0.5); assert.ok(P.hp < 2);
  run(S, 40); assert.ok(Math.abs(P.hp - P.maxHp * T.repairCapFrac) < 1);
  S.damage(P, 5000, src, { w: WEAPONS.coil }); S.time += 1; S.damage(P, 5000, src, { w: WEAPONS.coil });
  assert.equal(S.state, 'lost');
});

test('civilians and prisoners cannot be harmed by the player', () => {
  for (const type of ['civ', 'pow']) {
    const S = arena(), c = S.spawn(type, 2, 0, -80), u = foe(S, 't11', 0, -140);
    assert.ok(c.protected);
    aim(S, c); tap(S, 'fire'); assert.equal(S.stats.shots, 0); assert.equal(seen(S, 'checkfire').length, 1);
    aim(S, u); run(S, 0.5); tap(S, 'fire'); assert.equal(u.hp, u.maxHp, 'no firing through them');
    S.input.target = null; S.callArty(0, -90); assert.equal(seen(S, 'arty').length, 0);
    assert.equal(S.damage(c, 999, S.player, {}), 0);
    S.splash(c.x, c.y, c.z, 20, 999, S.player); assert.ok(c.alive);
    Object.assign(S.player, { x: c.x, z: c.z + 3, speed: 30 }); S.separate(); assert.ok(c.alive, 'not run down');
    assert.equal(S.stats.score, 0);
  }
});

test('a surrendering crew becomes protected and counts as spared', () => {
  const S = arena({ noSurrender: false, surrenderK: 10 }), u = foe(S, 't11', 0, -100);
  u.hp = 60; S.damage(u, 20, S.player, { w: WEAPONS.main20 });
  assert.ok(u.surrendered); assert.equal(S.stats.spared, 1);
  assert.ok(S.units.some(q => q.type === 'pow' && q.protected && q.alive));
});

test('weapons hold keeps every gun silent', () => {
  const S = arena({ holdFire: true }); tap(S, 'fire'); tap(S, 'arty');
  assert.equal(S.stats.shots, 0); assert.deepEqual(seen(S, 'deny').map(e => e.what), ['hold', 'noarty']);
});

test('a sweep reveals hidden contacts after its wave arrives and marks them', () => {
  const S = arena(), u = foe(S, 't11', 0, -200, { set: { hidden: true } }), far = foe(S, 't11', 0, -T.sweepFindM - 50, { set: { hidden: true } });
  tap(S, 'sweep'); assert.ok(u.hidden);
  run(S, 200 / T.sweepSpeedMps + 0.1); assert.ok(!u.hidden && u.marked > 0 && far.hidden);
  const a = S.damage(u, 10, S.player, { splash: true }); u.marked = 0; const b = S.damage(u, 10, S.player, { splash: true });
  assert.ok(Math.abs(a / b - T.markBonus) < 1e-6);
});

test('a barrage lands after its delay and starts the cooldown', () => {
  const S = arena(), u = foe(S, 'bunker', 0, -200); aim(S, u);
  tap(S, 'arty'); assert.ok(S.player.artyCd > T.artyCooldownSec - 1);
  run(S, T.artyDelaySec - 0.3); assert.equal(u.hp, u.maxHp);
  run(S, 2.5); assert.ok(u.hp < u.maxHp);
});

test('missiles from the combat car home in, and incoming rockets can be shot down', () => {
  const S = arena({ veh: 'car' }), u = foe(S, 't11', 0, -150); aim(S, u);
  tap(S, 'alt'); assert.equal(S.shots.length, 2); run(S, 4); assert.ok(u.hp < u.maxHp);
  const D = arena(); const s = D.lob(null, D.player, true); run(D, 2);
  D.intercept(s, D.player); assert.equal(D.stats.intercepts, 1); assert.ok(!s.alive);
});

test('every battlefield has a drivable route and is the same for the same seed', () => {
  for (const b of Object.keys(BIOMES)) {
    const W = new World(11, b, 5, {});
    assert.ok(W.length > 600, b);
    for (let s = 0; s < W.length; s += 50) { const p = W.at(s); assert.ok(Number.isFinite(W.surf(p.x, p.z)), b); }
  }
  const a = new World(9, 'hills', 4), c = new World(9, 'hills', 4);
  assert.equal(a.hRaw(100, 100), c.hRaw(100, 100)); assert.equal(a.solids.length, c.solids.length);
});

test('the same seed replays the same battle', () => {
  const play = () => { const S = new Sim(missionFor(33)), B = new Bot(S); for (let i = 0; i < 600; i++) { B.update(1 / 30); S.update(1 / 30); S.events.length = 0; } return [S.player.x, S.player.z, S.stats.score, S.units.length]; };
  assert.deepEqual(play(), play());
});

test('the autopilot wins every mission in the campaign', () => {
  for (let i = 0; i < CHAPTERS.length; i++) {
    const m = missionFor(i); let phase = 0, world, S;
    for (let k = 0; k < 4; k++) {
      S = new Sim(m, { phase, world }); world = S.world; const B = new Bot(S);
      while (S.state === 'play' && S.time < 700) { B.update(1 / 30); S.update(1 / 30); S.events.length = 0; }
      if (S.state !== 'lost') break; phase = S.phase;
    }
    assert.equal(S.state, 'won', `${m.id} ended ${S.state} in phase ${S.phase}`);
  }
});
