// node --test tests/the-hangover/render/grade.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, BASE, resolveLook, calibrate } from '../../../games/the-hangover/js/render/looks.js';
import { GRADE_FIT } from '../../../games/the-hangover/js/render/gradefit.js';

test('fitted grades stay gentle', () => {
  for (const [id, f] of Object.entries(GRADE_FIT)) {
    assert.ok(LOOK[id], id);
    assert.ok(Math.abs(f.ev) <= 0.4 && Math.abs(f.r) <= 0.15 && Math.abs(f.b) <= 0.15, id);
    assert.ok(f.sat >= 0.85 && f.sat <= 1.15 && f.slope >= 0.9 && f.slope <= 1.12 && Math.abs(f.toe) <= 0.1, id);
  }
});

test('what a place authored is kept', () => {
  for (const id in LOOK) {
    if (LOOK[id].keep) continue;
    const A = resolveLook(id, { exposure: -0.2, ambient: 0.4, tint: [0.9, 1, 1.1] }), L = calibrate(A, id);
    for (const k of ['ambient', 'bounce', 'exposure', 'sat', 'contrast', 'haze', 'skyK']) assert.ok(Math.abs(L[k] - A[k]) <= Math.abs(A[k]) * 0.1 + 0.05, `${id}.${k}`);
    assert.deepEqual(L.tint, A.tint);
    assert.ok(Math.abs(L.lampGain - 1) <= 0.1 && L.fit.wb.every(v => v > 0.85 && v < 1.15), id);
    assert.equal(calibrate(L, id), L);
  }
  const a = calibrate(resolveLook('lobby', { ambient: 1, cal: { amb: 0.5, fit: 0 } }), 'lobby');
  assert.equal(a.ambient, 0.5); assert.equal(a.fit.ev, 0);
});

test('calibration can be declined', () => {
  const L = calibrate(resolveLook('casino', { cal: false, exposure: 0.4 }), 'casino');
  assert.equal(L.exposure, 0.4); assert.equal(L.ambient, LOOK.casino.ambient); assert.equal(L.toe, BASE.toe); assert.equal(L.lampGain, 1); assert.equal(L.fit, null);
  assert.equal(calibrate(resolveLook('neutral'), 'neutral').fit.ev, 0);
});

test('treatments keep their own response', () => {
  const u = calibrate(resolveLook('vegas_day'), 'vegas_day');
  assert.deepEqual(resolveLook('cctv', {}, {}, u).adapt, [1.5, 1.5]);
  assert.equal(resolveLook('snapshot', {}, {}, u).balance, 0);
  assert.equal(resolveLook('flashback', {}, {}, u).fit, null);
});
