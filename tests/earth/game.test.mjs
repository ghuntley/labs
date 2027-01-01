import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../games/earth/js/geo.js';
import * as rules from '../../games/earth/js/rules.js';
import { makeCourse, lineAt, offset } from '../../games/earth/js/course.js';
import { Run, Bot, framing, autopilot } from '../../games/earth/js/run.js';
import { Expedition } from '../../games/earth/js/expedition.js';
import { SITES, PLACES, search, parseLatLon } from '../../games/earth/js/sites.js';
import { encode, decode, blendPos, Peer, Live } from '../../games/earth/js/live.js';
import { globalHeight } from '../../games/earth/js/field.js';
import { T } from '../../games/earth/js/tuning.js';
import { earthRoom, earthSave } from '../../services/realtime/earth.mjs';
import { loadWorld, loadPack } from './world.mjs';

const { R, A, ALL } = rules;
const course = makeCourse(SITES[0], 1234);
const fly = (c, inp = autopilot, dt = 1 / 30, o) => { const r = new Run(c, o); r.count = 0; for (let i = 0; i < 20000 && r.phase !== 'scan'; i++) r.update(dt, inp); return r; };
const seats = (...ids) => ids.map((seatId) => ({ seatId, online: true }));
const rep = (o) => ({ r: 0, g: 0, p: 0, q: 0, ms: 0, a: A.fly, s: -1, ...o });
const NOW = 1.8e12;

test('scoring adds up and stays inside the board limit', () => {
  assert.ok(rules.MAX_SCORE <= R.maxScore);
  assert.equal(rules.scoreOf({ g: 0, p: 0, q: 0, ms: 0 }), 0);
  assert.equal(rules.scoreOf({ g: 1, p: 1, q: 0, ms: 0 }), 150);
  assert.deepEqual(rules.chainScore(0b110111), { pts: 40, best: 3 });
  assert.equal(rules.timeScore(R.parMs), R.timePts); assert.equal(rules.timeScore(R.slowMs), 0);
  assert.deepEqual([0, 500, 2000, 3000].map(rules.medal), [0, 1, 2, 3]);
  assert.equal(SITES.length, R.sites);
  assert.equal(new Set(Array.from({ length: R.sites }, (_, i) => rules.siteFor(99, i))).size, R.sites);
});

test('every course is flyable, deterministic and clear of the ground', async () => {
  const w = await loadWorld();
  for (const s of SITES) {
    const pack = await loadPack(s.id);
    const H = (n) => {
      const la = G.latOf(n), lo = G.lonOf(n); let h = Math.max(0, globalHeight(w, la, lo));
      for (const m of pack.dem) { const x = G.mercX(lo) * m.scale - m.px, y = G.mercY(la) * m.scale - m.py; if (x >= 0 && y >= 0 && x < m.w && y < m.h) h = m.dem[(y | 0) * m.w + (x | 0)]; }
      return h;
    };
    for (const seed of [7, 4242]) {
      const c = makeCourse(s, seed);
      assert.equal(c.gates.length, R.gates);
      for (const g of c.gates) {
        const q = G.geodetic(offset(g.S, g.a, g.b - g.rad / g.S.s));
        assert.ok(q.h > H(q.n) + 100, `${s.id} gate ${g.i}`);
      }
      const r = fly(c, autopilot, 0.1);
      assert.equal(r.g, ALL, `${s.id}/${seed}`);
      assert.ok(Math.abs(r.t - T.diveCruiseSec) < 3, `${r.t}`);
      const q = G.geodetic(r.camera().pos);
      assert.ok(q.h > H(q.n) + 300, s.id);
    }
  }
  assert.deepEqual(makeCourse(SITES[0], 1234).gates.map((g) => g.c), course.gates.map((g) => g.c));
  assert.deepEqual(lineAt(course, course.gates[3].l), [course.gates[3].a, course.gates[3].b]);
});

test('gates forgive a near miss and reward the centre', () => {
  const r = new Run(course), g = course.gates[0], rr = g.rad / g.S.s;
  r.pass(g, g.a + rr * (T.gateGraceRatio - 0.02), g.b);
  r.pass(course.gates[1], course.gates[1].a + (course.gates[1].rad / course.gates[1].S.s) * (T.gateGraceRatio + 0.02), course.gates[1].b);
  r.pass(course.gates[2], course.gates[2].a, course.gates[2].b);
  assert.deepEqual(r.results.map((e) => [e.type, e.perfect, e.chain]), [['gate', false, 1], ['miss', false, 0], ['gate', true, 1]]);
});

