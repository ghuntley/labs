import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHTS } from '../../../games/shrek/engine/vocab.js';
import { FILM, FIT, TRIM, LIMITS, display, sceneOf, solve, shape, trustIn, spared, shotGrade } from '../../../games/shrek/gfx/grade.js';
import { resolveLook, blendLook, rgb } from '../../../games/shrek/gfx/look.js';
import { mergeShot, shotBase } from '../../../games/shrek/gfx/shotcfg.js';
import { TUNE } from '../../../games/shrek/gfx/tune.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const frame = (L, off = 0, lo = L.fitLo, hi = L.fitHi) => ({ lo: L.fitMid + off - lo, mid: L.fitMid + off, hi: L.fitMid + off + hi });

test('every story mood has film measurements and a fit', () => {
  for (const id of LIGHTS) {
    if (id === 'neutral' || id === 'storybook') { assert.equal(resolveLook(id).fitK, 0); continue; }
    const F = FILM[id], P = FIT[id]; assert.ok(F && P, id);
    assert.ok(F.q[0] < F.q[1] && F.q[1] < F.q[2] && F.sat > 0 && F.sat < 1, id);
    assert.ok(P.ev[0] < 0 && P.ev[1] > 0 && P.pull > 0 && P.pull <= 1, id);
    assert.ok((TRIM[id] || 0) >= P.ev[0] && (TRIM[id] || 0) <= P.ev[1], id);
    const L = resolveLook(id);
    for (const k in L) for (const v of [].concat(L[k])) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${id}.${k}`);
    assert.ok(L.fitFloor >= L.fitMid && L.fitKeep >= 0 && L.fitKeep < 1, id);
  }
});

test('scene and display levels round trip', () => {
  for (const d of [.02, .1, .3, .5, .8]) near(display(sceneOf(d)), d, 1e-4);
  near(display(.18 * (sceneOf(.3, 1.15) / .18) ** 1.15), .3, 1e-4);
});

test('a frame already like the film is left alone', () => {
  const L = resolveLook('hearth'), s = solve(L, frame(L));
  near(s.ev, 0); near(s.sLo, 1); near(s.sHi, 1);
});

test('exposure moves part of the way and within limits', () => {
  const L = resolveLook('hearth');
  const a = solve(L, frame(L, 1)).ev, b = solve(L, frame(L, -.3)).ev;
  assert.ok(a < -.5 && a > -1); assert.ok(b > 0 && b < .3);
  near(solve(L, frame(L, 9)).ev, L.fitDown); near(solve(L, frame(L, -9)).ev, L.fitUp);
  // a wide bright sky holds exposure down, but only so far
  assert.ok(solve(L, frame(L, 0, L.fitLo, L.fitHi + 1)).ev < 0);
  near(solve(L, frame(L, 0, L.fitLo, 20)).ev, solve(L, frame(L, 0, L.fitLo, 30)).ev);
});

test('play stays brighter than cutscenes in dark moods', () => {
  const L = resolveLook('swamp_night');
  assert.ok(solve(L, frame(L, .4), 0).ev > solve(L, frame(L, .4), 1).ev);
});

test('flat frames gain contrast and harsh ones lose some', () => {
  const L = resolveLook('dungeon');
  const flat = solve(L, frame(L, 0, .5, .5)), harsh = solve(L, frame(L, 0, 6, 8));
  assert.ok(flat.sLo > 1 && flat.sHi > 1 && flat.sLo <= LIMITS.lo[1] && flat.sHi <= LIMITS.hi[1]);
  assert.ok(harsh.sLo < 1 && harsh.sHi < 1 && harsh.sHi >= LIMITS.hi[0]);
  for (const s of [LIMITS.lo[0], LIMITS.hi[0], LIMITS.lo[1]]) {
    let prev = -Infinity;
    for (let e = -12; e <= 12; e += .25) { const v = shape(e, s, s); assert.ok(v > prev); prev = v; }
  }
  near(shape(1.5, 1, 1), 1.5); near(shape(0, 1.5, 1.5), 0);
});

test('close-ups and bursts of light lean on what is usual for the mood', () => {
  assert.equal(trustIn(0, 0, TUNE), TUNE.fitTrust); assert.equal(trustIn(20, 0, TUNE), TUNE.fitTrust);
  assert.ok(trustIn(2, 0, TUNE) < trustIn(5, 0, TUNE)); assert.ok(trustIn(0, 1, TUNE) < trustIn(2, 0, TUNE));
  const L = resolveLook('hearth', { fit: { trim: -.5 } });
  near(solve(L, frame(L, 3), 1, .85, 1, 0).ev, -.5);
  near(spared(-1, .5), .5); assert.ok(spared(1, .5) < 0 && spared(1, .5) > -.5); near(spared(0, .5), 0);
});

test('authors can scale, tune or drop the fit', () => {
  const full = resolveLook('hearth'), off = resolveLook('hearth', { fit: false }), half = resolveLook('hearth', {}, { fit: .5 });
  assert.equal(off.fitK, 0); assert.equal(off.fitPull, 0); assert.equal(off.fireK, 1);
  near(half.fitPull, full.fitPull / 2); near(half.ambI, (full.ambI + off.ambI) / 2);
  assert.equal(resolveLook('hearth', { balance: false }).fitK, 0);
  assert.equal(resolveLook('hearth', {}, { grade: { gain: [1, 1, 1] } }).fitK, 0);
  assert.equal(resolveLook('hearth', { fit: 1 }, { grade: { gain: [1, 1, 1] } }).fitK, 1);
  assert.ok(resolveLook('hearth', { fit: { q: [10, 40, 100] } }).fitMid > full.fitMid);
  assert.equal(resolveLook('neutral', { fit: { q: [10, 40, 100] } }).fitK, 1);
  const mid = blendLook(off, full, .5); near(mid.fitMid, full.fitMid); near(mid.fitPull, full.fitPull / 2);
});

test('per-shot grade', () => {
  assert.equal(shotGrade(null, rgb), null);
  const g = shotGrade({ ev: -1, contrast: 9, saturation: .5, tint: '#ff8000', fit: false }, rgb);
  assert.equal(g.ev, -1); assert.equal(g.contrast, 2); assert.equal(g.sat, .5); assert.equal(g.fit, 0);
  near(g.tint[0] * .2126 + g.tint[1] * .7152 + g.tint[2] * .0722, 1);
  const c = mergeShot(shotBase('hearth'), { grade: { ev: 1, sat: .8 } }, { grade: { ev: 0 } });
  assert.deepEqual(c.grade, { ev: 0, sat: .8 });
});
