// Shot lighting, metering, trims, temporal antialiasing and the light laid into shaders.
//   node --test tests/spaceballs/gfx/light.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const G = new URL('../../../games/spaceballs/js/gfx/', import.meta.url).href;
const load = f => import(G + f);
const THREE = await load('three.js');
const { normShot, mergeShot, saysLight, chooseSide, keyAngle, balanceFill, framing, hue, SHOT_BASE, SHOT_PRESETS, ShotRig } = await load('shotlight.js');
const { meterEv, normMeter, METER, Meter } = await load('meter.js');
const { trimFor, trimmed, mixGrade, normGrade, LOOK_TRIMS, SET_TRIMS } = await load('trims.js');
const { LOOKS, resolveLook } = await load('looks.js');
const { halton, jitter, phasesFor, jumped, shutterFor, TAA } = await load('taa.js');
const { velocityShader, reactive, moved } = await load('velocity.js');
const L = await load('light.js');
const { SEAMS, adopt } = await load('seams.js');
const { GT, GON } = await load('tuning.js');
const { Post, pass } = await load('post.js');
const { QUALITY } = await load('renderer.js');

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);

test('every form of a light description is understood', () => {
  assert.equal(normShot(undefined), null); assert.equal(normShot(null), null); assert.equal(normShot('nonsense'), null);
  assert.deepEqual(normShot(false), { off: true }); assert.deepEqual(normShot(true), {}); assert.deepEqual(normShot(0.5), { gain: 0.5 });
  assert.deepEqual(normShot('side'), { preset: 'side' });
  assert.deepEqual(normShot({ angle: 30 }).range, [30, 30]);
  assert.equal(normShot({ shadow: false }).shadow, 0); assert.equal(normShot({ flicker: true }).flicker, 1);
  for (const p of 'auto three side back front top under soft hard low silhouette natural fire moon off'.split(' ')) assert.ok(SHOT_PRESETS[p], p);
});

test('later layers win and a grade alone leaves the light be', () => {
  const c = mergeShot(SHOT_BASE, 'soft', { key: 2 }, { preset: 'hard', key: 1.5 });
  assert.equal(c.key, 1.5); assert.equal(c.soft, SHOT_PRESETS.hard.soft);
  assert.equal(mergeShot(SHOT_BASE, false).off, true);
  assert.equal(mergeShot(SHOT_BASE, false, { grade: 1 }).off, true);
  assert.equal(mergeShot(SHOT_BASE, false, true).off, false);
  assert.equal(mergeShot(SHOT_BASE, 'off').off, true);
  assert.ok(!saysLight({ grade: { ev: 1 } })); assert.ok(saysLight(true)); assert.ok(saysLight({ ev: -1 }));
});

test('the rig fades with framing and picks a side', () => {
  assert.equal(framing(1), 1); assert.equal(framing(10), 0); assert.ok(framing(2.5) > 0 && framing(2.5) < 1);
  assert.equal(chooseSide('left', 1, 1), -1); assert.equal(chooseSide(1, -1, -1), 1);
  assert.equal(chooseSide(undefined, -0.8, 0), -1); assert.equal(chooseSide(undefined, 0, 0.5), 1);
  assert.equal(chooseSide('broad', 0, 0.5), -1); assert.equal(chooseSide(undefined, 0, 0, 0, -1), -1);
});

test('the key stays within its range and on the visible side of the face', () => {
  for (const src of [null, 0, 60, 170]) for (const turn of [0, 20, 50]) {
    const a = keyAngle(SHOT_BASE, src, turn);
    assert.ok(a >= SHOT_BASE.range[0] && a <= SHOT_BASE.range[1]);
  }
  assert.ok(keyAngle(SHOT_BASE, 170, -30) <= 40);
  assert.equal(keyAngle({ ...SHOT_BASE, ...normShot({ angle: 100 }) }, 10, 0), 100);
});

test('fill lands on the wanted level', () => {
  const a = balanceFill(0.5, 1, 0.3, false); near(a.keep * 1 + a.add, 0.5);
  const b = balanceFill(0.2, 4, 0.3, false); near(b.keep * 4 + b.add, 0.2); assert.equal(b.add, 0);
  assert.equal(balanceFill(0.2, 4, 0.5, true).keep, 0.5);
  const c = hue(new THREE.Color(1, 0, 0), new THREE.Color()); near(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, 1, 1e-4);
});

function stage() {
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100); cam.position.set(0, 1.6, 2); cam.lookAt(0, 1.6, 0); cam.updateMatrixWorld();
  const a = { id: 'a', isActor: true, visible: true, x: 0, y: 0, z: 0, h: 1.8, yaw: 0, eye: { x: 0, y: 1.6, z: 0 }, st: {}, fx: {}, o: {} };
  const g = { actors: new Map([['a', a]]), cam: { s: {} }, thing: id => g.actors.get(id) };
  const R = { cam, view: { g, body: () => null, opts: {} }, shot: { subject: a, cine: true }, sun: new THREE.DirectionalLight(0xffffff, 1), sunDir: new THREE.Vector3(0, 1, 0), inside: true, time: 0, exposure: 1,
    sources: () => [{ pos: new THREE.Vector3(3, 2.5, 1), color: new THREE.Color(1, 0.7, 0.4), i: 10, range: 10, name: 'desk' }],
    ambientAt: () => ({ c: new THREE.Color(0.5, 0.5, 0.5), l: 0.5 }), rigMisc() {}, shotBase: SHOT_BASE };
  return { R, a, g, rig: new ShotRig(R) };
}

