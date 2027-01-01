import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from '../../games/music-tycoon/js/tuning.js';
import * as D from '../../games/music-tycoon/js/data.js';
import * as Sc from '../../games/music-tycoon/js/scene.js';
import { Game } from '../../games/music-tycoon/js/sim.js';
import { Link, packSong, unpackSong, feedText, FESTS } from '../../games/music-tycoon/js/link.js';
import { registry } from '../../services/realtime/registry.mjs';

const song = (o = {}) => [o.g ?? 1, o.t ?? 0, 77, o.score ?? 80, 2, 1, 170, 5, 0];
function world(n = 2) {
  let now = 1e6; const w = Sc.initial(42), seats = [], cl = {};
  for (let i = 1; i <= n; i++) seats.push({ seatId: i, online: true });
  Sc.presence(w, seats, now);
  const send = (id, c, extra = {}) => {
    const prev = cl[id] ?? null;
    const st = { a: id, l: 10, e: 1, t: 1, w: 0, g: 0, o: 1, n: prev ? prev.n + (c ? 1 : 0) : 0, c: c ?? prev?.c ?? [0], ...extra };
    assert.ok(Sc.validState(st, prev), JSON.stringify(st));
    Sc.reduce(w, st, prev, { seatId: id, now }); cl[id] = st;
  };
  for (let i = 1; i <= n; i++) send(i);
  return { w, send, seats, get now() { return now; }, wait(ms) { for (let t = 0; t < ms; t += 500) { now += 500; Sc.tick(w, now); } } };
}

test('wire limits mirror the content tables', () => {
  assert.deepEqual(Sc.LIMITS, { genres: D.GENRES.length, themes: D.THEMES.length, acts: D.ACT_NAMES.length, looks: D.LOOKS, fx: 2 ** D.GEAR.length - 1 });
  assert.equal(FESTS.length, 8);
  const max = { a: 31, l: 4095, e: 5, t: 3, w: 7, g: 14, o: 1, n: 1e9, c: [1, 13, 27, 65535, 100, 5, 5, 255, Sc.LIMITS.fx, 14, 2e6] };
  assert.ok(Sc.validState(max)); assert.ok(JSON.stringify(max).length <= 256);
});

test('validator is strict', () => {
  const ok = { a: 1, l: 1, e: 0, t: 0, w: 0, g: 0, o: 1, n: 3, c: [2, 9] };
  assert.ok(Sc.validState(ok));
  for (const bad of [null, [], { ...ok, x: 1 }, { ...ok, a: 32 }, { ...ok, a: 'name' }, { ...ok, e: 6 }, { ...ok, c: [9] }, { ...ok, c: [2] }, { ...ok, c: [0, 1] }, { ...ok, c: [1, ...song()] }, { ...ok, c: [1, ...song({ score: 101 }), 0] }, { ...ok, n: 1.5 }])
    assert.equal(Sc.validState(bad), false);
  assert.equal(Sc.validState({ ...ok, n: 2 }, ok), false);
  assert.equal(Sc.validState({ ...ok, c: [2, 10] }, ok), false);
});

test('bots fill the scene and make way for people', () => {
  const W = world(1);
  assert.equal(W.w.acts.length, S.fill); assert.equal(W.w.chart.length, S.fill - 1);
  W.seats.push({ seatId: 2, online: true }); Sc.presence(W.w, W.seats, W.now);
  assert.equal(W.w.acts.length, S.fill);
  W.send(2, null, { a: 1 }); assert.notEqual(Sc.find(W.w, 2).a, 1, 'names stay unique');
});

test('releases chart, hype and features pay the other player once', () => {
  const W = world(2);
  W.send(1, [1, ...song(), 2]);
  const e = W.w.chart.find(e => e.by === 1);
  assert.equal(e.fn, 2);
  assert.deepEqual(W.w.pay.filter(p => p.to === 2).map(p => p.k), [Sc.PAY.featured]);
  W.send(1); assert.equal(W.w.pay.length, 1, 'resending is idempotent');
  W.send(1, [2, e.n]); assert.equal(e.hy.length, 0, 'no self hype');
  const heat = e.heat; W.send(2, [2, e.n]); assert.equal(e.heat, heat + S.hypeHeat);
  W.wait(S.hypeGapMs); W.send(2, [2, e.n]); assert.equal(e.hy.filter(i => i === 2).length, 1);
  assert.equal(W.w.pay.filter(p => p.to === 1 && p.k === Sc.PAY.hyped && p.from === 2).length, 1);
  W.send(1, [1, ...song({ t: 5 }), 0]);
  assert.ok(W.w.chart.includes(e), 'release rate is limited');
  W.wait(S.releaseGapMs); W.send(1, [1, ...song({ t: 5 }), 0]);
  assert.equal(W.w.chart.filter(c => c.by === 1).length, 1); assert.ok(!W.w.chart.includes(e));
});

