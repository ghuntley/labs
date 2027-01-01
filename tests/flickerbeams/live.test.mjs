// The hub-side expedition and the client link, wired together without sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../games/flickerbeams/js/wire.js';
import { Link } from '../../games/flickerbeams/js/net.js';
import { Game, noInput } from '../../games/flickerbeams/js/game.js';
import { Pilot } from '../../games/flickerbeams/js/pilot.js';
import { decode, PROG_MAX } from '../../games/flickerbeams/js/realm.js';
import { world } from '../../games/flickerbeams/js/world.js';

const { OP } = L;
const pkt = (o = {}) => ({ g: 0, n: 0, q: [], p: [3000, 4800, 0, 0, 5, 5, 0, 0, 0], ...o });
const at = (x, z, st = 0) => [Math.round(x * 20), Math.round(z * 20), 0, st, 5, 5, 0, 0, 0];

function hub() {
  const h = { w: L.initial(42), now: 1000, seats: new Map(), next: 1 };
  h.presence = () => L.presence(h.w, [...h.seats.values()].map(s => ({ seatId: s.id, online: s.online })), h.now);
  h.join = () => { const s = { id: h.next++, online: true, state: null, n: 0, p: at(150, 240) }; h.seats.set(s.id, s); h.presence(); return s; };
  h.leave = s => { h.seats.delete(s.id); h.presence(); };
  h.raw = (s, st) => { assert.ok(L.validPacket(st, s.state), JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256); L.reduce(h.w, st, s.state, { seatId: s.id, now: h.now }); s.state = st; };
  h.put = (s, q = [], p = s.p) => { s.n += q.length; s.p = p; h.raw(s, { g: h.w.gen, n: s.n, q, p }); };
  h.run = ms => { for (let t = 0; t < ms; t += 50) { h.now += 50; L.tick(h.w, h.now); } };
  h.view = () => decode(h.w);
  return h;
}

test('packets and events are closed and bounded', () => {
  assert.ok(L.validPacket(pkt()));
  const bad = [null, [], {}, pkt({ extra: 1 }), pkt({ g: -1 }), pkt({ p: [1, 2] }), pkt({ p: at(999, 0) }), pkt({ n: 0, q: [[OP.BURST]] }),
    pkt({ n: 7, q: Array(7).fill([OP.BURST]) }), pkt({ n: 1, q: [[OP.HIT, 1, L.MAX_HIT + 1, 0, 0, 0]] }), pkt({ n: 1, q: [[OP.KEY, 99]] }),
    pkt({ n: 1, q: [[OP.LEDGER, 64, 0, 0, 0, 0]] }), pkt({ n: 1, q: [[42]] }), pkt({ n: 1, q: ['x'] })];
  for (const b of bad) assert.equal(L.validPacket(b), false, JSON.stringify(b));
  assert.equal(L.validPacket(pkt({ n: 1 }), pkt({ n: 2 })), false);
  assert.ok(L.validEvent({ n: 1, e: [0, 10, 10, 0, 2] }));
  assert.equal(L.validEvent({ n: 1, e: [0, 10, 10, 0, 2] }, { n: 1 }), false);
  assert.equal(L.validEvent({ n: 2, e: [9, 10, 10, 0, 2] }), false);
});

test('the hub takes over when a second player arrives and hands back when alone', () => {
  const h = hub(), a = h.join();
  h.put(a, [[OP.LEDGER, 0, 1, 0, 1, 1]]);
  assert.equal(h.w.on, 0); assert.equal(L.tick(h.w, h.now), false);
  const b = h.join();
  assert.equal(h.w.on, 1); assert.equal(h.w.own, a.id);
  assert.deepEqual(h.view().prog, { keys: 0, clr: 1, bosses: 0, sw: 1, pads: 1 });
  assert.notEqual(h.w.crew[0][1], h.w.crew[1][1]);
  h.leave(b);
  assert.equal(h.w.on, 0); assert.equal(h.w.f, undefined); assert.deepEqual(h.w.led, [0, 1, 0, 1, 1]);
  // a dropped link is given a moment
  const c = h.join(); assert.equal(h.w.on, 1);
  c.online = false; h.presence(); h.run(L.ALONE_MS - 500); assert.equal(h.w.on, 1);
  h.run(1000); assert.equal(h.w.on, 0);
});

