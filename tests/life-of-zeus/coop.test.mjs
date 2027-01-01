import test from 'node:test';
import assert from 'node:assert/strict';
import * as Ref from '../../games/life-of-zeus/js/referee.js';
import { LocalRoom, makeBot } from '../../games/life-of-zeus/js/coop.js';
const { R, OP, EV, FLAG, KINDS } = Ref;

function room(n = 2, hub = false) {
  const w = hub ? Ref.hubInitial(42) : Ref.initial(42); let now = 1e6; const seq = {};
  const seats = k => Array.from({ length: k }, (_, i) => ({ seatId: i + 1, online: true }));
  Ref.presence(w, seats(n), now);
  const api = {
    w, get now() { return now; },
    wait(ms) { for (let t = 0; t < ms; t += 50) { now += 50; Ref.tick(w, now); } },
    send(id, o = {}, ops = []) { const s = { r: w.round, x: 800, y: 0, f: 0, g: 0, h: 6, o: ops.map(op => [(seq[id] = (seq[id] || 0) + 1), ...op]), ...o }; assert.ok(Ref.validState(s, null)); Ref.reduce(w, s, null, { seatId: id, now }); return s; },
    present(k) { Ref.presence(w, seats(k), now); },
    row: id => w.rows.find(r => r.id === id),
    toTitan() { w.hearth = 100; while (w.wave <= R.waves) { w.foes = []; api.wait(500); } },
  };
  for (let i = 1; i <= n; i++) api.send(i);
  return api;
}

test('state and events are strictly validated and fit the wire', () => {
  const ok = { r: 1, x: 10, y: 0, f: 3, g: 2, h: 6, o: [[1, 1, 5, 20]] };
  assert.ok(Ref.validState(ok, null));
  for (const bad of [null, [], { ...ok, x: 1601 }, { ...ok, g: 6 }, { ...ok, extra: 1 }, { ...ok, o: [[1, 9, 0, 0]] }, { ...ok, o: [[2, 1, 0, 0], [1, 1, 0, 0]] }, { ...ok, o: [[1, 1, 0, 5000]] }, { ...ok, y: 1.5 }]) assert.equal(Ref.validState(bad, null), false);
  assert.equal(Ref.validState(ok, { ...ok, r: 2 }), false);
  const big = { r: 99999, x: 1600, y: 1000, f: 63, g: 5, h: 20, o: Array.from({ length: R.maxOps }, (_, i) => [999990 + i, 4, 99999, 1000]) };
  assert.ok(JSON.stringify(big).length <= 256, String(JSON.stringify(big).length));
  const e = { n: 1, x: 5, y: 5, a: -300, k: 1 };
  assert.ok(Ref.validEvent(e)); assert.ok(!Ref.validEvent(e, e)); assert.ok(!Ref.validEvent({ ...e, k: 9 })); assert.ok(!Ref.validEvent({ ...e, z: 1 }));
});

test('the hub holds the battle until a second god arrives', () => {
  const g = room(1, true); g.wait(20000); assert.equal(g.w.foes.length, 0); assert.equal(g.w.wave, 0);
  g.present(2); g.wait(6000); assert.equal(g.w.wave, 1); assert.ok(g.w.foes.length > 0);
  const round = g.w.round; g.present(1); g.present(2); assert.equal(g.w.round, round, 'a rejoin keeps the battle');
});

