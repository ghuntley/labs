// Shot lighting, grade trims and the seams character shaders read.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { normShot, mergeShot, normSkin, SHOT_BASE, SHOT_PRESETS, SHOT_LOOKS, keyLevel, framing, fillShare, closeness, subjectScore, chooseSide, keyAngle, balanceFill, isLegacyRig, createShotLight } from '../../../games/the-matrix/gfx/shotlight.js';
import { legacyKind, relative } from '../../../games/the-matrix/gfx/handover.js';
import { combineTrims, isNeutral, neutralTrim, easeTrim } from '../../../games/the-matrix/gfx/trims.js';
import { bridgeProbe, bridgeSkin, bridgeHair } from '../../../games/the-matrix/gfx/skinbridge.js';
import { createLights } from '../../../games/the-matrix/gfx/lights.js';
import { createGlobals } from '../../../games/the-matrix/gfx/hook.js';
import { G, installChunks, LIGHT_TEX_W } from '../../../games/the-matrix/gfx/shaders.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';
import { LOOK_DEFS, resolveLook } from '../../../games/the-matrix/gfx/looks.js';

test('descriptions in every accepted form', () => {
  assert.equal(normShot(null), null);
  assert.deepEqual(normShot(false), { off: true });
  assert.deepEqual(normShot(true), {});
  assert.deepEqual(normShot(0.5), { gain: 0.5 });
  assert.deepEqual(normShot('noir'), { preset: 'noir' });
  assert.equal(normShot('nonsense'), null);
  const old = normShot({ k: 0.9, r: 1.2, key: '#fff', rim: '#abc', ang: 60, el: 20, rang: 30, who: 'neo', solo: true });
  assert.equal(old.key, 0.9); assert.equal(old.rim, 1.2); assert.equal(old.color, '#fff'); assert.equal(old.rimColor, '#abc');
  assert.equal(old.angle, 60); assert.deepEqual(old.range, [60, 60]); assert.equal(old.elevation, 20); assert.equal(old.rimAngle, 150);
  assert.equal(old.subject, 'neo'); assert.equal(old.group, false);
});

test('layers override and presets set a base', () => {
  const m = mergeShot(SHOT_BASE, { key: 0.8, color: '#f00' }, 'noir', { key: 1.3 });
  assert.equal(m.key, 1.3); assert.equal(m.angle, SHOT_PRESETS.noir.angle); assert.equal(m.color, '#f00');
  assert.equal(mergeShot(SHOT_BASE, false).off, true);
  assert.equal(mergeShot(SHOT_BASE, false, true).off, false);
  assert.equal(mergeShot(SHOT_BASE, false, { grade: { ev: 1 } }).off, true, 'a grade trim alone leaves the light off');
  assert.equal(mergeShot(SHOT_BASE, 'off').off, true);
  assert.deepEqual(mergeShot(SHOT_BASE, { grade: { ev: 1 } }, { grade: { sat: 0.5 } }).grade, { ev: 1, sat: 0.5 });
  for (const id in SHOT_LOOKS) assert.ok(LOOK_DEFS[id], id);
  assert.deepEqual(resolveLook('lobby', { shotLight: { key: 1 } }, { shotLight: { rim: 0 } }).shotLight, { key: 1, rim: 0 });
  assert.deepEqual(normSkin(2), { color: 1, exposure: 1 });
});

test('choices of subject, side, angle and fill', () => {
  assert.ok(keyLevel(0.2) > keyLevel(0.1) && keyLevel(0.2) < keyLevel(0.1) * 2);
  assert.equal(framing(0.6), 1); assert.equal(framing(5), 0);
  // firm fill by default; fill already set low is kept, and more asked is always more given
  assert.ok(fillShare(SHOT_BASE.fill) < SHOT_BASE.fill * 0.8);
  assert.equal(fillShare(0.04), 0.04); assert.equal(fillShare(-1), 0);
  assert.ok(fillShare(0.06) > 0.05 && fillShare(0.08) > fillShare(0.06) && fillShare(0.3) > fillShare(0.2));
  assert.equal(closeness(0.25), 1); assert.equal(closeness(1.5), 0);
  const c = { x: 0, y: 0, depth: 2, focus: 2, facing: 1 };
  assert.ok(subjectScore(c) < subjectScore({ ...c, facing: -1 }));
  assert.ok(subjectScore(c) < subjectScore({ ...c, depth: 0.8 }));
  assert.ok(subjectScore({ ...c, speaking: true }) < subjectScore(c));
  assert.equal(chooseSide('left', 1, 1), -1);
  assert.equal(chooseSide(undefined, 0.8, 0), 1);
  assert.equal(chooseSide(undefined, 0, -0.5), -1);
  assert.equal(chooseSide('broad', 0, 0.5), -1);
  assert.equal(chooseSide(undefined, 0, 0, 0, -1), -1, 'holds its side when nothing decides');
  const cfg = { ...SHOT_BASE };
  assert.ok(keyAngle(cfg, 120, 0) > keyAngle(cfg, 20, 0));
  assert.equal(keyAngle(mergeShot(SHOT_BASE, { angle: 40 }), 120, 30), 40);
  const b = balanceFill(0.1, 1, 0.3, false); assert.ok(Math.abs(b.keep - 0.1) < 1e-9 && b.add < 1e-9);
  assert.equal(balanceFill(0.1, 1, 0.3, true).keep, 0.3);
  assert.ok(Math.abs(balanceFill(0.1, 0.2, 0.25, false).add - 0.05) < 1e-9);
});

