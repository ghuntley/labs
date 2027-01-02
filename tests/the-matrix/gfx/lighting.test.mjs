// Unit tests for photographed environments, contact shadows, haze and depth of field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { LOOK_DEFS, resolveLook } from '../../../games/the-matrix/gfx/looks.js';
import { HDRIS, HDRI_IDS, SKY_HDRI, chooseHdri, gridOf, fitSky, fitTint, alignRot, uOf, ambientShape, meterOf, panorama, BANDS } from '../../../games/the-matrix/gfx/hdri.js';
import { pickKeys, lampAt, castsContact, groundShare, findProps, createContact } from '../../../games/the-matrix/gfx/contact.js';
import { Voxels, lightVoxels, envSH, lendShape } from '../../../games/the-matrix/gfx/gi.js';
import { SKIES, createSky } from '../../../games/the-matrix/gfx/sky.js';
import { buildState, mixState, lumC } from '../../../games/the-matrix/gfx/lookstate.js';
import { liftHaze, lampHazeGain } from '../../../games/the-matrix/gfx/exposure.js';
import { lensBlur } from '../../../games/the-matrix/gfx/frame.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';

const GAME = new URL('../../../games/the-matrix/', import.meta.url);
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const pick = (id, env = {}, over = {}) => { const l = resolveLook(id, env, over); return chooseHdri(l, LOOK_DEFS[l.id]); };

test('every panorama ships with its file and credit', () => {
  const credits = readFileSync(new URL('assets/gfx/CREDITS.md', GAME), 'utf8');
  for (const id of Object.keys(HDRIS)) {
    assert.ok(existsSync(new URL(`assets/gfx/hdri/${id}.webp`, GAME)), id);
    assert.ok(credits.includes(`| ${id} |`), `${id} credited`);
    assert.ok(gridOf(id).every(v => Number.isFinite(v) && v >= 0));
    if (HDRIS[id].kind === 'sky') assert.equal(HDRIS[id].bands.length, BANDS * 3);
    if (HDRIS[id].city) assert.ok(HDRIS[HDRIS[id].city]);
  }
  for (const [sky, id] of Object.entries(SKY_HDRI)) { assert.ok(SKIES[sky], sky); assert.equal(HDRIS[id].kind, 'sky'); }
  for (const id of ['overcast', 'haze', 'night', 'rain', 'storm', 'dusk']) assert.ok(HDRI_IDS.includes(id));
});

test('looks choose a fitting panorama and env.hdri overrides it', () => {
  for (const id of Object.keys(LOOK_DEFS)) {
    const c = pick(id);
    if (id === 'code') { assert.equal(c, null); continue; }
    assert.ok(c, id);
    if (LOOK_DEFS[id].interior) assert.equal(c.kind, 'room', id); else if (id !== 'construct') assert.equal(c.kind, 'sky', id);
  }
  assert.equal(pick('matrix-day', { sky: 'dusk' }).id, 'dusk');
  assert.equal(pick('matrix-day', { sky: 'none' }), null);
  const plain = pick('pod', { sky: '#102030' });
  assert.deepEqual([plain.id, plain.background], ['storm', 0], 'a plain colour keeps its look and gains light');
  assert.equal(pick('pod', { interior: true }).kind, 'room');
  assert.equal(pick('matrix-day', { hdri: false }), null);
  assert.equal(pick('matrix-day', { hdri: 'nope' }), null);
  const c = pick('matrix-day', { hdri: { id: 'storm', rot: 1, intensity: 0.5, background: false } });
  assert.deepEqual([c.id, c.rot, c.intensity, c.background, c.chosen], ['storm', 1, 0.5, 0, true]);
  const d = pick('matrix-day', { hdri: { intensity: 2 } });
  assert.deepEqual([d.id, d.intensity, d.chosen], ['overcast', 2, false]);
  assert.equal(pick('lobby', { hdri: 'lobby' }, { hdri: { rot: 2 } }).rot, 2);
  assert.equal(pick('lobby').sky, 'overcast', 'windows look out on a sky');
  assert.equal(pick('lobby', { hdri: { id: 'warm', background: true } }).sky, 'warm');
  assert.equal(pick('construct', { hdri: 'night' }).id, 'studio');
  assert.equal(pick('code', { hdri: 'night' }), null);
});

