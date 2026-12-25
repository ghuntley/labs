import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Field, packet, live } from '../../games/arch-600/js/live.js';
import { pose, race } from '../../games/arch-600/js/race.js';

const rules = registry.get('arch-600'), mode = rules.liveModes['crossing-v1'];
const sample = (bar, seq = 1, seatId = 98) => ({ seq, seatId, name: 'Guest', online: true, state: packet(pose({ ...race(), bar })) });

test('closed pose contract fits the motion budget; absolute progress cannot rewind', () => {
  const { validate, max } = mode;
  assert.equal(max, 8);
  const s = sample(310).state;
  assert.ok(Buffer.byteLength(JSON.stringify(s)) < 256 && validate(s));
  for (const patch of [{ p: 31301 }, { l: 30999 }, { r: 50 }, { a: 1101 }, { sway: NaN }, { left: 101 },
    { right: -1 }, { drop: 601 }, { bar: 601 }, { bar: 0 }, { clock: 21 }, { playerId: 'test' }]) {
    assert.equal(validate({ ...s, ...patch }), false);
  }
  assert.equal(validate(s, sample(311).state), false);
  assert.equal(validate(sample(600).state, s), true);
});
test('scores rank by furthest and inverse finish time and reject inconsistent stats', () => {
  const bars = rules.boards['bars-v1'], time = rules.boards['time-v1'];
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
  f.update([sample(234, 2), sample(30, 1, 300)], 200);
  const [first, second] = f.sample(260);
  assert.equal(first.p, 233.5); assert.equal(first.l, 233.5); assert.notEqual(first.x, second.x);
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
        assert.equal(mode, 'crossing-v1'); calls++;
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
