import test from 'node:test';
import assert from 'node:assert/strict';
const G = '../../../games/shrek-the-third/';
const P = await import(G + 'gfx/shotplan.js');
const { LOOK_DEFS } = await import(G + 'gfx/looks.js');
const { TIERS } = await import(G + 'gfx/quality.js');

test('every look has shot lighting inside sane limits', () => {
  for (const id of Object.keys(LOOK_DEFS)) {
    assert.ok(P.SHOT_LOOKS[id], id);
    const c = P.shotBase(id);
    assert.ok(c.range[0] <= c.angle && c.angle <= c.range[1], id);
    assert.ok(c.level > 0.3 && c.level < 1.3 && c.fill > 0.1 && c.fill < 0.6 && c.strength > 0 && c.strength <= 1, id);
    for (const seen of [0, 0.1, 1, 10]) { const k = P.keyLevel(c, seen, LOOK_DEFS[id].exposure) * LOOK_DEFS[id].exposure; assert.ok(k >= c.level * P.SHOT_TUNE.minK - 1e-9 && k <= c.level * P.SHOT_TUNE.maxK + 1e-9); }
  }
  for (const id of Object.keys(P.SHOT_LOOKS)) assert.ok(LOOK_DEFS[id], id);
});

test('descriptions in every accepted form', () => {
  assert.equal(P.normShot(undefined), null); assert.equal(P.normShot(null), null); assert.equal(P.normShot('nonsense'), null);
  assert.deepEqual(P.normShot(false), { off: true }); assert.deepEqual(P.normShot(true), {}); assert.deepEqual(P.normShot(1.5), { gain: 1.5 });
  assert.deepEqual(P.normShot('fire'), { preset: 'fire' });
  const n = P.normShot({ key: '#ff0000', rim: '#00ff00', el: 10, angle: 70, shadow: true, fill: 'x', range: 'bad' });
  assert.equal(n.color, '#ff0000'); assert.equal(n.key, undefined); assert.equal(n.rimColor, '#00ff00'); assert.equal(n.elevation, 10);
  assert.deepEqual(n.range, [70, 70]); assert.equal(n.shadow, 1); assert.equal(n.fill, undefined);
  assert.equal(P.saysLight({ play: 0.5 }), false); assert.equal(P.saysLight(true), true); assert.equal(P.saysLight(undefined), false);
});

test('later layers win', () => {
  const b = P.shotBase('tavern');
  let c = P.mergeShot(b, { gain: 0.8, fill: 0.4 }, 'dramatic', { fill: 0.2 });
  assert.equal(c.gain, 0.8); assert.equal(c.fill, 0.2); assert.equal(c.angle, P.SHOT_PRESETS.dramatic.angle); assert.equal(c.preset, 'dramatic');
  assert.equal(P.mergeShot(b, false).off, true);
  assert.equal(P.mergeShot(P.mergeShot(b, false), { gain: 1 }).off, false);
  assert.equal(P.mergeShot(P.mergeShot(b, false), { play: 1 }).off, true);
  assert.equal(P.mergeShot(b, 'off').off, true);
  c = P.mergeShot(P.mergeShot(b, 'silhouette'), 'auto');
  assert.equal(c.angle, b.angle); assert.equal(c.track, undefined);
  c = P.mergeShot(b, 'silhouette', 'side'); assert.equal(c.track, undefined);
  for (const k of Object.keys(P.SHOT_PRESETS)) assert.ok(P.mergeShot(b, k).range.length === 2, k);
});

test('framing fades the rig out on wide shots', () => {
  assert.equal(P.framing(0.6), 1); assert.equal(P.framing(1.5), 1); assert.equal(P.framing(8), 0);
  const m = P.framing(4); assert.ok(m > 0 && m < 1);
  assert.equal(P.framing(20, P.normShot({ wide: true }).wide), 1);
});

