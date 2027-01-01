import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../games/chrono-fantasy/js/coop.js';
import * as B from '../../games/chrono-fantasy/js/battle.js';
import { FIGHT, SK } from '../../games/chrono-fantasy/js/data.js';

const { OP } = C;
function world(n = 2) {
  const w = C.createWorld(7); let now = 1000; const seats = [];
  const join = (hero = seats.length, lv = 8, flags = 0) => {
    const id = seats.length + 1, p = { id, n: 0, st: { p: [2, 400, 400, 0, 0, hero, lv, 0], k: [1, 0, 0, 2, ((hero + 1) % 5) + 1, ((hero + 2) % 5) + 1, flags], c: [0, 0, 0, 0, 0, 0] }, on: true };
    p.send = (op = 0, a = 0, b = 0, c = 0, d = 0) => { const prev = p.sent; const st = { ...p.st, c: [++p.n, op, a, b, c, d] }; assert.ok(C.validState(st, prev)); C.reduce(w, st, prev, { seatId: id, now }); p.st = p.sent = st; return w.seats[id]; };
    seats.push(p); sync(); p.send(); return p;
  };
  const sync = () => C.presence(w, seats.filter(s => !s.gone).map(s => ({ seatId: s.id, online: s.on })), now);
  const tick = sec => { for (let t = 0; t < sec * 10; t++) { now += 100; C.tick(w, now); } };
  const ps = Array.from({ length: n }, (_, i) => join(i, 8 - i * 2));
  return { w, ps, join, tick, sync };
}
const link = (a, b) => { a.send(OP.ask, b.id); b.send(OP.accept, a.id, 1); };

test('wire format is small, closed and forward-only', () => {
  const max = { p: [15, 2047, 2047, 3, 1, 4, 20, 2], k: [6, 10, 4095, 5, 5, 5, 7], c: [1e8, 8, 1e8, 1e8, 1e8, 1e8] };
  assert.ok(C.validState(max)); assert.ok(JSON.stringify(max).length <= 256);
  assert.equal(C.validState({ ...max, x: 1 }), false);
  assert.equal(C.validState({ ...max, p: [0, 0, 0, 0, 0, 9, 1, 0] }), false);
  assert.equal(C.validState({ ...max, c: [5, 1, 0, 0, 0, 0] }, max), false);
  assert.equal(C.validState({ ...max, c: [1e8, 7, 0, 0, 0, 0] }, max), false);
  assert.ok(C.validEvent({ n: 2, e: 1 }, { n: 1, e: 0 })); assert.equal(C.validEvent({ n: 1, e: 1 }, { n: 1 }), false); assert.equal(C.validEvent({ n: 1, e: 99 }), false);
});

test('linking needs consent and caps at three', () => {
  const { w, ps: [a, b, c, d] } = world(4);
  b.send(OP.accept, a.id, 1); assert.equal(w.seats[1].g, 0);
  a.send(OP.ask, b.id); assert.equal(w.seats[1].g, 0); assert.equal(w.asks.length, 1);
  b.send(OP.accept, a.id, 1); assert.ok(w.seats[1].g && w.seats[1].g === w.seats[2].g);
  link(c, a); link(d, a); assert.equal(w.seats[4].g, 0);
  b.send(OP.unlink); assert.equal(w.seats[2].g, 0); assert.ok(w.seats[1].g && w.seats[1].g === w.seats[3].g);
  a.send(OP.unlink); assert.equal(w.seats[3].g, 0);
});

