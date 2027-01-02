import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/snow-crash/core/net.js';
import { Race, LocalRef } from '../../games/snow-crash/core/race.js';
import { startBeat } from '../../games/snow-crash/core/campaign.js';
import { Bot } from '../../games/snow-crash/core/bot.js';
import { Link, assist } from '../../games/snow-crash/js/live.js';
import { Cues, beds, scoreFor } from '../../games/snow-crash/js/cues.js';
import { SFX, MUSIC, music } from '../../games/snow-crash/js/synth.js';

const seats = (...ids) => ids.map(seatId => ({ seatId, online: true }));
const cicS = o => ({ b: 5, p: [0, 0, 0, 0, 0], f: 0, g: 10, c: 0, d: 0, ...o });
const runS = o => ({ r: 1, p: [0, 0, 0, 0, 0], f: 0, k: 0, s: 0, e: 0, ...o });
const bytes = o => Buffer.byteLength(JSON.stringify(o));

test('network state is closed, bounded, compact and forward-only', () => {
  const L = N.NET.poseLim, M = N.NET.maxCount;
  const big = cicS({ b: 255, p: [-L, -L, -L, -L, -L], f: 15, g: 100, c: M, d: M });
  assert.ok(N.validCic(big)); assert.ok(bytes(big) <= 256);
  for (const bad of [null, [], {}, cicS({ x: 1 }), cicS({ b: 256 }), cicS({ p: [0, 0, 0, 0] }), cicS({ p: [L + 1, 0, 0, 0, 0] }), cicS({ g: 1.5 }), cicS({ f: 16 })]) assert.ok(!N.validCic(bad));
  assert.ok(!N.validCic(cicS({ c: 1 }), cicS({ c: 2 })));
  const r = runS({ r: 1e9, p: [-L, -L, -L, -L, -L], f: 15, k: 255, s: N.NET.maxScore, e: 1 });
  assert.ok(N.validRun(r)); assert.ok(bytes(r) <= 256); assert.ok(!N.validRun(runS({ k: 256 }))); assert.ok(!N.validRun(runS({ e: 2 })));
  assert.ok(N.validEvent({ n: 2, k: 0 }, { n: 1, k: 0 })); assert.ok(!N.validEvent({ n: 1, k: 0 }, { n: 1, k: 0 })); assert.ok(!N.validEvent({ n: 1, k: 9 }));
  assert.deepEqual(N.unpackPose(N.packPose([12.3, -4.5, 6, 1.25, 30])), [12.3, -4.5, 6, 1.25, 30]);
  assert.ok(N.validCic(cicS({ p: N.packPose([NaN, 1e12, -1e12, 0, 0]) })));
});

test('saves are closed and small', () => {
  const d = N.blankSave(); assert.ok(N.validSave(d)); assert.ok(bytes(d) < 400);
  for (const bad of [null, {}, { ...d, ch: 0 }, { ...d, ch: 72 }, { ...d, stars: '9'.repeat(71) }, { ...d, wins: 1 }, { ...d, mute: true }, { ...d, best: 1.5 }]) assert.ok(!N.validSave(bad));
});

test('shared deeds fill the uplink and trigger one surge', () => {
  const w = N.cic.initial(); N.cic.presence(w, seats(1, 2));
  const prev = {}; let now = 0;
  const put = (id, o) => { const s = cicS(o); N.cic.reduce(w, s, prev[id], { seatId: id, now }); prev[id] = s; };
  put(1, { c: 500 }); put(2, {}); assert.equal(w.charge, 0, 'first sample is a baseline');
  put(1, { c: 100000 }); assert.equal(w.charge, N.NET.chargeBurst, 'bursts are capped');
  put(1, { c: 100000 }); assert.equal(w.charge, N.NET.chargeBurst);
  for (let i = 1; i <= 20 && !w.surges; i++) { now += 2000; put(2, { c: i * 10 }); }
  assert.equal(w.surges, 1); assert.equal(w.by, 2); assert.ok(w.until > now);
  assert.ok(!N.cic.tick(w, now + 10)); assert.ok(N.cic.tick(w, now + N.NET.surgeMs)); assert.equal(w.until, 0);
  put(2, { c: 1000, d: 100 }); put(2, { c: 1000, d: 150 }); assert.deepEqual(w.hits[2], [5, 150]);
  put(2, { b: 6, c: 1000, d: 400 }); assert.deepEqual(w.hits[2], [6, 0]);
  N.cic.presence(w, seats(1)); assert.equal(w.hits[2], undefined);
});

