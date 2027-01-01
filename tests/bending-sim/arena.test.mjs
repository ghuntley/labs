import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, LIVE, OP, ROTATION, hub, validPacket, packEvent, unpackEvent, makeBattle } from '../../games/bending-sim/js/arena.js';
import { Mirror, adopt } from '../../games/bending-sim/js/mirror.js';
import { b64, unb64, packTile, encodeTile, decodeTiles, applyTile, tileDiff, TileStream, NT, TILE_BYTES } from '../../games/bending-sim/js/codec.js';
import { Session } from '../../games/bending-sim/js/net.js';
import { Bot } from '../../games/bending-sim/js/bot.js';
import { MAPS, buildMap } from '../../games/bending-sim/js/maps.js';
import { N, DT, idx } from '../../games/bending-sim/js/sim.js';
import { RAISE, BLAZE, FROST, VORTEX } from '../../games/bending-sim/js/bend.js';
import { Rng } from '../../games/bending-sim/js/util.js';
import { blank, validRecord, bank, describe, unlocked, totalStars, bits, LIMITS } from '../../games/bending-sim/js/records.js';

const wire = o => JSON.parse(JSON.stringify(o));
const ticks = (a, n) => { for (let i = 0; i < n; i++) a.tick(); };
const drift = (a, b) => { let n = 0; for (let i = 0; i < N; i++) if (Math.abs(a.h[i] - b.h[i]) > 0.5) n++; return n; };

// A hub room with mirrored clients, over a JSON wire.
function room(seed = 64, seats = [1, 2]) {
  hub.reset();
  const w = hub.initial(seed), list = seats.map(seatId => ({ seatId, online: true }));
  const r = { w, list, now: 1000, ms: new Map(), prev: new Map(), max: 0 };
  hub.presence(w, list, r.now);
  r.add = id => { if (!list.some(s => s.seatId === id)) { list.push({ seatId: id, online: true }); hub.presence(w, list, r.now); } const m = new Mirror(id, (s, p) => `p${p}`); m.apply(wire(w)); r.ms.set(id, m); return m; };
  r.run = (sec, each) => {
    for (let i = 0; i < Math.round(sec / DT); i++) {
      r.now += 50; each?.(i);
      for (const [id, m] of r.ms) {
        m.step(DT);
        if (i % 2) continue;
        const pk = wire(m.packet());
        assert.ok(validPacket(pk, r.prev.get(id)) && JSON.stringify(pk).length <= 256, JSON.stringify(pk));
        r.prev.set(id, pk); hub.reduce(w, pk, null, { seatId: id, now: r.now });
      }
      if (hub.tick(w, r.now)) { const s = JSON.stringify(w); r.max = Math.max(r.max, s.length); for (const m of r.ms.values()) m.apply(JSON.parse(s)); }
    }
  };
  seats.forEach(r.add);
  return r;
}

test('packets are closed, integral, bounded and never run backwards', () => {
  const ok = { r: 0, x: 10, y: 20, n: 2, q: [[0, 10, 20], [OP.UP, 255, 159]] };
  assert.ok(validPacket(ok));
  assert.ok(validPacket({ r: 1e6, x: 255, y: 159, n: 1e8, q: Array(LIVE.maxCmds).fill([12, 255, 159]) }));
  assert.ok(JSON.stringify({ r: 1e6, x: 255, y: 159, n: 1e8, q: Array(LIVE.maxCmds).fill([12, 255, 159]) }).length <= 256);
  for (const bad of [null, [], 'x', { ...ok, z: 1 }, { ...ok, x: 256 }, { ...ok, y: 160 }, { ...ok, x: 1.5 }, { ...ok, n: 1 }, { ...ok, q: [[13, 0, 0]] }, { ...ok, q: [[0, 0]] }, { ...ok, n: 99, q: Array(11).fill([0, 0, 0]) }, { r: 0, x: 0, y: 0, n: 0, zz: [] }])
    assert.equal(validPacket(bad), false, JSON.stringify(bad));
  assert.equal(validPacket(ok, { n: 3 }), false);
});

test('events survive the wire', () => {
  const e = unpackEvent(wire(packEvent({ k: 'kill', id: 4, kind: 'golem', x: 10.5, y: 20, z: 1, cause: 'lava', o: 1, pts: 300, fx: 1 })));
  assert.deepEqual(e, { k: 'kill', id: 4, kind: 'golem', x: 10.5, y: 20, z: 1, cause: 'lava', o: 1, pts: 300 });
  assert.deepEqual(unpackEvent(packEvent({ k: 'wave', n: 2, kinds: ['grunt'], from: [0] })), { k: 'wave', n: 2, kinds: ['grunt'] });
  assert.equal(packEvent({ k: 'cast' }), null); assert.equal(unpackEvent([999]), null);
});

