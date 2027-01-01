import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../../games/barking-bestie/js/pack.js';
import { LocalPack, Crew, lookOf, unlook, newsText } from '../../games/barking-bestie/js/crew.js';
import { stage } from '../../games/barking-bestie/js/stage.js';
import { barkingBestie } from '../../services/realtime/barking-bestie.mjs';
const { K, OP, EV } = P;

function room(n = 2) {
  let now = 1e6; const w = P.initial(42), seq = {};
  P.presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), now);
  const put = (id, o = []) => P.reduce(w, { l: 0, z: 0, r: 0, m: 0, o }, null, { seatId: id, now });
  const op = (id, k, a = 0) => { const o = [[(seq[id] = (seq[id] || 0) + 1), k, a]]; put(id, o); return o; };
  for (let i = 1; i <= n; i++) put(i);
  return { w, op, put, wait: ms => { now += ms; P.tick(w, now); } };
}
test('state validation is closed and bounded', () => {
  const ok = { l: 5, z: 3, r: 100, m: 2, o: [[1, OP.hit, 50]] };
  assert.ok(P.validState(ok));
  assert.ok(JSON.stringify({ l: K.looks, z: K.zones, r: K.maxRank, m: 7, o: [1, 2, 3, 4].map(i => [999999990 + i, OP.gift, 1e9]) }).length <= 256);
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, l: -1 }, { ...ok, z: 99 }, { ...ok, r: 1.5 }, { ...ok, o: {} }, { ...ok, o: [[1, 99, 0]] }, { ...ok, o: [[1, OP.hit, K.hitCap + 1]] }, { ...ok, o: [[2, 2, 0], [1, 2, 0]] }, { ...ok, o: Array(5).fill([1, 2, 0]) }, { ...ok, o: [[1, OP.emote, K.emotes]] }]) assert.equal(P.validState(bad), false);
});
test('raids open on schedule, cap damage and credit everyone who helped', () => {
  const R = room(2); assert.equal(R.w.raid, null); R.wait(K.raidFirstMs); assert.ok(R.w.raid);
  const max = R.w.raid.max; assert.equal(max, K.hpBase + K.hpPer * 2);
  const o = R.op(1, OP.hit, 100); R.put(1, o); assert.equal(R.w.raid.hp, max - 100, 'replays are ignored');
  for (let i = 0; i < 20; i++) R.op(1, OP.hit, K.hitCap); assert.equal(R.w.raid.hp, max - K.hitBurst, 'burst is capped');
  for (let i = 0; i < 60 && R.w.raid; i++) { R.wait(1000); R.op(1, OP.hit, 40); R.op(2, OP.hit, 40); }
  assert.equal(R.w.raid, null); assert.equal(R.w.last.won, 1); assert.equal(R.w.last.by.length, 2); assert.equal(R.w.wins, 1);
  R.wait(K.raidEveryMs); assert.ok(R.w.raid); R.wait(K.raidMs); assert.equal(R.w.last.won, 0);
});
test('howls, gifts, emotes and calls respect cooldowns', () => {
  const R = room(2);
  R.op(1, OP.gift, 1); R.op(1, OP.gift, 9); assert.equal(R.w.rows[0].gave, 0);
  R.op(1, OP.gift, 2); R.op(1, OP.gift, 2); assert.equal(R.w.rows[1].got, 1);
  R.op(1, OP.howl); const h = R.w.howl; R.op(1, OP.howl); assert.equal(R.w.howl, h);
  for (let i = 0; i < 10 && !R.w.chorus; i++) { R.wait(K.howlCdMs); R.op(1, OP.howl); R.op(2, OP.howl); }
  assert.ok(R.w.chorus); assert.ok(R.w.log.some(e => e[1] === EV.chorus)); R.wait(K.howlMs); assert.equal(R.w.chorus, 0);
  R.op(2, OP.call); assert.ok(R.w.raid);
  for (let i = 0; i < 50; i++) { R.wait(2000); R.op(1, OP.emote, 1); } assert.ok(R.w.log.length <= K.maxLog);
  assert.ok(JSON.stringify(R.w).length < 4000);
});
test('leaving frees the row; strangers cannot act', () => {
  const R = room(2); R.op(7, OP.howl); assert.equal(R.w.rows.length, 2);
  P.presence(R.w, [{ seatId: 1, online: true }], 2e6); assert.equal(R.w.rows.length, 1);
});
test('the offline pack fills in and a raid pays out once', () => {
  const g = stage('mid'); const L = new LocalPack(g, 5); const c = L.crew;
  assert.equal(c.peers.size, 3); assert.equal(g.ext.pack, 3); assert.ok(P.validState(c.encode()));
  assert.ok(c.gift(2)); assert.ok(!c.gift(3)); L.step(0.1); assert.equal(g.s.n.gifts, 1);
  assert.ok(c.call()); L.step(0.1); L.step(0.1); assert.equal(g.a.mode, 'raid');
  for (let i = 0; i < 1600 && g.a.mode === 'raid'; i++) { if (i % 5 === 0) g.bark(); g.step(0.05); L.step(0.05); g.ev.length = 0; }
  assert.equal(g.s.n.raids, 1); assert.equal(g.a.mode, 'hunt'); L.sync(); assert.equal(g.s.n.raids, 1);
  // a late joiner is not paid for history
  const late = new Crew(stage('early'), { now: () => L.clock }); late.me = 1; late.apply(L.ref); assert.equal(late.g.s.n.raids, 0);
  c.detach(); assert.equal(g.ext.pack, 0);
});
test('looks and news encode cleanly', () => {
  const g = stage('late', { breed: 6 }); const l = unlook(lookOf(g)); assert.equal(l.breed, 6); assert.ok(l.set >= 0);
  for (let k = 1; k <= 5; k++) assert.ok(!newsText(k * 1000 + 999).includes('undefined'));
});
test('registry entry', () => {
  const r = barkingBestie((o, ...k) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length);
  assert.ok(r.boards['climb-v1']({ score: 50, stats: {} })); assert.ok(!r.boards['climb-v1']({ score: 50, stats: { a: 1 } })); assert.ok(!r.boards['climb-v1']({ score: 99999, stats: {} }));
  assert.equal(r.slots.auto[1]({}), false);
});
