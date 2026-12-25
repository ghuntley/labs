import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AXLE,
  WHEEL,
  WATER,
  course,
  heightAt,
  floorAt,
  pointOn,
  sweetSpot,
  local,
  clearance,
  contact,
  rider,
  step,
  cue,
  range,
  bestOf,
  records,
  timeScore,
  waterEntry,
  STEP,
} from '../../games/million-jump/js/course.js';
import { Peer, encode } from '../../games/million-jump/js/net.js';
import { T, vec, orientation } from '../../games/million-jump/js/geometry.js';
import { skater } from '../../games/million-jump/js/skater.js';
import { registry } from '../../services/realtime/registry.mjs';
import { gestures } from './gestures.mjs';

const rules = registry.get('million-jump');
const mode = rules.liveModes['basin-v1'];
const board = rules.boards['clean-v1'];

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);

test('two downhill pink arrows, opposing green banks, three straight boxes and the dock', () => {
  assert.deepEqual(
    course.map(p => p.shape),
    ['ramp', 'circle', 'circle', 'pill', 'pill', 'rail', 'rail', 'rail', 'dock'],
  );
  assert.deepEqual(
    course.slice(1, 8).map(p => [p.top, p.wall].join('/')),
    ['pink/green', 'pink/green', 'green/purple', 'green/purple', 'purple/green', 'purple/green', 'purple/green'],
  );
  for (const p of course) {
    if (p.id) near(p.start - course[p.id - 1].end, p.gap);
    assert.ok(clearance(p, p.x, p.end + 0.03) < 0);
    near(clearance(p, p.x, p.s), Math.min(p.width, p.length) / 2);
    if (p.id >= 1 && p.id <= 4) {
      assert.ok(p.forward.x * p.x < 0 && p.forward.y < 0);
      assert.ok(p.right.y * p.x > 0 && p.normal.x * p.x < 0);
      near((Math.acos(p.normal.y) * 180) / Math.PI, 15, 1);
      near(Math.abs(p.yaw), p.id <= 2 ? 36 : 16, p.id <= 2 ? 5 : 1);
    } else {
      assert.equal(p.x, 0);
      assert.equal(p.forward.s, 1);
      assert.equal(p.normal.y, 1);
    }
  }
  assert.ok(course[5].width > course[6].width && course[6].width > course[7].width);
  assert.ok(course[5].width < 1.4 && course[7].width < 1);
});

test('world heights, inverse coordinates, normals and rendered pad frames agree', () => {
  for (const p of course) {
    const { normal: n, right: a, forward: b } = p;
    near(n.x ** 2 + n.s ** 2 + n.y ** 2, 1);
    near(n.x * a.x + n.s * a.s + n.y * a.y, 0);
    near(n.x * b.x + n.s * b.s + n.y * b.y, 0);
    for (const u of [-0.5, 0, 0.5].map(k => k * p.width)) {
      for (const v of [-0.5, 0, 0.5].map(k => k * p.length)) {
        const { x, y, s } = pointOn(p, u, v);
        const rendered = vec(u, 0, -v).applyQuaternion(orientation(p));
        near(rendered.x + p.x, x);
        near(rendered.y, y);
        near(p.s - rendered.z, s);
        near(heightAt(p, x, s), y);
        near(local(p, x, s).u, u);
        near(local(p, x, s).v, v);
        if (u && v && p.radius) assert.ok(clearance(p, x, s) < 0);
      }
    }
  }
});

test('posed wheels follow the same contact patch, even while turning across a bank', () => {
  const model = skater(new T.Scene(), 0);
  const deck = model.node.getObjectByName('deck');
  for (const p of course.slice(1, 8)) {
    for (const vx of [-2, 0, 2]) {
      const r = { ...rider(), ...pointOn(p, 0.05, -0.32), count: p.id, lean: -0.3, vx };
      model.pose(r, 0);
      assert.ok(contact(p, r));
      const nose = deck.localToWorld(vec(0, 0, -1));
      near((nose.x - r.x) / (-nose.z - r.s), vx / r.speed);
      for (const side of [-WHEEL, WHEEL])
        for (const axle of [-AXLE, AXLE]) {
          const w = deck.localToWorld(vec(side, 0, axle));
          near(w.y, heightAt(p, w.x, -w.z));
          assert.ok(clearance(p, w.x, -w.z) > 0);
        }
    }
  }
});

