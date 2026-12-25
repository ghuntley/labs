import test from 'node:test';
import assert from 'node:assert/strict';
import { track, rise, place, sector, chunk, origin, scatter, CHUNK, STRIDE, DESCENT } from '../../games/skyspine/js/course.js';
import { racer, step, pace, pacers, score, collision, rank, distance } from '../../games/skyspine/js/race.js';
import { encode } from '../../games/skyspine/js/net.js';
import { registry } from '../../services/realtime/registry.mjs';
import { windowPool } from '../../games/skyspine/js/geometry.js';

const dt = 1 / 120;
test('absolute, seekable metre spline: seam continuity, tangent and local precision at distance', () => {
  for (const id of [0, 1, 8, 80, 400, 10001, 8_000_000]) {
    const start = id * CHUNK, base = origin(id);
    assert.equal(sector(start - 0.001), id - 1);
    assert.equal(sector(start), id);
    assert.equal(track(start).x, 0);
    assert.equal(track(start).z + id * STRIDE, 0);
    assert.ok(Math.abs(track(start).y + id * DESCENT) < 2.1);
    assert.ok(Math.abs(track(start - 0.001).grade - track(start + 0.001).grade) < 0.002);
    for (let s = start - 1; s < start + CHUNK; s += 0.25) {
      const a = track(s), b = track(s + 0.01), edge = place(s, 1), local = place(s, 1, 0, base);
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.01) < 0.00002);
      assert.ok(Math.abs((edge.x - a.x) * (b.x - a.x) + (edge.z - a.z) * (b.z - a.z)) < 0.00003);
      assert.ok(Math.abs(a.y - b.y) < 0.018 && Math.abs(a.yaw - b.yaw) < 0.002);
      assert.ok(a.width > 0.75 && a.edge > a.width);
      for (const key of ['y', 'z']) {
        assert.ok(Math.abs(local[key]) < CHUNK);
        assert.ok(Math.abs(Math.fround(local[key]) + base[key] - edge[key]) < 0.00001);
      }
    }
  }
  assert.notDeepEqual(track(1200), track(2400));
  assert.equal(distance(999.99), '999 m');
  assert.equal(distance(50001.8), '50.001 km');
});

test('eviction and random access cannot change bends, lip positions, obstacles or jump sequence', () => {
  const samples = id => [chunk(id), track(id * CHUNK + 15.342), place(id * CHUNK + 45, -0.86)];
  const before = [0, 4, 57, 400, 40_000_000].map(samples);
  const features = new Set();
  for (let i = 0; i < 256; i++) {
    const c = chunk(i);
    features.add(c.kind);
    assert.ok(c.lip > c.start + 40 && c.lip < c.start + 65);
    assert.equal(track(c.lip + 5).gap, !!c.gap);
    assert.equal(track(c.lip - 4).timber, c.wood);
    assert.ok(track(c.lip + 30).width > 1.41);
  }
  assert.deepEqual([...features].sort(), ['Canyon gap', 'Dirt kicker', 'Step-down', 'Tabletop', 'Timber kicker']);
  for (const entry of before.reverse()) assert.deepEqual(samples(entry[0].id), entry);
});

test('streaming ring only builds entering chunks and immediately recycles on seeks or restart', () => {
  const loaded = [], active = new Map();
  const pool = windowPool(1, 3, (_, slot) => ({ fill(id) { loaded.push(id); }, update(id) { active.set(slot, id); } }));
  for (const id of [0, 0, 1, 2, 400, 400, 0]) {
    pool(id);
    assert.deepEqual([...active.values()].sort((a, b) => a - b), [id - 1, id, id + 1, id + 2, id + 3]);
  }
  assert.equal(loaded.length, 17);
});

test('berms bank uphill outside; countersteering, drifting and speed scoring respond', () => {
  for (const s of [7, 19]) {
    const p = track(s), dir = Math.sign(p.curve);
    assert.ok(Math.abs(p.bank) > 0.4);
    assert.ok(rise(p, -dir * p.width) - rise(p, dir * p.width) > 0.51);
    const r = { ...racer(s), v: 23 }, coasting = { ...r }, drift = { ...r };
    const keys = dir > 0 ? { right: true } : { left: true };
    for (let i = 0; i < 17; i++) {
      step(r, keys, dt); step(coasting, {}, dt); step(drift, { ...keys, brake: true }, dt);
    }
    assert.ok(r.v > coasting.v && r.x * dir > coasting.x * dir);
    assert.ok(drift.drift && drift.dust === 1 && drift.v < r.v && drift.style > 0);
    assert.ok(score(r) > 10 * r.s);
  }
});

