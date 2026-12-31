import test from 'node:test';
import assert from 'node:assert/strict';
import { cells, groups, patch, puzzle, solve, transform } from '../../games/raccoon-sudoku/js/sudoku.js';
import { act, battle, forfeit, validCommand, view } from '../../games/raccoon-sudoku/js/battle.js';
import { Solo } from '../../games/raccoon-sudoku/js/solo.js';
import { feel, rules } from '../../games/raccoon-sudoku/js/tuning.js';
import { registry } from '../../services/realtime/registry.mjs';

const create = () => battle(['a','b','c'], 532, [10,11,12]);
function place(b, now, who = 0, cell = b.players[who].grid.indexOf(0)) {
  const p = b.players[who];
  act(b, p.id, { kind: 'place', cell, digit: p.solution[cell] }, now);
  return p.receipt;
}
function shoot(b, cell, now, kind = 'shot', target = 1) {
  act(b, 'a', { kind, target, cell }, now);
  return b.players[0].receipt;
}

test('seeded puzzles: 40 holes, forced solution, shuffled but isomorphic, no duplicate digits', () => {
  for (let seed = 0; seed < 160; seed++) {
    const base = puzzle(seed);
    assert.deepEqual(base, puzzle(seed));
    const variant = transform(base, seed + 123);
    assert.notDeepEqual(variant.clues, base.clues);
    for (const { clues, solution } of [base, variant]) {
      assert.equal(clues.filter(n => !n).length, rules.gaps);
      assert.deepEqual(solve(clues), solution);
      for (const g of groups.flat()) assert.equal(g.map(i => solution[i]).sort().join(''), '123456789');
    }
  }
  for (const bad of [[], [0], cells.map(() => 0), cells.map(() => 1), cells.map(() => 10)]) assert.equal(solve(bad), null);
});

test('invite and queue accept only closed commands; a private view never carries a solution or peer input', () => {
  const b = create(), modes = registry.get('raccoon-sudoku').modes;
  const good = { kind: 'place', cell: 0, digit: 1 };
  for (const mode of Object.values(modes)) {
    assert.equal(mode.max, 8); assert.equal(mode.min, 2);
    assert.ok(mode.validate(good));
    assert.ok(mode.validate({ kind: 'splash', cell: 80, target: 7 }));
    for (const cmd of [null, {}, [], { ...good, hp: 8 }, { ...good, digit: 0 }, { ...good, cell: 81 },
      { ...good, digit: 1.5 }, { ...good, kind: 'fire' }, { ...good, cell: '1' }, { ...good, digit: 10 },
      { kind: 'shot', target: 8, cell: 0 }, { ...good, playerId: 'b' }, { ...good, time: 1000000 }]) {
      assert.equal(validCommand(cmd), false);
      mode.match.act(b, 'a', cmd, 1);
    }
  }
  assert.equal(b.serial, 0);
  const v = view(b, 'a');
  assert.ok(!('solution' in v));
  assert.deepEqual(Object.keys(v.players[1]).sort(), ['hp','id','index','radar','shieldUntil','solved']);
  assert.equal(v.players[1].radar, '?'.repeat(81));
});

test('wrong guess, exact lockout, placement cadence, streak expiry, row/column/box gain and cap', () => {
  const b = create(), [p] = b.players;
  const i = p.grid.indexOf(0);
  act(b, 'a', { kind: 'place', cell: i, digit: p.solution[i] % 9 + 1 }, 0);
  assert.equal(p.receipt.kind, 'wrong');
  assert.equal(place(b, rules.wrongMs - 1).kind, 'slow');
  assert.equal(p.charge, 0);
  const first = place(b, rules.wrongMs);
  assert.equal(first.gain, 1 + first.lines);
  assert.equal(place(b, rules.wrongMs, 0, i).kind, 'fixed');
  assert.equal(place(b, p.readyAt - 1).kind, 'slow');
  place(b, p.readyAt);
  const third = place(b, p.comboUntil - 1);
  assert.equal(third.gain, 2 + third.lines);
  place(b, p.comboUntil);
  assert.equal(p.combo, 1);
  let last;
  while (b.winner === null) last = place(b, p.readyAt);
  assert.equal(last.lines, 3);
  assert.equal(p.charge, rules.capacity);
  assert.equal(b.winner, 0); assert.equal(b.reason, 'solved');
  const before = structuredClone(b);
  place(b, 1e6, 1); shoot(b, 2, 1e6); forfeit(b, 'a');
  assert.deepEqual(b, before);
});

