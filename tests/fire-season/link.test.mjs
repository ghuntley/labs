import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { VALLEY, linksFor } from '../../services/realtime/fire-season.mjs';
import { T } from '../../games/fire-season/src/tuning.js';
import { Game } from '../../games/fire-season/src/sim.js';
import { MEDALS } from '../../games/fire-season/src/content.js';
import { Link, MODE, BOARD, RECORD, addResult, overview, readOverview } from '../../games/fire-season/src/link.js';

const rules = registry.get('fire-season');
const { shared, validate, max } = rules.liveModes[MODE];

// An in-memory stand-in for the hub, driving real Links on both ends.
function hub() {
  const h = { now: 1e6, w: shared.initial(777), seats: [], next: 1 };
  const presence = () => shared.presence(h.w, h.seats.map(s => ({ seatId: s.id, online: s.on })), h.now);
  h.view = () => JSON.parse(JSON.stringify({ shared: h.w, members: h.seats.map(s => ({ seatId: s.id, playerId: `p${s.id}`, name: `Guest-${s.id}`, online: s.on, state: s.state })) }));
  h.sync = () => { for (const s of h.seats) if (s.on) s.link.apply(h.view(), `p${s.id}`); };
  h.join = (run, seed = run) => {
    const g = new Game({ seed }); g.hr = null;
    const s = { id: h.next++, on: true, state: null, g, link: new Link(g, run) };
    h.seats.push(s); presence(); h.sync(); h.round(); h.round();
    return s;
  };
  h.send = s => { const p = JSON.parse(JSON.stringify(s.link.packet())); assert.ok(validate(p, s.state), JSON.stringify(p)); assert.ok(Buffer.byteLength(JSON.stringify(p)) <= 256); h.w = shared.reduce(h.w, p, s.state, { seatId: s.id, now: h.now }); s.state = p; };
  h.round = () => { for (const s of h.seats) if (s.on) h.send(s); shared.tick(h.w, h.now); h.sync(); };
  h.wait = ms => { for (let t = 0; t < ms; t += 500) { h.now += 500; for (const s of h.seats) for (let i = 0; i < 5; i++) { s.g.step(); s.link.update(0.1); } h.round(); } };
  h.leave = s => { h.seats.splice(h.seats.indexOf(s), 1); presence(); h.sync(); };
  return h;
}
const shift = s => { s.g.hr = null; s.g.startDay(); s.g.queue = [{ at: 1e9 }]; s.g.arsonDone = true; for (const n of s.g.sides) { n.aiNext = 1e9; n.aiHelp = 1e9; } };
const sideOf = (s, o) => s.g.sides.findIndex(n => n.live && n.seat === o.id);
const douse = g => { for (const i of [...g.fire.burning]) g.fire.douse(i, 99); g.step(); };

test('contracts are closed and bounded, and the largest packet fits', () => {
  const p = new Link(new Game({ seed: 1 }), 5).packet();
  assert.ok(validate(p, null));
  const big = { g: 1e9, o: 3, p: 4, d: 9, r: 3, w: 7, h: 100, f: 999, s: T.maxScore, e: '3'.repeat(12), m: 'f'.repeat(24), q: 1, n: 1e6, t: 1e9, k: 1, j: 1e9, l: 99, c: 300 };
  assert.ok(validate(big, null));
  assert.ok(Buffer.byteLength(JSON.stringify(big)) <= 256);
  for (const bad of [null, [], {}, { ...p, x: 1 }, { ...p, e: '9'.repeat(12) }, { ...p, m: '<script>' }, { ...p, f: 1000 }, { ...p, s: -1 }, { ...p, p: 1.5 }, { ...p, o: 4 }])
    assert.equal(validate(bad, null), false);
  assert.equal(validate({ ...p, n: 1 }, { ...p, n: 2 }), false);
  assert.equal(max, VALLEY.max);
  assert.equal(VALLEY.maxScore, T.maxScore);
  assert.equal(VALLEY.medals, (1 << MEDALS.length) - 1);
  const board = rules.boards[BOARD];
  assert.ok(board({ score: 100, stats: {} }) && !board({ score: T.maxScore + 1, stats: {} }) && !board({ score: 1, stats: { a: 1 } }));
  const g = new Game({ seed: 2 }); g.finish(true);
  for (const d of [RECORD.initial, addResult(RECORD.initial, g)]) { assert.ok(RECORD.valid(d)); assert.ok(rules.slots.auto[1](d)); }
  for (const d of [{ ...RECORD.initial, wins: 1 }, { ...RECORD.initial, name: 'x' }, { ...RECORD.initial, medals: 64 }]) { assert.ok(!RECORD.valid(d)); assert.ok(!rules.slots.auto[1](d)); }
});

test('neighbours pair up on matching borders and share a forecast', () => {
  assert.deepEqual(linksFor([{ id: 1, slot: 0, on: true }]), []);
  assert.equal(linksFor([0, 1, 2].map(i => ({ id: i + 1, slot: i, on: true }))).length, 3);
  const h = hub(), a = h.join(4), b = h.join(8); // same preferred slot
  assert.equal(a.g.weatherSeed, 777); assert.equal(b.g.weatherSeed, 777);
  const ka = sideOf(a, b), kb = sideOf(b, a);
  assert.ok(ka >= 0 && kb >= 0 && ka !== kb);
  assert.equal(a.g.sides[1 - ka].live, false);
  const c = h.join(9);
  assert.ok(a.g.sides.every(s => s.live) && c.g.sides.every(s => s.live));
  h.leave(c); h.leave(b);
  assert.ok(a.g.sides.every(s => !s.live));
  assert.notEqual(a.g.sides[0].n, a.g.sides[1].n);
});

