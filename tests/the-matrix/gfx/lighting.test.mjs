// Unit tests for photographed environments and contact shadows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { LOOK_DEFS, resolveLook } from '../../../games/the-matrix/gfx/looks.js';
import { HDRIS, HDRI_IDS, SKY_HDRI, chooseHdri, gridOf, fitSky, fitTint, alignRot, uOf, ambientShape, meterOf, panorama, BANDS } from '../../../games/the-matrix/gfx/hdri.js';
import { pickKeys, lampAt, castsContact, groundShare, findProps, createContact } from '../../../games/the-matrix/gfx/contact.js';
import { Voxels, lightVoxels, envSH, lendShape } from '../../../games/the-matrix/gfx/gi.js';
import { SKIES } from '../../../games/the-matrix/gfx/sky.js';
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
  assert.equal(pick('matrix-day', { sky: '#102030' }), null);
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
