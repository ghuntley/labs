import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../../services/realtime/big-lebowski-league.mjs';
import { encode, decodeRolls, encodeRolls, legal, FORMATS, MODE, SEATS, STATUS, Room } from '../../../games/big-lebowski/js/bowl/net.js';
import { LIMITS, pack, throwFor } from '../../../games/big-lebowski/js/bowl/aim.js';
import { turn, liveTotal } from '../../../games/big-lebowski/js/bowl/score.js';
import { league, REGULARS, GUESTS } from '../../../games/big-lebowski/js/bowl/league.js';
import { Echo } from '../../../games/big-lebowski/js/bowl/plan.js';
import { ALLPINS } from '../../../games/big-lebowski/js/bowl/lane.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { prepare, loadLayout, knownModel } from '../../../games/big-lebowski/js/core/load.js';
import { pilot } from '../../../games/big-lebowski/js/core/pilot.js';
import { Link } from '../../../games/big-lebowski/js/app/live.js';
import { mulberry } from '../../../games/big-lebowski/js/core/world.js';

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const REG = S.league(exact, integer), M = REG.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const layout = await loadLayout('alley');
const T5 = [100, 200, 800, 300, 40];

function world(n = 2) {
  const h = { now: 1000, w: M.shared.initial(1), seats: [] };
  h.presence = () => M.shared.presence(h.w, h.seats, h.now);
  for (let i = 1; i <= n; i++) h.seats.push({ seatId: i, online: true });
  h.presence();
  h.put = (id, o) => { const s = encode({ g: h.w.g, f: 1, s: 1, ...o }); assert.ok(M.validate(s, null), JSON.stringify(s)); h.now += 1000; h.w = M.shared.reduce(h.w, s, null, { seatId: id, now: h.now }); return h.w.seats.find(p => p.seatId === id); };
  h.tick = ms => { h.now += ms; return M.shared.tick(h.w, h.now); };
  return h;
}
const randomCard = (count, r) => { const a = []; for (;;) { const t = turn(a, count); if (t.done) return a; a.push(r() < 0.3 ? t.standing : Math.floor(r() * (t.standing + 1))); } };

test('client and server agree on formats, limits and scoring', () => {
  assert.deepEqual(FORMATS, S.FORMATS); assert.deepEqual(LIMITS, S.LIMITS); assert.equal(SEATS, S.SEATS); assert.equal(GUESTS.length, S.CHARS);
  const r = mulberry(5);
  for (const count of FORMATS) for (let i = 0; i < 300; i++) {
    const card = randomCard(count, r);
    assert.deepEqual(decodeRolls(encodeRolls(card)), card);
    for (let n = 0; n <= card.length; n++) {
      const part = card.slice(0, n), a = turn(part, count), b = S.standing(part, count);
      assert.equal(a.done, b.done); if (!a.done) { assert.equal(a.frame, b.frame); assert.equal(a.standing, b.up); }
      assert.equal(S.score(part, count), liveTotal(part, count));
    }
    assert.equal(S.standing(card.concat(0), count), null);
    assert.deepEqual(legal(card.concat(3), count), card);
  }
  assert.equal(S.score(Array(12).fill(10), 10), 300);
  assert.ok(REG.boards[MODE]({ score: 300, stats: {} })); assert.ok(!REG.boards[MODE]({ score: 301, stats: {} }));
});

test('wire state is small, bounded and strictly checked', () => {
  const big = encode({ g: 1e6, f: 2, rolls: Array(20).fill(0), t: [-480, -900, 1150, 600, -90], m: 1023, k: 1023, c: 7, x: -0.5, s: 3 });
  assert.ok(JSON.stringify(big).length < 200); assert.ok(M.validate(big));
  assert.ok(M.validate(encode({ g: NaN, f: 9, rolls: [10, 55], t: [1e9, NaN, -5, 2.5, 1e3], m: 5000, k: -3, c: 99, x: Infinity, s: 8 })));
  const ok = encode({ g: 1, f: 1, rolls: [3], t: T5, m: 1023, k: 1016, s: 1 });
  for (const bad of [null, [], {}, { ...ok, extra: 1 }, { ...ok, r: 'b' }, { ...ok, r: '99' }, { ...ok, r: '0'.repeat(22) }, { ...ok, r: 5 }, { ...ok, t: [1, 2] }, { ...ok, t: [0, 0, 99999, 0, 0] },
    { ...ok, t: 'x' }, { ...ok, m: 1, k: 2 }, { ...ok, f: 3 }, { ...ok, c: 8 }, { ...ok, g: -1 }, { ...ok, x: 0.5 }]) assert.equal(M.validate(bad), false, JSON.stringify(bad));
  assert.ok(M.validateEvent({ n: 1, k: 0 })); assert.ok(!M.validateEvent({ n: 1, k: 0 }, { n: 1 })); assert.ok(!M.validateEvent({ n: 2, k: 9 })); assert.ok(!M.validateEvent(null));
  // nothing thrown, whatever arrives
  const w = M.shared.initial();
  assert.equal(M.shared.reduce(w, null, null, {}), w); assert.equal(M.shared.tick(null, 0), false); M.shared.presence(null, null, 0);
});

