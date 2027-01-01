// The hub-side heist and the client link, wired together without sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../games/inception/js/wire.js';
import { Link } from '../../games/inception/js/net.js';
import { Game, PH } from '../../games/inception/js/game.js';
import { World } from '../../games/inception/js/sim.js';
import { noInput } from '../../games/inception/js/hero.js';
import { Pilot } from '../../games/inception/js/pilot.js';
import { stage } from '../../games/inception/js/trailer.js';
import { T } from '../../games/inception/js/tuning.js';

const { OP } = L;
const body = (x = 2, y = 0.85, warp = 0) => L.packBody({ x, y, g: 0, face: 1, st: 'move', act: 0, actN: 0, hp: 100, maxHp: 100, warp });
const pkt = (o = {}) => ({ g: 0, r: [0, 0, 0], p: body(), n: 0, q: [], ...o });
const ledger = (W = new World(), l = 0, x = 2) => [OP.LEDGER, ...W.ledger(), l, L.qx(x)];

function hub() {
  const h = { w: L.initial(42), now: 1000, seats: new Map(), next: 1, biggest: 0 };
  h.presence = () => L.presence(h.w, [...h.seats.values()].map(s => ({ seatId: s.id, online: s.online })), h.now);
  h.join = () => { const s = { id: h.next++, online: true, state: null, n: 0, r: [0, 0, 0], p: body() }; h.seats.set(s.id, s); h.presence(); return s; };
  h.leave = s => { h.seats.delete(s.id); h.presence(); };
  h.raw = (s, st) => {
    assert.ok(L.validPacket(st, s.state), JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256);
    L.reduce(h.w, st, s.state, { seatId: s.id, now: h.now }); s.state = st;
  };
  h.put = (s, q = [], p = s.p) => { s.n += q.length; s.p = p; h.raw(s, { g: h.w.gen, r: s.r, n: s.n, q, p }); };
  h.run = ms => { for (let t = 0; t < ms; t += 50) { h.now += 50; L.tick(h.w, h.now); } };
  h.view = () => { const M = new L.Mirror(() => {}); M.apply(JSON.parse(JSON.stringify(h.w.s)), -1); return M; };
  h.me = s => h.view().crew.find(m => m.owner === s.id);
  h.stand = (s, x, y, q = []) => h.put(s, q, body(x, y + T.bodyHalfHM, h.me(s).warp));
  return h;
}
function pair(W, l, x) {
  const h = hub(), a = h.join(); h.put(a, [ledger(W, l, x)]);
  const b = h.join(); h.put(b);
  return { h, a, b };
}

test('packets and events are closed and bounded', () => {
  assert.ok(L.validPacket(pkt()));
  const one = op => pkt({ n: 1, q: [op] });
  const bad = [null, [], {}, pkt({ extra: 1 }), pkt({ g: -1 }), pkt({ r: [4, 0, 0] }), pkt({ r: [0, 0, 3] }), pkt({ p: [1, 2] }), pkt({ p: [99999, ...body().slice(1)] }),
    pkt({ n: 0, q: [[OP.STOP]] }), pkt({ n: 7, q: Array(7).fill([OP.STOP]) }), one([OP.HIT, 1, 61, 0, 0]), one([OP.USE, 30]), one([OP.CALL, 4]),
    one([OP.KICK, 0, 3]), one([42]), one('x'), one([]), one([OP.LEDGER, ...Array(13).fill(-1)])];
  for (const b of bad) assert.equal(L.validPacket(b), false, JSON.stringify(b));
  assert.equal(L.validPacket(pkt({ n: 1 }), pkt({ n: 2 })), false);
  assert.ok(L.validPacket(one(ledger())));
  assert.ok(L.validEvent({ n: 1, k: 0 }));
  assert.equal(L.validEvent({ n: 1, k: 0 }, { n: 1 }), false);
  assert.equal(L.validEvent({ n: 2, k: 9 }), false);
  for (const c of [{ k: 'hit', id: 3, dmg: 500, push: 99, n: 2, sneak: true }, { k: 'use', id: 4 }, { k: 'stop' }, { k: 'totem' }, { k: 'call', g: 2 }, { k: 'skill', px: 5000, py: -900 },
    { k: 'fell' }, { k: 'back' }, { k: 'kick', off: -9, n: 1 }, { k: 'perfect' }]) assert.ok(L.validOp(L.encodeOp(c)), c.k);
});

