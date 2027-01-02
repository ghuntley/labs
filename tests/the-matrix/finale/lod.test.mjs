// Tests for the level-of-detail helpers and the cost of the street set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { simplify, viewer, scatter, asShadow, trimFigures } from '../../../games/the-matrix/acts/finale/view/lod.js';

test('simplify reaches its target and keeps the silhouette', () => {
  const g = new THREE.SphereGeometry(1, 32, 16), I = simplify(g.attributes.position, g.index.array, 200);
  assert.ok(I.length / 3 <= 200 && I.length / 3 > 150);
  const b = new THREE.Box3(), v = new THREE.Vector3();
  for (const i of I) b.expandByPoint(v.fromBufferAttribute(g.attributes.position, i));
  assert.ok(b.getSize(v).toArray().every(s => s > 1.7));
});

test('scatter draws near and far versions only in view', () => {
  const mk = () => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3); [5, 30, -10].forEach((z, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, -z))); return m; };
  const near = mk(), far = mk(), cam = new THREE.PerspectiveCamera(60, 1.5, 0.1, 500);
  const s = scatter([near], [far], { near: 15, y: 0 }), V = viewer(cam).update();
  s.update(V); assert.deepEqual([near.count, far.count], [1, 1]);
  cam.position.z = -20; s.update(V.update()); assert.deepEqual([near.count, far.count], [1, 0]); assert.equal(far.visible, false);
  assert.equal(near.instanceMatrix.array[14], -30);
  s.update(V, false); assert.equal(near.visible, false);
});

test('shadow stand-ins submit nothing outside shadow passes', () => {
  const m = asShadow(new THREE.Mesh(new THREE.BoxGeometry()));
  assert.equal(m.geometry.drawRange.count, 0); m.onBeforeShadow(); assert.equal(m.geometry.drawRange.count, Infinity); m.onAfterShadow(); assert.equal(m.geometry.drawRange.count, 0);
});

test('only the nearest passers-by cast shadows', () => {
  const figs = new Map(), actors = new Map();
  for (let i = 0; i < 8; i++) {
    const a = { visible: true, pos: [0, 0, 2 + i * 1.5 + (i === 7 ? 60 : 0)], data: { lod: 2 } }, root = new THREE.Group(), m = new THREE.SkinnedMesh(); m.castShadow = true; root.add(m);
    actors.set(i, a); figs.set(a, { root, m, fixedLod: 2 });
  }
  trimFigures({ R: { camera: new THREE.PerspectiveCamera() }, figure: a => figs.get(a) }, { detail: 2 })({ actors, player: null });
  const F = [...figs.values()];
  assert.deepEqual(F.slice(0, 7).map(f => f.m.castShadow), [true, true, true, false, false, false, false]);
  assert.equal(F[7].root.visible, false);
});

test('the street set stays within budget', () => {
  const b = readFileSync(new URL('../../../games/the-matrix/assets/finale/street.glb', import.meta.url)), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const tris = n => J.meshes[n.mesh].primitives.reduce((s, p) => s + J.accessors[p.indices].count / 3, 0);
  const nodes = J.nodes.filter(n => n.mesh !== undefined), of = re => nodes.filter(n => re.test(n.name));
  const sum = l => l.reduce((s, n) => s + tris(n), 0);
  assert.ok(sum(of(/^zone_mkt/)) + sum(of(/^i_stall\d_far/)) < 60000);
  assert.ok(sum(of(/^shade_/)) < 40000);
  assert.ok(of(/^i_stall\d_\d/).every(n => tris(n) < 2400 && J.meshes[n.mesh].primitives.length === 1));
  assert.ok(of(/^zone_/).every(n => n.extras.noshadow && J.meshes[n.mesh].primitives.length <= 24));
});
