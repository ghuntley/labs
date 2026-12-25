import test from 'node:test';
import assert from 'node:assert/strict';
import { track, rise, place, sector, chunk, origin, scatter, CHUNK, STRIDE, DESCENT } from '../../games/skyspine/js/course.js';
import { racer, step, pace, pacers, score, collision, rank, distance, comboName, comboScore, MAX_SPEED } from '../../games/skyspine/js/race.js';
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

test('berms bank uphill outside; analogue countersteering progressively changes line, grip and speed', () => {
  for (const s of [7, 19]) {
    const p = track(s), dir = Math.sign(p.curve);
    assert.ok(Math.abs(p.bank) > 0.4);
    assert.ok(rise(p, -dir * p.width) - rise(p, dir * p.width) > 0.51);
    let previous;
    for (const amount of [0, 0.125, 0.35, 0.65, 1]) {
      const r = { ...racer(s), v: 23 };
      for (let i = 0; i < 17; i++) step(r, { steer: dir * amount }, dt);
      assert.ok(score(r) > 10 * r.s && !r.style);
      if (previous) {
        assert.ok(r.steer * dir > previous.steer * dir && r.x * dir > previous.x * dir);
        assert.ok(r.v > previous.v);
      }
      previous = r;
    }
  }
});

test('light centering leaves room to choose a line; acceleration and maximum speed stay controlled', () => {
  const r = { ...racer(25), x: 0.9 }, start = racer();
  for (let i = 0; i < 60; i++) {
    step(r, {}, dt); step(start, {}, dt);
  }
  assert.ok(r.x > 0.68 && r.x < 0.9, r.x);
  assert.ok(start.v > 10 && start.v < 13);
  assert.equal(MAX_SPEED, 25);
  const fast = { ...racer(chunk(1).lip - 0.01), v: 30, charge: 1 };
  step(fast, { jump: true }, dt);
  assert.equal(fast.v, MAX_SPEED);
});

test('hold preloads without leaving the trail; one release gives a smoothly graduated ollie, never a double jump', () => {
  const peaks = [0, 21, 42, 63, 84, 120].map(ticks => {
    const r = racer();
    for (let i = 0; i < ticks; i++) step(r, { tuck: true }, dt);
    assert.ok(!r.air && Math.abs(r.charge - Math.min(1, ticks / 84)) < 1e-9);
    // Compare springs at exactly the same chainage and speed.
    Object.assign(r, { s: 0, v: 10, x: 0, vx: 0 });
    step(r, { jump: true }, dt);
    assert.ok(r.air && !r.tuck && !r.charge);
    const v = r.vy;
    step(r, { jump: true }, dt);
    assert.ok(r.vy < v);
    let peak = r.air;
    while (r.air) { step(r, {}, dt); peak = Math.max(peak, r.air); }
    return peak;
  });
  assert.ok(peaks[0] > 0.7 && peaks[4] > peaks[0] * 2);
  for (let i = 1; i <= 4; i++) assert.ok(peaks[i] > peaks[i - 1]);
  assert.equal(peaks[4], peaks[5]);
});

test('pump, whip, in-flight tuck pitch, hang time and landing compression', () => {
  function jump(keys, charge = -1) {
    const r = { ...racer(chunk(0).lip - 2), v: 21, charge: Math.max(0, charge) };
    let high = 0, pitch = 0;
    for (let i = 0; !r.land && i < 400; i++) {
      step(r, { ...keys, jump: charge >= 0 && !i, steer: charge > 0 && i > 54 && i < 104 ? 1 : 0 }, dt);
      if (!i && charge >= 0) assert.ok(r.pump && !r.air);
      high = Math.max(high, r.air); pitch = Math.max(pitch, r.pitch);
    }
    assert.equal(r.air, 0); assert.equal(r.falls, 0);
    assert.ok(r.land > 0.9 && r.airtime > 1.9 && high > 6);
    return { high, pitch, r };
  }
  const plain = jump({}), tapped = jump({}, 0), half = jump({}, 0.5), pumped = jump({}, 1);
  assert.ok(pumped.high > half.high && half.high > tapped.high && tapped.high > plain.high);
  assert.ok(pumped.r.v > tapped.r.v && tapped.r.v > plain.r.v && pumped.r.style > plain.r.style + 300);
  assert.match(pumped.r.bonus, /Big air · Whip/);
  assert.ok(plain.pitch > jump({ tuck: true }).pitch + 0.15);
  for (let i = 0; i < 45; i++) step(plain.r, {}, dt);
  assert.equal(plain.r.land, 0);
});

