import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../services/realtime/templeos.mjs';
import { exact, integer } from '../../services/realtime/registry.mjs';
import { PROGRAMS, byId } from '../../games/templeos/core/catalog.js';
import * as S from '../../games/templeos/core/save.js';

globalThis.addEventListener ??= () => {};
globalThis.document ??= { hidden: false };
const { Live, MODE, FIRE_GOAL } = await import('../../games/templeos/js/live.js');
const rules = R.templeos(exact, integer), mode = rules.liveModes[MODE];
const copy = v => JSON.parse(JSON.stringify(v));

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 10000, w: mode.shared.initial(5), seats: [], n: 0 };
  const presence = () => { mode.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true }))); h.push(); };
  h.view = () => copy({ roomId: 'r', shared: h.w, members: h.seats.map(({ seatId, playerId, name, state }) => ({ seatId, playerId, name, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.tick = ms => { h.now += ms; if (mode.shared.tick(h.w, h.now)) h.push(); };
  h.join = async (id, hooks = {}) => {
    const l = new Live(hooks);
    l.setClient({ playerId: id, onStatus() {}, async joinLive(m, o) {
      assert.equal(m, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = copy(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(mode.validate(st, s.state), JSON.stringify(st)); mode.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; h.push(); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
    l.play(); await new Promise(r => setImmediate(r)); if (!h.lazy) at(l); return l;
  };
  return h;
}
const at = (l, g = 0, x = 0, f = 0, n = 0) => l.update(1, g, { x, y: 0, z: 3, ry: 1 }, f, n, .5);

test('client and hub agree on limits', () => {
  assert.equal(R.PROGRAMS, S.N); assert.equal(R.TTT, byId.tictactoe.i + 1); assert.equal(R.FIRE_GOAL, FIRE_GOAL);
  const board = rules.boards[MODE];
  assert.ok(board({ score: S.MAX_POINTS, stats: {} })); assert.ok(!board({ score: S.MAX_POINTS + 1, stats: {} })); assert.ok(!board({ score: 0, stats: {} })); assert.ok(!board({ score: 5, stats: { a: 1 } }));
  const ok = rules.slots.auto[1], d = S.blank();
  for (const p of PROGRAMS) S.award(d, p.id, 3, 1e9);
  for (const k in S.TRACKS) for (let i = 0; i < S.TRACKS[k]; i++) S.mark(d, k, i);
  d.song = 'ff'.repeat(S.MAX_SONG); d.runs = d.gifts = 1e7;
  assert.ok(ok(S.blank()) && ok(d));
  for (const bad of [{ ...d, x: 1 }, { ...d, s: '5'.repeat(50) }, { ...d, b: d.b.slice(1) }, { ...d, song: d.song + 'ff' }, { ...d, runs: -1 }, ...Object.keys(S.TRACKS).map(k => ({ ...d, k: { ...d.k, [k]: d.k[k] + 'f' } }))]) { assert.ok(!ok(bad)); assert.ok(!S.validSave(bad)); }
});

test('malformed states are rejected', () => {
  const s = new Live().st; assert.ok(mode.validate(s, null));
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, g: 51 }, { ...s, p: [0, 0, 0] }, { ...s, p: [1e9, 0, 0, 0] }, { ...s, f: 4 }, { ...s, pr: 101 }, { ...s, w: [1, 2, 70000] }, { ...s, m: [1, 9, 0] }, { ...s, j: 2 }, { ...s, o: .5 }]) assert.ok(!mode.validate(bad, null), JSON.stringify(bad));
  assert.ok(!mode.validate(s, { ...s, o: 3 }), 'counters never run backwards');
  const worst = { g: 50, p: [-1e5, -1e5, -1e5, -1e5], f: 3, n: 50, pr: 100, o: 1e6, q: 1e6, w: [65535, 65535, 65535], m: [1e6, 8, 1e6], j: 1 };
  assert.ok(mode.validate(worst, null) && JSON.stringify(worst).length <= 256);
});

test('pilgrims see each other move, wave and earn seals', async () => {
  const h = hub(), seen = [];
  h.lazy = true; const a = await h.join('a', { waved: p => seen.push('wave'), sealed: (p, g) => seen.push(g.id) }), b = await h.join('b');
  at(a); assert.equal(a.peers.size, 0, 'nobody appears before their first pose');
  assert.equal(a.status, 'live'); at(b, 0, 4);
  assert.equal(a.peers.size, 1); assert.equal(a.seed, 5);
  const [f] = a.figures(0, { p: 'pilgrim2' }, .016); assert.equal(f.x, 4); assert.equal(f.label, 'Guest-b');
  at(b, 0, 4, 1); assert.equal(a.figures(0, { p: 'pilgrim2' }, .016)[0].over, 'wave');
  at(b, byId.talons.i + 1, 1e9, 0, 1);
  assert.deepEqual(seen, ['wave', 'talons']); assert.equal(a.figures(0, { p: 'pilgrim2' }, .016).length, 0);
  b.pause(); assert.equal(a.peers.size, 0); assert.equal(b.status, 'offline');
});

test('offerings and oracle words are shared and rate limited', async () => {
  const h = hub(), heard = []; let blazes = 0;
  const a = await h.join('a', { words: (who, ws) => heard.push([who, ws]), blaze: () => blazes++ }), b = await h.join('b');
  b.ask([7]); assert.deepEqual(heard, [['Guest-b', [7, 7, 7]]]); assert.equal(h.w.fire, 1);
  b.offer(2); b.offer(2); assert.equal(h.w.fire, 3, 'a second gift at once is ignored');
  for (let i = 0; i < 8; i++) { h.tick(500); b.ask([i, i, i]); }
  assert.equal(h.w.words.length, 5);
  for (let i = 0; i < 8; i++) { h.tick(500); (i % 2 ? a : b).offer(500); }
  assert.equal(h.w.fire, FIRE_GOAL); assert.equal(blazes, 1);
  h.tick(R.BLAZE_MS); assert.equal(h.w.fire, 0);
});

test('the live tic-tac-toe table seats two and enforces turns', async () => {
  const h = hub(), [a, b, c] = [await h.join('a'), await h.join('b'), await h.join('c')];
  a.sit(true); assert.equal(h.w.ttt.s[0], 0, 'only from inside TicTacToe');
  for (const l of [a, b, c]) { at(l, R.TTT); l.sit(true); }
  assert.equal(a.table().side, 1); assert.equal(b.table().side, 2); assert.ok(a.table().full && c.table().taken); assert.equal(a.table().rival, 'Guest-b');
  b.move(0); assert.equal(h.w.ttt.b[0], 0, 'out of turn');
  c.move(0); assert.equal(h.w.ttt.b[0], 0, 'not seated');
  a.move(0); b.move(0); assert.equal(h.w.ttt.b[0], 1, 'taken cell');
  b.move(3); a.move(1); b.move(4); a.move(2); assert.equal(h.w.ttt.w, 1);
  h.tick(R.TABLE_RESET_MS); assert.ok(h.w.ttt.b.every(v => !v) && !h.w.ttt.w);
  b.sit(false); assert.ok(!a.table().full);
  at(a, 0); assert.deepEqual(h.w.ttt.s, [0, 0]);
  a.pause(); assert.deepEqual(Object.keys(h.w.last).length, 2);
});
