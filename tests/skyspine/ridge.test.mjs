import test from 'node:test';
import assert from 'node:assert/strict';
import { track, rise, place, sector, DROP, SECTORS, KICKER, LENGTH, rocks, flock, scatter } from '../../games/skyspine/js/course.js';
import { racer, step, pace, pacers, score, collision, rank } from '../../games/skyspine/js/race.js';
import { encode } from '../../games/skyspine/js/net.js';
import { registry } from '../../services/realtime/registry.mjs';

const dt = 1 / 120;
test('continuous metre spline and orthogonal trail with seven successive downhill sectors', () => {
  assert.equal(DROP, 401);
  assert.equal(LENGTH, 1200);
  assert.equal(SECTORS.length, 7);
  for (const [i, [s]] of SECTORS.entries()) {
    assert.equal(sector(s), i);
    assert.ok(track(s).y > track(SECTORS[i + 1]?.[0] ?? LENGTH).y);
  }
  for (let s = 0; s <= LENGTH; s += 0.25) {
    const a = track(s), b = track(s + 0.01), edge = place(s, 1);
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.01) < 0.00002);
    assert.ok(Math.abs((edge.x - a.x) * (b.x - a.x) + (edge.z - a.z) * (b.z - a.z)) < 0.00002);
    assert.ok(Math.abs(a.y - b.y) < 0.01 && Math.abs(a.yaw - b.yaw) < 0.001);
    assert.ok(a.width > 0.75 && a.edge > a.width + 0.5);
  }
  assert.ok(track(KICKER - 2).grade > 0);
});

test('both switchbacks bank uphill on the outside; countersteering reduces drift and gains speed', () => {
  for (const s of [165, 248]) {
    const p = track(s), dir = Math.sign(p.curve);
    assert.ok(Math.abs(p.bank) > 0.66);
    assert.ok(rise(p, -dir * p.width) - rise(p, dir * p.width) > 0.8);
    const r = { ...racer(s), v: 23 }, coasting = { ...r }, drift = { ...r };
    const keys = dir > 0 ? { right: true } : { left: true };
    for (let i = 0; i < 27; i++) {
      step(r, keys, dt); step(coasting, {}, dt); step(drift, { ...keys, brake: true }, dt);
    }
    assert.ok(r.v > coasting.v && r.x * dir > coasting.x * dir);
    assert.ok(drift.drift && drift.dust === 1 && drift.v < r.v && drift.style > 0);
  }
});

test('kicker, pump and whip: more height and style, then a clean landing', () => {
  const riders = [false, true].map(pumped => {
    const r = { ...racer(KICKER - 2), v: 24 };
    let high = 0, pitch = 0;
    for (let i = 0; i < 300; i++) {
      step(r, { hop: pumped && i === 0, right: pumped && i > 34 && i < 94 }, dt);
      high = Math.max(high, r.air); pitch = Math.max(pitch, r.pitch);
    }
    assert.equal(r.air, 0); assert.equal(r.falls, 0);
    assert.ok(pitch > 0.37 && high > 3);
    return { high, r };
  });
  assert.ok(riders[1].high > riders[0].high && riders[1].r.style > riders[0].r.style + 300);
  assert.match(riders[1].r.bonus, /Whip/);
});

test('rock, sheep, limestone and falls reset once at the same chainage, with immunity', () => {
  const sheep = flock[0];
  assert.equal(flock.length, 26);
  assert.ok(Math.abs(scatter(sheep, sheep.s)) > 0.8);
  const [s, x] = rocks[0];
  assert.equal(collision({ ...racer(s), x, air: 1 }, track(s)), '');
  for (const [s, x, reason] of [[...rocks[0], 'Rock strike'], [sheep.s, sheep.x + scatter(sheep, sheep.s), 'Sheep crossing'],
    [408, -1.7, 'Limestone'], [62, 3.84, 'Off the ridge']]) {
    const r = { ...racer(s), x };
    step(r, {}, dt);
    assert.equal(r.bonus, reason); assert.ok(r.crash > 1);
    const stopped = r.s;
    while (r.crash) step(r, {}, dt);
    assert.equal(r.s, stopped); assert.equal(r.x, 0);
    assert.ok(r.immunity && r.v > 0 && r.time > 1 && r.falls === 1);
  }
});

test('repeatable real runs, AI pack, tuck advantage, valid wire poses including wipeouts and finalization', () => {
  const { validate } = registry.get('skyspine').liveModes['ridge-v1'];
  const runs = [false, false, true].map(tuck => {
    const r = racer(), bots = pacers();
    let prev;
    for (let i = 0; !r.finished && i < 120 * 100; i++) {
      step(r, { tuck }, dt);
      bots.forEach((b, j) => pace(b, j, r, dt));
      const state = encode(r, 1);
      assert.ok(validate(state, prev));
      prev = state;
    }
    assert.equal(r.s, LENGTH);
    assert.ok(bots.every(b => b.s > 1100 && b.s <= LENGTH));
    assert.ok(rank(r, bots) >= 1 && rank(r, bots) <= 4);
    const finished = { ...r };
    step(r, {}, dt);
    assert.deepEqual(r, finished);
    return r;
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.ok(score(runs[2]) > score(runs[0]));
});
