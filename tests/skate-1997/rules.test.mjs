import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../games/skate-1997/js/rules.js';
import { registry } from '../../services/realtime/registry.mjs';

const rules = registry.get('skate-1997'), mode = rules.liveModes[L.LIVE_MODE];
const S = o => L.encode({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, mode: 'ride', ...o });

test('wire state is compact, bounded and closed', () => {
  const max = S({ x: -250, y: 80, z: -200, yaw: -3.14159, speed: 40, mode: 'bail', trick: 40, flags: 127, look: 7, deck: 7, heat: 5, e: 1e6, v: 2e7 });
  assert.ok(JSON.stringify(max).length <= 256); assert.ok(mode.validate(max));
  assert.ok(mode.validate(S({ x: 1e9, y: NaN, z: -1e9, yaw: 99, speed: 1e9 })));
  for (const k of Object.keys(max)) { for (const bad of [null, '1', 0.5, 1e12, -1e12]) assert.equal(mode.validate({ ...max, [k]: bad }), false, k); }
  assert.equal(mode.validate({ ...max, name: 'x' }), false); assert.equal(mode.validate(null), false);
  const d = L.decode(S({ x: 12.3, z: -4.5, look: 5, deck: 3, mode: 'grind' })); assert.deepEqual([d.x, d.z, d.look, d.deck, d.mode], [12.3, -4.5, 5, 3, 'grind']);
});
test('events are closed and move forward', () => {
  assert.ok(mode.validateEvent({ n: 1, k: 1, a: 2 }));
  assert.ok(!mode.validateEvent({ n: 1, k: 1, a: 2 }, { n: 1 })); assert.ok(!mode.validateEvent({ n: 2, k: 1, a: 99 })); assert.ok(!mode.validateEvent({ n: 2, k: 9, a: 0 })); assert.ok(!mode.validateEvent({ n: 2, k: 0, a: 'hi' }));
});
test('saves and scores are validated identically', () => {
  const ok = rules.slots.auto[1]; assert.ok(ok({ ...L.SAVE0 }));
  for (const k of Object.keys(L.SAVE0)) for (const bad of [-1, 1.5, '1', null, 1e12]) assert.equal(ok({ ...L.SAVE0, [k]: bad }), false, k);
  assert.equal(ok({ ...L.SAVE0, deck: 3 }), false); assert.equal(ok({ ...L.SAVE0, muted: true }), false);
  const b = rules.boards[L.BOARD]; assert.ok(b({ score: 1000, stats: {} })); assert.ok(!b({ score: -1, stats: {} })); assert.ok(!b({ score: 1, stats: { a: 1 } }));
});

function arena(kind, seats = [1, 2]) {
  const w = mode.shared.initial(42); let now = 1000;
  mode.shared.presence(w, seats.map(seatId => ({ seatId, online: true })), now);
  now = w.at; assert.ok(mode.shared.tick(w, now)); assert.equal(w.phase, 'gather'); w.kind = L.KINDS.indexOf(kind); w.venue = 0;
  now = w.at; mode.shared.tick(w, now); assert.equal(w.phase, 'play');
  return { w, now, put: (seatId, o) => mode.shared.reduce(w, S({ e: w.n, ...o }), null, { seatId, now }) };
}
test('can rush: first claim wins, claims need proximity', () => {
  const { w, put } = arena('rush'); const [x, z] = L.canSpot(w, 0);
  put(1, { x: x + 50, z, v: 1 }); assert.equal(w.total, 0);
  put(1, { x, z, v: 1 }); put(2, { x, z, v: 1 }); put(1, { x, z, v: 1 });
  assert.deepEqual(w.scores, { 1: 1 });
  put(2, { x, z, v: 1 << 12 }); assert.equal(w.total, 1, 'second wave still closed');
  for (let i = 0; i < L.RUSH_CANS; i++) { const [cx, cz] = L.canSpot(w, i); put(2, { x: cx, z: cz, v: 1 << i }); }
  assert.equal(w.phase, 'result'); assert.equal(w.winner, 2);
});
test('hot spot: idempotent, capped, inside the zone', () => {
  const { w, put } = arena('jam'); const { x, z } = L.VENUES[0];
  put(1, { x, z, v: 500 }); put(1, { x, z, v: 500 }); put(1, { x, z, v: 100 }); assert.equal(w.scores[1], 500);
  put(2, { x: x + 200, z, v: 500 }); put(2, { x, z, v: 500, e: w.n + 1 }); put(9, { x, z, v: 500 }); assert.deepEqual(w.scores, { 1: 500 });
  put(2, { x, z, v: 2e7 }); assert.equal(w.scores[2], L.MAX_GAIN);
});
test('sprint: gates in order, first finisher wins', () => {
  const { w, put } = arena('sprint'); const G = L.SPRINTS[0].gates;
  put(1, { x: G[10][0], z: G[10][1], v: 11 }); assert.equal(w.scores[1], undefined);
  G.forEach(([x, z], i) => put(2, { x, z, v: i + 1 })); assert.equal(w.phase, 'play');
  G.forEach(([x, z], i) => put(1, { x, z, v: i + 1 })); assert.equal(w.phase, 'result');
});
test('crew jam fills together; leavers are dropped; the cycle repeats', () => {
  const { w, put, now } = arena('crew', [1, 2, 3]); const { x, z } = L.VENUES[0];
  mode.shared.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now); assert.deepEqual(w.seats, [1, 2]);
  put(1, { x, z, v: w.goal / 2 }); put(2, { x, z, v: w.goal / 2 }); assert.equal(w.phase, 'result'); assert.ok(w.winner);
  mode.shared.tick(w, w.at); assert.equal(w.phase, 'rest'); mode.shared.tick(w, w.at); assert.equal(w.n, 2);
  assert.ok(JSON.stringify(w).length < 600);
});
