import test from 'node:test';
import assert from 'node:assert/strict';
import { Keeper } from '../../games/foundation/core/keeper.js';
import { blank } from '../../games/foundation/core/save.js';

const mem = () => { const m = new Map(); return { get: k => m.has(k) ? JSON.parse(m.get(k)) : null, set: (k, v) => m.set(k, JSON.stringify(v)), del: k => m.delete(k), m }; };
const at = n => ({ ...blank(), pts: n });
const slot = (data, o = {}) => ({ data, status: 'local', ownerId: null, durable: true, ...o });
const cut = () => { const s = mem(), k = new Keeper(s); k.wrote(at(1), at(2)); k.wrote(at(2), at(3)); k.wrote(at(3), at(4)); return s; };

test('a run of checkpoints cut short is finished on return', () => {
  const s = cut();
  assert.deepEqual(new Keeper(s).owed(slot(at(2))), at(4));
  assert.equal(new Keeper(s).owed(slot(at(2))), null, 'only once');
  const reordered = Object.fromEntries(Object.entries(at(3)).reverse());
  assert.deepEqual(new Keeper(cut()).owed(slot(reordered, { status: 'pending' })), at(4));
});

test('a finished run leaves nothing behind', () => {
  const s = mem(), k = new Keeper(s);
  k.wrote(at(1), at(2)); k.wrote(at(2), at(3));
  k.seen(slot(at(2)), at(3)); assert.equal(s.m.size, 1);
  k.seen(slot(at(3)), at(3)); assert.equal(s.m.size, 0);
});

test('steps taken before the slot opens extend the run', () => {
  const k = new Keeper(cut()); k.wrote(at(4), at(5));
  assert.deepEqual(k.owed(slot(at(2))), at(5));
});

test('edits from elsewhere, resets and conflicts are never overwritten', () => {
  for (const v of [slot(at(9)), slot(null), slot(at(4)), slot(at(2), { status: 'conflict' }), slot(at(2), { status: 'synced' }), slot(at(2), { status: 'blocked' }), slot(at(2), { ownerId: 'other' }), slot(at(2), { durable: false })])
    assert.equal(new Keeper(cut()).owed(v), null, JSON.stringify(v));
  const s = mem(); s.set('foundation.owed-v1', { data: { pts: 1 }, run: [] });
  assert.equal(new Keeper(s).owed(slot(at(2))), null);
});
