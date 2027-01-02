import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/rendezvous-with-rama.mjs';
import { MODE, SURVEY_BOARD, NET, encode, decode } from '../../games/rendezvous-with-rama/js/net.js';
import { Game } from '../../games/rendezvous-with-rama/js/sim.js';
import { SURVEY_BEAT } from '../../games/rendezvous-with-rama/js/modes/index.js';
import { BEATS, blank, validSave, record, recordSurvey } from '../../games/rendezvous-with-rama/js/campaign.js';
import { T } from '../../games/rendezvous-with-rama/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/rendezvous-with-rama/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.rendezvousWithRama(exact, integer), M = R.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const at = (mode, set) => BEATS.find(b => b.mode === mode && (!set || b.set === set));
const make = b => { const g = new Game(b); g.skip(); while (g.choice) { g.choose(g.choice.l.a.findIndex(a => a.ok)); g.skip(); } return g; };
const zero = { d: 0, c: 0, k: 0, o: 0, n: 0 };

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
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, b = at('walk', 'paris')) => {
    const g = make(b), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'flare', 'chart', 'call', 'callEnd'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length, go(b2) { this.g = make(b2); l.attach(this.g); } };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxBeat, S.MAX_BEAT);
  assert.equal(NET.survey, S.SURVEY_BEAT); assert.equal(SURVEY_BEAT.i, S.SURVEY_BEAT); assert.equal(NET.stations, S.STATIONS); assert.equal((1 << SURVEY_BEAT.tasks.length) - 1, S.STATIONS);
  assert.ok(T.flareCooldownS * 1000 >= S.FLARE_MS);
  for (const b of [...BEATS, SURVEY_BEAT]) { const g = new Game(b), st = encode(g, zero); assert.ok(M.validate(st, null), b.goal); assert.ok(Math.abs(decode(st).z - g.m.p.z) < 0.06); }
  const g = new Game(BEATS[0]); Object.assign(g.m.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const st = encode(g, { ...zero, d: 1e12 }); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null)); assert.ok(!M.validate({ ...st, m: 1 << 16 }, null));
  for (const d of [blank(), recordSurvey(record(blank(), 45, 20000, 5), 1200), { ...blank(), done: [0, 2 ** 30] }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  for (const b of [MODE, SURVEY_BOARD]) { assert.ok(R.boards[b]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[b]({ score: T.maxScore + 1, stats: {} })); }
});

test('explorers see one another, signal and chart Rama together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', at('sail'));
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Explorer b');
  b.g.m.p.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.m.p.x) < 0.1);
  a.l.flare(); a.l.flare(); h.run([a, b, c], 0.2);
  assert.equal(b.has('flare'), 1, 'flares are rate limited'); assert.equal(c.has('flare'), 1); assert.equal(a.has('flare'), 0);
  c.go(at('walk', 'paris')); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  c.l.cleared(); assert.equal(h.w.cleared, 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('chart'), 1); assert.equal(b.has('chart'), 1);
  h.run([a, b, c], S.CHART_MS / 1000 + 1); assert.equal(h.w.chart, 0);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('work done in the same scene is shared', async () => {
  const h = hub(), a = await h.join('a');
  a.g.complete(a.g.tasks[0]); h.run([a], 1.5);
  const b = await h.join('b'); h.run([a, b], 1);
  assert.ok(!b.g.tasks[0].done, 'work finished before meeting is not handed over');
  a.g.complete(a.g.tasks[1]); h.run([a, b], 1);
  assert.ok(b.g.tasks[1].done); assert.equal(b.g.events.find(e => e.type === 'task').by, 'Explorer a');
  const r = make(at('rig')); assert.ok(!r.share(0, 'x'), 'instruments are worked alone');
});

test('roll calls are answered together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.CALL_EVERY_MS / 2000 + 1);
  assert.equal(a.has('call'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'callEnd'), ['callEnd', true, false]);
  h.run([a, b], (S.CALL_EVERY_MS + S.CALL_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'callEnd')[1][1], false);
});

test('a lone explorer gets no calls and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('call'), 0);
  a.l.flare(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('flare'), 0);
});

test('the survey is shared across the whole round', async () => {
  const h = hub(), a = await h.join('a', SURVEY_BEAT);
  a.g.complete('s0'); h.run([a], 1.5); assert.equal(h.w.survey.mask, 1);
  const b = await h.join('b', SURVEY_BEAT); h.run([a, b], 1);
  assert.ok(b.g.task('s0').done, 'late joiners inherit the round');
  for (const t of b.g.tasks) b.g.complete(t);
  h.run([a, b], 1); assert.equal(h.w.survey.mask, S.STATIONS); assert.equal(a.g.phase, 'end');
  a.go(SURVEY_BEAT); h.run([a, b], 1); assert.equal(a.l.n.n, 0, 'the next round has not opened');
  h.run([a, b], S.ROUND_GAP_MS / 1000); assert.equal(h.w.survey.n, 2); assert.equal(h.w.survey.mask, 0, 'the old round does not leak'); assert.equal(a.l.n.n, 2);
});