test('a buffered pump survives a slow approach and is consumed only once', () => {
  const c = chunk(1), r = { ...racer(c.lip - 8.9), v: 5, charge: 1 };
  step(r, { jump: true }, dt);
  while (!r.air && r.time < 2) step(r, {}, dt);
  assert.ok(r.air && !r.pump && r.time > 1 && r.jumps === 1);
  assert.equal(r.style, 250);
});

test('every feature clears with metres to spare at minimum speed and speed cap, without tuck', () => {
  for (const id of [...Array(120).keys(), 400, 401, 402, 1200, 8_000_000]) for (const v of [5, MAX_SPEED]) {
    const c = chunk(id), r = { ...racer(c.lip - 0.013), v };
    for (let i = 0; i < 420 && !r.land; i++) {
      step(r, {}, dt);
      if (track(r.s).gap) assert.ok(r.air > 0);
      assert.ok(r.air < 25 && !r.crash);
    }
    assert.equal(r.jumps, 1); assert.ok(r.land && r.s > c.lip + c.gap + 6 && r.airtime > 1.5);
  }
});

test('a combined tap selects two independent moves by dominant axis and banks only on landing', () => {
  for (const [direction, flip, stunt] of [
    [{}, 'backflip', 'tailwhip'], [{ steer: -0.25 }, 'backflip', 'tailwhip'],
    [{ tuck: true }, 'frontflip', 'tailwhip'], [{ stickY: -1 }, 'frontflip', 'barspin'],
    [{ steer: -0.5, stickY: 0.8 }, 'backflip', 'noHander'],
    [{ steer: -1 }, 'corkLeft', 'tabletop'], [{ steer: 0.7, stickY: -0.4 }, 'corkRight', 'superman'],
  ]) {
    const r = { ...racer(chunk(0).lip - 0.01), v: 18 };
    step(r, { flipTap: direction, trickTap: direction }, dt);
    assert.equal(r.flip, flip); assert.equal(r.trick, stunt);
    for (let i = 0; i < 84; i++) step(r, {}, dt);
    assert.ok(r.air && r.flip && !r.trick && r.phase === 0 && r.flipPhase > 0.6 && !r.style);
    assert.deepEqual(r.combo, [flip, stunt]);
    while (r.air) step(r, {}, dt);
    assert.equal(r.bank, comboScore([flip, stunt]));
    assert.equal(r.bonus, comboName([flip, stunt]));
    assert.ok(!r.crash && r.style > r.bank && !r.combo.length && !r.flip && !r.trick);
  }
  assert.equal(comboName(['backflip', 'tailwhip']), 'Backflip + Tailwhip');
});

test('re-taps queue a second rotation and an alternate directional stunt without interrupting either', () => {
  const r = { ...racer(chunk(0).lip - 0.01), v: 18 };
  for (let i = 0; i < 50; i++) step(r, { flip: true, trick: true, steer: 0, trickTap: i === 0 && { steer: -1 } }, dt);
  step(r, { flipTap: {}, trickTap: { steer: -1 } }, dt);
  assert.equal(r.trick, 'tabletop'); assert.ok(r.flipPhase > 0.4);
  for (let i = 0; i < 65; i++) step(r, {}, dt);
  assert.ok(r.flip === 'backflip' && r.flipPhase < 0.1 && r.trick === 'nacNac');
  assert.deepEqual(r.combo, ['backflip', 'tabletop', 'nacNac', 'backflip']);
  while (r.air) step(r, {}, dt);
  assert.equal(r.bank, (500 + 250 + 325 + 500) * 4);
  assert.match(r.bonus, /Double Backflip/);
});

