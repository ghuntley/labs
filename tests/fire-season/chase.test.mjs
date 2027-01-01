import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/fire-season/src/tuning.js';
import { Chase, autopilot, makeTown, route } from '../../games/fire-season/src/chase.js';

const K = T.chase;
const steps = (c, sec, fn) => { for (let i = 0; i < Math.round(sec / K.stepSec); i++) { fn?.(c); c.step(); } };
const quiet = (o = {}) => { const c = new Chase({ seed: 5, ...o }); c.traffic = []; c.props = []; c.pickups = []; return c; };

test('the town is one connected street grid and cars start on bitumen', () => {
  for (let seed = 1; seed < 20; seed++) {
    const c = new Chase({ seed });
    assert.ok(c.onRoad(c.p.x, c.p.y) && c.onRoad(c.s.x, c.s.y));
    assert.equal(c.collideWorld(c.p), 0);
    assert.ok(makeTown(seed).nodes.every(n => n.links.length >= 2));
  }
});

test('throttle, steering, boost and braking respond at once', () => {
  const c = quiet();
  c.driveSuspect = () => {}; c.s.y = c.p.y + 400;
  const v0 = Math.hypot(c.p.vx, c.p.vy);
  c.input.gas = 1; c.step();
  assert.ok(c.p.speed > v0, 'accelerates on the first step');
  c.input.x = 1; steps(c, 0.1);
  assert.ok(c.p.a > 0.05);
  c.input.x = 0;
  const b = c.boost; c.input.boost = true; steps(c, 0.3);
  assert.ok(c.boosting && c.boost < b);
  c.input.boost = false; c.input.gas = 0; c.input.brake = 1;
  const fast = c.p.speed; steps(c, 0.2);
  assert.ok(c.p.speed < fast);
});

test('grass is slower than bitumen and walls stop the car', () => {
  const c = quiet();
  const pad = c.town.blocks.find(b => b.kind === 'paddock' || b.kind === 'park');
  assert.equal(c.surface(pad.x + pad.w / 2, pad.y + pad.h / 2), 'grass');
  const b = c.town.solids[0];
  Object.assign(c.p, { x: b.x - 5, y: b.y + b.h / 2, vx: 400, vy: 0 });
  assert.ok(c.collideWorld(c.p) > 300);
  assert.ok(c.p.x <= b.x - c.p.r + 0.01 && c.p.vx < 0);
});

test('sitting on the tail fills the bust meter; distance drains it', () => {
  const c = quiet();
  const pin = d => { c.s.x = c.p.x + d; c.s.y = c.p.y; c.s.vx = c.p.vx; c.s.vy = c.p.vy; };
  c.driveSuspect = () => pin(K.bustRadius - 10);
  steps(c, 1);
  const filled = c.bust;
  assert.ok(filled > 0 && c.close);
  c.driveSuspect = () => pin(K.bustRadius * 3);
  steps(c, 1);
  assert.ok(c.bust < filled && !c.close);
});

test('a ram adds bust, freezes briefly and respects its cooldown', () => {
  const c = quiet();
  c.driveSuspect = () => {};
  const hit = () => { Object.assign(c.s, { x: c.p.x + 30, y: c.p.y, vx: 100, vy: 0, a: 0 }); Object.assign(c.p, { vx: 400, vy: 0, a: 0 }); c.step(); };
  hit();
  assert.equal(c.rams, 1);
  assert.ok(c.bust >= K.bustPerRam && c.freeze > 0);
  const t = c.time; c.step(); assert.equal(c.time, t, 'hit stop holds the clock');
  steps(c, K.hitStopSec + 0.05); hit();
  assert.equal(c.rams, 1);
});

test('wanted level climbs over time up to five stars', () => {
  const c = quiet({ stars: 4 });
  c.addHeat(1.01); assert.equal(c.stars, 5);
  c.addHeat(5); assert.equal(c.stars, 5);
  const d = quiet(); d.addHeat(0.5); assert.equal(d.stars, 1);
});

test('running out of time or losing them ends the pursuit', () => {
  const c = quiet(); c.left = 0.05; steps(c, 0.2);
  assert.equal(c.state, 'lost');
  const d = quiet(); d.driveSuspect = () => { d.s.x = d.p.x + K.escapeDist + 100; d.s.y = d.p.y; };
  d.collideWorld = () => 0;
  steps(d, K.escapeSec + 0.2);
  assert.equal(d.state, 'lost');
  assert.ok(quiet({ assist: true }).limit > K.limitSec);
});

test('the same seed and inputs replay exactly, and suspects can be caught', () => {
  const play = seed => { const c = new Chase({ seed, stars: 2 }); let n = 0; while (c.state === 'run' && n++ < 5000) { autopilot(c); c.step(); } return c; };
  const a = play(31), b = play(31);
  assert.equal(a.p.x, b.p.x); assert.equal(a.time, b.time);
  let caught = 0;
  for (const seed of [31, 62, 93, 124, 155]) if (play(seed).state === 'caught') caught++;
  assert.ok(caught >= 4, `caught ${caught}/5`);
  const c = new Chase({ seed: 8 });
  const far = c.town.nodes.at(-1); c.s.x = far.x - 100; c.s.y = far.y; c.s.from = far.id - 1; c.s.to = far.id;
  assert.ok(route(c).length > 2);
});
