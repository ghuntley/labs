import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../games/medieval-battlebit/core/wire.js';
import { Sim, OP, AT, DEAD, ALIVE, DOWN } from '../../games/medieval-battlebit/core/sim.js';
import { T } from '../../games/medieval-battlebit/core/tuning.js';
import { WID, WEAPONS } from '../../games/medieval-battlebit/core/data.js';
import { ground } from '../../games/medieval-battlebit/core/map.js';
import { Game } from '../../games/medieval-battlebit/js/game.js';
import { Pilot } from '../../games/medieval-battlebit/js/pilot.js';
import { blankInput } from '../../games/medieval-battlebit/js/player.js';
import { medievalBattlebit } from '../../services/realtime/medieval-battlebit.mjs';
import { loopHub, seatClient, run } from './loop.mjs';

const pose = o => W.encodePose({ life: 1, x: 10, y: 5, z: -3, yaw: 1, pitch: 0.2, flags: 0, act: 0, actN: 0, side: 0, ...o });
const pkt = (o = {}) => ({ r: 1, p: pose(), n: 0, q: [], ...o });

test('packets are validated strictly', () => {
  assert.ok(W.validPacket(pkt()));
  const ops = [W.encodeOp(OP.SPAWN, 2, 9), W.encodeOp(OP.HIT, 50, 3, WID.sword, 9999, 1), W.encodeOp(OP.VHIT, 3, 0, WID.hammer, 60), W.encodeOp(OP.BLAST, 999, -99, WID.keg, 20),
    W.encodeOp(OP.SMASH, 10, 0, WID.hammer), W.encodeOp(OP.GADGET, 1, 2, 0, 3, -2), W.encodeOp(OP.REVIVE, 4, 1), W.encodeOp(OP.ENTER, 2), W.encodeOp(OP.EXIT), W.encodeOp(OP.GIVEUP),
    W.encodeOp(OP.ORDER, 3), W.encodeOp(OP.BARRAGE, 5, 6), W.encodeOp(OP.BANDAGE), W.encodeOp(OP.REPAIR, 1), W.encodeOp(OP.SPOT, 7), W.encodeOp(OP.SIDE, 1)];
  assert.equal(ops.length, Object.keys(OP).length);
  for (const o of ops) assert.ok(W.validOp(o), JSON.stringify(o));
  for (const bad of [null, [], {}, pkt({ x: 1 }), pkt({ r: -1 }), pkt({ p: [1] }), pkt({ n: 0, q: [ops[0]] }), pkt({ n: 9, q: Array(9).fill(ops[8]) }), pkt({ n: 1, q: [[99]] }),
    pkt({ n: 1, q: [[OP.HIT, 500, 0, 0, 10, 0]] }), pkt({ n: 1, q: [[OP.HIT, 5, 0, 0, 1e6, 0]] }), pkt({ n: 1, q: [[OP.SPAWN, 9, 0]] }), pkt({ n: 1, q: [[OP.EXIT, 1]] }), pkt({ p: pose().fill(1.5, 1, 2) })])
    assert.equal(W.validPacket(bad), false, JSON.stringify(bad));
  assert.equal(W.validPacket(pkt({ n: 2 }), pkt({ n: 3 })), false);
  const e = { n: 1, e: W.encodeShot({ w: 2, x: 0, y: 5, z: 0, vx: 900, vy: 0, vz: 0 }) };
  assert.ok(W.validEvent(e)); assert.ok(!W.validEvent(e, e)); assert.ok(!W.validEvent({ n: 2, e: [99, 0, 0, 0, 0, 0, 0] }));
});

