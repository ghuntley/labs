import test from 'node:test';
import assert from 'node:assert/strict';
import { mod, Director, autopilot, layoutsFor, GAMES } from './harness.mjs';
import { trainspotting, validSave } from '../../services/realtime/trainspotting.mjs';
const W = await mod('play/wire.js'), R = await mod('play/fives-rules.js'), S = await mod('core/save.js');
const { Link } = await mod('app/live.js');
const { liveChapter } = await mod('app/fives.js');
const rules = trainspotting();

test('saves and boards agree with the hub', () => {
  const d = S.record(S.mark(S.blank(), 3, 2), 3, 900);
  assert.ok(validSave(d)); assert.ok(validSave(S.recordLive(d, 99999)));
  assert.deepEqual(Object.keys(S.LIMITS).sort(), Object.keys(d).sort());
  for (const [k, m] of Object.entries(S.LIMITS)) { assert.ok(validSave({ ...d, [k]: m })); assert.ok(!validSave({ ...d, [k]: m + 1 })); }
  for (const b of [W.MODE, W.LIVE]) { assert.ok(rules.boards[b]({ score: 20000, stats: {} })); assert.ok(!rules.boards[b]({ score: 20001, stats: {} })); }
});

test('packets are bounded', () => {
  const c = W.encodeCrew({ ch: 99, sc: 999, set: W.hashSet('princes'), x: 1e9, y: NaN, z: -5, ry: -9, act: 3 }, { d: 5, f: 1, k: 0, o: 0 });
  assert.ok(W.validCrew(c, null)); assert.ok(JSON.stringify(c).length < 256);
  assert.ok(!W.validCrew({ ...c, d: 4 }, c)); assert.ok(!W.validCrew({ ...c, extra: 1 }, null)); assert.ok(!W.validCrew(null, null));
  const f = W.encodeFives({ x: 50, z: -50, ry: 7, speed: 99, warp: 3 }, 1, { k: 1, kx: 3, kz: -1, power: 2 });
  assert.ok(W.validFives(f, null)); assert.ok(JSON.stringify(f).length < 256); assert.ok(!W.validFives({ ...f, k: 9 }, null));
  assert.ok(W.decodeFives(f, null).kick); assert.ok(!W.decodeFives(f, f).kick);
});

test('the crew fills a kitty, limits help and buys rounds', () => {
  const { shared: h } = rules.liveModes[W.MODE], w = h.initial(1); let now = 1000;
  h.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  const n = { d: 0, f: 0, k: 0, o: 0 }, g = { ch: 0, sc: 0, set: 1, x: 0, y: 0, z: 0, ry: 0, act: 0 }; let prev = W.encodeCrew(g, n);
  const put = () => { const s = W.encodeCrew(g, n); h.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  n.k++; put(); assert.equal(w.aids, 1); n.k++; put(); assert.equal(w.aids, 1);
  for (let i = 0; i < 12; i++) { now += 2000; n.d += 50; put(); }
  assert.equal(w.boosts, 1); assert.ok(w.until > now);
  now += W.NET.boostMs + W.NET.shoutEveryMs; h.tick(w, now); assert.equal(w.until, 0); assert.ok(w.shout.live);
  n.o = w.shout.n; put(); assert.equal(w.rounds, 1); assert.ok(!w.shout.live);
});

// A stand-in hub so the client link and the referee can be driven together.
function hub() {
  const mode = rules.liveModes[W.LIVE], w = mode.shared.initial(3), seats = []; let now = 0;
  const view = () => JSON.parse(JSON.stringify({ roomId: 'r', serverMs: now, shared: w, members: seats.map(s => ({ playerId: 'p' + s.seatId, seatId: s.seatId, name: 'Guest-AB12', online: true, state: s.state })) }));
  const presence = () => { mode.shared.presence(w, seats.map(s => ({ seatId: s.seatId, online: true })), now); seats.forEach(s => s.o.onView(view())); };
  return { w, client(id) { return { playerId: 'p' + id, now: () => now, onStatus() {}, async joinLive(m, o) { const s = { seatId: id, o, state: null }; seats.push(s); presence();
    return { view: view(), send(st) { assert.ok(mode.validate(st, s.state)); mode.shared.reduce(w, st, s.state, { seatId: id, now }); s.state = st; }, leave() { seats.splice(seats.indexOf(s), 1); presence(); } }; } }; },
    tick(ms) { now += ms; mode.shared.tick(w, now); seats.forEach(s => s.o.onView(view())); } };
}

test('two players drop into one refereed match and are paid once', async () => {
  const H = hub(), mk = async id => {
    const link = new Link(); link.setClient(H.client(id)); const ch = liveChapter(link), rounds = [];
    const d = new Director(ch, { on: (e, x) => e === 'round' && rounds.push(x) }, { games: GAMES, layouts: await layoutsFor(ch) }); d.start();
    d.update(1 / 30, {}); assert.ok(!d.game.online); link.attach(d, W.LIVE); await new Promise(r => setTimeout(r, 0)); return { link, d, rounds };
  };
  const A = await mk(1), B = await mk(2);
  const run = sec => { for (let i = 0; i < sec * 20; i++) { for (const c of [A, B]) { c.d.update(0.05, autopilot(c.d)); c.link.update(0.05); } H.tick(50); } };
  run(1); assert.ok(A.d.game.online && B.d.game.online); assert.notEqual(A.d.game.team, B.d.game.team);
  assert.ok(A.link.cmdN >= 0); run(20); assert.ok(A.link.cmdN > 0, 'commands were sent');
  run(W.NET.matchSec + 5);
  assert.equal(A.rounds.length, 1); assert.equal(B.rounds.length, 1); assert.ok(A.rounds[0].points > 0);
  B.link.leave(); run(0.5); assert.ok(!B.d.game.online); assert.equal(R.restore(H.w).players.filter(p => p.human).length, 1);
});
