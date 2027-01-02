import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/howling-dark.mjs';
import { MODE, NET, EV, encode, decode } from '../../games/howling-dark/js/net.js';
import { Game } from '../../games/howling-dark/js/sim.js';
import { CHAPTERS, blank, validSave, record, checkpoint } from '../../games/howling-dark/js/campaign.js';
import { PLACES } from '../../games/howling-dark/js/places.js';
import { arenaChapter, ARENA_I } from '../../games/howling-dark/js/arena.js';
import { T } from '../../games/howling-dark/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/howling-dark/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.howlingDark(exact, integer), M = R.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const make = n => { const g = new Game(n > 80 ? arenaChapter() : CHAPTERS[n - 1], { instant: true }); g.skipTalk(); return g; };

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
  h.join = async (id, n = 5) => {
    const g = make(n), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'rally', 'grace', 'omen', 'omenEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxChapter, S.MAX_CHAPTER); assert.equal(NET.maxPlace, S.MAX_PLACE);
  assert.ok(CHAPTERS.length <= S.MAX_CHAPTER && PLACES.length <= S.MAX_PLACE);
  assert.ok(T.rallyCooldownS * 1000 >= S.RALLY_MS);
  for (const c of CHAPTERS) { const g = new Game(c, { instant: true }); const st = encode(g, { d: 0, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null), c.title); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const g = make(3); Object.assign(g.p, { x: 1e9, z: -1e9, yaw: -100 });
  const st = encode(g, { d: 1e12, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const d of [blank(), record(blank(), 79, 20000, { lore: 5, mercy: 2 }), checkpoint(blank(), 4, 2, { guile: 1 }), checkpoint(blank(), 4, 2, {}, { ...make(5).snapshot(), ops: Array(40).fill(100) }), checkpoint(blank(), 4, 2, {}, make(1).snapshot()), { ...blank(), mark: [1] }, { ...blank(), tal: 32768 }, { ...blank(), art: 3 }, { ...blank(), pit: 20001 }, { ...blank(), done: [0, 0, 2 ** 30] }, { ...blank(), valor: -1 }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  const pit = make(100); assert.ok(M.validate(encode(pit, { d: 0, c: 0, k: 0, o: 0 }), null)); assert.equal(decode(encode(pit, { d: 0, c: 0, k: 0, o: 0 })).scene, ARENA_I);
  assert.ok(R.boards[MODE]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[MODE]({ score: T.maxScore + 1, stats: {} }));
});

test('members see, rally and aid one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 2);
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Trooper b');
  b.g.p.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.rally(); a.l.rally(); h.run([a, b, c], 0.2);
  assert.equal(b.has('rally'), 1, 'rallies are rate limited'); assert.equal(c.has('rally'), 1); assert.equal(a.has('rally'), 0);
  a.l.emit(EV.kill); assert.equal(b.has('event'), 1);
  c.l.attach(make(5)); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('grace'), 1); assert.equal(b.has('grace'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('visions are faced together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.OMEN_EVERY_MS / 2000 + 1);
  assert.equal(a.has('omen'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'omenEnd'), ['omenEnd', true, false]);
  h.run([a, b], (S.OMEN_EVERY_MS + S.OMEN_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'omenEnd')[1][1], false);
});

test('a lone member meets no visions and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('omen'), 0);
  a.l.rally(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('rally'), 0);
});

test('aid never lands the killing blow', () => {
  const g = make(5); for (let i = 0; i < 90; i++) g.step(1 / 60);
  const f = g.alive[0], hp = f.hp; g.aid(f, 10); assert.equal(f.hp, hp - 10);
  g.aid(f, 1e6); assert.ok(f.hp >= 1);
});
