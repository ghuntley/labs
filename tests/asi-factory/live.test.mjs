import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as K from '../../games/asi-factory/js/concord.js';
import { Link, newsText, spoilsFor, podFor, pips } from '../../games/asi-factory/js/link.js';
import { Net } from '../../games/asi-factory/js/net.js';
import { Sim } from '../../games/asi-factory/js/sim.js';
import { F } from '../../games/asi-factory/js/tuning.js';
import { I } from '../../games/asi-factory/js/data.js';
import { EMPTY, TIME_BOARD } from '../../games/asi-factory/js/record.js';

const { C } = K;
const rules = registry.get('asi-factory'), room = rules.liveModes[K.MODE];
const clone = o => JSON.parse(JSON.stringify(o));
const pkt = (o = {}) => ({ e: 0, t: 2, s: 0, p: 0, l: 0, a: 0, to: 0, n: 0, k: 0, ...o });
const T0 = 1.7e12;
const flush = () => new Promise(r => setImmediate(r));

function world(n = 3) {
  const w = K.initial(5), h = { w, now: T0, st: {} };
  h.seats = Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
  K.presence(w, h.seats, h.now);
  h.send = (id, o = {}) => { const prev = h.st[id] || null, s = { ...(prev || pkt()), ...o }; assert.ok(K.validState(s, prev)); K.reduce(w, s, prev, { seatId: id, now: h.now }); h.st[id] = s; };
  h.hit = id => h.send(id, { l: h.st[id].l + 1 });
  h.run = ms => { for (let t = 0; t < ms; t += C.tickMs) { h.now += C.tickMs; K.tick(w, h.now); } };
  h.m = id => w.m.find(q => q.id === id);
  h.log = type => w.log.filter(e => e[1] === type);
  for (const s of h.seats) h.send(s.seatId);
  return h;
}

test('registry contract is closed and bounded', () => {
  assert.equal(room.max, C.seats);
  assert.ok(room.validate(pkt(), null));
  const max = pkt({ e: 4, t: 31, s: 15, p: 10, l: 1e7, a: 1e7, to: 1e9, n: 1e7, k: 999 });
  assert.ok(room.validate(max, pkt()) && JSON.stringify(max).length <= 256);
  for (const bad of [null, [], {}, pkt({ x: 1 }), pkt({ e: 5 }), pkt({ s: 16 }), pkt({ p: -1 }), pkt({ l: 0.5 }), pkt({ k: '1' })]) assert.equal(room.validate(bad, null), false);
  for (const k of ['l', 'a', 'n']) assert.equal(room.validate(pkt(), pkt({ [k]: 1 })), false);
  const board = rules.boards['dominion-v1'];
  assert.ok(board({ score: TIME_BOARD - 1200, stats: {} }));
  for (const score of [0, TIME_BOARD, 1.5, '9']) assert.equal(board({ score, stats: {} }), false);
  assert.equal(board({ score: 5000, stats: { x: 1 } }), false);
  assert.ok(rules.slots.auto[1](EMPTY));
  assert.equal(room.shared.tick(null, 5), false, 'a reducer fault cannot take the hub down');
});

test('AI minds fill empty seats and yield to people', () => {
  const w = K.initial(1), seats = n => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
  const bots = () => w.m.filter(q => q.bot >= 0).length;
  K.presence(w, seats(1), T0); assert.equal(bots(), 2);
  K.presence(w, seats(2), T0); assert.equal(bots(), 1);
  K.presence(w, seats(5), T0); assert.equal(bots(), 0);
  K.presence(w, [{ seatId: 1, online: false }], T0); assert.equal(bots(), 0);
  const n = K.initial(1); K.presence(n, seats(1), T0); K.reduce(n, pkt({ t: 0 }), null, { seatId: 1, now: T0 });
  assert.equal(n.end, T0 + C.noviceCalmMs);
});

