import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../games/coal-mine/js/coal.js';
import * as K from '../../games/coal-mine/js/pack.js';
import * as R from '../../games/coal-mine/js/career.js';

const lump = (shape, grade = 0, o = {}) => C.encode({ shape, grade, ...o });
const key = (cells) => JSON.stringify(C.normalise(cells));

test('every lump is one connected piece that fits the smallest frame', () => {
  const names = new Set();
  for (const s of C.SHAPES) {
    assert.ok(!names.has(s.name)); names.add(s.name);
    const seen = new Set([s.cells[0].join()]), todo = [s.cells[0]];
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [a, b] of s.cells) if (Math.abs(a - x) + Math.abs(b - y) === 1 && !seen.has(`${a},${b}`)) { seen.add(`${a},${b}`); todo.push([a, b]); }
    }
    assert.equal(seen.size, s.n, s.name);
    assert.ok(K.findSpot(K.makePack(0), s.id), s.name);
  }
  assert.ok(C.SHAPES.length <= 64 && C.GRADES.length <= 8);
  for (const pool of C.BY_SIZE) assert.ok(pool.length >= 3);
});

test('turning and flipping are reversible and match what is drawn', () => {
  for (const s of C.SHAPES) for (let o = 0; o < 8; o++) {
    const a = C.orient(s.id, o);
    assert.equal(a.cells.length, s.n);
    assert.equal(C.rotate(C.rotate(o, 1), -1), o);
    assert.equal([1, 1, 1, 1].reduce((q) => C.rotate(q), o), o);
    assert.equal(key(C.orient(s.id, C.rotate(o)).cells), key(a.cells.map(([x, y]) => [-y, x])));
    assert.equal(key(C.orient(s.id, C.flip(o)).cells), key(a.cells.map(([x, y]) => [-x, y])));
  }
  assert.equal(K.orientations(2).length, 1); // a brick looks the same every way
});

test('lump codes round-trip and reject nonsense', () => {
  const d = { shape: 17, grade: 4, dirt: 1, fossil: 1, v: 13 };
  assert.deepEqual(C.decode(C.encode(d)), d);
  for (const bad of [-1, 1.5, 63, 7 << 6, C.MAX_CODE + 1, '3', null, NaN]) assert.equal(C.validCode(bad), false);
  const dirty = lump(9, 1, { dirt: 1 });
  assert.ok(C.lumpKg(dirty) > C.lumpKg(C.clean(dirty)));
  assert.ok(C.lumpValue(dirty) < C.lumpValue(C.clean(dirty)));
});

test('splitting costs exactly one cell', () => {
  for (const s of C.SHAPES) {
    const h = C.halves(lump(s.id, 2, { fossil: 1 }));
    if (s.n < 5) { assert.equal(h, null); continue; }
    const [a, b] = h.map(C.decode);
    assert.equal(C.SHAPES[a.shape].n + C.SHAPES[b.shape].n, s.n - 1);
    assert.equal(a.grade + b.grade, 4);
    assert.equal(a.fossil + b.fossil, 1);
  }
});

test('frames match the store and refuse overlaps', () => {
  K.FRAMES.forEach((f, i) => {
    const p = K.makePack(i);
    assert.equal(R.KIT.frame.levels[i].name, f.name);
    assert.ok(R.KIT.frame.levels[i].text.startsWith(`${p.cells} cells`));
  });
  const p = K.makePack(0);
  assert.equal(K.place(p, lump(2), 0, 0, 0), null); // corner is timber
  assert.equal(K.place(p, lump(2), 0, 4, 2), null);
  const it = K.place(p, lump(2), 0, 1, 1);
  assert.ok(it);
  assert.equal(K.place(p, lump(1), 0, 2, 2), null);
  assert.equal(K.itemAt(p, 2, 2), it);
  assert.ok(K.place(p, it.code, 0, 2, 1, it.id), 'a lump may slide over its own cells');
  assert.deepEqual(K.snap(p, 2, 0, 2.1, 1.2, it.id), { x: 2, y: 1 });
  assert.deepEqual(K.snap(p, 1, 0, 1.4, 3.3), { x: 1, y: 3 });
  const snap = K.snapshot(p);
  K.remove(p, it.id);
  assert.equal(p.items.length, 0);
  K.restore(p, snap);
  assert.equal(p.items.length, 1);
});

test('stowage rewards low, central, complete loads', () => {
  const low = K.makePack(1), high = K.makePack(1), side = K.makePack(1);
  K.place(low, lump(3), 0, 1, 4);
  K.place(high, lump(3), 0, 1, 0);
  K.place(side, lump(3), 1, 0, 1);
  assert.equal(K.grade(K.assess(low)).mark, 'A');
  assert.ok('CD'.includes(K.grade(K.assess(high)).mark));
  assert.ok(K.assess(side).cx < -0.5);
  assert.match(K.grade(K.assess(side)).text, /left/);

  const p = K.makePack(0);
  K.place(p, lump(3), 0, 1, 4);
  assert.deepEqual(K.assess(p).courses, [4]);
  assert.equal(K.premium(K.assess(p)), 0.05);
  const full = K.makePack(0);
  const plan = K.solve(full, [20, 9, 2, 3, 0].map((s) => lump(s)), 200000);
  assert.ok(plan);
  for (const q of plan) assert.ok(K.place(full, q.code, q.o, q.x, q.y));
  const a = K.assess(full);
  assert.equal(a.fill, 1);
  assert.equal(K.premium(a), 0.4);
  const next = K.reframe(full, 1);
  assert.equal(next.left.length, 0);
  assert.equal(K.assess(next.pack).used, 21);
});

test('random packing never overlaps or leaves the frame', () => {
  const r = C.rng(8);
  for (let tier = 0; tier < 4; tier++) {
    const p = K.makePack(tier);
    for (let i = 0; i < 60; i++) {
      const s = Math.floor(r() * C.SHAPES.length);
      K.place(p, lump(s, i % 6), Math.floor(r() * 8), Math.floor(r() * p.w), Math.floor(r() * p.h));
    }
    const seen = new Set();
    for (const it of p.items) for (const [x, y] of C.orient(it.shape, it.o).cells) {
      const k = (it.y + y) * p.w + it.x + x;
      assert.ok(p.open[k] && !seen.has(k)); seen.add(k);
    }
    assert.equal(K.assess(p).used, seen.size);
  }
});

test('rank, kit and saves', () => {
  assert.equal(R.rankOf(0), 0);
  assert.equal(R.rankOf(39), 0);
  assert.equal(R.rankOf(40), 1);
  assert.equal(R.rankOf(5000), R.RANKS.length - 1);
  const s = R.fresh();
  assert.ok(R.validSave(s));
  assert.equal(R.buy(s, 'pick'), false);
  s.scrip = 100000;
  for (const id of R.KIT_IDS) {
    while (R.buy(s, id));
    assert.equal(s[id], R.KIT[id].levels.length - 1);
  }
  assert.ok(R.validSave(s));
  assert.equal(R.validSave({ ...s, pick: 9 }), false);
  assert.equal(R.validSave({ ...s, extra: 1 }), false);
  assert.equal(R.validSave({ ...s, scrip: -1 }), false);
  // the heaviest conceivable load stays inside the board's limit
  const worst = Math.max(...C.SHAPES.map((sh) => C.lumpKg(lump(sh.id, 4, { dirt: 1 })) / sh.n)) * K.makePack(3).cells;
  assert.ok(worst * 10 < R.LIMITS.best);
});
