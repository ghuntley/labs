import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/xwing/core/tuning.js';
import * as B from '../../games/xwing/core/battle.js';
import * as W from '../../games/xwing/core/world.js';
import { Game, emptyInput } from '../../games/xwing/js/sim.js';
import { Autopilot } from '../../games/xwing/js/pilot.js';
import { shapeStick } from '../../games/xwing/js/input.js';

const H = 1 / 60;
const run = (g, sec, inp = {}, dt = H) => { const I = { ...emptyInput(), ...inp }; for (let i = 0; i < Math.round(sec / dt); i++) g.update(dt, I); return g; };
// A quiet patch of space with the fight under way and no director spawns.
function arena(stage = 2) {
  const g = new Game({ seed: 3, stage }); g.noBots = true;
  g.b.st = B.ST.FIGHT; g.b.spawnT = 1e9; g.b.en = []; g.p.protect = 0; g.p.foil = 1;
  place(g, -1500, 600, 1500); run(g, 0.05); g.events.length = 0; return g;
}
function place(g, x, y, z) { const p = g.p; Object.assign(p.pos, { x, y, z }); Object.assign(p.f, { x: 0, y: 0, z: -1 }); Object.assign(p.u, { x: 0, y: 1, z: 0 }); Object.assign(p.r, { x: 1, y: 0, z: 0 }); Object.assign(p.vel, { x: 0, y: 0, z: -p.speed }); }
const dummy = (g, d = 400, kind = 'fighter', o = {}) => { const p = g.p.pos; const e = B.spawn(g.b, B.KIND[kind], p.x, p.y, p.z - d, p.x, p.y, p.z - d - 5000); Object.assign(e, { mode: B.AI.EXTEND, mt: 1e9, ...o }); run(g, H); return e; };
const types = g => g.events.map(e => e.type);

test('every tuning value is a finite number', () => { for (const [k, v] of Object.entries(T)) assert.ok(Number.isFinite(v), k); });

test('stick shaping has a round dead zone and reaches full deflection', () => {
  assert.deepEqual(shapeStick(0.05, 0.05), [0, 0]);
  const [x, y] = shapeStick(1, 0); assert.ok(Math.abs(x - 1) < 1e-9 && y === 0);
  assert.ok(shapeStick(0.5, 0)[0] < 0.5);
});

test('flight responds at once and is frame-rate independent', () => {
  const g = arena(); run(g, 0.05, { x: 1 });
  assert.ok(g.p.yr > 0.3, 'turning within 50 ms');
  const yaw = dt => { const g = arena(); run(g, 1, { x: 1 }, dt); return Math.atan2(g.p.f.x, -g.p.f.z); };
  const a = yaw(1 / 30), b = yaw(1 / 144);
  assert.ok(a > 0.8 && Math.abs(a - b) < 0.08, `${a} vs ${b}`);
});

test('boost drains and recharges; braking tightens turns', () => {
  const g = arena(); run(g, 1.5, { boost: true });
  assert.ok(g.p.speed > T.cruiseSpeedMps + 60 && g.p.boost < 0.7);
  run(g, 5, { boost: true }); assert.ok(g.p.boost < 0.2);
  run(g, 4); assert.ok(g.p.boost > 0.3);
  const a = arena(), b = arena(); run(a, 0.6, { x: 1 }); run(b, 0.6, { x: 1, brake: true });
  assert.ok(b.p.yr > a.p.yr);
});

test('cannons fire on the first step, overheat and recover', () => {
  const g = arena(); run(g, H, { fire: true }); assert.equal(g.bolts.length, 1);
  run(g, 6, { fire: true }); assert.ok(types(g).includes('overheat'));
  run(g, 4); assert.equal(g.p.heat, 0); assert.ok(g.p.over <= 0);
});

test('cannons destroy a fighter and score', () => {
  const g = arena(); dummy(g); run(g, 2.5, { fire: true });
  assert.equal(g.total.kills, 1); assert.ok(g.score >= B.KINDS[0].pts); assert.equal(g.view.pr, 1);
});

