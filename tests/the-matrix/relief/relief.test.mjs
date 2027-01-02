// node --test tests/the-matrix/relief/relief.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pomOf, libPom, parse, worthMarching, reachOf, levelsOf } from '../../../games/the-matrix/relief/config.js';
import { rippleOf } from '../../../games/the-matrix/relief/ripple.js';
import { LIB } from '../../../games/the-matrix/relief/library.js';
import { existsSync } from 'node:fs';
import { MATLIB } from '../../../games/the-matrix/gfx/matlib.js';
import { HEIGHTS } from '../../../games/the-matrix/relief/heights.js';
import { TIERS, TUNE } from '../../../games/the-matrix/relief/tuning.js';
import { finishOf, setFinish, kindFromName, kindFromValues, skipName, KIND_NAMES, LIB_KIND, bespoke } from '../../../games/the-matrix/relief/finish.js';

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
  assert.equal(finishOf({ name: 'paintmetal.r', raw: { kind: 'painted' } }).style, 1);
  assert.equal(finishOf({ name: 'tx_dpaint', raw: { kind: 'painted' } }).style, 1);
  assert.equal(finishOf({ name: 'noise.m', raw: { kind: 'painted', wear: 0.3 } }).style, 0, 'shared palettes scuff');
  assert.equal(finishOf({ name: 'pal_satin', raw: { kind: 'painted' } }).style, 0);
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

test('marching thresholds and reach', () => {
  assert.ok(worthMarching(pomOf({ depth: 0.01 }), TIERS.medium));
  assert.ok(!worthMarching(pomOf({ depth: 0.001 }), TIERS.ultra));
  assert.ok(!worthMarching(pomOf({ depth: 0.005 }), TIERS.low));
  assert.ok(!worthMarching(pomOf({ depth: 0.05 }), TIERS.min));
  assert.equal(reachOf(0.04, TIERS.high), TIERS.high.fadeM);
  assert.ok(reachOf(0.25, TIERS.high) > TIERS.high.fadeM * 2);
});

test('shader hooks that replace the surface are recognised', () => {
  assert.ok(!bespoke("s.replace('#include <map_fragment>', '#include <map_fragment>\\nx();')"));
  assert.ok(bespoke("s.replace('#include <map_fragment>', 'diffuseColor.rgb *= n;')"));
});

test('fine ripple in a height field is measured, sparse joints are not', () => {
  const N = 256;
  const reeds = rippleOf((x, y) => 0.7 + 0.2 * Math.sin(((x / 4) % 1) * Math.PI) - (y % 128 < 6 ? 0.6 : 0), N, N);
  assert.ok(reeds && Math.abs(reeds[0] - 4) < 0.5 && reeds[1] > 0.12 && reeds[1] < 0.35, String(reeds));
  assert.equal(reeds[3], 0);
  const bricks = rippleOf((x, y) => ((x + (y >> 5) * 32) % 64 < 4 || y % 32 < 4 ? 0 : 1), N, N);
  assert.equal(bricks, null);
  assert.equal(rippleOf(() => 0.5, N, N), null);
});

test('water levels follow the spread of heights', () => {
  const d = new Uint8Array(10000); for (let i = 0; i < d.length; i++) d[i] = i < 2000 ? 0 : 230;
  const l = levelsOf(d);
  assert.equal(l[0], 0); assert.ok(Math.abs(l[1] - 230 / 255) < 1e-6 && l[3] === l[1]);
  const ramp = levelsOf(Uint8Array.from({ length: 256 }, (_, i) => i));
  assert.ok(ramp.every((v, i) => !i || v > ramp[i - 1]) && Math.abs(ramp[2] - 0.65) < 0.02);
});
