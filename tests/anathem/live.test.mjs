import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../games/anathem/core/arena.js';
import * as N from '../../games/anathem/core/net.js';
import { ARENA } from '../../games/anathem/core/field.js';
import { Match } from '../../games/anathem/core/match.js';
import { Chapter } from '../../games/anathem/core/chapter.js';
import { T } from '../../games/anathem/core/tuning.js';
import { anathem } from '../../services/realtime/anathem.mjs';

globalThis.addEventListener ??= () => {};
const { Link, pose } = await import('../../games/anathem/js/live.js');
const { PH, OP } = A;
const until = (a, ph) => { for (let i = 0; i < 5000 && a.ph !== ph; i++) A.step(a, 0.1); assert.equal(a.ph, ph); };
const stand = (a, p, i) => { [p.x, p.z] = ARENA[a.cards[i].at]; };

test('sides are filled with scholars and balanced', () => {
  const a = A.createArena(1); A.addPlayer(a, 1, 1);
  assert.equal(a.players.length, 6);
  A.addPlayer(a, 2, 1); A.addPlayer(a, 3, 1);
  assert.equal(a.players.find(p => p.id === 3).f, 2, 'a third human on one side is moved across');
  for (let i = 4; i <= 8; i++) A.addPlayer(a, i, 0);
  assert.equal(a.players.filter(p => p.f === 1).length, 4); assert.equal(a.players.length, 8);
  for (let i = 1; i <= 8; i++) A.removePlayer(a, i); assert.equal(a.players.length, 6);
});

test('claims need range and an open station; the first claim pays most', () => {
  const a = A.createArena(2), p = A.addPlayer(a, 1, 1), q = A.addPlayer(a, 2, 2);
  assert.ok(!A.command(a, 1, [OP.CLAIM, 0])); until(a, PH.STUDY);
  stand(a, p, 4); assert.ok(!A.command(a, 1, [OP.CLAIM, 4]), 'not open yet');
  stand(a, p, 0); p.x += 15; assert.ok(!A.command(a, 1, [OP.CLAIM, 0]));
  stand(a, p, 0); stand(a, q, 0);
  assert.ok(A.command(a, 1, [OP.CLAIM, 0])); assert.ok(!A.command(a, 1, [OP.CLAIM, 0])); assert.ok(A.command(a, 2, [OP.CLAIM, 0]));
  assert.equal(p.score, T.ptsFirst); assert.equal(q.score, T.ptsLate);
});

test('arena powers', () => {
  const a = A.createArena(3), r = A.addPlayer(a, 1, 1), i = A.addPlayer(a, 2, 2); until(a, PH.STUDY);
  stand(a, i, 0); assert.ok(A.command(a, 2, [OP.POWER, 0])); A.command(a, 2, [OP.CLAIM, 0]); assert.equal(i.score, T.ptsFirst * 2);
  assert.ok(A.command(a, 1, [OP.POWER, 0])); assert.equal(a.cards[0].f, 1); assert.equal(i.score, T.ptsFirst * 2 - T.ptsRevise);
  r.cd = 0; assert.ok(!A.canPower(a, r, 0)); assert.ok(A.command(a, 1, [OP.POWER, 1])); assert.ok(i.lost > 0);
  until(a, PH.ASK); r.cd = i.cd = 0; r.ins = i.ins = 3; a.delay = [0, 0, 0];
  const ok = A.correctSlot(a), bad = (ok + 1) % 3;
  assert.ok(!A.command(a, 1, [OP.ANSWER, 4 + ok]), 'stale question');
  A.command(a, 1, [OP.ANSWER, bad]); assert.ok(A.command(a, 1, [OP.POWER, 0])); assert.equal(r.ans, -1); assert.ok(A.command(a, 1, [OP.ANSWER, ok]));
  assert.ok(A.command(a, 2, [OP.POWER, 0])); A.command(a, 2, [OP.ANSWER, bad]); assert.equal(i.ans, -1); assert.ok(A.command(a, 2, [OP.ANSWER, ok]));
  assert.ok(i.score > 0);
});

test('the two tendencies are roughly balanced', () => {
  const a = A.createArena(11); A.addPlayer(a, 1, 1); A.removePlayer(a, 1);
  for (let i = 0; i < 150000; i++) A.step(a, 0.2);
  const n = a.wins[1] + a.wins[2]; assert.ok(n > 60); assert.ok(a.wins[1] / n > 0.3 && a.wins[1] / n < 0.7, String(a.wins));
});

test('snapshots round-trip and stay small', () => {
  const a = A.createArena(4); for (let i = 1; i <= 8; i++) A.addPlayer(a, 1000 + i, 0); until(a, PH.ASK);
  const s = JSON.parse(JSON.stringify(A.pack(a))); assert.ok(JSON.stringify(s).length < 2000);
  const v = A.unpack(s); assert.equal(v.players.length, 8); assert.equal(v.ph, PH.ASK); assert.equal(A.correctSlot(v), A.correctSlot(a));
});