// Drive the ordinary controls, not checkpoints. Exercise every transmitted
// pose including the terminal animation and all four kit/board pairs.
function play(drive, style = 0) {
  const r = rider(style),
    events = [];
  let prev, held = false;
  for (let i = 0; i < 2000; i++) {
    const controls = drive(r, i);
    const event = step(r, { ...controls, release: held && !controls.hold });
    held = controls.hold;
    if (event) events.push(event);
    const state = encode(r, 1);
    assert.ok(mode.validate(state, prev));
    assert.ok(Buffer.byteLength(JSON.stringify(state)) <= 256);
    assert.ok(Math.abs(r.lean) <= 1 && r.y > WATER && r.charge >= 0 && r.charge <= 1);
    if (r.state === 'roll' || r.state === 'win') {
      assert.ok(contact(course[r.count], r));
      near(r.y, heightAt(course[r.count], r.x, r.s));
    }
    if (r.state === 'air') near(r.y, state.y / 100 + floorAt(r.count, r.x, r.s), 0.0051);
    else assert.equal(state.y, 0);
    prev = state;
    if (r.age >= 1.8) return { r, events };
  }
  assert.fail('did not finish');
}

const clean = tick => gestures(Math.floor(tick / 12));

test('eight manual pops, seven landings and one clock-stopping dock celebration', () => {
  // Digital steering and slightly shorter stick throws, with a few frames of timing variation.
  for (const [style, strength, delay] of [[0, 1, 0], [1, 1, -4], [2, 0.96, 4], [3, 0.9, 0]]) {
    const { r, events } = play((_, tick) => {
      const { hold, steer } = clean(tick - delay);
      return { hold, steer: steer * strength };
    }, style);
    assert.deepEqual(events, [...Array(7).fill(['pop', 'land']).flat(), 'pop', 'win']);
    assert.equal(r.count, 8);
    assert.equal(r.style, style);
    assert.ok(r.time > 9 && r.time < 11);
    const end = r.time;
    for (let i = 0; i < 120; i++) assert.equal(step(r, { release: true }), null);
    assert.equal(r.time, end);
    assert.ok(board({ score: timeScore(Math.round(1000 * r.time)), stats: {} }));
  }
});

test('following the air arrows with short stick flicks chains both pink discs', () => {
  for (const strength of [0.85, 1]) {
    const r = rider();
    while (r.count < 2 && r.state !== 'fall' && r.time < 5) {
      const { ready, cross, dx } = cue(r);
      step(r, { steer: cross ? strength * Math.sign(dx) : 0, hold: !ready, release: ready });
    }
    assert.equal(r.count, 2);
    assert.equal(r.streak, 2);
  }
});

test('the manual line chains all eight, accelerates into purple and keeps bonuses off the wire', () => {
  const speeds = [];
  const { r } = play((r, tick) => {
    if (r.count > speeds.length) speeds.push(r.speed);
    return clean(tick);
  });
  assert.equal(r.streak, 8);
  assert.equal(r.bestStreak, 8);
  assert.ok(speeds[6] > speeds[4] && speeds[4] > speeds[0]);
  assert.deepEqual(encode(r, 2), encode({ ...r, landing: null, bestStreak: 0, streak: 0, perfect: false }, 2));
  assert.deepEqual(bestOf(records.initial, r), { best: 8, ms: Math.round(r.time * 1000) });
});

test('pumping on the home straight beats braking; a slower replay retains the best', () => {
  const race = pump => play((r, tick) => r.count < 5 ? clean(tick) : { pump, hold: !cue(r).ready }).r;
  const slow = race(-1),
    fast = race(1);
  assert.equal(slow.count, 8);
  assert.equal(fast.count, 8);
  const best = bestOf(records.initial, fast),
    other = bestOf(records.initial, slow);
  assert.ok(timeScore(best.ms) > timeScore(other.ms));
  assert.equal(timeScore(timeScore(other.ms)), other.ms);
  assert.deepEqual(bestOf(best, slow), best);
  assert.deepEqual(bestOf(best, play(() => ({})).r), best);
});

