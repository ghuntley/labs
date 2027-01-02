import test from 'node:test';
import assert from 'node:assert/strict';
import { slaughterhouseFive } from '../../services/realtime/slaughterhouse-five.mjs';
import { DRIFT, PAGE, BOARD_STORY, BOARD_PAGE, NET, packPose, unpackPose, validSave, blank } from '../../games/slaughterhouse-five/core/net.js';
import { Game } from '../../games/slaughterhouse-five/core/game.js';
import { Coop } from '../../games/slaughterhouse-five/core/coop.js';
import { MOMENTS } from '../../games/slaughterhouse-five/core/book.js';
import { record } from '../../games/slaughterhouse-five/core/save.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/slaughterhouse-five/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = slaughterhouseFive(exact, integer);
const J = o => JSON.parse(JSON.stringify(o));

function hub(mode) {
  const M = R.liveModes[mode], h = { now: 5000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, mode);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, i = 0, o = {}) => {
    const log = [], on = Object.fromEntries(['join', 'part', 'move', 'light', 'window', 'emote', 'drop'].map(k => [k, (...a) => { log.push([k, ...a]); if (k === 'drop' && g.coop) g.release(); }]));
    const l = new Link(on), g = mode === PAGE ? new Coop(MOMENTS, { seed: 4, now: () => h.now, ...o }) : new Game(MOMENTS);
    if (g.coop) g.enter(); else g.load(i);
    l.setClient(h.client(id)); l.attach(g, mode); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { if (p.g.coop) { if (p.g.stale()) p.g.enter(); p.g.update(0.1); p.g.events.length = 0; } p.l.update(0.1); } M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  const D = R.liveModes[DRIFT], P = R.liveModes[PAGE];
  const p = packPose(1e9, NaN, -100); assert.ok(unpackPose(packPose(3.2, -4, 1)).x === 3.2);
  const st = { m: 3, p, f: 7, d: 5, l: 1 };
  assert.ok(D.validate(st, null)); assert.ok(!D.validate({ ...st, d: 4 }, st)); assert.ok(!D.validate({ ...st, x: 1 }, null)); assert.ok(!D.validate({ ...st, m: 256 }, null));
  assert.ok(P.validate({ r: 1, p, k: 4095, h: 12 })); assert.ok(!P.validate({ r: 1, p, k: 4096, h: 0 }));
  assert.ok(D.validateEvent({ n: 1, k: 0 }, null) && !D.validateEvent({ n: 1, k: 0 }, { n: 1, k: 0 }) && !D.validateEvent({ n: 2, k: 9 }, null));
  for (const d of [blank(), record(blank(), 3), { ...blank(), at: 999 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  for (const b of [BOARD_STORY, BOARD_PAGE]) { assert.ok(R.boards[b]({ score: NET.maxScore, stats: {} })); assert.ok(!R.boards[b]({ score: NET.maxScore + 1, stats: {} })); }
  const w = {}; assert.equal(D.shared.reduce(w, st, st, { seatId: 1, now: 1 }), w, 'a fault is contained');
});

test('travellers see each other, send light and open a window together', async () => {
  const h = hub(DRIFT), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 20), all = [a, b, c];
  h.run(all, 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1); assert.equal(a.l.here[0].name, 'Traveller b');
  b.g.me.x += 3; h.run(all, 1); assert.ok(Math.abs(a.l.here[0].x - b.g.me.x) < 0.1);
  c.l.deed(2); h.run(all, 0.3); assert.equal(h.w.glow, 2);
  a.l.deed(2); h.run(all, 0.3); assert.equal(h.w.glow, 6, 'a shared moment counts double');
  a.l.light(); a.l.light(); h.run(all, 0.3); assert.equal(c.has('light'), 1); assert.equal(a.has('light'), 0);
  assert.ok(a.l.emote(1)); assert.ok(!a.l.emote(1)); assert.equal(b.has('emote'), 1);
  c.g.load(0); h.run(all, 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  b.l.deed(1000); h.run(all, 0.3); assert.ok(h.w.glow <= 8 + NET.burst * 2, 'deeds are rate limited');
  for (let i = 0; i < 10 && !h.w.windows; i++) { a.l.deed(3); h.run(all, 1); }
  assert.equal(c.has('window'), 1);
  const d = await h.join('d'); h.run([d], 0.5); assert.equal(d.has('window') + d.has('light'), 0, 'late joiners get no replay');
  h.run(all, NET.windowMs / 1000); assert.equal(h.w.glow, 0); assert.equal(h.w.until, 0);
  b.l.leave(); h.run(all, 0.3); assert.equal(a.has('part'), 1);
});

test('All at Once stays local alone and joins company', async () => {
  const h = hub(PAGE), a = await h.join('a', 0, { auto: true });
  h.run([a], 6); assert.ok(!a.g.remote && a.g.bots.length === 2 && h.w.r === 0);
  const earned = a.g.mine.s; assert.ok(earned > 0);
  const b = await h.join('b', 0, { auto: true }); h.run([a, b], 1);
  assert.ok(a.g.remote && b.g.remote); assert.equal(a.g.round, b.g.round); assert.deepEqual(a.g.frags.map(f => f.x), b.g.frags.map(f => f.x));
  assert.equal(a.l.here.length, 1); assert.ok(a.g.mine.s >= earned);
  h.run([a, b], 40); assert.ok(h.w.read >= 1, 'a page is read together');
  const before = a.g.mine.s, page = a.g.w.page, left = a.g.left;
  a.l.leave(); assert.ok(!a.g.remote && !a.g.stale()); assert.equal(a.g.mine.s, before); assert.equal(a.g.w.page, page); assert.ok(Math.abs(a.g.left - left) < 0.01);
  h.run([a, b], 2); assert.ok(b.g.remote);
  a.l.attach(a.g, PAGE); await null; await null; await null; h.run([a, b], 0.5); assert.ok(a.g.remote); assert.ok(a.g.mine.s >= before);
});

test('the referee settles claims once and opens twins for two', () => {
  const M = R.liveModes[PAGE].shared, w = M.initial(7), seats = [1, 2].map(seatId => ({ seatId, online: true }));
  M.presence(w, seats.slice(0, 1), 0); assert.equal(w.r, 0);
  M.presence(w, seats, 0); assert.equal(w.r, 1); assert.ok(w.at >= 0 && w.at < NET.places);
  const put = (seatId, k, h = 0, now = 100, r = w.r) => M.reduce(w, { r, p: [0, 0, 0], k, h }, null, { seatId, now });
  put(1, 1, 0, 100, 99); assert.equal(w.got, 0, 'stale rounds are ignored');
  put(1, 1); put(2, 1); assert.equal(w.crew[1].s, NET.fragPts); assert.equal(w.crew[2].s, 0);
  put(1, 1 << 11); assert.equal(w.got, 1, 'twins cannot be claimed alone');
  put(1, 0, 11); put(2, 0, 11); assert.equal(w.crew[2].s, NET.twinPts);
  put(1, 0, 12, 1000); assert.ok(!M.tick(w, 2000)); assert.ok(M.tick(w, 1000 + NET.twinMs));
  put(2, 1023, 0, 8000); assert.equal(w.ph, 1); assert.equal(w.read, 1);
  let now = 8000; for (let i = 0; i < 20 && w.ph !== 2; i++) { now = w.end; M.tick(w, now); }
  assert.equal(w.ph, 2); M.tick(w, w.end); assert.equal(w.page, 1); assert.equal(w.crew[1].s, 0); assert.equal(w.run, 2);
  assert.ok(JSON.stringify(w).length < 2000);
});