test('sonar is private, time-frozen and clipped, and a placement on an old miss becomes a hit', () => {
  const b = create(), [a, target] = b.players;
  const i = target.grid.indexOf(0);
  assert.equal(shoot(b, i, 0).kind, 'empty');
  for (let k = 0; k < 5; k++) place(b, k * 300);
  const charged = a.charge;
  assert.equal(shoot(b, i, 2000, 'shot', 0).kind, 'unavailable');
  assert.equal(shoot(b, i, 2000, 'shot', 7).kind, 'unavailable');
  assert.equal(shoot(b, i, 2000).kind, 'miss');
  assert.equal(target.incoming.damage, 0);
  assert.equal(a.charge, charged - rules.shot);
  const scanned = view(b, 'a').players[1].radar;
  assert.equal(scanned[i], 'o');
  for (const j of cells) if (j !== i) assert.equal(scanned[j], patch[i].includes(j) ? target.grid[j] ? '!' : '.' : '?');
  assert.equal(view(b,'c').players[1].radar, '?'.repeat(81));
  place(b, 2100, 1, i);
  assert.equal(view(b, 'a').players[1].radar, scanned);
  assert.equal(shoot(b, i, a.reloadAt - 1).kind, 'reload');
  assert.equal(shoot(b, i, a.reloadAt).kind, 'hit');
  assert.equal(target.hp, rules.hearts - 1);
  assert.deepEqual(target.ink, patch[i]);
  assert.equal(view(b, 'c').players[1].radar[i], 'x');
  place(b, 3200, 1); assert.deepEqual(target.ink, []);
  assert.ok(target.shieldUntil > 3200);
  assert.equal(shoot(b, i, target.shieldUntil - 1).kind, 'shield');
  assert.equal(shoot(b, i, target.shieldUntil).kind, 'spent');
  assert.equal(a.charge, charged - 2 * rules.shot);
});

test('splash uses the clipped 3×3 region, caps damage and grants exact mercy; knockout locks actions and last survivor wins', () => {
  const b = create(), [a, q] = b.players;
  const center = cells.find(i => patch[i].filter(j => q.grid[j]).length >= 3);
  assert.deepEqual(patch[0], [0,1,9,10]);
  let t = 0;
  while (a.charge < 5) place(b, t += 300);
  const bank = a.charge;
  assert.equal(shoot(b, center, t, 'splash').damage, 2);
  assert.equal(q.hp, rules.hearts - 2);
  assert.equal(a.charge, bank - 5);
  assert.deepEqual([...q.popped], patch[center].filter(i => q.grid[i]));
  assert.equal(q.shieldUntil, t + rules.shieldMs);
  for (let i = 0; i < rules.hearts - 2; i++) {
    while (a.charge < 2) place(b, t += 300);
    t = q.shieldUntil;
    const target = cells.find(j => q.grid[j] && !q.popped.has(j));
    assert.equal(shoot(b, target, t).damage, 1);
  }
  assert.equal(q.hp, 0); assert.equal(b.winner, null);
  place(b, t, 1); assert.equal(q.solved, 0);
  forfeit(b, 'c'); assert.equal(b.winner, 0); assert.equal(b.reason, 'standing');
});

test('CPU at 30/60/144 Hz: pauses do not advance clocks, attacks telegraph, solo concludes and stays finished', () => {
  for (const fps of [30, 60, 144]) {
    const s = new Solo(1, () => .5);
    const dt = 1 / fps;
    for (let i = 0; i < feel.aiMoveS[1] * fps - 1; i++) s.tick(dt);
    s.tick(0); assert.equal(s.read().players[1].solved, 0);
    s.tick(dt); s.tick(dt); assert.equal(s.read().players[1].solved, 1);
    while (!s.aiming && s.elapsedS < 20) s.tick(dt);
    assert.ok(s.aiming);
    for (let i = 0; i < feel.aiAimS * fps - 1; i++) s.tick(dt);
    assert.equal(s.read().incoming, null);
    s.tick(dt); s.tick(dt); assert.ok(s.read().incoming);
    while (s.round.winner === null && s.elapsedS < 300) s.tick(dt);
    assert.equal(s.round.winner, 1);
    const end = s.now(); s.tick(1); assert.equal(s.now(), end);
  }
});
