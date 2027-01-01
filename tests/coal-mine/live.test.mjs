import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as P from '../../games/coal-mine/js/pit.js';
import * as M from '../../games/coal-mine/js/mine.js';
import * as C from '../../games/coal-mine/js/coal.js';
import { fresh, LIMITS, KIT, KIT_IDS, validSave } from '../../games/coal-mine/js/career.js';
import { T } from '../../games/coal-mine/js/tuning.js';
import { Shift, ACTS } from '../../games/coal-mine/js/sim.js';
import { connect, encodePose, batch, Peer, shortName, EV } from '../../games/coal-mine/js/live.js';

const game = registry.get('coal-mine'), mode = game.liveModes['pit-v1'];
const at = (x, z) => ({ x: Math.round(x * 100), z: Math.round(z * 100) });
const near = (slot) => at(M.SLOTS[slot].dx, M.SLOTS[slot].dz);
const scale = at(M.STATIONS.scale.x, M.STATIONS.scale.z);
const code = C.encode({ shape: 20, grade: 1 });
function pit(n = 2) {
  const w = P.initial(5);
  P.presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), 1000);
  return w;
}
let clock = 1000;
const hit = (w, seat, slot, dmg) => P.act(w, seat, 1, [P.OP.hit, slot, dmg], near(slot), (clock += 400));
const cut = (w, seat, slot) => { while (w.slots[slot][1] > 0) assert.ok(hit(w, seat, slot, 60)); };

test('client and hub agree on limits', () => {
  assert.equal(T.maxHit, P.PIT.maxHit);
  assert.ok(ACTS.length <= 16);
  assert.ok((T.liftSec * T.cleanFrom * 0.82 + T.downswingSec + T.recoverSec) * 1000 > P.PIT.hitGapMs);
  assert.ok(T.reachM * 100 < P.PIT.reachCm && T.pickReachM * 100 < P.PIT.reachCm);
  assert.equal(mode.max, 8);
});

test('saves and scores pass the same closed validator on both sides', () => {
  const server = game.slots.auto[1];
  const top = { ...LIMITS, ...Object.fromEntries(KIT_IDS.map((k) => [k, KIT[k].levels.length - 1])) };
  for (const d of [fresh(), top]) assert.ok(server(d) && validSave(d));
  assert.ok(JSON.stringify(top).length < 3000);
  for (const k of Object.keys(top)) { const d = { ...top, [k]: top[k] + 1 }; assert.ok(!server(d) && !validSave(d), k); }
  for (const d of [null, [], {}, { ...fresh(), x: 1 }, { ...fresh(), kg: 1.5 }]) assert.ok(!server(d) && !validSave(d));
  const board = game.boards['load-v1'];
  assert.ok(board({ score: 264, stats: {} }));
  assert.ok(!board({ score: 0, stats: {} }) && !board({ score: 4001, stats: {} }) && !board({ score: 10, stats: { a: 1 } }));
});

test('poses and events are bounded', () => {
  const g = new Shift();
  const ops = [0, 1, 2, 3].map(() => ({ q: [P.OP.drop, C.encode({ shape: 29, grade: 5, dirt: 1, fossil: 1, v: 15 }), 4095], x: -1800, z: -7700 }));
  const s = encodePose(g, 9000000, ops);
  assert.ok(mode.validate(s, { n: 9000000 }));
  assert.ok(JSON.stringify({ ...s, h: 1e9, r: -314, k: 4000, l: -100, a: 15 }).length <= 256);
  assert.ok(mode.validate(encodePose(g, 0, []), null));
  const ok = encodePose(g, 0, []);
  for (const bad of [{ x: 1e6 }, { r: 400 }, { a: 16 }, { k: -1 }, { l: 101 }, { n: 1 }, { extra: 1 }, { q: 'x' }, { n: 1, q: [[1, 0, 61]] }, { n: 1, q: [[1, 999, 5]] }, { n: 1, q: [[3, 63, 0]] }, { n: 1, q: [[9, 0, 0]] }, { n: 1, q: [[2, 1]] }])
    assert.ok(!mode.validate({ ...ok, ...bad }, null), JSON.stringify(bad));
  assert.ok(!mode.validate(ok, { n: 5 }), 'op counter never runs backwards');
  assert.ok(mode.validateEvent({ n: 1, t: EV.wave, v: 2 }, null));
  assert.ok(!mode.validateEvent({ n: 1, t: 0, v: 0 }, { n: 1 }) && !mode.validateEvent({ n: 2, t: 9, v: 0 }, null));
  assert.equal(batch([{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 900, z: 0 }]).length, 2);
});

