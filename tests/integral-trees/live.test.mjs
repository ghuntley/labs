import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/integral-trees/core/net.js';
import { T } from '../../games/integral-trees/core/tuning.js';
import { War } from '../../games/integral-trees/core/war.js';
import { Link, enqueue, peerName } from '../../games/integral-trees/js/live.js';

globalThis.addEventListener ??= () => {};
const seats = n => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
const copy = o => JSON.parse(JSON.stringify(o));

/** A hub room with mirrored clients, wired the way the link wires them. */
function room(n = 2) {
  N._reset();
  const R = { w: N.initial(99), now: 1000, cl: [] };
  N.presence(R.w, seats(n), R.now);
  for (const { seatId } of seats(n)) {
    const c = { id: seatId, q: [], n: 0, prev: null, ev: [] };
    c.m = new N.Mirror(copy(R.w.m), seatId, x => enqueue(c.q, x, 0));
    c.put = (o = {}) => {
      const me = c.m.sim.me, q = c.q.splice(0, T.maxCmds); c.n += q.length;
      const s = { p: N.packPose(me), f: N.packFlags(me), c: [1, 0], g: c.m.serial, l: Math.max(0, me.life), n: c.n, q, ...o };
      assert.ok(N.validState(s, c.prev), JSON.stringify(s)); N.reduce(R.w, s, c.prev, { seatId, now: R.now }); c.prev = s; return s;
    };
    R.cl.push(c);
  }
  R.run = (s, each) => {
    for (let i = 0; i < Math.round(s * 20); i++) {
      R.now += 50; each?.();
      for (const c of R.cl) { c.m.sim.step(0.05); c.ev.push(...c.m.sim.events.splice(0)); if (i % 2 === 0) c.put(); }
      if (N.tick(R.w, R.now)) { const snap = copy(R.w.m); for (const c of R.cl) { c.m.adopt(snap); for (const o of R.cl) if (o !== c && o.prev) c.m.peer(o.id, o.prev); } }
    }
  };
  return R;
}

test('the wire format is strict and fits in 256 bytes', () => {
  const ok = { p: [-9000, -9000, -9000, -2000, -2000, -2000, -100, -100, -100, -100], f: 255, c: [2, 2], g: 999999, l: 999999, n: 5, q: Array(5).fill([N.OP.HIT, 60, 200]) };
  assert.ok(N.validState(ok, null));
  assert.ok(JSON.stringify({ ...ok, n: 99999 }).length <= 256);
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, p: ok.p.slice(1) }, { ...ok, p: [9001, ...ok.p.slice(1)] }, { ...ok, f: 256 }, { ...ok, c: [3, 0] }, { ...ok, c: [0, 3] },
    { ...ok, n: 6 }, { ...ok, q: [...ok.q, [3, 0, 0]], n: 6 }, { ...ok, n: 1, q: [[N.OP.HIT, 1, 201]] }, { ...ok, n: 1, q: [[9, 0, 0]] }, { ...ok, n: 1, q: [[N.OP.TEAM, 2, 0]] }]) assert.ok(!N.validState(bad, null), JSON.stringify(bad));
  assert.ok(!N.validState({ ...ok, n: 4, q: [] }, ok), 'counters never run back');
  assert.deepEqual(N.readPose([10, 20, 30, 0, 0, 0, 0, 0, 0, 0]), { p: [1, 2, 3], v: [0, 0, 0], q: [0, 0, 0, 1] });
});

test('a room sleeps while one rider is alone and wakes for two', () => {
  N._reset(); const w = N.initial(5);
  N.presence(w, seats(1), 0); assert.equal(w.on, 0); assert.equal(N.tick(w, 100), false);
  N.reduce(w, { p: Array(10).fill(0), f: 0, c: [2, 1], g: 0, l: 0, n: 0, q: [] }, null, { seatId: 1, now: 0 });
  N.presence(w, seats(2), 200); assert.equal(w.on, 1); assert.equal(w.m.a, 1, 'the first rider picks the field');
  const me = new N.Mirror(w.m, 1, () => {}).sim.me; assert.equal(me.cls, 'heavy');
  const g = w.m.g; N.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: false }], 300); assert.equal(w.on, 0); assert.equal(N._awake(), 0);
  N.presence(w, seats(2), 400); assert.notEqual(w.m.g, g);
  N.presence(w, [], 500); assert.equal(N._awake(), 0);
});

test('only a few matches run on the hub at once', () => {
  N._reset(); const ws = Array.from({ length: N.MAX_AWAKE + 1 }, (_, i) => N.initial(i));
  for (const w of ws) N.presence(w, seats(2), 0);
  assert.equal(ws.filter(w => w.on).length, N.MAX_AWAKE);
  N.presence(ws[0], [], 10); assert.ok(N.tick(ws.at(-1), 6000)); assert.equal(ws.at(-1).on, 1);
  N._reset();
});

test('riders see each other move and fire', () => {
  const R = room(), [a, b] = R.cl; const start = [...a.m.sim.me.p];
  R.run(2, () => { a.m.sim.me.in.my = 1; a.m.sim.me.in.fire = true; });
  const seen = b.m.players.find(p => p.seat === 1);
  assert.ok(seen.p[1] > start[1] + 20); assert.ok(Math.abs(seen.p[1] - a.m.sim.me.p[1]) < 10);
  assert.ok(b.ev.some(e => e.k === 'fire' && e.id === seen.id));
  assert.notEqual(a.m.sim.me.team, b.m.sim.me.team);
});

