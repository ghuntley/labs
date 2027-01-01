import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../../games/violin-hero/js/quartet.js';
import { Ensemble } from '../../games/violin-hero/js/ensemble.js';
import { Engine } from '../../games/violin-hero/js/engine.js';
import { Bot } from '../../games/violin-hero/js/bot.js';
import { buildChart } from '../../games/violin-hero/js/chart.js';
import { violinHero } from '../../services/realtime/violin-hero.mjs';
import * as R from '../../games/violin-hero/js/records.js';
import { SONGS } from '../../games/violin-hero/js/songs.js';
import { LEVELS } from '../../games/violin-hero/js/tuning.js';

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const st = (w, o = {}) => ({ r: w.round, k: w.song, s: 0, c: 0, n: 0, h: 0, l: 0, f: 0, d: 1, a: 0, x: 0, e: 0, ...o });
function room(n = 2, now = 1e6) {
  const w = Q.initial(0), seats = Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
  Q.presence(w, seats, now);
  const put = (id, t, o) => Q.reduce(w, st(w, o), null, { seatId: id, now: t });
  for (const s of seats) put(s.seatId, now);
  return { w, seats, put, t0: w.start };
}

test('wire state is closed, bounded, small and monotonic', () => {
  const { w } = room(), ok = st(w, { s: 10, n: 5, h: 1, x: 1 });
  assert.ok(Q.validState(ok, null));
  const max = { r: 1e9, k: 4, s: Q.Q.maxPts, c: 5000, n: 5000, h: 100, l: 3, f: 31, d: 3, a: 5, x: 100, e: 120000 };
  assert.ok(Q.validState(max)); assert.ok(JSON.stringify(max).length <= 256);
  for (const k in max) { for (const bad of [max[k] + 1, -1, 1.5, '1', null]) assert.equal(Q.validState({ ...max, [k]: bad }), false, k); }
  assert.equal(Q.validState({ ...ok, name: 'x' }), false); assert.equal(Q.validState(null), false); assert.equal(Q.validState([]), false);
  for (const k of ['s', 'n', 'h', 'x', 'r']) assert.equal(Q.validState({ ...ok, [k]: ok[k] - 1 }, ok), false);
  assert.ok(Q.validState(st(w, { r: w.round + 1 }), ok));
});
test('the founder may bring a song; later arrivals may not', () => {
  const w = Q.initial(0); Q.presence(w, [{ seatId: 1, online: true }], 1e6);
  Q.reduce(w, st(w, { k: 3, e: 100000 - 2000 }), null, { seatId: 1, now: 1e6 });
  assert.equal(w.song, 3); assert.equal(w.start, 1e6 + 2000); assert.equal(w.round, 1);
  Q.reduce(w, st(w, { k: 1, e: 100000 }), null, { seatId: 1, now: 1e6 }); assert.equal(w.song, 3);
});
test('scores are capped by the clock and stale rounds are ignored', () => {
  const { w, put, t0 } = room();
  put(1, t0 + 10000, { s: Q.Q.maxPts }); assert.equal(w.rows[0].s, Q.Q.slack + 10 * Q.Q.ptsPerSec);
  put(2, t0 + 10000, { s: 500, r: w.round + 1 }); assert.equal(w.rows[1].s, 0);
});
test('shared harmony triggers a tutti for everyone, then cools down', () => {
  const { w, put, t0 } = room(); let n = 0, t = t0;
  while (!w.tutti && t < t0 + 60000) { t += 500; n += 2; put(1, t, { n, c: n }); put(2, t, { n, c: n }); }
  assert.ok(w.tutti > t); assert.ok(t - t0 > 8000 && t - t0 < 45000, `tutti after ${t - t0}`);
  assert.equal(w.tuttis, 1);
  assert.ok(Q.tick(w, w.tutti)); assert.equal(w.tutti, 0);
  // A flood of claimed notes in one instant cannot refill it.
  const r2 = room(); r2.put(1, r2.t0 + 1000, { n: 4000, c: 4000, h: 90 }); r2.put(1, r2.t0 + 1100, { n: 4100, c: 4100, h: 99 });
  assert.ok(r2.w.harm < 40 && !r2.w.tutti);
});
test('a crescendo lifts wavering bandmates and rewards the helper once per cooldown', () => {
  const { w, put, t0 } = room(3);
  put(2, t0 + 5000, { f: Q.F.WAVER }); put(3, t0 + 5000, {});
  put(1, t0 + 5200, { x: 1 });
  assert.deepEqual(w.lifts[0].to, [2]); assert.equal(w.rows[0].s, Q.Q.liftPts); assert.equal(w.rows[1].got, 1);
  put(2, t0 + 6000, { f: Q.F.WAVER }); put(1, t0 + 6100, { x: 2 }); assert.equal(w.lifts.length, 1);
  put(2, t0 + 20000, { f: Q.F.WAVER }); put(1, t0 + 20100, { x: 3 }); assert.equal(w.lifts.length, 2);
});
test('rounds close with a crown, roll to the next piece, and reset when abandoned', () => {
  const { w, put, t0 } = room();
  put(1, t0 + 5000, { s: 100 }); put(2, t0 + 5000, { s: 900 });
  assert.ok(Q.tick(w, w.end)); assert.ok(w.done); assert.equal(w.rows[0].id, 2); assert.deepEqual(w.crowns, [{ id: 2, n: 1 }]);
  put(1, w.end + 10, { s: 5000 }); assert.equal(w.rows[1].s, 100);
  assert.ok(Q.tick(w, w.next)); assert.equal(w.song, 1); assert.equal(w.round, 2);
  put(1, w.start + 100, { s: 5 });
  Q.presence(w, [{ seatId: 1, online: false }], w.start + 9000); assert.equal(w.round, 2, 'a lone dropout keeps the round');
  Q.presence(w, [{ seatId: 1, online: true }], w.start + 9500); assert.equal(w.round, 2);
  Q.presence(w, [{ seatId: 1, online: false }, { seatId: 7, online: true }], w.start + 10000); assert.equal(w.round, 3);
});
test('the shared world stays small under churn', () => {
  const { w, put, t0 } = room(4);
  for (let i = 5; i < 60; i++) put(i, t0 + i * 1000, { n: 3 });
  assert.ok(w.rows.length <= Q.Q.maxRows); assert.ok(JSON.stringify(w).length < 4000);
});