test('terrain tiles round-trip compactly and reject garbage', () => {
  const r = new Rng(3);
  for (let n = 0; n < 20; n++) { const b = Uint8Array.from({ length: n }, () => r.int(256)); assert.deepEqual(unb64(b64(b)), b); }
  assert.equal(unb64('ab!d'), null);
  const s = buildMap(MAPS[4], 1), raw = new Uint8Array(TILE_BYTES), buf = new Uint8Array(NT * 800);
  let o = 0; const all = [];
  for (let t = 0; t < NT; t++) { packTile(s, t, raw); all.push(raw.slice()); o = encodeTile(t, raw, buf, o); }
  assert.ok(o < NT * TILE_BYTES * 0.6, `${o} bytes`);
  let n = 0; decodeTiles(buf.subarray(0, o), (t, d) => { assert.deepEqual(d, all[t]); n++; });
  assert.equal(n, NT);
  for (let k = 0; k < 50; k++) decodeTiles(Uint8Array.from({ length: 300 }, () => r.int(256)), () => {});
  decodeTiles(buf.subarray(0, 100), () => {});
  // the worst case fits the stream's buffer
  const noise = Uint8Array.from({ length: TILE_BYTES }, (_, i) => (i % 2 ? 200 : 0));
  assert.ok(encodeTile(0, noise, new Uint8Array(4096), 0) < 1000);
});

test('a tile stream brings a stale copy back in line', () => {
  const a = buildMap(MAPS[0], 1), b = buildMap(MAPS[0], 1), st = new TileStream(a);
  a.disc(60, 40, 10, (j, f) => { a.h[j] += 4 * f; a.w[j] = 1; a.mat[j] = 2; });
  a.disc(30, 60, 6, j => { a.fire[j] = 1; a.veg[j] = 0.8; });
  assert.ok(drift(a, b) > 100);
  for (let i = 0; i < 20; i++) { const s = st.next(LIVE.tileBudget, 0.1); if (s) decodeTiles(unb64(s), (t, raw) => applyTile(b, t, raw, true)); }
  assert.equal(drift(a, b), 0);
  assert.ok(b.fire[idx(30, 60)] > 0 && Math.abs(b.w[idx(60, 40)] - 1) < 0.05);
  const x = new Uint8Array(TILE_BYTES); packTile(a, 5, x); assert.equal(tileDiff(x, x), 0);
});

test('an AI ally keeps a lone bender company and yields to a newcomer', () => {
  const a = new Arena(5, { local: true });
  a.join(1);
  assert.equal(a.b.players.size, 2); assert.equal(a.bots.length, 1);
  const hp = a.b.forges[0].max, waves = a.b.waveMul;
  a.b.forges[0].hp = hp / 2;
  a.join(2);
  assert.equal(a.bots.length, 0); assert.equal(a.b.players.size, 2);
  assert.ok(a.b.forges[0].max > hp && a.b.waveMul > waves);
  assert.ok(Math.abs(a.b.forges[0].hp / a.b.forges[0].max - 0.5) < 0.01);
  for (const id of [3, 4, 5]) a.join(id);
  assert.equal(a.seats.size, LIVE.seats);
  for (const id of [2, 3, 4]) a.leave(id);
  assert.equal(a.bots.length, 1);
});

test('commands apply once, in order, only for the current round, within a budget', () => {
  const a = new Arena(5, { noBots: true }); a.join(1);
  const pk = { r: 0, x: 100, y: 80, n: 1, q: [[RAISE, 100, 80]] };
  a.input(1, pk); a.input(1, pk); ticks(a, 2);
  assert.equal(a.b.stats.strokes, 1);
  a.input(1, { ...pk, n: 2, q: [[OP.UP, 100, 80]] }); ticks(a, 10);
  assert.equal(a.b.players.get(0).s, null);
  a.input(1, { ...pk, r: 7, n: 3 }); ticks(a, 2);
  assert.equal(a.b.stats.strokes, 1);
  let n = 3;
  for (let i = 0; i < 20; i++) { n += 10; a.input(1, { ...pk, n, q: Array(10).fill([OP.PING, 1, 1]) }); }
  assert.ok(a.seats.get(1).inbox.length <= 24);
});

test('a packet lost in transit loses no command', () => {
  const a = new Arena(5, { noBots: true }); a.join(1);
  const m = new Mirror(1); m.apply(wire(a.snapshot()));
  m.b.press(m.me, RAISE, 60, 40);
  m.packet(); // dropped
  m.ping(50, 40);
  const pk = m.packet(); a.input(1, pk); a.input(1, pk);
  ticks(a, 4); m.apply(wire(a.snapshot()));
  assert.equal(a.b.stats.strokes, 1); assert.equal(m.queue.length, 0);
  assert.ok(a.log.some(([, , ...e]) => unpackEvent(e).k === 'ping'));
});

