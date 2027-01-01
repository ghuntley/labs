import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/farty-bird/js/tuning.js';
import { Heat } from '../../games/farty-bird/js/flock.js';
import { Bot } from '../../games/farty-bird/js/bot.js';
import { Course } from '../../games/farty-bird/js/course.js';
import { registry } from '../../services/realtime/registry.mjs';
import { FLOCK, validFlock } from '../../services/realtime/farty-bird.mjs';
import { blank, validRecord, bank, LIMITS } from '../../games/farty-bird/js/records.js';
import { BIRDS, HATS, unlocked, nextUnlock, goalsFor, callsign } from '../../games/farty-bird/js/content.js';

const clock = () => { const c = { ms: 0, now: () => c.ms }; return c; };
function play(h, c, sec, bot) {
  for (let i = 0; i < sec * 60; i++) {
    c.ms += 1000 / 60;
    if (bot && !h.world.frozen) { const target = h.elapsed; while (h.world.t + T.stepSec <= Math.min(target, T.heatSec)) { for (const b of h.bots) b.update(); bot.update(); h.world.step(); } }
    h.advance(); h.follow(1 / 60);
  }
}

test('client and hub agree on heat timing', () => {
  assert.equal(FLOCK.heatMs, T.heatSec * 1000);
  assert.equal(FLOCK.countMs, T.countdownSec * 1000);
  assert.equal(FLOCK.podiumMs, T.podiumSec * 1000);
  assert.ok(T.leadMaxU <= 200);
});

test('a full local heat: countdown, rivals, valid wire samples, standings', () => {
  const c = clock(), h = new Heat({ seed: 2024, id: 1, now: c.now });
  assert.equal(h.world.birds.length, T.flockSize);
  play(h, c, T.countdownSec - 0.1);
  assert.ok(h.world.frozen);
  const bot = new Bot(h.world, h.me, { dusty: true });
  let prev = null;
  for (let i = 0; i < 130; i++) {
    play(h, c, 0.5, bot);
    h.world.events.length = 0;
    const s = h.encode();
    assert.ok(validFlock(s, prev), JSON.stringify(s));
    assert.ok(JSON.stringify(s).length <= 256);
    assert.ok(s.s <= FLOCK.scoreSlack + Math.max(0, h.elapsed) * FLOCK.scorePerSec);
    prev = s;
  }
  assert.ok(h.over);
  const rows = h.standings();
  assert.equal(rows.length, T.flockSize);
  assert.ok(rows.every((r, i) => r.score > 0 && (!i || r.score <= rows[i - 1].score)));
});

test('golden beans fit the hub ledger and its arrival check', () => {
  for (let s = 0; s < 200; s++) {
    const c = new Course(s * 7919, { battle: true, perBiome: 10, length: T.heatSec - 1.6 });
    c.ensure(1e6);
    assert.ok(c.golds.length > 3 && c.golds.length <= FLOCK.golds);
    for (const g of c.gates) for (const it of g.items) if (it.gold !== undefined) assert.ok((g.t - 1.5) * 1000 > 3000 + it.gold * 4000);
  }
});

test('dropping in mid-heat places every bird safely', () => {
  const c = clock(), h = new Heat({ seed: 5, elapsed: 25, now: c.now });
  assert.ok(!h.world.frozen && Math.abs(h.world.t - 25) < 0.01);
  for (const b of h.world.birds) assert.ok(b.alive && b.mercy > 0 && b.next > 5);
});

