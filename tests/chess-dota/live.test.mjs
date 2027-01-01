import test from 'node:test';
import assert from 'node:assert/strict';
import { Referee, REF } from '../../games/chess-dota/core/referee.js';
import { encodeCmd, decodeCmd, validPacket, packPose, OPT, makeView, apply, encode } from '../../games/chess-dota/core/wire.js';
import { NetSession } from '../../games/chess-dota/js/session.js';
import { Sim } from '../../games/chess-dota/core/sim.js';
import { HEROES } from '../../games/chess-dota/core/data.js';
import { liveCourt, privateCourt, chessDota, validRecord } from '../../services/realtime/chess-dota.mjs';
import { records, fold, score } from '../../games/chess-dota/js/records.js';

const pkt = (o = {}) => ({ r: 0, h: 0, o: 0, n: 0, p: packPose(10, 10, 0, 0, 0), c: [], ...o });

// A browser wired straight to a referee, with JSON in between.
function harness(n = 2, o = {}) {
  let now = 1000;
  const ref = new Referee({ seed: 5, now, seats: Array.from({ length: n }, (_, i) => i + 1), ...o });
  const clients = Array.from({ length: n }, (_, i) => {
    const c = { id: i + 1, sent: [] };
    c.s = new NetSession({ send: p => { assert.ok(validPacket(p), JSON.stringify(p)); assert.ok(JSON.stringify(p).length <= 256); c.sent.push(p); ref.input(c.id, JSON.parse(JSON.stringify(p)), now); return true; }, leave() {} }, c.id, o.picks?.[i] ?? i, o.opts?.[i] ?? OPT.coop);
    return c;
  });
  const run = ms => {
    for (let t = 0; t < ms; t += 50) {
      now += 50;
      for (const c of clients) { if (c.s.started) { c.s.update(0.025); c.s.update(0.025); } else c.s.flush(true); }
      if (ref.advance(now)) for (const c of clients) { c.s.receive(JSON.parse(JSON.stringify(ref.view))); if (c.s.me >= 0) c.s.started = true; }
    }
  };
  return { ref, clients, run, get now() { return now; } };
}

test('orders round-trip and malformed packets are refused', () => {
  for (const c of [{ t: 'attack', id: 42 }, { t: 'stop', hold: true }, { t: 'cast', i: 2, x: 10.5, z: 20.25 }, { t: 'leap', i: 3, j: 9 }, { t: 'use', i: 5 }, { t: 'recall' }, { t: 'buy', i: 7 }, { t: 'sell', i: 0 }, { t: 'learn', i: 1 }, { t: 'talent', i: 1 }, { t: 'auto', i: 1 }, { t: 'autobuy', i: 0 }, { t: 'ping', i: 3, x: 5, z: 6 }, { t: 'side' }]) assert.deepEqual(decodeCmd(encodeCmd(c)), c);
  for (const bad of [null, [], [99], [0], [0, -1], [2, 4, 0, 0], [2, 0, 1e6, 0], [5, 1], [6, 500], [0, 1.5], ['0', 1]]) assert.equal(decodeCmd(bad), null);
  assert.ok(validPacket(pkt()));
  for (const bad of [null, [], {}, pkt({ x: 1 }), pkt({ h: 6 }), pkt({ o: 16 }), pkt({ n: -1 }), pkt({ p: [0, 0, 0, 0] }), pkt({ p: [99999, 0, 0, 0, 0] }), pkt({ c: [[5]] }), pkt({ n: 9, c: Array(7).fill([5]) })]) assert.equal(validPacket(bad), false);
  const full = pkt({ r: 999999, h: 5, o: 15, n: 9999999, p: [780, 1060, 255, 9999999, 3], c: Array(6).fill([2, 3, 780, 1060]) });
  assert.ok(validPacket(full));
});

test('snapshots carry the state the interface needs', () => {
  const s = new Sim({ seed: 3 }); for (let i = 0; i < 400; i++) s.step();
  const v = apply(makeView(), JSON.parse(JSON.stringify(encode(s, null))));
  for (const u of s.units) { if (u.dead) continue; const o = v.byId.get(u.id); assert.ok(o, `unit ${u.id}`); assert.equal(o.k, u.k); assert.equal(o.team, u.team); assert.equal(o.type, u.type); assert.ok(Math.hypot(o.x - u.x, o.z - u.z) < 0.06); }
  assert.ok(JSON.stringify(encode(s, null)).length < 12000);
});

test('two players share a court, bots fill it, and movement is honoured', () => {
  const H = harness(2, { picks: [3, 3] }); H.run(500);
  const [a, b] = H.clients.map(c => c.s);
  assert.equal(a.self.type, 3); assert.equal(a.self.team, b.self.team); assert.notEqual(b.self.type, 3, 'no duplicate pieces on one side');
  assert.equal(a.view.heroes.filter(h => h.bot).length, 4);
  const z0 = a.pilot.z;
  a.send({ t: 'move', x: 19.5, z: 36 }); H.run(3000);
  assert.ok(a.pilot.z < z0 - 6);
  const seen = b.view.heroes[a.me];
  assert.ok(Math.hypot(seen.x - a.pilot.x, seen.z - a.pilot.z) < 1.2, 'the other player sees the walk');
  // gambit predicted locally and confirmed by the hub
  assert.equal(a.send({ t: 'gambit', x: a.pilot.x, z: a.pilot.z - 4 }), '');
  const target = { ...a.pilot.dash }; H.run(1200);
  assert.equal(a.pilot.dash, null);
  assert.ok(Math.hypot(H.ref.sim.heroes[a.me].x - target.tx, H.ref.sim.heroes[a.me].z - target.tz) < 0.3);
  assert.equal(a.self.charges, 1);
  assert.equal(a.send({ t: 'buy', i: 1 }), ''); assert.equal(a.send({ t: 'cast', i: 2, x: 0, z: 0 }), ''); H.run(400);
  assert.deepEqual(a.self.items, [1]); assert.ok(a.self.cds[2] > 5); assert.equal(a.queue.length, 0);
});

