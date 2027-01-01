import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/cockroach-sim/js/tuning.js';
import * as hub from '../../games/cockroach-sim/js/hub.js';
import { validPacket, MAX_OP, OP, packOp, Colony, encode, applyOp } from '../../games/cockroach-sim/js/colony.js';
import { packet, receive, stepPeers, nickname } from '../../games/cockroach-sim/js/net.js';
import { Game } from '../../games/cockroach-sim/js/game.js';
import { Bot } from '../../games/cockroach-sim/js/bot.js';
import { noInput } from '../../games/cockroach-sim/js/roach.js';
import { groundAt } from '../../games/cockroach-sim/js/layout.js';
import { records } from '../../games/cockroach-sim/js/records.js';
import { cockroachSim } from '../../services/realtime/cockroach-sim.mjs';

// An in-memory stand-in for the room hub, driving real clients.
function room() {
  let now = 1000, seat = 0;
  const w = hub.initial(42), seats = [];
  const presence = () => hub.presence(w, seats.map(s => ({ seatId: s.id, online: s.online })), now);
  const view = () => JSON.parse(JSON.stringify({ shared: w, members: seats.map(s => ({ seatId: s.id, playerId: 'p' + s.id, name: 'Guest-ABC12' + s.id, online: s.online, seq: s.seq, state: s.state })) }));
  const cast = () => { const v = view(); for (const s of seats) if (s.online) receive(s.g, s.link, v, 'p' + s.id, now); };
  const R = {
    w, seats,
    join(o = {}) { const s = { id: ++seat, online: true, seq: 0, state: null, link: { n: 0 }, g: new Game({ seed: seat, god: true, ...o }), bot: new Bot(seat, { hero: true }) }; seats.push(s); presence(); cast(); R.send(s); return s; },
    leave(s) { seats.splice(seats.indexOf(s), 1); presence(); cast(); },
    away(s, on) { s.online = !on; if (on) s.g.detach(); presence(); cast(); },
    send(s) { if (s.g.stage !== s.g.colony.stage) return; const p = packet(s.g, s.link); assert.ok(validPacket(p, s.state), JSON.stringify(p)); assert.ok(JSON.stringify(p).length <= 256); hub.reduce(w, p, s.state, { seatId: s.id, now }); s.state = p; s.seq++; },
    run(sec, drive = () => noInput()) {
      for (let i = 0; i < sec * 10; i++) {
        for (let k = 0; k < 6; k++) for (const s of seats) { if (s.g.colony.phase === 'molt' && !s.g.chosen && s.auto) s.g.choose(0); s.g.step(1 / 60, drive(s) || noInput()); stepPeers(s.g, 1 / 60, now); }
        now += 100; for (const s of seats) if (s.online) R.send(s);
        hub.tick(w, now); hub.tick(w, now + 50); cast();
      }
    },
  };
  return R;
}
const put = (g, x, z, y) => { g.p.reset(x, y ?? groundAt(g.L, x, z, 6, 0), z, 0); g.sync(g.p); };
const auto = s => { s.auto = true; if (s.st !== s.g.stage) { s.st = s.g.stage; s.bot.reset(); } return s.bot.think(s.g, s.g.p, s.g.self, 1 / 60); };

test('packets are closed, bounded and fit the wire', () => {
  const ok = { g: 8, x: 0, y: 0, z: 0, a: 0, f: 0, s: 0, n: 0, o: [] };
  assert.ok(validPacket(ok));
  const worst = { g: 8e6, x: -2000, y: 2000, z: -2000, a: -3142, f: 511, s: 3999, n: 1e7, o: Array(T.maxOpsPerPacket).fill(MAX_OP) };
  assert.ok(validPacket(worst)); assert.ok(JSON.stringify(worst).length <= 256);
  for (const bad of [null, [], 'x', {}, { ...ok, extra: 1 }, { ...ok, x: 2001 }, { ...ok, y: -1 }, { ...ok, x: 0.5 }, { ...ok, f: 512 }, { ...ok, s: 4000 }, { ...ok, o: [1] }, { ...ok, n: 20, o: Array(9).fill(0) }, { ...ok, n: 1, o: [MAX_OP + 1] }, { ...ok, n: 1, o: 'a' }])
    assert.ok(!validPacket(bad), JSON.stringify(bad));
  assert.ok(!validPacket({ ...ok, n: 1 }, { n: 2 }));
});

test('registry contracts match the client', () => {
  const r = cockroachSim(), rec = r.slots.auto[1];
  for (const d of [records.initial, { ...records.initial, best: T.maxScore }, { ...records.initial, secrets: 16 }, { ...records.initial, more: 1 }, null]) assert.equal(rec(d), records.valid(d));
  for (const b of Object.values(r.boards)) { assert.ok(b({ score: 10, stats: {} })); assert.ok(!b({ score: -1, stats: {} })); assert.ok(!b({ score: 1, stats: { a: 1 } })); }
  assert.equal(r.liveModes['colony-v1'].shared.tick({}, 0), false);
});