test('wire validation', () => {
  const s = { p: pose({ x: 99, z: -99, yaw: 40, speed: 3 }), f: 1, g: 1, n: 0, q: [] };
  assert.ok(N.validArena(s, null));
  const full = { ...s, g: 1e9, n: 1e9, q: [[2, 31], [2, 31], [2, 31], [2, 31]] }; assert.ok(N.validArena(full, { n: 1e9 - 4 })); assert.ok(JSON.stringify(full).length <= 256);
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, f: 3 }, { ...s, p: [0, 0, 0] }, { ...s, p: [999, 0, 0, 0] }, { ...s, n: 1, q: [[9, 0]] }, { ...s, n: 1, q: [[1, 8]] }, { ...s, n: 1, q: [['1', 0]] }, { ...s, n: 1, q: [['toString', 0]] }, { ...s, n: 5 }, { ...s, n: 5, q: Array(5).fill([1, 0]) }]) assert.equal(N.validArena(bad, null), false, JSON.stringify(bad));
  const r = { p: [0, 0, 0, 0], c: 3, f: 0, m: 5, k: 2, s: 1 }; assert.ok(N.validRoad(r, null));
  assert.ok(!N.validRoad({ ...r, c: 999 }, null)); assert.ok(!N.validRoad(r, { ...r, k: 3 })); assert.ok(!N.validRoad({ ...r, m: 5000 }, null));
  assert.ok(N.validEmote({ n: 1, e: 0 }, null)); assert.ok(!N.validEmote({ n: 1, e: 0 }, { n: 1 })); assert.ok(!N.validEmote({ n: 2, e: 8 }, null));
});

test('the registry guards against faults and bounds scores', () => {
  const reg = anathem((o, ...k) => Object.keys(o).length === k.length, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  const sh = reg.liveModes[N.ROAD_MODE].shared; assert.equal(sh.reduce(null, {}, null, {}), null);
  assert.ok(reg.boards[N.BOARDS.chapter]({ score: 100, stats: {} })); assert.ok(!reg.boards[N.BOARDS.arena]({ score: 1e9, stats: {} }));
});

// An in-memory stand-in for the hub and the SDK.
function hub(mode) {
  const R = mode === N.ARENA_MODE ? N.arenaRoom : N.roadRoom, valid = mode === N.ARENA_MODE ? N.validArena : N.validRoad;
  const h = { now: 1000, w: R.initial(5), seats: [], n: 0 };
  const presence = () => { R.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => JSON.parse(JSON.stringify({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) }));
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, mode);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = JSON.parse(JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256); assert.ok(valid(st, s.state), JSON.stringify(st)); R.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(N.validEmote(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, g) => { const l = new Link(); l.setClient(h.client(id)); l.attach(g); await null; await null; return { g, l, ev: [] }; };
  h.run = (ps, sec, stop = () => false) => { for (let i = 0; i < sec * 20 && !stop(); i++) { h.now += 50; for (const p of ps) { for (let k = 0; k < 3; k++) p.g.update(1 / 60, p.g.auto(1 / 60)); p.l.update(0.05); p.ev.push(...p.g.ev.splice(0)); } R.tick?.(h.w, h.now); if (i % 2) h.push(); } };
  return h;
}

test('two players share a full refereed round and fall back to local play', async () => {
  const h = hub(N.ARENA_MODE), a = await h.join('a', new Match({ f: 1 }));
  assert.ok(!a.g.net && a.g.me && a.g.v.players.length === 6, 'local play goes on until the hub seats the player');
  const b = await h.join('b', new Match({ f: 2 }));
  h.run([a, b], 1); assert.ok(a.g.net && b.g.net); assert.equal(a.g.f, 1); assert.equal(b.g.f, 2); assert.equal(a.g.name(b.g.id), 'Avout b');
  h.run([a, b], 200, () => a.ev.some(e => e.type === 'aend') && b.ev.some(e => e.type === 'aend'));
  const ea = a.ev.find(e => e.type === 'aend'), eb = b.ev.find(e => e.type === 'aend');
  assert.ok(ea.live && ea.right >= 4 && eb.right >= 4, JSON.stringify([ea, eb])); assert.ok(ea.score > 800);
  assert.ok(a.ev.some(e => e.type === 'a_claim' && e.who === b.g.id));
  h.run([a, b], 30, () => a.g.v.ph === PH.STUDY && a.g.me.read > 0); assert.ok(a.g.me.read > 0, 'commands flow in the next round');
  b.l.leave(); assert.ok(!b.g.net); h.run([a], 0.5); assert.equal(a.g.v.players.filter(p => !p.bot).length, 1);
  a.l.drop('retrying'); assert.ok(!a.g.net && a.g.me);
});

test('travellers see each other, contest first claims and share a tally', async () => {
  const h = hub(N.ROAD_MODE), a = await h.join('a', new Chapter(1)), b = await h.join('b', new Chapter(1));
  b.g.autoWait = 99; h.run([a, b], 0.5); b.g.next(); b.g.auto = () => ({ x: 0, z: 0 });
  h.run([a, b], 20, () => a.g.readN >= 2); h.run([a, b], 1);
  assert.equal(b.l.here.length, 1); const s = a.g.src.find(s => s.read); assert.equal(b.g.src[s.i].peer.name, 'Avout a');
  assert.ok(h.w.t[0] >= 2); assert.deepEqual(b.l.tally, h.w.t);
  b.g.study1(b.g.src[s.i]); assert.equal(b.g.parts.study, T.ptsLate);
  a.l.emote(3); assert.ok(b.g.ev.some(e => e.type === 'emote' && e.text === 'Upsight!'));
  const next = new Chapter(2); a.l.attach(next); a.g = next; h.run([a, b], 1); assert.equal(b.l.here.length, 0); assert.equal(h.seats.length, 2);
  a.l.leave(); h.run([b], 0.5); assert.equal(h.w.o.filter(o => o[2] === 1).length, 0);
});
