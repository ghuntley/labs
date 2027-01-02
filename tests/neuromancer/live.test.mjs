// Shared rules for the Link and the co-op raid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, initial, presence, tick, reduce, validState, validEvent, blank, validSave, LIMITS } from '../../games/neuromancer/core/net.js';
import { Raid, LocalHub, blankState } from '../../games/neuromancer/core/raid.js';
import { coursePilot } from '../../games/neuromancer/core/course.js';
import { pack, Link } from '../../games/neuromancer/js/live.js';
globalThis.addEventListener ??= () => {};

function room(n = 2) {
  const w = initial(42), R = { w, now: 1000, prev: {}, s: {} };
  presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), R.now);
  R.send = (id, o = {}) => {
    const s = { ...(R.s[id] || blankState()), ...o }; assert.ok(validState(s, R.prev[id]));
    reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.s[id] = R.prev[id] = s; return s;
  };
  R.wait = ms => { R.now += ms; tick(w, R.now); };
  for (let i = 1; i <= n; i++) R.send(i);
  return R;
}
const clear = (R, id) => { for (const [f, hp] of R.w.raid.foes.slice()) { R.wait(2000); R.send(id, { r: R.w.raid.r, h: [f, hp] }); } };
const burn = (R, id) => { const l = R.w.raid.layer; while (R.w.raid.layer === l) { R.wait(2000); R.send(id, { r: R.w.raid.r, d: R.s[id].d + 400 }); } };

test('state, events and saves are strictly bounded', () => {
  const s = blankState(); assert.ok(validState(s));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, z: 1001 }, { ...s, p: [0, 0, 0] }, { ...s, p: [0.5, 0, 0, 0] }, { ...s, f: 16 }, { ...s, h: [1, -1] }, { ...s, l: '1' }]) assert.ok(!validState(bad));
  assert.ok(!validState(s, { ...s, d: 5 }), 'counters only rise');
  const wild = pack({ z: 5e9, p: [1e9, -1e9, NaN, 0.4], f: 99, l: 5e12, r: -3, d: 1e12, h: [1e12, 1e12], c: 1e12 });
  assert.ok(validState(wild)); assert.ok(JSON.stringify(wild).length < 256);
  assert.ok(validEvent({ n: 1, e: 3 })); assert.ok(!validEvent({ n: 1, e: 4 })); assert.ok(!validEvent({ n: 1, e: 0 }, { n: 1 }));
  assert.ok(validSave(blank())); assert.ok(validSave({ ...LIMITS })); assert.ok(!validSave({ ...blank(), ch: 24 })); assert.ok(!validSave({ ch: 1 }));
});

test('objectives charge the Link and trigger one surge', () => {
  const R = room();
  R.send(1, { l: 100 }); assert.equal(R.w.link, N.linkCap);
  for (let i = 1; i <= 3; i++) R.send(2, { l: i * 3 });
  assert.equal(R.w.surges, 1); assert.ok(R.w.surge > R.now);
  R.send(2, { l: 20 }); assert.equal(R.w.surges, 1);
  R.now += N.surgeMs; assert.ok(tick(R.w, R.now)); assert.equal(R.w.link, 0); assert.equal(R.w.surge, 0);
});

test('sentries shield the core and damage is rate limited', () => {
  const R = room(); R.send(1, { z: N.raidZone }); R.send(2, { z: N.raidZone });
  const raid = R.w.raid; assert.equal(raid.foes.length, 2);
  R.send(1, { r: raid.r }); R.send(1, { d: 100 }); assert.equal(raid.hp, raid.max);
  const [f, hp] = raid.foes[0];
  R.send(1, { h: [f, 30] }); R.send(1, { h: [f, 30] }); assert.equal(raid.foes[0][1], hp - 30, 'repeats are free');
  R.send(2, { r: raid.r, h: [f, 50] }); assert.equal(raid.foes.length, 1);
  assert.equal(R.w.seats[0].score, 30); assert.equal(R.w.seats[1].score, 250);
  clear(R, 1); R.wait(5000); R.send(1, { d: 100000 }); assert.equal(raid.hp, raid.max - N.burst);
});

test('a full raid is won, deepens, can time out and dissolves', () => {
  const R = room(); R.send(1, { z: N.raidZone }); R.send(2, { z: N.raidZone });
  R.wait(2000); const [c] = R.w.raid.caches[0];
  R.send(1, { r: 1, c }); R.send(2, { r: 1, c }); assert.equal(R.w.seats[0].score, 300); assert.equal(R.w.seats[1].score, 0, 'a cache goes to one raider');
  for (let i = 0; i < N.layers; i++) { clear(R, 1); burn(R, 2); }
  assert.equal(R.w.raid.st, 1); assert.ok(R.w.seats.every(s => s.score >= 4500));
  R.wait(N.restMs); assert.equal(R.w.raid.depth, 2); assert.equal(R.w.raid.r, 2);
  R.wait(N.raidMs); assert.equal(R.w.raid.st, 2);
  R.send(1, { z: 3 }); assert.ok(R.w.raid); R.send(2, { z: 3 }); assert.equal(R.w.raid, null);
});

test('the offline raid can be won alongside AI wingmen', () => {
  const r = new Raid(), h = new LocalHub(), seen = [];
  for (let t = 0; t < 260 && !seen.includes('won'); t += 1 / 30) { r.step(1 / 30, coursePilot(r.c)); r.c.events.length = 0; h.step(1 / 30, r.state); r.sync(h.w, 1); seen.push(...r.events.splice(0).map(e => e.type)); }
  assert.ok(seen.includes('won'), seen.join()); assert.ok(h.w.seats.every(s => s.score > 0));
  r.c.safe = 0; r.c.hp = 5; r.c.hurt(50); r.step(1 / 30, {}); assert.ok(r.down > 0);
  for (let i = 0; i < 100; i++) r.step(1 / 30, {}); assert.equal(r.c.hp, 100);
});

test('the client link joins, tracks peers and leaves cleanly', async () => {
  const w = initial(1), got = [], sent = []; let cb, left = 0;
  const view = (peers = []) => ({ roomId: 'r', shared: structuredClone(w), members: [{ playerId: 'me', seatId: 1, online: true, state: { ...blankState(), l: 4 } }, ...peers] });
  const link = new Link({ surge: () => got.push('surge'), signal: (p, t) => got.push(t) });
  link.attach(); assert.equal(link.status, 'connecting');
  link.setClient({ playerId: 'me', onStatus() {}, joinLive: async (m, o) => { cb = o; return { view: view(), send: s => sent.push(s), emit: e => sent.push(e), leave: () => left++ }; } });
  await new Promise(r => setTimeout(r));
  assert.ok(link.live); assert.equal(sent[0].l, 4, 'resumes counters');
  link.state.z = 5; w.surges = 1;
  cb.onView(view([{ playerId: 'o', seatId: 2, online: true, name: 'Guest-77', state: { ...blankState(), z: 5 } }]));
  assert.equal(link.here()[0].name, 'Cowboy 77'); cb.onEvent({ n: 1, e: 0 }, 2);
  assert.deepEqual(got, ['surge', 'Over here']);
  link.leave(); assert.equal(left, 1); assert.equal(link.status, 'off'); assert.equal(link.peers.size, 0);
});
