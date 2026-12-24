import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, tick, waterForces, wave, deck, ramp, pier, wreckRate } from '../../games/hydroplane/js/physics.js';
import { cars, tune, resultOf, showdownGap } from '../../games/hydroplane/js/garage.js';

function drive(car, gap, input) {
  const s = launch(car, gap), phases = new Set();
  let boost = s.boost, distance = 0;
  for (let i = 0; !s.finished && i < 7200; i++) {
    phases.add(s.phase);
    tick(s, typeof input === 'function' ? input(s) : input);
    assert.ok(s.boost <= boost && s.boost >= 0);
    assert.ok(s.distance >= distance && s.distance <= gap);
    assert.ok(Math.abs(s.y) < 20 && Math.abs(s.x) < 200);
    boost = s.boost; distance = s.distance;
  }
  assert.ok(s.finished);
  const last = structuredClone(s);
  tick(s, { gas: true, boost: true, steer: 1 });
  assert.deepEqual(s, last);
  return { ...s, phases: [...phases], result: resultOf(s) };
}

test('dynamic pressure, area, immersion, trim, and mass govern planing', () => {
  const car = tune(0), forces = (v, pitch = 6, depth = .1) => waterForces(car, v, pitch, depth);
  assert.deepEqual(forces(40, 6, -.1), { lift: 0, drag: 0 });
  assert.deepEqual(forces(0), { lift: 0, drag: 0 });
  assert.ok(forces(60).lift > 9.81 && forces(20).lift < 9.81);
  assert.equal(forces(60).lift, 4 * forces(30).lift);
  assert.equal(forces(60).drag, 4 * forces(30).drag);
  assert.ok(forces(60, -4).drag > forces(60).drag);
  assert.ok(forces(60, 18).lift < forces(60).lift);
  assert.ok(forces(60, 6, .42).drag > 2 * forces(60).drag);
  assert.equal(waterForces({ ...car, mass: 2 * car.mass }, 60, 6, .1).lift, forces(60).lift / 2);
  assert.notEqual(wave(10, 2), wave(10, 3));
});

test('rolling launch coasts to a sink; holding gas skips onto the ferry and shreds the chassis', () => {
  const idle = drive(tune(0), 90, {}), win = drive(tune(0), 90, { gas: true });
  assert.deepEqual(idle.phases, ['pier', 'skim', 'sink']);
  assert.ok(idle.y < -3 && idle.speed < 1 && idle.result.metres > 0 && idle.result.metres < 90);
  assert.equal(idle.result.wreck, 0);
  assert.deepEqual(win.phases, ['pier', 'skim', 'ramp', 'fly', 'wreck']);
  assert.equal(win.reason, 'Pillar smash');
  assert.ok(win.result.landed && win.result.wreck > 0 && win.parts > 1 && win.hits >= 1);
  assert.ok(win.skips >= 2 && win.air > 0 && win.y >= deck && win.d > 90 + ramp);
  assert.ok(win.peak > idle.peak);
  assert.equal(wreckRate(0), 0);
  assert.ok(wreckRate(.2) < wreckRate(2));
});

test('NOS trades limited fuel for distance, and timing at the water beats premature deployment', () => {
  const dry = drive(tune(0), 225, { gas: true });
  const boosted = drive(tune(0), 225, s => ({ gas: true, boost: s.d >= 0 }));
  const early = drive(tune(0), 225, { gas: true, boost: true });
  assert.equal(dry.reason, 'Lost lift');
  assert.ok(boosted.result.landed && !boosted.boost);
  assert.ok(early.distance < boosted.distance);
  assert.equal(dry.boost, dry.car.boostTime);
});

test('opposite trim torques cause dives or backflips; steering can miss ramp or pier', () => {
  const car = tune(0);
  assert.equal(drive(car, 90, { gas: true, trim: 1 }).reason, 'Backflip');
  assert.equal(drive(car, 90, { gas: true, trim: -1 }).reason, 'Nose dive');
  const miss = drive(car, 90, s => ({ gas: true, steer: s.d >= 0 ? 1 : 0 }));
  assert.equal(miss.reason, 'Missed ramp');
  assert.equal(miss.result.landed, false);
  const off = drive(car, 90, { steer: -1 });
  assert.equal(off.reason, 'Off the pier');
  assert.equal(off.result.metres, 0);
  assert.ok(off.d > -pier && off.x < 0);
});

test('all stock cars can board with a well-timed boost, but their passive showdown outcomes differ', () => {
  const marks = [];
  for (let i = 0; i < cars.length; i++) {
    const s = drive(tune(i), showdownGap, state => ({ gas: true, boost: state.d > -2 }));
    assert.ok(s.result.landed, cars[i].name);
    assert.ok(s.parts <= 8 && s.distance === showdownGap);
    marks.push(drive(tune(i), showdownGap, {}).result.landed);
  }
  assert.deepEqual(marks.slice(0, 3), [false, true, false]);
});

test('the deck collision envelope covers the wall, deck and roof as well as pillars', () => {
  for (const [x, y, d, reason] of [[7.6, 4, 4, 'Wall smash'], [0, deck, 5, 'Deck slam'], [0, deck + 5.5, 7, 'Roof strike']]) {
    const s = Object.assign(launch(tune(1), 90), { phase: 'fly', x, y, speed: 60, d: 90 + ramp + d });
    tick(s, {});
    assert.equal(s.reason, reason);
    assert.ok(s.impact && s.parts);
  }
});

test('points include skips, metres, air, detached parts, impact severity and flips', () => {
  const s = drive(tune(1), 90, { gas: true });
  const value = override => resultOf({ ...s, ...override }).score;
  for (const key of ['distance', 'skips', 'air', 'parts', 'impact', 'flips'])
    assert.ok(value({ [key]: s[key] + 1 }) > value({}), key);
  assert.equal(resultOf({ ...s, phase: 'sink' }).wreck, 0);
  assert.ok(s.result.cash > 0 && s.result.cash <= s.result.score);
});
