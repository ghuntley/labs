import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { T } from '../../games/time-pilot/js/tuning.js';
import { World } from '../../games/time-pilot/js/world.js';
import { Game } from '../../games/time-pilot/js/game.js';
import { Bot } from '../../games/time-pilot/js/bot.js';
import { Mirror } from '../../games/time-pilot/js/mirror.js';
import { MODE, OP, MAX_OP, LIMIT, packOp, unpackOp, packProgress } from '../../games/time-pilot/js/squad.js';
import { records } from '../../games/time-pilot/js/records.js';

globalThis.addEventListener ??= () => {};
globalThis.document ??= { hidden: false };
const { Link, packet, stepPeers, callsign } = await import('../../games/time-pilot/js/net.js');

const rules = registry.get('time-pilot');
const room = rules.liveModes[MODE];
const base = { g: 0, x: 0, y: 0, a: 0, f: 1, s: 0, n: 0, o: [] };

// An in-memory hub driving real clients.
function hub(n) {
  let now = 1000;
  const w = room.shared.initial(42), seats = [], cl = [];
  const view = () => JSON.parse(JSON.stringify({ shared: w, members: cl.map(c => ({ seatId: c.id, playerId: 'p' + c.id, name: 'Guest-ABCDE' + c.id, online: c.online, seq: c.seq, state: c.prev })) }));
  const sync = () => { room.shared.presence(w, seats.map(s => ({ seatId: s.id, online: s.online })), now); const v = view(); for (const c of cl) if (c.online) c.link.receive(v); };
  const h = {
    w, cl,
    join(game = new Game({ seed: cl.length + 1, god: true })) {
      const id = seats.length + 1 + (h.gone || 0);
      const c = { id, online: true, seq: 0, prev: null, game, bot: new Bot(id), link: new Link({ playerId: 'p' + id, onStatus() {} }) };
      c.link.game = game; seats.push(c); cl.push(c); sync(); return c;
    },
    leave(c) { h.gone = (h.gone || 0) + 1; seats.splice(seats.indexOf(c), 1); cl.splice(cl.indexOf(c), 1); sync(); },
    send(c) {
      const p = packet(c.game, c.link);
      assert.ok(room.validate(p, c.prev), JSON.stringify(p));
      assert.ok(Buffer.byteLength(JSON.stringify(p)) <= 256);
      room.shared.reduce(w, p, c.prev, { seatId: c.id, now }); c.prev = p; c.seq++;
    },
    advance(sec, each) {
      for (let i = 0; i < sec * 60; i++) {
        now += 1000 / 60;
        for (const c of cl) { c.game.step(1 / 60, c.idle ? { aim: null, turn: 0, fire: false } : c.bot.think(c.game, 1 / 60)); stepPeers(c.game, 1 / 60, now); each?.(c); c.game.fx.length = 0; }
        if (i % 3 === 0) room.shared.tick(w, now);
        if (i % 6 === 0) { for (const c of cl) h.send(c); const v = view(); h.bytes = Math.max(h.bytes || 0, JSON.stringify(v.shared).length); for (const c of cl) c.link.receive(v); }
      }
    },
    sync,
  };
  for (let i = 0; i < n; i++) h.join();
  return h;
}

test('packets are closed, bounded and fit the 256-byte budget', () => {
  const max = { g: 1e6, x: -LIMIT, y: -LIMIT, a: -3142, f: 63, s: T.maxScore, n: LIMIT, o: Array(T.maxOpsPerPacket).fill(packOp(OP.up, 9999, 31)) };
  assert.ok(room.validate(max, null));
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  for (const k in base) { const { [k]: _, ...rest } = base; assert.equal(room.validate(rest, null), false); }
  for (const bad of [null, [], { ...base, hp: 1 }, { ...base, x: 1.5 }, { ...base, x: LIMIT + 1 }, { ...base, f: 64 }, { ...base, a: 4000 },
    { ...base, o: 'x' }, { ...base, n: 20, o: Array(9).fill(packOp(0, 1)) }, { ...base, n: 1, o: [MAX_OP] }, { ...base, n: 1, o: [5] }, { ...base, n: 0, o: [packOp(0, 1)] }])
    assert.equal(room.validate(bad, null), false, JSON.stringify(bad));
  assert.equal(room.validate({ ...base, n: 2 }, { ...base, n: 3 }), false);
  assert.deepEqual(unpackOp(packOp(OP.rescue, 1234, 7)), { type: OP.rescue, id: 1234, amt: 7 });
});

test('boards and the save slot match the client', () => {
  for (const b of ['solo-v1', 'squadron-v1']) {
    assert.ok(rules.boards[b]({ score: 12300, stats: {} }));
    for (const s of [-100, 150, 1.5, T.maxScore + 100]) assert.ok(!rules.boards[b]({ score: s, stats: {} }));
    assert.ok(!rules.boards[b]({ score: 100, stats: { a: 1 } }));
  }
  for (const d of [records.initial, { best: 100, squad: 200, era: 4, rescues: 9 }, { ...records.initial, era: 5 }, { ...records.initial, z: 0 }, null, []])
    assert.equal(rules.slots.auto[1](d), records.valid(d));
});

test('a lone pilot flies locally; a second starts a shared sky where the first was', () => {
  const h = hub(0);
  const a = h.join(new Game({ seed: 1, stage: 2, god: true }));
  a.game.world.kills = a.game.world.quota / 2;
  h.advance(0.5);
  assert.equal(h.w.on, 0); assert.ok(!a.game.coop);
  const b = h.join();
  assert.equal(h.w.on, 1); assert.equal(h.w.st, 2);
  assert.ok(Math.abs(h.w.k / h.w.q - 0.5) < 0.05);
  assert.ok(a.game.coop && b.game.coop);
  h.advance(1);
  assert.equal(a.game.peers.size, 1);
  assert.notEqual(a.game.world.pilots.get(a.id).coat, b.game.world.pilots.get(b.id).coat);
});