test('hands off misses the ramp; even perfectly cued ollies alone drift off 01', () => {
  const idle = play(() => ({}));
  assert.deepEqual(idle.events, ['slip', 'splash']);
  assert.equal(idle.r.count, 0);
  assert.equal(idle.r.reason, 'late');
  const { r, events } = play(r => ({ hold: !cue(r).ready }));
  assert.equal(r.count, 1);
  assert.equal(r.state, 'fall');
  assert.equal(r.reason, 'edge');
  assert.ok(r.x < -0.5 && r.vx < -1.3);
  assert.deepEqual(events, ['pop', 'land', 'slip', 'splash']);
  const entry = waterEntry(r);
  assert.ok(course.every(p => clearance(p, entry.x, entry.s) < 0));
  assert.deepEqual(bestOf(records.initial, r), { best: 1, ms: 0 });
});

test('holding the first carve into touchdown slips out instead of scoring 01', () => {
  const { r, events } = play((_, tick) => ({ ...clean(tick), steer: tick >= 12 * 12 ? 1 : 0 }));
  assert.deepEqual(events, ['pop', 'slip', 'splash']);
  assert.equal(r.reason, 'balance');
  assert.equal(r.count, 0);
});

test('no lane spring on flat ground or in the air; release coasts and a countersteer reverses it', () => {
  for (const p of [course[0], ...course.slice(5, 8)]) {
    const r = { ...rider(), ...pointOn(p, 0.17, -0.8), count: p.id };
    for (let i = 0; i < 20; i++) step(r, {});
    near(r.x, 0.17);
    near(r.vx, 0);
  }
  const r = { ...rider(), x: -0.5, s: 5, charge: 1 };
  assert.equal(step(r, { release: true }), 'pop');
  for (let i = 0; i < 24; i++) step(r, {});
  near(r.x, -0.5); // The next disc is to the right.
  for (let i = 0; i < 12; i++) step(r, { steer: -1 });
  const { x, vx } = r;
  for (let i = 0; i < 12; i++) step(r, {});
  assert.ok(vx < -1.5 && r.vx < -1 && r.x < x - 0.1);
  for (let i = 0; i < 12; i++) step(r, { steer: 1 });
  assert.ok(r.vx > 0);
});

test('flat pad grip settles a short carve without snapping back to center', () => {
  for (const p of course.slice(5, 8)) {
    const r = { ...rider(), ...pointOn(p, 0, -0.8), count: p.id };
    for (let i = 0; i < 12; i++) step(r, { steer: 1 });
    const { vx, x } = r;
    assert.ok(vx > 1.9 && vx < 2.15);
    for (let i = 0; i < 18; i++) step(r, {});
    assert.ok(r.x > x && r.vx > 0 && r.vx < 0.4 * vx);
    for (let i = 0; i < 12; i++) step(r, { steer: -0.5 });
    assert.ok(r.vx < 0 && r.state === 'roll');
  }
});

test('all four banks still pull downhill, but a partial uphill carve beats the slide', () => {
  for (const p of course.slice(1, 5)) {
    const downhill = Math.sign(p.normal.x);
    const start = { ...rider(), count: p.id, x: p.x, s: p.start + 1.2, speed: 5.4 };
    const drift = { ...start }, offLine = { ...start, x: p.x + 0.1 }, carve = { ...start };
    for (let i = 0; i < 24; i++) {
      step(drift, {});
      step(offLine, {});
      step(carve, { steer: -downhill * 0.65 });
    }
    assert.ok(drift.vx * downhill > 1 && drift.vx * downhill < 1.5);
    assert.ok(carve.vx * downhill < -0.6 && carve.state === 'roll');
    near(drift.vx, offLine.vx);
    near(offLine.x - drift.x, 0.1);
    while (drift.state === 'roll') step(drift, {});
    assert.equal(drift.state, 'fall');
    assert.ok((drift.x - start.x) * downhill > 0.75);
    const slide = { ...start };
    while (slide.state === 'roll') step(slide, { steer: downhill });
    assert.equal(slide.reason, 'balance');
  }
});