test('snapshots round-trip soldiers, events and rubble', () => {
  const s = new Sim({ seed: 3 }); for (let i = 0; i < 400; i++) s.step(0.05);
  s.world.damage(s.world.map.pieces.find(p => isFinite(p.hp)).id, 1e6);
  const w = W.encodeWorld(s), str = JSON.stringify(w); assert.ok(str.length < 4000, `${str.length} bytes`);
  for (const m of s.men) { const o = W.decodeMan(w.m, m.i, {}); assert.ok(Math.abs(o.x - m.x) < 0.06 && Math.abs(o.z - m.z) < 0.06); assert.deepEqual([o.st, o.cls, o.life, o.veh, o.act, o.actN], [m.st, m.cls, m.life, m.veh, m.act, m.actN]); }
  const dead = new Uint8Array(s.world.dead.length); assert.ok(W.decodeDead(w.d, dead)); assert.deepEqual(dead, s.world.dead);
  const e = W.unpackEvent(W.packEvent({ n: 4, type: 'kill', s: 1, by: 2, w: 3, f: 1, kx: 0.5, kz: -1 }));
  assert.deepEqual(e, { type: 'kill', n: 4, s: 1, by: 2, w: 3, f: 1, kx: 0.5, kz: -1 });
});

test('the hub applies each command once and ignores stale lives', () => {
  const w = W.initial(5, { maxLive: 99 }); W.presence(w, [{ seatId: 1, online: true }], 1000);
  const sim = W.hostOf(w).sim, ctx = { seatId: 1, now: 1000 };
  W.reduce(w, pkt({ n: 1, q: [[OP.SPAWN, 0, AT.base]] }), null, ctx);
  const me = sim.bySeat(1); assert.equal(me.st, ALIVE);
  const at = o => pose({ life: me.life, x: me.x, y: me.y, z: me.z, ...o });
  const x = me.x; W.reduce(w, pkt({ n: 1, p: at({ life: (me.life + 1) & 63, x: x + 5 }) }), null, ctx); assert.equal(me.x, x);
  W.reduce(w, pkt({ n: 1, p: at({ x: x + 2 }) }), null, ctx); assert.ok(Math.abs(me.x - x - 2) < 0.1);
  sim.clock += 0.1; W.reduce(w, pkt({ n: 1, p: at({ x: x + 200 }) }), null, ctx); assert.ok(Math.abs(me.x - x - 2) < 0.1, 'no teleporting');
  me.hp = 10; const b = pkt({ n: 2, q: [[OP.BANDAGE]], p: at() });
  W.reduce(w, b, null, ctx); W.reduce(w, b, b, ctx); assert.equal(me.bandages, T.bandages - 1);
  W.reduce(w, pkt({ r: 9, n: 3, q: [[OP.BANDAGE]], p: at() }), null, ctx); assert.equal(me.bandages, T.bandages - 1);
  W.presence(w, [{ seatId: 1, online: false }], 1100); assert.equal(me.st, DEAD);
  W.presence(w, [], 1200);
});

test('the hub caps concurrent battles and survives a fault', () => {
  const a = W.initial(1, { maxLive: 99 }), b = W.initial(2, { maxLive: 1 });
  W.presence(a, [{ seatId: 1, online: true }], 1e6); W.presence(b, [{ seatId: 1, online: true }], 1e6);
  assert.equal(a.on, 1); assert.equal(b.on, 0); assert.equal(b.full, 1);
  W.presence(a, [], 1e6); assert.ok(W.tick(b, 1e6 + 4000)); assert.equal(b.on, 1);
  const rules = medievalBattlebit(() => true, () => true).liveModes[W.MODE];
  W.hostOf(b).sim.step = () => { throw new Error('boom'); };
  assert.equal(rules.shared.tick(b, 1e6 + 4100), true); assert.equal(b.on, 1); assert.equal(b.r, 2);
  W.presence(b, [], 1e6 + 4200);
});

// Put two players face to face on open ground with nobody else about.
function faceOff(hub, a, b, gap = 2.5) {
  const sim = hub.sim();
  for (const s of sim.men) if (!s.seat) { if (s.veh >= 0) sim.leaveVehicle(s); s.st = DEAD; s.respawnT = 1e9; }
  [[a, -100, -Math.PI / 2], [b, -100 + gap, Math.PI / 2]].forEach(([c, x, yaw]) => {
    const m = sim.bySeat(c.link.seat); Object.assign(m, { x, z: -4, y: ground(x, -4), shieldT: 0 });
    Object.assign(c.game.p, { x, z: -4, y: ground(x, -4), yaw, pitch: 0 });
  });
  sim.rehash(); run(hub, [a, b], 0.5);
  return [sim.bySeat(a.link.seat), sim.bySeat(b.link.seat)];
}
const once = (name, o = {}) => { let done = false; return () => { const i = { ...blankInput(), ...o }; if (!done) { i.pressed.add(name); done = true; } return i; }; };

