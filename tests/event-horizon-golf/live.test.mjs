import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as W from '../../games/event-horizon-golf/js/round.js';
import { Arena, encode, decode, callsign, EMOTES } from '../../games/event-horizon-golf/js/arena.js';
import { COURSE } from '../../games/event-horizon-golf/js/course.js';
import { compile, angleToStep } from '../../games/event-horizon-golf/js/physics.js';
import { HolePlay, strokePoints, maxStrokes, POINTS } from '../../games/event-horizon-golf/js/game.js';
import { records, withHole, withTour, MAX_TOUR } from '../../games/event-horizon-golf/js/records.js';

const { LIVE } = W;
const rules = registry.get('event-horizon-golf');
const open = rules.liveModes['open-v1'], club = rules.modes['club-v1'];
const at = { x: -100.5, y: 20.3 };
const st = (round, n, o = {}) => encode(round, n, at, { a: 100, p: 500, k: 0, t: 240, m: 0, s: -1 }, o);

test('hub rules mirror the course and scoring', () => {
  assert.deepEqual(W.PARS, COURSE.map(h => h.par));
  for (const par of [3, 4, 5]) {
    assert.equal(W.capFor(par), maxStrokes(par));
    for (let s = 1; s <= 9; s++) assert.equal(W.holePoints(s, par), strokePoints(s, par));
  }
  assert.equal(LIVE.maxBonus, 3 * POINTS.mote + POINTS.styleCap);
  assert.equal(LIVE.cometPts, POINTS.comet);
});

test('state packets are closed, bounded, forward-only and fit 256 bytes', () => {
  const s = st(1, 3, { s: 2 });
  assert.ok(open.validate(s, null));
  assert.ok(club.validate(s));
  assert.deepEqual(decode(s).from, at);
  const max = { r: 1e9, n: 1e7, h: [-20000, -20000, 7199, 1000, 1, 1e6, 5, 1300], o: 8, e: [-20000, -20000], s: 9, f: 9, b: 450, c: 1, d: 2, w: 1, x: 999997 };
  assert.ok(open.validate(max, s));
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  for (const bad of [null, [], {}, { ...s, pts: 900 }, { ...s, n: 2 }, { ...s, s: 10 }, { ...s, b: 451 }, { ...s, d: 3 },
    { ...s, h: [0, 0, 7200, 0, 0, 0, 0, -1] }, { ...s, h: [0, 0, 0, 0, 0, 0, 6, -1] }, { ...s, e: [0.5, 0] }, { ...s, x: 6 }, { ...s, o: '1' }]) {
    assert.equal(open.validate(bad, s), false);
  }
  assert.ok(open.validateEvent({ n: 1, k: EMOTES.length - 1 }));
  for (const bad of [{ n: 1, k: 0 }, { n: 2, k: 6 }, { n: 2, k: 1, text: 'hi' }, null]) assert.equal(open.validateEvent(bad, { n: 1, k: 0 }), false);
});

test('saved records and the tour board agree on both sides', () => {
  const d = withTour(withHole(records.initial, 0, 1, true), 3200, 33);
  assert.equal(d.aces, 1);
  assert.equal(withHole(d, 0, 4, true).holes[0], 1);
  assert.equal(withHole(d, 1, 7, false).holes[1], 0);
  for (const valid of [records.valid, rules.slots.auto[1]]) {
    assert.ok(valid(records.initial) && valid(d));
    for (const bad of [null, {}, { ...d, holes: [1] }, { ...d, low: 3 }, { ...d, tour: MAX_TOUR + 1 }, { ...d, muted: true }, { ...d, holes: Array(9).fill(10) }]) assert.equal(valid(bad), false);
  }
  assert.ok(rules.boards['tour-v1']({ score: MAX_TOUR, stats: {} }));
  assert.equal(rules.boards['tour-v1']({ score: MAX_TOUR + 1, stats: {} }), false);
});

