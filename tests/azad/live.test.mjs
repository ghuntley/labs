import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../games/azad/core/engine.js';
import * as AI from '../../games/azad/core/ai.js';
import { Table, CLOCK } from '../../games/azad/core/referee.js';
import { encode, decode, validPacket, validPresence, validEmote, pack, unpack, QUICK, ROOM, HALL } from '../../games/azad/core/wire.js';
import { blank, validRecord, bump } from '../../games/azad/core/record.js';
import { CARDS, K } from '../../games/azad/core/data.js';
import { openTable, act, view, forfeit } from '../../services/realtime/azad.mjs';
import { registry } from '../../services/realtime/registry.mjs';

const wire = x => JSON.parse(JSON.stringify(x));
const open = (n = 2, o = {}) => { const t = new Table([...'abcd'].slice(0, n), { seed: 41, hidden: 977, now: 1000, ...o }); t.ids.forEach((_, i) => t.input(i, { n: 0, pr: i, b: 2 }, 1000)); return t; };

test('orders and packets are strictly bounded', () => {
  for (const a of [{ t: 'move', id: 4, c: 100 }, { t: 'hit', id: 4, d: 9, c: 12, s: 1 }, { t: 'card', i: 2, c: -1 }, { t: 'end' }, { t: 'offer', p: 3 }]) assert.deepEqual(decode(encode(a)), a);
  for (const bad of ['', 'x', '99', '1:2:3:4:5:6:7:8:9:10', '1:99999', '1:-5', null, 4, '1;2']) assert.equal(decode(bad), null);
  const big = { n: 1e6, a: '1:9999:9999:9999:9999:9999:9999:9999:9999', pr: 5, b: 3, x: -6000, z: -6000, r: -700, k: 4 };
  assert.ok(validPacket(big) && JSON.stringify(big).length <= 256);
  for (const bad of [null, [], {}, { n: -1 }, { n: 1, pr: 6 }, { n: 1, a: 'zz' }, { n: 1, gold: 5 }, { n: 1, k: 9 }, { n: 1, x: 1e9 }]) assert.ok(!validPacket(bad));
  const p = { x: 0, z: 0, r: 0, v: 3, m: 1, p: 500, g: 2, e: 0 };
  assert.ok(validPresence(p)); assert.ok(!validPresence({ ...p, v: 99 })); assert.ok(!validPresence({ ...p, name: 'x' })); assert.ok(!validPresence({ x: 0 }));
  assert.ok(validEmote({ n: 2, k: 1 }, { n: 1 })); assert.ok(!validEmote({ n: 1, k: 1 }, { n: 1 })); assert.ok(!validEmote({ n: 3, k: 50 }));
});

test('a packed view plays like the original', () => {
  const s = E.createGame({ seed: 8, board: 2, players: [0, 1, 2].map(i => ({ pr: i, ai: { lv: 1 } })) });
  for (let i = 0; i < 9; i++) AI.playTurn(s);
  const v = E.view(s, s.cur), u = unpack(wire(pack(v)));
  for (const k of ['ter', 'hgt', 'own', 'crux', 'round', 'cur', 'ord', 'sc', 'order']) assert.deepEqual(u[k], v[k], k);
  assert.deepEqual(u.cruxes.slice().sort(), v.cruxes.slice().sort());
  assert.equal(u.pcs.length, v.pcs.length);
  v.pcs.forEach((p, i) => { for (const k of ['id', 'o', 'k', 'c', 'm', 'f', 'h', 'a']) assert.equal(u.pcs[i][k], p[k]); if (p.k === K.seed) assert.deepEqual(E.strainsLeft(u.pcs[i]), E.strainsLeft(p)); assert.deepEqual(E.targets(u, u.pcs[i]).map(t => t.from), E.targets(v, p).map(t => t.from)); });
});

test('seats see only their own secrets', () => {
  const t = open(), i = t.s.cur, j = 1 - i, s = t.s;
  assert.equal(s.board, 2); assert.equal(s.pl[1].pr, 1);
  const k = s.pl[i].hand.findIndex(c => CARDS[c].kind === 'trap'), c = E.cardTargets(s, i, s.pl[i].hand[k])[0];
  t.input(i, { n: 1, a: encode({ t: 'card', i: k, c }) }, 1100);
  const mine = t.view(i, 1100), theirs = t.view(j, 1100);
  assert.equal(unpack(mine.g).traps.length, 1); assert.equal(unpack(theirs.g).traps.length, 0); assert.equal(unpack(theirs.g).nt[i], 1);
  assert.equal(unpack(theirs.g).pl[i].hand.length, 0); assert.deepEqual(theirs.ev.find(e => e.t === 'lay').c, -1);
  t.input(j, { n: 1, a: encode({ t: 'end' }) }, 1200); assert.equal(t.view(j, 1200).err, 'Not your turn');
  t.input(i, { n: 2, a: encode({ t: 'end' }) }, 1300); t.input(i, { n: 2, a: encode({ t: 'end' }) }, 1300); assert.equal(s.cur, j); assert.equal(t.view(i, 1300).err, '');
});

