import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { createProgress, formats } from '../../games/progress.js';
import { buy } from '../../games/doof-screen/set.js';

const id = 'doof-screen';
const { boards, slots } = registry.get(id);
const { valid, initial } = formats[id];
const full = { best: 150000, streak: 30, credits: 1000000, upgrades: { pole: 3, panels: 3, bank: 3, tape: 3 } };

test('client and registry accept exactly auto/1 and the same bounded, closed documents', () => {
  assert.deepEqual(Object.keys(slots), ['auto']); assert.deepEqual(Object.keys(slots.auto), ['1']);
  for (const validate of [valid, slots.auto[1]]) {
    assert.ok(validate(initial)); assert.ok(validate(full));
    for (const invalid of [null, [], {}, 1, { ...full, extra: 0 }, { ...full, upgrades: null },
      { ...full, upgrades: { ...full.upgrades, other: 3 } }, { ...full, upgrades: { tape: 3 } }]) {
      assert.equal(validate(invalid), false);
    }
    for (const doc of [full, full.upgrades]) {
      for (const [key,max] of Object.entries(doc)) {
        if (typeof max !== 'number') continue;
        for (const value of [-1, .5, '2', false, max+1, NaN, Infinity, undefined]) {
          const mutated = { ...doc, [key]: value };
          assert.equal(validate(doc === full ? mutated : { ...full, upgrades: mutated }), false);
        }
      }
    }
  }
});

test('leaderboards bound each run and reject metadata', () => {
  assert.deepEqual(Object.keys(boards), ['hype-v1','streak-v1']);
  for (const [name, max] of [['hype-v1',150000],['streak-v1',30]]) {
    for (const score of [0, 1, max]) assert.ok(boards[name]({ score, stats: {} }));
    for (const score of [-1, max+1, 1.1, '3', NaN, Infinity, null]) assert.ok(!boards[name]({ score, stats: {} }));
    for (const stats of [undefined, null, [], { score: 0 }, { name: 'Damo' }]) assert.ok(!boards[name]({ score: 1, stats }));
  }
});

test('local mirror restores a purchase and bests without the SDK, ignores corruption and survives denied storage', t => {
  const key = 'labs.doof-screen.auto-v1';
  const old = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  });
  const map = new Map([[key,'{oops']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v),
  } });
  const p = createProgress(id); assert.deepEqual(p.data,initial);
  p.checkpoint({ ...initial, credits: 120, best: 800, streak: 4 });
  p.checkpoint(buy(p.data,'bank'));
  const restored = createProgress(id);
  assert.equal(restored.data.credits, 90); assert.equal(restored.data.upgrades.bank, 1);
  assert.equal(restored.data.best, 800); assert.equal(restored.data.streak, 4);
  assert.deepEqual(Array.from(map.keys()), [key]);
  assert.equal(JSON.parse(map.get(key)).dirty,true);
  restored.checkpoint({ ...restored.data, credits: -55 }); assert.equal(restored.data.credits,90);
  Object.defineProperty(globalThis,'localStorage',{get(){ throw new Error('blocked'); }});
  const solo = createProgress(id); solo.checkpoint(full); assert.deepEqual(solo.data,full);
});