test('aid crosses once, is rate limited, and waits for the next shift if needed', () => {
  const h = hub(), a = h.join(1), b = h.join(2);
  shift(a); shift(b); h.round();
  const k = sideOf(a, b);
  assert.ok(a.g.sendAid(k, 0).ok); a.link.sendAid(k, 0);
  h.round(); h.round(); h.round();
  assert.equal(b.g.stats.aidIn, 1);
  assert.equal(h.w.aid.length, 1);
  a.link.sendAid(k, 1); h.round(); h.round();
  assert.equal(b.g.stats.aidIn, 1, 'hub cooldown');
  // late joiners never replay old aid
  const c = h.join(3); assert.equal(c.link.banked.length, 0);
  b.g.endDay(true); h.now += VALLEY.aidGapMs; h.round();
  const kb = sideOf(a, b);
  a.link.sendAid(kb, 0); h.round(); h.round();
  assert.equal(b.link.banked.length, 1);
  b.g.nextDay(); shift(b); b.g.startFire(20, 37, 'x');
  for (let i = 0; i < 70; i++) { b.g.step(); b.link.update(0.1); }
  assert.equal(b.g.stats.aidIn, 2);
});

test('a first packet with an old aid counter is only a baseline', () => {
  const w = shared.initial(1);
  shared.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }]);
  const p = new Link(new Game({ seed: 1 }), 1).packet();
  shared.reduce(w, p, null, { seatId: 2, now: 0 });
  shared.reduce(w, { ...p, n: 7, t: 2 }, null, { seatId: 1, now: 0 });
  assert.equal(w.aid.length, 0);
  shared.reduce(w, { ...p, n: 8, t: 1 }, { ...p, n: 7 }, { seatId: 1, now: 0 });
  assert.equal(w.aid.length, 0, 'no aid to yourself');
});

test('joint boundary fires open for pairs on shift and pay both when both halves are out', () => {
  const h = hub(), a = h.join(1), b = h.join(2);
  shift(a); h.wait(VALLEY.firstFrontMs + 1000);
  assert.equal(h.w.fronts.length, 0, 'needs two on shift');
  shift(b); h.wait(VALLEY.firstFrontMs + 1500);
  assert.equal(h.w.fronts.length, 1);
  const ka = sideOf(a, b), kb = sideOf(b, a);
  assert.ok(a.g.sides[ka].joint && b.g.sides[kb].joint);
  assert.equal(a.g.sides[ka].joint.y, b.g.sides[kb].joint.y);
  douse(a.g); h.wait(VALLEY.frontMinMs + 500);
  assert.equal(a.g.stats.joint, 0, 'one half is not enough');
  douse(b.g); h.wait(1000);
  assert.equal(a.g.stats.joint, 1); assert.equal(b.g.stats.joint, 1); assert.equal(h.w.won, 1);
});

test('fronts expire, end with a shift, and hub state stays bounded', () => {
  const h = hub(), a = h.join(1), b = h.join(2);
  shift(a); shift(b); h.wait(VALLEY.firstFrontMs + 1500);
  b.g.endDay(true); h.round();
  assert.equal(h.w.fronts[0].st, 2);
  assert.equal(a.link.joint, null);
  const w = shared.initial(3);
  shared.presence(w, [1, 2, 3, 4].map(seatId => ({ seatId, online: true })));
  const base = { ...new Link(new Game({ seed: 1 }), 1).packet(), p: 1, c: 80 };
  const prev = {};
  let now = 0;
  for (let i = 0; i < 400; i++) {
    now += 5000;
    for (const id of [1, 2, 3, 4]) { const s = { ...base, o: id - 1, n: i, t: (id % 4) + 1 }; shared.reduce(w, s, prev[id] ?? null, { seatId: id, now }); prev[id] = s; }
    shared.tick(w, now);
  }
  assert.ok(w.aid.length <= VALLEY.aidInbox && w.fronts.length <= VALLEY.keepFronts && Object.keys(w.due).length <= 4);
  assert.ok(JSON.stringify(w).length < 4000);
});

test('border fire crosses into the facing side a limited number of times', () => {
  const h = hub(), a = h.join(1), b = h.join(2);
  shift(a); shift(b);
  const ka = sideOf(a, b), kb = sideOf(b, a);
  a.g.startFire(ka ? 55 : 12, 8, 'x', 'wild', 3);
  a.g.step();
  assert.ok(readOverview(overview(a.g)).some(Boolean));
  for (let i = 0; i < 100; i++) b.g.step();
  h.round();
  assert.equal(b.g.sides[kb].crossed, 1);
  for (let i = 0; i < 5; i++) { b.g.sides[kb].crossCool = 0; douse(b.g); h.round(); }
  assert.equal(b.g.sides[kb].crossed, 2);
  b.link.detach();
  assert.ok(b.g.sides.every(s => !s.live));
});
