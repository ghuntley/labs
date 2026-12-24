import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { formats, createProgress } from '../../games/progress.js';
import { acceptsHit, confirms, snapshot, decode } from '../../games/sniper/js/rules.js';
import { liveValley } from '../../games/sniper/js/net.js';
import { fixture } from '../realtime/helpers.mjs';

const rules = registry.get('sniper');
const mode = rules.liveModes['valley-v1'];
const state = {
  x: 45.23,
  y: 12.07,
  z: -25.43,
  yaw: 0.123,
  pitch: -0.065,
  crouch: true,
  scope: true,
  shield: 0,
  kills: 3,
  hp: 100,
  life: 0,
  death: null,
};
const sample = snapshot(state);
const event = { shot: 3, target: 2, life: 0, zone: 2, m: 174 };
const death = { by: 1, shot: 3, zone: 2, m: 174 };
const dead = { ...sample, life: 1, death, hp: 0, scope: false };
function closed(validate, good) {
  assert.equal(validate(good), true);
  assert.ok(Buffer.byteLength(JSON.stringify(good)) <= 256);
  for (const v of [null, [], {}, false, 42, '', { ...good, playerId: 'injected' }]) assert.equal(validate(v), false);
  for (const key of Object.keys(good)) {
    const { [key]: _, ...partial } = good;
    assert.equal(validate(partial), false);
    for (const bad of [null, NaN, Infinity, 1.2, '0', {}, Number.MAX_SAFE_INTEGER])
      assert.equal(validate({ ...good, [key]: bad }), false, key);
  }
}
test('only the reviewed live mode; snapshots round trip, bound units and enforce forward life counters', () => {
  assert.equal(rules.modes, undefined);
  assert.deepEqual(Object.keys(rules.liveModes), ['valley-v1']);
  assert.equal(mode.max, 8);
  assert.deepEqual(decode(sample), { ...state, shield: false });
  const { validate } = mode;
  assert.ok(validate(sample));
  closed(validate, dead);
  for (const patch of [
    { x: 12001 },
    { z: -13001 },
    { y: 4001 },
    { y: -2001 },
    { yaw: -3143 },
    { pitch: 1451 },
    { hp: 101 },
    { hp: 0 },
    { life: 1 },
    { death },
    { scope: 1 },
    { kills: 0 },
    { shield: 0 },
    { crouch: 0 },
  ])
    assert.equal(validate({ ...sample, ...patch }, sample), false);
  assert.ok(validate(dead, sample));
  for (const patch of [
    { scope: true },
    { shield: true },
    { death: { ...death, by: 0 } },
    { death: { ...death, extra: 0 } },
    { death: { ...death, zone: 0 } },
    { death: { ...death, shot: 4 } },
    { death: { ...death, m: 4000 } },
  ])
    assert.equal(validate({ ...dead, ...patch }, dead), false);
  const alive = { ...dead, hp: 100, shield: true };
  assert.ok(validate(alive, dead));
  assert.ok(!validate(dead, alive));
  assert.ok(!validate(sample, alive));
  assert.ok(validate({ ...dead, life: 2, death: { by: 0, shot: 0, zone: 0, m: 0 } }, alive));
});
test('strict transient shot contracts: no forged verdict, damage, target life or repeated trigger', () => {
  const { validateEvent } = mode;
  closed(validateEvent, event);
  for (const patch of [
    { shot: 0 },
    { shot: 1e8 },
    { target: 0 },
    { life: -1 },
    { zone: 0 },
    { zone: 6 },
    { m: 401 },
    { m: 0 },
    { damage: 999 },
    { sender: 4 },
  ])
    assert.equal(validateEvent({ ...event, ...patch }), false);
  assert.ok(!validateEvent(event, event));
  assert.ok(!validateEvent({ ...event, shot: 2 }, event));
  const miss = { ...event, shot: 4, target: 0, zone: 0 };
  assert.ok(validateEvent(miss, event));
  assert.ok(!validateEvent({ ...miss, life: 1 }, event));
});
test('spawn shield, wrong victim, late hits, hot joins and old acknowledgements do not award kills', () => {
  assert.ok(acceptsHit(state, 2, event, 1));
  for (const patch of [{ life: 1 }, { hp: 0 }, { shield: 0.1 }])
    assert.ok(!acceptsHit({ ...state, ...patch }, 2, event, 1));
  assert.ok(!acceptsHit(state, 3, event, 1));
  assert.ok(!acceptsHit(state, 2, event, 2));
  const saved = { shotId: 3, life: 0, zone: 2, m: 174 };
  assert.ok(confirms(sample, dead, 1, saved));
  assert.ok(confirms(sample, { ...dead, hp: 100 }, 1, saved));
  assert.ok(!confirms(null, dead, 1, saved));
  assert.ok(!confirms(dead, dead, 1, saved));
  assert.ok(!confirms(sample, dead, 2, saved));
  assert.ok(!confirms(sample, dead, 1));
  for (const patch of [{ shotId: 2 }, { life: 3 }, { zone: 1 }, { m: 55 }])
    assert.ok(!confirms(sample, dead, 1, { ...saved, ...patch }));
});
test('leaderboards, initial local progress and closed v1 checkpoint agree at bounds', () => {
  const caps = { 'score-v1': 20000000, 'longest-shot-v1': 400, 'streak-v1': 999 };
  assert.deepEqual(Object.keys(rules.boards), Object.keys(caps));
  for (const [id, max] of Object.entries(caps)) {
    const validate = rules.boards[id];
    for (const score of [0, max]) assert.ok(validate({ score, stats: {} }));
    for (const score of [-1, 1.5, max + 1, '1']) assert.ok(!validate({ score, stats: {} }));
    assert.ok(!validate({ score: 1, stats: { name: 'bad' } }));
  }
  const data = { bestScore: 20000000, longestShot: 400, bestStreak: 999, totalKills: 1e9 };
  for (const valid of [formats.sniper.valid, rules.slots.auto[1]]) {
    closed(valid, data);
    assert.ok(valid(createProgress('sniper').data));
    for (const key of Object.keys(data)) for (const n of [-1, data[key] + 1]) assert.ok(!valid({ ...data, [key]: n }));
  }
});
test('admission is single-flight, releases a late seat, ignores stale callbacks and clears on loss', async (t) => {
  const oldWindow = globalThis.window,
    oldDocument = globalThis.document;
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
    delete navigator.onLine;
  });
  let status,
    joins = 0,
    left = 0,
    received = 0,
    cleared = 0,
    events = 0;
  const gates = [],
    callbacks = [];
  const client = {
    playerId: 'a',
    onStatus(s) {
      status = s;
    },
    joinLive(id, opts) {
      assert.equal(id, 'valley-v1');
      joins++;
      const gate = Promise.withResolvers();
      gates.push(gate);
      callbacks.push(opts);
      return gate.promise;
    },
  };
  const live = liveValley(client, {
    receive(members, id) {
      received++;
      assert.equal(id, 1);
      assert.equal(members.length, 1);
    },
    event() {
      events++;
    },
    clear() {
      cleared++;
    },
  });
  const view = {
    members: [
      { seatId: 1, online: true, playerId: 'a' },
      { seatId: 2, online: false, playerId: 'b' },
    ],
  };
  const seat = {
    leave() {
      left++;
    },
    send: () => true,
  };
  live.play();
  live.play();
  assert.equal(joins, 1);
  live.leave();
  live.play();
  gates[0].resolve(seat);
  await Promise.resolve();
  assert.equal(left, 1);
  assert.equal(joins, 2);
  callbacks[0].onView(view);
  callbacks[0].onEvent(event, 2);
  assert.equal(received, 0);
  assert.equal(events, 0);
  gates[1].resolve(seat);
  await Promise.resolve();
  callbacks[1].onView(view);
  callbacks[1].onEvent(event, 2);
  assert.equal(received, 1);
  assert.equal(events, 1);
  assert.ok(live.send(sample));
  status('retrying');
  assert.equal(cleared, 2);
  live.leave();
  assert.equal(left, 2);
});
test('real service: drop in, relay one shot to the other seat and confirm death in state', async (t) => {
  const app = await fixture(t);
  const client = async () => {
    const u = await app.guest('/realtime/v1/games/sniper'),
      peer = await u.socket();
    t.after(() => peer.ws.close());
    const { view } = await peer.control('live.join', { mode: 'valley-v1' });
    assert.equal(view.phase, 'running');
    assert.ok(!('code' in view));
    return { ...peer, roomId: view.roomId };
  };
  const a = await client(),
    b = await client();
  assert.equal(a.roomId, b.roomId);
  const roomId = a.roomId;
  a.send({ t: 'room.state', roomId, seq: 1, state: sample });
  b.send({ t: 'room.state', roomId, seq: 1, state: sample });
  a.send({ t: 'live.event', roomId, event });
  const hit = await b.next('live.event');
  assert.equal(hit.seatId, 1);
  assert.deepEqual(hit.event, event);
  b.send({ t: 'room.state', roomId, seq: 2, state: dead });
  await b.control('ping');
  app.advance(125);
  const ack = await a.next('room.snapshot', (m) => m.view.members.some((p) => p.state?.death));
  assert.deepEqual(ack.view.members.find((m) => m.seatId === 2).state.death, death);
});
