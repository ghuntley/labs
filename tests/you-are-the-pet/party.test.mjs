import test from 'node:test';
import assert from 'node:assert/strict';
import { R, OP, EV, KIND, initial, presence, tick, reduce, validState, dropPos } from '../../games/you-are-the-pet/js/referee.js';
import { LocalRoom, Director, makePartyWorld, packLook, unpackLook, VENUES } from '../../games/you-are-the-pet/js/party.js';
import { Bot } from '../../games/you-are-the-pet/js/bot.js';
import { T } from '../../games/you-are-the-pet/js/tuning.js';
import { LIMITS, blank } from '../../games/you-are-the-pet/js/records.js';
import { registry } from '../../services/realtime/registry.mjs';

const st = (o = {}) => ({ r: 1, x: 500, y: 0, f: 0, s: 0, k: 0, c: 0, o: [], ...o });
function lobby(n = 2) {
  const w = initial(42); let now = 1e6; const seq = {};
  presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), now);
  const L = {
    w, get now() { return now; },
    wait(ms) { for (let t = 0; t < ms; t += 50) { now += 50; tick(w, now); } },
    put(id, o) { reduce(w, st({ r: w.round, ...o }), null, { seatId: id, now }); },
    op(id, op, arg = 0, o) { seq[id] = (seq[id] ?? 0) + 1; L.put(id, { ...o, o: [[seq[id], op, arg]] }); },
    until(f, max = 20000) { for (let t = 0; t < max && !f(); t += 50) L.wait(50); assert.ok(f()); },
  };
  for (let i = 1; i <= n; i++) L.put(i);
  return L;
}

test('wire state is closed, bounded and small', () => {
  assert.ok(validState(st(), null));
  const big = st({ r: 1e9, x: 1000, y: 400, f: 255, s: R.maxScore, k: 4095, c: 1e6, o: [1, 2, 3, 4].map(i => [1e9 - 10 + i, 3, 1e9]) });
  assert.ok(validState(big, null)); assert.ok(JSON.stringify(big).length <= 256);
  for (const bad of [null, [], {}, st({ x: 1001 }), st({ y: -1 }), st({ s: 1.5 }), st({ extra: 1 }), st({ o: [[1, 9, 0]] }), st({ o: [[1, OP.bonk, 5]] }), st({ o: [[2, 1, 0], [1, 1, 0]] }), st({ o: Array(5).fill([1, 1, 0]) }), st({ o: 'x' })]) assert.equal(validState(bad, null), false);
  assert.equal(validState(st({ c: 1 }), st({ c: 2 })), false);
});

test('registry matches the client records and boards', () => {
  const g = registry.get('you-are-the-pet'), ok = g.slots.auto[1];
  assert.ok(ok(blank()) && ok({ ...LIMITS }));
  for (const k in LIMITS) assert.equal(ok({ ...blank(), [k]: LIMITS[k] + 1 }), false);
  assert.ok(g.boards['life-v1']({ score: 10, stats: {} }) && !g.boards['roomies-v1']({ score: R.maxScore + 1, stats: {} }));
  assert.equal(g.liveModes['roomies-v1'].max, R.seats); assert.equal(VENUES.length, R.venues);
});

test('pets tug the shared cursor and the last one steering gets the credit', () => {
  const L = lobby(2); L.until(() => L.w.own.st === 2);
  const a = (L.w.own.cur + 1) % 5;
  L.op(1, OP.bonk, a); assert.equal(L.w.own.cur, a); assert.equal(L.w.own.by, 1);
  L.op(1, OP.bonk, 0 === a ? 1 : 0); assert.equal(L.w.own.cur, a, 'cooldown');
  L.op(2, OP.bonk, 0); L.until(() => L.w.own.st === 3);
  const fired = L.w.log.findLast(e => e[1] === EV.fire); assert.equal(fired[2], 0); assert.equal(fired[4], 2);
});

test('a snack goes to exactly one pet, and only from nearby', () => {
  const L = lobby(2); L.op(1, OP.hack, 0); L.wait(R.fallMs + 300);
  const d = L.w.drops.find(d => KIND[d[1]] === 'meal'), [x] = dropPos(d, L.now);
  L.op(2, OP.claim, d[0], { x: x > 500 ? 0 : 1000 }); assert.equal(d[5], 0);
  L.op(2, OP.claim, d[0], { x }); L.op(1, OP.claim, d[0], { x });
  assert.equal(d[5], 2);
});