test('compression increases range; an early hop on concrete cannot score, a short jump hits water', () => {
  const r = rider(),
    base = range(r);
  for (let i = 0; i < 54; i++) step(r, { hold: true });
  assert.ok(range(r) > base + 1);
  assert.equal(r.charge, 1);
  assert.equal(step(r, { release: true }), 'pop');
  while (r.state === 'air') step(r, {});
  assert.equal(r.count, 0);
  assert.equal(r.state, 'roll');
  assert.equal(r.landing, null);
  assert.equal(r.streak, 0);
  const short = Object.assign(rider(), { s: 4.8, speed: 5.3 });
  step(short, { release: true });
  while (short.state === 'air') step(short, {});
  assert.equal(short.reason, 'short');
  const late = rider();
  while (late.state === 'roll') step(late, { hold: true });
  assert.equal(late.reason, 'late');
  assert.equal(late.count, 0);
  assert.equal(rider().time, 0);
});

function approach(p, u, v, lean = 0, vx = 0, prior = {}) {
  const r = {
    ...rider(), ...prior, ...pointOn(p, u, v), count: p.id - 1, state: 'air', air: 0.84, flight: 0.76, lean, vx, vy: -5,
  };
  r.y += 0.02;
  step(r, { steer: lean });
  return r;
}

test('the painted sweet spots reward centered, settled landings in each pad frame', () => {
  for (const p of course.slice(1)) {
    const { halfWidth, halfLength, v } = sweetSpot(p);
    const center = approach(p, 0, v);
    assert.equal(center.landing.grade, 'perfect');
    assert.equal(center.streak, 1);
    for (const off of [
      approach(p, halfWidth + 0.06, v),
      approach(p, 0, v + halfLength + 0.06),
      approach(p, 0, v, 0, 2.5),
    ]) {
      assert.equal(off.landing.grade, 'clean');
      assert.equal(off.streak, 1);
      assert.ok(center.speed > off.speed && off.speed > rider().speed);
    }
  }
});

test('a streak kicks harder; a wheel skim banks the best chain but costs momentum', () => {
  const p = course[6];
  const prior = { speed: 5.4, streak: 5, bestStreak: 5 };
  const first = approach(p, 0, 0, 0, 0, { speed: prior.speed }),
    chained = approach(p, 0, 0, 0, 0, prior),
    save = approach(p, p.width / 2 - WHEEL + 0.05, 0, 0, 0, prior);
  assert.equal(chained.streak, 6);
  assert.ok(chained.speed > first.speed);
  assert.equal(save.landing.grade, 'edge');
  assert.equal(save.streak, 0);
  assert.equal(save.bestStreak, 5);
  assert.ok(save.speed < prior.speed && save.state === 'roll');
  const kick = chained.speed;
  for (let i = 0; i < 18; i++) {
    step(chained, {});
    step(first, {});
  }
  assert.ok(chained.speed < kick && chained.s > first.s);
  const coast = { ...chained };
  while (coast.state === 'roll') step(coast, {});
  assert.equal(coast.streak, 0);
  assert.equal(coast.bestStreak, 6);
  assert.equal(rider().bestStreak, 0);
});

test('both sides touch down on the sloping plane, not at y=0 or the end of a timer', () => {
  const p = course[3];
  for (const u of [-0.8, 0.8]) {
    const r = approach(p, u, 0);
    assert.equal(r.count, 3);
    near(r.y, heightAt(p, r.x, r.s));
    assert.ok(r.y * u > 0 && r.s > pointOn(p, u, 0).s && r.s < pointOn(p, u, 0).s + STEP * r.speed);
  }
  const above = { ...rider(), ...pointOn(p, -0.7, 0), y: 0, count: 2, state: 'air', flight: 0.8, air: 0.999, vy: -3 };
  step(above, {});
  assert.equal(above.state, 'air');
  assert.equal(above.air, 1);
});

test('an ollie carries the true height and tangent velocity of the takeoff bank', () => {
  const p = course[3];
  const pop = vx => {
    const r = { ...rider(), ...pointOn(p, 0.25, 1), count: 3, vx };
    const start = r.y;
    assert.equal(step(r, { release: true }), 'pop');
    near(r.y, start);
    near(r.vx, vx);
    return r;
  };
  const up = pop(2),
    down = pop(-2);
  assert.ok(up.vy > down.vy);
  near(up.vy - down.vy, (-(up.vx - down.vx) * p.normal.x) / p.normal.y);
});

