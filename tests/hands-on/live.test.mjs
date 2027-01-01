import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as HUB from '../../services/realtime/hands-on.mjs';
import { actor, DT } from './rig.mjs';
import { Table, toWorld, toSeat } from '../../games/hands-on/js/table.js';
import { Encoder, Puppet, LocalTable, starToSeat } from '../../games/hands-on/js/wire.js';
import { live } from '../../games/hands-on/js/live.js';
import { Bot } from '../../games/hands-on/js/bot.js';
import { ARENA } from '../../games/hands-on/js/drone.js';
import { SEATS } from '../../games/hands-on/js/layout.js';
import { T } from '../../games/hands-on/js/tuning.js';
import { rng } from '../../games/hands-on/js/motion.js';

globalThis.document = { hidden: false };
globalThis.window = new EventTarget();

const rules = registry.get('hands-on');
const room = rules.liveModes['table-v1'];
const blank = () => new Encoder().encode(actor());

test('hub and client agree on the shared numbers', () => {
  assert.equal(HUB.SEATS, SEATS);
  assert.equal(HUB.GLOW_GOAL, T.glowGoal);
  assert.equal(HUB.GLOW_MS, T.glowSec * 1000);
  assert.equal(HUB.STAR_EVERY_MS, T.starEverySec * 1000);
});

test('snapshots are closed, bounded, forward-only and fit 256 bytes', () => {
  const M = 1_000_000;
  const max = { a: 7, n: M, k: M, v: M, b: 15, f: 15, c: 4, i: [-9, -9, -9, -9, 9, 9], d: [-100, -100, -100], s: 99_999, g: 9, p: M, w: M, t: 3 };
  assert.ok(room.validate(max, null));
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  const s = blank();
  assert.ok(room.validate(s, null));
  for (const bad of [null, [], {}, { ...s, name: 'x' }, { ...s, a: 8 }, { ...s, i: [0, 0, 0, 0, -1, 0] }, { ...s, d: [0, 0] }, { ...s, c: 5 }, { ...s, g: 10 }]) assert.equal(room.validate(bad, null), false);
  for (const k of Object.keys(s)) {
    const { [k]: _, ...rest } = s;
    assert.equal(room.validate(rest, null), false);
    for (const v of [null, '1', 0.5, Infinity, M + 1]) assert.equal(room.validate({ ...s, [k]: v }, null), false, k);
  }
  for (const k of ['n', 'k', 'v', 'p']) assert.equal(room.validate({ ...s, [k]: 1 }, { ...s, [k]: 2 }), false);
});

test('the evening board accepts plain bounded scores', () => {
  const ok = rules.boards['evening-v1'];
  assert.ok(ok({ score: 0, stats: {} }) && ok({ score: T.maxScore, stats: {} }));
  for (const score of [-1, 1.5, T.maxScore + 1, '5']) assert.equal(ok({ score, stats: {} }), false);
  assert.equal(ok({ score: 5, stats: { x: 1 } }), false);
});

test('hub reducer: chairs, capped glow credit, one winner per star', () => {
  const R = room.shared, w = R.initial(1234);
  let now = 1000;
  R.presence(w, [{ seatId: 1 }, { seatId: 2 }, { seatId: 3 }], now);
  assert.deepEqual(w.chairs.map(c => c.chair), [0, 1, 2]);
  R.presence(w, [{ seatId: 1 }, { seatId: 3 }, { seatId: 4 }], now);
  assert.equal(w.chairs.find(c => c.seatId === 4).chair, 1);
  const s = p => ({ ...blank(), p });
  R.reduce(w, s(50), null, { seatId: 1, now });
  assert.equal(w.glow, 0, 'first sample is a baseline');
  R.reduce(w, s(500), s(50), { seatId: 1, now });
  assert.equal(w.glow, 6);
  for (let i = 0; i < 5; i++) R.reduce(w, s(506 + i * 6), s(500 + i * 6), { seatId: 1, now });
  assert.equal(w.rounds, 1); assert.equal(w.until, now + HUB.GLOW_MS);
  now += HUB.GLOW_MS; assert.ok(R.tick(w, now));
  assert.equal(w.glow, 0);
  assert.ok(w.star.live);
  const claim = { ...blank(), a: 1, w: w.star.n };
  R.reduce(w, { ...claim, a: 2 }, blank(), { seatId: 3, now });
  assert.ok(w.star.live, 'only a drone can take the star');
  R.reduce(w, claim, blank(), { seatId: 3, now });
  R.reduce(w, claim, blank(), { seatId: 1, now });
  assert.equal(w.star.by, 3);
  for (let i = 0; i < 50; i++) {
    now += HUB.STAR_LIFE_MS; R.tick(w, now);
    for (let c = 0; c < 3; c++) { const p = starToSeat(w.star, c); assert.ok(Math.hypot(p.x - ARENA.x, p.z - ARENA.z) < T.droneArenaM); }
  }
  assert.ok(JSON.stringify(w).length < 400);
});

