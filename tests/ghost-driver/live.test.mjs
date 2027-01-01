import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as L from '../../games/ghost-driver/js/rules.js';
import { Game } from '../../games/ghost-driver/js/sim.js';
import { Autopilot } from '../../games/ghost-driver/js/pilot.js';
import { Link, MODE, pose, readPose, enqueue } from '../../games/ghost-driver/js/live.js';

const { R, OP } = L;
const rules = registry.get('ghost-driver'), room = rules.liveModes[MODE];
const clone = o => JSON.parse(JSON.stringify(o));
const T0 = 1.7e12;
const seats = n => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
function world(n = 2) { const w = L.initial(42); L.presence(w, seats(n), T0); return w; }
const row = (w, id) => w.rows.find(r => r.id === id);
const st = (w, o = {}) => ({ h: w.h, o: 0, x: 0, v: 700, f: 0, s: 0, k: 0, c: [], n: 0, q: [], ...o });

test('wire state is closed, bounded and small', () => {
  const max = { h: 1e9, o: -1000, x: -1500, v: 3000, f: 255, s: R.maxScore, k: 15, c: [-150, -200, 7, -150, -200, 7], n: 1e9, q: Array(4).fill([5, 2 ** 32, 1e9]) };
  assert.ok(room.validate(max, null));
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  for (const k in max) {
    const { [k]: _, ...rest } = max;
    assert.equal(room.validate(rest), false, k);
    if (typeof max[k] === 'number') for (const bad of [1.5, '1', null, 1e12, -1e12]) assert.equal(room.validate({ ...max, [k]: bad }), false, k);
  }
  for (const bad of [null, [], { ...max, extra: 1 }, { ...max, c: [1, 2] }, { ...max, q: [[9, 0, 0]] }, { ...max, q: Array(5).fill([1, 0, 0]) }, { ...max, n: 1 }]) assert.equal(room.validate(bad), false);
  assert.equal(room.validate({ ...max, n: 10 }, { ...max, n: 11 }), false);
  assert.equal(room.max, 6);
});

test('boards and saves are bounded', () => {
  assert.ok(rules.boards['escape-v1']({ score: 500000, stats: {} }));
  assert.ok(!rules.boards['heat-v1']({ score: R.maxScore + 1, stats: {} }));
  assert.ok(!rules.boards['escape-v1']({ score: 5, stats: { x: 1 } }));
  const save = { best: 1, heat: 2, unlocked: 4, takedowns: 3, runs: 4, escapes: 1, wins: 0 };
  assert.ok(rules.slots.auto[1](save));
  assert.ok(!rules.slots.auto[1]({ ...save, unlocked: 5 }));
  assert.ok(!rules.slots.auto[1]({ ...save, muted: true }));
  assert.equal(room.shared.tick(null, 0), false);
});

test('relics go to the first driver, only near their time', () => {
  const w = world(), r = L.relic(w.seed, 3);
  L.act(w, 1, [OP.RELIC, 3, 0], w.t0 + r.ms - 10000);
  assert.equal(w.rel[3], 0);
  L.act(w, 1, [OP.RELIC, 3, 0], w.t0 + r.ms);
  L.act(w, 2, [OP.RELIC, 3, 0], w.t0 + r.ms + 50);
  assert.equal(w.rel[3], 1);
  assert.equal(row(w, 1).b, R.relicScore); assert.equal(row(w, 2).b, 0);
  for (let i = 0; i < R.relics; i++) assert.ok(L.relic(7, i).ms < R.heatMs);
  assert.ok(L.enforcer(7, R.enforcers - 1).end <= R.heatMs);
});

test('the Enforcer shares damage, rate-limits hits and pays assists', () => {
  const w = world(); let now = w.t0 + L.enforcer(w.seed, 0).ms + 3000;
  L.act(w, 1, [OP.HIT, 1, 0], now); assert.equal(w.enf[1].max, 0);
  L.act(w, 1, [OP.HIT, 0, 0], now); L.act(w, 1, [OP.HIT, 0, 0], now + 100);
  const E = w.enf[0]; assert.equal(E.hp, E.max - 1);
  while (!E.dead) { now += R.hitGapMs; L.act(w, 2, [OP.HIT, 0, 0], now); }
  assert.equal(E.dead, 2);
  assert.equal(row(w, 1).b, R.enforcerHit + R.enforcerAssist);
  assert.equal(row(w, 2).kills, 1);
});

