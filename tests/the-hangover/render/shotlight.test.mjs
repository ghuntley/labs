// node --test tests/the-hangover/render/shotlight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOT, PRESETS, describe, directs, resolveShot, shotWeight, addGrade, mixGrade, GRADE } from '../../../games/the-hangover/js/render/shotlight.js';
import { LOOK, resolveLook } from '../../../games/the-hangover/js/render/looks.js';

test('descriptions in every spelling', () => {
  assert.equal(describe(undefined), null);
  assert.equal(resolveShot([false]).off, true);
  assert.equal(resolveShot([false, true]).off, false);
  assert.equal(resolveShot(['off', { key: 1 }]).off, false);
  assert.equal(resolveShot([0.5]).gain, 0.5);
  assert.equal(resolveShot(['side']).angle, PRESETS.side.angle);
  assert.equal(resolveShot(['nonsense']).preset, 'auto');
});

test('layers override only what they name', () => {
  const o = resolveShot([{ fill: 0.4, color: '#ff0000' }, { rim: 2 }, { key: 0.5, fill: 0.1 }]);
  assert.deepEqual([o.fill, o.color, o.rim, o.key], [0.1, '#ff0000', 2, 0.5]);
  assert.deepEqual(resolveShot([{ angle: 70 }]).range, [70, 70]);
  assert.equal(resolveShot([{ shadow: false }]).shadow, 0);
  const z = { zones: [{ box: [0, 0, 0, 5, 5, 5], light: 'hard' }] };
  assert.equal(resolveShot([z], [1, 1, 1]).preset, 'hard');
  assert.equal(resolveShot([z], [9, 1, 1]).preset, 'auto');
});

test('a look keeps its balance under presets', () => {
  const o = resolveShot(['back'], null, { rim: 2 });
  assert.ok(Math.abs(o.rim - PRESETS.back.rim * 2) < 1e-9);
  for (const L of Object.values(LOOK)) for (const k in L.rig) assert.ok(k in SHOT, k);
  assert.equal(resolveLook('lobby', { shotLight: 'soft' }).shotLight, 'soft');
});

test('the rig fades in wide shots unless directed', () => {
  assert.equal(shotWeight(0.4), 1); assert.equal(shotWeight(0.05), 0);
  const mid = shotWeight(0.1); assert.ok(mid > 0 && mid < 1);
  assert.equal(shotWeight(0.05, null, true), 1); assert.equal(shotWeight(0.05, true), 1);
  assert.equal(directs({ grade: { ev: 1 } }), false); assert.equal(directs('side'), true);
});

test('grade trims combine', () => {
  const g = resolveShot([{ grade: { ev: -0.5, sat: 0.5 } }, { grade: 0.25 }]).grade;
  assert.equal(g.ev, -0.25); assert.equal(g.sat, 0.5);
  assert.deepEqual(addGrade(null, { tint: '#ffffff' }).tint, [1, 1, 1]);
  assert.equal(mixGrade(GRADE, addGrade(null, 1), 0.5).ev, 0.5);
});
