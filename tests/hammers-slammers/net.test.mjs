// Shared rules for the regiment net and the joint operation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, FOES, initial, presence, tick, reduce, validState, validEvent, blankState, blank, validSave, LIMITS } from '../../games/hammers-slammers/core/net.js';
import { Operation, LocalHub, Peers } from '../../games/hammers-slammers/core/op.js';
import { UNITS } from '../../games/hammers-slammers/core/units.js';
import { Bot } from '../../games/hammers-slammers/core/bot.js';
import { pack, Link } from '../../games/hammers-slammers/js/live.js';
globalThis.addEventListener ??= () => {};

function room(n = 2) {
  const w = initial(42), R = { w, now: 1000, prev: {}, s: {} };
  R.seats = k => presence(w, Array.from({ length: k }, (_, i) => ({ seatId: i + 1, online: true })), R.now);
  R.seats(n);
  R.send = (id, o = {}) => {
    const s = { ...(R.s[id] || blankState()), ...o }; assert.ok(validState(s, R.prev[id]));
    reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.s[id] = R.prev[id] = s; return s;
  };
  R.wait = ms => { for (let t = 0; t < ms; t += N.stepMs) { R.now += N.stepMs; tick(w, R.now); } };
  R.join = id => { R.send(id, { z: N.opZone, f: 1 }); R.send(id, { r: w.op.r }); };
  R.kill = id => { const [f, , hp] = w.op.foes[0]; R.wait(1000); w.seats[id - 1].budget = 5000; R.send(id, { h: [f, hp, 0, 0, 0, 0] }); };
  for (let i = 1; i <= n; i++) R.send(i);
  return R;
}

test('state, events and saves are validated and bounded', () => {
  const s = blankState(); assert.ok(validState(s));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, z: 101 }, { ...s, p: [0, 0, 0] }, { ...s, p: [0.5, 0, 0, 0] }, { ...s, f: 4 }, { ...s, h: [1, -1, 0, 0, 0, 0] }, { ...s, k: '1' }]) assert.ok(!validState(bad));
  assert.ok(!validState(s, { ...s, k: 5 }), 'counters only rise');
  const wild = pack({ z: 5e9, p: [-1e9, -1e9, -1e9, -1e9], f: 99, k: 5e12, r: 5e12, h: Array(6).fill(1e12) });
  assert.ok(validState(wild)); assert.ok(JSON.stringify(wild).length < 256);
  assert.ok(validState(pack({ ...s, p: [NaN, Infinity, 0.4, -0.4] })));
  const e = { n: 1, e: 6, t: [0, -3000, 3000] };
  assert.ok(validEvent(e)); assert.ok(!validEvent({ ...e, e: 7 })); assert.ok(!validEvent(e, { n: 1 })); assert.ok(!validEvent({ ...e, t: [0, 0] }));
  assert.ok(validSave(blank())); assert.ok(validSave({ ...LIMITS })); assert.ok(!validSave({ ...blank(), ch: 64 })); assert.ok(!validSave({ ch: 1 }));
  for (const [t] of FOES) assert.ok(UNITS[t]?.speed, t);
});

test('kills from anyone charge the net and trigger one combined fire mission', () => {
  const R = room();
  R.send(1, { k: 100 }); assert.equal(R.w.net, N.cap);
  for (let i = 1; i <= 5; i++) R.send(2, { k: i * 4 });
  assert.equal(R.w.surges, 1); assert.ok(R.w.surge > R.now);
  R.send(2, { k: 40 }); assert.equal(R.w.surges, 1);
  R.now += N.surgeMs; assert.ok(tick(R.w, R.now)); assert.equal(R.w.net, 0); assert.equal(R.w.surge, 0);
  const w = initial(1); presence(w, [{ seatId: 1, online: true }], 0); reduce(w, { ...blankState(), k: 50 }, null, { seatId: 1, now: 0 });
  assert.equal(w.net, 0, 'the first sample only sets a baseline');
});

test('damage in an operation is shared, counted once and rate limited', () => {
  const R = room(); R.join(1); R.join(2);
  const O = R.w.op; assert.equal(O.max, N.baseHp + N.basePer);
  R.wait(4400); const [f, , hp] = O.foes[0];
  R.send(1, { h: [f, 40, 0, 0, 0, 0] }); R.send(1); assert.equal(O.foes[0][2], hp - 40, 'repeats are free');
  R.send(2, { r: 99, h: [f, 40, 0, 0, 0, 0] }); assert.equal(O.foes[0][2], hp - 40, 'stale rounds are ignored');
  R.send(2, { r: O.r, h: [f, hp, 0, 0, 0, 0] }); assert.ok(!O.foes.some(q => q[0] === f));
  assert.equal(R.w.seats[0].score, 10); assert.ok(R.w.seats[1].score > FOES[0][5]);
  R.wait(1000); const g = O.foes[0]; g[2] = g[3] = 5000; R.w.seats[0].budget = N.burst;
  R.send(1, { h: [g[0], 5000, 0, 0, 0, 0] }); assert.equal(g[2], 5000 - N.burst);
});

