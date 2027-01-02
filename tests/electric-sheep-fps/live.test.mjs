// Shared rules for Fusion and the Night Sweep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, ROSTER, F_DOWN, EV_FOES, initial, presence, tick, reduce, validState, validEvent, blank, validSave, LIMITS, packFoes, unpackFoes } from '../../games/electric-sheep-fps/core/net.js';
import { Sweep, LocalHub, Peer, SITES, blankState, pose } from '../../games/electric-sheep-fps/core/sweep.js';
import { level } from '../../games/electric-sheep-fps/core/levels.js';
import { idleInput } from '../../games/electric-sheep-fps/core/sim.js';
import { Bot } from '../../games/electric-sheep-fps/core/bot.js';
import { FOES, T } from '../../games/electric-sheep-fps/core/tuning.js';
import { pack } from '../../games/electric-sheep-fps/js/live.js';

function room(n = 2) {
  const w = initial(42), R = { w, now: 1000, prev: {}, s: {} };
  R.seats = k => presence(w, Array.from({ length: k }, (_, i) => ({ seatId: i + 1, online: true })), R.now); R.seats(n);
  R.send = (id, o = {}) => { const s = { ...(R.s[id] || blankState()), ...o }; assert.ok(validState(s, R.prev[id])); reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.s[id] = R.prev[id] = s; return s; };
  R.wait = ms => { R.now += ms; tick(w, R.now); };
  R.join = () => { for (let i = 1; i <= n; i++) R.send(i, { z: N.sweepZone }); for (let i = 1; i <= n; i++) R.send(i, { r: w.sweep.r }); return w.sweep; };
  R.clear = id => { const S = w.sweep; while (S.st === 1) { R.wait(1000); const f = S.foes[0]; if (!f) continue; const had = w.seats[id - 1].hits.find(q => q[0] === f[0])?.[1] || 0; R.send(id, { r: S.r, h: [f[0], had + Math.min(f[2], 450)] }); } };
  for (let i = 1; i <= n; i++) R.send(i);
  return R;
}

test('state, events and saves are strictly bounded', () => {
  const s = blankState(); assert.ok(validState(s));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, z: 1001 }, { ...s, p: [0, 0, 0] }, { ...s, p: [0.5, 0, 0, 0] }, { ...s, f: 64 }, { ...s, h: [1] }, { ...s, h: [1, -1] }, { ...s, h: Array(8).fill(1) }, { ...s, l: '1' }]) assert.ok(!validState(bad));
  assert.ok(!validState(s, { ...s, s: 5 }), 'counters only rise');
  const wild = pack({ z: 5e9, p: [-1e9, -1e9, -1e9, -1e9], f: 99, l: 5e12, r: 5e12, s: 5e12, h: Array(9).fill(1e12) });
  assert.ok(validState(wild)); assert.ok(JSON.stringify(wild).length < 256); assert.ok(validState(pack({ ...s, p: [NaN, 0.4, Infinity, 0] })));
  assert.ok(validEvent({ n: 1, e: 3 })); assert.ok(!validEvent({ n: 1, e: 4 })); assert.ok(!validEvent({ n: 1, e: 0 }, { n: 1 }));
  const d = packFoes(Array.from({ length: 12 }, (_, i) => ({ id: 4000 - i, x: -50.25, z: 99, yaw: 7, st: 'wind', mode: 'slam', tgt: 63, n: 70 })));
  const ev = { n: N.maxCount, e: EV_FOES, d }; assert.ok(validEvent(ev)); assert.ok(JSON.stringify(ev).length < 256);
  const [f] = unpackFoes(d); assert.equal(unpackFoes(d).length, N.maxFoes); assert.deepEqual([f.id, +f.x.toFixed(2), f.z, f.st, f.mode, f.tgt, f.n], [4000, -50.25, 99, 'wind', 'slam', 63, 6]);
  for (const bad of ['abc', '<script>xx', 'A'.repeat(90), 5]) assert.ok(!validEvent({ n: 1, e: EV_FOES, d: bad }));
  assert.ok(validSave(blank())); assert.ok(validSave({ ...LIMITS })); assert.ok(!validSave({ ...blank(), ch: 23 })); assert.ok(!validSave({ ch: 1 })); assert.ok(!validSave({ ...blank(), extra: 1 }));
  assert.ok(T.sendHz + T.foeHz < 20);
});

test('every site and enemy of the sweep exists', () => {
  assert.equal(SITES.length, N.sites);
  for (const s of SITES) { const L = level(s.level, s.variant); assert.ok(L.marks[s.at] && L.zones['-'].length > 3, s.name); assert.ok(L.bounds.every(v => Math.abs(v) < 100)); }
  for (const [k, , pts] of ROSTER) assert.equal(FOES[k].score, pts);
});

test('objectives fill the Fusion meter once', () => {
  const R = room(); R.send(1, { l: 100 }); assert.equal(R.w.fuse, N.fuseCap);
  for (let i = 1; i <= 3; i++) R.send(2, { l: i * 3 });
  assert.equal(R.w.fusions, 1); assert.ok(R.w.fused > R.now); R.send(2, { l: 20 }); assert.equal(R.w.fusions, 1);
  R.now += N.fuseMs; assert.ok(tick(R.w, R.now)); assert.equal(R.w.fuse, 0); assert.equal(R.w.fused, 0);
});