test('a round shares mass and the golden star, rewards the first in and moves on', () => {
  let now = 1000;
  const w = W.createRound(1, now, { start: 0 });
  W.addPlayer(w, 1, now); W.addPlayer(w, 2, now);
  W.apply(w, 1, st(1, 1, { s: 2, f: 1 }), now);
  W.apply(w, 1, st(1, 1, { s: 2, f: 1 }), now); // repeats are idempotent
  W.apply(w, 2, st(1, 1, { s: 2, f: 1, c: 1 }), now);
  W.apply(w, 1, st(1, 2, { s: 3, f: 1, c: 1 }), now);
  assert.equal(w.mass, 2);
  assert.equal(w.comet, 2);
  assert.equal(W.apply(w, 1, st(7, 3, { s: 9, f: 9 }), now), false, 'stale round ignored');

  now += 10000;
  W.apply(w, 1, st(1, 2, { s: 3, f: 1, b: 50, d: 1 }), now);
  assert.equal(w.players[0].pts, 300 + 50 + LIVE.firstBonus);
  assert.equal(w.ends, now + LIVE.hurryMs);
  W.apply(w, 1, st(1, 3, { s: 1, d: 1 }), now);
  assert.equal(w.players[0].pts, 450, 'a finished card is final');

  assert.equal(W.addPlayer(w, 3, now + 20000).in, false, 'late arrivals sit out');
  W.apply(w, 2, st(1, 2, { s: 4, f: 1, d: 1 }), now);
  assert.equal(w.players[1].pts, 200 + LIVE.cometPts);
  assert.equal(w.ends, now + LIVE.closeMs);
  now += LIVE.closeMs;
  assert.ok(W.advance(w, now));
  assert.equal(w.phase, 'tally');
  assert.deepEqual(w.players.map(p => p.total), [450, 450, 0]);
  now += LIVE.tallyMs;
  W.advance(w, now);
  assert.deepEqual([w.phase, w.round, w.hole, w.mass, w.comet], ['play', 2, 1, 0, 0]);
  assert.ok(w.players.every(p => p.in && !p.done));

  now += LIVE.playMs;
  W.advance(w, now);
  assert.ok(w.players.every(p => p.done && !p.sunk && p.s === W.capFor(3)));
});

test('mass is capped, a sink needs a stroke, and only a lone founder picks the hole', () => {
  const w = W.createRound(9, 0);
  W.addPlayer(w, 1, 0);
  const pick = h => encode(0, 0, at, { a: 0, p: 0, k: 0, t: h, m: 0, s: -1 });
  assert.equal(W.apply(w, 1, pick(9), 0), false);
  assert.ok(W.apply(w, 1, pick(6), 0));
  assert.equal(W.apply(w, 1, pick(2), 0), false);
  assert.equal(w.hole, 6);
  W.apply(w, 1, st(1, 1, { s: 0, d: 1 }), 0);
  assert.equal(w.players[0].done, false);
  W.apply(w, 1, st(1, 2, { s: 8, f: 8 }), 0);
  assert.equal(w.mass, LIVE.maxMass);
  const seen = new Set();
  const tour = W.createRound(77, 0);
  for (let i = 0; i < 9; i++) { seen.add(tour.hole); W.advance(tour, tour.ends); W.advance(tour, tour.ends); }
  assert.equal(seen.size, 9);
});

test('hub reducer: presence, clock and bounded snapshots', () => {
  const view = open.shared.initial(42);
  const seats = [1, 2, 3, 4, 5, 6, 7, 8].map(seatId => ({ seatId, online: true }));
  open.shared.presence(view, seats, 5000);
  assert.equal(view.t0, 5000);
  assert.equal(new Set(view.players.map(p => p.col)).size, 8);
  assert.ok(JSON.stringify(view).length < 2000);
  open.shared.reduce(view, st(1, 1, { s: 2, f: 1 }), null, { seatId: 4, now: 6000 });
  assert.equal(view.mass, 1);
  open.shared.presence(view, seats.slice(1), 7000);
  assert.equal(view.players.length, 7);
  assert.equal(open.shared.tick(view, 8000), false);
  assert.equal(open.shared.tick(view, 5000 + LIVE.playMs), true);
  assert.equal(view.phase, 'tally');
});

test('private match runs five holes, keeps a card and ends on forfeit', () => {
  const M = club.match;
  const m = M.initial(['a', 'b', 'c']);
  assert.equal(M.view(m, 'a').world, null);
  let now = 0;
  M.act(m, 'a', st(999, 0), now);
  for (let i = 1; i <= LIVE.matchHoles; i++) {
    for (const id of ['a', 'b', 'c']) M.act(m, id, st(i, i, { s: id === 'b' ? 2 : 4, d: 1 }), now);
    now += LIVE.closeMs; M.act(m, 'a', st(i, i), now);
    now += LIVE.tallyMs; M.act(m, 'a', st(i, i), now);
  }
  assert.ok(M.finished(m));
  const v = M.view(m, 'b');
  assert.equal(v.me, 2);
  assert.equal(v.world.phase, 'over');
  assert.deepEqual(v.world.players[1].card, [2, 2, 2, 2, 2]);
  assert.ok(v.world.players[1].total > v.world.players[0].total);
  M.forfeit(m, 'a');
  assert.equal(M.view(m, 'b').world.players.length, 3, 'results survive leaving');

  const q = M.initial(['a', 'b']);
  M.act(q, 'a', st(1, 0), 0);
  M.forfeit(q, 'b');
  assert.ok(M.finished(q));
});