test('live gassing: the victim reports it and only the culprit is paid', () => {
  const c = clock();
  const A = new Heat({ seed: 8, id: 1, elapsed: 5, rivals: 0, now: c.now }), B = new Heat({ seed: 8, id: 1, elapsed: 5, rivals: 0, now: c.now });
  A.sit(1); B.sit(2);
  for (const h of [A, B]) { h.me.mercy = h.me.immune = 0; h.me.y = 300; h.me.gas = 99; }
  B.peer(1, 'A', A.encode()); A.peer(2, 'B', B.encode());
  A.world.burst(A.me);
  B.peer(1, 'A', A.encode());
  B.me.x = B.peers.get(1).x; B.me.y = B.peers.get(1).y;
  B.world.sniff(B.me);
  assert.equal(B.me.dustedBy, 1);
  const before = A.me.score;
  A.peer(2, 'B', B.encode()); A.peer(2, 'B', B.encode());
  assert.equal(A.me.score, before + T.ptsDust);
  // A late joiner takes the first sample as a baseline.
  const C = new Heat({ seed: 8, id: 1, elapsed: 5, rivals: 0, now: c.now }); C.sit(1);
  C.peer(2, 'B', B.encode());
  assert.equal(C.me.score, 0);
});

test('contested golden beans pay only when the hub says so', () => {
  const c = clock(), h = new Heat({ seed: 8, id: 1, elapsed: 5, rivals: 0, now: c.now });
  h.sit(3); h.contest(true);
  h.world.take(h.me, h.world.course.golds[0]);
  assert.equal(h.encode().g, 1); assert.equal(h.me.score, 0);
  h.golds([3, 4]);
  assert.equal(h.me.score, T.ptsGold);
  h.golds([3, 4]);
  assert.equal(h.me.score, T.ptsGold);
});

// ---- hub ----
const room = registry.get('farty-bird').liveModes['flock-v1'];
const sample = (w, o = {}) => ({ h: w.heat, y: 300, v: 0, l: 0, f: 0, n: 0, s: 0, k: 0, g: 0, d: 0, b: 0, p: w.seed, e: 0, ...o });
function hub() {
  const w = room.shared.initial(1234), seats = [], last = {};
  const api = {
    w, now: 1_000_000,
    join(id) { seats.push({ seatId: id, online: true }); room.shared.presence(w, seats, api.now); },
    leave(id) { seats.splice(seats.findIndex(s => s.seatId === id), 1); room.shared.presence(w, seats, api.now); },
    wait(ms) { api.now += ms; room.shared.tick(w, api.now); },
    send(id, o) { const s = sample(w, o); assert.ok(room.validate(s, last[id] ?? null)); room.shared.reduce(w, s, last[id] ?? null, { seatId: id, now: api.now }); last[id] = s; },
  };
  return api;
}

test('hub: validator is closed and bounded', () => {
  const ok = sample({ heat: 1, seed: 5 });
  assert.ok(validFlock(ok, null));
  const max = { h: 1e9, y: -200, v: -2000, l: -200, f: 63, n: 1e7, s: 200000, k: 255, g: 16, d: 1e6, b: 1e9, p: 2 ** 32 - 1, e: 70000 };
  assert.ok(validFlock(max, null)); assert.ok(JSON.stringify(max).length <= 256);
  for (const k in ok) {
    const { [k]: _, ...rest } = ok;
    assert.ok(!validFlock(rest, null));
    for (const bad of [null, '1', 0.5, 1e12, -1e12]) assert.ok(!validFlock({ ...ok, [k]: bad }, null), k);
  }
  assert.ok(!validFlock({ ...ok, x: 1 }, null));
  assert.ok(!validFlock({ ...ok, s: 5 }, { ...ok, s: 6 }));
  assert.ok(validFlock({ ...ok, h: 2, s: 5 }, { ...ok, s: 6 }));
});