test('the rig keys from the side of the nearest lamp and eases the same at any frame rate', () => {
  const run = fps => {
    const { R, rig } = stage();
    rig.update(1 / fps);
    assert.ok(rig.info.on); assert.equal(rig.info.side, 1); assert.equal(rig.info.source, 'desk'); assert.equal(SEAMS.shot.subject.id, 'a');
    R.shot.light = { strength: 0.2 };
    for (let i = 0; i < fps / 2; i++) rig.update(1 / fps);
    return rig.info.strength;
  };
  const k = [30, 60, 144].map(run); near(k[0], k[1], 1e-6); near(k[0], k[2], 1e-6); assert.ok(k[0] < 0.3);
});

test('cuts are instant; gameplay and holograms are left alone', () => {
  const { R, a, g, rig } = stage();
  rig.update(0.016); R.shot.light = false; R.cut = true; rig.update(0.016); assert.ok(!rig.info.on); assert.equal(L.slot(L.SL.shot)[0], 0);
  R.shot.light = undefined; R.shot.cine = false; rig.update(0.016); assert.ok(!rig.info.on);
  R.shot.cine = true; a.fx.holo = 1; rig.update(0.016); assert.ok(!rig.info.on);
  a.fx.holo = 0; g.shotLight = 'side'; rig.update(0.016); assert.equal(rig.info.preset, 'side');
  rig.clear(); rig.update(0.016); assert.equal(rig.info.preset, 'auto');
});

test('metering stays in range and holds through flashes', () => {
  assert.equal(meterEv(METER.key, 1), 0); assert.equal(meterEv(100, 1), METER.range[0]); assert.equal(meterEv(0, 1), METER.range[1]);
  assert.equal(normMeter(false), null); assert.equal(normMeter(0.2).key, 0.2); assert.equal(normMeter({ adapt: 1 }).key, METER.key);
  let n = 0; const m = new Meter({ draw() { n++; } }, pass);
  m.run(null, 1, METER, 0.016, { flash: true }); assert.equal(n, 2, 'the first reading is always taken');
  m.run(null, 1, METER, 0.016, { flash: true }); m.run(null, 1, METER, GT.meterHoldS * 0.9); assert.equal(n, 2);
  m.run(null, 1, METER, GT.meterHoldS * 0.2); assert.equal(n, 4);
  m.run(null, 1, METER, 0); assert.equal(n, 4, 'a held frame keeps its exposure');
  m.dispose();
});