test('a newcomer to an abandoned world brings their own ledger', () => {
  const h = hub(), a = h.join();
  h.put(a, [[OP.LEDGER, 63, 100, 3, 1, 1]]);
  a.online = false; h.presence();
  const b = h.join(); assert.equal(h.w.own, b.id);
  h.put(b, [[OP.LEDGER, 0, 0, 0, 0, 0]]);
  assert.deepEqual(h.w.led, [0, 0, 0, 0, 0]);
});

test('shared fights apply each hit once, bound damage and share progress', () => {
  const h = hub(), a = h.join();
  h.put(a, [[OP.LEDGER, 0, 0, 0, 1, 0]], at(150, 160));
  const b = h.join(); h.put(b, [], at(151, 160));
  h.run(2500);
  let v = h.view(); assert.ok(v.active.has(0));
  const f = v.foes.find(f => f.enc === 0);
  h.put(a, [[OP.HIT, f.id, 50, 0, 0, 0]]);
  const hp = h.view().foes.find(q => q.id === f.id).hp; assert.equal(hp, f.hp - 5);
  h.raw(a, a.state); assert.equal(h.view().foes.find(q => q.id === f.id).hp, hp, 'replay ignored');
  a.n++; h.raw(a, { g: h.w.gen - 1, n: a.n, q: [[OP.HIT, f.id, 50, 0, 0, 0]], p: a.p });
  assert.equal(h.view().foes.find(q => q.id === f.id).hp, hp, 'stale generation ignored');
  h.put(b, [[OP.HIT, f.id, 600, 0, 0, 0]]);
  const kill = h.view().events.find(e => e.type === 'kill');
  assert.equal(kill.by, b.id); assert.deepEqual(kill.c.sort(), [a.id, b.id]);
  for (let i = 0; i < 40 && h.view().active.size; i++) { h.run(500); for (const q of h.view().foes.filter(q => q.enc === 0)) h.put(i % 2 ? a : b, [[OP.HIT, q.id, 600, 0, 0, 2]]); }
  assert.equal(h.view().prog.clr & 1, 1);
  // keys and switches need presence
  h.put(a, [[OP.KEY, 0], [OP.FLIP, 1], [OP.PAD, 3]]);
  v = h.view(); assert.equal(v.prog.keys, 0); assert.equal(v.prog.sw, 1); assert.equal(v.prog.pads, 0);
  h.put(a, [[OP.PAD, 0]], at(world.pads[0].x, world.pads[0].z));
  assert.equal(h.view().prog.pads, 1);
});

test('a damage budget caps what one seat can deal', () => {
  const h = hub(), a = h.join();
  h.put(a, [[OP.LEDGER, 63, 0, 0, 1, 0]], at(40, 68));
  const b = h.join(); h.put(b, [], at(41, 68)); h.run(4000);
  const f = h.view().foes.find(f => f.kind === 'harbour');
  for (let i = 0; i < 10; i++) h.put(a, Array(6).fill([OP.HIT, f.id, 600, 0, 0, 2]));
  assert.ok(f.hp - h.view().foes.find(q => q.id === f.id).hp <= 200);
});