test('rivals are split, teleports are refused and knockback wins over prediction', () => {
  const H = harness(2, { opts: [OPT.versus, OPT.versus] }); H.run(500);
  const [a, b] = H.clients.map(c => c.s);
  assert.notEqual(a.self.team, b.self.team);
  const h = H.ref.sim.heroes[a.me], x0 = h.x, z0 = h.z;
  H.ref.input(1, pkt({ r: H.ref.serial, n: a.n, p: packPose(19.5, 26, 0, h.epoch, 1) }), H.now);
  for (let i = 0; i < 4; i++) H.ref.sim.step();
  assert.ok(Math.hypot(h.x - x0, h.z - z0) < 3, 'speed is bounded');
  H.run(2500);
  H.ref.sim.knock(h, h.x - 1, h.z, 1.5); H.run(800);
  assert.ok(Math.hypot(h.x - a.pilot.x, h.z - a.pilot.z) < 0.2);
  assert.equal(a.send({ t: 'side' }), ''); H.run(500);
  assert.equal(a.self.team, b.self.team);
});

test('late joiners take a bot seat, leavers hand it back, idle seats are minded', () => {
  const H = harness(1); H.run(500);
  H.ref.join(9, H.now); H.ref.input(9, pkt({ h: 4, o: OPT.versus }), H.now);
  const s9 = H.ref.seats.get(9), h9 = H.ref.hero(s9);
  assert.equal(h9.type, 4); assert.equal(h9.bot, false); assert.equal(h9.team, 1);
  H.ref.drop(9); assert.equal(h9.bot, true); assert.equal(h9.remote, null);
  const h = H.ref.sim.heroes[H.clients[0].s.me];
  H.ref.seats.get(1).heard -= REF.idleMs + 1; H.run(300);
  assert.ok(h.pilot); assert.ok(H.clients[0].s.self.pilot);
  H.clients[0].s.send({ t: 'move', x: 19, z: 40 }); H.run(400);
  assert.ok(!h.pilot && h.remote);
});

test('public courts roll into a new match; private ones finish', () => {
  const H = harness(2, { simOpts: { limit: 2 } }); H.run(3000);
  assert.ok(H.clients[0].s.view.winner >= 0 && H.clients[0].s.view.final);
  H.ref.endedAt -= REF.intermissionMs; H.run(500);
  assert.equal(H.clients[0].s.view.serial, 2); assert.equal(H.clients[0].s.view.winner, -1); assert.ok(H.clients[1].s.me >= 0);
  const P = harness(3, { loop: false, opts: [OPT.versus, 0, 0], simOpts: { limit: 1 } }); P.run(2500);
  assert.deepEqual(P.clients.map(c => c.s.self.team), [0, 1, 0]); assert.ok(P.ref.over);
});

test('hub wrappers survive odd input and cap concurrent matches', () => {
  let now = 5e6; const worlds = [];
  for (let i = 0; i < 8; i++) { const w = liveCourt.shared.initial(); liveCourt.shared.presence(w, [{ seatId: 1, online: true }], now); worlds.push(w); }
  assert.ok(worlds.some(w => w.down), 'capacity is bounded');
  const w = worlds.find(x => !x.down);
  liveCourt.shared.reduce(w, pkt(), null, { seatId: 1, now });
  for (let i = 0; i < 20; i++) liveCourt.shared.tick(w, now += 50);
  assert.ok(w.m && w.m.h.length === 6);
  liveCourt.shared.reduce(w, pkt({ r: 1, n: 3, c: [[0, 999999], [3, 0, 0], [4, 5]] }), null, { seatId: 1, now });
  liveCourt.shared.reduce(w, pkt({ r: 1, n: 1 }), null, { seatId: 77, now });
  assert.equal(w.down, 0);
  const m = privateCourt.match.initial(['a', 'b']); privateCourt.match.forfeit(m, 'b');
  assert.equal(privateCourt.match.view(m, 'a').me, 1);
  assert.ok(liveCourt.max <= 8 && HEROES.length === 5);
});

test('records and scores agree between browser and hub', () => {
  const r = fold(records.initial, { won: true, online: true, ranked: true, score: 5000, kills: 7, hero: 3 });
  assert.ok(validRecord(r) && records.valid(r)); assert.equal(r.mates, 8);
  for (const bad of [{ ...r, wins: 9 }, { ...r, mates: 32 }, { ...r, x: 1 }, { ...r, live: 2 }, null]) { assert.equal(validRecord(bad), false); assert.equal(records.valid(bad), false); }
  const s = score({ won: true, t: 400, h: { kills: 8, assists: 4, lh: 60, deaths: 2 }, st: [20000, 3000, 0, 4], level: 2, reason: 'mate' });
  assert.ok(chessDota().boards['mate-v1']({ score: s, stats: {} }));
});