test('trims fit looks and sets, and step aside for fresh ones', () => {
  for (const id of Object.keys(LOOK_TRIMS)) assert.ok(LOOKS[id], id);
  for (const id of Object.keys(LOOKS)) {
    const l = resolveLook(id), o = trimmed(l, trimFor(l, 'somewhere', ''));
    for (const [k, v] of Object.entries(o)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${id}.${k}`);
  }
  const l = resolveLook({ base: 'bridge', exp: 1.45 });
  assert.equal(trimmed(l, trimFor(l, 'vault', '', {}, {})).exp, SET_TRIMS.vault.look.exp);
  assert.equal(trimmed(l, trimFor(l, 'vault', '', { fresh: true })).exp, 1.45);
  assert.deepEqual(trimFor(resolveLook('canal'), 'space', ''), {});
  const f = trimmed(l, trimFor(l, 'vault', '', {}, { 'vault|bridge': [0.5, 1.1, 0.9, 0.8, 0.02] }));
  assert.equal(f.expK, 0.5); assert.deepEqual(f.gainC, [1.1, 1, 0.9]); near(f.sat, l.sat * LOOK_TRIMS.bridge.k.sat * 0.8); near(f.toe, LOOK_TRIMS.bridge.look.toe + 0.02);
  assert.equal(trimFor(l, 'x', '', { meter: false }).meter, false);
});

test('grade trims combine', () => {
  assert.deepEqual(normGrade(1), { ev: 1 });
  const m = mixGrade([1, { ev: 1, sat: 0.5, black: 0.05 }, null, { sat: 0.5, contrast: 1.2 }]);
  near(m.gain[0], 4); near(m.sat, 0.25); near(m.contrast, 1.2); near(m.black, 0.05);
  const w = mixGrade([{ warm: 1 }]); assert.ok(w.gain[0] > 1 && w.gain[2] < 1);
});

test('jitter covers the pixel evenly', () => {
  assert.equal(halton(1, 2), 0.5); assert.equal(halton(3, 2), 0.75);
  let x = 0, y = 0;
  for (let i = 0; i < 16; i++) { const j = jitter(i, 16); assert.ok(Math.abs(j[0]) <= 0.5 && Math.abs(j[1]) <= 0.5); x += j[0]; y += j[1]; }
  assert.ok(Math.abs(x / 16) < 0.06 && Math.abs(y / 16) < 0.06);
  assert.equal(phasesFor(1), 8); assert.equal(phasesFor(1.5), 18); assert.equal(phasesFor(4), 32);
});

test('history drops on cuts and jumps; blur follows the motion setting', () => {
  const A = new THREE.Matrix4(), B = new THREE.Matrix4().makeTranslation(GT.taaJumpM * 0.9, 0, 0), C = new THREE.Matrix4().makeTranslation(GT.taaJumpM * 1.1, 0, 0);
  assert.ok(!jumped(A, B, 1, 1)); assert.ok(jumped(A, C, 1, 1)); assert.ok(!jumped(A, C, 1, 1, 10)); assert.ok(jumped(A, new THREE.Matrix4().makeRotationY(2), 1, 1));
  assert.equal(shutterFor(1 / 60, 0), 0); assert.equal(shutterFor(0, 1), 0); near(shutterFor(1 / 30) / 30, shutterFor(1 / 60) / 60);
  const P = new Post({}, QUALITY.high); P.setSize(64, 36, 96, 54); P.draw = () => {};
  const T = P.taa, cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld();
  assert.ok(T.up); assert.ok(T.begin(cam, false));
  const e = cam.projectionMatrix.elements.slice(); T.apply(cam); assert.notDeepEqual(cam.projectionMatrix.elements, e); T.restore(cam); assert.deepEqual(cam.projectionMatrix.elements, e);
  T.run(cam, 1, 0.5); assert.ok(!T.begin(cam, false)); T.run(cam, 1, 0.5); assert.equal(T.age, 2);
  assert.ok(T.begin(cam, true));
  P.dispose();
  assert.ok(!new Post({}, QUALITY.low).taa && !new Post({}, QUALITY.min).taa);
});

test('motion vectors and reactive effects', () => {
  const s = velocityShader(THREE.ShaderLib.physical.vertexShader, undefined, { prev: 'transformed.x -= 1.;' });
  assert.match(s.vs, /sbRest/); assert.match(s.vs, /SB_OLD_POS/); assert.match(s.fs, /sbInner/);
  assert.equal(velocityShader('void main(){}'), null);
  assert.ok(moved([0, 1], [0, 2], 1e-5, 2)); assert.ok(!moved([0, 1], [0, 1], 1e-5, 2));
  const scene = new THREE.Scene(), fx = new THREE.Group(), set = new THREE.Group(); fx.userData.reactiveRoot = true; scene.add(fx, set);
  const mk = (p, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false })) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); p.add(o); return o; };
  const a = mk(fx), b = mk(set), c = mk(fx, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }));
  assert.equal(reactive(a.material, a), 1); assert.equal(reactive(b.material, b), 0); assert.equal(reactive(c.material, c), 0);
  b.userData.reactive = 0.5; assert.equal(reactive(b.material, b), 0.5); a.material.userData.reactive = false; assert.equal(reactive(a.material, a), 0);
});

test('adopted materials receive the light, and harmless stand-ins when it is off', () => {
  const build = (fam, ud = {}) => {
    const m = new THREE.MeshStandardMaterial(); Object.assign(m.userData, ud);
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform vec3 uFill;'); };
    adopt(m, fam);
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    m.onBeforeCompile(sh, {}); return { m, sh, f: sh.fragmentShader };
  };
  L.install({ on: true, shadow: 1, taps: 8 });
  const b = build('body');
  assert.match(b.f, /sbBegin\(-vViewPosition/); assert.match(b.f, /sbShadowAt\(sbW/); assert.match(b.f, /#define uFill/); assert.ok(b.sh.uniforms.sbU);
  assert.doesNotMatch(b.f, /undefined|NaN/);
  const s = build('gfx'); assert.match(s.f, /sbBegin\(-vViewPosition/); assert.doesNotMatch(s.f, /sbShadowAt/);
  const o = build('body', { sbOwnFill: true }); assert.doesNotMatch(o.f, /#define uFill/); assert.notEqual(o.m.customProgramCacheKey(), b.m.customProgramCacheKey());
  assert.doesNotMatch(build('body', { sbLight: false }).f, /SB_LIGHT/);
  const scene = new THREE.Scene(); L.gate(scene); L.put(L.SL.shot, 1);
  assert.equal(L.LU.sbU.value[L.SL.shot * 4], 0); scene.onBeforeRender(); assert.equal(L.LU.sbU.value[L.SL.shot * 4], 1); scene.onAfterRender(); assert.equal(L.LU.sbU.value[L.SL.shot * 4], 0);
  const root = new THREE.Group(), plain = new THREE.MeshStandardMaterial(); root.add(new THREE.Mesh(new THREE.BufferGeometry(), plain)); L.adoptTree(root); assert.equal(plain.userData.family, 'other');
  L.install({ on: false });
  const off = build('body'); assert.match(off.f, /float sbGi = 0\./); assert.ok(!off.sh.uniforms.sbU);
  SEAMS.light = null; SEAMS.lightKey = '';
  for (const k in GON) assert.equal(typeof GON[k], 'boolean');
});