test('a forged ledger cannot skip the escape or invent progress', () => {
  const W = new World(), mask = 0x3fffffff;
  W.restore([0, 2, 999, 100, 7, mask, mask, mask, mask, mask, mask]);
  assert.equal(W.sedative, W.maxSedative);
  const c = W.levels[2];
  assert.ok(c.on(c.L.escapeGrp));
  assert.ok(!c.isDone(c.L.vaults.find(id => c.L.objs[id].truth)));
  for (let i = 0; i < 100; i++) W.step(0.05);
});

test('the hub takes over when a second dreamer arrives and hands back when alone', () => {
  const h = hub(), a = h.join();
  h.put(a, [ledger()]);
  assert.equal(h.w.on, 0); assert.equal(L.tick(h.w, h.now), false);
  const b = h.join(); assert.equal(h.w.on, 0, 'waits for the newcomer’s choice of role');
  h.put(b);
  assert.equal(h.w.on, 1); assert.equal(h.w.own, a.id);
  assert.deepEqual([h.me(a).role, h.me(b).role], [0, 1], 'a taken role falls through to a free one');
  h.leave(b);
  assert.equal(h.w.on, 0); assert.equal(h.w.s, undefined);
  h.put(a, [ledger()]);
  const c = h.join(); h.put(c); assert.equal(h.w.on, 1);
  c.online = false; h.presence(); h.run(L.ALONE_MS - 500); assert.equal(h.w.on, 1);
  h.run(1000); assert.equal(h.w.on, 0);
});

test('shared fights apply each hit once and ignore stale generations', () => {
  const { h, a, b } = pair(new World(), 0, 50);
  h.stand(a, 52, 0); h.stand(b, 52, 0); h.run(500);
  const f = h.view().foes.find(q => q.k === 'agent');
  h.stand(a, f.x - 1, 0); h.run(1500);
  const g = h.view().foes.find(q => q.id === f.id);
  h.stand(a, g.x - 1, 0, [[OP.HIT, f.id, 10, 0, 0]]); h.run(100);
  const hp = h.view().foes.find(q => q.id === f.id).hp; assert.ok(hp < g.hp);
  h.raw(a, a.state); h.run(100);
  assert.equal(h.view().foes.find(q => q.id === f.id).hp, hp, 'replay ignored');
  a.n++; h.raw(a, { ...a.state, g: h.w.gen - 1, n: a.n }); h.run(100);
  assert.equal(h.view().foes.find(q => q.id === f.id).hp, hp, 'stale generation ignored');
  h.stand(b, g.x + 1, 0, Array(4).fill([OP.HIT, f.id, 60, 0, 2]));
  h.run(100);
  assert.equal(h.me(b).kills, 1); assert.ok(h.me(b).score > 0);
});

test('a hit budget caps what one seat can deal', () => {
  const W = new World(); W.front = 2;
  const A = W.levels[2].L.arena;
  const { h, a } = pair(W, 2, A.x0 + 4);
  h.stand(a, A.x0 + 12, A.y); h.run(2000);
  const f = h.view().foes.find(q => q.k === 'shade');
  for (let i = 0; i < 10; i++) h.stand(a, f.x - 1, A.y, Array(6).fill([OP.HIT, f.id, 60, 0, 2]));
  h.run(100);
  assert.ok(f.hp - h.view().foes.find(q => q.id === f.id).hp <= 60 * 40);
});

