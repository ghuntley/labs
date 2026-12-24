import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { formats, createProgress } from '../../games/progress.js';
import { adjudicate, boardFor, closeWeek, violations } from '../../games/decks-please/rules.js';
import { dealFlow } from '../../games/decks-please/deals.js';

const game = 'decks-please';
const { boards, slots } = registry.get(game);
const format = formats[game];
const key = 'labs.decks-please.auto-v1';
const max = { unlocked: 55, completed: true, bestCarry: 20_000, bestStreak: 999_999,
  reviewed: 1e9, wired: 1e9, citations: 1e9 };

test('server and local mirror accept only the same closed, bounded v1 progress shape', () => {
  assert.deepEqual(Object.keys(registry.get(game)), ['boards', 'slots']);
  assert.deepEqual(Object.keys(slots), ['auto']);
  assert.deepEqual(Object.keys(slots.auto), ['1']);
  assert.ok(Buffer.byteLength(JSON.stringify(max)) < 3072);
  for (const accepts of [slots.auto[1], format.valid]) {
    assert.ok(accepts(max));
    assert.ok(accepts(format.initial));
    for (const value of [null, [], 0, 1, '51', {}]) assert.equal(accepts(value), false);
    for (const patch of [{ unlocked: 50 }, { unlocked: 54 }, { completed: 1 }, { bestCarry: 19999 }, { reviewed: 1 },
      { name: 'user' }, { muted: true }, { deals: [] }, { ['__proto__']: { } }]) {
      assert.equal(accepts({ ...max, ...patch }), false);
    }
    for (const [k, v] of Object.entries(max)) {
      const { [k]: omit, ...missing } = max;
      assert.equal(accepts(missing), false);
      if (typeof v === 'number') for (const bad of [-1, v + 1, 0.5, NaN, Infinity, null, '51']) {
        assert.equal(accepts({ ...max, [k]: bad }), false, k);
      }
    }
  }
});

test('distinct campaign boards and endless streak; stats never carry identity or save data', () => {
  const ids = [51,52,53,54,55].map(w => boardFor(w, false)).concat(boardFor(55, true));
  assert.deepEqual(Object.keys(boards), ids);
  for (const id of ids) {
    const endless = id === 'streak-v1';
    const limit = endless ? 999999 : 20000;
    for (const score of [0, limit]) assert.ok(boards[id]({ score, stats: {} }));
    for (const score of [limit + 1, -1, 2.5, '0', null, Infinity, ...(endless ? [] : [17])]) {
      assert.equal(boards[id]({ score, stats: {} }), false);
    }
    for (const stats of [[], null, max, { playerId: 'x' }]) assert.equal(boards[id]({ score: 0, stats }), false);
  }
});

test('actual perfect and zero ledgers stay within both contracts, even at lifetime counter limits', () => {
  for (const week of [51,52,53,54,55]) for (const endless of week === 55 ? [false, true] : [false]) {
    const deals = dealFlow(week, endless, () => .83);
    for (const perfect of [true, false]) {
      const calls = deals.map(d => adjudicate(d, week, perfect === !violations(d, week).length, [1,2,3,4,5,6,7,8,9,10,11,12]));
      const { score, data } = closeWeek(max, week, endless, calls, 999999);
      assert.ok(format.valid(data) && slots.auto[1](data));
      assert.ok(boards[boardFor(week, endless)]({ score, stats: {} }));
    }
  }
});

test('the solo mirror survives reload without a client, ignores corrupt storage, and finishes once', t => {
  let record = '{';
  const reads = [], writes = [];
  globalThis.localStorage = {
    getItem(name) { reads.push(name); return record; },
    setItem(name, value) { writes.push(name); record = value; },
  };
  t.after(() => { delete globalThis.localStorage; });
  const p = createProgress(game);
  assert.deepEqual(p.data, format.initial);
  p.start('week-51-v1');
  const calls = dealFlow(51).map((d, i) => adjudicate(d, 51, i === 2));
  const result = closeWeek(p.data, 51, false, calls);
  p.finish(result.score, result.data);
  p.finish(20_000, max);
  p.checkpoint({ ...max, unlocked: 56 });
  assert.deepEqual(writes, [key]);
  assert.deepEqual(createProgress(game).data, result.data);
  assert.deepEqual(reads, [key, key]);
  record = JSON.stringify({ data: { ...max, unlocked: '55' } });
  assert.deepEqual(createProgress(game).data, format.initial);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  const memory = createProgress(game);
  memory.start('week-51-v1');
  memory.finish(result.score, result.data);
  assert.equal(memory.data.unlocked, 52);
  assert.equal(memory.data.bestCarry, 1250);
});
