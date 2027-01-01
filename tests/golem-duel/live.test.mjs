import test from 'node:test';
import assert from 'node:assert/strict';
import { Rivals } from '../../games/golem-duel/js/live.js';
import { encode, MODE } from '../../games/golem-duel/js/wire.js';
import { T } from '../../games/golem-duel/js/tuning.js';

const n = (o = {}) => ({ state: 'playing', health: 1500, phase: 1, pips: 4, ms: 1000, ...o });
const tick = () => new Promise((r) => setImmediate(r));

function rig({ fail = [], hold = false } = {}) {
  const env = { t: 0, performance: { now: () => env.t }, navigator: { onLine: true }, document: { hidden: false } };
  const c = { playerId: 'me', joins: 0, sent: [], left: 0, onStatus(f) { c.status = f; } };
  c.joinLive = async (mode, o) => {
    assert.equal(mode, MODE); c.joins++;
    if (fail.length) throw fail.shift();
    if (hold) await new Promise((r) => { c.release = r; });
    c.o = o;
    return { view: { members: [{ playerId: 'me', seatId: 1, online: true }] }, send: (s) => { c.sent.push(s); return true; }, leave: () => { c.left++; o.onClose('left'); } };
  };
  const told = [];
  const r = new Rivals(c, { env, tell: (w, x) => told.push([w, x.name]) });
  const view = (seq, state, online = true) => c.o.onView({ members: [{ playerId: 'me', seatId: 1, online: true }, { playerId: 'b', name: 'Bryn', seatId: 2, online, seq, state }] });
  return { env, c, r, told, view };
}

test('joins, baselines rivals and reports changes', async () => {
  const { c, r, told, view } = rig();
  r.start(); r.start(); await tick();
  assert.equal(c.joins, 1); assert.equal(r.status, 'live');
  view(1, encode(n({ phase: 2, health: 500 }), 1));
  assert.equal(r.list().length, 1); assert.deepEqual(told, []);
  view(2, encode(n({ state: 'won', phase: 2, health: 0, ms: 60000 }), 1));
  view(2, encode(n({ state: 'won', phase: 2, health: 0, ms: 60000 }), 1));
  assert.deepEqual(told, [['won', 'Bryn']]);
  view(3, { hacked: true });
  assert.equal(r.list()[0].seq, 2);
  view(4, null, false);
  assert.equal(r.list().length, 0);
});

test('sends at a bounded rate and drops stale rivals', async () => {
  const { env, c, r, view } = rig();
  r.send(n(), 1); assert.equal(c.sent.length, 0);
  r.start(); await tick();
  for (let i = 0; i < 60; i++) { env.t += 16; r.send(n({ ms: i * 16, health: 1500 - i }), 1); }
  assert.ok(c.sent.length >= 3 && c.sent.length <= 5);
  const before = c.sent.length;
  r.send(n({ state: 'lost', pips: 0, health: 1400, ms: 2000 }), 1, false, true);
  env.t += 1000; r.send(n({ state: 'lost', pips: 0, health: 1400, ms: 2000 }), 1);
  assert.equal(c.sent.length, before + 1);
  env.t += T.keepAliveMs; r.send(n({ state: 'lost', pips: 0, health: 1400, ms: 2000 }), 1);
  assert.equal(c.sent.length, before + 2);
  view(1, encode(n(), 1));
  env.t += T.rivalStaleMs + 1;
  assert.equal(r.list().length, 0);
});

test('loss clears rivals, leaving releases the seat, late joins are released', async () => {
  const a = rig();
  a.r.start(); await tick();
  a.view(1, encode(n(), 1));
  a.c.status('retrying');
  assert.equal(a.r.status, 'away'); assert.equal(a.r.list().length, 0);
  a.view(2, encode(n(), 1));
  assert.equal(a.r.status, 'live');
  a.r.stop();
  assert.equal(a.c.left, 1); assert.equal(a.r.status, 'off');
  a.r.start(); await tick();
  assert.equal(a.c.joins, 2);

  const b = rig({ hold: true });
  b.r.start(); b.r.stop(); b.c.release(); await tick();
  assert.equal(b.c.left, 1); assert.equal(b.r.room, null); assert.equal(b.r.status, 'off');
});

test('failed admission retries; replacement stops for good', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { c, r } = rig({ fail: [{ code: 'unavailable' }] });
  r.start(); await tick();
  assert.equal(r.status, 'away');
  t.mock.timers.tick(T.retryBaseMs + 400); await tick();
  assert.equal(r.status, 'live');
  c.o.onClose('replaced');
  assert.equal(r.status, 'off');
  r.stop(); r.start(); await tick();
  assert.equal(c.joins, 2);
});

test('offline stays local', async () => {
  const { env, c, r } = rig();
  env.navigator.onLine = false;
  r.start(); await tick();
  assert.equal(c.joins, 0); assert.equal(r.status, 'away');
});
