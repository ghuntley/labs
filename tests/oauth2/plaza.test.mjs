import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../games/oauth2/js/rules.js';
import { Plaza, encode } from '../../games/oauth2/js/plaza.js';
import { Bot } from '../../games/oauth2/js/bot.js';
import { ERRANDS, OWNERS, MOODS, SCOPE_IDS } from '../../games/oauth2/js/content.js';
import { VIP_SPOTS } from '../../games/oauth2/js/arena.js';
import * as Rec from '../../games/oauth2/js/records.js';
import { registry } from '../../services/realtime/registry.mjs';
import { makeStats } from '../../games/oauth2/js/sim.js';

const { R, OP, EV } = L, DT = 1 / 60;
const st = (o = {}) => ({ m: [100, 400, 0, 0, 0, 0, 0, 0, 0], s: 0, r: 0, n: 0, q: [], f: [], ...o });
function room(n = 2) {
  const w = L.initial(42), seats = Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
  L.presence(w, seats, 1000);
  return w;
}

test('referee constants agree with game content', () => {
  for (let e = R.errands[0]; e <= R.errands[1]; e++) assert.equal(ERRANDS[e].scopes.length, 2);
  assert.equal(R.owners, OWNERS.length); assert.equal(R.moods, MOODS.length); assert.equal(R.vipSpots, VIP_SPOTS.length);
  assert.ok((1 << SCOPE_IDS.length) - 1 <= L.M_MAX[6]);
});

test('wire states are closed, bounded, forward-only and small', () => {
  const max = st({ m: [...L.M_MAX], s: R.maxScore, r: 1e6, n: 1e9, q: Array(4).fill([6, 1e9, 1e9]), f: [65535, 3, 15, 1600, 900, 65535, 3, 15, 1600, 900] });
  assert.ok(L.validState(max)); assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256, String(Buffer.byteLength(JSON.stringify(max))));
  for (const bad of [null, [], {}, st({ x: 1 }), st({ s: -1 }), st({ s: 1.5 }), st({ s: R.maxScore + 1 }), st({ m: [1] }), st({ q: [[1, 0, 0]] }), st({ n: 1, q: [[9, 0, 0]] }),
    st({ n: 9, q: Array(5).fill([1, 0, 0]) }), st({ f: [1, 2, 3] }), st({ f: Array(15).fill(0) }), st({ m: [9999, 0, 0, 0, 0, 0, 0, 0, 0] }), st({ n: 1, q: [[1, '0', 0]] })])
    assert.equal(L.validState(bad), false, JSON.stringify(bad));
  assert.equal(L.validState(st({ n: 1 }), st({ n: 2 })), false);
});

test('one VIP, first claim wins; repeated ops apply once', () => {
  const w = room();
  assert.ok(L.tick(w, 1000 + R.vipFirstMs)); const id = w.vip.id, now = 1000 + R.vipFirstMs + 10;
  L.reduce(w, st({ n: 1, q: [[OP.CLAIM, id, 0]] }), null, { seatId: 2, now });
  L.reduce(w, st({ n: 1, q: [[OP.CLAIM, id, 0]] }), null, { seatId: 1, now });
  assert.equal(w.vip.by, 2);
  const done = st({ n: 2, q: [[OP.DONE, id, 0]], s: 900 });
  L.reduce(w, done, null, { seatId: 2, now: now + 5000 }); L.reduce(w, done, null, { seatId: 2, now: now + 9000 });
  assert.equal(w.vip, null); assert.equal(w.meter, 2); assert.equal(L.seatOf(w, 2).j, 1); assert.equal(L.seatOf(w, 2).s, 900);
  L.reduce(w, st({ n: 3, q: [[OP.DONE, 0, 0]] }), null, { seatId: 2, now: now + 9100 });
  L.reduce(w, st({ n: 4, q: [[OP.DONE, 0, 0]] }), null, { seatId: 2, now: now + 9200 });
  assert.equal(L.seatOf(w, 2).j, 2, 'completions are rate limited');
});