test('the simulation keeps the same pace at 30, 60 and 144 frames a second', () => {
  for (const hz of [30, 60, 144]) { const a = new Arena(3, { local: true, noBots: true }); for (let i = 0; i < hz * 2; i++) a.step(1 / hz); assert.ok(Math.abs(a.b.tick - 40) <= 1, `${hz} Hz`); }
});

test('rounds rotate through the valleys after a result', () => {
  const a = new Arena(12, { local: true, length: 2, results: 1 }); a.join(1);
  assert.equal(a.b.def, ROTATION[0]);
  ticks(a, 45);
  assert.equal(a.b.over.why, 'dawn'); assert.equal(a.wins, 1);
  ticks(a, 25);
  assert.equal(a.n, 1); assert.equal(a.b.def, ROTATION[1]); assert.ok(!a.b.over && a.b.players.size === 2);
  for (let n = 0; n < ROTATION.length; n++) { const b = makeBattle(0, n); assert.ok(b.forges.every(f => f.hp > 500 && f.plates === 3)); }
});

test('mirrors predict their own strokes and see each other bend the same land', () => {
  const r = room(), A = r.ms.get(1), B = r.ms.get(2);
  r.run(0.5);
  const [x, y] = [A.b.temple.x + 12, A.b.temple.y + 4];
  assert.ok(A.b.press(A.me, RAISE, x, y));
  assert.ok(A.b.players.get(A.me).s, 'predicted at once');
  r.run(1.5, i => A.b.move(A.me, x, y + i * 0.3));
  assert.equal(B.b.players.get(A.me).s?.tech, RAISE);
  A.b.release(A.me); r.run(2);
  assert.equal(B.b.players.get(A.me).s, null);
  const i = idx(x, y + 4);
  assert.ok(B.b.sim.h[i] > B.b.sim.base[i] + 1, 'the wall stands for the ally');
  assert.ok(Math.abs(A.b.sim.h[i] - B.b.sim.h[i]) < 1);
  // resonance and pings cross the wire
  B.b.events.length = 0;
  A.b.press(A.me, FROST, x + 8, y); B.b.press(B.me, BLAZE, x + 9, y); A.ping(40, 40);
  r.run(1);
  assert.ok(B.b.events.some(e => e.k === 'link') && B.b.events.some(e => e.k === 'ping'));
  assert.ok(B.b.score >= 100 && A.b.score === B.b.score);
  A.b.release(A.me); B.b.release(B.me);
  B.b.press(B.me, VORTEX, x, y); r.run(1);
  assert.equal(A.b.sim.vortices.length, 1); assert.equal(B.b.sim.vortices.length, 1);
});

test('a late joiner catches up, and a long fight stays in step and in budget', () => {
  const r = room(12345);
  const bots = [...r.ms.values()].map((m, i) => new Bot(m.b, m.me, { skill: 1, seed: i + 2, rest: 0.5 }));
  const drive = () => { for (const b of bots) { for (const u of b.b.units) u.age = 5; b.update(DT); b.b.events.length = 0; } };
  r.run(25, drive);
  const C = r.add(3);
  r.run(6, drive);
  const A = r.ms.get(1), fresh = makeBattle(12345, 0);
  const changed = drift(A.b.sim, fresh.sim);
  assert.ok(changed > 20, `changed ${changed}`);
  assert.ok(drift(A.b.sim, C.b.sim) < Math.max(60, changed * 0.5), `late joiner drift ${drift(A.b.sim, C.b.sim)} of ${changed}`);
  assert.ok(r.max < 12000, `snapshot ${r.max}`);
  assert.equal(C.b.units.length, A.b.units.length);
});

test('a full field of invaders still fits a modest snapshot', () => {
  const a = new Arena(60); for (let i = 1; i <= 4; i++) a.join(i);
  for (let i = 0; i < 200; i++) a.b.spawn('grunt', 20 + (i % 80), 20 + (i % 40));
  for (let i = 0; i < 60; i++) a.b.ev({ k: 'kill', id: 9999, kind: 'shield', x: 100, y: 70, z: 3, cause: 'shatter', o: 2, pts: 100 });
  for (let i = 0; i < 60; i++) a.note(1, 8, 100, 70);
  a.b.sim.h.forEach((v, i) => { a.b.sim.h[i] = v + (i % 5); });
  a.stream.refreshAll(); ticks(a, 1);
  assert.ok(JSON.stringify(a.snapshot()).length < 14000);
});