// In-memory hub joining real tables.
function hub() {
  const h = { now: 5000, w: room.shared.initial(77), cl: [], next: 1 };
  const view = () => JSON.parse(JSON.stringify({ shared: h.w, members: h.cl.map(c => ({ seatId: c.id, name: 'Guest-' + c.id, online: c.online, state: c.prev })) }));
  h.push = () => { const v = view(); for (const c of h.cl) if (c.online) c.table.view(v, c.id); };
  h.sync = () => { room.shared.presence(h.w, h.cl.map(c => ({ seatId: c.id, online: c.online })), h.now); h.push(); };
  h.join = () => {
    const c = { id: h.next++, online: true, prev: null, me: actor(), log: [] };
    c.table = new Table(c.me, [actor({ lane: 1 }), actor({ lane: 2 })], { emit: (type, d) => c.log.push({ type, d }) });
    c.table.now = () => h.now;
    h.cl.push(c); h.sync(); return c;
  };
  h.leave = c => { h.cl.splice(h.cl.indexOf(c), 1); c.table.clearPeers(); h.sync(); };
  h.run = sec => {
    for (let i = 0; i < Math.round(sec / DT); i++) {
      h.now += DT * 1000;
      for (const c of h.cl) {
        c.bot?.update(DT); c.me.update(DT);
        for (const e of c.me.events) { c.bot?.onEvent(e); c.table.onMine(e); }
        c.me.events.length = 0; c.table.update(DT);
      }
      if (i % 12 === 0) {
        room.shared.tick(h.w, h.now);
        for (const c of h.cl) {
          const s = c.table.enc.encode(c.me, { score: 100 * c.id, goals: 2 });
          assert.ok(room.validate(s, c.prev), JSON.stringify(s));
          room.shared.reduce(h.w, s, c.prev, { seatId: c.id, now: h.now }); c.prev = s;
        }
        h.push();
      }
    }
  };
  h.saw = (c, type) => c.log.filter(e => e.type === type);
  return h;
}
const peerOf = c => c.table.seats.find(s => s.kind === 'peer');

test('players see each other do the same interactions', () => {
  const h = hub(), a = h.join(), b = h.join();
  h.run(0.3);
  assert.equal(a.table.peers, 1); assert.equal(peerOf(a).name, 'Guest-2'); assert.equal(peerOf(a).score, 200);
  assert.equal(a.table.seats.filter(s => s.kind === 'bot').length, 1);
  const seen = peerOf(b).actor;
  a.me.use('lamp'); h.run(2.5); assert.ok(seen.lampOn);
  a.me.use('drawer'); h.run(3); assert.ok(seen.drawerOpen);
  a.me.use('mug'); h.run(2.5); assert.equal(seen.holding, 'mug');
  a.me.primary(); h.run(3); assert.equal(seen.stats.sips, 1);
  a.me.use('ball'); h.run(4); assert.equal(seen.holding, 'ball');
  a.bot = new Bot(a.me, { plan: [{ obj: 'ball', count: 3 }], rand: rng(1), delay: 0 });
  a.bot.stage = 'act'; a.bot.step = a.bot.plan[0];
  h.run(6); assert.equal(seen.stats.catches, 3);
  a.bot = null; h.run(2);
  a.me.use('pad'); h.run(3);
  assert.equal(seen.holding, 'pad');
  a.me.input.lx = 1; h.run(0.5);
  assert.ok(seen.pad.lx > 0.8);
  a.me.input.lx = 0; a.me.press(3); h.run(1.5);
  assert.equal(seen.stats.flips, 1);
  assert.ok(seen.drone.pos.distanceTo(a.me.drone.pos) < 0.05);
  a.me.putDown(); h.run(3);
  assert.equal(seen.holding, null);
});

test('a missed catch is replayed as a miss', () => {
  const h = hub(), a = h.join(), b = h.join();
  a.me.use('ball'); h.run(3); a.me.primary(); h.run(5);
  const seen = peerOf(b).actor;
  assert.ok(h.saw(b, 'peer').some(e => e.d.e.type === 'miss' && e.d.seat.kind === 'peer'));
  assert.equal(seen.holding, null); assert.equal(seen.ballState, 'rest');
});

test('late joiners get the current table without replaying old actions', () => {
  const a = actor(), enc = new Encoder();
  const run = sec => { for (let i = 0; i < sec / DT; i++) { a.update(DT); for (const e of a.events) enc.onEvent(e, a); a.events.length = 0; } };
  a.use('lamp'); run(2); a.use('mug'); run(2.5); a.primary(); run(3);
  const b = actor(), p = new Puppet(b);
  p.receive(enc.encode(a));
  for (let i = 0; i < 120; i++) p.update(DT);
  assert.ok(b.lampOn); assert.equal(b.holding, 'mug'); assert.ok(b.ready);
  assert.equal(b.stats.sips, 0);
});