test('scores are capped by elapsed time; seats are distinct and freed', () => {
  const w = room(4);
  assert.equal(new Set(w.p.map(p => p.c)).size, 4); assert.equal(L.join(w, 9, 1000), null);
  L.reduce(w, st({ s: R.maxScore }), null, { seatId: 1, now: 2000 });
  assert.equal(L.seatOf(w, 1).s, R.scoreSlack + R.scorePerSec);
  L.spawnVip(w, 2000); L.act(w, L.seatOf(w, 3), [OP.CLAIM, w.vip.id, 0], 2000);
  L.presence(w, [1, 2, 4].map(seatId => ({ seatId, online: true })), 2100);
  assert.equal(w.vip, null);
  assert.equal(L.join(w, 9, 2200).c, 2);
});

test('shared goal starts a festival; raids can be repelled or lost', () => {
  const w = room(); let now = 2000;
  for (let i = 0; i < w.goal; i++) { now += 3000; L.act(w, w.p[i % 2], [OP.DONE, 0, 0], now); if (w.fest) break; }
  assert.equal(w.fest, now + R.festMs); assert.equal(w.meter, 0);
  L.tick(w, w.fest); assert.equal(w.fest, 0);
  now = w.rAt; L.tick(w, now); const raid = w.raid; assert.ok(raid);
  L.act(w, w.p[0], [OP.BONK, raid.id, 0], now); assert.equal(raid.by[0], 0, 'not before it appears');
  now += 12000;
  raid.l.forEach((_, i) => { L.act(w, w.p[i % 2], [OP.BONK, raid.id, i], now); L.act(w, w.p[1 - (i % 2)], [OP.BONK, raid.id, i], now); });
  assert.equal(w.raid, null); assert.equal(w.p[0].k + w.p[1].k, raid.l.length);
  assert.ok(w.log.some(e => e[1] === EV.REPELLED));
  L.startRaid(w, now); L.tick(w, L.raidEnd(w.raid));
  assert.equal(w.raid, null); assert.equal(w.meter, 0); assert.equal(w.log.at(-1)[1], EV.BREACHED);
  for (let i = 0; i < 50; i++) L.act(w, w.p[0], [OP.HELP, 2, i], now += 400);
  assert.ok(w.log.length <= R.logLen && JSON.stringify(w).length < 4000);
});

const drive = (list, sec, each) => { for (let i = 0; i < sec * 60; i++) { for (const [P, b] of list) { if (P.world.over) continue; b?.update(DT); P.update(DT); P.world.step(DT); for (const e of P.world.events) { P.handle(e); each?.(e, P); } P.world.events.length = 0; } list.hub?.(DT); } };

test('offline rush: bots, VIPs, raids and a festival', () => {
  const P = new Plaza({ seed: 3 }), b = new Bot(P.world, P.me, { skill: 0.9, seed: 3 });
  const n = {};
  drive([[P, b]], 181, e => { n[e.type] = (n[e.type] ?? 0) + 1; });
  assert.ok(P.world.over); assert.equal(P.world.valets.length, 4);
  for (const k of ['vip', 'raid', 'fest', 'complete']) assert.ok(n[k] > 0, k);
  assert.ok(P.world.valets.every(v => v.stats.jobs >= 2));
  assert.ok(P.me.score < R.maxScore / 2);
});

// Two browsers wired to one referee through the real encoding.
function loop() {
  let now = 5000; const hub = L.initial(8), seats = [];
  const list = [1, 2].map(id => {
    const P = new Plaza({ seed: id }), m = { seatId: id, playerId: `player${id}`, online: true, seq: 0, state: null };
    seats.push(m); return [P, new Bot(P.world, P.me, { skill: 0.9, seed: id }), m];
  });
  L.presence(hub, seats, now);
  const view = () => JSON.parse(JSON.stringify({ shared: hub, members: seats }));
  for (const [P, , m] of list) P.goLive(view().shared, m.seatId, () => now, s => {
    const wire = JSON.parse(JSON.stringify(s));
    assert.ok(L.validState(wire, m.state), JSON.stringify(wire)); assert.ok(JSON.stringify(wire).length <= 256);
    L.reduce(hub, wire, m.state, { seatId: m.seatId, now }); m.state = wire; m.seq++;
  });
  let k = 0;
  list.hub = dt => { now += dt * 1000; L.tick(hub, now); if (++k % 6 === 0) for (const [P, , m] of list) if (P.mode === 'live') P.receive(view(), m.seatId); };
  return { hub, list, seats, now: () => now };
}

