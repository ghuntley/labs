import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../games/orc-gladiators/js/wire.js';
import { Arena, OP, WARES } from '../../games/orc-gladiators/js/sim.js';
import { Link } from '../../games/orc-gladiators/js/net.js';
import { botThink } from '../../games/orc-gladiators/js/bots.js';
import { T } from '../../games/orc-gladiators/js/tuning.js';

function hub() {
  const w = W.initial(42), seats = [], prev = {};
  const H = {
    w, now: 1000,
    join(id) { seats.push({ seatId: id, online: true }); W.presence(w, seats, H.now); return { id, n: 0, c: 0, g: w.gen }; },
    set(id, online) { seats.find(s => s.seatId === id).online = online; W.presence(w, seats, H.now); },
    leave(id) { seats.splice(seats.findIndex(s => s.seatId === id), 1); W.presence(w, seats, H.now); },
    send(s, q = [], p = [0, 0, 0, 0, 1, 0]) {
      s.n += q.length;
      const pkt = { g: s.g, c: s.c, p, n: s.n, q };
      assert.ok(W.validPacket(pkt, prev[s.id]), JSON.stringify(pkt));
      assert.ok(JSON.stringify(pkt).length <= 256);
      W.reduce(w, pkt, prev[s.id], { seatId: s.id, now: H.now }); prev[s.id] = pkt;
      return pkt;
    },
    run(ms, each) { for (let t = 0; t < ms; t += 50) { H.now += 50; W.tick(w, H.now); each?.(); } },
    get sim() { return W.hubSim(w); },
    hero: id => W.hubSim(w).heroes.find(h => h.owner === id),
  };
  return H;
}

test('packets are validated strictly', () => {
  const ok = { g: 0, c: 3, p: [0, 0, 0, 0, 0, 0], n: 1, q: [[OP.USE, 0, 5]] };
  assert.ok(W.validPacket(ok, null));
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, c: 99 }, { ...ok, p: [0, 0, 0, 0, 0] }, { ...ok, p: [9999, 0, 0, 0, 0, 0] }, { ...ok, p: [0.5, 0, 0, 0, 0, 0] },
    { ...ok, n: 0 }, { ...ok, q: [[99]] }, { ...ok, q: [[OP.USE, 10, 1]] }, { ...ok, q: [[OP.BUY, 9, 0]] }, { ...ok, q: [[OP.SEED3, 99]] }, { ...ok, n: 9, q: Array(7).fill([1]) }, { ...ok, q: ['x'] }])
    assert.equal(W.validPacket(bad, null), false, JSON.stringify(bad));
  assert.equal(W.validPacket(ok, { n: 2 }), false);
  assert.ok(W.validEvent({ n: 1, k: 2 }, null));
  assert.equal(W.validEvent({ n: 1, k: 2 }, { n: 1 }), false);
  assert.equal(W.validEvent({ n: 2, k: 8 }, null), false);
  assert.ok(W.validPacket({ ...ok, p: W.packPose({ x: NaN, z: 1e9, face: -7, warp: 300 }, Infinity) }, null));
});

test('a second gladiator wakes the hub, which carries on the furthest run', () => {
  const H = hub(), a = H.join(1);
  const local = new Arena({ seed: 3, wave: 4, diff: 2 }), me = local.addHero(2);
  me.gold = 333; local.score = 4000;
  a.c = 2 + 8 * 3;
  H.send(a, W.seedOps(local, me));
  assert.equal(H.w.on, 0);
  const b = H.join(2); b.c = 3;
  H.send(b, W.seedOps(new Arena(), new Arena().addHero(3)));
  assert.equal(H.w.on, 1);
  const sim = H.sim;
  assert.equal(sim.wave, 4); assert.equal(sim.diff, 2); assert.equal(sim.score, 4000);
  assert.equal(sim.heroes.length, 4);
  assert.equal(H.hero(1).gold, 333); assert.equal(H.hero(1).skin, 3); assert.equal(H.hero(2).cls, 3);
  assert.equal(H.hero(1).weapon, me.weapon);
});

test('commands apply once, poses move heroes, and stale generations are ignored', () => {
  const H = hub(), a = H.join(1), b = H.join(2);
  H.send(a); H.send(b); a.g = b.g = H.w.gen;
  const h = H.hero(1); h.gold = 500;
  const pkt = H.send(a, [[OP.BUY, WARES.indexOf('weapon'), 0]], [100, -60, 64, 1, h.warp, 10]);
  assert.equal(h.weapon, 1); assert.equal(h.x, 5); assert.equal(h.z, -3); assert.equal(h.y, 0.5);
  W.reduce(H.w, pkt, pkt, { seatId: 1, now: H.now });
  assert.equal(h.weapon, 1);
  H.send(a, [], [0, 0, 0, 0, h.warp + 1, 0]); assert.equal(h.x, 5);
  a.g = 0; H.send(a, [[OP.BUY, 0, 0]]); assert.equal(h.weapon, 1);
  a.g = H.w.gen;
  H.send(a, [[OP.READY, 1]]); H.run(200); assert.equal(H.sim.phase, 'prep');
  H.send(b, [[OP.READY, 1]]); H.run(200); assert.equal(H.sim.phase, 'fight');
});