test('repeated samples apply each op once', () => {
  const w = pit(), before = w.slots[0][1];
  const s = { ...near(0), n: 2, q: [[P.OP.hit, 0, 10], [P.OP.hit, 0, 10]] };
  P.reduce(w, s, null, { seatId: 1, now: 2000 });
  P.reduce(w, s, s, { seatId: 1, now: 2100 });
  P.reduce(w, { ...s, n: 3, q: [...s.q, [P.OP.hit, 0, 5]] }, s, { seatId: 1, now: 2200 });
  assert.equal(w.slots[0][1], before - 25);
});

test('strikes need reach and are paced', () => {
  const w = pit();
  assert.equal(P.act(w, 1, 1, [P.OP.hit, 0, 10], scale, 2000), false);
  assert.equal(P.act(w, 7, 1, [P.OP.hit, 0, 10], near(0), 2000), false);
  let n = 0;
  for (let i = 0; i < 20; i++) if (P.act(w, 1, i, [P.OP.hit, 0, 1], near(0), 2000)) n++;
  assert.equal(n, P.PIT.hitBurst);
});

test('shared cutting: most work keeps the lump, helpers are paid', () => {
  const w = pit();
  hit(w, 2, 0, 30);
  cut(w, 1, 0);
  assert.equal(w.drops.length, 1);
  assert.equal(w.drops[0][4], 1);
  assert.ok(w.seats[1].share > 0 && w.seats[0].share === 0);
  const id = w.drops[0][0];
  assert.equal(P.act(w, 2, 5, [P.OP.take, id, 0], near(0), clock), false);
  assert.ok(P.act(w, 2, 6, [P.OP.take, id, 0], near(0), clock + P.PIT.claimMs));
  assert.equal(w.seats[1].got[0][0], 6);
  assert.equal(P.act(w, 1, 7, [P.OP.take, id, 0], near(0), clock + P.PIT.claimMs), false, 'one lump, one taker');
  assert.ok(P.tick(w, clock + P.PIT.regrowMs + 1));
  assert.ok(w.slots[0][1] > 0 && w.slots[0][2] === 1);
});

test('weighing fills the crew wagon and pays everyone who helped fill it', () => {
  const w = pit(3);
  assert.equal(P.act(w, 1, 1, [P.OP.weigh, code, 0], near(0), 2000), false);
  P.act(w, 2, 1, [P.OP.weigh, code, 0], scale, 2000);
  let t = 3000;
  while (!w.wagons) assert.ok(P.act(w, 1, 1, [P.OP.weigh, code, 0], scale, (t += 500)));
  assert.ok(w.seats[0].share > 0 && w.seats[1].share > 0 && w.seats[2].share === 0);
  for (let i = 1; i < 12; i++) assert.ok(P.wagonGoal(i) > P.wagonGoal(i - 1));
});

test('the shared world stays small under abuse', () => {
  const w = pit(8);
  let t = 2000;
  for (let i = 0; i < 300; i++) P.act(w, 1 + (i % 8), i, [P.OP.drop, code, 4095], at(0, 0), (t += 200));
  assert.equal(w.drops.length, P.PIT.maxDrops);
  for (const s of M.SLOTS) for (let k = 1; k <= 8; k++) hit(w, k, s.id, 1);
  assert.ok(JSON.stringify(w).length < 12000, `${JSON.stringify(w).length} bytes`);
  P.presence(w, [{ seatId: 1, online: true }], t);
  assert.ok(w.drops.every((d) => d[4] <= 1));
  for (let i = 0; i < 40; i++) P.tick(w, t + P.PIT.dropLifeMs + 1);
  assert.equal(w.drops.length, 0);
});

test('seams yield their own coal', () => {
  const seen = {};
  for (let gen = 1; gen < 40; gen++) for (const s of M.SLOTS) {
    const c = P.seamLump(3, s.id, gen);
    assert.ok(C.validCode(c));
    (seen[s.face] ||= new Set()).add(C.decode(c).grade);
  }
  assert.ok(!seen[0].has(4) && seen[7].has(4) && seen[5].has(2));
});

test('peers glide between samples', () => {
  const p = new Peer(2, 'x');
  const s = (x) => ({ x, z: 0, r: 0, a: 1, k: 100, l: 0, h: 0 });
  p.push(s(0), 1, 1000); p.push(s(100), 2, 1100); p.push(s(900), 2, 1150);
  p.sample(1250, 0.016);
  assert.ok(Math.abs(p.x - 0.5) < 0.01 && p.kg === 10 && p.act === 'walk');
  assert.equal(shortName('Guest-B41C3ED6'), 'Collier B41C');
});

