import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../games/ready-player-one/core/live.js';
import { Game, saveAt } from '../../games/ready-player-one/core/game.js';
import { ZONES, ZONE_IDS, layout } from '../../games/ready-player-one/core/zones.js';
import { FOES } from '../../games/ready-player-one/core/data.js';
import { Link, pose, readPose, enqueue } from '../../games/ready-player-one/js/live.js';
import { readyPlayerOne } from '../../services/realtime/ready-player-one.mjs';

const { R, OP, EV } = L;
const st = (z, n = 0, q = []) => ({ p: [z, 0, 0, 0, 0, 0, 0], c: [0, 10, 5, 0, 0], n, q });

test('raid zones match their wire indices and have arenas', () => {
  assert.ok(ZONE_IDS.length <= R.zones);
  for (const r of L.RAIDS) { assert.equal(ZONES[r.zone].i, r.zi); assert.ok(layout(r.zone).raid); assert.equal(FOES[r.foe].ai, 'boss'); }
});

test('state, events and saves are strictly validated', () => {
  assert.ok(L.validState(st(3)));
  assert.ok(!L.validState({ ...st(3), x: 1 }));
  assert.ok(!L.validState(st(R.zones)));
  assert.ok(!L.validState(st(3, 1, [[OP.HIT, 1, R.maxHit + 1]])));
  assert.ok(!L.validState(st(3, 1), st(3, 2)));
  assert.ok(!L.validState(st(3, 9, Array(5).fill([1, 1, 1]))));
  const big = { p: [63, -6000, -6000, -6000, -400, 31, 100], c: [15, 99, 40, R.maxScore, 7], n: 1e9, q: Array(4).fill([2, 1e9, 60]) };
  assert.ok(L.validState(big) && JSON.stringify(big).length <= 256);
  assert.ok(L.validEvent({ n: 1, k: 1, v: 0, t: 0 }));
  assert.ok(!L.validEvent({ n: 1, k: 1, v: 0, t: 0 }, { n: 1 }));
  assert.ok(!L.validEvent({ n: 2, k: 9, v: 0, t: 0 }));
  for (let c = 0; c <= 40; c++) { const d = saveAt(c); assert.ok(L.validSave(d), 'chapter ' + c); assert.ok(JSON.stringify(d).length < 1024); }
  assert.ok(!L.validSave({ ...L.blank(), lvl: 0 }));
  assert.ok(!L.validSave({ ...L.blank(), extra: 1 }));
  const reg = readyPlayerOne(o => Object.keys(o).length === 0, (v, a, b) => Number.isInteger(v) && v >= a && v <= b);
  assert.ok(reg.boards[L.BOARD]({ score: 100, stats: {} }));
  assert.equal(reg.liveModes[L.MODE].shared.reduce(null, st(1), null, { seatId: 1, now: 1 }), null);
  assert.equal(reg.liveModes[L.MODE].shared.tick(null, 5), false);
});

test('the world boss spawns, limits damage, credits hunters and rotates', () => {
  const w = L.initial(3); let now = 1000;
  L.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  assert.equal(L.tick(w, now), false);
  now += R.firstMs; assert.ok(L.tick(w, now)); assert.equal(w.b.st, 1); assert.equal(w.b.max, R.bossHp + R.bossHpPer);
  const z = L.RAIDS[w.b.r].zi;
  L.reduce(w, st(0, 1, [[OP.HIT, w.b.id, 50]]), null, { seatId: 1, now });
  assert.equal(w.b.hp, w.b.max, 'damage from another zone is ignored');
  let a = st(z, 5, Array(4).fill([OP.HIT, w.b.id, 60]));
  L.reduce(w, a, st(0, 1), { seatId: 1, now });
  assert.equal(w.b.max - w.b.hp, R.hitBurst);
  L.reduce(w, a, a, { seatId: 1, now: now + 5000 });
  assert.equal(w.b.max - w.b.hp, R.hitBurst, 'replayed commands do nothing');
  let b = st(z);
  while (w.b.st === 1) { now += 2000; const nb = st(z, b.n + 1, [[OP.HIT, w.b.id, 60]]); L.reduce(w, nb, b, { seatId: 2, now }); b = nb; }
  assert.equal(w.b.st, 2); assert.equal(w.slain, 1); assert.equal(w.b.by.reduce((s, r) => s + r[1], 0), w.b.max);
  now += R.bossGapMs; L.tick(w, now); assert.equal(w.b.id, 2);
  now += R.bossLifeMs; L.tick(w, now); assert.equal(w.b.st, 3);
  const other = L.RAIDS[2];
  L.reduce(w, st(other.zi, 6, [[OP.RALLY, 0, 0]]), a, { seatId: 1, now });
  assert.equal(w.b.st, 1); assert.equal(w.b.r, 2); assert.equal(w.rally.id, 1);
  const id = w.b.id; L.reduce(w, st(other.zi, 1, [[OP.RALLY, 0, 0]]), null, { seatId: 2, now });
  assert.equal(w.rally.id, 2); assert.equal(w.b.id, id, 'a boss already here stays');
  assert.ok(JSON.stringify(w).length < 2048);
});

