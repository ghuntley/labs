// node --test tests/the-matrix/relief/geom.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../../../games/the-matrix/vendor/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../../../games/the-matrix/vendor/addons/utils/BufferGeometryUtils.js';
import { analyze, weld, FAR, NOCUT } from '../../../games/the-matrix/relief/geom.js';
import { Space } from '../../../games/the-matrix/relief/space.js';
import { study, frameOf, occupy, standIn, eligible, read3, readIndex } from '../../../games/the-matrix/relief/meshes.js';

const run = (g, o = {}) => analyze(read3(g.attributes.position), read3(g.attributes.normal), readIndex(g), { depth: 0.02, ...o });
const mesh = (g, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
const inWorld = (m, others, o = {}) => { const S = new Space(1); [m, ...others].forEach((x, i) => occupy(S, x, i, 1e6)); return study(m.geometry, frameOf(m), { cut: true, depth: 0.02, space: S, floor: true, ...o }); };
const cuts = r => { let n = 0; if (r?.S) for (const k of r.S) if (k < 8) n++; return n; };

// An L-shaped prism: five convex corners and one concave.
function ell(h = 1) {
  const s = new THREE.Shape(); [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
}
function chamfered(c = 0.012) {
  const s = new THREE.Shape(), x = 0.5;
  [[-x + c, -x], [x - c, -x], [x, -x + c], [x, x - c], [x - c, x], [-x + c, x], [-x, x - c], [-x, -x + c]].forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
}

test('welding joins coincident vertices', () => {
  const w = weld(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 0.0001, 1, 0, 0]), 4, 0.001);
  assert.equal(w.n, 2); assert.equal(w.id[0], w.id[2]); assert.equal(w.id[1], w.id[3]);
});

test('a box has four convex edges per face with exact distances', () => {
  const g = new THREE.BoxGeometry(2, 1, 1), r = run(g, { cut: true });
  assert.equal(r.stats.charts, 6); assert.equal(r.stats.convex, 24); assert.equal(r.stats.concave, 0); assert.equal(r.stats.cut, 24);
  assert.equal(r.count, 24);
  for (let i = 0; i < r.count; i++) {
    const d = [...r.A.subarray(i * 4, i * 4 + 4)].sort((a, b) => a - b);
    assert.ok(Math.abs(d[0]) < 1e-5 && Math.abs(d[1]) < 1e-5);
    assert.ok(d[2] > 0.99 && d[3] < 2.01);
    for (let k = 0; k < 4; k++) assert.ok(Math.abs(r.S[i * 4 + k]) < 1e-4, 'right angles have zero slope');
  }
});

test('index order and triangle count survive', () => {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), r = run(g);
  assert.equal(r.index.length, g.index.count);
  for (let i = 0; i < r.index.length; i++) assert.equal(r.src[r.index[i]], g.index.array[i]);
});

test('inner corners are concave and never cut', () => {
  const r = run(ell(), { cut: true });
  assert.ok(r.stats.concave >= 2, JSON.stringify(r.stats));
  assert.ok(r.stats.cut > 0);
  let near = 0; for (let i = 0; i < r.count; i++) if (r.B[i * 4] < 0.01) near++;
  assert.ok(near > 0);
});

test('open borders, T-junctions and flat sheets are not cut', () => {
  const open = new THREE.PlaneGeometry(2, 2, 2, 2);
  assert.equal(cuts(run(open, { cut: true })), 0);
  // two faces meeting at a right angle whose shared edge is split on one side only
  const P = new Float32Array([0, 0, 0, 2, 0, 0, 2, 0, -2, 0, 0, -2, /* side */ 0, 0, 0, 0, -2, 0, 1, -2, 0, 1, 0, 0, 2, -2, 0, 2, 0, 0]);
  const N = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, ...Array(6).fill([0, 0, 1]).flat()]);
  const I = new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 7, 6, 8, 7, 8, 9]);
  assert.equal(cuts(analyze(P, N, I, { cut: true, depth: 0.02 })), 0);
});

