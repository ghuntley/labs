import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { readPack } from '../runtime/core/pack.js';
import { loadGeometry, decodeGeometry, setLod, lodCount, lodGeometry, makeLOD } from '../runtime/core/geo.js';
import * as THREE from '../runtime/three.js';

const load = async f => readPack(fs.readFileSync(new URL(`../assets/light/geo/${f}.bin`, import.meta.url)));
const maxDiff = (a, b) => { assert.equal(a.length, b.length); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

for (const f of ['torus.keep', 'torus.fallback']) test(`${f} round trips every attribute`, async () => {
  const A = decodeGeometry(await load('torus.raw')), B = decodeGeometry(await load(f));
  assert.equal(B.n, A.n);
  assert.deepEqual(Object.keys(B.attrs).sort(), Object.keys(A.attrs).sort());
  assert.ok(maxDiff(A.attrs.pos, B.attrs.pos) < 1e-4);
  assert.ok(maxDiff(A.attrs.nrm, B.attrs.nrm) < 4e-3);
  assert.ok(maxDiff(A.attrs.tan, B.attrs.tan) < 1.5e-2);
  assert.ok(maxDiff(A.attrs.uv, B.attrs.uv) < 2e-5);
  assert.ok(maxDiff(A.attrs.uv1, B.attrs.uv1) < 2e-5);
  assert.ok(maxDiff(A.attrs.wind, B.attrs.wind) < 1e-4);
  for (const k of ['col', 'mask', 'joints', 'weights', 'part']) assert.equal(maxDiff(A.attrs[k], B.attrs[k]), 0, k);
  assert.equal(maxDiff(A.index, B.index), 0);
  assert.ok(maxDiff(A.morphs.puff.pos, B.morphs.puff.pos) < 1e-4);
  assert.deepEqual(B.sockets, { top: [0, 0.2, 0] });
  assert.equal(B.meta.name, 'torus');
});

test('optimised mesh keeps its shape, groups and LODs', async () => {
  const A = decodeGeometry(await load('torus.raw')), pk = await load('torus'), B = decodeGeometry(pk);
  const area = (D, [s, c]) => {
    let t = 0; const P = D.attrs.pos, v = i => new THREE.Vector3().fromArray(P, D.index[i] * 3);
    for (let i = s; i < s + c; i += 3) t += new THREE.Triangle(v(i), v(i + 1), v(i + 2)).getArea();
    return t;
  };
  for (let g = 0; g < 2; g++) assert.ok(Math.abs(area(A, A.lodGroups[0][g]) / area(B, B.lodGroups[0][g]) - 1) < 1e-3);
  const g = loadGeometry(pk);
  for (const k of ['position', 'normal', 'uv', 'uv1', 'color', 'tangent', 'mask', 'skinIndex', 'skinWeight', 'wind', 'part']) assert.ok(g.attributes[k], k);
  assert.ok(g.attributes.color.normalized && g.attributes.skinWeight.normalized && !g.attributes.skinIndex.normalized);
  assert.ok(g.index.array instanceof Uint16Array);
  assert.deepEqual(g.userData.groups, [{ material: 'brass', params: {} }, { material: 'wood_oak', params: { wear: 0.3 } }]);
  assert.equal(g.morphAttributes.position[0].name, 'puff');
  assert.ok(lodCount(g) >= 3);
  const full = g.drawRange.count;
  const low = lodGeometry(g, 1);
  assert.ok(low.drawRange.count < full && g.drawRange.count === full);
  assert.equal(low.groups.reduce((s, x) => s + x.count, 0), low.drawRange.count);
  setLod(g, 99); assert.equal(g.userData.lod, lodCount(g) - 1);
  assert.equal(makeLOD(g, x => new THREE.Mesh(x)).levels.length, lodCount(g));
});

test('tangents follow glTF: bitangent points up the image', async () => {
  const D = decodeGeometry(await load('torus.raw')), { pos: P, nrm: N, uv: T, tan } = D.attrs;
  let ok = 0, all = 0;
  for (let i = 0; i < D.index.length; i += 3 * 37) {
    const [a, b, c] = [D.index[i], D.index[i + 1], D.index[i + 2]], v = j => new THREE.Vector3().fromArray(P, j * 3);
    const e1 = v(b).sub(v(a)), e2 = v(c).sub(v(a)), du1 = T[b * 2] - T[a * 2], dv1 = T[b * 2 + 1] - T[a * 2 + 1], du2 = T[c * 2] - T[a * 2], dv2 = T[c * 2 + 1] - T[a * 2 + 1];
    const det = du1 * dv2 - du2 * dv1, dV = e2.multiplyScalar(du1).sub(e1.multiplyScalar(du2)).multiplyScalar(1 / det);
    const B = new THREE.Vector3().fromArray(N, a * 3).cross(new THREE.Vector3().fromArray(tan, a * 4)).multiplyScalar(tan[a * 4 + 3]);
    all++; if (B.dot(dV) < 0) ok++;
  }
  assert.equal(ok, all);
});

test('embedded meshes and 32-bit positions', async () => {
  const pk = await load('bundle'), D = decodeGeometry(pk, 'big');
  assert.ok(maxDiff(D.attrs.pos, pk.arrays.bigpos) < 5e-4);
  assert.ok(Math.abs(D.attrs.uv[D.attrs.uv.length - 1] - 150) < 1e-3);
  assert.equal(loadGeometry(pk, { mesh: pk.meta.meshes.small }).userData.groups.length, 2);
});

test('bare interchange pack', () => {
  const g = loadGeometry({ meta: { kind: 'mesh', v: 1, lods: [[0, 6], [6, 3]] }, stride: { pos: 3 },
    arrays: { pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), idx: new Uint32Array([0, 1, 2, 1, 3, 2, 0, 1, 2]) } });
  assert.equal(g.attributes.normal.getZ(0), 1); assert.equal(lodCount(g), 2); assert.equal(g.drawRange.count, 6);
});

test('groups tagged per LOD', () => {
  const g = loadGeometry({ meta: { kind: 'mesh', lods: [[0, 6], [6, 3]], groups: [
    { start: 0, count: 3, lod: 0, material: 'a' }, { start: 3, count: 3, lod: 0, material: 'b' }, { start: 6, count: 3, lod: 1, material: 'b' }] },
  arrays: { pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), idx: new Uint32Array([0, 1, 2, 1, 3, 2, 0, 1, 2]) } }, { lod: 1 });
  assert.equal(g.userData.groups.length, 2);
  assert.deepEqual(g.groups, [{ start: 6, count: 3, materialIndex: 1 }]);
});
