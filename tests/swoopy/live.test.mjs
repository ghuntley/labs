import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { T, RACE_SEC, STEP } from '../../games/swoopy/js/tuning.js';
import { PLUMAGE } from '../../games/swoopy/js/cast.js';
import { createRun, step } from '../../games/swoopy/js/sim.js';
import { createBot, drive } from '../../games/swoopy/js/bot.js';
import { FLOCK, MATES, MAX_RACE, records, encode, Peer, field, driveBots, standings, shortName, Flock } from '../../games/swoopy/js/live.js';

const rules = registry.get('swoopy');
const flock = rules.liveModes[FLOCK], mates = rules.modes[MATES];
const pose = (o = {}) => ({ r: 1, x: -630, y: 610, f: 1, s: 0, h: 0, k: 0, c: 0, ...o });
const live = (o = {}) => ({ ...pose(), o: 0, e: 0, ...o });
const offer = (o, e = -2500, more = {}) => live({ r: 0, o, e, ...more });

function hub() {
  const w = flock.shared.initial(1), prev = {};
  return {
    w,
    send(seatId, s, now) { assert.ok(flock.validate(s, prev[seatId] ?? null)); flock.shared.reduce(w, s, prev[seatId] ?? null, { seatId, now }); prev[seatId] = s; return w; },
    tick: now => flock.shared.tick(w, now),
  };
}

test('a whole race of client poses is valid, compact and monotonic', () => {
  const g = createRun({ mode: 'race', seed: 8 }), bot = createBot(4, 0.6), hit = { n: 0, id: 0 };
  let prev = null;
  while (!g.over) {
    drive(bot, g); step(g);
    for (const e of g.events.splice(0)) if (e.type === 'hit') { hit.n++; hit.id = e.id; }
    if (g.tick % Math.round(1 / T.race.sendHz / STEP) && !g.over) continue;
    const s = encode(g, 1, PLUMAGE.length - 1, hit);
    assert.ok(mates.validate(s, prev), JSON.stringify(s));
    assert.ok(flock.validate({ ...s, o: 0, e: 0 }, prev && { ...prev, o: 0, e: 0 }));
    assert.ok(JSON.stringify({ ...s, o: 2 ** 32 - 1, e: -3000 }).length < 200);
    prev = s;
  }
  assert.ok(prev.f & 8 && prev.s > 0);
  assert.equal(flock.max, T.race.seats);
  assert.equal(mates.max, T.race.seats);
  assert.ok(mates.durationMs >= RACE_SEC * 1000 + 2000);
});

test('poses reject junk and rewinds', () => {
  const prev = pose({ s: 500, h: 4 });
  for (const bad of [null, [], {}, pose({ extra: 1 }), pose({ x: 3001 }), pose({ y: 1.5 }), pose({ s: 15 }), pose({ s: MAX_RACE + 10 }), pose({ f: 16 }), pose({ c: 8 }), pose({ r: 2 })])
    assert.equal(mates.validate(bad, null), false, JSON.stringify(bad));
  assert.equal(mates.validate(pose({ s: 490, h: 4 }), prev), false);
  assert.equal(mates.validate(pose({ s: 500, h: 3 }), prev), false);
  assert.equal(flock.validate(live({ r: 3, s: 10 }), live({ r: 3, s: 20 })), false);
  assert.ok(flock.validate(live({ r: 4 }), live({ r: 3, s: 20 })), 'a new round starts from zero');
  assert.equal(flock.validate(offer(2 ** 32), null), false);
  assert.equal(flock.validate(offer(1, -3001), null), false);
});

test('the first magpie seeds the round and later ones join it', () => {
  const h = hub();
  assert.equal(h.tick(1e9), false, 'no round before anyone races');
  h.send(1, offer(42, -2000), 10_000);
  assert.deepEqual([h.w.round, h.w.seed, h.w.startAt, h.w.endAt], [1, 42, 12_000, 12_000 + RACE_SEC * 1000]);
  h.send(1, live({ s: 900 }), 11_000);
  assert.equal(h.w.scores[1], 0, 'nothing counts before the start');
  h.send(1, live({ s: 900 }), 20_000);
  h.send(2, offer(7), 30_000);
  assert.deepEqual([h.w.round, h.w.seed, h.w.scores], [1, 42, { 1: 900, 2: 0 }]);
  h.send(2, live({ s: 400_000 }), 31_000);
  assert.ok(h.w.scores[2] < 100_000, 'implausible scores are capped');
  h.send(2, live({ r: 9, s: 50 }), 31_000);
  assert.ok(h.w.scores[2] > 50);
});