test('a round runs from the first ball to the final standings', () => {
  const h = world(2);
  h.put(1, { f: 0 }); assert.equal(h.w.f, 0);
  h.put(2, { f: 2 }); assert.equal(h.w.f, 0, 'the first choice holds');
  h.put(2, { f: 0 });
  let p = h.put(1, { f: 0, rolls: [10], t: T5, m: 1023, k: 0 });
  assert.equal(h.w.ph, 1); assert.deepEqual(p.t, T5); assert.equal(p.pts, 20);
  p = h.put(1, { f: 0, rolls: [10] }); assert.equal(p.r, 'a', 'repeats change nothing');
  p = h.put(1, { f: 0, rolls: [3, 3] }); assert.equal(p.r, 'a', 'cards only grow');
  p = h.put(1, { f: 0, rolls: [10, 4], t: T5, m: 1023, k: 0 }); assert.deepEqual(p.t, [], 'a throw that contradicts the card is dropped');
  p = h.put(1, { f: 0, g: 7, rolls: [10, 4, 2] }); assert.equal(p.r, 'a4');
  h.put(2, { f: 0, rolls: [5] });
  h.put(1, { f: 0, rolls: [10, 4, 6] }); h.put(1, { f: 0, rolls: [10, 4, 6, 10] });
  assert.equal(h.w.ph, 1);
  for (const c of [[5, 5], [5, 5, 10], [5, 5, 10, 10]]) h.put(2, { f: 0, rolls: c });
  assert.equal(h.w.ph, 2); assert.equal(h.w.win, 1);
  h.put(1, { f: 0, s: 3 }); assert.equal(h.w.ph, 2);
  h.put(2, { f: 0, s: 3 }); assert.equal(h.w.ph, 0); assert.equal(h.w.g, 2); assert.equal(h.w.seats[0].r, '');
});

test('latecomers, leavers, idlers and returning bowlers', () => {
  const h = world(1);
  h.put(1, { rolls: [7] });
  h.seats.push({ seatId: 2, online: true }); h.presence();
  assert.equal(h.put(2, { rolls: [9] }).r, '9');
  // a returning bowler on a new seat brings the card back
  h.seats = h.seats.filter(s => s.seatId !== 2); h.presence();
  h.seats.push({ seatId: 3, online: true }); h.presence();
  assert.equal(h.put(3, { rolls: [9, 1, 10] }).r, '91a');
  assert.equal(new Set(h.w.seats.map(p => p.lane)).size, 2);
  for (let i = 4; i < 9; i++) h.seats.push({ seatId: i, online: true });
  h.presence(); assert.equal(h.w.seats.length, 4);
  h.put(3, { rolls: [9, 1, 10, 10, 10, 10] });
  assert.equal(h.w.ph, 1);
  h.tick(S.IDLE_MS + 1); assert.equal(h.w.ph, 2, 'idle bowlers do not hold up the round');
  h.tick(S.BREAK_MS + 1); assert.equal(h.w.ph, 0);
  h.put(1, { rolls: [1] }); h.tick(1e7); assert.equal(h.w.ph, 2, 'rounds have a hard end');
});

function client(o = {}) {
  const scores = []; let starts = 0;
  const def = league({ seed: 3, ...o, board: { start: () => starts++, finish: s => scores.push(s) } });
  const said = [];
  const g = new Director(prepare({ id: 'league', n: 0, i: 63, title: 'League Night' }, { noMellow: true, ...def }), 0, layout, { on: (e, x) => { if (e === 'line') said.push(x.line.block); } }, { quick: !!o.quick });
  g.start();
  return { g, def, scores, said, L: g.state.league, get starts() { return starts; } };
}
const step = (c, sec, inp = g => pilot(g, { pace: Infinity }), dt = 1 / 30) => { for (let i = 0; i < sec / dt; i++) c.g.update(dt, inp(c.g)); };