test('hits are claimed within a budget, applied once, and credited by the hub', () => {
  const R = room(), [a, b] = R.cl; R.run(T.spawnShieldS + 0.2);
  const foe = a.m.players.find(p => p.seat === 2), friend = a.m.players.find(p => p.team === a.m.sim.me.team && !p.human);
  a.m.report(friend, 100); a.m.report(foe, 40);
  const s = a.put(); N.reduce(R.w, s, s, { seatId: 1, now: R.now });
  R.run(0.3);
  assert.equal(Math.round(b.m.sim.me.hp), b.m.sim.me.max - 40); assert.ok(b.ev.some(e => e.k === 'hurt'));
  assert.ok(a.m.sim.get(friend.id).hp > friend.max - 60);
  a.m.report(foe, 150); R.run(0.3);
  assert.ok(!b.m.sim.me.alive); assert.equal(a.m.sim.me.kills, 1); assert.ok(a.ev.some(e => e.k === 'kill' && e.by === a.m.sim.me.id));
  R.run(T.respawnS + 0.5); assert.ok(b.m.sim.me.alive); assert.equal(b.m.sim.me.hp, b.m.sim.me.max);
  // a flood of claims is capped
  const g = a.m.gen(1 - a.m.sim.me.team); for (let i = 0; i < 5; i++) a.m.report(g, 200); a.put(); R.run(0.2);
  assert.ok(g.alive && g.hp < T.genHp);
});

test('impossible jumps are refused', () => {
  const R = room(), [a] = R.cl; R.run(0.5); const me = a.m.sim.me, at = [...me.p];
  me.p = [at[0], at[1] + 400, at[2]]; R.run(0.5); assert.ok(Math.abs(me.p[1] - at[1]) < 5);
});

test('orders, loadouts and sides cross the wire', () => {
  const R = room(3), [a, b, c] = R.cl; R.run(0.3);
  a.m.order(a.m.sim.me, 2); a.m.setClass(a.m.sim.me, 'heavy'); R.run(0.4);
  assert.ok(c.ev.some(e => e.k === 'call' && e.c === 'help')); assert.equal(a.m.sim.me.cls, 'heavy');
  const t = b.m.sim.me.team; b.m.setTeam(1 - t); R.run(0.4); assert.equal(b.m.sim.me.team, t, 'no stacking');
  c.m.setTeam(1 - c.m.sim.me.team); R.run(0.4); assert.equal(c.m.sim.me.team, t); assert.equal(c.m.players.length, 10);
});

test('a shared match runs to its end within bounds', () => {
  const R = room(); let most = 0;
  for (let i = 0; i < 60; i++) { R.run(1); most = Math.max(most, JSON.stringify(R.w.m).length); }
  assert.ok(most < 2500, `snapshot ${most} bytes`);
  assert.ok(R.cl[0].ev.some(e => e.k === 'flag' || e.k === 'kill'));
  assert.deepEqual(R.cl[0].m.score, R.cl[1].m.score);
});

test('the link queues commands, joins a shared match and falls back to solo', async () => {
  const q = []; enqueue(q, [N.OP.HIT, 3, 50], 0); enqueue(q, [N.OP.HIT, 3, 60], 0); enqueue(q, [N.OP.HIT, 3, 150], 0); enqueue(q, [N.OP.HIT, 3, 10], 2);
  assert.deepEqual(q, [[1, 3, 110], [1, 3, 150], [1, 3, 10]]);
  for (let i = 0; i < 60; i++) enqueue(q, [N.OP.USE, 0, 0], 0); assert.equal(q.length, 40);
  assert.equal(peerName('Guest-ab12'), 'Rider ab12');

  N._reset(); const w = N.initial(8); N.presence(w, seats(1), 0);
  let cb, left = 0, state = null, status; const sent = [];
  const view = n => ({ roomId: 'r', shared: copy(w), members: seats(n).map(s => ({ ...s, playerId: 'p' + s.seatId, name: 'Guest-' + s.seatId, seq: 1, state: s.seatId === 1 ? state : null })) });
  const client = { playerId: 'p1', onStatus: f => { status = f; }, joinLive: async (mode, o) => { assert.equal(mode, N.MODE); cb = o; return { view: view(1), send: s => { assert.ok(N.validState(s, state)); N.reduce(w, s, state, { seatId: 1, now: 100 }); state = s; sent.push(s); return true; }, leave: () => left++ }; } };
  const link = new Link(), war = new War({ seed: 1, cls: 'light', arena: 2 });
  link.attach(war); assert.equal(link.status, 'connecting');
  link.setClient(client); await new Promise(r => setImmediate(r));
  assert.equal(link.status, 'live'); assert.ok(!war.mirror); assert.equal(sent.length, 1);
  N.presence(w, seats(2), 100); cb.onView(view(2));
  assert.ok(war.mirror); assert.equal(war.arenaI, 2); assert.equal(war.humans, 2);
  war.order(0); link.update(0.2); assert.equal(sent.at(-1).q.length, 1);
  link.update(0.2); assert.equal(sent.at(-1).n, 1, 'resent until confirmed');
  N.tick(w, 300); cb.onView(view(2)); assert.equal(link.queue.length, 0);
  status('retrying'); assert.ok(!war.mirror); assert.equal(link.status, 'retrying');
  cb.onView(view(2)); assert.ok(war.mirror);
  link.leave(); assert.equal(left, 1); assert.ok(!war.mirror); assert.equal(link.status, 'off');
  N._reset();
});
