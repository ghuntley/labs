// Composed coverage, the armoury layout and the tiered models of the rescue act.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { project } from '../../../games/the-matrix/core/layout.js';
import * as FR from '../../../games/the-matrix/acts/rescue/framing.js';
import * as C from '../../../games/the-matrix/acts/rescue/common.js';
import * as CV from '../../../games/the-matrix/acts/rescue/coverage.js';
import * as A from '../../../games/the-matrix/acts/rescue/armoury.js';
import * as K from '../../../games/the-matrix/acts/rescue/view/kit.js';
import { KINDS, needle } from '../../../games/the-matrix/acts/rescue/view/pairs.js';
import { Poser } from '../../../games/the-matrix/acts/rescue/view/pose.js';
import { OVER, INJECT } from '../../../games/the-matrix/acts/rescue/pairs.js';
import { fakeFig } from '../anim/harness.mjs';

const { THREE } = K;
async function rig(aspect = 16 / 9, set = 'gov-roof') {
  const g = new Game(makeEnv(), { headless: true, quiet: true, aspect });
  const lines = { 'x.1': { id: 'x.1', who: 'neo', to: 'trinity', text: 'One.' }, 'x.2': { id: 'x.2', who: 'trinity', to: 'neo', text: 'Two.' } };
  await g.start({ id: 'rig', lines, beats: [{ id: 'b', set, async run(g) { FR.install(g, C.headOf); g.cutscene(true); await g.until(() => false); } }] });
  const run = async sec => { for (let i = 0; i < Math.round(sec * 30); i++) { g.step(1 / 30); await flush(); } };
  await run(0.1);
  const a = g.spawn('neo', 'neo', [0, 0, 0, 0]), b = g.spawn('trinity', 'trinity', [0, 0, 1.6, Math.PI]);
  const W = 1000 * aspect, H = 1000;
  const at = p => { const [x, y, z] = project(g, p, W, H); return [x / W * 2 - 1, 1 - y / H * 2, z]; };
  return { g, a, b, at, run };
}

test('a single puts the eyes where asked and holds the size asked for', async () => {
  const { g, a, at } = await rig();
  for (const kind of ['ecu', 'cu', 'mcu', 'ms']) {
    CV.single(g, a, kind, { x: 0.3, y: 0.2, k: 0 });
    const e = CV.eyesOf(a), [x, y, z] = at(e), pic = 1 - 2 * CV.BAR;
    assert.ok(Math.abs(x - 0.3) < 0.02 && Math.abs(y - 0.2 * pic) < 0.02, `${kind}: ${x}, ${y}`);
    const held = 2 * z * Math.tan(g.cam.fov * Math.PI / 360) * pic;
    assert.ok(Math.abs(held - CV.SIZES[kind][0]) < 0.03, `${kind} holds ${held}`);
    assert.equal(g.cam.subject, a);
  }
  assert.ok(g.cam.fov <= 24, 'long lenses');
});

test('close-ups stay centred and safe on a portrait screen', async () => {
  const { g, a, b, at } = await rig(390 / 844);
  CV.single(g, a, 'cu', { over: b });
  assert.ok(Math.abs(at(CV.eyesOf(a))[0]) < 0.2);
  CV.two(g, a, b);
  assert.ok(Math.abs(at(CV.eyesOf(a))[0]) < 0.3);
});

test('over the shoulder, the near head sits on the opposite edge', async () => {
  const { g, a, b, at } = await rig();
  for (const s of [1, -1]) {
    CV.single(g, a, 'mcu', { over: b, side: s, k: 0 });
    const [x] = at(CV.eyesOf(a)), [ox, , oz] = at(CV.eyesOf(b));
    assert.ok(x * s > 0.2 && ox * s < -0.6 && oz > 0.5, `${s}: ${x} ${ox}`);
  }
});

test('a two-shot holds both people', async () => {
  const { g, a, b, at } = await rig();
  CV.two(g, a, b);
  for (const p of [a, b]) { const [x, y] = at(CV.eyesOf(p)); assert.ok(Math.abs(x) < 0.9 && Math.abs(y) < 0.8); }
  assert.equal(g.cam.light.with, b);
});

test('conversation coverage keeps to one side of the line', async () => {
  const { g, run } = await rig();
  const sides = [];
  let done = false;
  CV.converse(g, ['x.1', () => sides.push(Math.sign(g.cam.pos[0])), 'x.2', () => sides.push(Math.sign(g.cam.pos[0]))], { kinds: ['cu'], axis: [1, 0, 0] }).then(() => { done = true; });
  for (let i = 0; i < 20 && !done; i++) await run(0.5);
  assert.deepEqual(sides, [1, 1]);
});

test('shot light passes through every camera helper', async () => {
  const { g, a } = await rig();
  C.cam(g, [0, 1, 3], [0, 1, 0], { light: 'noir', focus: a }); assert.equal(g.cam.light, 'noir'); assert.equal(g.cam.subject, a);
  C.push(g, [0, 1, 3], [0, 1, 0], { light: false }); assert.equal(g.cam.light, false);
  C.ride(g, () => ({ pos: [0, 1, 3], look: [0, 1, 0] }), { light: { key: 2 }, subject: a }); assert.equal(g.cam.light.key, 2); assert.equal(g.cam.subject, a);
  CV.single(g, a, 'cu'); assert.equal(g.cam.light, null);
  CV.lightFor(g, { key: 1 }); assert.equal(g.shotLight.wide, false);
});

