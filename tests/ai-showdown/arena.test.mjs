import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/ai-showdown/js/tuning.js';
import { GPU, REVIEW, BASES, VENUES } from '../../games/ai-showdown/js/rules.js';
import { OP, MOOD } from '../../games/ai-showdown/js/sim.js';
import { driveBot } from '../../games/ai-showdown/js/ai.js';
import { Arena, Mirror, LIVE, hub, validPacket, stackFor } from '../../games/ai-showdown/js/arena.js';
import { aiShowdown } from '../../services/realtime/ai-showdown.mjs';
import { blank } from '../../games/ai-showdown/js/records.js';

const wire = o => JSON.parse(JSON.stringify(o));
const pk = (a, o = {}) => ({ k: a.n, x: 400, y: 300, f: 0, l: 0, n: 0, q: [], ...o });
function live(n = 2) {
  const a = new Arena(7, { countdown: 0 });
  for (let i = 1; i <= n; i++) a.join(i);
  a.m.t = 0; a.m.quiet = true; a.m.noSpawn = true; a.m.items = [];
  for (const r of a.m.rivals) { r.mood = MOOD.SULK; r.moodT = 1e9; }
  return a;
}

test('packets are closed, bounded and fit in 256 bytes', () => {
  const max = { k: 100000, x: 1200, y: 700, f: 7, l: 7, n: 1e8, q: Array(LIVE.maxCmds).fill([OP.GRAB, 1e7]) };
  assert.ok(validPacket(max, null));
  assert.ok(JSON.stringify(max).length <= 256);
  for (const bad of [null, [], {}, { ...max, z: 1 }, { ...max, x: 1201 }, { ...max, y: -1 }, { ...max, x: 1.5 }, { ...max, q: [[99, 0]] },
    { ...max, q: [[OP.BANK, 1]] }, { ...max, q: [[1]] }, { ...max, q: Array(9).fill([1, 1]) }, { ...max, n: 2 }, { ...max, l: '1' }]) assert.ok(!validPacket(bad, null));
  assert.ok(!validPacket({ ...max, n: 50 }, { n: 51 }));
});

test('a bot fills in for a lone player and leaves when company arrives', () => {
  const a = new Arena(1);
  a.join(5);
  assert.deepEqual(a.m.players.map(p => p.bot), [false, true]);
  a.m.score = [a.m.target / 2, 0];
  a.join(6);
  assert.deepEqual(a.m.players.map(p => [p.id, p.slot]), [[5, 0], [6, 1]]);
  assert.ok(Math.abs(a.m.score[0] / a.m.target - 0.5) < 0.01, 'progress share survives');
  a.join(7); a.join(8);
  assert.equal(a.join(9), null);
  assert.equal(new Set(a.m.players.map(p => p.slot)).size, 4);
  for (const id of [6, 7, 8]) a.leave(id);
  assert.equal(a.m.players.filter(p => p.bot).length, 1);
});

test('commands apply once, in order, and only in their round', () => {
  const a = live();
  const it = a.m.addItem(GPU, 400, 300, { drop: 0 }), it2 = a.m.addItem(GPU, 420, 300, { drop: 0 });
  const s = pk(a, { n: 1, q: [[OP.GRAB, it.id]] });
  a.input(1, s); a.input(1, s);
  a.input(2, pk(a, { n: 1, q: [[OP.GRAB, it.id]] }));
  assert.equal(a.m.player(1).load, 1);
  assert.equal(a.m.player(2).load, 0, 'first claim wins');
  a.input(2, pk(a, { k: a.n + 1, n: 2, q: [[OP.GRAB, it2.id]] }));
  assert.equal(a.m.player(2).load, 0);
  // banking far from home is ignored
  a.input(1, pk(a, { x: 1100, n: 2, q: [[OP.BANK, 0]] }));
  assert.equal(a.m.score[0], 0);
  a.input(1, pk(a, { x: BASES[0].x, y: BASES[0].y, n: 3, q: [[OP.BANK, 0]] }));
  assert.equal(a.m.score[0], 10);
});

test('the hub refuses impossible plays', () => {
  const a = live(), p = a.m.player(1), d = a.m.boss;
  const far = a.m.addItem(GPU, 1150, 650, { drop: 0 });
  a.input(1, pk(a, { x: 30, y: 30, n: 5, q: [[OP.GRAB, far.id], [OP.VIRAL, 0], [OP.POST, 0], [OP.DODGE, 0], [OP.CAUGHT, 0]] }));
  assert.equal(p.load, 0); assert.equal(a.m.viralT, 0); assert.notEqual(d.mood, MOOD.DISTRACT);
  assert.equal(p.stats.dodges, 0); assert.equal(p.stuckT, 0);
  a.input(1, pk(a, { n: 8, q: [[OP.FIRE, 0], [OP.POST, 0], [OP.POST, 1]] }));
  assert.equal(d.mood, MOOD.DISTRACT);
  assert.notEqual(a.m.rivals[1].mood, MOOD.DISTRACT, 'one post, one target');
});