test('torpedo lock takes its time and the torpedo homes', () => {
  const g = arena(); const e = dummy(g, 700, 'bomber'); g.p.target = e.id; g.p.manual = 10; g.p.lock = 0;
  run(g, T.torpedoLockS * 0.8); assert.ok(g.p.lock > 0.5 && g.p.lock < 1);
  run(g, T.torpedoLockS * 0.3); assert.equal(g.p.lock, 1);
  g.update(H, { ...emptyInput(), torpedo: true });
  assert.equal(g.missiles[0].home, e.id); assert.equal(g.p.torps, T.torpedoMax - 1);
  run(g, 3); assert.ok(e.hp < e.max);
});

test('an evade pressed just before cooldown ends is buffered; one pressed too early is refused', () => {
  const press = (g, early) => { g.p.evadeCd = early; g.events.length = 0; g.update(H, { ...emptyInput(), evade: 1 }); run(g, early + 0.05); return types(g); };
  assert.ok(press(arena(), T.inputBufferS * 0.6).includes('evade'));
  const late = press(arena(), T.inputBufferS * 2); assert.ok(late.includes('deny') && !late.includes('evade'));
});

test('evading avoids damage and shakes missiles', () => {
  const g = arena(); const p = g.p;
  g.missiles.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z + 150, dx: 0, dy: 0, dz: -1, sp: 260, max: 260, turn: 1, life: 5, side: 1, home: 'me', dmg: 30, age: 1 });
  g.update(H, { ...emptyInput(), evade: -1 });
  assert.equal(g.missiles[0].home, 0); assert.ok(g.events.find(e => e.type === 'evade').perfect);
  g.hurt(20, 'test'); assert.equal(p.shield, T.shieldMax);
  run(g, 1); g.hurt(20, 'test'); assert.equal(p.shield, T.shieldMax - 20);
});

test('shields absorb, recharge after a delay; a healthy pilot survives one lethal hit', () => {
  const g = arena(), p = g.p;
  g.hurt(60, 't'); run(g, T.shieldDelayS - 0.2); assert.equal(p.shield, 40);
  run(g, 1); assert.ok(p.shield > 40);
  p.shield = 0; g.hurt(500, 't'); assert.ok(p.alive && p.hull > 0);
  g.hurt(50, 'TIE Fighter'); assert.ok(!p.alive); assert.equal(p.killer, 'TIE Fighter');
  run(g, 0.1); assert.equal(g.view.lv, T.livesPerBattle - 1);
  run(g, T.respawnS); assert.ok(p.alive); g.hurt(50, 't'); assert.equal(p.shield, T.shieldMax, 'spawn protection');
});

test('the first enemy shots miss and attackers are limited', () => {
  const g = arena(); g.god = false;
  for (let i = 0; i < 6; i++) dummy(g, 600 + i * 20, 'fighter', { mt: 0 });
  let most = 0; const seen = [];
  for (let i = 0; i < 600; i++) {
    g.update(H, emptyInput());
    most = Math.max(most, g.b.en.filter(e => e.mode === B.AI.ATTACK).length);
    for (const b of g.bolts) if (b.side === 1 && b.dmg && !seen.includes(b)) seen.push(b);
  }
  assert.ok(most >= 1 && most <= T.attackTokens, `attackers ${most}`);
  assert.ok(seen.length > 0 && !seen[0].aimed);
});

test('leaving the arena turns the ship around', () => {
  const g = arena(); g.god = true; place(g, 0, 500, -3350);
  run(g, 8); assert.ok(Math.hypot(g.p.pos.x, g.p.pos.z) < g.S.radius + 200);
});