test('dread, cover and reported score are rate-limited', () => {
  const w = world(); let now = w.t0 + 5000;
  for (let i = 0; i < 50; i++) L.act(w, 1, [OP.DREAD, 30, 0], now);
  assert.ok(w.dread <= R.dreadSlack);
  for (let i = 0; i < 40 && !w.poss; i++) { now += 2000; L.act(w, 1, [OP.DREAD, 30, 0], now); L.act(w, 2, [OP.DREAD, 30, 0], now); }
  assert.ok(w.poss > now);
  L.act(w, 1, [OP.COVER, 1, 0], now); assert.equal(row(w, 1).cov, 0);
  L.act(w, 1, [OP.COVER, 2, 0], now); L.act(w, 1, [OP.COVER, 2, 0], now + 1000);
  assert.equal(row(w, 1).cov, 1);
  const s = st(w, { s: R.maxScore, n: 1, q: [[OP.COVER, 1, 0]] });
  L.reduce(w, s, null, { seatId: 2, now });
  L.reduce(w, s, s, { seatId: 2, now: now + R.coverGapMs });
  assert.equal(row(w, 2).cov, 1, 'a repeated batch applies once');
  assert.ok(row(w, 2).s < R.maxScore);
});

test('heats roll over, crown a winner and stay bounded', () => {
  const w = world();
  L.reduce(w, st(w, { s: 2000 }), null, { seatId: 1, now: w.t0 + 1000 });
  L.reduce(w, st(w, { s: 1000 }), null, { seatId: 2, now: w.t0 + 1000 });
  for (let i = 3; i < 40; i++) L.reduce(w, st(w), null, { seatId: i, now: w.t0 + 2000 });
  assert.ok(w.rows.length <= R.maxRows);
  assert.ok(JSON.stringify(w).length < 6000);
  assert.ok(L.tick(w, w.end + R.graceMs));
  assert.deepEqual(w.crowns, [{ id: 1, n: 1 }]);
  assert.ok(L.tick(w, w.next));
  assert.equal(w.h, 2); assert.equal(w.rows.length, 0);
});

test('only the first driver in a fresh room may carry a heat across', () => {
  const w = world(1);
  L.act(w, 1, [OP.CLAIM, 777, 5000], T0 + 100);
  assert.equal(w.seed, 777); assert.equal(w.t0, T0 + 100 - 5000);
  L.act(w, 1, [OP.CLAIM, 5, 0], T0 + 200);
  assert.equal(w.seed, 777);
});

test('pose round-trips and dread commands merge', () => {
  const g = new Game({ seed: 3, mode: 'pack' });
  g.p.off = 12.3; g.p.x = -3.21; g.spawnCop('heavy', { s: g.p.s + 30, x: 2 });
  const s = pose(g, 1, 0, []);
  assert.ok(L.validState(s));
  const r = readPose(s);
  assert.equal(r.off, 12.3); assert.equal(r.x, -3.21); assert.equal(r.cops[0].kind, 'heavy');
  const q = []; enqueue(q, [OP.DREAD, 10, 0], 0); enqueue(q, [OP.DREAD, 10, 0], 0); enqueue(q, [OP.DREAD, 20, 0], 0);
  assert.deepEqual(q, [[OP.DREAD, 20, 0], [OP.DREAD, 20, 0]]);
});

test('an offline heat with AI rivals plays through to the next heat', () => {
  const g = new Game({ seed: 8, mode: 'pack' }), a = new Autopilot();
  const seen = new Set();
  for (let t = 0; t < 140; t += 1 / 30) {
    g.step(1 / 30, a.input(g, 1 / 30));
    for (const e of g.events.splice(0)) seen.add(e.type);
    assert.ok(g.p.off >= -R.backM && g.p.off <= R.aheadM);
  }
  for (const k of ['go', 'relic', 'enforcer', 'enfHit', 'enfKill', 'heatEnd', 'heat']) assert.ok(seen.has(k), k);
  assert.equal(g.heat, 2); assert.equal(g.mates.size, R.fill - 1);
});