test('a fitted sky keeps the level and hue of the look', () => {
  const ref = (x, y, z, o) => { const k = 0.5 + y * 0.5; o[0] = 0.4 * k; o[1] = 0.6 * k; o[2] = 0.5 * k; return o; };
  for (const id of HDRI_IDS.filter(i => HDRIS[i].kind === 'sky')) {
    const f = fitSky(id, ref, { match: 1 }), a = [0, 0, 0], b = [0, 0, 0], o = [0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      const y = (i + 0.5) / 2000, az = i * 2.39996, c = Math.sqrt(1 - y * y);
      f.at(Math.sin(az) * c, y, Math.cos(az) * c, o); for (let k = 0; k < 3; k++) a[k] += o[k];
      ref(0, y, 0, o); for (let k = 0; k < 3; k++) b[k] += o[k];
    }
    assert.ok(Math.abs(lum(a) / lum(b) - 1) < 0.12, `${id} level ${lum(a) / lum(b)}`);
    assert.ok(Math.abs(a[0] / a[1] - b[0] / b[1]) < 0.08, `${id} hue`);
  }
  const t = fitTint('warm', [0.2, 0.2, 0.2], 1), m = HDRIS.warm.avg.map((v, i) => v * t[i]);
  assert.ok(Math.abs(m[0] - 0.2) < 1e-6 && Math.abs(m[2] - 0.2) < 1e-6);
  assert.ok(meterOf(panorama('office')) > 0.1);
});

test('skies turn toward the sun and ambient shaping keeps its mean', () => {
  const sun = new THREE.Vector3(0.6, 0.5, -0.4).normalize(), rot = alignRot('haze', sun);
  assert.ok(Math.abs(uOf(sun.x, sun.z, rot) - HDRIS.haze.sun[0]) < 1e-6);
  for (const id of HDRI_IDS) {
    const s = ambientShape(id, 0.3, 1, HDRIS[id].kind === 'sky');
    for (let k = 0; k < 12; k += 4) { assert.equal(s[k + 3], 1); assert.ok(Math.hypot(s[k], s[k + 1], s[k + 2]) < 0.9, id); }
  }
});

test('sky light bounces off open surfaces and lent direction keeps the level', () => {
  const V = new Voxels([-4, -1, -4], [4, 4, 4], 0.5), grey = [0.5, 0.5, 0.5, 0, 0, 0];
  V.tri(-4, 0, -4, -4, 0, 4, 4, 0, 4, grey); V.tri(-4, 0, -4, 4, 0, 4, 4, 0, -4, grey); V.finish();
  lightVoxels(V, [], null, envSH((x, y, z, o) => { o[0] = o[1] = o[2] = 1; return o; }), 1);
  let sum = 0; for (const v of V.rad) sum += v;
  assert.ok(sum > 1);
  const sh = new Float32Array(12).fill(0); sh[0] = sh[4] = sh[8] = 2;
  lendShape(sh, ambientShape('lobby'), 0.5);
  assert.equal(sh[0], 2); assert.ok(Math.abs(sh[1]) + Math.abs(sh[3]) > 0);
});

const lamp = (x, e, o = {}, s = {}) => ({ x, y: 3, z: 0, r: 10, c: [e, e, e], flags: 0, dx: 0, dy: -1, dz: 0, co: -2, ci: -1, rad: 0.1, decay: 2, l: { kind: 'point', priority: 1, desc: {}, userData: {}, ...s }, ...o });

