import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Sim, encodeLayout, cellOf } from '../../games/rocket-factory/js/sim.js';
import { I, MI, RI, MACHINES } from '../../games/rocket-factory/js/data.js';
import { rules as T, feel as F } from '../../games/rocket-factory/js/tuning.js';
import { EMPTY, validSave, toSave, fromSave, hasProgress, encodeOp, decodeOp, TIME_BOARD } from '../../games/rocket-factory/js/save.js';
import { suggest, prefab } from '../../games/rocket-factory/js/planner.js';
import { coop, packet, expand, MODE } from '../../games/rocket-factory/js/live.js';
import { lesson, bestRecipe, choices, History, Counter, Streak, fmtTime, production } from '../../games/rocket-factory/js/guide.js';
import { Keys } from '../../games/rocket-factory/js/input.js';

const game = registry.get('rocket-factory'), mode = game.liveModes[MODE];

test('saves round-trip, fit 3 KiB and pass the same closed validator on both sides', () => {
  const server = game.slots.auto[1];
  const sim = prefab(new Sim(1), 4, { lines: 2 });
  sim.upgrades = 5; sim.tick = 12340;
  const d = toSave(sim, { best: 900, total: 2 });
  assert.ok(validSave(d) && server(d) && server(EMPTY) && hasProgress(d) && !hasProgress(EMPTY));
  assert.ok(Buffer.byteLength(JSON.stringify(d)) <= 3072);
  const worst = { ...d, secs: 9_999_999, best: 9_999_999, total: 999_999, launches: 9999, stock: d.stock.map(() => T.stockCap), map: 'A'.repeat(T.maxLayoutChars) };
  assert.ok(Buffer.byteLength(JSON.stringify(worst)) <= 3072);
  const back = fromSave(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(toSave(back, { best: 900, total: 2 }), d);
  for (const bad of [null, [], {}, 'x', { ...d, name: 'me' }, { ...d, volume: 1 }, { ...d, site: 2 }, { ...d, phase: -1 }, { ...d, secs: 1.5 },
    { ...d, stock: [1] }, { ...d, stock: d.stock.map(() => -1) }, { ...d, goal: [99999, 0, 0, 0] }, { ...d, goal: [] }, { ...d, up: 64 },
    { ...d, map: '<script>' }, { ...d, map: 'AAAA' }, { ...EMPTY, ready: 1 }]) {
    assert.equal(validSave(bad), false); assert.equal(server(bad), false);
  }
});

test('saving mid-launch resumes after the launch', () => {
  const sim = prefab(new Sim(0), 4);
  sim.goal = sim.goals.map(([, n]) => n); sim.checkPhase(); sim.run(700);
  sim.apply({ t: 'launch' });
  const d = toSave(sim);
  assert.ok(validSave(d));
  assert.equal(d.launches, 1); assert.equal(d.ready, 0); assert.equal(d.phase, 5);
});

test('launch board accepts only plausible times', () => {
  const ok = (score, stats = {}) => game.boards['launch-v1']({ score, stats });
  assert.ok(ok(TIME_BOARD - 600));
  for (const bad of [0, -1, TIME_BOARD, 1.5, '5']) assert.equal(ok(bad), false);
  assert.equal(ok(5000, { x: 1 }), false);
});

test('every order survives the wire; malformed orders do not', () => {
  const ops = [{ t: 'put', x: 10, z: 20, k: MI.assembler, d: 3, r: RI.gear }, { t: 'put', x: 0, z: 0, k: 0, d: 0, r: -1 },
    { t: 'belt', c: 500, dirs: [0, 0, 1, 1, 2, 3, 0] }, { t: 'split', c: 77, d: 2, s: 1 }, { t: 'del', cells: [1, 2, 2000] },
    { t: 'rot', c: 9 }, { t: 'clear', c: 2303 }, { t: 'recipe', c: 5, r: 4 }, { t: 'up', u: 3 }, { t: 'boost' }, { t: 'launch' }];
  for (const o of ops) assert.deepEqual(decodeOp(encodeOp(o)), o);
  const longest = encodeOp({ t: 'belt', c: 0, dirs: Array.from({ length: T.maxPathCells }, (_, i) => i & 1) });
  assert.ok(decodeOp(longest));
  for (const bad of ['', '_', '!!!!!!!!', 'A'.repeat(65), null, 7, {}, encodeOp({ t: 'rot', c: 4000 }), encodeOp(ops[0]) + 'AAAA']) assert.equal(decodeOp(bad), null);
  const many = expand({ t: 'del', cells: Array.from({ length: 100 }, (_, i) => i) });
  assert.equal(many.flatMap((o) => o.cells).length, 100);
  const p = packet({ x: 99, z: -5, k: 31 }, 3, 123456, [longest, longest, longest, longest, longest, longest]);
  assert.ok(JSON.stringify(p).length <= 256 && p.q.length >= 1);
  assert.ok(mode.validate(p, { n: 123456 }));
});

test('wire state is closed, bounded and strictly sequenced', () => {
  const op = encodeOp({ t: 'boost' });
  const s = { x: 10, z: 10, k: 0, e: 0, n: 1, q: [op] };
  assert.ok(mode.validate(s, null));
  assert.ok(mode.validate(s, s));
  for (const bad of [null, { ...s, stock: [9] }, { ...s, x: -1 }, { ...s, x: 9999 }, { ...s, n: 2 }, { ...s, q: ['nope!'] }, { ...s, q: 'x' },
    { ...s, n: 9, q: Array(9).fill(op) }, { ...s, k: 99 }]) assert.equal(mode.validate(bad, null), false);
  assert.equal(mode.validate({ ...s, n: 0, q: [] }, s), false);
  assert.ok(mode.validateEvent({ n: 1, k: 2, x: 5, z: 5 }, null));
  assert.equal(mode.validateEvent({ n: 1, k: 2, x: 5, z: 5 }, { n: 1 }), false);
  assert.equal(mode.validateEvent({ n: 2, k: 9, x: 5, z: 5 }, { n: 1 }), false);
});

// In-process stand-in for the hub, driving real client adapters.
function hub(seed = 0) {
  let now = 1000;
  const w = mode.shared.initial(seed), seats = new Map();
  let next = 1;
  const presence = () => mode.shared.presence(w, [...seats.values()].map((s) => ({ seatId: s.seatId, online: true })), now);
  const view = () => JSON.parse(JSON.stringify({ roomId: 'r1', members: [...seats.values()].map(({ seatId, playerId, state }) => ({ seatId, playerId, name: playerId, online: true, state })), shared: w }));
  const push = () => { for (const s of seats.values()) s.opts.onView(view()); };
  const H = {
    w, seats, push,
    advance(ms) { for (let t = 0; t < ms; t += 100) { now += 100; mode.shared.tick(w, now); } push(); },
    flush() {
      for (const s of seats.values()) {
        if (!s.out) continue;
        const st = s.out; s.out = null;
        assert.ok(JSON.stringify(st).length <= 256);
        assert.ok(mode.validate(st, s.state), 'client sent an invalid packet');
        mode.shared.reduce(w, st, s.state, { seatId: s.seatId, now });
        s.state = st;
      }
      push();
    },
    async client(name) {
      const log = { worlds: 0, pings: [], status: [] };
      const c = coop({ world: () => log.worlds++, ping: (p, k) => log.pings.push(k), status: (s) => log.status.push(s) });
      c.attach({
        playerId: name, onStatus() {},
        async joinLive(m, opts) {
          const s = { seatId: next++, playerId: name, state: null, opts, out: null };
          seats.set(name, s); presence();
          opts.onView(view());
          return { send(st) { s.out = JSON.parse(JSON.stringify(st)); return true; }, leave() { seats.delete(name); presence(); opts.onClose('left'); push(); },
            emit(e) { for (const o of seats.values()) if (o !== s) o.opts.onEvent(e, s.seatId); return true; } };
        },
      });
      c.start();
      await new Promise((r) => setImmediate(r));
      push();
      c.log = log;
      return c;
    },
  };
  return H;
}

test('two builders share one authoritative factory', async () => {
  const H = hub(), a = await H.client('a'), b = await H.client('b');
  assert.ok(a.online && b.online);
  assert.equal(a.peers.size, 1);
  assert.notEqual(a.me.color, b.me.color);
  const plan = suggest(a.sim).plan;
  assert.equal(a.order(plan[0]), '');
  assert.equal(a.sim.machines.length, 1, 'predicted locally');
  // b races for the same deposit.
  assert.equal(b.order(plan[0]), '');
  H.flush();
  assert.equal(b.sim.machines.length, 1);
  assert.equal(H.w.s[I.plate], T.startStock.plate - MACHINES[0].cost[0][1], 'charged once');
  assert.deepEqual(b.sim.stock, H.w.s);
  for (const o of plan.slice(1)) assert.equal(b.order(o), '');
  for (let i = 0; i < 4; i++) H.flush();
  assert.equal(encodeLayout(a.sim), H.w.map);
  assert.equal(b.pending, 0);
  H.advance(60000);
  assert.equal(H.w.p, 1);
  assert.equal(a.sim.phase, 1);
  assert.ok(a.sim.events.some((e) => e.e === 'phase'));
  assert.ok(a.ping(3, 10, 10));
  assert.deepEqual(b.log.pings, [3]);
  // A late joiner sees the same factory.
  const c = await H.client('c');
  assert.equal(encodeLayout(c.sim), H.w.map);
  assert.ok(c.sim.itemCount() > 0);
  c.stop();
  assert.equal(a.peers.size, 1);
  // Reset needs consent of an empty crew or a finished launch.
  a.reset(); H.flush();
  assert.equal(H.w.e, 0);
  b.stop();
  a.reset(); a.order({ t: 'boost' });
  for (let i = 0; i < 3; i++) H.flush();
  assert.equal(H.w.e, 1);
  assert.equal(a.sim.machines.length, 0);
  assert.equal(a.sim.boostUntil, 0, 'stale orders are dropped');
  assert.equal(a.pending, 0);
});

test('mass demolition by one crewmate is throttled and the yard idles when empty', async () => {
  const H = hub();
  await H.client('a'); await H.client('b');
  const s = H.seats.get('a');
  let n = 0, now = 1000;
  const send = (ops) => { const st = { x: 0, z: 0, k: 0, e: 0, n: (n += ops.length), q: ops.map(encodeOp) }; assert.ok(mode.validate(st, s.state)); mode.shared.reduce(H.w, st, s.state, { seatId: s.seatId, now }); s.state = st; now += 100; };
  let removed = 0;
  for (let i = 0; i < 40; i++) {
    send([{ t: 'put', k: MI.smelter, x: 20, z: 24, d: 0, r: -1 }]);
    const had = H.w.map;
    send([{ t: 'del', cells: [cellOf(20, 24)] }]);
    if (H.w.map !== had) removed++;
  }
  assert.ok(removed >= 10 && removed < 20, `removed ${removed}`);
  mode.shared.presence(H.w, [{ seatId: 1, online: false }], now);
  const t = H.w.t;
  assert.equal(mode.shared.tick(H.w, now + 5000), false);
  assert.equal(H.w.t, t);
});

test('orders are refused while disconnected', () => {
  assert.match(coop({}).order({ t: 'boost' }), /Reconnect/);
});

// ---------------------------------------------------------------- guidance and feel
test('the opening lesson follows the factory state', () => {
  const s = new Sim(0);
  assert.equal(lesson(s).id, 'drill');
  const plan = suggest(s).plan;
  s.apply(plan[0]); assert.equal(lesson(s).id, 'smelter');
  s.apply(plan[1]); assert.equal(lesson(s).id, 'link1');
  s.apply(plan[2]); assert.equal(lesson(s).id, 'link2');
  s.apply(plan[3]); assert.equal(lesson(s).id, 'wait');
  assert.equal(production(s).find((r) => r.item === I.plate).make, 60);
});

test('recipe defaults follow the project', () => {
  const s = new Sim(0);
  assert.deepEqual(choices(s, MI.smelter), [-1]);
  s.phase = 1; s.goal = [0, 0];
  assert.equal(bestRecipe(s, MI.assembler), RI.gear);
  s.goal = [s.goals[0][1], 0];
  assert.equal(bestRecipe(s, MI.assembler), RI.circuit);
  s.phase = 2; s.goal = [0, 0];
  assert.deepEqual(choices(s, MI.smelter), [-1, RI.steel]);
});

test('undo restores layout and exact cost', () => {
  const s = new Sim(0), h = new History(), before = toSave(s);
  assert.ok(h.undo(s));
  for (const o of suggest(s).plan) assert.equal(h.record(s, () => s.apply(o)), '');
  assert.ok(h.record(s, () => s.apply({ t: 'launch' })));
  while (h.stack.length) assert.equal(h.undo(s), '');
  assert.deepEqual(toSave(s), before);
});

test('streak pitch climbs inside the window and resets outside it', () => {
  const k = new Streak(F.streakResetSec, F.streakMaxSteps);
  assert.equal(k.hit(10), 0);
  assert.equal(k.hit(10 + F.streakResetSec - 0.01), 1);
  assert.equal(k.hit(10 + 2 * F.streakResetSec + 0.01), 0);
  for (let i = 0; i < 50; i++) k.hit(20 + i * 0.01);
  assert.equal(k.n, F.streakMaxSteps);
});

test('counters settle the same at 30, 60 and 144 fps', () => {
  const at = (fps) => { const c = new Counter(0); for (let i = 0; i < Math.round(fps * 0.2); i++) c.step(1000, 1 / fps, F.countUpSec); return c.v; };
  assert.ok(Math.abs(at(30) - at(60)) < 1 && Math.abs(at(60) - at(144)) < 15);
  const c = new Counter(0);
  for (let i = 0; i < 120; i++) c.step(50, 1 / 60, F.countUpSec);
  assert.equal(c.v, 50);
  assert.equal(fmtTime(754), '12:34');
});

test('newest direction wins and clearing drops held keys', () => {
  const k = new Keys();
  k.press('A'); k.press('D');
  assert.equal(k.axis(['A'], ['D']), 1);
  k.release('D');
  assert.equal(k.axis(['A'], ['D']), -1);
  k.clear();
  assert.equal(k.axis(['A'], ['D']), 0);
});