// A miniature hub speaking the SDK's client interface.
function hub() {
  const H = { now: T0, w: null, members: [], n: 0 };
  const view = () => ({ roomId: 'r', serverMs: H.now, shared: clone(H.w), members: H.members.map(m => ({ playerId: m.pid, seatId: m.seatId, name: 'Guest-' + m.pid, online: true, seq: m.seq, state: m.state })) });
  const presence = () => room.shared.presence(H.w, H.members.map(m => ({ seatId: m.seatId, online: true })), H.now);
  H.push = () => { room.shared.tick(H.w, H.now); const v = view(); for (const m of H.members) m.onView(v); };
  H.client = pid => ({
    playerId: pid, now: () => H.now, onStatus(f) { this.status = f; },
    async joinLive(mode, { onView, onClose }) {
      assert.equal(mode, MODE);
      H.w ||= room.shared.initial(99);
      const m = { pid, seatId: ++H.n, seq: 0, state: null, onView, onClose };
      H.members.push(m); presence();
      return { view: view(), send(s) { assert.ok(room.validate(s, m.state)); assert.ok(JSON.stringify(s).length <= 256); H.w = room.shared.reduce(H.w, s, m.state, { seatId: m.seatId, now: H.now }); m.state = clone(s); m.seq++; return true; },
        leave() { H.members = H.members.filter(x => x !== m); if (H.members.length) { presence(); H.push(); } else H.w = null; } };
    },
  });
  return H;
}
const settle = () => new Promise(r => setImmediate(r));

test('two clients converge through the link and survive drops', async () => {
  const H = hub();
  const mk = async (pid, seed) => { const c = { g: new Game({ seed, mode: 'pack' }), l: new Link(), a: new Autopilot(), ev: [] }; c.client = H.client(pid); c.l.setClient(c.client); c.l.attach(c.g); await settle(); return c; };
  const all = [];
  const play = sec => { for (let i = 0; i < sec * 30; i++) { H.now += 1000 / 30; for (const c of all) { c.l.update(1 / 30); c.g.step(1 / 30, c.a.input(c.g, 1 / 30)); c.ev.push(...c.g.events.splice(0)); } if (i % 3 === 0) H.push(); } };
  const A = await mk('a', 1234); all.push(A);
  assert.equal(H.w.seed, 1234, 'lone driver keeps their heat');
  assert.ok(!A.ev.concat(A.g.events).some(e => e.type === 'joined'));
  play(40);
  assert.equal(A.g.mates.size, 3);
  assert.ok(A.g.standings().every(r => r.score > 0), 'AI rivals keep scoring online');
  assert.ok(A.ev.some(e => e.type === 'enfKill'), 'AI rivals help break the Enforcer');
  assert.ok(H.w.rows.every(r => r.id > 0));

  const B = await mk('b', 555); all.push(B);
  play(1);
  assert.equal(B.g.seed, 1234);
  assert.equal(A.g.humans, 2); assert.equal(A.g.mates.size, 1);
  assert.ok(Math.abs(A.g.p.s - B.g.p.s) < 100);
  play(30);
  assert.deepEqual(A.g.w.rel, H.w.rel);
  assert.ok(H.w.rel.some(Boolean));

  // cover across clients
  B.g.p.hp = 30; B.g.p.alive = true; A.g.coverCool = 0; A.g.p.charges = 2; A.g.p.vanishT = 0; A.g.opts.god = B.g.opts.god = true;
  play(0.5);
  A.g.p.vanishT = 0; A.g.p.charges = 2; A.g.coverCool = 0; A.g.tryVanish();
  play(0.5);
  assert.ok(B.ev.some(e => e.type === 'cover' && e.saved));

  // transport loss continues locally, then resumes
  B.client.status('retrying');
  assert.equal(B.g.net, null); assert.equal(B.g.humans, 1);
  play(1);
  assert.ok(B.g.net && B.g.seed === 1234);
  play(70);
  assert.equal(A.g.heat, H.w.h); assert.equal(B.g.heat, H.w.h);
  assert.ok(A.ev.some(e => e.type === 'heatEnd'));
  A.l.leave(); B.l.leave();
  assert.equal(H.w, null);
});