test('two live clients converge on positions, scores, VIP and raids', () => {
  const { hub, list } = loop();
  const [[A], [B]] = list;
  assert.equal(A.world.valets.length, 1); assert.notEqual(A.me.slot, B.me.slot);
  const ev = [[], []];
  drive(list, 75, (e, P) => ev[P === A ? 0 : 1].push(e.type));
  const pa = [...B.peers.values()][0];
  assert.ok(Math.hypot(pa.x - A.me.x, pa.y - A.me.y) < 400);
  assert.ok(Math.abs(pa.score - A.me.score) < 3000 && pa.score > 0);
  assert.equal(L.seatOf(hub, 1).j >= A.me.stats.jobs - 1, true);
  assert.ok(A.me.stats.vips + B.me.stats.vips >= 1);
  for (const e of ev) { assert.ok(e.includes('raid')); assert.ok(e.includes('vip')); }
  assert.equal(ev[0].includes('fest'), ev[1].includes('fest'));
  // Exactly one holder at any time.
  assert.ok(!(A.me.job?.vip && B.me.job?.vip && A.me.job.rid && A.me.job.rid === B.me.job.rid));
});

test('an assist crosses the wire; leaving falls back to bots mid-errand', () => {
  const { hub, list } = loop();
  const [[A], [B]] = list; list[0][1] = list[1][1] = null;
  A.world.features.foes = B.world.features.foes = {};
  drive(list, 0.5);
  const f = B.world.addFoe('bandit', B.me, { x: 700, y: 560 }); f.mode = 'stalk';
  B.world.stepBandit = f => { f.vx = f.vy = 0; };
  drive(list, 0.5);
  assert.equal(A.world.foes.filter(f => f.proxy).length, 1);
  Object.assign(A.me, { x: 620, y: 560, ix: 1, iy: 0 }); A.world.press(A.me, 'dash');
  drive(list, 0.6);
  assert.equal(A.me.stats.assists, 1); assert.equal(L.seatOf(hub, 1).a, 1);
  assert.ok(!B.world.foes.includes(f) || f.mode === 'ko');
  const score = A.me.score;
  A.goLocal();
  assert.equal(A.mode, 'local'); assert.equal(A.peers.size, 0); assert.equal(A.world.valets.length, 4); assert.equal(A.me.score, score);
  assert.equal(new Set(A.world.valets.map(v => v.slot)).size, 4);
  assert.ok(L.validState({ ...encode(A.world, A.me), s: 0, r: 0, n: 0, q: [] }));
});

test('changing seats mid-grant keeps the grant usable', () => {
  const P = new Plaza({ seed: 4, bots: 0 }), b = new Bot(P.world, P.me, { skill: 1 });
  P.world.features.foes = {};
  while (P.me.phase !== 'back') drive([[P, b]], 0.1);
  P.reslot(2);
  while (P.me.stats.jobs < 1 && P.world.t < 60) drive([[P, b]], 0.1);
  assert.equal(P.me.stats.jobs, 1);
  drive([[P, b]], 0.1); assert.equal(P.me.clientId, P.me.app.host);
});

test('records: client and server validators agree', () => {
  const rules = registry.get('oauth2'), check = rules.slots.auto[1];
  let r = Rec.bank(Rec.blank(), { shift: 0, stars: 2, score: 900, stats: { ...makeStats(), jobs: 3, exact: 3 } });
  r = Rec.bank(r, { shift: 0, stars: 1, score: 100, stats: makeStats() });
  r = Rec.bank(r, { score: 5000, stats: makeStats() });
  assert.equal(Rec.starsOf(r, 0), 2); assert.equal(Rec.nextShift(r), 1); assert.equal(r.rush, 5000); assert.equal(r.errands, 3);
  assert.ok(Rec.isOpen(r, 1) && !Rec.isOpen(r, 2));
  for (const f of [check, Rec.validRecord]) {
    assert.ok(f(r)); assert.ok(f({ ...Rec.LIMITS })); assert.ok(f(Rec.blank()));
    for (const bad of [null, [], {}, { ...r, x: 1 }]) assert.equal(f(bad), false);
    for (const k in Rec.LIMITS) for (const v of [-1, 0.5, '1', Rec.LIMITS[k] + 1]) assert.equal(f({ ...r, [k]: v }), false);
  }
  for (const b of Object.values(rules.boards)) { assert.ok(b({ score: 10, stats: {} })); assert.ok(!b({ score: -1, stats: {} })); assert.ok(!b({ score: 1, stats: { a: 1 } })); }
});