// A stand-in hub that runs the registered rules, to exercise the client adapter.
function hub() {
  globalThis.document = { hidden: false };
  globalThis.addEventListener = () => {};
  let now = 1e6, nextSeat = 1;
  const w = mode.shared.initial(11), members = [];
  const view = () => structuredClone({ roomId: 'r', serverMs: now, shared: w, members: members.map(({ o, ...m }) => m) });
  const presence = () => mode.shared.presence(w, members, now);
  const push = () => { for (const m of members) m.o.onView(view()); };
  const client = (id) => ({
    playerId: id, now: () => now, onStatus(f) { this.status = f; },
    async joinLive(_, o) {
      const m = { playerId: id, seatId: nextSeat++, name: 'Guest-' + id, online: true, seq: 0, state: null, o };
      members.push(m); presence(); push();
      return {
        get view() { return view(); },
        send(s) { assert.ok(mode.validate(s, m.state), JSON.stringify(s)); mode.shared.reduce(w, s, m.state, { seatId: m.seatId, now }); m.state = s; m.seq++; return true; },
        emit(e) { for (const q of members) if (q !== m) q.o.onEvent(e, m.seatId); },
        leave() { members.splice(members.indexOf(m), 1); presence(); push(); },
      };
    },
  });
  return { w, client, push, advance(ms) { now += ms; push(); } };
}
async function collier(h, id) {
  const log = [], g = new Shift({ seed: 2, fx: (t, d) => log.push({ t, ...d }) });
  const live = connect(() => g, { event: (e) => log.push({ ...e, t: 'ev' }), status: (s) => (live.status = s) });
  live.attach(h.client(id)); live.play();
  await new Promise((r) => setImmediate(r));
  return { g, live, log, saw: (t) => log.filter((e) => e.t === t) };
}

test('two clients share a pit, trade work and fall back to solo', async () => {
  const h = hub();
  const a = await collier(h, 'AAAA1111');
  assert.equal(a.live.status, 'live');
  assert.equal(a.g.online, false, 'alone, the private pit carries on');
  a.g.loose.push(code); a.g.discard(0);
  const b = await collier(h, 'BBBB2222');
  h.advance(200); h.advance(200);
  assert.ok(a.g.online && b.g.online);
  assert.equal(h.w.drops.length, 1, 'coal already cut comes along');
  assert.notEqual(a.g.coat, b.g.coat);
  assert.ok(Math.hypot(a.g.p.x - b.g.p.x, a.g.p.z - b.g.p.z) > 0.5);

  const s = M.SLOTS[1];
  for (const c of [a, b]) Object.assign(c.g.p, { x: s.dx, z: s.dz });
  b.g.op([P.OP.hit, 1, 20]); h.advance(400);
  while (h.w.slots[1][1] > 0) { a.g.op([P.OP.hit, 1, 50]); h.advance(400); }
  assert.ok(a.saw('break')[0].mine && !b.saw('break')[0].mine);
  assert.ok(b.g.save.scrip > 0);

  // heave through the hub
  a.g.assist.autoHold = true;
  a.g.step({}, T.stepSec);
  a.g.press('work');
  for (let i = 0; i < 400 && !a.g.pendingTake; i++) a.g.step({}, T.stepSec);
  assert.ok(a.g.pendingTake);
  h.advance(200);
  assert.equal(a.g.mode, 'pack');
  a.g.autoStow(); a.g.closePack();
  Object.assign(a.g.p, { x: M.STATIONS.scale.x, z: M.STATIONS.scale.z });
  a.g.step({}, T.stepSec); a.g.press('work');
  for (let i = 0; i < 400 && !a.g.stats.loads; i++) a.g.step({}, T.stepSec);
  h.advance(200);
  assert.ok(b.g.world.kg > 0 && b.g.world.kg === h.w.kg);

  a.live.emit(EV.wave, 1);
  assert.equal(b.saw('ev').length, 1);
  a.live.update(0.2); h.advance(200); b.live.update(0.2);
  assert.equal(b.live.list().length, 1);

  a.live.leave();
  assert.ok(!a.g.online && a.g.world.kg === h.w.kg);
  for (let i = 0; i < 25; i++) b.live.update(1);
  assert.ok(!b.g.online, 'left alone, back to a private pit');
  b.live.leave();
});

test('a lump confirmed late still arrives, once', () => {
  const g = new Shift(), w = pit();
  w.seats[0].got.push([1, code]);
  g.acked = 1; g.adopt(structuredClone(w), 1, true);
  assert.equal(g.loose.length, 0, 'old deliveries are not repeated');
  g.pendingTake = { n: 2, t: -10 };
  g.adopt(structuredClone(w), 1, false);
  assert.equal(g.pendingTake, null);
  w.seats[0].got.push([2, code]);
  g.acked = 2;
  g.adopt(structuredClone(w), 1, false); g.adopt(structuredClone(w), 1, false);
  assert.deepEqual(g.loose, [code]);
});