test('rivals fight each other through the hub', async () => {
  const hub = loopHub(), seen = [];
  const a = await seatClient(hub, 'a', new Game({ seed: 1, cls: 0 }), 0, { peer: (n, on) => seen.push([n, on]) });
  run(hub, [a], 1); assert.ok(a.game.live); assert.equal(a.game.p.st, ALIVE);
  const b = await seatClient(hub, 'b', new Game({ seed: 2, cls: 1 }), 1);
  run(hub, [a, b], 1);
  assert.notEqual(a.game.me.team, b.game.me.team); assert.deepEqual(seen, [['Guest-b', true]]);
  assert.equal(a.game.world.men[b.game.me.i].name, 'Guest-b');
  const [ma, mb] = faceOff(hub, a, b);
  a.input = once('fire'); run(hub, [a, b], 0.6);
  assert.ok(mb.hp < mb.maxHp); assert.equal(Math.ceil(b.game.me.hp), Math.ceil(mb.hp));
  assert.ok(b.events.some(e => e.type === 'hurt' && e.by === ma.i));
  b.input = once('fire'); run(hub, [a, b], 0.6);
  assert.ok(a.events.some(e => e.type === 'shot' && e.peer)); assert.ok(ma.hp < ma.maxHp);
  mb.hp = 5; a.input = once('fire'); run(hub, [a, b], 0.8);
  assert.equal(b.game.p.st, DOWN); assert.equal(a.game.totals().k, 1); assert.ok(a.game.totals().score >= 100);
  b.input = () => ({ ...blankInput(), jump: true }); run(hub, [a, b], 1.5); b.input = null;
  assert.equal(b.game.p.st, DEAD); run(hub, [a, b], 1.5);
  b.game.deploy(2, AT.base); run(hub, [a, b], 0.6); assert.equal(b.game.p.st, ALIVE); assert.equal(b.game.p.cls, 2);
  // destruction reaches everyone
  const wall = hub.sim().world.map.pieces.find(p => isFinite(p.hp) && p.hp <= 150 && Math.hypot(p.cx - mb.x, p.cz - mb.z) < 150);
  b.game.world.cmd(b.game.me, OP.BLAST, wall.cx, wall.cy, WID.bombard, wall.cz); run(hub, [a, b], 0.5);
  assert.equal(a.game.world.world.dead[wall.id], 1);
  b.link.leave(); run(hub, [a], 0.3); assert.deepEqual(seen[1], ['Guest-b', false]); assert.ok(!b.game.live);
  a.link.leave(); W.presence(hub.w, [], hub.now);
});

test('allies share a squad, orders, revives and engines', async () => {
  const hub = loopHub();
  const a = await seatClient(hub, 'a', new Game({ seed: 1, cls: 1 })), b = await seatClient(hub, 'b', new Game({ seed: 2, cls: 3 }));
  run(hub, [a, b], 1);
  assert.equal(a.game.me.squad, b.game.me.squad);
  const [ma, mb] = faceOff(hub, a, b, 2), sim = hub.sim();
  b.game.world.cmd(b.game.me, OP.ORDER, 3); run(hub, [a, b], 0.4); assert.equal(a.game.squad.order, 3);
  b.input = once('gadget'); run(hub, [a, b], 0.5); assert.equal(a.game.world.gads.length, 1); assert.equal(a.game.world.world.extra.length, 1);
  mb.hp = 5; sim.hurt(mb, 100, sim.men[60], WID.sword); run(hub, [a, b], 0.4);
  assert.equal(a.game.p.ctx?.kind, 'revive');
  a.input = once('use', { use: true }); run(hub, [a, b], T.surgeonReviveS + 0.6); a.input = null;
  assert.equal(b.game.p.st, ALIVE); assert.equal(ma.rev, 1);
  // drive an engine while the other watches
  const v = sim.vehs[3]; Object.assign(v, { x: ma.x + 4, z: ma.z, y: ground(ma.x + 4, ma.z), yaw: -Math.PI / 2 });
  a.game.world.cmd(a.game.me, OP.ENTER, 3); run(hub, [a, b], 0.5); assert.equal(a.game.p.veh, 3);
  const x0 = v.x; a.input = () => ({ ...blankInput(), mz: 1 }); run(hub, [a, b], 2); a.input = null; run(hub, [a, b], 1);
  assert.ok(v.x > x0 + 4); assert.ok(Math.abs(b.game.world.vehs[3].x - v.x) < 1);
  a.input = once('use'); run(hub, [a, b], 0.6); assert.equal(a.game.p.veh, -1); assert.ok(Math.hypot(a.game.p.x - ma.x, a.game.p.z - ma.z) < 0.5);
  a.link.leave(); b.link.leave(); W.presence(hub.w, [], hub.now);
});