test('shared glow, the star race and waving back', () => {
  const h = hub(), a = h.join(), b = h.join();
  h.run(0.3);
  a.me.use('wave'); h.run(1);
  assert.ok(h.saw(b, 'invite').some(e => e.d.kind === 'wave'));
  b.me.use('wave'); h.run(1);
  assert.ok(h.saw(a, 'together').length && h.saw(b, 'together').length);

  for (let i = 0; i < 6; i++) { a.table.credit(4); h.run(0.2); }
  assert.equal(h.saw(b, 'glow').length, 1);
  assert.ok(b.table.glowing);

  a.me.use('pad'); b.me.use('pad'); h.run(6);
  assert.ok(h.w.star.live);
  assert.ok(h.saw(a, 'starUp').length);
  a.me.drone.pos.copy(a.table.starAt); h.run(0.5);
  assert.equal(h.saw(a, 'star')[0].d.mine, true);
  assert.equal(h.saw(b, 'star')[0].d.who.seatId, a.id);
});

test('seating is consistent, and leaving hands the seat back to a companion', () => {
  const h = hub(), a = h.join(), b = h.join(), c = h.join();
  h.run(0.3);
  assert.equal(a.table.peers, 2);
  // b sits on a's right, so a sits on b's left
  assert.equal(a.table.seats.find(s => s.seatId === b.id).i + b.table.seats.find(s => s.seatId === a.id).i, 3);
  h.leave(c); h.run(0.2);
  assert.equal(a.table.peers, 1);
  assert.equal(h.saw(a, 'leave').length, 1);
  assert.equal(a.table.seats.filter(s => s.kind === 'bot').length, 1);
  h.leave(a);
  assert.equal(a.table.live, false);
  assert.ok(a.table.seats.every(s => s.kind === 'bot'));
});

test('offline table: companions, glow and star work without a network', () => {
  const me = actor(), log = [];
  const t = new Table(me, [actor({ lane: 1 }), actor({ lane: 2 })], { emit: (type, d) => log.push({ type, d }) });
  const run = sec => { for (let i = 0; i < sec / DT; i++) { me.update(DT); for (const e of me.events) t.onMine(e); me.events.length = 0; t.update(DT); } };
  run(10);
  assert.ok(log.some(e => e.type === 'peer' && e.d.e.type === 'start'));
  assert.ok(t.star.live);
  t.credit(T.glowGoal);
  assert.ok(t.glowing && log.some(e => e.type === 'glow'));
  run(T.glowSec + 0.1); assert.ok(!t.glowing);
  t.setCompanions(false);
  assert.ok(t.seats.every(s => s.kind === 'empty'));
  const L = new LocalTable(rng(1));
  assert.equal(L.claim(1), false); L.spawn(); assert.ok(L.claim(-1)); assert.equal(L.claim(1), false);
  for (let i = 0; i < 3; i++) { const p = ARENA.clone().set(0.2, 1, -0.4); assert.ok(toSeat(i, toWorld(i, p)).distanceTo(p) < 1e-9); }
});

function fakeClient() {
  const c = { playerId: 'me', joins: [], sent: [], left: 0, fail: null, now: () => 0 };
  c.onStatus = f => { c.status = f; };
  c.joinLive = async (mode, o) => {
    c.joins.push(o);
    if (c.fail) throw c.fail;
    if (c.gate) await c.gate;
    return { send: s => { c.sent.push(s); return true; }, leave: () => { c.left++; } };
  };
  return c;
}
const flush = () => new Promise(r => setImmediate(r));

test('live adapter: joins, dedupes, clears on loss, leaves on pause', async () => {
  const c = fakeClient(), log = [];
  const n = live(c, { view: (v, id) => log.push('view' + id), clear: () => log.push('clear'), status: s => log.push(s) });
  n.play(); n.play(); await flush();
  assert.equal(c.joins.length, 1); assert.ok(n.seated);
  c.joins[0].onView({ members: [{ online: true, playerId: 'me', seatId: 4 }] });
  assert.deepEqual(log.slice(-2), ['live', 'view4']);
  n.send({ a: 1 }); n.send({ a: 1 }); n.send({ a: 2 });
  assert.equal(c.sent.length, 2);
  c.status('retrying');
  assert.deepEqual(log.slice(-2), ['clear', 'offline']);
  n.send({ a: 2 }); assert.equal(c.sent.length, 3, 'resends after reconnecting');
  n.pause(); assert.equal(c.left, 1); assert.ok(!n.seated);
  c.joins[0].onView({ members: [{ online: true, playerId: 'me', seatId: 4 }] });
  assert.equal(log.at(-1), 'offline', 'stale views are ignored');
  n.close();
});

test('live adapter: releases a late handshake, retries failures, stops on replacement', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const c = fakeClient();
  const n = live(c, { view() {}, clear() {}, status() {} });
  let open; c.gate = new Promise(r => { open = r; });
  n.play(); n.pause(); open(); c.gate = null; await flush();
  assert.equal(c.left, 1); assert.ok(!n.seated);
  c.fail = { code: 'busy' };
  n.play(); await flush();
  assert.equal(c.joins.length, 2);
  c.fail = null; t.mock.timers.tick(T.retryMs); await flush();
  assert.equal(c.joins.length, 3); assert.ok(n.seated);
  c.joins[2].onClose('replaced');
  t.mock.timers.tick(T.maxRetryMs * 2); n.play(); await flush();
  assert.equal(c.joins.length, 3);
  n.close();
});
