import assert from 'node:assert/strict';
import test from 'node:test';
import { buy, cars, gapFor, newCard, nextOwned, owned, price, record, reward, tune } from '../../games/hydroplane/js/garage.js';
import { createProgress, formats } from '../../games/progress.js';
import { registry } from '../../services/realtime/registry.mjs';

const { initial, valid, describe } = formats.hydroplane;
const { slots, boards } = registry.get('hydroplane');

test('unlocking is affordable, permanent and never spends a second time', () => {
  assert.equal(cars.length, 11);
  for (const key of ['name','color','accel','top','mass','lift','stability','hz'])
    assert.equal(new Set(cars.map(item => item[key])).size, 11, key);
  assert.equal(nextOwned(initial, 0), 2);
  assert.equal(nextOwned(initial, 2), 0);
  assert.equal(buy(initial, 1), initial);
  let s = { ...initial, cash: 100000 };
  for (let i = 0; i < 11; i++) {
    const next = buy(s, i);
    assert.equal(next.cash, s.cash - cars[i].price);
    assert.ok(owned(next, i) && valid(next) && slots.auto[1](next));
    assert.equal(buy(next, i), next);
    s = next;
  }
  assert.equal(s.owned, 2047);
  assert.match(describe(s), /11\/11 cars/);
  assert.equal(buy(s, -1), s);
  assert.equal(buy(s, 'cash'), s);
});

test('fleet upgrades strictly improve performance, not stock showdown specs', () => {
  const base = tune(0), funded = { ...initial, cash: 25000 };
  let s = funded;
  for (const key of ['engine', 'aero', 'nitro']) {
    for (let i = 1; i <= 5; i++) {
      const cost = price(s, key), next = buy(s, key);
      assert.equal(next[key], i);
      assert.equal(next.cash, s.cash - cost);
      assert.ok(valid(next));
      s = next;
    }
    assert.equal(buy(s, key), s);
  }
  const improved = tune(0, s);
  for (const key of ['accel','top','thrust','boostTime','lift','stability']) assert.ok(improved[key] > base[key]);
  assert.ok(improved.drag < base.drag);
  assert.deepEqual(tune(0), base);
  assert.deepEqual(tune(0, initial), base);
  assert.equal(funded.engine, 0);
});

test('increasing gaps; repeating an earlier stage pays out without advancing twice or losing records', () => {
  assert.deepEqual([1,2,3,4,5,6,7].map(gapFor), [90,130,175,225,280,315,350]);
  assert.ok(gapFor(5001) > gapFor(5000));
  const first = { landed: true, metres: 90, score: 2115, cash: 353 };
  const a = reward(initial, first, 1), b = reward(a, first, 1);
  assert.equal(a.stage, 2); assert.equal(b.stage, 2); assert.equal(b.cash, 706);
  const failed = reward(b, { landed: false, metres: 57, score: 995, cash: 160 }, 2);
  assert.deepEqual(failed, { ...b, cash: 866 });
  assert.equal(reward({ ...failed, cash: 1e9 }, first, 2).cash, 1e9);
});

test('one verdict per gauntlet slot, including failures; the longest skim is not cumulative', () => {
  let card = newCard();
  assert.equal(record(card, 1, {}), card);
  for (let i = 0; i < 11; i++) {
    const result = { landed: i % 2 === 1, metres: i % 2 ? 175 : 60 + i };
    card = record(card, i, result);
    assert.equal(record(card, i, result), card);
    assert.equal(card.marks.length, i + 1);
    assert.equal(card.complete, i === 10);
    assert.equal(card.longest, i ? 175 : 60);
  }
  assert.equal(card.wins, 5);
  assert.equal(record(card, 11, {}), card);
  assert.deepEqual(newCard().marks, []);
});

test('client and server enforce the same closed save and board contracts', () => {
  const max = { stage: 100000, cash: 1e9, owned: 2047, engine: 5, nitro: 5, aero: 5, distance: 1e6, score: 2e7, crossings: 11 };
  for (const check of [valid, slots.auto[1]]) {
    assert.ok(check(max)); assert.ok(check(initial));
    for (const value of [null, [], {}, { ...initial, sound: 0 }, { ...initial, owned: 1 }, { ...initial, stage: 0 }])
      assert.equal(check(value), false);
    for (const [key, value] of Object.entries(max)) for (const bad of [null, '1', -1, .1, value + 1])
      assert.equal(check({ ...initial, [key]: bad }), false, key);
  }
  assert.deepEqual(Object.keys(boards), ['distance-v1', 'score-v1', 'crossings-v1']);
  for (const [id, accepts] of Object.entries(boards)) {
    const limit = max[id.split('-')[0]];
    assert.ok(accepts({ score: limit, stats: {} }));
    for (const score of [-1, .2, '1', limit + 1]) assert.ok(!accepts({ score, stats: {} }));
    assert.ok(!accepts({ score: 0, stats: { car: 'x' } }));
  }
});

test('local progress survives a reload and falls back to memory when denied', t => {
  let mirror;
  t.after(() => { delete globalThis.localStorage; });
  globalThis.localStorage = {
    getItem(key) { assert.equal(key, 'labs.hydroplane.auto-v1'); return mirror; },
    setItem(_, data) { mirror = data; },
  };
  const p = createProgress('hydroplane');
  p.checkpoint({ ...p.data, cash: 1900 });
  p.checkpoint(buy(p.data, 1));
  assert.equal(createProgress('hydroplane').data.cash, 100);
  assert.ok(owned(createProgress('hydroplane').data, 1));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('denied'); } });
  const q = createProgress('hydroplane');
  q.checkpoint({ ...q.data, cash: 400 });
  assert.equal(q.data.cash, 400);
});