function hub() {
  const h = { now: 1e6, w: L.initial(5), seats: [], n: 0 };
  const presence = () => { L.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => JSON.parse(JSON.stringify({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) }));
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, L.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(s2) { s2 = JSON.parse(JSON.stringify(s2)); assert.ok(L.validState(s2, s.state), JSON.stringify(s2)); L.reduce(h.w, s2, s.state, { seatId: s.seatId, now: h.now }); s.state = s2; s.seq++; return true; },
        emit(e) { assert.ok(L.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.join = async (id, zone) => { const g = new Game(saveAt(20), { god: true, crowd: 0 }); g.start({ zone }); const l = new Link(); l.setClient(h.client(id)); l.attach(g); await null; await null; await null; return { g, l }; };
  h.run = (ps, sec, f) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { f?.(p); p.g.step(0.05, {}); p.g.step(0.05, {}); p.l.update(0.1); } L.tick(h.w, h.now); h.push(); } };
  return h;
}

test('two hunters see each other, talk, heal and fell a boss together', async () => {
  const h = hub(), a = await h.join('a', 'gygax'), b = await h.join('b', 'incipio');
  h.run([a, b], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.g.peers.get(2).name, 'Gunter b'); assert.equal(a.g.peers.get(2).zone, 'incipio');
  b.g.joinPeer(1); h.run([a, b], 1);
  assert.equal(a.g.peers.get(2).zone, 'gygax');
  a.l.emit(EV.SAY, 2); assert.ok(b.g.events.some(e => e.k === 'peersay' && e.i === 2));
  b.g.sim.p.hp = 10; a.l.emit(EV.HEAL); assert.ok(b.g.sim.p.hp > 10);
  a.g.rally(); h.run([a, b], 1);
  assert.equal(L.RAIDS[h.w.b.r].zone, 'gygax'); assert.ok(a.g.raidEnt && b.g.raidEnt);
  assert.ok(b.g.events.some(e => e.k === 'rally'));
  for (let i = 0; i < 60 && h.w.b.st === 1; i++) h.run([a, b], 1, p => { if (p.g.raidEnt) p.g.sim.damage(p.g.raidEnt, p.g.raidEnt.max * 0.05); });
  h.run([a, b], 1);
  assert.equal(h.w.b.st, 2);
  for (const p of [a, b]) { assert.equal(p.g.d.raids, 1); assert.equal(p.g.events.filter(e => e.k === 'raidwon').length, 1); }
  b.l.leave(); assert.equal(a.g.peers.size, 0); assert.equal(b.g.net, null);
  a.l.leave();
});

test('poses round-trip and queued hits merge', () => {
  const g = new Game(saveAt(35), { crowd: 0 }); g.start();
  const r = readPose(pose(g, 0, []));
  assert.equal(r.zone, 'chthonia'); assert.equal(r.form, 1); assert.ok(Math.abs(r.x - g.sim.p.x) < 0.1);
  const q = []; enqueue(q, [1, 4, 20], 0); enqueue(q, [1, 4, 20], 0); enqueue(q, [1, 4, 30], 0); enqueue(q, [1, 4, 5], 2);
  assert.deepEqual(q, [[1, 4, 40], [1, 4, 30], [1, 4, 5]]);
});

test('offline hunters get a reachable boss', () => {
  const g = new Game(saveAt(6), { crowd: 0, god: true }); g.start({ zone: 'ludus' });
  for (let i = 0; i < 400 && g.raid.st !== 1; i++) g.step(0.05, {});
  assert.equal(g.raid.zone, 'gygax');
  g.joinRaid(); assert.ok(g.raidEnt); assert.equal(g.sim.ents.filter(e => e.raider).length, 2);
});
