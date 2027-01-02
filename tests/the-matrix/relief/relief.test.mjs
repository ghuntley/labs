// node --test tests/the-matrix/relief/relief.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pomOf, libPom, parse } from '../../../games/the-matrix/relief/config.js';
import { LIB } from '../../../games/the-matrix/relief/library.js';
import { existsSync } from 'node:fs';
import { MATLIB } from '../../../games/the-matrix/gfx/matlib.js';
import { HEIGHTS } from '../../../games/the-matrix/relief/heights.js';
import { TIERS, TUNE } from '../../../games/the-matrix/relief/tuning.js';
import { finishOf, setFinish, kindFromName, kindFromValues, skipName, KIND_NAMES, LIB_KIND } from '../../../games/the-matrix/relief/finish.js';

test('pom settings', () => {
  assert.equal(pomOf(undefined), null);
  assert.equal(pomOf(false), null);
  assert.deepEqual([pomOf({ depth: 0.03 }).depth, pomOf({ depth: 0.03 }).cut], [0.03, true]);
  assert.equal(pomOf({ depth: 0.03, silhouette: false, shadow: 0.2 }).cut, false);
  assert.equal(pomOf('{"depth":0.01,"shadow":0}').shadow, 0);
  assert.equal(pomOf({ depth: 0 }), null);
  assert.equal(parse('false'), false);
  assert.ok(libPom('brick').depth > 0.005);
  assert.equal(libPom('brick', false), null);
  assert.equal(libPom('brick', 0), null);
  assert.equal(libPom('brick', 0.05).depth, 0.05);
  assert.equal(libPom('chrome'), null);
  assert.equal(libPom('chrome', 0.01).depth, 0.01);
});

test('library table names real materials', () => {
  for (const [id, e] of Object.entries(LIB)) { assert.ok(MATLIB[id], id); assert.ok(e.hi > e.lo && e.depth > 0 && e.depth < 0.1, id); }
});

test('every library relief has a height map', () => {
  for (const id in LIB) {
    const key = MATLIB[id].tex;
    assert.ok(HEIGHTS[key] > 0 && HEIGHTS[key] < 1, id);
    assert.ok(existsSync(new URL(`../../../games/the-matrix/assets/relief/h/${key}.webp`, import.meta.url)), key);
  }
});

test('kinds are inferred from names and values', () => {
  assert.equal(kindFromName('tx_brick2'), 'brick');
  assert.equal(kindFromName('planks.m'), 'wood');
  assert.equal(kindFromName('tx_conc'), 'concrete');
  assert.equal(kindFromName('OldLeatherSofa'), 'leather');
  assert.equal(kindFromName('tx_skin__paint'), 'painted');
  assert.equal(kindFromValues({ metal: 1, rough: 0.3 }), 'metal');
  assert.equal(kindFromValues({ metal: 1, rough: 1, mapped: true }), 'mixed');
  assert.equal(kindFromValues({ metal: 0, rough: 0.2 }), 'plastic');
  for (const k of 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split(' ')) assert.ok(KIND_NAMES.includes(k), k);
  for (const [id, d] of Object.entries(MATLIB)) if (!d.kind) assert.ok(LIB_KIND[id], id);
});

test('finish settings', () => {
  const f = finishOf({ name: 'crate', raw: { kind: 'wood', wear: 0.9, weather: 0 } });
  assert.deepEqual([f.kind, f.wear, f.weather], ['wood', 0.9, 0]);
  assert.equal(finishOf({ name: 'crate', raw: false }), null);
  assert.equal(finishOf({ name: 'crate', raw: 'false' }), null);
  assert.equal(finishOf({ name: 'x', raw: '{"kind":"metal","imperfect":2}' }).imperfect, 1);
  assert.equal(finishOf({ name: 'x', raw: { imperfect: 0, weather: 0, wear: 0 } }), null);
  for (const n of ['screen_main', 'neon_sign', 'd_poster1', 'tx_signs', 'glow_lamp', 'skyline']) assert.equal(finishOf({ name: n }), null, n);
  assert.ok(skipName('decal_wall'));
  assert.ok(finishOf({ name: 'screen_frame', raw: { kind: 'plastic' } }), 'an explicit setting wins over the name');
});

test('subsurface scattering', () => {
  assert.ok(finishOf({ name: 'curtain' }).sss > 0);
  assert.equal(finishOf({ name: 'curtain' }).thin, 1);
  assert.equal(finishOf({ name: 'candle_wax' }).thin, 0);
  assert.equal(finishOf({ name: 'brick' }).sss, 0);
  assert.equal(finishOf({ name: 'brick', raw: { sss: 0.4 } }).sss, 0.4);
  assert.equal(finishOf({ name: 'curtain', raw: { sss: 0 } }).sss, 0);
  assert.ok(finishOf({ lib: 'foliage' }).sss > 0);
  assert.equal(finishOf({ name: 'pbr_sleeper', raw: { kind: 'organic', sss: 0.7 } }).thin, 0);
});

test('per-set finish', () => {
  assert.ok(setFinish('construct', 'construct').off);
  assert.ok(setFinish('awk-interrogation', 'interrogation').weather < setFinish('fin-subway', 'subway').weather);
  assert.ok(setFinish('btr-alley', 'matrix-day').weather > 1);
  assert.ok(setFinish('gov-lobby', 'lobby', 'wrecked').weather > setFinish('gov-lobby', 'lobby').weather);
  assert.equal(setFinish('x', 'neutral', '', { weather: 0.5 }).weather, 0.5);
  assert.equal(setFinish('x', 'neutral', '', { weather: 0.5 }).wear, 1);
  assert.ok(setFinish('x', 'neutral', '', false).off);
});

test('tiers get cheaper downward and min is off', () => {
  assert.equal(TIERS.min.on, false);
  const t = ['low', 'medium', 'high', 'ultra'].map(k => TIERS[k]);
  for (let i = 1; i < t.length; i++) for (const k of ['fadeM', 'cutM', 'finishM', 'geoTris']) assert.ok(t[i][k] >= t[i - 1][k], k);
  for (const k of t) assert.ok(k.lamps <= 3 && k.steps[1] >= k.steps[0]);
  assert.ok(TUNE.maxSlope > 1);
});
