import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { createProgress, formats } from '../../games/progress.js';
import { racer, records, score, tricks } from '../../games/skyspine/js/race.js';
import { place, origin, sector } from '../../games/skyspine/js/course.js';
import { encode, decode, Peer, interpolate, liveRidge } from '../../games/skyspine/js/net.js';

const game = registry.get('skyspine'), { max, validate } = game.liveModes['ridge-v1'];
const base = encode({ ...racer(500), v: 23, x: -0.42, lean: -0.33, steer: 0.25 }, 1);
test('closed eight-seat mode: bounded compact state, no player data, clock or rewinding until rematch', () => {
  assert.equal(max, 8);
  assert.ok(validate(base));
  assert.ok(Buffer.byteLength(JSON.stringify(base)) < 256);
  assert.ok(validate({ ...base, s: 0, run: 2 }, base));
  for (const changes of [{ s: 0 }, { s: -1 }, { s: 1.5 }, { s: Infinity }, { s: 2 ** 53 }, { air: 2501 }, { run: 0 }, { x: -801 }, { name: 'x' },
    { t: 12 }, { v: 3001 }, { crash: 100 }, { steer: 101 }, { pitch: 0.5 }, { tuck: 1 }, { dust: NaN }, { lean: -101 }]) {
    assert.ok(!validate({ ...base, ...changes }, base));
  }
  for (const k of Object.keys(base)) {
    const partial = { ...base };
    delete partial[k];
    assert.ok(!validate(partial));
  }
});

test('ridge-v1 accepts cached seats and two bounded airborne animations, never input, combo or score data', () => {
  assert.ok(!('brake' in base) && !('drift' in base));
  const legacy = { ...base, air: 800, v: 3000, drift: false };
  assert.ok(validate(legacy));
  assert.equal(decode(legacy).trick, '');
  assert.equal(decode(legacy).phase, 0);
  const old = { ...legacy, trick: 'frontflip', phase: 530 };
  assert.ok(validate(old, legacy) && validate(legacy, old));
  assert.equal(decode(old).flip, 'frontflip');
  assert.equal(decode(old).flipPhase, 0.53);
  assert.equal(decode({ ...old, trick: 'spinLeft' }).flip, 'corkLeft');
  const ids = Object.keys(tricks);
  for (const flip of ['', ...ids.filter(id => tricks[id].flip)]) for (const trick of ['', ...ids.filter(id => !tricks[id].flip)]) {
    const r = { ...racer(5e9), air: 12.7, trick, phase: 0.1234, flip, flipPhase: 0.7159, combo: [flip, trick], style: 4000 };
    const state = encode(r, 99_999_999), remote = decode(state);
    assert.ok(validate(state, legacy) && Buffer.byteLength(JSON.stringify(state)) <= 256);
    assert.equal(remote.trick, trick); assert.equal(remote.phase, trick ? 0.123 : 0);
    assert.equal(remote.flip, flip); assert.equal(remote.flipPhase, flip ? 0.716 : 0);
    assert.ok(!('combo' in state) && !('style' in state));
  }
  const active = { ...base, air: 1000, flip: 'corkRight', flipPhase: 910, trick: 'noHander', phase: 290 };
  for (const key of ['flip', 'flipPhase', 'trick', 'phase']) {
    const partial = { ...active };
    delete partial[key];
    assert.equal(validate(partial), false);
  }
  for (const bad of [{ flipPhase: 1001 }, { flipPhase: -1 }, { flipPhase: 0.4 }, { phase: 1001 }, { phase: -1 },
    { phase: 0.4 }, { trick: 'constructor' }, { flip: 'barspin' }, { trick: 'frontflip' }, { air: 0 }, { points: 50 }, { drift: true }]) {
    assert.equal(validate({ ...active, ...bad }), false);
  }
});

