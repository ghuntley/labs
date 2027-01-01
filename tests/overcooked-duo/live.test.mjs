import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, Mirror, hub, duo, validPacket, prefs, encode, decode, LIVE } from '../../games/overcooked-duo/core/live.js';
import { Kitchen, OP } from '../../games/overcooked-duo/core/sim.js';
import { attach, drive } from '../../games/overcooked-duo/core/ai.js';
import { LEVELS } from '../../games/overcooked-duo/core/levels.js';

const wire = o => JSON.parse(JSON.stringify(o));
const pk = (o = {}) => ({ k: 1, x: 300, z: 300, f: 0, b: 0, w: 0, p: 0, n: 0, q: [], ...o });

test('packets are closed, bounded and fit in 256 bytes', () => {
  assert.ok(validPacket(pk()));
  const big = pk({ k: 100000, x: 3200, z: 3200, f: 6283, b: 7, w: 255, p: 255, n: 1e8, q: Array(LIVE.maxCmds).fill([OP.FLOOR, 999999, 16384]) });
  assert.ok(validPacket(big)); assert.ok(JSON.stringify(big).length <= 256);
  for (const bad of [null, [], {}, pk({ extra: 1 }), pk({ x: -1 }), pk({ x: 1.5 }), pk({ f: 7000 }), pk({ q: [[1, 2, 0]] }), pk({ n: 1, q: [[99, 0, 0]] }),
    pk({ n: 1, q: [[OP.GRAB, 999, 0]] }), pk({ n: 1, q: [[OP.EMOTE, 50, 0]] }), pk({ n: 9, q: Array(9).fill([4, 0, 0]) }), pk({ n: 1, q: ['x'] })]) assert.equal(validPacket(bad), false);
  assert.equal(validPacket(pk({ n: 1 }), pk({ n: 2 })), false);
});

test('snapshots round-trip every kitchen', () => {
  for (let l = 0; l < LEVELS.length; l++) {
    const K = new Kitchen({ level: l, seed: 3, countdown: 0 });
    K.chefs.forEach(c => attach(K, c, 2));
    for (let i = 0; i < 1500; i++) { K.chefs.forEach(c => drive(K, c, 1 / 30)); K.step(1 / 30); }
    const w = wire(encode(K));
    assert.ok(JSON.stringify(w).length < 6000);
    const M = new Kitchen({ level: l, seed: 3, mirror: true }); M.t = K.t;
    decode(M, w, null);
    assert.equal(M.plateCount(), K.plateCount());
    assert.equal(M.items.size, K.items.size);
    assert.deepEqual(wire(encode(M)).tl.map(t => t.slice(0, 1)), w.tl.map(t => t.slice(0, 1)));
    assert.equal(M.score, K.score);
  }
});

test('seating honours preferences and the autopilot fills gaps', () => {
  const S = new Shift(1);
  S.join(7); assert.equal(S.K.chefs.filter(c => c.ai).length, 1);
  S.input(7, pk({ k: 0, p: prefs(1, 3, 4) }));
  assert.equal(S.level, 4); assert.equal(S.chefOf(7).i, 1); assert.equal(S.chefOf(7).hat, 3);
  S.join(8); S.input(8, pk({ k: 0, p: prefs(1, 0, 2) }));
  assert.equal(S.level, 4, 'a guest joins the running kitchen'); assert.equal(S.chefOf(8).i, 0);
  assert.equal(S.K.chefs.filter(c => c.ai).length, 0);
  S.away(8, true); assert.ok(S.K.chefs[0].ai);
  S.away(8, false); assert.ok(!S.K.chefs[0].ai);
  S.leave(7); assert.ok(S.K.chefs[1].ai);
});

test('commands apply once, in range, and only for the current round', () => {
  const S = new Shift(1, { countdown: 0 }); S.join(1);
  const c = S.chefOf(1), t = S.K.crates[0];
  const at = { x: Math.round((t.x + 0.5) * 100), z: 140, w: c.warp };
  S.input(1, pk({ ...at, x: 900, z: 600, n: 1, q: [[OP.GRAB, t.i, 0]] }));
  assert.equal(c.held, null, 'too far away');
  S.input(1, pk({ ...at, k: 5, n: 2, q: [[OP.GRAB, t.i, 0]] }));
  assert.equal(c.held, null, 'stale round');
  const p = pk({ ...at, n: 3, q: [[OP.GRAB, t.i, 0]] });
  S.input(1, p); assert.ok(c.held);
  S.input(1, p); assert.ok(c.held, 'replayed command ignored');
});

test('actions count from where they were pressed, even after moving on', () => {
  const S = new Shift(1, { countdown: 0 }); S.join(1);
  const M = new Mirror(1); M.apply(wire(S.snapshot()));
  const K = M.K, c = M.me;
  const stand = (x, z, dx, dz) => { Object.assign(c, { x: x + 0.5 + dx * 0.9, z: z + 0.5 + dz * 0.9, fx: -dx, fz: -dz }); K.retarget(c); };
  stand(1, 0, 0, 1); assert.ok(K.press(c, 'grab'));
  stand(5, 0, 0, 1); assert.ok(K.press(c, 'grab'));
  stand(0, 2, 1, 0); assert.ok(K.press(c, 'grab'));
  stand(11, 2, -1, 0);
  M.apply(wire(S.snapshot()));
  assert.equal(c.held?.k, 'plate', 'replay survives moving away');
  assert.ok(K.at(5, 0).item);
  S.input(1, M.packet(0));
  assert.equal(S.chefOf(1).held?.k, 'plate'); assert.ok(S.K.at(5, 0).item);
});

