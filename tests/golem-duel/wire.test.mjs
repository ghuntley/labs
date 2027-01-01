import test from 'node:test';
import assert from 'node:assert/strict';
import { T, RULES } from '../../games/golem-duel/js/tuning.js';
import * as W from '../../games/golem-duel/js/wire.js';
import { golemDuel, validState } from '../../services/realtime/golem-duel.mjs';
import { registry } from '../../services/realtime/registry.mjs';

const n = (o = {}) => ({ state: 'playing', health: 1500, phase: 1, pips: 4, ms: 0, ...o });

test('clock, rank and board scores', () => {
  assert.equal(W.clock(0), '0:00.0');
  assert.equal(W.clock(83456), '1:23.4');
  assert.equal(W.clock(61000, false), '1:01');
  assert.deepEqual([W.rank(0, 50000), W.rank(0, 120000), W.rank(1, 1), W.rank(3, 1), W.rank(4, 1)], ['S', 'A', 'A', 'B', 'C']);
  const board = golemDuel().boards[W.BOARD];
  for (const ms of [RULES.minKillMs, 50000, RULES.maxKillMs]) {
    assert.equal(W.fromScore(W.toScore(ms)), ms);
    assert.ok(board({ score: W.toScore(ms), stats: {} }));
  }
  assert.ok(W.toScore(40000) > W.toScore(50000), 'faster ranks higher');
  assert.ok(!board({ score: W.toScore(RULES.minKillMs - 1), stats: {} }));
  assert.ok(!board({ score: 0, stats: {} }));
  assert.ok(!board({ score: 1.5, stats: {} }));
  assert.ok(!board({ score: W.toScore(50000), stats: { x: 1 } }));
});

test('records keep the best and agree with the server', () => {
  const server = registry.get('golem-duel').slots.auto[1];
  let d = W.records.initial;
  const ok = (x) => { assert.ok(W.records.valid(x)); assert.ok(server(x)); return x; };
  ok(d);
  d = ok(W.merge(d, { won: false, health: 600, ms: 30000, hits: 4 }));
  assert.equal(d.furthest, 60); assert.equal(d.wins, 0);
  d = ok(W.merge(d, { won: true, health: 0, ms: 70000, hits: 2 }));
  d = ok(W.merge(d, { won: true, health: 0, ms: 60000, hits: 0 }));
  d = ok(W.merge(d, { won: true, health: 0, ms: 90000, hits: 1 }));
  d = ok(W.merge(d, { won: true, health: 0, ms: 5000, hits: 1 }));
  assert.deepEqual(d, { bestMs: 60000, wins: 4, flawless: 1, furthest: 100 });
  assert.match(W.records.describe(d), /1:00.0/);
  for (const bad of [null, [], {}, { ...d, muted: true }, { ...d, flawless: 9 }, { ...d, bestMs: 10 }, { ...d, furthest: 101 }]) {
    assert.ok(!W.records.valid(bad)); assert.ok(!server(bad));
  }
});

test('live state is bounded and always valid when encoded', () => {
  const mode = registry.get('golem-duel').liveModes[W.MODE];
  assert.equal(mode.max, 8);
  const cases = [n(), n({ health: 900, ms: 12345, pips: 2 }), n({ phase: 2, health: 750 }), n({ state: 'won', phase: 2, health: 0, ms: 50000 }),
    n({ state: 'lost', pips: 0, ms: 9e9 }), n({ health: 700 }), n({ phase: 2, health: 900 })];
  for (const c of cases) {
    const s = W.encode(c, 3, true);
    assert.ok(validState(s) && W.validState(s), JSON.stringify(s));
    assert.ok(JSON.stringify(s).length < 120);
  }
  const s = W.encode(n({ health: 1000, ms: 10000 }), 2);
  for (const bad of [null, 'x', { ...s, extra: 1 }, { ...s, h: 1501 }, { ...s, h: 700 }, { ...s, p: 3 }, { ...s, k: 0 }, { ...s, s: 1 }, { ...s, s: 2 }, { ...s, t: -1 }, { ...s, t: 1.5 }, { ...s, a: true }, { ...s, r: 0 }]) {
    assert.ok(!validState(bad)); assert.ok(!W.validState(bad));
  }
  assert.ok(validState({ ...s, h: 900, t: 11000 }, s));
  assert.ok(!validState({ ...s, h: 1100 }, s), 'no healing');
  assert.ok(!validState({ ...s, t: 9000 }, s), 'no rewinding');
  assert.ok(!validState({ ...s, r: 1 }, s));
  assert.ok(validState(W.encode(n(), 3), s), 'a new attempt starts over');
  const lost = { ...s, s: 2, k: 0 };
  assert.ok(validState(lost, lost));
  assert.ok(!validState(s, lost), 'an end is final');
});