test('teamwork: sync bonus, rescue and shared hype', () => {
  const a = live(), p = a.m.player(1), q = a.m.player(2), home = { x: BASES[0].x, y: BASES[0].y };
  a.m.loadUp(p, GPU); a.m.loadUp(q, GPU);
  a.input(1, pk(a, { ...home, n: 1, q: [[OP.BANK, 0]] }));
  a.input(2, pk(a, { ...home, n: 1, q: [[OP.BANK, 0]] }));
  assert.equal(q.stats.syncs, 1);
  assert.equal(q.banked, Math.round(10 * T.syncMul));
  a.m.addHazard(REVIEW, { x: 400, y: 300, warn: 0.1 });
  a.step(0.2);
  a.input(1, pk(a, { n: 2, q: [[OP.CAUGHT, REVIEW]] }));
  assert.equal(p.stuckT, T.coopStuckSec);
  a.input(2, pk(a, { n: 2, q: [[OP.RESCUE, p.slot]] }));
  assert.equal(p.stuckT, 0); assert.equal(q.stats.rescues, 1);
  a.m.hype = T.hypeMax;
  a.input(2, pk(a, { n: 3, q: [[OP.VIRAL, 0]] }));
  assert.ok(a.m.viralT > 0);
});

test('rounds roll on to the next venue', () => {
  const a = live(1);
  a.m.finish(0); a.step(0.1);
  assert.equal(a.wins, 1);
  a.input(1, pk(a, { n: 1, q: [[OP.NEXT, 0]] }));
  a.step(0.05);
  assert.equal(a.n, 1); assert.equal(a.m.vi, 1); assert.ok(!a.m.over);
  assert.equal(a.seats.get(1).ack, 1);
});

test('mirrors predict, reconcile and stay in step with the host', () => {
  const a = new Arena(21, { length: 40 });
  a.join(1); a.join(2);
  const ms = [new Mirror(1), new Mirror(2)];
  for (const m of ms) assert.ok(m.apply(wire(a.snapshot())));
  const prev = [null, null];
  let biggest = 0, rounds = 0;
  for (let i = 0; i < 60 * 55; i++) {
    for (const m of ms) { if (m.m.t >= 0 && !m.m.over) driveBot(m.m, m.me, 1 / 60); m.step(1 / 60); m.m.events.length = 0; }
    a.step(1 / 60);
    if (i % 6) continue;
    ms.forEach((m, j) => { const s = m.packet(2); assert.ok(validPacket(s, prev[j])); prev[j] = s; a.input(j + 1, wire(s)); });
    const raw = JSON.stringify(a.snapshot());
    biggest = Math.max(biggest, raw.length);
    for (const m of ms) if (m.apply(JSON.parse(raw), 0.05)) rounds++;
    if (i === 60 * 30) {
      assert.ok(a.m.players.every(p => p.banked > 100), 'both players scored through the wire');
      assert.ok(Math.abs(ms[0].m.t - a.m.t) < 0.3);
    }
  }
  assert.equal(rounds, 2);
  assert.ok(biggest < 8000, `snapshot ${biggest} bytes`);
});

test('a lost claim is rolled back on the mirror', () => {
  const a = live();
  const it = a.m.addItem(GPU, 400, 300, { drop: 0 });
  const m = new Mirror(1);
  m.apply(wire(a.snapshot()));
  m.me.x = 400; m.me.y = 300;
  m.step(1 / 60);
  assert.equal(m.me.load, 1);
  a.input(2, pk(a, { n: 1, q: [[OP.GRAB, it.id]] }));
  m.apply(wire(a.snapshot()));
  assert.equal(m.me.load, 1, 'prediction holds until acknowledged');
  a.input(1, m.packet());
  m.apply(wire(a.snapshot()));
  assert.equal(m.me.load, 0);
});

test('hub adapter idles when empty and survives junk', () => {
  const w = hub.initial(3);
  hub.presence(w, [{ seatId: 1, online: true }], 1000);
  for (let t = 1050; t < 6000; t += 50) hub.tick(w, t);
  assert.ok(w.t > 0 && w.pl.length === 2);
  hub.presence(w, [{ seatId: 1, online: false }], 6000);
  const t0 = w.t;
  for (let t = 6050; t < 8000; t += 50) hub.tick(w, t);
  assert.equal(w.t, t0);
  const rules = aiShowdown((v, ...k) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length, (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi);
  const mode = rules.liveModes[LIVE.mode];
  assert.equal(mode.max, 4);
  assert.equal(mode.shared.tick({}, 5), false);
  assert.ok(rules.boards['cup-v1']({ score: 1000, stats: {} }));
  assert.ok(!rules.boards['cup-v1']({ score: -1, stats: {} }));
  assert.ok(rules.slots.auto[1](blank()));
  assert.deepEqual(stackFor(5, 70), [2, 0, 0]);
  assert.equal(VENUES.length, 5);
});

test('dropped players free the floor and an abandoned arena restarts', () => {
  const a = new Arena(5);
  a.join(1); a.join(2);
  for (let i = 0; i < 100; i++) a.step(0.1);
  a.away(2, true);
  assert.deepEqual(a.m.players.map(p => p.id), [1, -1]);
  a.away(2, false);
  assert.deepEqual(a.m.players.map(p => p.id), [1, 2]);
  a.away(1, true); a.away(2, true);
  a.join(3);
  assert.ok(a.m.t < 0);
  assert.deepEqual(a.m.players.map(p => p.bot), [false, true]);
});