test('registry: one board per piece and difficulty, and the same save contract as the client', () => {
  const g = violinHero(exact, integer);
  assert.deepEqual(Object.keys(g.boards), SONGS.flatMap(s => LEVELS.map(l => `${s.id}-${l.id}-v1`)));
  const b = g.boards['tango-hard-v1']; assert.ok(b({ score: 1000, stats: {} })); assert.ok(!b({ score: R.MAX_SCORE + 1, stats: {} })); assert.ok(!b({ score: 1, stats: { a: 1 } }));
  const good = R.bank(R.blank(), { song: 2, level: 3, res: { score: 99999, stars: 4, hits: 300, maxCombo: 120, full: true } });
  const top = { ...good, ...R.LIMITS, best: good.best.map(() => R.MAX_SCORE), stars: '5'.repeat(20) };
  const bads = [null, [], {}, { ...good, x: 1 }, { ...good, plays: -1 }, { ...good, best: [1] }, { ...good, stars: '6'.repeat(20) }, { ...top, notes: top.notes + 1 }, { ...good, best: good.best.map(() => 0.5) }];
  for (const v of [g.slots.auto[1], R.validRecord]) { assert.ok(v(good)); assert.ok(v(top)); assert.ok(v(R.blank())); for (const d of bads) assert.equal(v(d), false); }
  assert.ok(JSON.stringify(top).length < 3000);
});

