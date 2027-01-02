import test from 'node:test';
import assert from 'node:assert/strict';
import { RIG_BASE, RIG_PRESETS, RIG_LOOKS, normRig, mergeRig, saysLight, placeKey, hue, keyLevel, lum } from '../../../games/dark-city/js/gfx/rigspec.js';
import { TRIMS, trimsFor, joinTrims, trimLook, balance } from '../../../games/dark-city/js/gfx/trims.js';
import { LOOKS, resolveLook, mixLook } from '../../../games/dark-city/js/gfx/looks.js';
import { isFaceFill, Clusters, GOBOS } from '../../../games/dark-city/js/gfx/lights.js';

test('shot lighting accepts every documented form', () => {
  assert.equal(normRig(undefined), null);
  assert.equal(normRig(false).off, true);
  assert.equal(normRig('nonsense'), null);
  assert.equal(normRig(0.5).gain, 0.5);
  assert.equal(normRig({ key: 0xff0000 }).color, 0xff0000);
  for (const p in RIG_PRESETS) {
    const S = mergeRig(RIG_BASE, p);
    assert.equal(S.off, p === 'off', p);
    if (S.gobo) assert.ok(GOBOS[S.gobo], p);
    const k = placeKey(S, { az: 40, el: 30 }, 10, 0);
    assert.ok(Number.isFinite(k.angle) && Number.isFinite(k.elevation), p);
  }
  for (const l in RIG_LOOKS) assert.ok(LOOKS[l], l);
});

test('later descriptions win and a trim alone leaves the light', () => {
  assert.equal(mergeRig(RIG_BASE, false, 'side').off, false);
  assert.equal(mergeRig(RIG_BASE, false, { trim: -1 }).off, true);
  assert.equal(saysLight({ trim: { ev: 1 } }), false);
  assert.equal(mergeRig(RIG_BASE, { key: 2 }, { key: 0.5 }).key, 0.5);
  assert.equal(mergeRig(RIG_BASE, { angle: 30 }).range[1], 30);
});

test('the key follows the motivating lamp and stays on the face', () => {
  const S = mergeRig(RIG_BASE);
  assert.equal(placeKey(S, { az: -70, el: 30 }, 0, 0).side, -1);
  assert.equal(placeKey(S, { az: -70, el: 30 }, 0, 1).side, 1);
  assert.equal(placeKey({ ...S, side: 'left' }, { az: 70, el: 30 }, 0, 0).side, -1);
  assert.ok(placeKey({ ...S, side: 'right' }, { az: 100, el: 30 }, -50, 0).angle <= 50);
  assert.equal(placeKey(S, { az: 70, el: 30 }, -30, 0).side, -1);
  assert.ok(placeKey(S, null, 0, 0, { hat: true }).elevation < placeKey(S, null, 0, 0).elevation);
  const boxed = placeKey(S, null, 5, 0, { hat: true, collar: true, pitch: -29 });
  assert.ok(boxed.boxed && boxed.angle - 5 <= 48 && boxed.elevation < -10);
  assert.ok(!placeKey(mergeRig(RIG_BASE, 'top'), null, 5, 0, { hat: true, collar: true }).boxed);
  assert.ok(Math.abs(lum(hue([1, 0.4, 0.1], 0.8)) - 1) < 1e-6);
  const lo = keyLevel(1, 0, 0.5), hi = keyLevel(1, 100, 0.5);
  assert.ok(lo > 0.5 && lo < 1 && hi > 1 && hi < 2);
});

test('camera-side fills of the acts are recognised', () => {
  const f = { dynamic: true, bounce: false, haze: 0, priority: 3, range: 5 };
  assert.ok(isFaceFill(f));
  assert.ok(!isFaceFill({ ...f, shadow: true }) && !isFaceFill({ ...f, rig: false }) && !isFaceFill({ ...f, dynamic: false }));
  assert.ok(isFaceFill({ rig: true }));
});

test('extra rows of the light table survive clearing', () => {
  const C = new Clusters(8, 4, 6, 4, 8, 2); C.data[C.ext * 1024] = 7; C.clear();
  assert.equal(C.data[C.ext * 1024], 7);
});

test('trims combine and apply', () => {
  const table = { hotel: -1, 'waking/*': { sat: 0.5 }, 'waking/room': { ev: 0.5, when: 'dim' } };
  const def = { id: 'hotel', chapter: 'waking', scene: 'room' };
  assert.equal(joinTrims(...trimsFor(table, def, 'dim')).ev, -0.5);
  assert.equal(joinTrims(...trimsFor(table, def, 'warm')).ev, -1);
  const L = resolveLook('dim', {}, c => c), M = trimLook(L, joinTrims({ ev: -1, ambient: 0.5, warm: 0.5, black: 0.02 }));
  assert.equal(M.exp, L.exp / 2); assert.equal(M.amb[0], L.amb[0] / 2);
  assert.ok(Number.isFinite(mixLook(L, M, 0.5).exp));
  assert.ok(Math.abs(lum(balance(joinTrims({ warm: -1 }))) - 1) < 1e-6);
  for (const k in TRIMS) {
    const t = typeof TRIMS[k] === 'function' ? TRIMS[k]({ id: k, opts: {} }, 'night') : TRIMS[k];
    const o = trimLook(resolveLook('night', t?.look || {}, c => c), joinTrims(t));
    assert.ok(o.exp > 0 && Number.isFinite(o.exp), k);
  }
});

test('the refit covers every look and leaves graded sets alone', async () => {
  const { REFIT, PLAIN, refit, fitStrength, weigh } = await import('../../../games/dark-city/js/gfx/grade.js');
  const { ownedBy } = await import('../../../games/dark-city/js/gfx/trims.js');
  for (const id in LOOKS) {
    assert.ok(REFIT[id], id);
    const L = resolveLook(id, {}, c => c), P = refit(L, 0), F = refit(L, 1);
    for (const k of ['exp', 'amb', 'haze', 'sat', 'con', 'meter', 'tint', 'shadow', 'lift', 'fill']) assert.deepEqual(P[k], L[k], `${id}.${k}`);
    assert.equal(P.fDeep + P.fPlay + P.fAdapt + P.fPool + P.fLev + P.fHold + P.fTone + P.fSplit, 0);
    assert.ok(F.exp > 0 && Number.isFinite(mixLook(P, F, 0.5).fDeep));
  }
  assert.equal(fitStrength(true), 0); assert.equal(fitStrength(0.25), 0.75); assert.equal(fitStrength(undefined), 1);
  assert.ok(Math.abs(weigh({ ...PLAIN, ev: -1, amb: 0.25 }, 0.5).amb - 0.5) < 1e-9);
  assert.equal(ownedBy({ id: 'opening' }).graded, true);
  assert.equal(ownedBy({ id: 'opening' }, { graded: false }).graded, false);
  assert.equal(ownedBy({ id: 'hotel' }, { ownFaceLight: true }).ownFaceLight, true);
  for (const k in TRIMS) for (const f in (typeof TRIMS[k].fit === 'function' ? TRIMS[k].fit({ meter: 1 }) : TRIMS[k].fit) || {}) assert.ok(f in PLAIN, `${k}.${f}`);
});