test('a second roach forms a colony where the furthest one is', () => {
  const R = room(), a = R.join({ stage: 1 });
  a.g.colony.stock = 30; a.g.award(500); R.run(0.2);
  assert.ok(!a.g.coop);
  const b = R.join(); R.run(0.3);
  assert.ok(a.g.coop && b.g.coop); assert.equal(b.g.stage, 1);
  assert.ok(a.g.colony.stock > 0 && a.g.colony.goal > T.goalBase[1]);
  assert.equal(a.g.peers.size, 1); assert.notEqual(a.g.self.coat, b.g.self.coat);
  assert.ok(a.g.score >= 500);
  R.leave(b); assert.ok(!a.g.coop); assert.equal(a.g.stage, 1); assert.ok(a.g.score >= 500); assert.equal(a.g.bots.length, T.botCount); assert.ok(a.g.colony.stock > 0);
});

test('pickups predict locally, confirm on the hub and are contested once', () => {
  const R = room(), a = R.join(), b = R.join(); R.run(0.2);
  const k = a.g.colony.crumbs.findIndex(k => k.wait <= 0), s = a.g.L.spots[a.g.colony.crumbs[k].spot];
  put(a.g, s.x, s.z, s.y); put(b.g, s.x, s.z, s.y);
  a.g.step(1 / 60); b.g.step(1 / 60);
  assert.ok(a.g.self.carry > 0 && b.g.self.carry > 0, 'both predict');
  R.run(0.3);
  assert.equal(a.g.self.carry + b.g.self.carry, s.v, 'hub grants it once');
  const got = a.g.self.carry;
  put(a.g, a.g.L.nest.x, a.g.L.nest.z); R.run(0.4);
  assert.equal(b.g.colony.stock, got);
});

test('shared hauling and rescue', () => {
  const R = room(), a = R.join(), b = R.join({ god: false }); R.run(0.2);
  const f = a.g.colony.feasts[2];
  put(a.g, f.x + 3, f.z); put(b.g, f.x - 3, f.z); R.run(0.2);
  a.g.step(1 / 60, { ...noInput(), act: true }); b.g.step(1 / 60, { ...noInput(), act: true }); R.run(0.3);
  assert.equal(a.g.colony.feasts[2].haulers.length, 2);
  assert.equal(a.g.colony.haulMul(a.g.colony.feasts[2]), T.haulPairMul);
  b.g.hurt(b.g.p, 9, 'toad', null, true); R.run(0.3);
  assert.ok([...a.g.peers.values()][0].down);
  put(a.g, b.g.p.x + 2, b.g.p.z); R.run(1.6);
  assert.ok(!b.g.p.down); assert.equal(a.g.stats.revives, 1);
});

test('a fallen roach re-hatches in a live colony', () => {
  const R = room(), a = R.join(), b = R.join({ god: false }); R.run(0.2);
  put(b.g, 60, -60); b.g.p.grit = 0; b.g.hurt(b.g.p, 9, 'toad', null, true);
  R.run(T.downedSec + 0.5); assert.ok(b.g.p.out && !b.g.over);
  R.run(T.rebornSec + 0.5); assert.ok(!b.g.p.out && b.g.p.shell > 0);
  assert.ok(a.g.coop);
});

test('dropping out and resuming keeps the hub score', () => {
  const R = room(), a = R.join(), b = R.join(); R.run(0.2);
  b.g.award(200); R.run(0.3); assert.equal(b.g.self.score, 200);
  R.away(b, true); R.run(0.3); assert.equal(a.g.peers.size, 0); assert.ok(a.g.coop);
  R.away(b, false); R.run(0.3); assert.ok(b.g.coop); assert.equal(b.g.self.score, 200); assert.equal(b.g.score, 200);
});

test('style points are rate limited and stale packets ignored', () => {
  const c = new Colony({ live: true }), m = c.add(1); m.budget = 100;
  for (let i = 0; i < 10; i++) applyOp(c, 1, packOp(OP.award, 255));
  assert.equal(m.score, 100);
  applyOp(c, 1, packOp(OP.take, 255)); applyOp(c, 1, packOp(OP.grab, 200));
  const w = hub.initial(1); hub.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], 0);
  const s = c.L.spots[w.c[0]];
  hub.reduce(w, { g: w.g * 8 + 1, x: s.x * 10, y: 0, z: s.z * 10, a: 0, f: 0, s: 0, n: 1, o: [packOp(OP.take, 0)] }, null, { seatId: 1 });
  assert.equal(w.m[0][2], 0);
});

test('two autopilots migrate together through every habitat', () => {
  const R = room(), a = R.join(), b = R.join();
  let max = 0;
  for (let i = 0; i < 900 && !a.g.over; i++) { R.run(1, auto); max = Math.max(max, JSON.stringify(R.w).length); }
  assert.ok(a.g.won, `stuck in ${a.g.stage} ${a.g.colony.phase}`); assert.ok(b.g.won);
  assert.ok(a.g.stats.cleared >= 3);
  assert.ok(max < 6000, `snapshot ${max} bytes`);
});

test('a full colony stays small on the wire', () => {
  const c = new Colony({ live: true, stage: 2 });
  for (let i = 1; i <= 6; i++) { c.add(i); c.pose(i, i * 10 - 30, 0, 20, 0); }
  c.enter(2); for (let i = 1; i <= 6; i++) c.pose(i, i * 10 - 30, 0, 20, 0);
  for (let i = 0; i < 2000; i++) c.step(0.05);
  assert.ok(JSON.stringify(encode(c)).length < 6000);
});

test('guest names become friendly nicknames', () => {
  assert.match(nickname('Guest-1A2B3C'), /^[A-Z][a-z]+ \d\d$/); assert.equal(nickname(''), 'Nestmate');
});
