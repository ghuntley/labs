import test from 'node:test';
import assert from 'node:assert/strict';
import {
  course,
  span,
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
import { registry } from '../../services/realtime/registry.mjs';

const rules = registry.get('million-jump');
const mode = rules.liveModes['basin-v1'];
const board = rules.boards['clean-v1'];

test('the runway, seven shaped pads and dock are separated by open water', () => {
  assert.deepEqual(
    course.map(p => p.shape),
    ['ramp', 'circle', 'pill', 'pill', 'rail', 'square', 'square', 'rail', 'dock'],
  );
  assert.deepEqual(
    course.slice(1, 8).map(p => [p.top, p.wall].join('/')),
    ['pink/green', 'green/purple', 'green/purple', 'green/purple', 'purple/green', 'green/purple', 'purple/green'],
  );
  for (const p of course) {
    if (p.id) assert.ok(p.start > course[p.id - 1].end);
    assert.equal(span(p, p.end + 0.03), 0);
    assert.equal(span(p, p.s), p.width / 2);
  }
  assert.equal(span(course[2], course[2].start), 0);
  assert.ok(course[2].width > course[3].width);
  assert.ok(course[7].width < course[4].width);
});

// Drive the ordinary controls, not checkpoints. Exercise every transmitted
// pose including the terminal animation and all four kit/board pairs.
function play(pump, steer = true, style = 0, delay = 0) {
  const r = rider(style),
    events = [];
  let prev, controls;
  for (let i = 0; i < 2000; i++) {
    if (i % (delay + 1) === 0) {
      const release = r.state === 'roll' && cue(r).left < 1.29;
      controls = {
        release,
        hold: !release,
        pump,
        steer: steer && r.count === 2 && r.state === 'air' && r.air < 0.42 ? -1 : 0,
      };
    }
    const event = step(r, controls);
    controls.release = false;
    if (event) events.push(event);
    const state = encode(r, 1);
    assert.ok(mode.validate(state, prev));
    assert.ok(Buffer.byteLength(JSON.stringify(state)) <= 256);
    assert.ok(Math.abs(r.lean) <= 1 && r.y >= 0 && r.charge >= 0 && r.charge <= 1);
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
  assert.ok(course.every(p => span(p, entry.s) <= Math.abs(p.x - entry.x)));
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

test('both contact patch and weight matter; overshooting a square gives no credit', () => {
  const p = course[5];
  function approach(x, lean, s = p.s) {
    const r = Object.assign(rider(), { state: 'air', count: 4, air: 0.999, flight: 0.76, x, s, lean, speed: 5 });
    step(r, { steer: lean });
    return r;
  }
  assert.equal(approach(p.x + 0.9, 0).count, 5);
  assert.equal(approach(p.x + 0.9, 0.76).reason, 'balance');
  assert.equal(approach(p.x + 1.13, 0).reason, 'edge');
  const long = approach(p.x, 0, p.end - STEP * 5);
  assert.equal(long.reason, 'long');
  assert.equal(long.count, 4);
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
