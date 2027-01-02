import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/cryptonomicon/core/net.js';
import { Dig, LocalDig } from '../../games/cryptonomicon/core/games/dig.js';
import { yard } from '../../games/cryptonomicon/core/games/arena.js';
import { T } from '../../games/cryptonomicon/core/tuning.js';

const { R, OP, WHERE, CS, PH } = N;
globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/cryptonomicon/js/live.js');

function room(n = 3) {
  const w = N.initial(42), seats = Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), prev = {};
  const r = { w, seats, now: 1000 };
  N.presence(w, seats, r.now);
  r.put = (id, q = [], where = WHERE.DIG, g = w.g) => {
    const s = { w: where, c: 0, s: 0, p: [0, 0, 0], f: 0, g, n: (prev[id]?.n || 0) + q.length, q };
    assert.ok(N.validState(s, prev[id])); N.reduce(w, s, prev[id], { seatId: id, now: r.now }); prev[id] = s; return s;
  };
  r.wait = ms => { for (let t = 0; t < ms; t += 250) { r.now += 250; N.tick(w, r.now); } };
  r.dig = (id, i) => { for (let k = 0; k < R.digNeed; k++) { r.now += R.actGapMs; r.put(id, [[OP.DIG, i]]); } };
  return r;
}
const row = (w, id) => w.p.find(p => p[0] === id);

test('state and events are validated and stay small', () => {
  const s = { w: 3, c: 103, s: 63, p: [-2000, -2000, -315], f: 15, g: 1e9, n: 4, q: [[7, 7], [7, 7], [7, 7], [7, 7]] };
  assert.ok(N.validState(s)); assert.ok(JSON.stringify({ ...s, n: 1e9 }).length < 256);
  for (const bad of [{ w: 4 }, { c: 104 }, { s: -1 }, { p: [0, 0] }, { p: [2001, 0, 0] }, { p: [0.5, 0, 0] }, { f: 16 }, { n: 9 }, { q: [[8, 0]] , n: 1 }, { q: [[1, 8]], n: 1 }, { q: Array(5).fill([1, 0]), n: 5 }, { x: 1 }]) assert.ok(!N.validState({ ...s, ...bad }), JSON.stringify(bad));
  assert.ok(!N.validState(null)); assert.ok(!N.validState({ ...s, n: 3, q: [] }, s));
  assert.ok(N.validEvent({ n: 1, k: 0, a: 5, b: -5 })); assert.ok(!N.validEvent({ n: 1, k: 0, a: 5, b: -5 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, k: 9, a: 0, b: 0 }));
});

test('intel is shared and rate limited', () => {
  const r = room(2); r.put(1, [[OP.INTEL, 0], [OP.INTEL, 0]], WHERE.STORY);
  assert.equal(r.w.intel, 1); assert.equal(r.w.by, 1); assert.equal(r.w.ph, PH.IDLE);
  r.now += R.intelGapMs; r.put(1, [[OP.INTEL, 0]], WHERE.STORY); assert.equal(r.w.intel, 2);
});

test('AI partners fill the crew and step aside for people', () => {
  const r = room(3); r.put(1); assert.equal(r.w.ph, PH.PLAY); assert.equal(r.w.p.filter(p => p[0] < 0).length, 2);
  r.put(2); assert.equal(r.w.p.filter(p => p[0] < 0).length, 1);
  r.put(3); assert.equal(r.w.p.filter(p => p[0] < 0).length, 0);
  for (const i of [1, 2, 3]) r.put(i, [], WHERE.STORY); assert.equal(r.w.ph, PH.IDLE);
});