// ---- client link against the same hub
function client(h, id) {
  const c = { playerId: id, onStatus(f) { c.status = f; }, seats: [] };
  c.view = () => JSON.parse(JSON.stringify({ roomId: 'r', shared: h.w, members: [...h.seats.values()].map(s => ({ seatId: s.id, playerId: s.pid, name: 'Guest-ABCD1234', online: s.online, seq: s.seq || 0, state: s.state })) }));
  c.joinLive = async (mode, o) => {
    if (h.refuse) throw { code: h.refuse };
    const s = h.join(); s.pid = id; s.o = o; s.c = c;
    return { view: c.view(), send: st => { h.raw(s, JSON.parse(JSON.stringify(st))); s.seq = (s.seq || 0) + 1; return true; },
      emit: e => { assert.ok(L.validEvent(e, s.ev)); s.ev = e; for (const q of h.seats.values()) if (q !== s) q.o?.onEvent(e, s.id); }, leave: () => h.leave(s) };
  };
  return c;
}
const flush = () => new Promise(r => setImmediate(r));
async function player(h, id, save = {}) {
  const g = new Game({ seed: 1, save, opts: { god: true } }), hooks = [];
  const link = new Link({ shared: (on, guest) => hooks.push([on, guest]) }), c = client(h, id);
  link.setClient(c); link.attach(g); await flush();
  return { g, link, c, hooks, pilot: null };
}
function play(h, ps, s) {
  for (let i = 0; i < s * 20; i++) {
    for (const p of ps) for (let k = 0; k < 3; k++) { p.g.update(1 / 60, p.pilot ? p.pilot.input(p.g, 1 / 60) : noInput()); p.link.observe(p.g.events.splice(0)); p.link.update(1 / 60); }
    h.run(50);
    if (i % 2) for (const q of h.seats.values()) if (q.online) q.o.onView(q.c.view());
  }
}

test('two linked players fight through an arena together', async () => {
  const h = hub(), save = { gun: 1, sw: 1 };
  const a = await player(h, 'a', save); a.g.warp(150, 172); play(h, [a], 0.3);
  assert.equal(a.link.status, 'live'); assert.equal(a.g.R, a.g.realm);
  const b = await player(h, 'b', save); play(h, [a, b], 0.5);
  assert.ok(a.link.mirror && b.link.mirror);
  assert.ok(Math.hypot(a.g.p.x - b.g.p.x, a.g.p.z - b.g.p.z) < 4, 'newcomer joins the founder');
  assert.ok(a.g.own && b.g.own);
  a.pilot = new Pilot(); b.pilot = new Pilot();
  for (let i = 0; i < 60 && !(a.g.R.prog.clr & 1); i++) play(h, [a, b], 1);
  play(h, [a, b], 0.3);
  assert.equal(a.g.save.clr & 1, 1); assert.equal(b.g.save.clr & 1, 1);
  assert.ok(a.g.stats.kills + b.g.stats.kills >= 5);
  b.link.leave(); play(h, [a], 0.3);
  assert.equal(a.g.R, a.g.realm); assert.equal(a.g.R.prog.clr & 1, 1); assert.equal(a.g.allies.size, 0);
  a.link.leave();
});

test('a guest keeps their own campaign', async () => {
  const h = hub();
  const a = await player(h, 'a', { gun: 1, sw: 1, clr: 7, got: 7, keys: 3, pads: 3, at: 2 }); play(h, [a], 0.3);
  const b = await player(h, 'b'); play(h, [a, b], 1);
  assert.deepEqual(b.hooks[0], [true, true]);
  assert.equal(b.g.R.prog.clr, 7); assert.equal(b.g.save.clr, 0); assert.equal(b.g.save.at, 0);
  // losing the transport falls back to local play; resuming rejoins
  b.c.status('retrying'); assert.equal(b.g.R, b.g.realm); assert.equal(b.link.status, 'retrying');
  play(h, [a, b], 0.3); assert.ok(b.link.mirror); assert.equal(b.g.own, false);
  a.link.leave(); b.link.leave();
});

test('bursts of hits fit the packet budget and refusals stop retrying', async () => {
  const h = hub(), save = { gun: 1, sw: 1, clr: PROG_MAX.clr };
  const a = await player(h, 'a', save); a.g.warp(150, 200); play(h, [a], 0.2);
  const b = await player(h, 'b', save); play(h, [a, b], 0.3);
  const foes = a.g.R.foes;
  for (let i = 0; i < 30; i++) a.g.R.damage(a.g.me, foes[i % foes.length].id, 7, i, 7, i % 8);
  play(h, [a, b], 2); assert.equal(a.link.q.length, 0);
  a.link.leave(); b.link.leave();
  h.refuse = 'policy';
  const c = await player(h, 'c'); assert.equal(c.link.status, 'off'); assert.ok(c.link.stopped);
  c.link.leave();
});