// ---- client arena
const courses = [];
const course = i => (courses[i] ||= compile(COURSE[i]));
function arena(opts) {
  const env = { t: 0, sent: [], log: [] };
  const log = k => (r, ...rest) => env.log.push([k, r.id, ...rest]);
  env.A = new Arena({
    course, clock: () => env.t, now: () => env.t + 1e6, send: s => { assert.ok(W.validState(s)); env.sent.push(s); return true; },
    onJoin: log('join'), onLeave: log('leave'), onShot: log('shot'), onDrop: log('drop'), onResult: log('result'),
    onSettle: log('settle'), onEmote: log('emote'), onResync: () => env.log.push(['resync']),
  }, { seed: 3, start: 0, ...opts });
  env.A.enterRound();
  env.run = sec => { for (let i = 0; i < sec * 20; i++) { env.t += 50; env.A.update(0.05); } };
  return env;
}

test('offline, bots play the hole out and the round advances', () => {
  const { A, run, log } = arena({ bots: 3 });
  assert.equal(A.rivals.size, 3);
  const g = new HolePlay(course(0));
  g.concede(); A.report(g);
  for (let i = 0; i < 110 && A.w.phase === 'play'; i++) run(1);
  assert.equal(A.w.phase, 'tally');
  assert.ok(log.some(e => e[0] === 'shot') && log.some(e => e[0] === 'result'));
  assert.ok(A.table().some(r => r.sunk), 'at least one bot holes out');
  run(LIVE.tallyMs / 1000 + 1);
  assert.equal(A.w.round, 2);
  assert.notEqual(A.key, A.roundKey);
});

test('zero bots is allowed', () => {
  const { A } = arena({ bots: 0 });
  assert.equal(A.table().length, 1);
});

