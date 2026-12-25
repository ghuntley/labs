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
    for (const lean of [-0.6, 0, 0.6]) {
      const r = { ...rider(), ...pointOn(p, 0.1, -0.32), count: p.id, lean };
      model.pose(r, 0);
      assert.ok(contact(p, r));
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
function play(pump, steer = true, style = 0, delay = 0, tap = false) {
  const r = rider(style),
    events = [];
  let prev, controls;
  for (let i = 0; i < 2000; i++) {
    if (i % (delay + 1) === 0) {
      const release = cue(r).ready;
      const turn = r.count === 2 ? 1 : r.count === 3 ? -1 : 0;
      controls = {
        release,
        hold: !tap && !release,
        pump,
        steer: steer && r.state === 'air' && r.air < 0.44 ? turn : 0,
      };
    }
    const event = step(r, controls);
    controls.release = false;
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

test('eight pops, seven landings and a single clock-stopping dock celebration', () => {
  for (const style of [0, 1, 2, 3]) {
    const { r, events } = play(0, true, style, style * 3);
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

test('a short tap at the green cue also clears all eight landings', () => {
  assert.equal(play(0, true, 1, 1, true).r.count, 8);
});

test('pumping beats coasting and higher score means faster; a slower replay retains the best', () => {
  const slow = play(-1).r,
    fast = play(1).r;
  assert.equal(slow.count, 8);
  assert.equal(fast.count, 8);
  const best = bestOf(records.initial, fast),
    other = bestOf(records.initial, slow);
  assert.ok(timeScore(best.ms) > timeScore(other.ms));
  assert.equal(timeScore(timeScore(other.ms)), other.ms);
  assert.deepEqual(bestOf(best, slow), best);
  assert.deepEqual(bestOf(best, play(0, false).r), best);
});

test('the offset third landing punishes a straight run with one slip and one splash', () => {
  const { r, events } = play(0, false);
  assert.equal(r.count, 2);
  assert.equal(r.state, 'fall');
  assert.equal(r.reason, 'edge');
  assert.deepEqual(events.slice(4), ['pop', 'slip', 'splash']);
  const entry = waterEntry(r);
  assert.ok(course.every(p => clearance(p, entry.x, entry.s) < 0));
  assert.deepEqual(bestOf(records.initial, r), { best: 2, ms: 0 });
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

function approach(p, u, v, lean = 0) {
  const r = { ...rider(), ...pointOn(p, u, v), count: p.id - 1, state: 'air', air: 0.84, flight: 0.76, lean, vy: -5 };
  r.y += 0.02;
  step(r, { steer: lean });
  return r;
}

test('both sides touch down on the sloping plane, not at y=0 or the end of a timer', () => {
  const p = course[3];
  for (const u of [-0.9, 0.9]) {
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
  const pop = lean => {
    const r = { ...rider(), ...pointOn(p, 0.25, 1), count: 3, lean };
    const start = r.y;
    assert.equal(step(r, { steer: lean, release: true }), 'pop');
    near(r.y, start);
    return r;
  };
  const up = pop(0.7),
    down = pop(-0.7);
  assert.ok(up.vy > down.vy);
  near(up.vy - down.vy, (-(up.vx - down.vx) * p.normal.x) / p.normal.y);
});

test('rotated patch accepts the projecting wing, rejects phantom corners and either unsupported axle', () => {
  const p = course[3];
  const wing = approach(p, 0.96, -1.5);
  assert.ok(wing.x > p.x + p.width / 2);
  assert.equal(wing.count, 3);
  const outside = approach(p, 1.13, 1.5);
  assert.ok(Math.abs(outside.x - p.x) < p.width / 2 && clearance(p, outside.x, outside.s) > 0);
  assert.equal(outside.reason, 'edge');
  assert.equal(approach(p, 0, -p.length / 2 + 0.2).reason, 'short');
  assert.equal(approach(p, 0, p.length / 2 - 0.2).reason, 'long');
  assert.equal(approach(course[5], 0, 1.5).count, 4);
});

test('downhill lean loses balance on opposite sides of the two banks', () => {
  for (const p of course.slice(3, 5)) {
    const down = Math.sign(p.normal.x) * 0.62;
    assert.equal(approach(p, 0, 0, down).reason, 'balance');
    assert.equal(approach(p, 0, 0, -down).count, p.id);
  }
  assert.equal(approach(course[5], 0.52, 0, 0.85).reason, 'balance');
});

test('the timing cue ends at the outside wheel; a side slip splashes clear of the bank', () => {
  const p = course[4];
  const r = { ...rider(), ...pointOn(p, 0, 0), count: 4, lean: 1 };
  assert.ok(cue(r).left < cue({ ...r, lean: 0 }).left);
  while (r.state === 'roll') step(r, { steer: 1 });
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
  assert.equal(peer.sample(700).style, 3);
});