const glb = f => { const b = readFileSync(new URL(`../../../games/the-matrix/assets/rescue/${f}.glb`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const tris = (J, n) => J.meshes[J.nodes.find(o => o.name === n).mesh].primitives.reduce((t, p) => t + J.accessors[p.indices].count / 3, 0);

test('armoury bays are packed, deterministic and built from modelled guns', () => {
  const J = glb('racks'), names = new Set(J.nodes.map(n => n.name));
  for (const n of ['frame', 'shelf', 'board', ...Object.keys(A.GUNS)]) assert.ok(names.has(n), n);
  for (const b of A.bays(1, -10, 10)) {
    const L = A.fill(b.kind, b.seed);
    assert.deepEqual(L, A.fill(b.kind, b.seed));
    assert.ok(L.filter(i => !i.back).length >= 20, `bay ${b.kind} holds ${L.length}`);
    for (const i of L) assert.ok(A.GUNS[i.gun] && Math.abs(i.x) < A.BAY.w / 2 && i.y >= 0 && i.y <= A.BAY.h);
  }
  assert.ok(A.BAY.x - A.BAY.d / 2 > 2.1, 'clear of the aisle');
});

test('richer twins replace their parts on desktop only and cost more than the coarse ones', async () => {
  for (const f of ['office', 'wreck', 'racks']) {
    const J = glb(f);
    for (const n of J.nodes.filter(n => n.extras?.hi)) assert.ok(tris(J, n.name) > tris(J, n.name.slice(0, -3)), `${f}/${n.name}`);
  }
  const office = glb('office'), coarse = office.nodes.filter(n => n.mesh !== undefined && !n.extras?.hi).reduce((t, n) => t + tris(office, n.name), 0);
  assert.ok(coarse < 50000, `phones draw ${coarse} triangles of office`);
  const R = q => ({ q, stashSet() {}, material: () => new THREE.MeshStandardMaterial(), assets: {
    texture: async () => new THREE.Texture(),
    gltf: async () => { const scene = new THREE.Group(); for (const [n, hi] of [['p', 0], ['p_hi', 3]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'pal_metal' })); m.name = n; if (hi) m.userData.hi = hi; scene.add(m); } return { scene, asset: {} }; },
  } });
  assert.ok((await K.load(R({ detail: 3 }), 'twin')).parts.p.userData.hi);
  assert.ok(!(await K.load(R({ detail: 2 }), 'twin')).parts.p.userData.hi);
  assert.ok(!(await K.load(R({ detail: 3, handheld: true }), 'twin')).parts.p.userData.hi);
  K.trim(0);
});

test('merged parts keep one mesh per material in place', () => {
  const mat = new THREE.MeshStandardMaterial(), mk = x => { const m = new THREE.Mesh(new THREE.BoxGeometry(), mat); m.position.x = x; return m; };
  const out = K.merge([mk(0), mk(5)]);
  assert.equal(out.children.length, 1);
  out.children[0].geometry.computeBoundingBox();
  assert.equal(out.children[0].geometry.boundingBox.max.x, 5.5);
});

test('the lean over the chair and the injection reach their marks', () => {
  const body = (h, [r, u, f] = [0, 0, 0], yaw = 0) => { const fig = fakeFig(h / 1.8); fig.root.position.set(-r, u, f); fig.root.rotation.y = yaw; return new Poser(fig); };
  const W = (P, n, o) => P.toWorld(P.at(n, o)), pt = ([r, u, f]) => new THREE.Vector3(-r, u, f);
  const M = body(1.87); M.b.hips.position.y = 0.6;
  let d = pt(OVER.look).sub(pt(OVER.stand));
  const S = body(1.86, OVER.stand, Math.atan2(d.x, d.z));
  KINDS.over(S, M, { t: 1 });
  assert.ok(W(S, 'head', [0, 0.08, 0.09]).distanceTo(pt(OVER.smith)) < 0.1);
  assert.ok(W(S, 'footL').y < 0.2);
  d = pt(INJECT.neck).sub(pt(INJECT.stand));
  const B = body(1.85, INJECT.stand, Math.atan2(d.x, d.z));
  KINDS.inject(B, M, { t: 1 });
  const n = needle(M, 1);
  assert.ok(W(B, 'handR').distanceTo(n.tail) < 0.2, 'hand on the syringe');
});

test('swappable furniture shares draws and shows one state at a time', () => {
  const mat = new THREE.MeshStandardMaterial(), mk = (n = 1) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, n, n, n), mat);
  const S = K.swaps([[mk()], [mk(1), mk(2)], [null, mk(1)]]);
  assert.equal(S.group.children.length, 1);
  const count = () => S.group.children[0].geometry.drawRange.count / 36;
  assert.equal(count(), 2);
  S.set(1, 1); assert.equal(count(), 5);
  S.set(2, 1); assert.equal(count(), 6);
  S.set(1, 0); S.set(2, 0); assert.equal(count(), 2);
});

test('sets the act visits get their own shot light and grade, and give it back', async () => {
  const { VISITS } = await import('../../../games/the-matrix/acts/rescue/looks.js');
  const seen = [];
  const ch = C.chapter({ id: 'rig', lines: {}, beats: [{ id: 'b', set: 'neb-core', async run(g) {
    seen.push([g.shotLight?.key, !!g.gradeTrim]);
    CV.lightFor(g, { key: 3 }); seen.push([g.shotLight.key, g.shotLight.color === VISITS['neb-core'].light.color]);
    await C.cut(g, 'gov-roof'); seen.push([g.shotLight, g.gradeTrim]);
    await g.until(() => false);
  } }] });
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start(ch);
  for (let i = 0; i < 10; i++) { g.step(1 / 30); await flush(); }
  assert.deepEqual(seen, [[VISITS['neb-core'].light.key, true], [3, true], [null, null]]);
});