test('replayed ops, spam and far-away shoves are ignored', () => {
  const L = lobby(2);
  L.put(1, { o: [[1, OP.hack, 0]] }); const n = L.w.seq; L.put(1, { o: [[1, OP.hack, 0]] }); assert.equal(L.w.seq, n);
  L.put(1, { o: [[2, OP.hack, 1]] }); assert.equal(L.w.seq, n);
  L.put(2, { x: 1000 }); L.put(1, { x: 0, o: [[3, OP.shove, 2]] }); assert.equal(L.w.seq, n);
  L.put(1, { x: 950, o: [[4, OP.shove, 2]] }); assert.equal(L.w.log.at(-1)[1], EV.shove);
  const m = L.w.seq; L.put(2, { x: 1000, o: [[1, OP.shove, 99]] }); assert.equal(L.w.seq, m);
});

test('scores are capped by elapsed time, hype starts a party, rounds roll over', () => {
  const L = lobby(2); L.wait(1000); L.put(1, { s: R.maxScore });
  assert.ok(L.w.rows[0].s <= R.scoreSlack + R.scorePerSec * 1.1);
  for (let c = 6; c < 200 && !L.w.party; c += 6) L.put(1, { c });
  assert.ok(L.w.party > L.now);
  L.wait(R.roundMs + R.graceMs); assert.ok(L.w.done); assert.equal(L.w.rows[0].id, 1);
  L.wait(R.podiumMs + 100); assert.equal(L.w.round, 2); assert.equal(L.w.rows[0].s, 0);
});

test('shared state stays bounded in a full, frantic room', () => {
  const L = lobby(6); let peak = 0;
  for (let i = 0; i < 800; i++) { for (let id = 1; id <= 6; id++) L.op(id, 1 + ((i + id) % 5), (i + id) % 5 === 2 ? (L.w.drops[0]?.[0] ?? 0) : (i + id) % 5, { c: i * 3, x: 500 }); L.wait(100); peak = Math.max(peak, JSON.stringify(L.w).length); assert.ok(L.w.drops.length <= R.maxDrops && L.w.log.length <= R.maxLog); }
  assert.ok(peak < 6000, `peak ${peak}`);
});

test('an offline room of bots plays a whole round through the same referee', () => {
  const room = new LocalRoom({ seed: 3, bots: 3 }), b = new Bot(room.w, room.me);
  const seen = new Set(); let prev = null;
  while (!room.over) { b.update(T.stepSec); room.step(); for (const e of room.w.events) seen.add(e.type); room.w.events.length = 0;
    if (Math.round(room.w.t / T.stepSec) % 30 === 0) { const s = room.dir.encode([...room.dir.seats.values()][0]); assert.ok(validState(s, prev)); prev = s; } }
  for (const k of ['arrive', 'press', 'eat', 'fire']) assert.ok(seen.has(k), k);
  assert.ok(room.w.pets.every(p => p.score > 500));
  let rolled = false; for (let i = 0; i < 15 / T.stepSec && !rolled; i++) rolled = room.step();
  assert.ok(rolled); assert.equal(room.me.score, 0);
});

test('remote pets are mirrored across room shapes', () => {
  const L = lobby(2); const { w, me } = makePartyWorld({ venue: 0, seed: 1, room: 'snug', skin: 0, mut: 'ears' });
  const d = new Director(w, { now: () => L.now, send() {} }); d.seat(me, 1); d.apply(L.w);
  const p = d.peer(2, 'Pal', st({ x: 1000, k: packLook(3, 'horn') }));
  assert.equal(p.x, w.W); assert.deepEqual(unpackLook(packLook(3, 'horn')), { skin: 3, muts: ['horn'] });
  d.peer(2, 'Pal', st({ x: 900, f: 5 << 4 })); assert.ok(w.events.some(e => e.type === 'beep'));
  d.clearPeers(); assert.equal(w.pets.length, 1);
});
