import test from 'node:test';
import assert from 'node:assert/strict';
import { actor, DT } from './rig.mjs';
import { Session, planFor, speedBonus, rankFor, RANKS } from '../../games/hands-on/js/goals.js';
import { Bot } from '../../games/hands-on/js/bot.js';
import { Drone, ARENA } from '../../games/hands-on/js/drone.js';
import { emptyInput } from '../../games/hands-on/js/actor.js';
import { Input, shapeStick, BINDINGS, keyName } from '../../games/hands-on/js/input.js';
import { T } from '../../games/hands-on/js/tuning.js';
import { TABLE_Y } from '../../games/hands-on/js/layout.js';
import { rng } from '../../games/hands-on/js/motion.js';

test('every evening has eight goals and visits every object', () => {
  assert.equal(planFor(0)[0].kind, 'pick');
  for (let r = 0; r < 12; r++) {
    const plan = planFor(r, rng(r + 1));
    assert.equal(plan.length, T.sessionGoals);
    const objs = new Set(plan.map(g => g.obj));
    for (const o of ['pad', 'mug', 'ball', 'drawer', 'lamp']) assert.ok(objs.has(o), o);
    for (const g of plan) assert.ok(g.need >= 1 && g.title.length > 3);
    assert.ok(!planFor(r, rng(r + 1), { assist: true }).some(g => g.kind === 'perfect'));
  }
});

test('speed bonus falls off with time and stays bounded', () => {
  assert.equal(speedBonus(0, 10), T.speedBonusMax);
  assert.equal(speedBonus(100, 10), 0);
  let last = Infinity;
  for (let s = 0; s < 30; s++) { const b = speedBonus(s, 10); assert.ok(b <= last && b % 5 === 0); last = b; }
});

test('scoring, streaks, trick cooldown and the score cap', () => {
  const s = new Session({ round: 0 });
  assert.equal(s.record({ type: 'ring' }).points, T.ringPoints);
  assert.equal(s.done, 0, 'other events do not advance the goal');
  const r = s.record({ type: 'held', obj: 'pad' });
  assert.equal(r.completed.length, 1);
  assert.equal(r.points, T.goalPoints + T.speedBonusMax);
  assert.equal(s.record({ type: 'flip' }).points, T.flipPoints);
  assert.equal(s.record({ type: 'flip' }).points, 0);
  s.update(T.flipCoolSec);
  assert.equal(s.record({ type: 'flip' }).points, T.flipPoints);
  assert.equal(s.record({ type: 'catch', grade: 'perfect', streak: 3 }).points, T.catchPoints + T.perfectPoints + 2 * T.streakStep);
  assert.equal(s.record({ type: 'catch', grade: 'good', streak: 500 }).points, T.catchPoints + T.streakCap * T.streakStep);
  s.add(1e9);
  assert.equal(s.score, T.maxScore);
  assert.equal(rankFor(0), RANKS[0][1]); assert.equal(rankFor(T.maxScore), RANKS.at(-1)[1]);
});

test('a dropped ball resets the streak goal; finished states settle', () => {
  const s = new Session({ round: 0 });
  s.index = s.goals.findIndex(g => g.kind === 'catch');
  s.record({ type: 'catch', grade: 'good', streak: 1 });
  assert.equal(s.goal.have, 1);
  s.record({ type: 'miss' });
  assert.equal(s.goal.have, 0);
  s.index = s.goals.findIndex(g => g.kind === 'drawer');
  const r = s.settle({ drawerOpen: true, lampOn: true });
  assert.equal(r.completed.length, 2);
  assert.ok(s.over);
  assert.equal(s.record({ type: 'ring' }).points, 0);
});

test('free play has no goals or score', () => {
  const s = new Session({ free: true });
  assert.equal(s.goal, null);
  const r = s.record({ type: 'ring' });
  assert.equal(r.points, 0); assert.ok(r.feat > 0);
});

