// node --test tests/the-hangover/render/grade.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, BASE, resolveLook, calibrate } from '../../../games/the-hangover/js/render/looks.js';
import { GRADE_FIT } from '../../../games/the-hangover/js/render/gradefit.js';

test('fitted grades stay within sane limits', () => {
  for (const [id, f] of Object.entries(GRADE_FIT)) {
    assert.ok(LOOK[id] || id === 'day' || id === 'room', id);
    assert.ok(Math.abs(f.ev) <= 1.5 && Math.abs(f.r) <= 0.5 && Math.abs(f.b) <= 0.5, id);
    assert.ok(f.sat > 0.6 && f.sat < 1.6 && f.slope > 0.8 && f.slope < 1.5 && Math.abs(f.toe) < 0.5, id);
  }
});

test('calibration scales what a place asked for', () => {
  for (const id in LOOK) {
    if (LOOK[id].keep) continue;
    const L = calibrate(resolveLook(id, { exposure: -0.2 }), id);
    for (const k of ['ambient', 'bounce', 'exposure', 'sat', 'contrast', 'haze', 'skyK', 'lampGain', 'slope', 'toe']) assert.ok(Number.isFinite(L[k]), `${id}.${k}`);
    assert.ok(L.tint.every(v => v > 0.5 && v < 1.6), id);
    assert.equal(calibrate(L, id), L);
  }
  const a = calibrate(resolveLook('lobby', { ambient: 1, cal: { amb: 0.5, fit: 0 } }), 'lobby');
  assert.equal(a.ambient, 0.5); assert.equal(a.exposure, LOOK.lobby.exposure);
});

test('calibration can be declined', () => {
  const L = calibrate(resolveLook('casino', { cal: false, exposure: 0.4 }), 'casino');
  assert.equal(L.exposure, 0.4); assert.equal(L.ambient, LOOK.casino.ambient); assert.equal(L.toe, BASE.toe); assert.equal(L.lampGain, 1);
  const N = calibrate(resolveLook('neutral'), 'neutral');
  assert.equal(N.exposure, 0); assert.equal(N.slope, 1);
});

test('treatments keep their own response', () => {
  const u = calibrate(resolveLook('vegas_day'), 'vegas_day');
  assert.deepEqual(resolveLook('cctv', {}, {}, u).adapt, [1.5, 1.5]);
  assert.equal(resolveLook('snapshot', {}, {}, u).balance, 0);
});