test('thin slabs keep their edges whole', () => {
  assert.equal(cuts(run(new THREE.BoxGeometry(1, 0.02, 1), { cut: true })), 0);
});

test('bevels and chamfers read as one edge', () => {
  for (const g of [chamfered(), new RoundedBoxGeometry(1, 1, 1, 3, 0.015)]) {
    const r = run(g, { cut: true });
    assert.ok(r.stats.bevels > 0 && r.stats.cut >= 8, JSON.stringify(r.stats));
  }
  const wide = run(new RoundedBoxGeometry(1, 1, 1, 3, 0.015));
  assert.equal(wide.stats.convex, 24);
});

test('curvature of cylinders and spheres', () => {
  const r = run(new THREE.CylinderGeometry(0.5, 0.5, 2, 32, 4), { cut: true });
  let seen = 0;
  for (let i = 0; i < r.count; i++) if (r.K[i * 4 + 3] > 0) {
    seen++; assert.ok(Math.abs(r.K[i * 4 + 3] - 2) < 0.3, `k1 ${r.K[i * 4 + 3]}`); assert.ok(Math.abs(r.K2[i * 2]) < 0.3); assert.ok(Math.abs(r.K[i * 4 + 1]) < 0.1);
  }
  assert.ok(seen > 50 && r.stats.curvedCut > 50);
  const s = run(new THREE.SphereGeometry(0.5, 32, 16), { cut: true });
  const ks = []; for (let i = 0; i < s.count; i++) if (s.K[i * 4 + 3] > 0) ks.push(s.K2[i * 2]);
  ks.sort((a, b) => a - b); assert.ok(Math.abs(ks[ks.length >> 1] - 2) < 0.4);
});

test('the inside of a tube is never cut', () => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 2, 32, 4, true);
  const n = g.attributes.normal; for (let i = 0; i < n.array.length; i++) n.array[i] *= -1;
  const I = g.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
  assert.ok(!run(g, { cut: true })?.K);
});

test('shared vertices are split between faces', () => {
  // a hard-edged box whose corners share vertices
  const P = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const I = new Uint32Array([4, 5, 6, 4, 6, 7, 1, 0, 3, 1, 3, 2, 5, 1, 2, 5, 2, 6, 0, 4, 7, 0, 7, 3, 7, 6, 2, 7, 2, 3, 0, 1, 5, 0, 5, 4]);
  const r = analyze(P, null, I, { cut: true });
  assert.equal(r.stats.cut, 24); assert.equal(r.count, 24);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const s = standIn(g, r, true);
  assert.equal(s.shared, false); assert.equal(s.geo.attributes.position.count, 24);
  assert.equal(g.attributes.position.count, 8); assert.equal(g.attributes.rlA, undefined);
  s.free();
});

test('contacts with other geometry block cutting', () => {
  const box = mesh(new THREE.BoxGeometry(1, 1, 1), 0, 0.5, 0);
  assert.equal(inWorld(box, []).stats.cut, 24);
  const floor = mesh(new THREE.BoxGeometry(10, 0.2, 10), 0, -0.1, 0);
  assert.equal(inWorld(box, [floor]).stats.cut, 16);
  const lid = mesh(new THREE.BoxGeometry(1, 0.1, 1), 0, 1.05, 0);
  assert.equal(inWorld(box, [floor, lid]).stats.cut, 8);
  // a decal lying across one top edge
  const decal = mesh(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), 0.35, 1.002, 0);
  assert.ok(inWorld(box, [floor, decal]).stats.cut < 16);
  // a pillar standing on the floor keeps its upper part
  const col = mesh(new THREE.CylinderGeometry(0.3, 0.3, 2, 24), 0, 1, 0);
  assert.ok(inWorld(col, [floor]).stats.curvedCut > 0);
});

test('height above the floor is baked per face', () => {
  const floor = mesh(new THREE.BoxGeometry(10, 0.2, 10), 0, 2.9, 0), wall = mesh(new THREE.BoxGeometry(4, 3, 0.3), 0, 4.5, 0);
  const r = inWorld(wall, [floor], { cut: false });
  const hs = []; for (let i = 0; i < r.count; i++) if (r.B[i * 4 + 2] < FAR) hs.push(r.B[i * 4 + 2]);
  assert.ok(hs.length && Math.abs(Math.min(...hs)) < 0.01 && Math.abs(Math.max(...hs) - 3) < 0.01, hs.join());
});