test('a double flip crosses upright without reversing or resetting an overlapping stunt', () => {
  const pose = (flip, flipPhase, trick = 'tailwhip', phase = 0.4) => decode(encode({ ...racer(500), air: 7, flip, flipPhase, trick, phase }, 1));
  const early = pose('backflip', 0.1), late = pose('backflip', 0.9), level = pose('', 0);
  assert.equal(interpolate(early, late, 0.5).flipPhase, 0.5);
  assert.equal(interpolate(level, early, 0.5).flipPhase, 0.05);
  assert.equal(interpolate(late, level, 0.5).flipPhase, 0.95);
  for (const id of ['backflip', 'corkRight']) {
    const after = pose(id, 0.1, 'tailwhip', 0.6);
    const beforeCatch = interpolate(late, after, 0.25), afterCatch = interpolate(late, after, 0.75);
    assert.equal(beforeCatch.flip, 'backflip'); assert.ok(beforeCatch.flipPhase > 0.94);
    assert.equal(afterCatch.flip, id); assert.ok(afterCatch.flipPhase < 0.06);
    assert.equal(beforeCatch.phase, 0.45); assert.equal(afterCatch.phase, 0.55);
  }
  const peer = new Peer('Whistler', 3);
  peer.push({ seq: 1, state: encode({ ...early, phase: 0.95 }, 1) }, 100);
  peer.push({ seq: 2, state: encode(pose('backflip', 0.3, 'barspin', 0.15), 1) }, 200);
  const remote = peer.sample(260);
  assert.ok(remote.live && remote.flip === 'backflip' && remote.flipPhase === 0.2);
  assert.equal(remote.trick, 'barspin'); assert.ok(Math.abs(remote.phase - 0.05) < 1e-8);
});

test('world centimetres, air and remote interpolation cross rebases and the old finish without clamping', () => {
  for (const s of [1200, 10_000, 50_000, 1_234_567.89, 5e9]) {
    const a = encode({ ...racer(s - 1), v: 20, air: 12 }, 1);
    const b = encode({ ...racer(s + 1), v: 20, air: 14 }, 1);
    assert.ok(validate(a, base) && validate(b, a) && !validate(a, b));
    assert.ok(Buffer.byteLength(JSON.stringify(b)) < 256);
    const peer = new Peer('Alta', 2);
    peer.push({ seq: 10, state: a }, 200); peer.push({ seq: 11, state: b }, 300);
    const r = peer.sample(360);
    assert.ok(Math.abs(r.s - s) < 0.00001); assert.equal(r.air, 13);
    const local = place(r.s, r.x, r.air, origin(sector(s)));
    assert.ok(Math.abs(local.z) < 125 && Math.abs(local.y) < 60);
    assert.ok(peer.sample(550).s > s + 2);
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

test('kilometres preserve classic records without comparing sprint points or counting a completed run', t => {
  const format = formats.skyspine, classic = { bestMs: 52100, bestScore: 83002, runs: 7 };
  const mirror = new Map([['labs.skyspine.auto-v1', JSON.stringify({ data: classic, rev: 'local:3' })]]);
  globalThis.localStorage = { getItem: key => mirror.get(key), setItem: (key, value) => mirror.set(key, value) };
  t.after(() => { delete globalThis.localStorage; });
  const progress = createProgress('skyspine');
  assert.equal(format.version(progress.data), 1);
  assert.ok(game.slots.auto[1](progress.data));
  assert.ok(!game.slots.auto[2](progress.data));
  const r = racer(1000.06);
  progress.checkpoint(records(progress.data, r, false));
  assert.deepEqual(progress.data, { bestDistance: 1000, bestScore: score(r), runs: 7, classic });
  assert.equal(format.version(progress.data), 2);
  const banked = records(progress.data, racer(50000.98), true);
  progress.checkpoint(banked);
  assert.equal(banked.bestDistance, 50000); assert.equal(banked.runs, 8);
  assert.deepEqual(createProgress('skyspine').data, banked);
  assert.equal(records(banked, racer(1300), true).bestDistance, 50000);
  assert.ok(!game.slots.auto[1](banked));
  for (const check of [format.valid, game.slots.auto[2]]) {
    assert.ok(check(format.initial) && check(banked));
    for (const bad of [{ bestDistance: -1 }, { bestScore: 2 ** 53 }, { classic: { ...classic, bestMs: 600001 } },
      { runs: 1.4 }, { name: 'a' }, { sound: true }]) assert.ok(!check({ ...banked, ...bad }));
  }
});

test('endless distance and score have separate closed boards from the cached sprint client', () => {
  for (const id of ['distance-v1', 'score-v2']) {
    const board = game.boards[id];
    assert.ok(board({ score: 2 ** 32 + 17, stats: {} }));
    assert.ok(!board({ score: 1, stats: { x: 0 } }));
    for (const n of [-1, 1.5, 2 ** 53, NaN, Infinity, '12']) assert.ok(!board({ score: n, stats: {} }));
  }
  assert.ok(game.boards['time-v1'] && game.boards['score-v1']);
});