test('rounds roll over after the break and idle rooms restart at once', () => {
  const h = hub();
  h.send(1, offer(42, 0), 0);
  h.send(1, live({ s: 1000 }), 80_000);
  h.send(1, live({ s: 5000 }), h.w.endAt + 2500);
  assert.equal(h.w.scores[1], 1000, 'late reports are ignored');
  assert.equal(h.tick(h.w.endAt + T.race.intermissionSec * 1000 - 1), false);
  const now = h.w.endAt + T.race.intermissionSec * 1000;
  assert.ok(h.tick(now));
  assert.deepEqual([h.w.round, h.w.startAt, h.w.scores], [2, now + T.race.countdownSec * 1000, {}]);

  h.send(1, live({ r: 2, f: 8 }), now + 19_000);
  h.send(2, offer(99, -3000), now + 20_000);
  assert.deepEqual([h.w.round, h.w.seed, h.w.startAt], [3, 99, now + 23_000], 'finished seats do not hold the street');
});

test('a returning seat keeps its run; departed seats are forgotten', () => {
  const h = hub();
  h.send(1, offer(42, 0), 1000);
  h.send(2, offer(5, 0), 2000);
  flock.shared.presence(h.w, [{ seatId: 2 }]);
  assert.deepEqual(Object.keys(h.w.scores), ['2']);
  h.send(3, offer(42, 40_000, { s: 3000 }), 41_200);
  assert.deepEqual([h.w.round, h.w.scores[3]], [1, 3000]);
  for (let i = 10; i < 16; i++) h.send(i, live({ s: 100_000 }), 80_000);
  assert.ok(JSON.stringify(h.w).length < 400);
});

test('boards and the save slot agree with the client', () => {
  const { boards, slots } = rules;
  assert.ok(boards['score-v1']({ score: T.score.maxPts, stats: {} }));
  assert.ok(boards['race-v1']({ score: MAX_RACE, stats: {} }));
  for (const b of Object.values(boards)) for (const bad of [{ score: 0, stats: {} }, { score: 25, stats: {} }, { score: 1e12, stats: {} }, { score: 100, stats: { x: 1 } }]) assert.equal(b(bad), false);
  const good = { best: 12000, race: 9000, swoops: 300, chain: 6, runs: 10, wins: 3 };
  for (const check of [slots.auto[1], records.valid]) {
    assert.ok(check(records.initial) && check(good));
    for (const bad of [null, {}, { ...good, wins: 11 }, { ...good, muted: true }, { ...good, best: -1 }, { ...good, race: MAX_RACE + 1 }]) assert.equal(check(bad), false);
  }
});

test('peers interpolate and never replay old hits', () => {
  const p = new Peer(2, 'Guest-ABCDEF12', 1), hits = [];
  const on = (id, dir) => hits.push([id, dir]);
  p.push({ seq: 1, state: pose({ x: 0, h: 5, k: 9 }) }, 1000, on);
  p.push({ seq: 2, state: pose({ x: 100, h: 6, k: 11, f: 2 }) }, 1100, on);
  p.push({ seq: 2, state: pose({ x: 900, h: 9 }) }, 1150, on);
  assert.deepEqual(hits, [[11, -1]]);
  assert.ok(Math.abs(p.sample(1050 + T.race.interpSec * 1000).x - 0.5) < 1e-6);
  assert.equal(p.sample(5000).x, 1);
  assert.equal(shortName('Guest-ABCDEF12'), 'Magpie ABCD');
});

test('AI fills the field and standings favour the player on ties', () => {
  assert.equal(field(3, []).length, T.race.fieldSize - 1);
  assert.equal(field(3, [{}, {}]).length, T.race.fieldSize - 3);
  assert.equal(field(3, [{}, {}, {}, {}]).length, 0);
  const bots = field(3, []);
  let seen = 0;
  for (let t = 0; t < 30; t += 0.1) driveBots(bots, t, () => seen++);
  assert.ok(seen > 0);
  const rows = standings({ me: true, score: 50 }, [{ score: 50 }, { score: 80 }]);
  assert.deepEqual(rows.map(r => r.score), [80, 50, 50]);
  assert.ok(rows[1].me);
});

test('leaving during the handshake releases the seat', async () => {
  globalThis.addEventListener = () => {}; globalThis.document = { hidden: false };
  let admit, left = 0;
  const client = { playerId: 'me', onStatus() {}, now: () => 0, joinLive: (mode, o) => new Promise(r => { admit = () => { o.onView({ members: [{ playerId: 'me', seatId: 1, online: true }] }); r({ leave: () => left++, send: () => true }); }; }) };
  const f = new Flock(client, {});
  f.enter();
  f.leave();
  admit();
  await new Promise(r => setImmediate(r));
  assert.equal(left, 1);
  assert.equal(f.online, false);
  assert.equal(f.send({}), false);
});