test('the hub bounds how many valleys it runs and rests idle ones', () => {
  hub.reset();
  const ws = Array.from({ length: LIVE.hosted + 1 }, (_, i) => hub.initial(i));
  for (const w of ws) hub.presence(w, [{ seatId: 1, online: true }], 1000);
  assert.equal(hub.count(), LIVE.hosted);
  assert.equal(ws[LIVE.hosted].full, 1);
  const w = ws[0];
  hub.tick(w, 1200); hub.tick(w, 1400);
  assert.equal(w.k, 0, 'waits for a first packet');
  hub.reduce(w, { r: 0, x: 1, y: 1, n: 0, q: [] }, null, { seatId: 1, now: 1400 });
  let t = 1400; for (; t < 2400; t += 50) hub.tick(w, t);
  assert.ok(w.k >= 15);
  for (; t < 1400 + LIVE.idleMs + 1000; t += 100) hub.tick(w, t);
  const k = w.k; for (let i = 0; i < 20; i++) hub.tick(w, t += 100);
  assert.equal(w.k, k, 'rests when nobody is heard');
  // rooms that stopped ticking give their slots back
  hub.tick(ws[LIVE.hosted], t); hub.tick(ws[LIVE.hosted], t + 2500);
  assert.ok(ws[LIVE.hosted].pl && !ws[LIVE.hosted].full);
  hub.reset();
});

test('a dropped connection carries the same valley on locally', () => {
  const r = room(); const A = r.ms.get(1);
  A.b.press(A.me, RAISE, 70, 40); r.run(1); A.b.release(A.me); r.run(1);
  A.b.score = 777; A.b.forges[0].hp = A.b.forges[0].max / 2;
  const a = new Arena(1, { local: true }); a.join(1);
  assert.ok(adopt(a, A));
  assert.equal(a.b.def, A.b.def); assert.equal(a.b.score, 777);
  assert.ok(Math.abs(a.b.forges[0].hp / a.b.forges[0].max - 0.5) < 0.01);
  assert.equal(drift(a.b.sim, A.b.sim), 0);
  ticks(a, 20);
});

test('a session starts at once offline, moves to the hub and falls back', async () => {
  globalThis.addEventListener ??= () => {};
  hub.reset();
  const rounds = [], s = new Session({ onRound: (b, me, carried) => rounds.push(carried) });
  s.start();
  assert.equal(s.status, 'offline'); assert.equal(s.b.players.size, 2);
  const w = hub.initial(9); let now = 1000, cb, status, left = 0;
  const view = () => ({ shared: wire(w), members: [{ seatId: 1, playerId: 'abc', online: true }] });
  const roomH = { seatId: 1, send: pk => { hub.reduce(w, pk, null, { seatId: 1, now }); return true; }, leave: () => left++ };
  s.setClient({ onStatus: f => { status = f; }, joinLive: async (mode, o) => { assert.equal(mode, LIVE.mode); cb = o; hub.presence(w, [{ seatId: 1, online: true }], now); roomH.view = view(); return roomH; } });
  await new Promise(r => setTimeout(r, 5));
  assert.equal(s.status, 'open'); assert.ok(s.b.mirror);
  for (let i = 0; i < 10; i++) { now += 100; s.step(0.1); if (hub.tick(w, now)) cb.onView(view()); }
  assert.ok(s.b.tick > 10);
  status('retrying');
  assert.ok(!s.b.mirror && rounds.at(-1) === true);
  s.suspend(); s.resume(); s.stop();
  assert.ok(left >= 1 && !s.b);
  hub.reset();
});

test('records keep the best of each valley and reject anything malformed', () => {
  let d = blank();
  assert.ok(validRecord(d) && unlocked(d, 0) && !unlocked(d, 1));
  d = bank(d, { level: 0, won: true, stars: 2, score: 5000, kills: 30, seen: [0, 22] });
  d = bank(d, { level: 0, won: true, stars: 1, score: 3000, kills: 10 });
  d = bank(d, { level: 1, won: false, stars: 0, score: 900 });
  d = bank(d, { coop: true, won: false, score: 12000 });
  d = bank(d, { sandbox: true, seen: [3], score: 1e9 });
  assert.ok(validRecord(d) && unlocked(d, 1) && !unlocked(d, 2));
  assert.deepEqual([d.stars[0], d.best[0], d.best[1], d.coop, d.kills, d.wins, d.runs, bits(d.codex), totalStars(d)], [2, 5000, 0, 12000, 40, 2, 4, 3, 2]);
  assert.match(describe(d), /2 of 18 stars · 3 of 23/);
  assert.ok(validRecord(bank(d, { level: 0, won: true, stars: 9, score: 1e12, kills: 1e12 })));
  for (const bad of [null, {}, { ...d, extra: 1 }, { ...d, stars: [4, 0, 0, 0, 0, 0] }, { ...d, codex: LIMITS.codex + 1 }, { ...d, best: [1] }, { ...d, runs: -1 }]) assert.equal(validRecord(bad), false);
});