test('a dropped link carries on locally and rejoins', async () => {
  const hub = loopHub(), st = [];
  const a = await seatClient(hub, 'a', new Game({ seed: 1 }), 0, { status: s => st.push(s) });
  run(hub, [a], 1); hub.sim().bySeat(a.link.seat).score = 300; run(hub, [a], 0.3);
  const x = a.game.p.x; a.client.status('retrying');
  assert.ok(!a.game.live); assert.equal(a.game.p.st, ALIVE); assert.equal(a.game.p.x, x); assert.equal(a.game.totals().score, 300);
  hub.seats.clear(); a.client.seat.opts.onClose('lost');
  assert.ok(st.includes('retrying'));
  await new Promise(r => setTimeout(r, T.retryMs * 1.3)); run(hub, [a], 1);
  assert.ok(a.game.live); assert.equal(a.client.joins, 2); assert.equal(a.game.totals().score, 300);
  a.client.seat.opts.onClose('replaced'); assert.equal(a.link.status, 'replaced'); assert.ok(!a.game.live);
  a.link.leave(); W.presence(hub.w, [], hub.now);
});

test('resuming the same seat within grace counts nothing twice', async () => {
  const hub = loopHub(), a = await seatClient(hub, 'a', new Game({ seed: 1 }));
  run(hub, [a], 1); hub.sim().bySeat(a.link.seat).score = 300; run(hub, [a], 0.3);
  a.client.seat.online = false; hub.presence(); a.client.status('retrying'); run(hub, [a], 0.5);
  a.game.me.score = 50; a.client.seat.online = true; hub.presence(); run(hub, [a], 1);
  assert.ok(a.game.live); assert.equal(a.game.p.st, ALIVE); assert.equal(a.game.totals().score, 350);
  a.input = () => ({ ...blankInput(), pressed: new Set(['throw']) }); run(hub, [a], 0.2); a.input = null; run(hub, [a], 0.3);
  a.link.leave(); W.presence(hub.w, [], hub.now);
});

test('autopilots play a live round into the next within limits', async () => {
  const hub = loopHub({ tickets: 40, warmup: 15 });
  const cs = [];
  for (const [i, cls] of [0, 3, 2].entries()) { const c = await seatClient(hub, 'p' + i, new Game({ seed: i, cls }), i === 2 ? 1 : 0); const pl = new Pilot({ at: i === 2 ? AT.veh + 9 : 0 }); c.input = (g, dt) => pl.input(g, dt); cs.push(c); }
  for (let i = 0; i < 200 && !cs[0].game.ended; i++) run(hub, cs, 1);
  assert.ok(cs.every(c => c.game.ended && c.game.result));
  assert.ok(cs.some(c => c.game.result.score > 0));
  assert.ok(hub.maxPacket <= 256); assert.ok(hub.maxBytes < 12000, `${hub.maxBytes}`);
  run(hub, cs, T.intermissionS + 2);
  for (const c of cs) { assert.ok(!c.game.ended); assert.equal(c.game.world.round, 2); assert.equal(c.game.p.st, ALIVE); assert.ok(c.game.totals().score < 500); c.link.leave(); }
  W.presence(hub.w, [], hub.now);
  assert.ok(WEAPONS.length < 64);
});