test('scaled and quantized geometry is measured in metres', () => {
  const g = new THREE.BoxGeometry(1, 1, 1), q = new Int16Array(g.attributes.position.count * 3);
  for (let i = 0; i < q.length; i++) q[i] = g.attributes.position.array[i] > 0 ? 16384 : -16384;
  g.setAttribute('position', new THREE.BufferAttribute(q, 3, true));
  const m = mesh(g); m.scale.setScalar(3); m.updateMatrixWorld();
  const r = study(g, frameOf(m), { cut: true, depth: 0.02 });
  assert.equal(r.stats.cut, 24);
  let far = 0; for (const d of r.A) far = Math.max(far, d);
  assert.ok(Math.abs(far - 3) < 0.01);
});

test('merged boxes that touch do not cut along their seam', () => {
  const a = new THREE.BoxGeometry(1, 1, 1), b = new THREE.BoxGeometry(1, 1, 1).translate(1, 0, 0);
  const r = run(mergeGeometries([a, b]), { cut: true });
  assert.ok(r.stats.cut <= 24, JSON.stringify(r.stats));
});

test('stand-ins leave the source alone and notice edits', () => {
  const g = new THREE.BoxGeometry(1, 1, 1), m = mesh(g);
  assert.ok(eligible(m, g));
  const s = standIn(g, run(g, { cut: true }), true);
  assert.ok(s.shared); assert.equal(s.geo.type, 'BoxGeometry'); assert.equal(s.geo.attributes.position, g.attributes.position);
  assert.deepEqual(Object.keys(g.attributes).sort(), ['normal', 'position', 'uv']);
  assert.ok(!s.stale() && !s.quick());
  g.attributes.position.needsUpdate = true;
  assert.ok(s.stale() && s.quick());
  s.free(); assert.equal(s.geo.attributes.position, undefined);
  g.attributes.position.setUsage(THREE.DynamicDrawUsage);
  assert.ok(!eligible(m, g));
  assert.ok(NOCUT > 8);
});

test('space queries', () => {
  const S = new Space(1); occupy(S, mesh(new THREE.BoxGeometry(4, 1, 4), 0, -0.5, 0), 0, 100);
  assert.ok(Math.abs(S.floor(0.3, 2, 0.3)) < 1e-5);
  assert.ok(Number.isNaN(S.floor(9, 2, 9)));
  assert.ok(Math.abs(S.ray(-5, -0.5, 0, 1, 0, 0, 10) - 3) < 1e-5);
  assert.equal(S.ray(-5, 3, 0, 1, 0, 0, 10), -1);
});

test('chamfers with weighted normals read as edges, even on narrow sides', () => {
  // An octagonal prism whose chamfer vertices carry the normals of the faces beside them.
  const w = 0.5, d = 0.03, c = 0.008, ring = [[w - c, -d, 0, -1], [w, -d + c, 1, 0], [w, d - c, 1, 0], [w - c, d, 0, 1], [-w + c, d, 0, 1], [-w, d - c, -1, 0], [-w, -d + c, -1, 0], [-w + c, -d, 0, -1]];
  const P = [], N = [], I = [];
  for (const [x, z, nx, nz] of ring) for (const y of [0, 2]) { P.push(x, y, z); N.push(nx, 0, nz); }
  for (let i = 0; i < 8; i++) { const a = i * 2, b = ((i + 1) % 8) * 2; I.push(a, a + 1, b + 1, a, b + 1, b); }
  const r = analyze(new Float32Array(P), new Float32Array(N), new Uint32Array(I), { cut: true, depth: 0.01 });
  assert.equal(r.stats.convex, 8, JSON.stringify(r.stats));
  assert.equal(r.stats.bevels, 4);
  assert.equal(r.stats.cut, 8);
});