test('a descent plays the same at 30, 60 and 144 Hz', () => {
  const [a, b, c] = [30, 60, 144].map((hz) => fly(course, autopilot, 1 / hz));
  assert.ok(Math.abs(a.t - b.t) < 0.1 && Math.abs(b.t - c.t) < 0.1);
  assert.equal(a.g, c.g);
});

test('boost, steady and slipstream change the pace', () => {
  const cruise = fly(course).t, fast = fly(course, (r) => autopilot(r, true)), slow = fly(course, (r) => ({ ...autopilot(r), brake: true }));
  assert.ok(fast.t < cruise * 0.75 && slow.t > cruise * 1.4);
  assert.ok(rules.bits(fast.g) >= 9);
  const r = new Run(course); r.count = 0; r.update(0.01);
  for (let i = 0; i < 60; i++) r.update(1 / 60, {}, [{ l: r.l - 0.2, a: r.a, b: r.b }]);
  assert.ok(r.slip > 0.9 && r.events.some((e) => e.type === 'slip'));
  const o = new Run(course); o.count = 0; o.update(0.01);
  for (let i = 0; i < 60; i++) o.update(1 / 60, {}, [{ l: o.l - T.slipReachLog - 0.05, a: o.a, b: o.b }]);
  assert.equal(o.slip, 0);
});

test('countdown and steering limits', () => {
  const r = new Run(course);
  for (let i = 0; i < 200; i++) r.update(1 / 60, { x: 1, y: -1 });
  assert.deepEqual(r.events.map((e) => e.n ?? e.type), [2, 1, 'go']);
  for (let i = 0; i < 300; i++) r.update(1 / 60, { x: 1, y: -1 });
  assert.ok(Math.hypot(r.a, r.b / 0.75) <= T.steerLimitRatio + 1e-9);
});

test('framing holds through a brief slip and then decays', () => {
  const r = fly(course), tgt = course.target, s = course.site;
  const pos = G.surface(G.travel(course.n, G.east(course.n), s.range), s.elev);
  const on = { pos, fwd: G.norm(G.sub(tgt, pos)) }, off = { pos, fwd: G.scale(on.fwd, -1) };
  assert.equal(framing(on, tgt, s.range), 1); assert.equal(framing(off, tgt, s.range), 0);
  r.updateScan(1, on, tgt);
  const k = r.scan;
  r.updateScan((T.scanGraceMs - 50) / 1000, off, tgt); assert.equal(r.scan, k);
  r.updateScan(0.1, off, tgt); assert.ok(r.scan < k);
  for (let i = 0; i < 200; i++) r.updateScan(1 / 60, on, tgt);
  assert.equal(r.phase, 'done'); assert.equal(r.q, 100);
  assert.equal(r.events.filter((e) => e.type === 'captured').length, 1);
});

test('AI pilots are beatable company', () => {
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const b = new Bot(course, i, 31 + i); b.run.count = 0;
    for (let k = 0; k < 3000 && b.run.phase !== 'done'; k++) b.update(1 / 30);
    assert.equal(b.run.phase, 'done'); sum += b.run.score;
  }
  const best = fly(course); best.t += 5; best.finish(100);
  assert.ok(sum / 6 > 1000 && sum / 6 < best.score);
});