test('contact shadows go to the lamps that matter', () => {
  const near = lamp(1, 20), far = lamp(6, 20), weak = lamp(0, 1);
  assert.ok(lampAt(near, 0, 0, 0) > lampAt(far, 0, 0, 0));
  assert.equal(lampAt(lamp(50, 20), 0, 0, 0), 0);
  assert.deepEqual(pickKeys([weak, far, near], [[0, 0, 0]], 2), [near, far]);
  assert.equal(castsContact(lamp(0, 5, { flags: 4 })), false, 'lamps for characters only');
  assert.equal(castsContact(lamp(0, 5, { flags: 2, l: undefined })), false, 'flashes');
  assert.equal(castsContact(lamp(0, 5, { rad: 3 })), false, 'broad fills');
  assert.equal(castsContact(lamp(0, 5, {}, { desc: { contact: false } })), false);
  const fav = lamp(0, 1, {}, { desc: { contact: true } });
  assert.equal(pickKeys([weak, fav], [[0, 0, 0]], 1)[0], fav);
  assert.equal(groundShare(0), 1); assert.ok(groundShare(1) < 0.5 && groundShare(1) > 0);
});

test('bodies and props are gathered for grounding', () => {
  const scene = new THREE.Scene(), root = new THREE.Group(); scene.add(root);
  const mat = new THREE.MeshStandardMaterial();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); crate.position.set(1, 0.5, 0);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 5, 0.3), mat); wall.position.set(0, 2.5, -5);
  root.add(crate, wall); scene.updateMatrixWorld(true);
  assert.deepEqual(findProps(root).map(p => p.o), [crate]);
  const fig = { root: new THREE.Group(), height: 1.8, fx: {} }; scene.add(fig.root); scene.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 100); camera.position.set(0, 1.6, 5); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  const R = { scene, q: qualityFor('medium'), debug: {} };
  const shadows = { intensity: 0, color: new THREE.Color(), dir: new THREE.Vector3(0, 1, 0), sun: [], spots: [] };
  const C = createContact(R, { lights: { active: [lamp(0, 20)] }, shadows, gi: { vol: null }, figures: null });
  C.prepare(root);
  const f = { figs: new Map([[{}, { fig }]]), camera, st: { ambSky: new THREE.Color(0.2, 0.2, 0.2), ambFill: 0.3, gi: 1, sunShadow: 1, sunSoft: 1, interior: true }, focus: 5, rdt: 0.016, cut: true, strength: 1, ground: 1 };
  C.update(f);
  assert.ok(C.on); assert.deepEqual(C.info, { keys: 1, bodies: 2, sun: false });
  fig.fx.dissolve = 1; C.update(f); assert.equal(C.info.bodies, 1);
  C.update({ ...f, strength: 0, ground: 0 }); assert.equal(C.on, false);
  R.q = qualityFor('min'); C.update(f); assert.equal(C.on, false);
});

const sky = createSky({});
const state = (id, env = {}) => buildState(resolveLook(id, env), sky, env);

test('every look carries occlusion, bounce, rim, fog and bloom', () => {
  for (const id of Object.keys(LOOK_DEFS)) {
    if (id === 'code') continue;
    const s = state(id);
    assert.ok(s.ao > 0 && s.fogD > 0 && s.dof > 0 && lumC(s.fillRim) > 0, id);
    if (id === 'construct') continue;
    assert.ok(s.gi > 0 && s.bloom > 0, id);
    if (s.interior && id !== 'interrogation') assert.ok(s.volD > 0, `${id} volumetrics`);
  }
});

test('thin haze is lifted and what authors switched off stays off', () => {
  let prev = 0;
  for (let d = 0; d < 0.1; d += 0.0005) { const v = liftHaze(d, 2, 0.008); assert.ok(v >= prev && v >= d); prev = v; }
  assert.equal(liftHaze(0, 2, 0.008), 0);
  assert.ok(lampHazeGain(0.004) > 3 && lampHazeGain(0.01) > 1.5 && lampHazeGain(0.01) < 3);
  assert.equal(lampHazeGain(0.02), 1); assert.equal(lampHazeGain(0), 1);
  assert.ok(liftHaze(0.004, 1, 0.008) > 0.006 && liftHaze(0.05, 1, 0.008) < 0.052);
  assert.equal(state('lobby', { fog: false }).fogD, 0);
  assert.equal(state('lobby', { fog: { density: 0.004, exact: true } }).fogD, 0.004);
  assert.equal(state('matrix-day', { fog: 0.002 }).fogD, 0.002, 'outdoors is untouched');
  assert.equal(state('real-world', { fog: 0.005, vol: { density: 0.004, dist: 160 } }).fogD, 0.005, 'nor caverns');
  assert.equal(state('lobby').fogGlow > 0, true);
  assert.equal(state('lobby', { fog: { color: '#203040', density: 0.004 } }).fogGlow, 0, 'an authored colour keeps its level');
  assert.equal(state('lobby', { vol: false }).volD, 0);
  assert.equal(lumC(state('lobby', { fill: false }).fillRim), 0);
  assert.equal(state('lobby', { ao: 0 }).contact, 0);
  assert.equal(state('lobby', { ao: 0, contact: 1 }).contact, 1);
  assert.equal(state('lobby', { contactShadows: false }).grounding, 0);
});