test('rotated patch accepts the projecting wing, rejects phantom corners and either unsupported axle', () => {
  const p = course[3];
  const wing = approach(p, 0.86, -1.75);
  assert.ok(wing.x > p.x + p.width / 2);
  assert.equal(wing.count, 3);
  // The front outside wheel just overhangs the high side of the bank.
  const skim = approach(p, 1.04, 0);
  assert.equal(skim.count, p.id);
  assert.ok(contact(p, skim));
  const outside = approach(p, 1.13, 1.5);
  assert.ok(Math.abs(outside.x - p.x) < p.width / 2 && clearance(p, outside.x, outside.s) > 0);
  assert.equal(outside.reason, 'edge');
  assert.equal(approach(p, 0, -p.length / 2 + 0.2).reason, 'short');
  assert.equal(approach(p, 0, p.length / 2 - 0.2).reason, 'long');
  assert.equal(approach(course[5], 0, 1.5).count, 4);
});

test('late air nudges can trim a fast slide before touchdown without steering for you', () => {
  const p = course[5];
  const land = steer => {
    const r = { ...rider(), count: 4, state: 'air', x: -0.34, s: p.s - 0.5, y: 0.34, vy: -3, vx: 4.5, flight: 0.8 };
    while (r.state === 'air') step(r, { steer });
    assert.equal(r.state, 'roll');
    assert.equal(r.count, 5);
    return r;
  };
  const left = land(-0.3),
    coast = land(0),
    right = land(0.3);
  assert.ok(left.x < coast.x && coast.x < right.x);
  assert.ok(left.vx > 2 && left.vx < coast.vx && coast.vx < right.vx && right.vx < 3.6);
});

test('imperfect landings recover; extreme lean or speed still spills the rider', () => {
  for (const p of course.slice(1, 5)) {
    const down = Math.sign(p.normal.x);
    const r = approach(p, 0, 0, down * 0.45, down * 3.2);
    assert.equal(r.count, p.id);
    assert.equal(r.perfect, false);
    for (let i = 0; i < 18; i++) step(r, { steer: -down * 0.6 });
    assert.ok(r.state === 'roll' && Math.abs(r.vx) < 1);
    assert.equal(approach(p, 0, 0, -down * 0.8).count, p.id);
    assert.equal(approach(p, 0, 0, down * 0.8).reason, 'balance');
    assert.equal(approach(p, 0, 0, -down).reason, 'balance');
    assert.equal(approach(p, 0, 0, 0, 4.2).reason, 'balance');
  }
  assert.equal(approach(course[5], 0, 0, 0.8).count, 5);
});

test('both purple lips allow a wheel to skim on landing and a carve back to safety', () => {
  for (const p of course.slice(5, 8)) {
    for (const side of [-1, 1]) {
      const x = side * (p.width / 2 - WHEEL + 0.05);
      const r = approach(p, x, 0);
      assert.equal(r.count, p.id);
      for (let i = 0; i < 16; i++) step(r, { steer: -side * 0.4 });
      assert.ok(r.state === 'roll' && Math.abs(r.x) < Math.abs(x));
      assert.ok(contact(p, { ...rider(), x: x + side * 0.03, s: p.s }));
      const miss = side * (p.width / 2 + 0.01);
      assert.equal(approach(p, miss, 0).reason, 'edge');
      assert.ok(!contact(p, { ...rider(), x: miss, s: p.s }));
    }
    const coast = approach(p, 0, 0);
    while (coast.state === 'roll') step(coast, {});
    assert.equal(coast.reason, 'late');
  }
});