test('joining an empty world keeps the local hole; a second human replaces the bots', () => {
  const { A, sent, log } = arena({ bots: 3, start: 4 });
  const now = 1e6, view = open.shared.initial(5), snap = () => structuredClone(view);
  open.shared.presence(view, [{ seatId: 1, online: true }], now);
  A.onWorld(snap(), 1, new Map(), [[1, null]]);
  assert.ok(A.settling);
  open.shared.reduce(view, sent.at(-1), null, { seatId: 1, now });
  A.onWorld(snap(), 1, new Map(), [[1, null]]);
  assert.equal(A.w.hole, 4);
  assert.equal(A.key, A.roundKey);
  assert.ok(log.some(e => e[0] === 'resync'));
  assert.equal(A.rivals.size, 3);

  open.shared.presence(view, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  const names = new Map([[2, 'Guest-1A2B3C4D']]);
  A.onWorld(snap(), 1, names, [[2, st(1, 1, { s: 1 })]]);
  assert.deepEqual([...A.rivals.keys()], [2]);
  assert.equal(A.nameOf(2), callsign('Guest-1A2B3C4D'));
  assert.ok(log.some(e => e[0] === 'shot' && e[1] === 2));
  A.onWorld(snap(), 1, names, [[2, st(1, 1, { s: 1, out: 1 })]]);
  A.onWorld(snap(), 1, names, [[2, st(1, 1, { s: 1, out: 1 })]]);
  assert.equal(log.filter(e => e[0] === 'result' && e[1] === 2).length, 1);
});

test('a dropout continues locally and a quick resume keeps the same hole', () => {
  const { A, sent } = arena({ bots: 0 });
  const now = 1e6, view = open.shared.initial(5), snap = () => structuredClone(view);
  open.shared.presence(view, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  A.onWorld(snap(), 2, new Map(), []);
  A.enterRound();
  const c = course(A.w.hole), g = new HolePlay(c), h = c.bodies.find(b => b.kind === 'hole');
  g.hit({ a: angleToStep(Math.atan2(h.y - c.tee.y, h.x - c.tee.x)), p: 900 });
  A.shotStarted(g);
  let out; while (!(out = g.tick()));
  A.shotEnded(g, out);
  open.shared.reduce(view, sent.at(-1), null, { seatId: 2, now });
  A.onWorld(snap(), 2, new Map(), []);
  A.detach();
  assert.equal(A.mode, 'local');
  assert.equal(A.w.hole, view.hole);
  assert.equal(A.key, A.roundKey);
  assert.equal(A.self.s, g.strokes);
  A.onWorld(snap(), 2, new Map(), []);
  assert.equal(A.mode, 'live');
  assert.equal(A.key, A.roundKey);
});

test('old shots seen on arrival are placed, not replayed; match emotes arrive once', () => {
  const env = arena({ bots: 0 });
  const { A, log } = env;
  const w = W.createRound(1, 1e6, { limit: 5 });
  W.addPlayer(w, 1, 1e6); W.addPlayer(w, 2, 1e6);
  env.t = 20000;
  A.onWorld(structuredClone(w), 1, new Map(), [[2, st(1, 4, { s: 2, out: 1 })]], 'match');
  A.enterRound();
  assert.ok(!log.some(e => e[0] === 'shot'));
  assert.ok(log.some(e => e[0] === 'settle'));
  const wave = { ...st(1, 4, { s: 2, out: 1 }), x: 8 | 3 };
  A.onWorld(structuredClone(w), 1, new Map(), [[2, wave]], 'match');
  A.onWorld(structuredClone(w), 1, new Map(), [[2, wave]], 'match');
  assert.deepEqual(log.filter(e => e[0] === 'emote'), [['emote', 2, 3]]);
});

// With the built package (REALTIME_ROOT=$pkg/lib/labs-realtime) the same rules run over real sockets.
if (process.env.REALTIME_ROOT) {
  const path = '/realtime/v1/games/event-horizon-golf';
  const seat = async (app, s, roomId) => {
    let seq = 0;
    return async state => { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(200); };
  };

  test('packaged hub: two guests share a live course', async t => {
    const { fixture } = await import('../realtime/helpers.mjs');
    const app = await fixture(t);
    const a = await (await app.guest(path)).socket(), b = await (await app.guest(path)).socket();
    const { view } = await a.control('live.join', { mode: 'open-v1' });
    const sendA = await seat(app, a, view.roomId), sendB = await seat(app, b, view.roomId);
    await sendA(encode(0, 0, at, { a: 0, p: 0, k: 0, t: 2, m: 0, s: -1 }));
    const joined = (await b.control('live.join', { mode: 'open-v1' })).view;
    assert.equal(joined.roomId, view.roomId);
    assert.equal(joined.shared.hole, 2);
    await sendB(st(1, 1, { s: 2, f: 1, out: 3 }));
    await a.next('room.snapshot', m => m.view.shared.mass === 1);
    await sendA(st(1, 1, { s: 3, d: 1, out: 2 }));
    const { view: v } = await b.next('room.snapshot', m => m.view.shared.first === 1);
    assert.equal(v.shared.players[0].pts, 400 + LIVE.firstBonus);
    a.send({ t: 'live.event', roomId: view.roomId, event: { n: 1, k: 2 } });
    assert.equal((await b.next('live.event')).event.k, 2);
    await sendB(st(1, 2, { s: 4, f: 1, d: 1, out: 2 }));
    app.advance(LIVE.closeMs); app.advance(200);
    await a.next('room.snapshot', m => m.view.shared.phase === 'tally');
    app.advance(LIVE.tallyMs); app.advance(200);
    const next = (await b.next('room.snapshot', m => m.view.shared.round === 2)).view.shared;
    assert.equal(next.hole, 3);
    assert.equal(next.players[0].total, 500);
    await a.control('room.leave', { roomId: view.roomId });
    await b.control('room.leave', { roomId: view.roomId });
    assert.equal(app.hub.counts().rooms, 0);
  });

  test('packaged hub: private match starts, scores and ends on forfeit', async t => {
    const { fixture } = await import('../realtime/helpers.mjs');
    const app = await fixture(t);
    const a = await (await app.guest(path)).socket(), b = await (await app.guest(path)).socket();
    const { view: { roomId, code } } = await a.control('room.create', { mode: 'club-v1' });
    await b.control('room.join', { mode: 'club-v1', code });
    await a.control('room.start', { roomId });
    app.advance(3000);
    await a.next('room.snapshot', m => !!m.view.match);
    const sendA = await seat(app, a, roomId), sendB = await seat(app, b, roomId);
    await sendA(st(999, 0));
    await sendB(st(1, 1, { s: 3, d: 1, out: 2 }));
    const m = (await a.next('room.snapshot', m => m.view.match?.world?.first)).view.match;
    assert.equal(m.world.first, 2);
    assert.equal(m.world.limit, LIVE.matchHoles);
    await b.control('room.leave', { roomId });
    const end = (await a.next('room.snapshot', m => m.view.phase === 'finished')).view.match;
    assert.ok(end.dead);
  });
}