test('blending looks remembers both panoramas', () => {
  const a = state('matrix-day'), b = state('matrix-night');
  a.hdri = { id: 'overcast' }; b.hdri = { id: 'night' };
  const m = mixState(a, b, 0.25);
  assert.equal(m.hdri, a.hdri); assert.deepEqual(m.hdriBlend, { from: a, to: b, t: 0.25 });
  assert.equal(mixState(a, b, 1).hdriBlend, undefined);
});

test('depth of field follows the lens, and gameplay only softens the distance', () => {
  const o = { aperture: 0.6, focus: 1.2, play: 0, inside: true, tanY: Math.tan((30 * Math.PI) / 360), h: 1080, T: TUNE };
  const near = lensBlur(o);
  assert.ok(near && near.far === 0 && near.scale > 1);
  assert.ok(lensBlur({ ...o, h: 540 }).scale < near.scale);
  assert.equal(lensBlur({ ...o, focus: 40 }), null, 'a distant subject needs none');
  assert.equal(lensBlur({ ...o, aperture: 0 }), null);
  const play = lensBlur({ ...o, aperture: 0, focus: 3.5, play: 1 });
  assert.ok(play.far > 0 && play.focus >= 3.5 + TUNE.playDofStartInsideM);
  assert.ok(play.max < near.max / 2, 'faint beside a cinematic shot');
  assert.ok(lensBlur({ ...o, aperture: 0, focus: 3.5, play: 1, inside: false }).focus > play.focus);
});

test('cost of the new effects scales with the tier and on phones', () => {
  const low = qualityFor('low'), med = qualityFor('medium'), high = qualityFor('high'), phone = qualityFor('medium', undefined, { mobile: true });
  assert.ok(low.ao > 0 && low.dof > 0 && low.contact > 0 && low.aoDiv > 2);
  assert.ok(low.contact < med.contact && med.contact < high.contact && phone.contact < med.contact);
  assert.ok(phone.hdri < med.hdri && !phone.playDof && !low.playDof && med.playDof > 0);
  assert.equal(qualityFor('min').hdri, 0);
});

test('the anchors cast/skinlight.js reads stay in place', async () => {
  const { installChunks } = await import('../../../games/the-matrix/gfx/shaders.js');
  installChunks();
  const C = THREE.ShaderChunk, P = C.lights_pars_begin;
  assert.ok(C.lights_fragment_maps.includes('if (mxChar) {\n      // camera-relative key and rim'));
  for (const n of ['KEY0', 'KEY1', 'RIM', 'GI0', 'GI1', 'GI3', 'AMB0', 'AMB1', 'SUN', 'SUNC', 'LIGHTS']) assert.ok(P.includes(`#define MX_${n} `), n);
  const at = s => P.indexOf(s);
  assert.ok(at('#ifndef MX_COMMON') >= 0 && at('#ifndef MX_COMMON') < at('uniform highp sampler2D mxLights;') && at('uniform highp sampler2D mxLights;') < at('float mxSunVis'));
  assert.ok(at('uniform highp sampler2DShadow mxShadow;') >= 0 && at('uniform highp sampler2DShadow mxShadow;') < P.indexOf('float mxPcf(', at('uniform highp sampler2DShadow mxShadow;')));
});