test('the hub awards first claims once and latches results', () => {
  const w = rules.newWorld(5); rules.presence(w, seats(1, 2), NOW);
  assert.equal(rules.tick(w, NOW + 1e7), false, 'an idle round waits');
  rules.report(w, 1, rep({ a: A.approach, s: 9 }), NOW);
  rules.report(w, 2, rep({ a: A.approach, s: 3 }), NOW);
  assert.equal(w.site, 9); assert.equal(w.goal, 2);
  rules.report(w, 1, rep({ g: 0b11 }), NOW); rules.report(w, 2, rep({ g: 0b111 }), NOW);
  assert.equal(rules.entry(w, 1)[5], 0b11); assert.equal(rules.entry(w, 2)[5], 0b100);
  const snap = JSON.stringify(w); rules.report(w, 2, rep({ g: 0b111 }), NOW); assert.equal(JSON.stringify(w), snap);
  rules.report(w, 2, rep({ r: 5, g: ALL }), NOW); assert.equal(JSON.stringify(w), snap);
  rules.report(w, 2, rep({ g: 0b11111 }), NOW);
  rules.report(w, 1, rep({ g: 0b11, q: 80, ms: 100, a: A.done }), NOW);
  const c = rules.entry(w, 1);
  assert.equal(c[4], 15000); assert.equal(c[7], 1); assert.equal(w.crewDone, 0);
  rules.report(w, 1, rep({ g: ALL, q: 100, ms: 100, a: A.done }), NOW);
  assert.equal(c[1], 0b11);
  assert.ok(!rules.joinable(w, 1, NOW) && !rules.canAdvance(w, 1, NOW));
  rules.report(w, 1, rep({ a: A.next }), NOW); assert.equal(w.round, 0, 'crew still flying');
  rules.report(w, 2, rep({ g: 0b11111, q: 90, ms: 40000, a: A.done }), NOW);
  assert.equal(w.crewDone, 1);
  rules.report(w, 1, rep({ a: A.next }), NOW);
  assert.equal(w.round, 1); assert.equal(w.crew.length, 0); assert.equal(w.charted, 1);
});

test('explorers who sit out do not raise the crew goal', () => {
  const w = rules.newWorld(5); rules.presence(w, seats(1, 2, 3), NOW);
  rules.report(w, 1, rep({ g: ALL }), NOW);
  assert.equal(w.goal, 1); assert.ok(rules.crewBonus(w, 1, ALL));
  rules.report(w, 1, rep({ g: ALL, q: 90, ms: 30000, a: A.done }), NOW);
  assert.equal(rules.entry(w, 1)[7], 1); assert.equal(w.crewDone, 1);
  const v = rules.newWorld(5); rules.presence(v, seats(1, 2), NOW);
  rules.report(v, 1, rep({}), NOW); rules.report(v, 2, rep({}), NOW);
  rules.report(v, 1, rep({ q: 90, a: A.done }), NOW); assert.equal(v.crewDone, 0);
  rules.presence(v, seats(1), NOW); assert.equal(v.crewDone, 1);
});

test('rounds close on their own and give late pilots time', () => {
  const w = rules.newWorld(5); rules.presence(w, seats(1, 2), NOW);
  rules.report(w, 1, rep({}), NOW);
  const late = NOW + R.joinMs - 1000;
  assert.ok(rules.joinable(w, 2, late)); assert.ok(!rules.joinable(w, 2, NOW + R.joinMs + 1));
  rules.report(w, 2, rep({}), late);
  assert.ok(w.end >= late + R.graceMs);
  rules.report(w, 1, rep({ q: 50, a: A.done }), late); rules.report(w, 2, rep({ q: 50, a: A.done }), late);
  assert.ok(rules.tick(w, late)); assert.equal(w.end, late + R.lingerMs);
  assert.ok(rules.tick(w, late + R.lingerMs)); assert.equal(w.round, 1);
  rules.report(w, 1, rep({ r: 1 }), late + 20000);
  assert.ok(rules.tick(w, late + 20000 + R.roundMs)); assert.equal(w.round, 2);
  rules.report(w, 1, rep({ r: 2 }), late + 3e5);
  rules.presence(w, seats(2), late + 3e5);
  assert.equal(w.go, 0); assert.equal(w.crew.length, 0);
});