test('grade trims combine', () => {
  assert.ok(isNeutral(combineTrims(null, undefined)));
  const t = combineTrims({ ev: 1, sat: 0.5 }, -0.5, { contrast: 1.2, warm: 1 });
  assert.equal(t.ev, 0.5); assert.equal(t.sat, 0.5); assert.equal(t.contrast, 1.2); assert.ok(t.gain[0] > t.gain[2]);
  assert.equal(easeTrim(neutralTrim(), t, 0.5).ev, 0.25);
});

function rig(tier = 'high') {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 100);
  camera.position.set(0, 1.6, 1.5); camera.lookAt(0, 1.6, 0); camera.updateMatrixWorld();
  const globals = createGlobals(), R = { scene, camera, q: qualityFor(tier), settings: {}, debug: {}, exposure: 1, steadyExposure: 1 };
  globals.set(G.AMB0, 0.3, 0.3, 0.3, 0.3); globals.set(G.AMB1, 0.2, 0.2, 0.2, 0);
  const lights = createLights(R, globals); scene.add(lights.group);
  const shadows = { intensity: 0, sun: [], dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(), faceShadow: () => 7 };
  const shot = createShotLight(R, globals, { lights, shadows, gi: { vol: null, V: null } });
  const root = new THREE.Group(), head = new THREE.Bone(); head.position.y = 1.55; root.add(head); scene.add(root);
  const a = { id: 'neo', visible: true, data: {} }, figs = new Map([[a, { fig: { root, bones: { head }, height: 1.8 } }]]);
  const g = { gen: 1, cam: { mode: 'shot', s: {}, cuts: 1, look: [0, 1.6, 0], light: null, subject: null }, actor: id => (id === 'neo' || id === a ? a : null) };
  const st = { id: 'lobby', key: 0.1, raw: resolveLook('lobby'), sunShadow: 1, interior: true };
  const step = (o = {}) => { const i = shot.update({ g, figs, focus: 1.5, rdt: 0.016, cut: true, st, env: {}, clock: 0, code: 0, ...o }); lights.update(camera, 0.016, 0, new Map()); return i; };
  return { R, g, a, st, lights, globals, shot, step };
}

test('a staged close-up is lit and gameplay is not', () => {
  const { g, a, lights, globals, step } = rig();
  lights.add({ pos: [3, 2.5, 0.5], intensity: 20, range: 10, name: 'window' });
  const i = step();
  assert.ok(i.on); assert.equal(i.subject, a); assert.equal(i.side, 1, 'keyed from the side of the lamp'); assert.equal(i.source, 'window');
  assert.ok(i.shadow); assert.equal(lights.list.length, 1); assert.equal(lights.active.length, 1);
  assert.equal(globals.get(G.LIGHTS)[0], 2); assert.equal(globals.get(G.SHOT8)[1], 1);
  assert.ok(lights.tex.image.data[(5 * LIGHT_TEX_W + 1) * 4] > 0);
  g.cam.light = false; assert.equal(step().on, false); assert.equal(globals.get(G.SHOT0)[3], 0);
  g.cam.light = null; g.cam.mode = 'follow'; assert.equal(step().on, false);
  assert.equal(rig('min').step().on, false);
});