test('world transforms round-trip and collision matches the hulls', () => {
  for (let si = 0; si < 3; si++) {
    const S = W.SECTORS[si];
    assert.ok(!W.collide(si, 0, S.spawn[0], S.spawn[1], S.spawn[2], 50, {}), `spawn ${si} clear`);
    for (const c of S.caps) {
      const w = W.toWorld(c, [10, 20, 30]), l = W.toLocal(c, ...w);
      assert.ok(Math.hypot(l[0] - 10, l[1] - 20, l[2] - 30) < 1e-6);
      assert.ok(W.hullHit(c, c.x, c.y, c.z, 0, {}));
    }
    S.phases.forEach((ph, i) => { if (ph.kind === 'strike') assert.ok(W.subsOf(si).some(s => s.phase === i)); });
  }
  assert.ok(W.groundAt(W.COAST.fires[0][0], W.COAST.fires[0][2]) > 0);
});

test('the destroyer bridge is shielded until the generators fall', () => {
  const b = B.createBattle(1, 2), p = B.addPilot(b, 1); B.startStage(b, 2, 1); b.st = B.ST.FIGHT;
  const subs = W.subsOf(2), br = subs.find(s => s.kind === 'bridge');
  assert.equal(B.damage(b, p, B.R.subBase + br.i, 100), false);
  const kill = s => { while (b.subs[s.i].hp > 0) { p.budget = 1e4; B.damage(b, p, B.R.subBase + s.i, 500); } };
  subs.filter(s => s.kind === 'dome').forEach(kill);
  for (let i = 0; i < 400; i++) B.step(b, 1 / 60);
  assert.equal(b.ph, 2); kill(br); B.step(b, 1 / 60);
  assert.equal(b.st, B.ST.WON); assert.ok(b.dead & 1);
  for (let i = 0; i < 60 * (B.R.outroS + 1); i++) B.step(b, 1 / 60);
  assert.equal(b.n, 3);
});

test('running out of fighters loses the battle and retries it', () => {
  const b = B.createBattle(1, 1); B.addPilot(b, 1); b.st = B.ST.FIGHT;
  for (let i = 0; i < T.livesPerBattle; i++) B.command(b, 1, [B.OP.DOWN, 0, 0]);
  B.step(b, 0.1); assert.equal(b.st, B.ST.LOST);
  b.stT = 0; B.step(b, 0.1); assert.equal(b.n, 1); assert.equal(b.st, B.ST.INTRO);
});

test('battles are deterministic', () => {
  const f = () => { const g = new Game({ seed: 9, stage: 1 }), ap = new Autopilot(); for (let i = 0; i < 1200; i++) g.update(H, ap.fly(g, H)); return JSON.stringify(g.view); };
  assert.equal(f(), f());
});

for (let si = 0; si < 3; si++) test(`an autopilot can win ${W.SECTORS[si].name}`, () => {
  const g = new Game({ seed: 21 + si, stage: si }), ap = new Autopilot(); let end;
  for (let i = 0; i < 30 * 600 && !end; i++) { g.update(1 / 30, ap.fly(g, 1 / 30)); end = g.events.find(e => e.type === 'end'); g.events.length = 0; }
  assert.ok(end?.won, `won after ${g.time.toFixed(0)} s (phase ${g.view.ph}, ${g.view.pr}/${g.view.go})`);
});

test('the cruiser holds out long enough for a pilot to reach the bombers', () => {
  const g = new Game({ seed: 5, stage: 0, phase: 1 }); g.god = true;
  let t = 0; while (g.b.st !== B.ST.LOST && t < 200) { g.update(1 / 30, emptyInput()); g.events.length = 0; t += 1 / 30; }
  assert.equal(g.b.st, B.ST.LOST, 'ignored bombers eventually destroy the cruiser');
  assert.ok(t > 55, `cruiser lasted ${t.toFixed(0)} s`);
});

for (const seed of [13, 28, 39]) test(`an imperfect pilot can defend the cruiser (seed ${seed})`, () => {
  const g = new Game({ seed, stage: 0, phase: 1 }), ap = new Autopilot(0.8);
  for (let i = 0; i < 30 * 200 && g.b.st < B.ST.GAP; i++) { const I = ap.fly(g, 1 / 30); if (g.time % 5 > 3) I.fire = I.torpedo = false; g.update(1 / 30, I); g.events.length = 0; }
  assert.equal(g.b.st, B.ST.GAP);
});