test('the race referee owns the clock, drops and finishing order', () => {
  const w = N.run.initial(42); N.run.presence(w, seats(1, 2, 3)); let now = 1000;
  const put = (id, o) => N.run.reduce(w, runS({ r: w.r, ...o }), null, { seatId: id, now });
  put(1, { r: 0 }); assert.equal(w.r, 1); assert.equal(w.ph, 0);
  put(1); put(2); put(3);
  now += N.NET.gridMs; assert.ok(N.run.tick(w, now)); assert.equal(w.ph, 1);
  put(1, { k: 1 }); put(2, { k: 3 }); assert.deepEqual(w.drops.slice(0, 2), [1, 2]);
  const end = [N.COURSES[w.c].len * 10, 0, 0, 0, 0];
  put(3, { p: end, e: 1 }); assert.equal(w.crew[3].fin, 0, 'no instant finishes');
  now += 40000; put(2, { p: end, e: 1 }); now += 1000; put(1, { p: end, e: 1 }); put(1, { p: end, e: 1 });
  assert.equal(w.crew[2].place, 1); assert.equal(w.crew[1].place, 2); assert.equal(w.crew[2].pts, N.PLACE_PTS[0] + N.NET.dropPts);
  now += N.NET.graceMs; assert.ok(N.run.tick(w, now)); assert.equal(w.ph, 2); assert.equal(w.crew[3].place, 3);
  now += N.NET.resultsMs; N.run.tick(w, now); assert.equal(w.r, 2); assert.equal(w.c, 1); assert.ok(w.crew[2].tot > 0);
  put(1, { r: 1, k: 4 }); assert.equal(w.drops[2], 0);
});

test('every Street Run course can be raced offline against AI', () => {
  N.COURSES.forEach((c, i) => {
    const ref = new LocalRef(9, i), R = new Race({ quick: i > 1 }), bot = new Bot(); let now = 1000, prev = null;
    for (let k = 0; k < 60 * 160 && ref.w.ph !== 2; k++) {
      now += 1000 / 60; ref.tick(now);
      if (k % 6 === 0) { const s = R.state(); assert.ok(N.validRun(s, prev)); ref.send(s, now); prev = s; }
      R.sync(ref.w, 1); if (R.g) { R.step(1 / 60, bot.read(R.g, 1 / 60), now); R.g.events.length = 0; }
    }
    const t = R.tally(); assert.equal(t.course, c.name); assert.ok(t.time > 0 && t.score > 0 && t.of === 4, c.name);
  });
});

test('the link charges offline, shares damage and interpolates peers', async () => {
  const seen = []; const L = new Link({ surge: n => seen.push(n) });
  const g = startBeat(11, 1); L.bind(g); L.update(0.2);
  for (let i = 0; i < 200 && !seen.length; i++) { L.note({ type: 'parry' }); L.update(0.5); }
  assert.deepEqual(seen, ['You']); assert.ok(g.surge > 0);
  const hp = g.foes[0].hp; assist(g, 100, 'x'); assert.equal(g.foes[0].hp, hp - 50);

  let h, clock = 1000; const sent = [];
  const view = (members, shared) => ({ roomId: 'r', serverMs: clock, members, shared });
  const w = N.cic.initial(), me = { playerId: 'me', seatId: 1, online: true, seq: 0, state: null };
  const other = (seq, x, o) => ({ playerId: 'o', name: 'Guest-AB', seatId: 2, online: true, seq, state: cicS({ b: g.id, p: N.packPose([x, 0, 0, 0, 1]), ...o }) });
  L.setClient({ playerId: 'me', now: () => clock, onStatus() {}, joinLive: async (m, o) => { h = { ...o, view: view([me], w), send: s => sent.push(s), emit() {}, leave() { h.left = true; } }; return h; } });
  L.attach(N.CIC); await new Promise(r => setTimeout(r));
  assert.equal(L.status, 'live'); assert.ok(N.validCic(sent[0]));
  h.onView(view([me, other(1, 0)], { ...w, hits: { 2: [g.id, 0] } }));
  clock += 100; h.onView(view([me, other(2, 2)], { ...w, surges: 1, by: 2, hits: { 2: [g.id, 40] } }));
  assert.equal(g.foes[0].hp, hp - 70); assert.equal(seen[1], 'Agent AB');
  clock += 80; L.update(0.016); assert.ok(Math.abs(g.peers.get(2).p[0] - 1) < 0.01);
  h.onView(view([me, other(3, 2, { b: g.id + 1 })], w)); L.update(0.016); assert.equal(g.peers.size, 0);
  L.leave(); assert.ok(h.left); assert.equal(L.status, 'off');
});

test('every cue names a real sound', () => {
  const cues = new Cues();
  for (const [ch, b] of [[2, 0], [4, 0], [10, 3], [11, 1], [12, 0], [24, 2], [40, 2], [46, 1], [49, 1], [66, 0], [38, 0], [48, 1]]) {
    const g = startBeat(ch, b, { quick: true }), bot = new Bot();
    assert.ok(MUSIC.includes(scoreFor(g))); for (const k in beds(g)) assert.ok(SFX[k]);
    while (!g.over && g.t < 30) { g.update(1 / 60, bot.read(g, 1 / 60)); for (const c of cues.frame(g, g.events.splice(0), 1 / 60)) assert.ok(SFX[c.name], c.name); }
  }
  for (const k of ['ui', 'parry', 'crash', 'engine']) assert.ok(SFX[k]().every(Number.isFinite), k);
  assert.ok(music('fight').every(Number.isFinite));
});