test('wire formats are strict and fit the hub budget', () => {
  const s = encode([-7.9e7, -7.9e7, -7.9e7], [0, 0, 1], { r: 99999, g: ALL, p: ALL, q: 100, ms: 600000, a: 4, s: 23 });
  assert.ok(earthRoom.validate(s)); assert.ok(JSON.stringify(s).length <= 256);
  for (const bad of [null, [], { ...s, x: 1.5 }, { ...s, extra: 1 }, { ...s, g: 1, p: 2 }, { ...s, q: 101 }, { ...s, a: 5 }, { ...s, s: 24 }, { ...s, x: 9e8 }]) assert.ok(!earthRoom.validate(bad));
  const e = { n: 1, k: 0, la: 4600000, lo: 700000, d: 900 };
  assert.ok(earthRoom.validateEvent(e)); assert.ok(!earthRoom.validateEvent(e, e)); assert.ok(!earthRoom.validateEvent({ ...e, k: 3 }));
  const pos = G.surface(G.dirDeg(10, 20), 5000), fwd = G.norm(G.add(G.east(G.dirDeg(10, 20)), [0, 0.3, 0]));
  const d = decode(encode(pos, fwd, null));
  assert.ok(G.dist(d.pos, pos) < 0.1 && G.angleBetween(d.fwd, fwd) < 1e-3);
  const mid = blendPos(G.surface(G.dirDeg(0, 0), 1e4), G.surface(G.dirDeg(0, 120), 1e6), 0.5);
  assert.ok(G.len(mid) > G.A);
});

test('saved atlas only grows and both validators agree', () => {
  let d = rules.stamp(rules.records.initial, 3, 3, 2100);
  d = rules.stamp(d, 3, 1); d = rules.stamp(d, 5, 1);
  assert.equal(d.atlas.slice(3, 6), '301'); assert.equal(d.best, 2100); assert.equal(d.runs, 1);
  for (const v of [d, rules.records.initial, null, {}, { ...d, best: -1 }, { ...d, atlas: '9'.repeat(24) }, { ...d, x: 1 }]) assert.equal(rules.records.valid(v), earthSave(v));
  assert.match(rules.records.describe(d), /2 of 24/);
});

test('a solo expedition runs start to finish and moves on', () => {
  let now = NOW;
  const e = new Expedition({ seed: 3, now: () => now, site: 2 });
  assert.equal(e.enlist().site.i, 2);
  const r = e.start(); assert.equal(e.bots.length, 3);
  for (let i = 0; i < 2000 && r.phase !== 'scan'; i++) { now += 50; e.update(0.05, autopilot); }
  r.finish(90); e.report();
  const f = e.finalScore();
  assert.ok(f.crew && f.score > r.score);
  assert.equal(e.standings().find((x) => x.me).score, f.score);
  now += 1e6; e.update(0.05);
  assert.equal(e.standings().length, 4);
  e.release(); e.update(0.05); now += 60000; e.update(0.05);
  assert.notEqual(e.enlist().site.i, 2);
  assert.equal(e.enlist(11).site.i, 11); assert.ok(e.solo);
});

// A stand-in hub running the same reducer.
function hub() {
  const h = { now: NOW, w: rules.newWorld(77), seats: [] };
  h.client = (seat) => {
    h.seats.push(seat); rules.presence(h.w, seats(...h.seats), h.now);
    const live = { online: true, seat, peers: new Map(), names: new Map(), now: () => h.now, world: null };
    const e = new Expedition({ seed: 1, now: () => h.now, site: 6 }); e.live = live;
    const c = { e, live, sync() { live.world = JSON.parse(JSON.stringify(h.w)); }, send() { const s = e.rep(); if (s) { assert.ok(rules.validState(encode([7e6, 0, 0], [0, 1, 0], s))); rules.report(h.w, seat, s, h.now); } c.sync(); } };
    c.sync(); return c;
  };
  return h;
}