test('strikes, resonance, wards and cooldowns', () => {
  const h = world(3), { w } = h;
  h.hit(1); assert.equal(h.log('lance').length, 0, 'nothing to strike in calm');
  h.run(C.firstCalmMs - C.tickMs); assert.equal(w.phase, 'calm');
  h.run(C.tickMs); assert.equal(w.phase, 'siege'); assert.equal(w.max, C.hpPerMind * 3);
  h.hit(1); assert.equal(h.m(1).dmg, C.lanceDmg);
  h.hit(1); assert.equal(h.m(1).dmg, C.lanceDmg, 'cooldown');
  h.send(1); assert.equal(h.log('lance').length, 1, 'repeated state is idempotent');
  h.now += C.syncMs; h.hit(2);
  assert.equal(h.m(2).dmg, C.lanceDmg * C.syncMul);
  assert.deepEqual(h.log('sync')[0].slice(2), [2, Math.round(C.lanceDmg * C.syncMul), 1]);
  h.hit(3); assert.equal(h.m(3).dmg, C.lanceDmg, 'one opening pairs once');
  // ward
  w.hp = w.max * 0.67; h.run(C.lanceCdMs);
  assert.ok(w.ward > 0);
  let d = h.m(1).dmg; h.hit(1);
  assert.ok(Math.abs(h.m(1).dmg - d - C.lanceDmg * C.wardMul) < 1e-6);
  h.hit(2); assert.equal(w.ward, 0); assert.equal(h.log('break').length, 1);
  // outside the window
  h.run(C.lanceCdMs); h.hit(1); h.now += C.syncMs + 1; d = h.m(2).syncs; h.hit(2);
  assert.equal(h.m(2).syncs, d);
});

test('a kill raises resonance and credits fighters; a timeout escapes', () => {
  const h = world(3), { w } = h;
  h.run(C.firstCalmMs + 1000);
  w.hp = 10; w.wards = 2; h.hit(1);
  assert.equal(w.phase, 'calm'); assert.equal(w.level, 1);
  assert.ok(w.m.every(q => q.wins === 1));
  h.run(C.calmMs + C.siegeMs + 1000);
  assert.equal(w.phase, 'calm'); assert.equal(w.level, 1); assert.equal(h.log('escape').length, 1);
  assert.ok(w.log.length <= C.logMax);
  assert.ok(JSON.stringify(world(6).w).length < 4000);
});

test('aid and news are rate limited', () => {
  const h = world(3);
  h.send(1, { a: 1, to: 1 }); assert.equal(h.m(1).got, 0);
  h.send(1, { a: 2, to: 2 }); assert.equal(h.m(2).got, 1);
  h.send(1, { a: 3, to: 3 }); assert.equal(h.m(3).got, 0);
  h.now += C.aidCdMs; h.send(1, { a: 4, to: 3 }); assert.equal(h.m(3).got, 1);
  h.send(2, { n: 1, k: 101 }); h.send(2, { n: 2, k: 102 });
  assert.equal(h.log('news').length, 1);
  assert.match(newsText(101), /Photolithography/); assert.match(newsText(301), /Ember/); assert.ok(newsText(999));
});

test('solo with AI allies: an active player wins sieges', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = new Sim(0); s.finish(0); const L = new Link(s, seed);
    assert.equal(L.peers.length, 2);
    for (let i = 0; i < 4 * 130; i++) { L.update(0.25); s.run(0.25); if (L.w.phase === 'siege' && (L.canSync || i % 12 === 0)) L.lance(); }
    assert.ok(L.stats.wins >= 1, `seed ${seed}`);
    assert.ok(s.buff > 0 && s.stock[I.d1] >= spoilsFor(0)[2][1]);
  }
  for (let e = 0; e < 5; e++) for (const [i, n] of [...spoilsFor(e), ...podFor(e)]) assert.ok(i !== undefined && n > 0);
  const s = new Sim(0); s.rate.fill(1e6); assert.equal(pips(s), 10);
});

// An in-memory hub with the same contract as services/realtime/rooms.mjs.
function hub() {
  const h = { w: room.shared.initial(9), now: T0, seats: [], next: 1, fail: null, joins: 0 };
  const presence = () => room.shared.presence(h.w, h.seats.map(s => ({ seatId: s.id, online: s.online })), h.now);
  const view = () => ({ roomId: 'r', members: h.seats.map(s => ({ seatId: s.id, playerId: s.pid, name: 'Guest-' + s.id, online: s.online, state: s.state })), shared: clone(h.w) });
  h.push = () => { for (const s of h.seats) if (s.online) s.opts.onView(view()); };
  h.client = async () => {
    const sim = new Sim(0); sim.finish(0);
    const c = { link: new Link(sim), net: new Net(), pid: 'p' + Math.random() };
    c.client = {
      playerId: c.pid, onStatus: f => { c.status = f; },
      joinLive: async (mode, opts) => {
        h.joins++;
        if (h.fail) throw { code: h.fail };
        const s = c.seat = { id: h.next++, pid: c.pid, online: true, state: null, opts };
        h.seats.push(s); presence(); h.push();
        return { send: st => { if (!s.online) return false; s.pending = st; return true; },
          leave: () => { h.seats.splice(h.seats.indexOf(s), 1); opts.onClose('left'); presence(); h.push(); } };
      },
    };
    c.net.use(c.client); c.net.attach(c.link); await flush();
    return c;
  };
  h.clients = [];
  h.run = sec => {
    for (let t = 0; t < sec; t += 0.25) {
      h.now += 250;
      for (const c of h.clients) { c.link.update(0.25); c.net.update(0.25); }
      for (const s of h.seats) if (s.pending && s.online) {
        assert.ok(room.validate(s.pending, s.state), JSON.stringify(s.pending));
        h.w = room.shared.reduce(h.w, s.pending, s.state, { seatId: s.id, now: h.now });
        s.state = s.pending; s.pending = null;
      }
      room.shared.tick(h.w, h.now); h.push();
    }
  };
  h.add = async () => { const c = await h.client(); h.clients.push(c); return c; };
  return h;
}