test('shared kills, idempotent hits, concord and a damage budget', () => {
  const g = room(2); g.wait(4000); const f = g.w.foes[0]; f[4] = f[5] = 300;
  const s = g.send(1, {}, [[OP.hit, f[0], 50]]); assert.equal(f[4], 250);
  Ref.reduce(g.w, s, s, { seatId: 1, now: g.now }); assert.equal(f[4], 250, 'replayed op ignored');
  g.send(2, {}, [[OP.hit, f[0], 50]]); assert.ok(f[4] < 200); assert.ok(g.w.log.some(e => e[1] === EV.concord)); assert.equal(g.row(2).c, 1);
  g.send(2, {}, [[OP.hit, f[0], 300]]); assert.ok(!g.w.foes.includes(f)); assert.equal(g.row(2).k, 1); assert.ok(g.row(1).s > 0 && g.row(2).s > g.row(1).s);
  g.toTitan(); const hp = g.w.thp; g.wait(2000);
  for (let i = 0; i < 5; i++) g.send(1, {}, [[OP.titan, 0, 1000]]);
  assert.ok(hp - g.w.thp <= R.dmgBurst * 1.3 + 1);
});

test('foes that reach the Hearth put it out, and a new round follows', () => {
  const g = room(2); let t = 0; while (!g.w.done && t < 200000) { g.wait(1000); t += 1000; }
  assert.ok(g.w.done && !g.w.won); assert.equal(g.w.hearth, 0);
  const r = g.w.round; g.wait(R.podiumMs + 100); assert.equal(g.w.round, r + 1); assert.equal(g.w.hearth, R.hearth);
});

test('drops go to one claimant and allies raise the fallen', () => {
  const g = room(2); g.wait(500); const d = g.w.drops[0];
  g.send(1, { x: d[2] }, [[OP.claim, d[0], 0]]); g.send(2, { x: d[2] }, [[OP.claim, d[0], 0]]);
  assert.equal(g.w.log.filter(e => e[1] === EV.claim).length, 1);
  g.send(2, { x: 300, f: FLAG.down }); assert.ok(g.row(2).dn);
  g.send(1, { x: 1400 }, [[OP.revive, 2, 0]]); assert.ok(g.row(2).dn, 'too far');
  g.send(1, { x: 350 }, [[OP.revive, 2, 0]]); assert.equal(g.row(2).dn, 0); assert.equal(g.row(2).rv, 1);
  g.send(2, { x: 300, f: FLAG.down }); assert.equal(g.row(2).dn, 0, 'stale fall ignored');
});

test('felling the Titan wins, and shared state stays small', () => {
  const g = room(6); let peak = 0;
  for (let i = 0; i < 60; i++) { g.wait(1000); g.w.hearth = 100; peak = Math.max(peak, JSON.stringify(g.w).length); assert.ok(g.w.foes.length <= R.maxFoes); }
  assert.ok(peak < 6000, `state ${peak}`);
  g.toTitan(); assert.ok(g.w.thp > 0); g.wait(8000); assert.ok(g.w.log.some(e => e[1] === EV.slam || e[1] === EV.sweep));
  g.w.thp = 10; g.send(3, {}, [[OP.titan, 0, 100]]); assert.ok(g.w.done && g.w.won);
  assert.deepEqual(JSON.parse(JSON.stringify(g.w)), g.w);
});

test('foe paths end at the Hearth or their post', () => {
  KINDS.forEach((K, k) => { const [x, , done] = Ref.foePos([1, k, 0, 1, 1, 1, 0, 0, 5, 0, 0], 60000); assert.ok(done); assert.equal(x, R.hearthX + (K.post || 0)); });
});

test('an offline pantheon with allied gods can win a whole battle', () => {
  const L = new LocalRoom({ seed: 8, bots: 3 }), b = makeBot(L.w, L.me, L.dir, 0); const seen = new Set();
  for (let t = 0; t < 200 && !L.ref.done; t += 1 / 60) { b.update(); L.step(); for (const e of L.w.events) seen.add(e.type); L.w.events = []; }
  assert.ok(L.ref.done && L.ref.won); for (const k of ['wave', 'kill', 'concord', 'bossIn', 'bossDown']) assert.ok(seen.has(k), k);
  assert.ok(L.me.score > 1000);
  let again = false; for (let t = 0; t < 14 && !again; t += 1 / 60) again = L.step();
  assert.ok(again && L.ref.round === 2);
});
