// The grading table contract fx relies on, and the public edit hook.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as G from '../../../games/the-matrix/gfx/grade.js';
import { createGradeTables } from '../../../games/the-matrix/gfx/gradetables.js';
import { resolveLook } from '../../../games/the-matrix/gfx/looks.js';

const root = new URL('../../../games/the-matrix/', import.meta.url);
const rain = resolveLook('matrix-rain', {}, {}).grade, dojo = resolveLook('dojo', {}, {}).grade;
const N = G.LUT_SIZE, axis = i => (i === 0 ? 0 : 2 ** (G.LOG_MIN + (i / (N - 1)) * (G.LOG_MAX - G.LOG_MIN)));
const at = (r, g, b) => ((b * N + g) * N + r) * 4;
const near = v => { let best = 1; for (let i = 1; i < N; i++) if (Math.abs(Math.log(axis(i) / v)) < Math.abs(Math.log(axis(best) / v))) best = i; return best; };

test('the table fx edits keeps its layout', () => {
  // fx/grade.js reads these by name and silently gives up when one is missing.
  for (const k of ['LUT_SIZE', 'LOG_MIN', 'LOG_MAX']) assert.ok(Number.isFinite(G[k]), k);
  assert.equal(typeof G.resolveGrade, 'function'); assert.equal(typeof G.gradeColor, 'function');
  const t = createGradeTables().get(rain), im = t.image;
  assert.equal(im.width, N); assert.equal(im.depth, N);
  assert.ok(im.data instanceof Uint8Array); assert.equal(im.data.length, N * N * N * 4);
  const R = G.resolveGrade(rain);
  for (const [r, g, b] of [[near(3), near(0.3), 0], [5, 20, 11], [0, 0, 0], [N - 1, 3, 9]]) {
    const want = G.gradeColor(axis(r), axis(g), axis(b), R, [0, 0, 0]).map(v => Math.round(v * 255)), p = at(r, g, b);
    assert.deepEqual([...im.data.slice(p, p + 3)], want);
  }
  const src = readFileSync(new URL('gfx/index.js', root), 'utf8');
  assert.ok(!/^\s*gradeColor\s*[:(,]|R\.gradeColor\s*=/m.test(src), 'R.gradeColor would switch fx protection off');
});

test('fx fire protection works on real tables', { skip: !existsSync(new URL('fx/grade.js', root)) }, async () => {
  const { loadGrade, calibrate, FireGrade } = await import(new URL('fx/grade.js', root).href);
  const T = createGradeTables(), t = T.get(rain); T.use(t);
  const R = { fxLight: {}, uniforms: {}, hdr: true, look: { grade: rain }, grade: T.api, sys: { post: { lutB: t } } };
  const make = await loadGrade(R);
  assert.ok(make?.lut, 'fx finds the table layout');
  const F = new FireGrade(R, make); assert.ok(F.ok);
  const c = calibrate(make(rain), F.ok); assert.ok(c.protect > 0);
  const before = t.image.data.slice();
  F.set(c.protect); F.update(true, 0.1);
  assert.notDeepEqual(t.image.data, before);
  assert.equal(T.shown(t), t);
  // a public edit elsewhere leaves the protected cells alone
  const e = T.api.edit((r, g, b, o) => { o[2] = 1; }, { where: (r, g, b) => b > 4 && r < 0.1 });
  const p = at(near(3), near(0.3), 0), out = T.shown(t).image.data;
  assert.deepEqual([...out.slice(p, p + 3)], [...t.image.data.slice(p, p + 3)]);
  e.remove(); F.update(false, 5);
  assert.deepEqual(t.image.data, before);
});

test('public edits follow the grade, blend by amount and come off cleanly', () => {
  const T = createGradeTables(), a = T.get(rain); T.use(a);
  const before = a.image.data.slice(), key = T.api.key;
  assert.equal(T.api.spec, rain);
  const i = near(1), p = at(i, i, i);
  assert.deepEqual(T.api.color(axis(i), axis(i), axis(i)).map(v => Math.round(v * 255)), [...before.slice(p, p + 3)]);

  let calls = 0, v = 1;
  const e = T.api.edit((r, g, b, o) => { calls++; o[0] = o[1] = o[2] = v; }, { where: r => r > 0.5 });
  const out = () => T.shown(a).image.data;
  assert.equal(out()[p], 255); assert.equal(out()[0], before[0]);
  assert.deepEqual(a.image.data, before, 'the base table is untouched');
  const n = calls;
  e.set(0.5); assert.ok(Math.abs(out()[p] - (before[p] + 255) / 2) <= 1); assert.equal(calls, n);
  e.set(0); assert.equal(T.shown(a), a);
  e.set(1); v = 0; e.refresh(); assert.equal(out()[p], 0);

  const b = T.get(dojo); T.use(b);
  assert.notEqual(T.api.key, key);
  assert.equal(T.shown(b).image.data[p], 0);
  T.trim([b]);
  e.remove(); assert.equal(T.shown(b), b);
  T.dispose();
});

test('ACES tone mapping holds middle grey, keeps the Construct white and rolls highlights off', () => {
  const o = G.aces(0.18, 0.18, 0.18);
  assert.ok(Math.abs(o[0] - o[1]) < 1e-3 && Math.abs(o[1] - o[2]) < 1e-3, 'neutral stays neutral');
  assert.ok(Math.abs(o[1] - 0.1056) < 0.002, `ACES reference response ${o[1]}`);
  assert.ok(Math.abs(G.filmic(0.18, 1, 0.3) - 0.3) < 0.02 && Math.abs(G.filmic(0.18, 1, 0.6) - 0.6) < 0.02, 'pivot moves middle grey');
  assert.ok(G.filmic(0.03, 1.2) < G.filmic(0.03, 1) && G.filmic(1, 1.2) > G.filmic(1, 1), 'contrast');
  const c = G.resolveGrade(resolveLook('construct').grade), w = G.gradeColor(6, 6, 6, c);
  assert.ok(Math.min(...w) > 0.95 && Math.max(...w) - Math.min(...w) < 0.015, `construct white ${w}`);
  const n = G.resolveGrade({});
  assert.ok(G.gradeColor(1.5, 1.5, 1.5, n)[1] < 0.9 && G.gradeColor(0.01, 0.01, 0.01, n)[1] > 0.03);
  for (const k in G.TRIMS) { const t = G.TRIMS[k]; assert.ok(Math.abs(t[0]) <= 0.1 && t.slice(1).every(v => Math.abs(v - 1) <= 0.15), k); }
});