test('a linked fight runs on the hub with per-player control', () => {
  const { w, ps: [a, b], tick } = world();
  assert.equal(a.send(OP.fight, FIGHT.b4.i).f, 0, 'alone: fight locally');
  link(b, a);
  const id = a.send(OP.fight, FIGHT.b4.i).f; assert.ok(id); assert.equal(w.seats[2].f, id);
  const sim = w._.sims.get(id).b, mine = sim.units.find(u => u.owner === 2);
  assert.equal(mine.lv, 8, 'guests fight at the host level');
  tick(6); sim.q = []; sim.busy = 0; sim.units.forEach(u => { if (!u.side) u.atb = 100; });
  a.send(OP.cmd, mine.id << 4, 0, 3, id); assert.equal(sim.q.length, 0, 'cannot order an ally’s hero');
  b.send(OP.cmd, mine.id << 4, SK.d_lt.i, 3, id); assert.equal(sim.q.length, 1);
  tick(3); assert.equal(sim.stats.reso, 1);
  const view = C.unpack(JSON.parse(JSON.stringify(w.fights[0].b)));
  assert.equal(view.units[3].hp, sim.units[3].hp); assert.ok(JSON.stringify(w).length < 6000);
  assert.ok(B.combosFor(view, view.units[0]).length);
  b.send(OP.quit, id); assert.equal(mine.owner, 0); assert.equal(mine.auto, 1);
  a.send(OP.cmd, 0 << 4 | B.K.auto, 1, 0, id); tick(150);
  assert.equal(w.fights.length, 0); assert.equal(w.seats[1].f, 0);
});

test('busy allies are not dragged in, but can drop in later', () => {
  const { w, ps: [a, b, c], tick } = world(3);
  link(b, a); link(c, a);
  c.st = { ...c.st, p: c.st.p.with(7, C.BUSY.busy) }; c.send();
  const id = a.send(OP.fight, FIGHT.b5.i).f; assert.equal(w.seats[3].f, 0);
  tick(2); assert.equal(c.send(OP.join, id).f, id);
});

test('disconnects hand heroes to autopilot and leaving cleans up', () => {
  const { w, ps: [a, b], sync } = world();
  link(b, a); const id = a.send(OP.fight, FIGHT.b5.i).f, sim = w._.sims.get(id).b, u = sim.units.find(u => u.owner === 2);
  b.on = false; sync(); assert.equal(u.auto, 1); b.on = true; sync(); assert.equal(u.auto, 0);
  b.gone = true; sync(); a.gone = true; sync();
  assert.equal(w._.sims.size, 0); assert.deepEqual(w.seats, {});
});

test('raiders share one Echo and all win together', () => {
  const { w, ps, join, tick } = world(3); const d = join(3, 12);
  for (const p of [...ps, d]) p.send(OP.raid);
  assert.equal(w.fights.length, 2); assert.equal(w.seats[1].f, w.seats[3].f); assert.notEqual(w.seats[4].f, w.seats[1].f);
  for (const p of [...ps, d]) { const f = w.seats[p.id].f, u = w._.sims.get(f).b.units.find(u => u.owner === p.id); p.send(OP.cmd, (u.id << 4) | B.K.auto, 1, 0, f); }
  tick(15); assert.ok(w.raid.hp < w.raid.max); assert.ok(Object.keys(w.raid.hits).length >= 3);
  w.raid.hp = 50; tick(12);
  assert.equal(w.raid.won, 1);
  assert.ok(w.fights.every(f => f.b.o === 1 || f.b.o === 2));
  tick(30); assert.equal(w.raid.hp, w.raid.max); assert.equal(w.raid.n, 2);
  const sc = C.raidScore({ t: 60, stats: { combos: 3, reso: 1, perfects: 2, breaks: 1, kos: 0 } }, 0.5); assert.ok(sc > 0 && sc <= 100000);
});

test('a party can start its next fight straight after winning', () => {
  const { w, ps: [a, b], tick } = world();
  link(b, a);
  const id = a.send(OP.fight, FIGHT.v1.i).f;
  w._.sims.get(id).b.over = 1; tick(0.5);
  const next = a.send(OP.raid).f;
  assert.ok(next && next !== id); assert.equal(w.seats[2].f, next);
  assert.ok(w.fights.some(f => f.id === id && f.b.o === 1), 'the result stays readable');
  const raid = w._.sims.get(next).b;
  assert.ok(raid.lv >= C.RAID.minLv && raid.units.every(u => u.side || u.aeon >= 0), 'raiders get a fair kit');
});