test('live expeditions keep the promised site and never make anyone wait', () => {
  const h = hub(), a = h.client(1), b = h.client(2);
  a.sync();
  a.live.peers.set(2, { state: rep({ a: A.approach }) }); b.live.peers.set(1, { state: rep({ a: A.fly }) });
  const want = (h.w.site + 5) % 24;
  assert.equal(a.e.enlist(-1, want).site.i, want);
  a.send(); assert.equal(h.w.site, want); assert.equal(a.e.enlisted, a.e.key());
  b.sync(); assert.equal(b.e.enlist(-1, 0).site.i, want); b.send();
  const ra = a.e.start(); assert.equal(a.e.bots.length, 1);
  for (let i = 0; i < 40; i++) a.e.update(0.05, {});
  assert.equal(ra.phase, 'count'); assert.ok(a.e.held > 1, 'holds for a crewmate');
  a.live.peers.set(2, { state: rep({ a: A.fly }) });
  const rb = b.e.start(); b.send();
  for (let i = 0; i < 200; i++) a.e.update(0.05, autopilot);
  a.send(); b.sync();
  b.live.peers.set(1, { state: rep({ a: A.fly }), pos: ra.pos });
  for (let i = 0; i < 80; i++) b.e.update(0.05, autopilot);
  assert.ok(rb.catchUp > 0.5, 'late pilot catches up');
  ra.finish(90); b.sync();
  const predicted = a.e.finalScore(); a.send();
  assert.deepEqual(a.e.finalScore(), predicted);
  // crewmate still flying: practise elsewhere at once
  a.e.release(); assert.equal(a.e.open, false);
  assert.ok(a.e.enlist()); assert.ok(a.e.solo);
  a.e.release();
  rb.finish(80); b.send(); a.sync();
  const next = a.e.enlist(); assert.equal(a.e.world.round, 1); assert.ok(!a.e.solo);
  a.send(); assert.equal(h.w.round, 1); assert.equal(a.e.course, next); assert.equal(a.e.enlisted, a.e.key());
  // losing the link mid-descent keeps the run
  const r2 = a.e.start(); a.live.online = false; a.e.update(0.05, {});
  assert.equal(a.e.run, r2); assert.equal(a.e.runKey, a.e.key());
});

test('peers interpolate between samples', () => {
  const p = new Peer(2, 'x'), at = (m) => encode([7e6, m, 0], [0, 1, 0], null);
  p.push(at(0), 1000); p.push(at(100), 1100);
  p.sample(1050 + T.peerLagMs); assert.ok(Math.abs(p.pos[1] - 50) < 1);
  p.sample(9999); assert.equal(p.pos[1], 100);
});

test('the live adapter joins, filters peers and leaves cleanly', async () => {
  const g = globalThis, saved = ['addEventListener', 'document', 'navigator'].map((k) => [k, Object.getOwnPropertyDescriptor(g, k)]);
  const def = (k, value) => Object.defineProperty(g, k, { value, configurable: true, writable: true });
  def('addEventListener', () => {}); def('document', { hidden: false }); def('navigator', { onLine: true });
  try {
    let opts, left = 0; const sent = [], events = [];
    const client = { playerId: 'me', onStatus() {}, now: () => NOW, joinLive: async (mode, o) => { opts = o; return { send: (s) => sent.push(s), emit: () => true, leave: () => left++ }; } };
    const L = new Live(client, { joined: (p) => events.push(p.name), event: (e) => events.push(e.k) });
    L.play(); await new Promise((r) => setImmediate(r));
    const st = encode([7e6, 0, 0], [0, 1, 0], null), w = rules.newWorld(1);
    const view = (members) => ({ shared: w, members: [{ playerId: 'me', seatId: 1, online: true, name: 'Me' }, ...members] });
    opts.onView(view([]));
    opts.onView(view([{ playerId: 'b', seatId: 2, online: true, name: 'B', state: st }, { playerId: 'c', seatId: 3, online: true, name: 'C', state: { ...st, x: 0 } }]));
    assert.deepEqual([...L.peers.keys()], [2]);
    opts.onEvent({ k: 1 }, 2); assert.deepEqual(events, ['B', 1]);
    L.send(st, 10000); L.send(st, 10050); L.send(st, 10500); L.send(st, 13000);
    assert.equal(sent.length, 2);
    assert.ok(L.emit(0, [1, 0, 0], 500));
    L.leave(); assert.equal(left, 1); assert.equal(L.peers.size, 0); assert.ok(!L.online);
    opts.onView(view([])); assert.ok(!L.online, 'late views are ignored');
  } finally { for (const [k, d] of saved) if (d) Object.defineProperty(g, k, d); else delete g[k]; }
});

test('atlas search', () => {
  assert.equal(search('matter').sites[0].id, 'matterhorn');
  assert.equal(search('na pali').sites[0].id, 'kauai');
  assert.equal(search('sydney').places[0].name, 'Sydney');
  assert.deepEqual(parseLatLon('-33.86, 151.21'), { lat: -33.86, lon: 151.21 });
  assert.deepEqual(parseLatLon('33.5 S 70 W'), { lat: -33.5, lon: -70 });
  assert.equal(parseLatLon('95, 10'), null);
  assert.ok(PLACES.length > 100 && PLACES.every((p) => p.name && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && 'cnr'.includes(p.kind)));
});
