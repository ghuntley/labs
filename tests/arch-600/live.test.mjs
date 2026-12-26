import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Field, packet, live } from '../../games/arch-600/js/live.js';
import { input, pose, race, tick, isRoped, ROPE_BARS, ROPE_DROP } from '../../games/arch-600/js/race.js';

const rules = registry.get('arch-600'), mode = rules.liveModes['crossing-v3'];
const hold = (r, keys, down = true) => { for (const key of keys) input(r, key, down); };
const sample = (bar, seq = 1, seatId = 98) => ({ seq, seatId, name: 'Guest', online: true, state: packet(pose({ ...race(), bar })) });

test('closed pose contract fits the motion budget; absolute progress cannot rewind', () => {
  const { validate, max } = mode;
  assert.equal(max, 8);
  const s = sample(310).state;
  assert.ok(Buffer.byteLength(JSON.stringify(s)) < 256 && validate(s));
  assert.ok(validate(sample(0).state));
  assert.ok(!rules.liveModes['crossing-v2'].validate(s));
  for (const patch of [{ p: 31351 }, { p: 30999 }, { a: 156 }, { sway: NaN }, { left: 2 },
    { armL: -261 }, { armR: 261 }, { legL: .5 }, { legR: '4' }, { pitch: -351 }, { length: 0 }, { lift: -101 },
    { right: -1 }, { drop: 21601 }, { drift: 1201 }, { bar: 601 }, { bar: -1 }, { clock: 21 }, { playerId: 'test' }]) {
    assert.equal(validate({ ...s, ...patch }), false);
  }
  assert.equal(validate(s, sample(311).state), false);
  assert.equal(validate(sample(600).state, s), true);
});

// Send the same 10 Hz stream as live play, then sample behind the interpolation delay.
function observe(r) {
  const field = new Field();
  let seq = 0, last;
  return () => {
    for (let i = 0; i < 12; i++) tick(r);
    const state = packet(pose(r));
    assert.ok(mode.validate(state, last)); last = state;
    const now = ++seq * 100;
    field.update([{ seatId: 98, name: 'Guest', online: true, seq, state }], now);
    return field.sample(now + 110)[0];
  };
}

test('a peer sees a short rope save on 30, the unclip at 31 and then a one-way plunge', () => {
  const r = { ...race(), bar: ROPE_BARS };
  const snapshot = observe(r);
  hold(r, 'qwop'); // Both legs kick against locked arms.
  let peer, peak = 0;
  for (let i = 0; i < 22 && (!peak || r.fall); i++) {
    peer = snapshot();
    assert.equal(peer.bar, ROPE_BARS); assert.ok(isRoped(peer.bar));
    peak = Math.max(peak, peer.drop);
  }
  assert.ok(peak > 2 && peak <= ROPE_DROP);
  assert.deepEqual([peer.p, peer.drop, peer.drift], [ROPE_BARS, 0, 0]);
  assert.deepEqual(r.events.slice(-2), ['fall', 'ropeCatch']);
  hold(r, 'qp');
  peer = snapshot(); assert.ok(isRoped(peer.bar) && peer.left && !peer.right);
  for (let i = 0; i < 8 && peer.bar === ROPE_BARS; i++) peer = snapshot();
  assert.equal(peer.bar, ROPE_BARS + 1); assert.ok(!isRoped(peer.bar) && !peer.left && peer.right);
  assert.equal(r.events.at(-1), 'ropeOff');
  hold(r, 'wo'); // All four now fighting for the same bar.
  for (let i = 0; i < 40; i++) {
    const next = snapshot();
    assert.ok(next.drop >= peer.drop && next.bar === peer.bar);
    peer = next;
  }
  assert.ok(peer.drop > 150 && r.fall.impact);
  assert.deepEqual(r.events.slice(-2), ['fall', 'impact']);
  assert.ok(!mode.validate(sample(0).state, packet(peer))); // Retry joins with a fresh seat.
  assert.ok(mode.validate(packet(pose(race()))));
});

test('only a bounded rope save may reverse, cached v2 clients keep their own mode', () => {
  const caught = { ...sample(ROPE_BARS).state, drop: ROPE_DROP * 100, right: 1 };
  const solo = sample(ROPE_BARS + 1).state;
  assert.ok(mode.validate(caught) && mode.validate(sample(ROPE_BARS).state, caught));
  assert.ok(mode.validate(solo, caught));
  assert.ok(!mode.validate(sample(ROPE_BARS - 1).state, caught));
  assert.ok(!mode.validate(solo, { ...solo, drop: 1, right: 1 }));
  assert.ok(!mode.validate({ ...caught, drop: caught.drop + 1 }));
  assert.ok(!mode.validate({ ...caught, left: 0 }));
  const old = { bar: 30, p: 3000, l: 3000, r: 3000, a: 0, sway: 0, left: 100, right: 100, drop: 251, drift: 0 };
  assert.ok(rules.liveModes['crossing-v2'].validate(old) && !mode.validate(old));
});

test('all four joint angles, torso pitch, wrist contacts and flailing round trip at 10 Hz', () => {
  const r = race(), snapshot = observe(r);
  const keys = ['armL', 'armR', 'legL', 'legR', 'pitch', 'a', 'length', 'lift', 'sway', 'left', 'right'];
  const check = () => {
    const peer = snapshot(), actual = pose(r);
    for (const k of keys) assert.ok(Math.abs(peer[k] - actual[k]) <= .0051, k);
    assert.ok(Buffer.byteLength(JSON.stringify(packet(peer))) <= 256);
    return peer;
  };
  for (const [i, key] of [...'qwop'].entries()) {
    const before = pose(r)[keys[i]];
    input(r, key); const peer = check(); input(r, key, false);
    assert.ok(peer[keys[i]] > before + .25);
  }
  hold(r, 'qwop');
  for (let i = 0; i < 7; i++) check();
  const flail = check(); assert.ok(flail.drop > 0 && flail.left && flail.right);
  assert.notEqual(check().legL, flail.legL);
});