// ---- client side of the ensemble against an in-memory hub
function hub() {
  let now = 5e6; const w = Q.initial(2), seats = new Map(); let next = 1;
  const H = { w, now: () => now, adv: ms => { now += ms; Q.tick(w, now); },
    view: () => ({ roomId: 'r1', shared: JSON.parse(JSON.stringify(w)), members: [...seats].map(([id, s]) => ({ playerId: s.p, seatId: id, name: 'Guest-ABCD1234', online: true, state: s.state })) }),
    join(p) { const id = next++; seats.set(id, { p, state: null }); H.pres(); return id; },
    pres() { Q.presence(w, [...seats.keys()].map(seatId => ({ seatId, online: true })), now); },
    send(id, s) { const m = seats.get(id); assert.ok(Q.validState(s, m.state), JSON.stringify(s)); Q.reduce(w, s, m.state, { seatId: id, now }); m.state = s; },
    drop(id) { seats.delete(id); H.pres(); } };
  return H;
}
function client(H, p, song) {
  const c = { ev: [] };
  c.ens = new Ensemble({ song, level: 1, look: 0, now: H.now, onEvent: e => { c.ev.push(e.type); if (e.type === 'round') c.fresh(); } });
  c.fresh = () => { c.e = new Engine(buildChart(c.ens.sc, 1), { auto: true, noFail: true, solo: false, startAt: c.ens.t > 0.5 ? c.ens.t : -Infinity }); c.bot = new Bot(c.e); };
  c.fresh();
  c.join = () => { c.id = H.join(p); c.sync(); };
  c.sync = () => c.ens.adopt(H.view(), p, x => x);
  c.step = () => { c.bot.update(c.ens.t); c.e.update(c.ens.t); c.ens.update(0.25, c.e); if (c.ens.live && !c.ens.w.done) H.send(c.id, c.ens.outgoing(c.e)); };
  return c;
}
const runFor = (H, cs, sec) => { for (let i = 0; i < sec * 4; i++) { H.adv(250); for (const c of cs) { c.step(); if (c.ens.live) c.sync(); } } };

test('offline ensemble: three bandmates, a full round, standings and an encore', () => {
  const H = hub(), c = client(H, 'a', 0);
  assert.equal(c.ens.members().length, 3);
  runFor(H, [c], 60); assert.ok(c.ev.includes('tutti'));
  runFor(H, [c], 55); assert.ok(c.ev.includes('done'));
  const rows = c.ens.standings(); assert.equal(rows.length, 4); assert.ok(rows[0].me, 'flawless play wins');
  runFor(H, [c], 12); assert.ok(c.ev.includes('round')); assert.equal(c.ens.song, 1);
});
test('going live keeps the founder in place, brings guests to the same bar, and survives a dropout', () => {
  const H = hub(), a = client(H, 'a', 3), b = client(H, 'b', 0);
  runFor(H, [a], 1); const e0 = a.e; a.join(); runFor(H, [a], 2);
  assert.equal(a.e, e0); assert.equal(H.w.song, 3); assert.ok(!a.ev.includes('round')); assert.equal(a.ens.members().length, 2);
  b.join(); a.sync(); assert.equal(b.ens.song, 3); assert.ok(Math.abs(a.ens.t - b.ens.t) < 0.01);
  assert.equal(a.ens.bots.length, 0); assert.equal(b.ens.members()[0].live, true);
  runFor(H, [a, b], 40);
  assert.ok(a.ev.includes('tutti') && b.ev.includes('tutti'));
  assert.ok(a.ens.members()[0].score > 0);
  const eb = b.e; b.ens.detach(); assert.ok(!b.ens.live); assert.equal(b.ens.bots.length, 3);
  runFor(H, [a, b], 2); b.sync(); assert.ok(b.ens.live); assert.equal(b.e, eb, 'resumed without restarting');
  runFor(H, [a, b], 70); assert.ok(a.ev.includes('done') && b.ev.includes('done'));
  assert.equal(a.ens.standings().length, 2);
  H.drop(b.id); a.sync(); assert.ok(a.ev.includes('leave'));
});