test('holding links stunts without banking points early', () => {
  const r = { ...racer(chunk(0).lip - 0.01), v: 17, charge: 1 };
  step(r, { jump: true, trick: true }, dt);
  const moves = [], pump = r.style;
  let speed;
  while (r.air) {
    if (r.trick && r.trick !== moves[moves.length - 1]) moves.push(r.trick);
    assert.equal(r.style, pump);
    assert.equal(score(r), Math.round(10 * r.s + r.speedPoints + pump));
    speed = r.v;
    step(r, { trick: true }, dt);
  }
  assert.deepEqual(moves, ['tailwhip', 'barspin', 'tabletop', 'superman']);
  assert.equal(r.bank, (350 + 200 + 250 + 400) * 4);
  assert.ok(r.style > r.bank + pump && r.v > speed + 1 && r.v <= MAX_SPEED);
  assert.equal(r.bankCount, 4);
  assert.equal(r.bonus, 'Tabletop + Superman');
  const banked = r.style;
  for (let i = 0; i < 20; i++) step(r, { trick: true }, dt);
  assert.equal(r.style, banked);
  assert.ok(!r.trick && !r.combo.length);
});

test('holding stops at a safe double flip; tapping again late risks the whole chain', () => {
  const safe = { ...racer(chunk(0).lip - 0.01), v: 18 }, held = { flip: true };
  for (let i = 0; i < 225; i++) step(safe, held, dt);
  assert.ok(safe.air && !safe.flip && !safe.style);
  assert.deepEqual(safe.combo, ['backflip', 'backflip']);
  const late = structuredClone(safe);
  step(late, { flipTap: {} }, dt);
  assert.equal(late.flip, 'backflip');
  while (safe.air) step(safe, held, dt);
  while (late.air) step(late, {}, dt);
  assert.equal(safe.bank, 2000);
  assert.equal(safe.bonus, 'Double Backflip');
  assert.ok(!safe.crash && safe.style > safe.bank);
  assert.equal(late.bonus, 'Bailed flip');
  assert.ok(late.falls === 1 && !late.style && !late.bank && !late.combo.length);
});

test('late flips bail once, near-complete rotations auto-level, and a rock strike cannot bank a combo', () => {
  function touchdown(phase, rock = false) {
    const [s, x] = chunk(0).rocks[0];
    const r = { ...racer(rock ? s : 86), x: rock ? x : 0, style: 720, flight: 2, air: 0.01, vy: -19,
      combo: ['barspin', 'backflip', 'noHander'], flip: 'backflip', flipPhase: phase, trick: 'noHander', phase: 0.2 };
    step(r, {}, dt);
    assert.ok(!r.air && !r.combo.length && !r.trick && !r.phase && !r.flip && !r.flipPhase);
    return r;
  }
  const bail = touchdown(0.52);
  assert.ok(bail.crash && !bail.bank && bail.style === 720);
  assert.equal(bail.bonus, 'Bailed flip');
  while (bail.crash) step(bail, {}, dt);
  assert.equal(bail.falls, 1);
  assert.equal(bail.style, 720);
  assert.equal(touchdown(0.86).bank, (200 + 500) * 2);
  assert.equal(touchdown(0.03).bank, 200);
  const rock = touchdown(0.97, true);
  assert.ok(rock.crash && !rock.bank && rock.style === 720 && rock.bonus === 'Rock strike');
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
    step(r, {}, dt);
    if (r.s >= (splits + 1) * 1000) splits++;
    if (tick % 12) continue;
    const state = encode(r, 1);
    assert.ok(validate(state, previous));
    previous = state;
  }
  assert.equal(splits, 50);
  assert.equal(r.falls, 0);
  assert.ok(r.peak < MAX_SPEED);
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
    assert.ok(bots.every(b => Math.abs(b.s - r.s) < 50 && b.v <= MAX_SPEED));
    assert.ok(rank(r, bots) >= 1 && rank(r, bots) <= 4);
    return r;
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.ok(score(runs[2]) > score(runs[0]) && runs[2].time < runs[0].time);
});