test('closed acts cannot be featured and the first packet never replays', () => {
  const W = world(2);
  W.send(2, null, { o: 0 });
  W.send(1, [1, ...song(), 2]);
  assert.equal(W.w.chart.find(e => e.by === 1).fn, -1);
  const w = Sc.initial(1); Sc.presence(w, [{ seatId: 1, online: true }], 0);
  Sc.reduce(w, { a: 0, l: 0, e: 0, t: 0, w: 0, g: 0, o: 1, n: 7, c: [1, ...song(), 0] }, null, { seatId: 1, now: 0 });
  assert.ok(!w.chart.some(e => e.by === 1));
});

test('rejoining after a pause reclaims the same chart entry', () => {
  const W = world(2);
  W.send(2, [1, ...song(), 0]);
  const e = W.w.chart.find(e => e.by === 2), n = e.n;
  W.seats[1] = { seatId: 3, online: true }; Sc.presence(W.w, W.seats, W.now);
  W.send(3, null, { a: 2 }); W.send(3, [3, ...song(), 0], { a: 2 });
  assert.equal(W.w.chart.filter(c => c.an === 2).length, 1);
  assert.equal(W.w.chart.find(c => c.by === 3).n, n);
  assert.ok(W.w.fest.by.some(r => r[0] === 3));
});

test('festivals pay contributors and the world stays bounded', () => {
  const W = world(6);
  for (let r = 0; r < 4; r++) { for (let i = 1; i <= 6; i++) W.send(i, [1, ...song({ t: W.w.fest.th[0], score: 90 }), 0]); W.wait(S.releaseGapMs); }
  assert.equal(W.w.fest.st, 1);
  assert.equal(new Set(W.w.pay.filter(p => p.k === Sc.PAY.fest).map(p => p.to)).size, 6);
  W.wait(20 * 60000);
  assert.ok(W.w.chart.length <= S.chartMax && W.w.pay.length <= S.ledger && W.w.feed.length <= S.feed);
  assert.ok(JSON.stringify(W.w).length < 12000);
  for (const f of W.w.feed) assert.equal(typeof feedText(f, 1), 'string');
});

test('the offline link runs the same scene and rewards the career', () => {
  const g = new Game({ seed: 3 }), L = new Link(g, { seed: 9 });
  assert.equal(L.others.length, S.fill - 1); assert.equal(g.sceneTrend, L.world.trend.g);
  const e = L.chart[0], muse = g.s.muse;
  assert.ok(L.hype(e.n).ok); assert.equal(L.hype(L.chart[1].n).ok, false);
  L.update(0.1); assert.ok(e.hy.includes(1)); assert.equal(g.s.muse, muse + 1);
  const x = { g: 1, g2: 2, t: 3, seed: 999, score: 95, n: 4, at: 70, mix: 200, fx: 9 };
  assert.deepEqual(packSong({ ...unpackSong(packSong(x)), at: 70 }), packSong(x));
  const guest = L.others[0];
  L.release(x, { id: guest.id, name: guest.a }); L.update(0.1);
  const mine = L.chart.find(c => c.by === 1); assert.equal(mine.fn, guest.a); assert.equal(L.chart[0], mine);
  for (let i = 0; i < 60; i++) L.update(1);
  assert.ok(L.events.some(e => e.type === 'pay' && e.kind === 'crown'));
  assert.equal(g.s.stats.crowns, 1);
});

test('going live ignores old payouts and falls back cleanly', () => {
  const W = world(2); W.send(1, [1, ...song(), 2]);
  const g = new Game({ seed: 3 }), L = new Link(g);
  const view = { roomId: 'r', shared: W.w, members: [{ playerId: 'p', seatId: 2, name: 'Guest-1' }, { playerId: 'q', seatId: 1, name: 'Guest-2' }] };
  const cash = g.s.cash; L.attach(view, 'p');
  assert.ok(L.live); assert.equal(L.humans, 1); assert.equal(g.s.cash, cash);
  L.detach(); assert.ok(!L.live); assert.equal(L.me, 1);
});

test('registry entry', () => {
  const r = registry.get('music-tycoon');
  assert.equal(r.liveModes['scene-v1'].max, S.maxSeats);
  assert.ok(r.boards['legacy-v1']({ score: 100, stats: {} })); assert.ok(!r.boards['legacy-v1']({ score: 1e7, stats: {} }));
  assert.ok(r.slots.auto[1]({ best: 0, careers: 0, run: '' }));
});