test('squadron kills, score and progress converge; leaving returns to local flight', () => {
  const h = hub(3);
  h.advance(40);
  const total = h.cl.reduce((s, c) => s + c.game.stats.kills, 0);
  assert.ok(total > 20, `kills ${total}`);
  for (const c of h.cl) { assert.ok(c.game.score > 0); assert.ok(Math.hypot(c.game.p.x - h.w.ax, c.game.p.y - h.w.ay) < T.tetherHardRadius + 150); }
  assert.ok(h.bytes < 8000, `snapshot ${h.bytes}`);
  const [a, b, c] = h.cl, score = a.game.score, stage = h.w.st;
  h.leave(c); h.leave(b);
  assert.equal(h.w.on, 0); assert.deepEqual(Object.keys(h.w).sort(), ['crew', 'g', 'on']);
  assert.ok(!a.game.coop); assert.equal(a.game.peers.size, 0);
  h.advance(1);
  assert.ok(a.game.score >= score && a.game.world.stage >= stage);
});

test('replayed and stale ops never count twice, and damage is rate limited', () => {
  // A pilot waiting at the mothership brings the squadron straight there.
  const v = room.shared.initial(1), two = [{ seatId: 1, online: true }, { seatId: 2, online: true }];
  room.shared.presence(v, two.slice(0, 1), 0);
  const lead = { ...base, s: packProgress(0, 1) };
  room.shared.reduce(v, lead, null, { seatId: 1, now: 0 });
  room.shared.presence(v, two, 0);
  for (let t = 50; t < 4000; t += 50) room.shared.tick(v, t);
  assert.ok(v.b);
  const hp = v.b[3];
  const p1 = { ...base, g: v.g, n: 1, o: [packOp(OP.boss, 0, 5)] };
  room.shared.reduce(v, p1, lead, { seatId: 1, now: 4000 });
  room.shared.reduce(v, p1, p1, { seatId: 1, now: 4000 });
  assert.equal(v.b[3], hp - 5);
  const stale = { ...p1, g: v.g + 1, n: 2 };
  room.shared.reduce(v, stale, p1, { seatId: 1, now: 4000 });
  assert.equal(v.b[3], hp - 5);
  const flood = { ...base, g: v.g, n: 8, o: Array(8).fill(packOp(OP.boss, 0, 31)) };
  room.shared.reduce(v, flood, null, { seatId: 2, now: 4000 });
  assert.ok(v.b[3] >= hp - 5 - 60);
});

test('catching a downed wingman revives them; simultaneous rescues pay once', () => {
  const w = new World({ seed: 2, coop: true });
  w.addPilot(1, 0, 0); w.addPilot(2, 50, 0); w.addPilot(3, 90, 0);
  const c = w.spawnChute(0, 10, 10);
  assert.ok(w.rescue(1, c.id)); assert.ok(!w.rescue(2, c.id));
  w.down(2, true);
  const chute = w.chutes.find(c => c.owner === 2);
  assert.ok(!w.rescue(2, chute.id), 'cannot save yourself');
  assert.ok(w.rescue(3, chute.id));
  assert.equal(w.pilots.get(2).saves, 1); assert.equal(w.pilots.get(3).score, T.ptsWingSave);
  w.up(2); w.down(2, true);
  assert.ok(!w.chutes.some(c => c.owner === 2), 'one revival per era');
  w.setPhase('warp'); w.phaseT = T.warpSec; w.step(0.01);
  assert.equal(w.pilots.get(2).saves, 2, 'everyone returns at the next warp');
});

test('over the wire: bail out, get saved, and end together when all are down', () => {
  const h = hub(2), [a, b] = h.cl;
  h.advance(1);
  a.idle = b.idle = true;
  b.game.damage('bullet', b.game.p);
  h.advance(0.5);
  const chute = a.game.world.chutes.find(c => c.owner === b.id);
  assert.ok(chute);
  Object.assign(a.game.p, { x: chute.x, y: chute.y });
  h.advance(0.6);
  assert.ok(b.game.p.alive); assert.equal(a.game.stats.saves, 1); assert.ok(b.game.p.over > 0);
  for (const c of h.cl) { c.game.lives = 1; c.game.damage('bullet', c.game.p); }
  h.advance(T.gameOverDelaySec + 1);
  assert.ok(a.game.over && b.game.over);
});

test('a reconnect keeps the ledger and does not replay old events', () => {
  const h = hub(2), [a, b] = h.cl;
  h.advance(15);
  const earned = h.w.crew.find(c => c[0] === b.id)[2];
  b.online = false; b.link.drop(); h.sync();
  assert.ok(!b.game.coop && a.game.coop);
  const before = b.game.score;
  b.online = true; h.sync();
  assert.ok(b.game.coop);
  assert.equal(h.w.crew.find(c => c[0] === b.id)[2], earned);
  b.idle = true; h.advance(0.3);
  assert.ok(b.game.score >= before);
  const m = new Mirror(JSON.parse(JSON.stringify(h.w)), a.id);
  assert.equal(m.events.length, 0);
});

test('callsigns are stable and short', () => {
  assert.equal(callsign('Guest-12AB34CD'), callsign('Guest-12AB34CD'));
  assert.match(callsign('Guest-12AB34CD'), /^[A-Z][a-z]+ \d\d$/);
});
