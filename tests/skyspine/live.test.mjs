import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { formats } from '../../games/progress.js';
import { racer } from '../../games/skyspine/js/race.js';
import { encode, decode, Peer, interpolate, liveRidge } from '../../games/skyspine/js/net.js';

const game = registry.get('skyspine'), { max, validate } = game.liveModes['ridge-v1'];
const base = encode({ ...racer(500), v: 23, x: -0.42, lean: -0.33, steer: 0.25 }, 1);
test('closed eight-seat mode: bounded compact state, no player data, clock or rewinding until rematch', () => {
  assert.equal(max, 8);
  assert.ok(validate(base));
  assert.ok(Buffer.byteLength(JSON.stringify(base)) < 256);
  assert.ok(validate({ ...base, s: 0, run: 2 }, base));
  for (const changes of [{ s: 0 }, { s: 120001 }, { air: 901 }, { run: 0 }, { x: -801 }, { name: 'x' },
    { t: 12 }, { v: 3001 }, { crash: 100 }, { steer: 101 }, { pitch: 0.5 }, { tuck: 1 }, { dust: NaN }, { lean: -101 }]) {
    assert.ok(!validate({ ...base, ...changes }, base));
  }
  for (const k of Object.keys(base)) {
    const partial = { ...base };
    delete partial[k];
    assert.ok(!validate(partial));
  }
});

test('baseline, buffered interpolation, duplicate suppression, short coast then stale freeze; snap across restarts and falls', () => {
  const p = new Peer('test', 0);
  p.push({ seq: 0, state: null }, 400);
  assert.equal(p.sample(400), undefined);
  p.push({ seq: 1, state: base }, 500);
  p.push({ seq: 1, state: { ...base, s: 0 } }, 540);
  assert.equal(p.sample(540).s, 500);
  const next = { ...base, s: 50200, x: 42, air: 50, lean: 33, pitch: 42, v: 2100, dust: 100 };
  p.push({ seq: 2, state: next }, 600);
  const pose = p.sample(660);
  assert.equal(pose.s, 501); assert.equal(pose.lean, 0); assert.equal(pose.x, 0);
  assert.equal(pose.pitch, 0.21); assert.equal(pose.air, 0.25); assert.equal(pose.dust, 0.5); assert.equal(pose.v, 22);
  assert.ok(p.sample(850).s > 502 && p.sample(850).s < 505);
  assert.equal(p.sample(850).s, p.sample(9999).s);
  for (const next of [{ ...base, s: 10, run: 2 }, { ...base, crash: 110, v: 0 }]) {
    assert.deepEqual(interpolate(decode(base), decode(next), 0.3), decode(next));
  }
});

test('leave during handshake releases late admission, rejoins once and ignores offline members', async t => {
  globalThis.document = { hidden: false };
  globalThis.window = new EventTarget();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  t.after(() => { delete globalThis.window; delete globalThis.document; delete navigator.onLine; });
  let left = 0, status, peers;
  const calls = [], gate = Promise.withResolvers();
  const client = { playerId: 'me', onStatus(fn) { status = fn; }, async joinLive(mode, opts) {
    assert.equal(mode, 'ridge-v1'); calls.push(opts); await gate.promise;
    return { leave() { left++; }, send() { return true; } };
  } };
  const live = liveRidge(client, members => { peers = members; }, () => { peers = []; });
  live.play(); live.play(); live.leave(); live.play();
  assert.equal(calls.length, 1);
  gate.resolve(); await new Promise(r => setImmediate(r));
  assert.equal(left, 1); assert.equal(calls.length, 2);
  const view = { members: [{ online: true, seatId: 1, playerId: 'me' }, { online: false, seatId: 2 }, { online: true, seatId: 3 }] };
  calls[0].onView(view); assert.deepEqual(peers, []);
  calls[1].onView(view); assert.deepEqual(peers, [view.members[2]]);
  status('retrying'); assert.deepEqual(peers, []);
  calls[1].onView(view); assert.ok(live.send(base));
  live.leave(); assert.deepEqual(peers, []); assert.equal(left, 2);
});

test('local and private checkpoint parity; bounded client-reported boards only', () => {
  const format = formats.skyspine;
  for (const check of [format.valid, game.slots.auto[1]]) {
    assert.ok(check(format.initial));
    assert.ok(check({ bestMs: 52100, bestScore: 83002, runs: 7 }));
    for (const bad of [{ bestMs: -1 }, { bestMs: 600001 }, { runs: 1.4 }, { name: 'a' }, { sound: true }]) {
      assert.ok(!check({ ...format.initial, ...bad }));
    }
  }
  assert.deepEqual(Object.keys(game.boards), ['time-v1', 'score-v1']);
  for (const board of Object.values(game.boards)) {
    assert.ok(board({ score: 12300, stats: {} }));
    assert.ok(!board({ score: 1, stats: { x: 0 } }));
    assert.ok(!board({ score: 1e10, stats: {} }));
  }
});