test('an idle partner is minded until they move again', () => {
  const S = new Shift(1, { countdown: 0 }); S.join(1); S.join(2);
  const a = S.chefOf(1), b = S.chefOf(2);
  for (let i = 0; i < (LIVE.idleSec + 2) * 10; i++) { S.input(1, pk({ x: Math.round(a.x * 100), z: Math.round(a.z * 100), w: a.warp, b: 4 })); S.step(0.1); }
  assert.ok(b.ai && !a.ai);
  const M = new Mirror(2); M.apply(wire(S.snapshot())); assert.ok(M.minded);
  M.me.ix = 1; M.step(1 / 60);
  S.input(2, M.packet(0)); assert.ok(!b.ai && b.remote);
});

test('two predicted clients cook together through latency', () => {
  for (const level of [0, 1, 3]) {
    const S = new Shift(5, { level, len: 70, countdown: 0.2 });
    S.join(1); S.join(2);
    const M = [new Mirror(1), new Mirror(2)], up = [], down = [];
    for (const m of M) { m.apply(wire(S.snapshot())); attach(m.K, m.me, 2); }
    let sent = 0, refused = 0;
    const cmd = S.K.command.bind(S.K);
    S.K.command = (...a) => { sent++; const r = cmd(...a); if (!r) refused++; return r; };
    for (let f = 0; f < 60 * 72; f++) {
      M.forEach((m, i) => { drive(m.K, m.me, 1 / 60); m.step(1 / 60); m.K.events.length = 0; if (f % 6 === i) up.push([f + 5, i + 1, m.packet(prefs(i, 0, level))]); });
      while (up.length && up[0][0] <= f) { const [, id, p] = up.shift(); assert.ok(validPacket(p)); S.input(id, p); }
      S.step(1 / 60);
      if (f % 6 === 0) down.push([f + 5, JSON.stringify(S.snapshot())]);
      while (down.length && down[0][0] <= f) { const j = down.shift()[1]; for (const m of M) m.apply(JSON.parse(j), 0.08); }
    }
    assert.ok(S.K.stats.served >= 3, `level ${level}: ${S.K.stats.served}`);
    assert.ok(refused < sent * 0.15, `${refused}/${sent} refused`);
    assert.ok(M[0].K.over); assert.equal(M[0].K.score, S.K.score); assert.equal(M[1].K.score, S.K.score);
    M[0].next(); M[1].next();
    S.input(1, M[0].packet(0)); S.input(2, M[1].packet(0)); S.step(0.1);
    assert.equal(S.level, level + 1);
    assert.ok(M[0].apply(wire(S.snapshot())));
  }
});

test('a dropped connection carries on locally with the same kitchen', () => {
  const S = new Shift(9, { level: 2, countdown: 0 }); S.join(4);
  const c = S.chefOf(4); attach(S.K, c, 2); c.remote = false;
  for (let i = 0; i < 400; i++) S.step(0.1);
  const M = new Mirror(4); M.apply(wire(S.snapshot()));
  const L = M.toLocal();
  assert.equal(L.K.score, S.K.score); assert.equal(L.K.plateCount(), S.K.plates);
  assert.equal(L.chefOf(1).i, c.i); assert.ok(L.K.chefs[1 - c.i].ai);
  const before = L.K.stats.served;
  for (let i = 0; i < 600; i++) L.step(0.1);
  assert.ok(L.K.stats.served > before); assert.equal(L.K.plateCount(), S.K.plates);
});

test('hub and private room adapters', () => {
  const w = hub.initial(1);
  hub.presence(w, [{ seatId: 1, online: true }], 1000);
  assert.equal(w.ch.length, 2);
  assert.ok(hub.tick(w, 1200)); assert.equal(hub.tick(w, 1210), false);
  assert.equal(hub.reduce(w, pk(), null, { seatId: 1, now: 1220 }), w);
  hub.presence(w, [{ seatId: 1, online: false }], 1300);
  assert.equal(hub.tick(w, 2000), false, 'empty kitchens idle');

  const m = duo.initial(['host', 'guest']);
  assert.equal(duo.view(m, 'host').w, null);
  duo.act(m, 'guest', pk({ k: 0, p: prefs(1, 0, 0) }), 1000);
  duo.act(m, 'host', pk({ k: 0, p: prefs(1, 2, 5) }), 1010);
  duo.act(m, 'guest', pk({ k: 0 }), 1200);
  const v = duo.view(m, 'guest');
  assert.equal(v.me, 2); assert.equal(v.w.l, 5);
  assert.equal(v.w.ch[1][10], 1, 'host gets first pick'); assert.equal(v.w.ch[0][10], 2);
  duo.forfeit(m, 'guest'); assert.ok(duo.finished(m));
});