test('a cache is decoded, dug, carried and banked once', () => {
  const r = room(); for (const i of [1, 2, 3]) r.put(i);
  r.put(1, [[OP.DECODE, 0]]); assert.equal(r.w.c[0][0], CS.FOUND);
  r.put(1, [[OP.DIG, 0], [OP.DIG, 0], [OP.DIG, 0]]); assert.equal(r.w.c[0][1], 1, 'digging is rate limited');
  r.put(2, [[OP.DECODE, 1]], WHERE.DIG, r.w.g + 1); assert.equal(N.count(r.w, CS.FOUND), 1, 'stale rounds are ignored');
  r.dig(2, 0); assert.equal(r.w.c[0][0], CS.OPEN);
  r.put(1, [[OP.TAKE, 0]]); r.put(2, [[OP.TAKE, 0]]); assert.equal(r.w.c[0][2], 1);
  r.put(2, [[OP.BANK, 0]]); assert.equal(r.w.c[0][0], CS.CARRIED);
  r.seats[0].online = false; N.presence(r.w, r.seats, r.now); assert.equal(r.w.c[0][0], CS.OPEN, 'a dropped player releases the gold');
  r.put(2, [[OP.TAKE, 0], [OP.BANK, 0]]); assert.equal(r.w.c[0][0], CS.BANKED); assert.equal(row(r.w, 2)[2], 1);
});

test('rounds are won or lost and start again', () => {
  const r = room(); for (const i of [1, 2, 3]) r.put(i);
  for (let i = 0; i < R.goal; i++) { r.put(1, [[OP.DECODE, 0]]); const k = r.w.c.findIndex(c => c[0] === CS.FOUND); r.dig(1, k); r.put(1, [[OP.TAKE, k], [OP.BANK, k]]); }
  assert.equal(r.w.ph, PH.WON); assert.ok(row(r.w, 1)[1] > R.ptsWin); assert.equal(row(r.w, 2)[1], 0);
  const g = r.w.g; r.wait(R.restMs + 500); assert.equal(r.w.g, g + 1); assert.equal(r.w.ph, PH.PLAY);
  r.put(1, [[OP.DECODE, 0]]); r.wait(R.rivalEveryMs + 500); assert.equal(r.w.rv[0], 0);
  r.put(2, [[OP.REPEL, 0]]); assert.equal(r.w.rv.length, 0); assert.equal(row(r.w, 2)[1], R.ptsRepel);
  r.wait(R.rivalEveryMs + R.rivalFuseMs + 500); assert.equal(r.w.c[0][0], CS.LOST);
  r.wait(R.roundMs); assert.ok(r.w.g > g + 1 || r.w.ph === PH.LOST);
});

test('a full room stays within the snapshot budget', () => {
  const r = room(R.seats); for (let i = 1; i <= R.seats; i++) r.put(i);
  assert.ok(JSON.stringify(r.w).length < 2000);
  for (let i = 0; i < R.caches; i++) { const p = N.cachePos(9, 3, i); assert.ok(Math.hypot(p.x, p.z) < 40); }
});

test('the dig can be played offline, with or without the player', () => {
  const set = yard(36, 36);
  for (const auto of [true, false]) {
    const m = new Dig({}, { set, src: new LocalDig(5) });
    for (let i = 0; i < 60 * 320 && !m.result; i++) { m.update(T.stepS, auto ? m.auto(T.stepS) : {}); m.events.length = 0; }
    assert.ok(m.result); if (auto) { assert.ok(m.result.won); assert.ok(m.result.score > 0); }
  }
});

test('the link delivers each command once', async () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1, online: true }], 0);
  let prev = null, seq = 0, opts, applied = 0; const sent = [];
  const view = () => ({ roomId: 'r', shared: JSON.parse(JSON.stringify(w)), members: [{ playerId: 'me', seatId: 1, online: true, state: prev, seq }] });
  const h = { view: view(), send: s => (sent.push(s), true), leave() {}, emit() {} };
  const client = { playerId: 'me', onStatus() {}, now: () => 0, joinLive: async (_, o) => ((opts = o), h) };
  const L = new Link(); L.setClient(client); L.me.w = WHERE.DIG; L.start(); await new Promise(r => setTimeout(r, 0));
  const deliver = () => { for (const s of sent.splice(0)) { assert.ok(N.validState(s, prev)); applied += s.n - (prev?.n || 0); N.reduce(w, s, prev, { seatId: 1, now: 0 }); prev = s; seq++; } opts.onView(view()); };
  deliver();
  L.send([[OP.DECODE, 0]]); L.send([[OP.DECODE, 1], [OP.DECODE, 2]]); L.flush(); L.me.x = 3; L.flush();
  deliver(); L.flush(); deliver();
  assert.equal(applied, 3); assert.equal(N.count(w, CS.FOUND), 3); assert.equal(L.queue.length, 0);
  L.stop(); assert.ok(!L.live);
});
