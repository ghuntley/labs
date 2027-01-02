// The lower key and the fitted grades.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_FIT, fitFor, fitGrade, cinematic, lowKeyParams, lowKeyTake } from '../../../games/the-matrix/gfx/lookfit.js';
import { LOOK_DEFS, resolveLook } from '../../../games/the-matrix/gfx/looks.js';
import { resolveGrade, gradeColor } from '../../../games/the-matrix/gfx/grade.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';

test('every fitted look exists and stays within bounds', () => {
  for (const [id, f] of Object.entries(LOOK_FIT)) {
    assert.ok(LOOK_DEFS[id], id);
    assert.ok(f.level > -7 && f.level < -1.5, id);
    assert.ok((f.sat ?? 1) > 0.8 && (f.sat ?? 1) < 1.3, id);
    for (const t of f.tone || []) for (const v of t) assert.ok(v > 0.75 && v < 1.3, id);
    if (f.at) assert.ok(f.at[0] < f.at[1] && f.at[1] < f.at[2], id);
  }
  for (const id of ['neutral', 'construct', 'code']) assert.equal(fitFor(id).on, 0);
  assert.equal(fitFor('lobby', false).on, 0);
  assert.equal(fitFor('lobby', 0).on, 0);
});

test('bright frames come down, dark ones stay, cutscenes sit below play', () => {
  const f = fitFor('real-world'), cine = lowKeyParams(f, 1), play = lowKeyParams(f, 0);
  assert.ok(lowKeyTake(f.level + 1, cine) > 0.6);
  assert.ok(lowKeyTake(f.level + 5, cine) <= TUNE.lowKeyMax);
  assert.ok(Math.abs(lowKeyTake(f.level - 3, cine)) <= TUNE.lowKeyLift + 1e-9);
  assert.ok(lowKeyTake(f.level + 1, play) < lowKeyTake(f.level + 1, cine));
  assert.ok(lowKeyTake(f.level + 5, play) <= TUNE.lowKeyMaxPlay);
  assert.equal(lowKeyParams(f, 1, { cineExposure: 0 }).level, play.level);
  assert.ok(lowKeyTake(f.level + 1, lowKeyParams(fitFor('real-world', 0.5), 1)) < lowKeyTake(f.level + 1, cine));
  assert.ok(fitFor('real-world', 1, LOOK_FIT['real-world'].key * 2).level > f.level);
  assert.equal(fitFor('real-world', 1, 0.06, 0.5).max, 0);
  const fixed = lowKeyParams({ ...f, fixed: 1 }, 1);
  assert.ok(lowKeyTake(f.level + 1, fixed) < lowKeyTake(f.level + 1, cine)); assert.equal(Math.abs(lowKeyTake(f.level - 2, fixed)), 0);
});

test('cutscenes are told from play', () => {
  const g = o => ({ cam: { mode: 'shot' }, ctrl: 'none', ui: {}, post: {}, postTarget: {}, ...o });
  assert.equal(cinematic(g({ cine: true })), 1);
  assert.equal(cinematic(g({ cam: { mode: 'follow' }, ctrl: 'walk' })), 0);
  assert.equal(cinematic(g({ combat: { enc: {} } })), 0);
  assert.equal(cinematic(g({ chapter: { mode: true }, cine: true })), 0);
  assert.ok(cinematic(g({})) > 0.5);
  const mid = cinematic(g({ ui: { qte: {} } })); assert.ok(mid > 0 && mid < 1);
  assert.equal(cinematic(null), 0);
});

test('fitted grades keep brightness and move colour as asked', () => {
  const base = resolveLook('lobby').grade, fit = { ...fitFor('lobby'), sat: 1, contrast: 1, tone: [[0.85, 1.1], [0.85, 1.1], [0.85, 1.1]] };
  const a = gradeColor(0.05, 0.05, 0.05, resolveGrade(base)), b = gradeColor(0.05, 0.05, 0.05, resolveGrade(fitGrade(base, fit)));
  const y = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(b[0] < a[0] && b[2] > a[2]); assert.ok(Math.abs(y(a) - y(b)) < 0.01);
  assert.equal(fitGrade(base, fitFor('neutral')), base);
});

test('fill an author already cut is not cut twice', async () => {
  const { thin } = await import('../../../games/the-matrix/gfx/lookfit.js');
  assert.ok(Math.abs(thin(0.4, 0.5, 0.16) - 0.2) < 1e-9);
  assert.equal(thin(0.25, 0.5, 0.16), 0.16); assert.equal(thin(0.1, 0.5, 0.16), 0.1); assert.equal(thin(0.4, 0.5, 0.16, 0), 0.4);
  const fit = { ...fitFor('lobby'), sat: 1.2, tone: [[0.8, 1.2], [1, 1], [1, 1]] };
  const own = fitGrade({ sat: 1, bands: [[1, 1]] }, fit);
  assert.ok(Math.abs(own.sat - (1 + 0.2 * TUNE.fitOwnGrade)) < 1e-3); assert.ok(own.tone[0][0] > 0.8);
});

test('a close-up is forgiven a modest excess only', () => {
  const p = lowKeyParams(fitFor('real-world'), 1), c = { ...p, spare: TUNE.lowKeyClose };
  assert.ok(lowKeyTake(p.level + 0.5, c) < lowKeyTake(p.level + 0.5, p) * 0.5);
  assert.equal(lowKeyTake(p.level + 2, c), lowKeyTake(p.level + 2, p));
  assert.equal(lowKeyTake(p.level - 1, c), lowKeyTake(p.level - 1, p));
  for (let o = 0; o < 3; o += 0.05) assert.ok(lowKeyTake(p.level + o + 0.05, c) >= lowKeyTake(p.level + o, c) - 1e-9);
});