test('two live minds trade aid, resonate and share spoils', async () => {
  const h = hub(), a = await h.add();
  h.run(1);
  const b = await h.add();
  h.run(1);
  assert.equal(a.net.status, 'live'); assert.equal(a.link.humans, 1);
  assert.equal(a.link.name(b.seat.id), 'Guest-2');
  const before = b.link.sim.stock[I.plate];
  assert.ok(a.link.aid(b.seat.id)); assert.equal(a.link.aid(b.seat.id), false);
  h.run(1);
  assert.equal(b.link.sim.stock[I.plate], before + podFor(0)[0][1]);
  assert.ok(b.link.events.some(e => e.type === 'pod' && e.from === a.seat.id));
  assert.ok(a.link.sim.boostUntil > 0);

  h.run(C.firstCalmMs / 1000);
  for (const q of h.w.m) if (q.bot >= 0) q.next = Infinity;
  assert.ok(a.link.lance()); h.run(0.5);
  assert.ok(b.link.canSync && !a.link.canSync);
  assert.ok(b.link.lance()); h.run(0.5);
  assert.equal(a.link.stats.syncs, 1); assert.equal(b.link.stats.syncs, 1);
  h.w.hp = 1; h.w.wards = 2; h.run(1);
  assert.equal(a.link.stats.wins, 1); assert.equal(b.link.stats.wins, 1);
  assert.equal(a.link.sim.buff, C.levelBuff);

  const c = await h.add(); h.run(1);
  assert.deepEqual(c.link.events.map(e => e.type), ['joined'], 'a late joiner replays nothing');

  // transport loss: local play continues, then the same seat resumes without double rewards
  a.seat.online = false; a.status('retrying');
  assert.equal(a.net.status, 'lost'); assert.equal(a.link.live, false); assert.equal(a.link.w.level, 1);
  h.run(2);
  a.seat.online = true; a.status('online'); h.run(1);
  assert.equal(a.net.status, 'live'); assert.equal(a.link.stats.wins, 1);
  assert.ok(a.link.out.a === 1);

  b.net.pause(); h.run(0.5);
  assert.equal(b.net.status, 'off'); assert.equal(a.link.humans, 1);
  b.net.resume(); await flush(); h.run(0.5);
  assert.equal(a.link.humans, 2);
});

test('failed admission backs off, policy stops, late handshakes are released', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = hub(); h.fail = 'busy';
  const a = await h.client();
  assert.equal(a.net.status, 'lost'); assert.equal(a.link.live, false);
  h.fail = null;
  t.mock.timers.tick(F.retryMs - 1); assert.equal(h.joins, 1);
  t.mock.timers.tick(1); await flush();
  assert.equal(a.net.status, 'live');
  a.seat.opts.onClose('room_gone'); assert.equal(a.net.status, 'lost');
  t.mock.timers.tick(F.retryMs); await flush();
  assert.equal(a.net.status, 'live');
  a.seat.opts.onClose('replaced'); assert.equal(a.net.status, 'off');
  a.net.resume(); await flush(); assert.equal(h.joins, 3);

  let left = false, release;
  const n = new Net();
  n.use({ playerId: 'x', onStatus() {}, joinLive: () => new Promise(r => { release = () => r({ leave: () => { left = true; } }); }) });
  n.attach(new Link(new Sim(0))); n.pause();
  release(); await flush();
  assert.ok(left); assert.equal(n.room, null);
});