test('purple pads forgive a rear wheel on the lip but still require a charged, well-timed pop', () => {
  for (const p of course.slice(5, 8)) {
    assert.equal(approach(p, 0, -p.length / 2 + AXLE - 0.06).count, p.id);
    assert.equal(approach(p, 0, -p.length / 2 + AXLE - 0.13).reason, 'short');
    const pop = (distance, charge) => {
      const r = { ...rider(), s: p.end - distance, count: p.id, speed: 5.5, charge };
      const c = cue(r);
      if (charge) assert.ok(c.reach / r.speed > 0.15 && c.reach / r.speed < 0.2);
      assert.equal(step(r, { release: true }), 'pop');
      while (r.state === 'air') step(r, {});
      return r;
    };
    assert.equal(pop(0.45, 0).reason, 'short');
    assert.equal(pop(1.8, 1).reason, 'short');
    assert.equal(pop(0.85, 1).count, p.id + 1);
  }
});

test('the timing cue ends at the outside wheel; a side slip splashes clear of the bank', () => {
  const p = course[4];
  const r = { ...rider(), ...pointOn(p, 0, 0), count: 4, vx: -2 };
  assert.ok(cue(r).left < cue({ ...r, vx: 0 }).left);
  while (r.state === 'roll') step(r, { steer: -1 });
  assert.equal(r.reason, 'edge');
  assert.ok(clearance(p, r.x, r.s) > 0 && !contact(p, r));
  const entry = waterEntry(r);
  assert.ok(course.every(pad => clearance(pad, entry.x, entry.s) < 0));
});

test('live contracts are closed, bounded and only rewind on a new run', () => {
  assert.equal(mode.max, 8);
  const state = encode({ ...rider(3), s: 22, count: 2 }, 4);
  assert.ok(mode.validate(state));
  for (const patch of [
    { run: 3 },
    { count: 1 },
    { s: 2199 },
    { y: 10 },
    { state: 'win' },
    { style: 1 },
    { age: 401 },
    { x: NaN },
    { lean: -101 },
    { air: 1.5 },
    { count: 8 },
    { name: 'x' },
    { run: 5, style: 4 },
    { state: 'bad' },
  ])
    assert.ok(!mode.validate({ ...state, ...patch }, state));
  assert.ok(!mode.validate(null));
  const slip = { ...state, state: 'fall', age: 38 };
  assert.ok(mode.validate(slip, state));
  assert.ok(!mode.validate(state, slip));
  assert.ok(mode.validate(encode(rider(), 5), slip));
  for (const check of [records.valid, rules.slots.auto[1]]) {
    assert.ok(check(records.initial));
    assert.ok(check({ best: 8, ms: 9450 }));
    for (const bad of [
      null,
      { best: 9, ms: 0 },
      { best: 8, ms: 0 },
      { best: 7, ms: 9450 },
      { best: 8, ms: 900 },
      { best: 1, ms: 0, muted: 1 },
    ])
      assert.equal(check(bad), false);
  }
  for (const score of [0, 9999, 21375.5, 23001]) assert.ok(!board({ score, stats: {} }));
  assert.ok(!board({ score: 19500, stats: { style: 2 } }));
});

test('a remote board follows the bank through a negative world height with zero wire y', () => {
  const peer = new Peer('guest'),
    p = course[2];
  for (const seq of [1, 2]) {
    const r = { ...rider(), ...pointOn(p, 0.5, seq - 1), count: p.id };
    const state = encode(r, 1);
    assert.ok(r.y < 0 && state.y === 0 && mode.validate(state));
    peer.push({ state, seq }, seq * 100);
  }
  const pose = peer.sample(260);
  near(pose.y, heightAt(p, pose.x, pose.s));
  near(peer.sample(500).heading, p.forward.x / p.forward.s, 0.02);
});

test('peer motion interpolates then freezes; instant retry discards the stale trajectory', () => {
  const peer = new Peer('guest');
  assert.equal(peer.sample(0), null);
  const sample = (s, seq, run = 1) =>
    peer.push({ state: encode({ ...rider(3), s, y: 0.78, state: 'air', air: 0.4 }, run), seq }, seq * 100);
  sample(8, 1);
  sample(9, 2);
  assert.equal(peer.sample(260).s, 8.5);
  assert.equal(peer.sample(700).s, 9);
  sample(0, 3, 2);
  assert.equal(peer.sample(320).s, 0);
  assert.equal(peer.sample(320).heading, 0);
  assert.equal(peer.sample(700).style, 3);
});