test('the autopilot finishes every evening', () => {
  for (let r = 0; r < 8; r++) {
    const a = actor({ seed: r + 1 }), s = new Session({ round: r, rand: rng(r + 9) });
    const bot = new Bot(a, { follow: s, rand: rng(r + 3), pace: r % 2 ? 0.6 : 1 });
    let t = 0;
    while (!s.over && t < 180) {
      bot.update(DT); a.update(DT); s.update(DT); t += DT;
      for (const e of a.events) { bot.onEvent(e); s.record(e); }
      a.events.length = 0; s.settle(a);
    }
    assert.ok(s.over, `evening ${r} stuck on ${s.goal?.kind}`);
    assert.ok(s.score >= T.sessionGoals * T.goalPoints && s.score < T.maxScore);
  }
});

const fly = (d, sec, inp = {}) => { const i = { ...emptyInput(), ...inp }; for (let k = 0; k < sec / DT; k++) d.update(DT, i); return d.events.splice(0); };

test('the drone takes off, stays inside the arena and lands', () => {
  const d = new Drone(4);
  d.launch(); fly(d, 2.5);
  assert.ok(d.pos.y > TABLE_Y + 0.15);
  for (const inp of [{ lx: 1 }, { lx: -1 }, { ly: 1 }, { ly: -1 }, { rt: 1 }, { lt: 1 }, { lx: 1, ly: -1 }]) {
    fly(d, 4, inp);
    const r = Math.hypot(d.pos.x - ARENA.x, d.pos.z - ARENA.z);
    assert.ok(r <= T.droneArenaM + 1e-6 || Math.abs(d.pos.x - d.home.x) <= 0.121);
    assert.ok(d.pos.y <= TABLE_Y + T.droneMaxM + 1e-6 && d.pos.y >= TABLE_Y);
  }
  d.land();
  assert.ok(fly(d, 6).includes('landed'));
  assert.equal(d.state, 'docked');
});

test('rings, the beam and the magnet pulse', () => {
  const d = new Drone(5);
  d.launch(); fly(d, 2);
  for (const s of d.sparks) { s.alive = false; s.wait = 99; }
  d.pos.copy(d.ring.pos);
  assert.ok(fly(d, 0.05).includes('ring'));
  const s = d.sparks[0];
  s.alive = true; s.pos.copy(d.pos); s.pos.x += 0.18;
  assert.ok(!fly(d, 0.5, { rx: -1 }).includes('spark'), 'aiming away does nothing');
  assert.ok(fly(d, 1, { rx: 1 }).includes('spark'));
  s.alive = true; s.pulled = 0; s.pos.copy(d.pos); s.pos.z -= 0.2;
  assert.ok(d.trick(1));
  assert.ok(!d.trick(1));
  const ev = fly(d, 1);
  assert.ok(ev.includes('pulse') && ev.includes('cooldown') && ev.includes('spark'));
  fly(d, T.pulseCoolSec);
  assert.ok(d.trick(1));
});

test('new sparks appear away from the drone', () => {
  const d = new Drone(8); d.launch(); fly(d, 2);
  for (let i = 0; i < 20; i++) { d.spawnSpark(d.sparks[0]); assert.ok(d.sparks[0].pos.distanceTo(d.pos) > 0.15); }
});

test('input: dead zone, curve, newest key wins, remapping', () => {
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]);
  assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  const half = shapeStick(0.58, 0)[0];
  assert.ok(half > 0 && half < 0.5);
  assert.equal(new Set(BINDINGS.map(b => b[2])).size, BINDINGS.length);
  const i = new Input({}, () => {});
  i.press('left'); i.press('right');
  assert.equal(i.axis('left', 'right'), 1);
  i.lift('right');
  assert.equal(i.axis('left', 'right'), -1);
  for (let k = 0; k < 30; k++) i.sample(DT);
  assert.equal(i.axes.lx, -1);
  i.clear(); assert.equal(i.sample(DT).lx, 0);
  i.rebind({ act: 'KeyZ' });
  assert.equal(i.actionFor('KeyZ'), 'act'); assert.equal(i.actionFor('Space'), undefined);
  assert.equal(keyName('Digit3'), '3');
});