// ---- client link against the same hub
function client(h, id) {
  const c = { playerId: id, onStatus(f) { c.status = f; } };
  c.view = () => JSON.parse(JSON.stringify({ roomId: 'r', shared: h.w, members: [...h.seats.values()].map(s => ({ seatId: s.id, playerId: s.pid, name: 'Guest-ABCD1234', online: s.online, state: s.state })) }));
  c.joinLive = async (mode, o) => {
    assert.equal(mode, L.MODE);
    if (h.refuse) throw { code: h.refuse };
    const s = h.join(); s.pid = id; s.o = o; s.c = c;
    return { view: c.view(), send: st => { h.raw(s, JSON.parse(JSON.stringify(st))); return true; },
      emit: e => { assert.ok(L.validEvent(e, s.ev)); s.ev = e; for (const q of h.seats.values()) if (q !== s) q.o?.onEvent(e, s.id); }, leave: () => h.leave(s) };
  };
  return c;
}
const flush = () => new Promise(r => setImmediate(r));
async function player(h, id, o = {}, where = null) {
  const g = new Game({ seed: 1, opts: { god: true }, ...o }), hooks = [], pings = [];
  if (where) stage(g, where);
  const link = new Link({ shared: (on, founder) => hooks.push([on, founder]), ping: m => pings.push(m.slot) }), c = client(h, id);
  link.setClient(c); link.attach(g); await flush();
  return { g, link, c, hooks, pings, pilot: null, input: null };
}
function play(h, ps, s, until) {
  for (let i = 0; i < s * 20; i++) {
    for (const p of ps) for (let k = 0; k < 3; k++) {
      const I = p.input ? { ...noInput(), ...p.input } : p.pilot ? p.pilot.input(p.g, 1 / 60) : noInput();
      if (p.input && k === 0 && p.once) p.input = null;
      p.g.update(1 / 60, I); p.g.events.length = 0; p.link.update(1 / 60);
    }
    h.run(50);
    if (i % 2) { h.biggest = Math.max(h.biggest, JSON.stringify(h.w).length); for (const q of h.seats.values()) if (q.online) q.o.onView(q.c.view()); }
    if (until?.()) return true;
  }
  return false;
}
const press = (h, ps, p, input) => { p.input = input; p.once = true; play(h, ps, 0.3); };

test('two linked dreamers fold, fight and descend together', async () => {
  const h = hub();
  const a = await player(h, 'a'); play(h, [a], 0.3);
  assert.equal(a.link.status, 'live'); assert.equal(a.g.shared, false);
  const b = await player(h, 'b'); play(h, [a, b], 0.5);
  assert.ok(a.g.shared && b.g.shared);
  assert.deepEqual(a.hooks[0], [true, true]); assert.deepEqual(b.hooks[0], [true, false]);
  assert.equal(b.g.hero.role, 1);
  b.link.ping(0); assert.deepEqual(a.pings, [b.g.me.slot]);
  a.pilot = new Pilot(); b.pilot = new Pilot();
  assert.ok(play(h, [a, b], 120, () => a.g.lvl === 1 && b.g.lvl === 1), 'both reach the hotel');
  play(h, [a, b], 0.5);
  assert.equal(a.g.W.levels[0].grp, b.g.W.levels[0].grp);
  assert.ok(a.g.stats.kills + b.g.stats.kills >= 3);
  b.link.leave(); play(h, [a], 0.3);
  assert.equal(a.g.shared, false); assert.equal(a.g.lvl, 1); assert.equal(a.g.W.front, 1);
  assert.ok(a.g.W.anchorOf(0), 'a bot takes over the van');
  a.link.leave();
});

test('one dreamer holds the van while the other rolls the hotel', async () => {
  const h = hub();
  const a = await player(h, 'a', {}, { lvl: 1, x: 48, y: 0 }); play(h, [a], 0.3);
  const b = await player(h, 'b', { role: 3, contract: 2 }); play(h, [a, b], 0.5);
  assert.equal(b.g.contract, 0, 'guests join the founder’s contract');
  assert.ok(Math.abs(a.g.hero.x - 48) < 0.5, 'the founder stays put');
  // b rises to hold the van
  b.g.hero.place(2.5, 0); play(h, [a, b], 0.3);
  press(h, [a, b], b, { useP: true });
  assert.ok(play(h, [a, b], 3, () => b.g.lvl === 0));
  play(h, [a, b], 0.3);
  assert.equal(a.g.W.anchorOf(0).slot, b.g.me.slot);
  press(h, [a, b], a, { callP: true }); play(h, [a, b], 1.5);
  assert.equal(a.g.hero.b.g, 1); assert.equal(b.g.W.levels[1].rooms[0], 1);
  assert.equal(b.g.me.score, T.score.assist);
  a.g.hero.hp = 40;
  press(h, [a, b], b, { callP: true }); play(h, [a, b], 0.3);
  assert.ok(a.g.hero.hp >= 40 + T.steadyHeal);
  // losing the transport falls back to local play; the next view rejoins
  b.c.status('retrying'); assert.equal(b.g.shared, false); assert.equal(b.link.status, 'retrying');
  play(h, [a, b], 0.3); assert.ok(b.g.shared);
  a.link.leave(); b.link.leave();
});

