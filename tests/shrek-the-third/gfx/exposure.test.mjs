import test from 'node:test';
import assert from 'node:assert/strict';
const G = '../../../games/shrek-the-third/gfx/';
const E = await import(G + 'exposure.js');
const { LOOK_DEFS, resolveLook, blendLook } = await import(G + 'looks.js');
const { TIERS } = await import(G + 'quality.js');

test('every look has a fitted grade within sane bounds', () => {
  for (const id of Object.keys(LOOK_DEFS)) {
    const f = E.FIT[id]; assert.ok(f, id);
    assert.ok(f.target > 0.02 && f.target < 0.6, id);
    assert.ok(f.down <= 1.5 && f.up <= 1.5 && Math.abs(f.ev) <= 1, id);
    assert.ok(f.toe >= 0 && f.toe <= 1 && f.calm >= 0 && f.calm <= 1, id);
    const L = resolveLook(id), l = 0.2126 * L.fitBal[0] + 0.7152 * L.fitBal[1] + 0.0722 * L.fitBal[2];
    assert.ok(Math.abs(l - 1) < 1e-6, `${id} balance keeps brightness`);
  }
  assert.ok(E.FIT.night.target < E.FIT.day.target && E.FIT.tavern.target < E.FIT.palace.target);
});

test('the meter closes part of the gap and stays inside its limits', () => {
  const m = E.meterFor('day'), lim = E.limitsFor(m, 0);
  assert.equal(E.stopsFor(m.target, 1, m, lim), 0);
  assert.equal(E.stopsFor(m.target * 2 ** (E.EXPOSE.deadEv / 2), 1, m, lim), 0);
  const ev = E.stopsFor(m.target / 2 ** 0.6, 0.3, m, lim);
  assert.ok(ev > 0 && ev < 0.6);
  assert.equal(E.stopsFor(m.target / 100, 0.1, m, lim), lim[1]);
  assert.equal(E.stopsFor(m.target * 100, 50, m, lim), lim[0]);
  assert.equal(E.stopsFor(m.target / 4, E.EXPOSE.highlight * 2, m, lim), 0, 'highlights hold back opening up');
  const n = E.meterFor('neutral'); assert.deepEqual(E.limitsFor(n, 1), [0, 0]); assert.equal(E.stopsFor(0.01, 0.1, n, [0, 0]), 0);
});

test('cutscenes may stay darker than play', () => {
  const m = E.meterFor('night'), play = E.limitsFor(m, 0), cine = E.limitsFor(m, 1);
  assert.ok(cine[1] < play[1] && cine[0] < play[0]);
  const L = resolveLook('night');
  assert.ok(E.gradeFor(L, 1).gain < E.gradeFor(L, 0).gain);
  assert.equal(E.gradeFor(L, 0, -2).gain, 0, 'scripted darkening is respected');
});

test('exposure eases over time', () => {
  const a = E.ease(0, 1, 0.1), b = E.ease(0, -1, 0.1);
  assert.ok(a > 0 && a < 1 && -b > a);
  assert.equal(E.ease(0.3, 1, 0), 0.3);
  let v = 0; for (let i = 0; i < 600; i++) v = E.ease(v, 1, 1 / 60);
  assert.ok(Math.abs(v - 1) < 0.01);
  assert.ok(Math.abs(E.trimmed([-20, -20, -20, -20, 1, 1, 1, 1, 1, 1, 1, 30], 0.35, 0.9) - 1) < 1e-9);
});

test('env overrides and blending', () => {
  assert.equal(E.meterFor(resolveLook('day', { autoExposure: false })).adapt, 0);
  assert.equal(E.meterFor(resolveLook('day', { grade: { autoExposure: 0.3 } })).adapt, 0.3);
  const m = E.meterFor(resolveLook('day', { autoExposure: { target: 0.1, up: 2, ev: 0.5 } }));
  assert.ok(Math.abs(m.target - 0.1) < 1e-9); assert.equal(m.up, 2); assert.equal(m.ev, 0.5);
  assert.equal(resolveLook('night', { grade: { toe: 0, calm: 3 } }).toe, 0);
  assert.equal(resolveLook('night', { calm: 3 }).calm, 1);
  const a = resolveLook('day'), b = resolveLook('night'), h = blendLook(a, b, 0.5);
  assert.ok(Math.abs(h.toe - (a.toe + b.toe) / 2) < 1e-9 && Math.abs(h.meterLog - (a.meterLog + b.meterLog) / 2) < 1e-9);
});

test('tone curves rise steadily and keep their ends', () => {
  assert.ok(E.GRADE.toeGain < 8);
  for (const k of [0.9, 1, 1.15]) for (const p of [0.25, 0.5]) {
    assert.equal(E.curve(0, k, p), 0); assert.equal(E.curve(1, k, p), 1); assert.ok(Math.abs(E.curve(p, k, p) - p) < 1e-9);
    let was = -1; for (let i = 0; i <= 200; i++) { const v = E.curve(i / 200, k, p); assert.ok(v >= was); was = v; }
  }
  assert.ok(E.curve(0.02, 1.1, 0.5) > 0.01, 'contrast leaves detail in the shadows');
  let was = 0;
  for (let i = 0; i < 400; i++) { const l = 1e-4 * 1.03 ** i, v = l * E.openShadows(l, E.GRADE.toeGain, 0.03); assert.ok(v >= was); was = v; }
  assert.ok(E.openShadows(1, E.GRADE.toeGain, 0.03) < 1.01);
  assert.equal(E.gradeFor(resolveLook('day')).pivot, E.GRADE.pivotMax);
});

test('heavy fog is thinned and authored fog can be kept', () => {
  const L = resolveLook('overcast', { fog: { density: 0.02 } }), h = E.fitHaze(L, E.hazeKept(L, {}));
  assert.ok(h.density < L.fogD && h.density > L.fogD * 0.3 && h.start > 0 && h.max <= L.fogMax);
  const keep = E.hazeKept(L, { fog: { density: 0.02, exact: true } }), k = E.fitHaze(L, keep);
  assert.equal(k.density, L.fogD); assert.equal(k.start, 0); assert.equal(k.gain, 1); assert.equal(k.vol, 1);
  assert.equal(E.hazeKept(resolveLook('dream')), 1); assert.equal(E.hazeKept(L, { haze: 0.4 }), 0.4);
  assert.ok(E.hazeKept(resolveLook('storm')) > 0);
  assert.equal(E.fitHaze(resolveLook('day', { fog: false })).density, 0);
  assert.equal(E.knee(0.2, 1), 0.2); assert.ok(E.knee(100, 1) <= 1 && E.knee(1, 1) < 1);
});

test('metering starts above the lowest tier', () => {
  assert.equal(TIERS.min.meter, 0); assert.ok(TIERS.low.meter && TIERS.high.meter);
});