test('full tables of two to four finish within a small view', () => {
  for (const n of [2, 3, 4]) {
    const t = open(n), cnt = [0, 0, 0, 0]; let now = 2000, peak = 0;
    while (!t.done) {
      now += 3000; const i = t.s.cur, r = t.s.round;
      for (const a of AI.plan(unpack(wire(t.view(i, now).g)), { lv: 1 })) { now += 300; if (!t.done && t.s.cur === i && t.s.round === r) t.input(i, { n: ++cnt[i], a: encode(a) }, now); }
      if (!t.done && t.s.cur === i && t.s.round === r) t.input(i, { n: ++cnt[i], a: encode({ t: 'end' }) }, now);
      peak = Math.max(peak, JSON.stringify(t.view(0, now)).length);
    }
    assert.ok(peak < 16000, `${peak} bytes`);
  }
});

test('the house covers silence, empty seats and departures', () => {
  const t = new Table(['a', 'b'], { seed: 5, hidden: 6, now: 0 });
  t.input(0, { n: 0, pr: 1, k: 4 }, 0); assert.ok(!t.s); t.input(0, { n: 0 }, CLOCK.pickMs); assert.equal(t.s.pl.length, 4);
  let now = CLOCK.pickMs; for (let i = 0; i < 40; i++) { now += CLOCK.turnMs / 4; t.input(0, { n: 0 }, now); }
  assert.ok(t.s.round > 2); assert.ok(t.s.pl[1].ai, 'an idle seat is taken over');
  t.input(1, { n: 1, a: encode({ t: 'end' }) }, now); assert.ok(!t.s.pl[1].ai, 'and handed back');
  t.drop(1, now); assert.ok(!t.done && t.s.pl[1].ai);
  const d = open(); d.drop(0, 2000); assert.ok(d.done); assert.equal(E.placings(d.s)[0], 1); assert.equal(d.s.why, 'left');
});

test('the hub wrapper contains faults and caps tables', () => {
  const m = openTable(['a', 'b']); assert.ok(view(m, 'a').wait); assert.equal(view(m, 'z'), null);
  act(m, 'a', { n: 0, pr: 0 }, 10); act(m, 'b', { n: 0, pr: 1 }, 10); assert.ok(view(m, 'a').g);
  forfeit(m, 'b'); assert.ok(m.done);
  const early = openTable(['a', 'b']); forfeit(early, 'a'); assert.ok(early.done);
  const bad = openTable(['a', 'b']); act(bad, 'a', { n: 0, pr: 0 }, 10); act(bad, 'b', { n: 0, pr: 0 }, 10); bad.table.s.pcs = null; act(bad, bad.ids[bad.table.s.cur], { n: 1, a: encode({ t: 'end' }) }, 20); assert.ok(bad.done && view(bad, 'a').down);
  const many = [...Array(10)].map(() => { const x = openTable(['a', 'b']); act(x, 'a', { n: 0 }, 100); return x; });
  assert.equal(many.filter(x => x.down).length, 2); many.forEach(x => { x.done = true; });
});

test('registration and saved records', () => {
  const g = registry.get('azad'); assert.ok(g.modes[QUICK].matchmaking && g.modes[ROOM] && g.liveModes[HALL]);
  assert.ok(g.boards['azad-v1']({ score: 4000, stats: {} })); assert.ok(!g.boards['azad-v1']({ score: -1, stats: {} })); assert.ok(!g.boards['azad-v1']({ score: 5, stats: { a: 1 } }));
  assert.ok(validRecord(blank()) && g.slots.auto[1](bump(blank(), { wins: 1e12, at: -4 })));
  for (const bad of [null, [], {}, { ...blank(), x: 1 }, { ...blank(), at: 99 }, { ...blank(), wins: 1.5 }]) assert.equal(validRecord(bad), false);
});
