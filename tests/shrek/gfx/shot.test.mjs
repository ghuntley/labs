import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHTS } from '../../../games/shrek/engine/vocab.js';
import { SHOT_PRESETS, SHOT_MOODS, normShot, mergeShot, saysLight, shotBase, framing, modeShare, subjectScore, chooseSide, keyAngle, keyElevation, keyLevel, hue, skinGain, balanceFill, fromStandIn } from '../../../games/shrek/gfx/shotcfg.js';
import { mag } from '../../../games/shrek/gfx/look.js';
import { makeGrid, splat, through } from '../../../games/shrek/gfx/gi.js';

test('every mood has shot light defaults and every agreed preset exists', () => {
  for (const id of LIGHTS) { assert.ok(SHOT_MOODS[id], id); const b = shotBase(id); assert.ok(b.level > 0 && b.range[0] < b.range[1], id); }
  for (const p of 'auto side back three front top under soft hard silhouette natural candle'.split(' ')) assert.ok(SHOT_PRESETS[p], p);
});

test('descriptions normalise and layer', () => {
  assert.equal(normShot(undefined), null); assert.equal(normShot('nonsense'), null);
  assert.deepEqual(normShot(false), { off: true }); assert.deepEqual(normShot(.5), { strength: .5 });
  assert.deepEqual(normShot({ key: '#ff0000', angle: 40 }), { color: '#ff0000', angle: 40, range: [40, 40] });
  const b = shotBase('hearth');
  const c = mergeShot(b, { fill: .3, side: 'left' }, { preset: 'side', ev: -1 });
  assert.equal(c.angle, 85); assert.equal(c.side, 'left'); assert.equal(c.ev, -1);
  assert.equal(mergeShot(b, false).off, true);
  assert.equal(mergeShot(b, false, 'soft').off, false);
  assert.equal(mergeShot(b, 'off').off, true);
  assert.equal(mergeShot(b, 'back', 'auto').angle, b.angle);
  assert.ok(mergeShot(b, 'hard').fill < b.fill && mergeShot(b, 'soft').fill > b.fill);
  assert.equal(saysLight({ grade: { ev: 1 } }), false); assert.equal(saysLight(true), true);
});

test('the rig suits staged close shots', () => {
  const b = shotBase('meadow_day');
  assert.equal(framing(2.5), 1); assert.equal(framing(20), 0);
  assert.equal(modeShare(b, { mode: 'shot' }, false), 1);
  assert.equal(modeShare(b, { mode: 'follow' }, true), 0);
  assert.equal(modeShare({ ...b, play: .5 }, { mode: 'follow' }, false), .5);
  assert.equal(modeShare(b, { mode: 'drive' }, false), 0);
  assert.equal(modeShare(b, { mode: 'drive', cine: true }, false), 1);
  const c = { x: 0, y: 0, depth: 3, focus: 3, facing: 1, rank: -1 };
  assert.ok(subjectScore({ ...c, rank: 0 }) < subjectScore(c));
  assert.ok(subjectScore({ ...c, facing: -1 }) > subjectScore(c));
});

test('the key follows the motivating light within limits', () => {
  assert.equal(chooseSide('left', 1, 1), -1); assert.equal(chooseSide(undefined, .8, -.3), 1); assert.equal(chooseSide('short', 1, -.5), -1);
  const b = shotBase('hearth');
  assert.ok(keyAngle(b, 170) > keyAngle(b, 10)); assert.ok(keyAngle(b, 170) <= b.range[1]);
  assert.equal(keyAngle(mergeShot(b, { angle: 33 }), 120, 40), 33);
  assert.equal(keyElevation(mergeShot(b, { elevation: 12 }), 60), 12);
  assert.ok(keyElevation(b, 60) > keyElevation(b, 0));
});

test('levels follow the scene part of the way', () => {
  assert.equal(keyLevel(.5, .5), .5);
  const dim = keyLevel(.5, .25, .5); assert.ok(dim < .5 && dim > .25);
  assert.equal(keyLevel(.5, 100, 1, .5, 1.5), .75);
  const h = hue([1, .1, 0], 1); assert.ok(Math.abs(mag(h) - 1) < 1e-6);
  assert.ok(skinGain([.2, .22, .03], [1.3, .6, .3]) > skinGain([.56, .29, .19], [1, 1, 1]));
  const f = balanceFill(.1, .4, .5, false); assert.ok(Math.abs(f.keep * .4 + f.add - .1) < 1e-9);
});

test('stand-in settings of the set kit carry over', () => {
  const c = mergeShot(shotBase('hearth'), fromStandIn({ level: 1.6, color: '#ffc488', rim: 1.3, play: .6, reach: 12 }));
  assert.equal(c.level, shotBase('hearth').level); assert.equal(c.play, .6); assert.equal(c.reach, 1); assert.equal(c.warm, '#ffc488');
});

test('walls in the volume stop light', () => {
  const G = makeGrid([0, 0, 0], [10, 10, 10], [10, 10, 10]);
  for (let y = 0; y < 10; y++) for (let z = 0; z < 10; z++) splat(G, 6.5, y + .5, z + .5, 1, 1, 1);
  assert.equal(through(G, [2, 5, 5], [-1, 0, 0], 10), 1);
  assert.ok(through(G, [2, 5, 5], [1, 0, 0], 10) < .5);
});