test('the mirror follows a whole shared run and snapshots stay small', () => {
  const H = hub(), a = H.join(1), b = H.join(2); b.c = 3;
  H.send(a); H.send(b); a.g = b.g = H.w.gen;
  const m = new W.Mirror(); m.me = H.hero(1).id; m.apply(H.w);
  let biggest = 0, seen = new Set(), i = 0;
  const sim = H.sim;
  while (sim.phase !== 'won' && sim.phase !== 'lost' && i < 20 * 1500) {
    for (const s of [a, b]) {
      const h = H.hero(s.id);
      if (sim.phase === 'prep' && !h.ready) H.send(s, [[OP.BOON, 0], [OP.READY, 1]], W.packPose(h));
      // drive the seated heroes through the real command path
      const ghost = Object.create(h); ghost.cds = [...h.cds]; ghost.bot = true;
      const ops = [], use = sim.use;
      sim.use = (_, slot, tid = ghost.target) => { if (ops.length < 3) ops.push([OP.USE, slot, tid || 0]); return true; };
      const cc = sim.cancelCast; sim.cancelCast = () => {};
      botThink(sim, ghost, 0.05); sim.use = use; sim.cancelCast = cc;
      if (ops.length || i % 2 === 0) H.send(s, [[OP.AIM, ghost.target, ghost.auto ? 1 : 0], ...ops], W.packPose(ghost));
    }
    H.run(50); i++;
    if (i % 2 === 0) {
      const json = JSON.stringify(H.w); biggest = Math.max(biggest, json.length);
      m.apply(JSON.parse(json)); m.glide(0.1);
      for (const e of m.events.splice(0)) { assert.ok(e.e); seen.add(e.e); }
      if (i % 200 === 0) {
        assert.equal(m.wave, sim.wave); assert.equal(m.level, sim.level);
        assert.equal(m.foes.length, sim.foes.length);
        assert.equal(m.unit(m.me).gold, H.hero(1).gold);
      }
    }
  }
  assert.ok(sim.wave >= 6, `reached wave ${sim.wave}`);
  assert.ok(biggest < 24000, `snapshot ${biggest}`);
  for (const e of ['hit', 'act', 'die', 'wave', 'clear', 'blast', 'windup', 'level', 'boss']) assert.ok(seen.has(e), e);
  m.apply(JSON.parse(JSON.stringify(H.w)));
  assert.equal(m.phase, sim.phase);
  H.send(a, [[OP.AGAIN]]); H.send(b, [[OP.AGAIN]]); H.run(200);
  assert.equal(H.w.gen, a.g + 1); assert.equal(H.sim.phase, 'prep');
});

test('leaving hands the run back to local play', () => {
  const H = hub(), a = H.join(1), b = H.join(2);
  H.send(a); H.send(b);
  H.sim.skipTo(3); H.hero(1).gold = 222;
  H.set(2, false); assert.equal(H.w.on, 1); assert.equal(H.sim.heroes.length, 4);
  H.set(2, true); assert.ok(H.hero(2));
  H.run(200);
  const m = new W.Mirror(); m.me = H.hero(1).id; m.apply(H.w);
  H.set(2, false); H.run(W.ALONE_MS + 500);
  assert.equal(H.w.on, 0);
  const { sim, me } = W.resumeLocal(m, m.me, 5);
  assert.equal(sim.wave, 3); assert.equal(me.gold, 222); assert.equal(sim.heroes.length, 4);
  for (let i = 0; i < 400; i++) sim.step();
  assert.equal(sim.phase, 'fight');
});

test('the mirror keeps one body per hero as players come and go', () => {
  const H = hub(), m = new W.Mirror(), seats = [];
  const check = () => { m.apply(JSON.parse(JSON.stringify(H.w))); assert.deepEqual(m.heroes.map(h => h.id).sort(), H.sim.heroes.map(h => h.id).sort()); };
  for (let i = 1; i <= 5; i++) { const s = H.join(i); s.c = i % 4; H.send(s); seats.push(s); if (i > 1) check(); }
  H.leave(2); check(); H.leave(3); check();
  const s = H.join(6); H.send(s); check(); H.run(500); check();
  assert.equal(m.heroes.length, 4);
  for (const id of [1, 4, 5, 6]) H.set(id, false);
  assert.equal(H.w.on, 0, 'an abandoned pit closes');
});

test('the link joins, shares and falls back', async () => {
  const H = hub();
  const local = new Arena({ seed: 1 }), me = local.addHero(1);
  let shared = null, solo = null, view;
  const link = new Link({ local: () => ({ sim: local, me }), shared: (m, h) => { shared = { m, h }; }, solo: (m, id) => { solo = id; } });
  let opts, prev = null;
  const snap = () => ({ shared: JSON.parse(JSON.stringify(H.w)), members: [{ playerId: 'p', seatId: 1, name: 'Ash', online: true, state: prev }] });
  link.setClient({ playerId: 'p', onStatus() {}, async joinLive(mode, o) {
    opts = o; H.join(1);
    return { view: snap(), leave() {}, emit() {}, send(s) { assert.ok(W.validPacket(s, prev)); W.reduce(H.w, s, prev, { seatId: 1, now: H.now }); prev = s; return true; } };
  } });
  link.attach(); await new Promise(r => setTimeout(r, 0));
  assert.equal(link.status, 'live');
  const b = H.join(2); H.send(b); b.g = H.w.gen;
  opts.onView(snap());
  assert.ok(shared && link.shared); assert.equal(shared.h.cls, 1); assert.equal(shared.h.name, 'Ash');
  link.send([OP.READY, 1]); link.update(0.1);
  assert.equal(H.hero(1).ready, true);
  H.leave(2); opts.onView(snap());
  assert.equal(solo, shared.h.id); assert.equal(link.shared, false);
  link.leave(); assert.equal(link.status, 'off');
  assert.ok(T.sendHz <= 15);
});
