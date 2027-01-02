import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/live-free-or-die.mjs';
import { MODE, FREE_BOARD, FREE, NET, EV, placeOf, encode, decode } from '../../games/live-free-or-die/js/net.js';
import { createMission, autoplay } from '../../games/live-free-or-die/js/sim/index.js';
import { IDS, LIMITS, blank, validSave, record, award, bookmark, recordFree } from '../../games/live-free-or-die/js/campaign.js';
import { T } from '../../games/live-free-or-die/js/tuning.js';

const { Link } = await import('../../games/live-free-or-die/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.liveFreeOrDie(exact, integer), M = R.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const zero = { d: 0, c: 0, k: 0, o: 0 };
const place = id => (id === 'free' ? FREE : placeOf(0, IDS.indexOf(id)));

function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, mission = 'ascent') => {
    const g = createMission(mission), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'aid', 'built', 'raid', 'raidEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, place(mission)); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxPlace, S.MAX_PLACE);
  assert.ok(T.aidCooldownS * 1000 >= S.AID_MS); assert.ok(placeOf(0, IDS.length - 1) < FREE);
  for (const id of [...IDS, 'free']) {
    const g = createMission(id); for (let i = 0; i < 150; i++) { g.step(1 / 30, g.drive(1 / 30)); g.events.length = 0; }
    const st = encode(g, place(id), zero); assert.ok(M.validate(st, null), id); assert.ok(Math.abs(decode(st).x - g.pose().x) <= 0.5);
  }
  const st = encode({ pose: () => ({ x: 1e9, y: NaN, z: -1e9, yaw: -100 }), progress: 7, beams: 500, firing: true }, 999, { d: 1e12, c: 1e12, k: 1e12, o: 1e12 });
  assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256); assert.ok(decode(st).firing); assert.equal(decode(st).b, 63);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, g: 101 }, null));
  for (const d of [blank(), record(award(blank(), 'tub', 3, 3000), 40), bookmark(recordFree(blank(), 9e9), 500, 99, 999), { ...blank(), done: [0, 0, 0, 2 ** 30] }, { ...blank(), at: 128 }, { ...blank(), stars: 'x' }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  assert.ok(T.scoreBase + 3 * T.scoreStar + T.scoreTimeMax + 1500 <= LIMITS.best);
  assert.ok(R.boards[MODE]({ score: LIMITS.best, stats: {} })); assert.ok(!R.boards[MODE]({ score: LIMITS.best + 1, stats: {} }));
  assert.ok(R.boards[FREE_BOARD]({ score: autoplay('free', { hz: 10 }).score, stats: {} })); assert.ok(!R.boards[FREE_BOARD]({ score: LIMITS.free + 1, stats: {} }));
});

test('crews see, supply and build with one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 'free');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Crew b'); assert.equal(a.l.peers.get(c.l.seat).b, 3);
  b.g.p.x += 30; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.6);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('aid'), 1, 'supply drops are rate limited'); assert.equal(c.has('aid'), 1); assert.equal(a.has('aid'), 0);
  a.l.emit(EV.deed); assert.equal(b.has('event'), 1);
  c.l.attach(createMission('ascent'), place('ascent')); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  c.l.cleared(); assert.equal(h.w.won, 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('built'), 1); assert.equal(b.has('built'), 1);
  h.run([a, b, c], S.GLOW_MS / 1000 + 1); assert.equal(h.w.work, 0);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('raids are faced together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.RAID_EVERY_MS / 2000 + 1);
  assert.equal(a.has('raid'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'raidEnd'), ['raidEnd', true, false]);
  h.run([a, b], (S.RAID_EVERY_MS + S.RAID_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'raidEnd')[1][1], false);
});

test('a lone crew meets no raids and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 120); assert.equal(a.has('raid'), 0);
  a.l.give(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('aid'), 0);
});