test('rival news and standings', () => {
  const a = W.encode(n({ health: 800, ms: 20000 }), 1), b = W.encode(n({ phase: 2, health: 700, ms: 21000 }), 1);
  const won = W.encode(n({ state: 'won', phase: 2, health: 0, ms: 50000 }), 1), lost = W.encode(n({ state: 'lost', pips: 0, health: 800, ms: 20000 }), 1);
  assert.equal(W.news(null, won), null);
  assert.equal(W.news(a, b), 'fury'); assert.equal(W.news(b, won), 'won'); assert.equal(W.news(a, lost), 'lost');
  assert.equal(W.news(won, won), null); assert.equal(W.news(a, { ...b, r: 2 }), null);
  const order = W.standings([{ seat: 1, state: lost }, { seat: 2, state: a }, { seat: 3, state: won }, { seat: 4, state: b }]).map((r) => r.seat);
  assert.deepEqual(order, [3, 4, 2, 1]);
});

test('reports from the game are parsed', () => {
  assert.deepEqual(W.parseZones('-'), []);
  const [z] = W.parseZones('1,1,2,-3,0.5,6.4,1.35,0,21,7');
  assert.equal(z.form, 'arc'); assert.equal(z.move, 'sweep'); assert.equal(z.k, 0.5); assert.equal(z.id, 7);
  const f = new W.Feed();
  assert.equal(f.take('1,0,0,0,0,0,0,0,1;2,2,0,1,1.4,2,0,-1,30').length, 2);
  assert.equal(f.take('2,2,0,1,1.4,2,0,-1,30').length, 0);
  assert.equal(f.take('2,2,0,1,1.4,2,0,-1,30;3,21,0,0,0,0,0,0,1')[0].kind, 'kill');
  assert.equal(f.take('1,19,0,0,0,0,0,0,1')[0].kind, 'roar');
  const h = W.parseHeard('hold music_calm 0.3 1 out=0.5\nplay slam 0.9 0.8 side=-0.2\nnoise\n');
  assert.deepEqual(h, [{ hold: true, name: 'music_calm', loud: 0.3, pitch: 1, side: 0, out: 0.5 }, { hold: false, name: 'slam', loud: 0.9, pitch: 0.8, side: -0.2, out: 0 }]);
});

test('preferences are cleaned and keys can be rebound', () => {
  assert.equal(W.cleanPrefs(null, true).shake, 0);
  const p = W.cleanPrefs({ shake: 7, speed: 0.1, view: 'x', muted: 'yes', keys: { roll: 'Escape', strike: 'KeyK' } });
  assert.equal(p.shake, 1); assert.equal(p.speed, 0.6); assert.equal(p.view, 'auto'); assert.equal(p.muted, false);
  assert.equal(p.keys.roll, 'Space'); assert.equal(p.keys.strike, 'KeyK');
  const k = W.rebind(W.DEFAULT_KEYS, 'roll', 'KeyJ');
  assert.equal(k.roll, 'KeyJ'); assert.equal(k.strike, 'Space');
  assert.equal(W.keyName('KeyQ'), 'Q');
  for (let i = 1; i <= 5; i++) assert.ok(W.hint(i, { roll: 'R', strike: 'S' })[1]);
  assert.ok(T.rivalStaleMs > T.keepAliveMs * 2);
});