test('a full operation is won, deepens, can be lost and dissolves', () => {
  const R = room(); R.join(1); R.join(2);
  for (let i = 0; i < 400 && R.w.op.st === 0; i++) { if (R.w.op.foes.length) R.kill(1 + (i % 2)); else R.wait(1000); }
  assert.equal(R.w.op.st, 1); assert.equal(R.w.op.wave, N.waves); assert.ok(R.w.seats.every(s => s.score > 3000));
  R.wait(N.restMs + 200); assert.equal(R.w.op.depth, 2); assert.equal(R.w.op.r, 2); assert.equal(R.w.seats[0].score, 0);
  for (let i = 0; i < 500 && R.w.op.st === 0; i++) { R.wait(1000); assert.ok(R.w.op.foes.length <= N.maxFoes); }
  assert.equal(R.w.op.st, 2, 'an undefended firebase falls');
  R.send(1, { z: 3 }); assert.ok(R.w.op); R.send(2, { z: 3 }); assert.equal(R.w.op, null);
});

test('a full room keeps the shared world small', () => {
  const R = room(N.seats); for (let i = 1; i <= N.seats; i++) R.join(i);
  R.w.op.wave = 5; R.w.op.paid = 1; R.w.op.max = R.w.op.hp = 1e9; R.wait(30000);
  assert.equal(R.w.op.foes.length, N.maxFoes);
  for (let i = 1; i <= N.seats; i++) for (const f of R.w.op.foes) R.send(i, { h: [f[0], 1, 0, 0, 0, 0] });
  assert.ok(JSON.stringify(R.w).length < 6000, `${JSON.stringify(R.w).length}`);
  R.seats(0); assert.equal(R.w.op, null);
});

test('the offline operation can be won alongside AI wingmen', () => {
  const O = new Operation(), H = new LocalHub(), B = new Bot(O.sim), seen = []; O.setBots(2);
  for (let t = 0; t < 480 && !seen.includes('won') && !seen.includes('lost'); t += 1 / 30) {
    B.update(1 / 30); const s = O.report(); assert.ok(validState(s));
    O.sync(H.step(1 / 30, s), 1, H.now); O.update(1 / 30); O.sim.events.length = 0;
    seen.push(...O.events.splice(0).map(e => e.t));
  }
  assert.equal(seen.at(-1), 'won', seen.join()); assert.ok(O.score > 0);
  O.sim.kill(O.sim.player, null); assert.equal(O.report().f, 0);
  for (let i = 0; i < 160; i++) O.update(1 / 30); assert.ok(O.sim.player.alive, 'redeploys');
  O.setBots(0); assert.equal(O.bots.length, 0);
  O.bind(blankState()); assert.equal(O.map.size, 0); assert.equal(O.state.z, N.opZone);
});

test('other commanders glide toward their reported place', () => {
  const O = new Operation(), P = new Peers(O.sim, O.c), s = { ...blankState(), z: N.opZone, f: 3, p: [100, 0, 0, 0] };
  P.sync([{ id: 2, name: 'Cmdr 2', color: '#fff', s }]); const u = P.map.get(2);
  assert.equal(u.type, 'car'); assert.equal(u.x, O.c.x + 10);
  assert.equal(O.sim.damage(u, 100, { team: 1, x: 0, z: 0, def: {} }), 0);
  P.sync([{ id: 2, s: { ...s, p: [200, 0, 0, 0] } }]); P.update(0.05); assert.ok(u.x > O.c.x + 10 && u.x < O.c.x + 20);
  P.clear(); assert.ok(!u.alive && !P.map.size);
});

test('the client link joins, tracks peers and leaves cleanly', async () => {
  const w = initial(1), got = [], sent = []; let cb, left = 0;
  const view = (peers = []) => ({ roomId: 'r', shared: structuredClone(w), members: [{ playerId: 'me', seatId: 1, online: true, state: { ...blankState(), k: 4 } }, ...peers] });
  const link = new Link({ surge: () => got.push('surge'), event: (p, e) => got.push(e.e), lost: () => got.push('lost') });
  link.attach(); assert.equal(link.status, 'connecting');
  link.setClient({ playerId: 'me', onStatus() {}, joinLive: async (m, o) => { cb = o; return { view: view(), send: s => sent.push(s), emit: e => sent.push(e), leave: () => left++ }; } });
  await new Promise(r => setTimeout(r));
  assert.ok(link.live); assert.equal(sent[0].k, 4, 'resumes counters');
  link.state.z = 5; w.surges = 1;
  cb.onView(view([{ playerId: 'o', seatId: 2, online: true, name: 'Guest-77', state: { ...blankState(), z: 5 } }]));
  assert.equal(link.here()[0].name, 'Cmdr 77'); assert.equal(link.count, 2); cb.onEvent({ n: 1, e: 2, t: [0, 0, 0] }, 2);
  link.emit(4, { x: 1e6, y: 2.5, z: -3 }); assert.ok(validEvent(sent.at(-1)));
  link.leave(); assert.equal(left, 1); assert.equal(link.status, 'off'); assert.equal(link.peers.size, 0);
  assert.deepEqual(got, ['surge', 2, 'lost']);
});