const betrayalRig = lights => {
  const mk = radius => lights.add({ type: 'spot', pos: [0, -50, 0], target: [0, -51, 0], intensity: 0, range: 5, radius, only: 'chars', volumetric: 0, priority: 8, noDim: true, beam: false });
  const key = mk(0.2), rim = mk(0.12);
  key.position.set(-1.4, 2.2, 0.6); key.target.position.set(0, 1.5, 0); key.intensity = 6; key.decay = 1.5;
  rim.position.set(1, 2.4, -1.2); rim.target.position.set(0, 1.5, 0); rim.intensity = 6; rim.decay = 1.5;
  for (const l of [key, rim]) { l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
  return { key, rim };
};

test('standing requests end with the beat, and older rigs are respected when asked', () => {
  const { g, lights, shot, step: raw } = rig(), step = () => raw({ env: { shotHandover: false } });
  const { key: old } = betrayalRig(lights);
  assert.ok(isLegacyRig(old));
  let i = step(); assert.ok(!i.on && i.legacy);
  shot.set({ key: 1 }); i = step(); assert.ok(i.on); assert.equal(lights.active.length, 0, 'the older rig is silenced');
  g.gen++; i = step(); assert.ok(!i.on); assert.equal(lights.active.length, 2);
  g.shotLight = 'side'; assert.ok(step().on);
  g.gen++; assert.ok(!step().on);
});

test('older rigs hand over and guide the shared one', () => {
  const { g, a, lights, globals, step } = rig();
  lights.add({ pos: [3, 2.5, 0.5], intensity: 20, range: 10, name: 'window' });
  const { key } = betrayalRig(lights);
  assert.equal(legacyKind(key), 'betrayal'); assert.equal(legacyKind(lights.list[0]), null);
  let i = step();
  assert.ok(i.on && !i.legacy); assert.equal(i.taken, 'betrayal'); assert.equal(i.subject, a);
  assert.equal(i.side, -1, 'takes the side the older rig chose'); assert.ok(i.shadow);
  assert.equal(lights.active.length, 1, 'only the room lamp is drawn');
  assert.ok(globals.get(G.SHOT9)[0] > 0); assert.ok(lights.tex.image.data[(5 * LIGHT_TEX_W + 1) * 4 + 3] > 0, 'the key is marked');
  const k0 = i.key; key.intensity = 12; assert.ok(step().key > k0, 'follows its level');
  g.cam.mode = 'follow'; i = step(); assert.ok(i.on && i.strength < 1, 'a share in gameplay'); g.cam.mode = 'shot';
  g.btr = { light: false }; assert.equal(step().on, false); g.btr = {};
  key.intensity = 0; assert.equal(step().on, false, 'shots it leaves dark stay dark');
  assert.equal(relative(1, 1), 1); assert.ok(relative(100, 1) <= 1.5 && relative(0.01, 1) >= 1 / 1.5);
});

test('a roaming older rig hands over only what it lights', () => {
  const { g, a, lights, step } = rig();
  const mk = () => { const l = lights.add({ type: 'spot', pos: [0, -500, 0], target: [0, -501, 0], intensity: 0, range: 6, only: 'chars', volumetric: 0, priority: 4, persist: true }); return l; };
  const key = mk(); mk();
  let i = step(); assert.ok(i.on); assert.equal(i.taken, null);
  g.cam.mode = 'custom'; g.cam.custom = { cine: { a, part: 'eyes', light: { side: -1, ang: 60 } } };
  key.position.set(-1.3, 2.2, 0.8); key.target.position.set(0, 1.6, 0); key.intensity = 4; key.updateMatrixWorld(); key.target.updateMatrixWorld();
  i = step(); assert.equal(i.taken, 'awakening'); assert.equal(i.side, -1); assert.equal(lights.active.length, 0);
  key.only = null; i = step(); assert.ok(!i.on && i.legacy, 'light on the set stays with its owner');
  key.only = 'chars'; g.cam.custom.cine.light = false; assert.equal(step().on, false);
});

test('the first release skin probe learns about shot lighting', async () => {
  installChunks();
  const mod = await import('../../../games/the-matrix/cast/skinlight.js').catch(() => null);
  const h = mod?.skinHook?.(); if (!h) return;
  const vs = h.vpars + h.vmain, out = bridgeProbe(vs);
  if (!/mxShotBegin\(P\)|=\s*mxShotBegin/.test(h.vmain)) assert.ok(out.includes('mxShotBegin(P)'), 'probe adapted');
  assert.equal(bridgeProbe(out), out, 'adapted once');
  const fs = '#define C_PROBE\n' + mod.SKIN_LIGHT;
  assert.equal(bridgeSkin(bridgeSkin(fs)), bridgeSkin(fs));
  assert.equal(bridgeHair('x'), 'x');
});