test('live progress waits for a perfect dyno catch and keeps the same wrist planted through a long rest', () => {
  const r = { ...race(), bar: 297 };
  const snapshot = observe(r);
  hold(r, 'qop'); snapshot(); snapshot();
  const flying = snapshot();
  assert.ok(r.move.perfect && r.move.count === 3);
  assert.equal(flying.bar, 297); assert.ok(flying.p > 297 && flying.p < 300);
  assert.equal(flying.left, 1); assert.equal(flying.right, 1);
  snapshot(); let peer = snapshot();
  assert.equal(peer.bar, 300); assert.equal(peer.p, 300);
  assert.equal(peer.left, 0); assert.equal(peer.right, 1); assert.equal(peer.drop, 0);
  hold(r, 'qop', false);
  for (let i = 0; i < 750; i++) {
    peer = snapshot();
    assert.deepEqual([peer.bar, peer.p, peer.left, peer.right, peer.drop], [300, 300, 0, 1, 0]);
  }
  assert.ok(r.elapsed > 75 && !r.fall);
});
test('peers see a one-way descent and drift, including a late join at impact', () => {
  const falling = (drop, drift, seq) => {
    const m = sample(300, seq);
    Object.assign(m.state, { drop, drift, left: 1, right: 1 });
    return m;
  };
  const a = falling(6500, 50, 2), b = falling(8100, 70, 3), c = falling(21600, 120, 4);
  assert.ok(mode.validate(b.state, a.state) && mode.validate(c.state, b.state));
  assert.ok(!mode.validate(a.state, b.state) && !mode.validate(sample(301).state, c.state));
  const field = new Field(); field.update([a], 100); field.update([b], 200);
  const peer = field.sample(260)[0];
  assert.equal(peer.drop, 73); assert.equal(peer.drift, .6); assert.equal(peer.bar, 300);
  field.update([c], 1200); assert.equal(field.sample(1201)[0].drop, 216);
  field.update([], 1300); assert.equal(field.sample(1301).length, 0);
});
test('scores rank by furthest and inverse finish time and reject inconsistent stats', () => {
  const bars = rules.boards['bars-v3'], time = rules.boards['time-v3'];
  assert.ok(bars({ score: 600, stats: {} }));
  for (const score of [0, 1.1, 601, '300']) assert.ok(!bars({ score, stats: {} }));
  assert.ok(time({ score: 86280000, stats: { ms: 120000 } }));
  assert.ok(!time({ score: 86280000, stats: { ms: 120001 } }));
  assert.ok(!time({ score: 86400000, stats: { ms: 0 } }));
});
test('full snapshots baseline late joiners, interpolate ~110ms behind and freeze on stale samples', () => {
  const f = new Field();
  f.update([sample(233), { ...sample(51, 1, 203), online: false }], 100);
  assert.equal(f.sample(110)[0].p, 233);
  const step = sample(234, 2);
  Object.assign(step.state, { armR: 85, legL: 175, pitch: 24 });
  f.update([step, sample(30, 1, 300)], 200);
  const [first, second] = f.sample(260);
  assert.equal(first.p, 233.5); assert.notEqual(first.x, second.x);
  assert.ok(Math.abs(first.armR + .2) < 1e-6 && Math.abs(first.legL - .65) < 1e-6 && Math.abs(first.pitch - .04) < 1e-6);
  assert.equal(first.seatId, 98); assert.equal(first.bar, 233);
  f.update([sample(500, 2)], 300); assert.equal(f.sample(5000)[0].p, 234);
  f.update([sample(511, 9)], 5100); assert.equal(f.sample(5101)[0].p, 511);
  f.update([], 5200); assert.deepEqual(f.sample(5200), []);
});
test('pause fences a late handshake; retrying clears stale seats and only the SDK resumes', async () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  globalThis.document = { hidden: false }; globalThis.window = new EventTarget();
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  try {
    let status, pending, calls = 0, left = 0;
    const client = {
      playerId: 'local', onStatus(fn) { status = fn; return () => {}; }, close() {},
      joinLive(mode, opts) {
        assert.equal(mode, 'crossing-v3'); calls++;
        return new Promise(resolve => { pending = { ...opts, resolve: () => resolve({ leave() { left++; } }) }; });
      },
    };
    const field = live(client), snapshot = { members: [{ playerId: 'local', seatId: 33, online: true }, sample(9)] };
    field.play(); field.play(); field.leave(); field.play(); assert.equal(calls, 1);
    pending.onView(snapshot); assert.equal(field.count, 0);
    pending.resolve(); await Promise.resolve(); assert.equal(left, 1); assert.equal(calls, 2);
    pending.onView(snapshot); pending.resolve(); await Promise.resolve();
    assert.equal(field.count, 2); assert.equal(field.peers(0).length, 1);
    status('retrying'); assert.equal(field.count, 0); assert.deepEqual(field.peers(0), []);
    status('online'); pending.onView(snapshot); assert.equal(field.count, 2); assert.equal(calls, 2);
    pending.onClose('replaced'); field.play(); assert.equal(calls, 2); assert.equal(field.count, 0);
    field.close();
  } finally {
    delete globalThis.window; delete globalThis.document;
    if (prev) Object.defineProperty(globalThis, 'navigator', prev); else delete globalThis.navigator;
  }
});