test('pump, whip, in-flight brake/tuck pitch, hang time and landing compression', () => {
  function jump(keys) {
    const r = { ...racer(chunk(0).lip - 2), v: 23 };
    let high = 0, pitch = 0;
    for (let i = 0; !r.land && i < 400; i++) {
      step(r, { ...keys, hop: keys.hop && !i, right: keys.hop && i > 54 && i < 104 }, dt);
      high = Math.max(high, r.air); pitch = Math.max(pitch, r.pitch);
    }
    assert.equal(r.air, 0); assert.equal(r.falls, 0);
    assert.ok(r.land > 0.9 && r.airtime > 1.9 && high > 6);
    return { high, pitch, r };
  }
  const plain = jump({}), pumped = jump({ hop: true });
  assert.ok(pumped.high > plain.high && pumped.r.style > plain.r.style + 300);
  assert.match(pumped.r.bonus, /Big air · Whip/);
  assert.ok(jump({ brake: true }).pitch > jump({ tuck: true }).pitch + 0.28);
  for (let i = 0; i < 45; i++) step(plain.r, {}, dt);
  assert.equal(plain.r.land, 0);
});

test('even a slow roll clears a real canyon gap and step-down; no lost takeoffs at high speed', () => {
  for (const id of [1, 2, 400, 401, 402, 1200]) for (const v of [5, 30]) {
    const c = chunk(id), r = { ...racer(c.lip - 0.013), v };
    for (let i = 0; i < 420 && !r.land; i++) {
      step(r, { brake: v === 5 }, dt);
      if (track(r.s).gap) assert.ok(r.air > 0);
      assert.ok(r.air < 25 && !r.crash);
    }
    assert.equal(r.jumps, 1); assert.ok(r.land && r.s > c.lip + c.gap);
  }
});

test('rock, sheep, cliff wall and falls reset once at the same chainage, with immunity', () => {
  const sheep = chunk(4).flock[0], rock = chunk(0).rocks[0];
  assert.ok(Math.abs(scatter(sheep, sheep.s)) > 0.8);
  assert.equal(collision({ ...racer(rock[0]), x: rock[1], air: 1 }, track(rock[0])), '');
  for (const [s, x, reason] of [[...rock, 'Rock strike'], [sheep.s, sheep.x + scatter(sheep, sheep.s), 'Sheep crossing'],
    [264, -1.81, 'Limestone'], [50001, 3.84, 'Off the ridge']]) {
    const r = { ...racer(s), x };
    step(r, {}, dt);
    assert.equal(r.bonus, reason); assert.ok(r.crash > 1);
    const stopped = r.s;
    while (r.crash) step(r, {}, dt);
    assert.equal(r.s, stopped); assert.equal(r.x, 0);
    assert.ok(r.immunity && r.v > 0 && r.time > 1 && r.falls === 1);
  }
});

test('uninterrupted 50 km descent sends valid snapshots and clears every automatic takeoff', () => {
  const { validate } = registry.get('skyspine').liveModes['ridge-v1'];
  const r = racer();
  let previous, splits = 0;
  for (let tick = 0; r.s < 50_000 && tick < 120 * 3300; tick++) {
    const c = chunk(sector(r.s));
    step(r, { hop: c.id % 3 === 2 && c.lip - r.s < 4 && c.lip > r.s }, dt);
    if (r.s >= (splits + 1) * 1000) splits++;
    if (tick % 12) continue;
    const state = encode(r, 1);
    assert.ok(validate(state, previous));
    previous = state;
  }
  assert.equal(splits, 50);
  assert.equal(r.jumps, 50_000 / CHUNK);
  assert.ok(r.airtime > 650 && r.style > 100_000 && score(r) > 650_000);
});

test('repeatable real runs beyond the sprint, AI pack, valid wire poses, score and tuck advantage', () => {
  const { validate } = registry.get('skyspine').liveModes['ridge-v1'];
  const runs = [false, false, true].map(tuck => {
    const r = racer(), bots = pacers();
    let prev;
    for (let i = 0; r.s < 2500 && i < 120 * 180; i++) {
      const priorScore = score(r);
      step(r, { tuck }, dt);
      bots.forEach((b, j) => pace(b, j, r, dt));
      const state = encode(r, 1);
      assert.ok(validate(state, prev));
      assert.ok(score(r) >= priorScore);
      prev = state;
    }
    assert.ok(r.s >= 2500 && r.jumps === 20 && r.airtime > 30);
    assert.ok(bots.every(b => Math.abs(b.s - r.s) < 50));
    assert.ok(rank(r, bots) >= 1 && rank(r, bots) <= 4);
    return r;
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.ok(score(runs[2]) > score(runs[0]) && runs[2].time < runs[0].time);
});