test('hub: heats cycle, first claim wins, scores are capped, winner is crowned', () => {
  const H = hub(); H.join(1); H.join(2);
  assert.equal(H.w.heat, 1); assert.equal(H.w.start, H.now + FLOCK.countMs);
  H.wait(FLOCK.countMs + 1000);
  H.send(1, { g: 5, s: 150000 });
  assert.equal(H.w.gold[4], 0, 'too early for that bean');
  assert.ok(H.w.rows[0].s <= FLOCK.scoreSlack + FLOCK.scorePerSec);
  H.wait(9000);
  H.send(2, { g: 1, s: 300 }); H.send(1, { g: 1, s: 150000 });
  assert.equal(H.w.gold[0], 2);
  H.send(2, { p: (H.w.seed + 1) >>> 0, s: 400 });
  assert.equal(H.w.rows.find(r => r.id === 2).s, 300, 'samples from another course are ignored');
  H.wait(FLOCK.heatMs);
  assert.ok(H.w.done); assert.deepEqual(H.w.crowns, [{ id: 1, n: 1 }]);
  const seed = H.w.seed;
  H.wait(FLOCK.podiumMs);
  assert.equal(H.w.heat, 2); assert.notEqual(H.w.seed, seed); assert.equal(H.w.rows.length, 0);
});

test('hub: only a lone founder may bring their own heat', () => {
  let H = hub(); H.join(1);
  H.send(1, { p: 777, e: 10000 + 5000, s: 50 });
  assert.equal(H.w.seed, 777); assert.equal(H.w.start, H.now - 5000); assert.equal(H.w.rows[0].s, 50);
  H.send(1, { p: 888, e: 10000, s: 60 });
  assert.equal(H.w.seed, 777);
  H = hub(); H.join(1); H.join(2);
  H.send(1, { p: 777, e: 15000 });
  assert.equal(H.w.seed, 1234);
});

test('hub: abandoned heats reset and latecomers shorten the podium', () => {
  const H = hub(); H.join(1); H.join(2); H.wait(10000); H.send(1, { s: 10 }); H.send(2, { s: 10 });
  H.wait(FLOCK.heatMs - 10000);
  H.join(3);
  assert.ok(H.w.next < H.w.end + FLOCK.podiumMs);
  H.leave(1); H.leave(2);
  assert.equal(H.w.heat, 2);
  for (let i = 10; i < 40; i++) { H.wait(400); H.send(i, { s: 1 }); }
  assert.ok(H.w.rows.length <= FLOCK.maxRows);
});

// ---- records ----
test('records: client and server validators match', () => {
  const { slots, boards } = registry.get('farty-bird');
  const full = { ...LIMITS };
  for (const v of [validRecord, slots.auto[1]]) {
    assert.ok(v(blank()) && v(full));
    for (const bad of [null, [], {}, { ...blank(), muted: 1 }, { ...blank(), best: -1 }, { ...blank(), wins: 0.5 }, { ...full, best: full.best + 1 }]) assert.ok(!v(bad));
  }
  assert.ok(boards['score-v1']({ score: T.maxScore, stats: {} }));
  assert.ok(boards['battle-v1']({ score: FLOCK.maxScore, stats: {} }));
  assert.ok(!boards['battle-v1']({ score: FLOCK.maxScore + 1, stats: {} }));
});

test('records bank monotonically and unlock the wardrobe', () => {
  const bird = { score: 900, gates: 30, stats: { snobs: 4, smashes: 2 } };
  const a = bank(blank(), bird), b = bank(a, { ...bird, score: 100, gates: 3 });
  assert.equal(b.best, 900); assert.equal(b.gates, 33); assert.equal(b.runs, 2);
  const c = bank(b, bird, { battle: true, won: true });
  assert.equal(c.wins, 1); assert.equal(c.battle, 900); assert.ok(validRecord(c));
  assert.ok(unlocked(BIRDS[1], a) && !unlocked(BIRDS[1], blank()));
  assert.ok([...BIRDS, ...HATS].every(i => unlocked(i, LIMITS) && (!i.need || i.need[0] in LIMITS)));
  assert.equal(nextUnlock(LIMITS), null);
  assert.ok(BIRDS.length <= 16 && HATS.length <= 16);
  for (let r = 0; r < 50; r++) for (const best of [0, 5000]) assert.equal(new Set(goalsFor(r, best)).size, 3);
  assert.equal(callsign('abc'), callsign('abc'));
});