test('damage is shared, idempotent and rate limited', () => {
  const R = room(), S = R.join(); assert.equal(S.lead, 1); assert.equal(S.lives, N.lives + N.livesPer);
  R.wait(N.leadMs); R.wait(1); const f = S.foes[0], [id, , hp] = f;
  R.send(1, { h: [id, 30] }); R.send(1, { h: [id, 30] }); assert.equal(f[2], hp - 30);
  R.send(2, { r: S.r + 1, h: [id, 500] }); assert.equal(f[2], hp - 30, 'stale rounds are ignored');
  R.send(2, { r: S.r, h: [id, 500] }); assert.equal(S.foes.length, 0); assert.equal(S.by, 2); assert.equal(R.w.seats[1].kills, 1); assert.ok(R.w.seats[0].score > 0);
  S.foes.push([3999, 6, 50000, 50000, 1]); R.wait(5000); R.send(1, { h: [3999, 40000] }); assert.equal(S.foes.find(q => q[0] === 3999)[2], 50000 - N.burst);
});

test('five waves win the site and lead to a harder one', () => {
  const R = room(), S = R.join(); R.wait(N.leadMs);
  for (let i = 0; i < N.waves; i++) { assert.equal(S.st, 1); assert.ok(JSON.stringify(R.w).length < 4000); R.clear(1 + (i % 2)); if (i < N.waves - 1) { assert.equal(S.st, 0); R.wait(N.gapMs); } }
  assert.equal(S.st, 2); assert.ok(R.w.seats.every(s => s.score > 2000));
  R.wait(N.restMs); assert.equal(R.w.sweep.depth, 1); assert.equal(R.w.sweep.site, (S.site + 1) % N.sites); assert.equal(R.w.seats[0].score, 0);
});

test('revives run out, waves time out, the lead passes on and the sweep dissolves', () => {
  const R = room(), S = R.join(); R.wait(N.leadMs);
  for (let i = 0; i <= N.lives + N.livesPer; i++) { R.send(1, { f: F_DOWN }); R.send(1, { f: 0 }); }
  assert.ok(R.w.seats[0].out); assert.equal(S.st, 1); R.send(2, { f: F_DOWN }); assert.equal(S.st, 3);
  R.wait(N.restMs); R.wait(N.leadMs); R.wait(N.waveMs); assert.equal(R.w.sweep.st, 3);
  presence(R.w, [{ seatId: 2, online: true }], R.now); assert.equal(R.w.sweep.lead, 2);
  R.send(2, { z: 3 }); assert.equal(R.w.sweep, null);
});

test('a lone hunter with a partner can win a sweep', () => {
  const hub = new LocalHub(3), s = new Sweep({ god: true }), b = new Bot({ mix: 1 }); let prev = null, end = null; const dt = 1 / 30;
  for (let t = 0; t < 600 && !end; t += dt) {
    hub.step(dt, s.state); assert.ok(validState(s.state, prev)); prev = { ...s.state }; s.sync(hub.w, 1);
    const i = idleInput(); b.t += dt; b.fight(s.sim, dt, i); s.step(dt, i); s.sim.events.length = 0;
    for (const e of s.events.splice(0)) if (e.t === 'won' || e.t === 'lost') end = e;
  }
  assert.equal(end?.t, 'won'); assert.ok(end.score > 5000); assert.equal(s.sim.allies.length, 1);
});

test('two hunters see the same enemies, and one carries on alone after a drop', () => {
  const R = room(), A = new Sweep({ god: true }), B = new Sweep({ god: true }); A.bind(blankState(), false); B.bind(blankState(), false);
  const dt = 1 / 30, b = new Bot(); let heard = 0;
  const frame = () => {
    R.now += dt * 1000; R.send(1, { ...A.state }); R.send(2, { ...B.state }); tick(R.w, R.now);
    const w = JSON.parse(JSON.stringify(R.w)); A.sync(w, 1); B.sync(w, 2);
    for (const [me, o, id] of [[A, B, 2], [B, A, 1]]) { me.peers[0] ||= new Peer(id, 'x', '#fff', 'rick'); me.peers[0].set({ ...o.state, p: pose(o.sim.p) }); }
    const i = idleInput(); b.t += dt; if (R.now > 12000) b.fight(B.sim, dt, i);
    A.step(dt, idleInput()); B.step(dt, i); const d = A.report(dt); if (d) { B.hear(d, 1); heard++; } assert.equal(B.report(dt), null);
    A.sim.events.length = B.sim.events.length = 0;
  };
  for (let i = 0; i < 30 * 25; i++) frame();
  assert.ok(A.lead && !B.lead && heard > 20); assert.equal(A.sim.allies.length, 0); assert.ok(B.score > 0, 'the follower scores');
  assert.deepEqual([...A.map.keys()], [...B.map.keys()]);
  for (const [id, f] of A.map) { const g = B.map.get(id); if (g.nx !== undefined) assert.ok(Math.hypot(f.x - g.x, f.z - g.z) < 3); }
  const score = B.score, round = B.round, hub = LocalHub.adopt(R.w, 2, R.now, B.state); B.carry(blankState(), true);
  hub.step(dt, B.state); B.sync(hub.w, hub.seat); assert.equal(B.round, round); assert.equal(B.score, score); assert.ok(B.lead && !B.sim.puppet); assert.equal(B.sim.allies.length, 1);
});