test('a shared crew banishes the Shade and kicks together', async () => {
  const h = hub(), A = new World().levels[2].L.arena;
  const a = await player(h, 'a', {}, { lvl: 2, x: A.x0 + 4, y: A.y }); play(h, [a], 0.3);
  const b = await player(h, 'b', { role: 3 }); play(h, [a, b], 0.5);
  // a fall and return over the wire
  b.g.hero.god = false; b.g.hero.inv = 0; b.g.hero.hp = 1; b.g.hero.hurt(50, 0, 0, 'x');
  assert.ok(play(h, [a, b], 4, () => b.g.inLimbo && !a.g.W.crew[b.g.me.slot].alive));
  b.g.hero.god = true; b.pilot = new Pilot();
  assert.ok(play(h, [a, b], 25, () => !b.g.inLimbo));
  a.pilot = new Pilot();
  assert.ok(play(h, [a, b], 150, () => a.g.ended && b.g.ended), `reached phase ${a.g.W.phase}`);
  for (const p of [a, b]) { assert.equal(p.g.W.phase, PH.WON); assert.ok(p.g.W.result.sync); assert.equal(p.g.me.kick, 3); }
  assert.ok(h.biggest < 12000, `snapshot ${h.biggest} bytes`);
  // a newcomer to a finished job opens the next one
  const c = await player(h, 'c'); play(h, [a, b, c], 0.5);
  assert.ok(c.g.shared); assert.equal(c.g.W.phase, PH.HEIST);
  for (const p of [a, b, c]) p.link.leave();
});

test('leaving mid-escape carries the escape on alone', async () => {
  const h = hub(), W = new World(), L2 = W.levels[2].L, v = L2.objs[L2.vaults.find(id => L2.objs[id].truth)];
  const a = await player(h, 'a', {}, { lvl: 2, x: v.x, y: v.y, boss: 2 }); play(h, [a], 0.3);
  const b = await player(h, 'b', { role: 1 }); play(h, [a, b], 0.5);
  a.pilot = new Pilot(); b.pilot = new Pilot();
  assert.ok(play(h, [a, b], 20, () => a.g.W.phase === PH.ESCAPE && b.g.W.phase === PH.ESCAPE));
  const team = a.g.W.team;
  b.link.leave(); play(h, [a], 0.3);
  assert.equal(a.g.shared, false); assert.equal(a.g.W.phase, PH.ESCAPE); assert.equal(a.g.W.team, team);
  assert.ok(play(h, [a], 60, () => a.g.ended)); assert.equal(a.g.W.phase, PH.WON);
  a.link.leave();
});

test('bursts of hits fit the packet budget and refusals stop retrying', async () => {
  const h = hub();
  const a = await player(h, 'a', {}, { lvl: 2, x: 60 }); play(h, [a], 0.3);
  const b = await player(h, 'b'); play(h, [a, b], 0.5);
  for (let i = 0; i < 60; i++) a.g.send({ k: 'hit', id: 9999999 - i, dmg: 60, push: 14, n: 2, sneak: true });
  a.g.send({ k: 'stop' });
  play(h, [a, b], 3); assert.equal(a.link.q.length, 0);
  a.link.leave(); b.link.leave();
  h.refuse = 'policy';
  const c = await player(h, 'c'); assert.equal(c.link.status, 'off'); assert.ok(c.link.stopped);
  c.link.leave();
});