test('subject choice', () => {
  const at = o => P.subjectScore({ x: 0, y: 0, depth: 3, focus: 3, facing: 1, ...o });
  assert.ok(at({}) < at({ x: 0.7 }));
  assert.ok(at({}) < at({ depth: 8 }));
  assert.ok(at({ x: 0.3 }) < at({ depth: 1.2, facing: -1 }), 'not the shoulder in the foreground');
  assert.ok(at({ x: 0.8, named: true }) < at({}));
  assert.ok(at({ x: 0.2, speaking: true }) < at({}));
});

test('key placement', () => {
  assert.equal(P.chooseSide('left', 1, 1), -1); assert.equal(P.chooseSide('right', -1, -1), 1);
  assert.equal(P.chooseSide(undefined, 0.8, 0), 1); assert.equal(P.chooseSide(undefined, -0.8, 0.1), -1);
  assert.equal(P.chooseSide(undefined, 0, -0.6), -1); assert.equal(P.chooseSide('broad', 0, 0.6), -1);
  assert.equal(P.chooseSide(undefined, 0, 0, 0, -1), -1);
  const c = P.shotBase('tavern');
  assert.ok(P.keyAngle(c, 120, 0) > P.keyAngle(c, 0, 0), 'leans toward the motivating light');
  for (let t = -120; t <= 120; t += 10) for (const s of [null, 0, 90, 170]) { const a = P.keyAngle(c, s, t); assert.ok(a >= 30 && a <= 90, `${t} ${s} ${a}`); }
  assert.ok(P.keyAngle(c, null, 50) > P.keyAngle(c, null, 0), 'follows a turned head');
  assert.equal(P.keyAngle(P.mergeShot(c, { angle: 100 }), 20, 40), 100);
  assert.ok(P.keyAngle(P.mergeShot(c, 'back'), null, 0) > 100);
  assert.ok(P.keyElevation(c, null, -25) < P.keyElevation(c, null, 0));
  assert.equal(P.keyElevation(P.mergeShot(c, { elevation: 50 }), 0, -30), 50);
});

test('fill balance and colour', () => {
  let f = P.balanceFill(0.2, 0.2, 0.5); assert.equal(f.keep, 0.5); assert.ok(Math.abs(f.add - 0.1) < 1e-9);
  f = P.balanceFill(0.1, 1, 0.5); assert.ok(Math.abs(f.keep - 0.1) < 1e-9); assert.equal(f.add, 0);
  f = P.balanceFill(0.1, 1, 0.5, true); assert.equal(f.keep, 0.5);
  for (const c of [[1, 0.3, 0.05], [0.1, 0.3, 1], [0, 0, 0]]) { const h = P.keyHue(c, 1); assert.ok(Math.abs(P.lum(h) - 1) < 1e-6); }
  const warm = P.keyHue([1, 0.25, 0.04], 1), cold = P.keyHue([0.1, 0.3, 1], 1);
  assert.ok(Math.max(...warm) - Math.min(...warm) > Math.max(...cold) - Math.min(...cold));
});

test('tiers', () => {
  assert.equal(TIERS.min.rig, 0);
  for (const t of ['low', 'medium']) { assert.equal(TIERS[t].rig, 1); assert.equal(TIERS[t].faceShadow, 0); }
  assert.ok(TIERS.high.faceShadow > 0);
});

test('the face shadow map tightens in close-ups and holds within a shot', () => {
  const T = P.SHOT_TUNE, close = P.shadowFit(0.4, 0.15), wide = P.shadowFit(2, 0.15);
  assert.ok(close < wide && close >= T.shadowTight && wide === T.shadowWide);
  assert.equal(P.shadowFit(0.42, 0.15, close), close);
  assert.equal(P.shadowFit(2, 0.15, close), wide);
  assert.ok(P.shadowFit(0.2, 0.25) >= 0.5, 'a large head still fits');
  assert.equal(P.normShot({ penumbra: 0.5 }).penumbra, 0.5); assert.equal(P.normShot({ penumbra: 'x' }).penumbra, undefined);
});