test('a solo game against the regulars plays through and can be left', () => {
  for (const m of [...GUESTS, ...REGULARS.map(r => r.id)]) assert.ok(knownModel(m), m);
  const c = client();
  for (const r of REGULARS) for (const k of ['hello', 'strike', 'miss', 'nice', 'poor', 'win', 'lose']) assert.ok(c.g.ch.blocks[`${r.id}_${k}`], `${r.id}_${k}`);
  step(c, 1, g => pilot(g, { pick: () => 2 }));
  assert.equal(c.L.count, 3); assert.equal(c.L.others.length, 3); assert.equal(c.starts, 1);
  let n = 0; while (c.L.phase !== 'final' && n++ < 30 * 200) c.g.update(1 / 30, pilot(c.g, { pace: Infinity }));
  assert.equal(c.L.phase, 'final'); assert.equal(c.scores.length, 1); assert.ok(c.scores[0] >= 0 && c.scores[0] <= 60);
  assert.equal(c.L.result.rows.length, 4); assert.ok(c.said.length >= 2, 'the regulars talk');
  step(c, 5, g => pilot(g, { pick: () => 1 }));
  assert.equal(c.g.mode, 'end');
});

test('quick mode hurries through', () => {
  const c = client({ quick: true });
  let n = 0; while (!c.scores.length && n++ < 30 * 90) c.g.update(1 / 30, pilot(c.g));
  assert.equal(c.scores.length, 1);
});

test('a replayed throw always leaves the reported pins', () => {
  const L = throwFor(ALLPINS);
  assert.deepEqual(new Echo(L, ALLPINS, [7, 10]).work().left, [7, 10]);
  assert.equal(pack(L).length, 5);
});

// A stand-in hub joining several clients.
function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  h.presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); h.presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); h.presence(); } };
    } });
  h.join = async id => {
    const link = new Link(); link.setClient(h.client(id));
    const c = client({ link, live: true }); c.link = link; link.attach(c.def.session);
    await null; await null; await null; return c;
  };
  h.run = (cs, sec, until = () => false) => {
    for (let i = 0; i < sec * 20 && !until(); i++) {
      h.now += 50;
      for (const c of cs) { if (c.paused) continue; c.g.update(0.05, c.inp ? c.inp(c.g) : pilot(c.g, { pace: Infinity, pick: g => (g.ask.list.length === 3 ? 2 : 0) })); c.link.update(0.05); }
      M.shared.tick(h.w, h.now); if (i % 2) h.push();
    }
  };
  return h;
}

test('two players share a round, see each other throw, and survive a pause', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 30, () => a.L.card?.all.length >= 1);
  assert.equal(a.L.others.filter(o => o.ai).length, 3, 'regulars keep a lone player company');
  const b = await h.join('b');
  h.run([a, b], 3);
  assert.equal(b.L.count, 3, 'the newcomer joins the running format');
  assert.ok(a.L.others.length === 1 && a.L.others[0].peer, 'regulars make way');
  assert.ok(b.L.others[0].shown.length >= 1, 'the newcomer sees the score so far');
  let saw = false;
  h.run([a, b], 40, () => (saw ||= b.L.others[0]?.run.st.phase === 'roll'));
  assert.ok(saw, 'throws are replayed');
  // pause and come back on a new seat
  h.run([a, b], 30, () => b.L.card.all.length >= 1);
  const had = b.L.card.all.length; b.link.leave(); b.paused = true; h.run([a], 1);
  assert.equal(a.L.others.filter(o => o.peer).length, 0);
  b.paused = false; b.link.attach(b.def.session); await null; await null; await null;
  h.run([a, b], 1);
  assert.ok(h.w.seats.find(p => p.seatId === b.link.seat).r.length >= had);
  assert.ok(a.def.room.emote(0));
  h.run([a, b], 200, () => a.L.phase === 'final' && b.L.phase === 'final');
  assert.equal(a.L.phase, 'final'); assert.equal(b.L.phase, 'final');
  assert.equal(a.L.result.rows.find(r => r[0] !== 'You')[1], b.scores[0]);
  assert.equal(b.L.result.rows.find(r => r[0] !== 'You')[1], a.scores[0]);
  h.run([a, b], 20, () => h.w.g === 2 && a.L.phase === 'play' && b.L.phase === 'play');
  assert.equal(h.w.g, 2); assert.equal(a.scores.length, 1);
});

test('losing the network never stops play', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], 20, () => a.L.card?.all.length >= 1);
  a.link.drop('retrying'); a.link.room = null;
  h.run([a], 200, () => a.scores.length);
  assert.equal(a.scores.length, 1);
  const r = new Room({ seat: 1, now: () => 0 }); r.view({ members: [] }, true); assert.equal(r.session.state(), null);
  assert.equal(STATUS.ready, 3);
});
