// Unit tests for the geometry helpers, batching and scene collection.
//   node --test tests/the-matrix/dress/geo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import geo from '../../../games/the-matrix/dress/geo.js';
import { MeshBuilder, triangulate, PROFILES } from '../../../games/the-matrix/dress/mesh.js';
import { kitBatch, decalBatch, setShown } from '../../../games/the-matrix/dress/batch.js';
import { collect, crowds, eachPerson, culledProps } from '../../../games/the-matrix/dress/collect.js';
import { F } from '../../../games/the-matrix/dress/soup.js';
import { frame, quad } from '../../../games/the-matrix/dress/project.js';
import { DECALS } from '../../../games/the-matrix/dress/catalog.js';
import { trs } from '../../../games/the-matrix/dress/util.js';

const tris = g => g.index.count / 3;
const vert = (g, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i);
function volume(g) {
  const I = g.index.array; let v = 0;
  for (let i = 0; i < I.length; i += 3) v += vert(g, I[i]).dot(vert(g, I[i + 1]).cross(vert(g, I[i + 2]))) / 6;
  return v;
}
function openEdges(g) {
  const I = g.index.array, k = i => vert(g, i).toArray().map(x => Math.round(x * 2000)).join(','), E = new Map();
  for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = k(I[i + j]), b = k(I[i + (j + 1) % 3]), key = a < b ? a + '|' + b : b + '|' + a; E.set(key, (E.get(key) || 0) + 1); }
  return [...E.values()].filter(v => v !== 2).length;
}
function sound(g, name) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  assert.ok(tris(g) > 0, name);
  assert.equal(N.count, P.count, name); assert.equal(U.count, P.count, name);
  for (const a of [P, N, U]) assert.ok(a.array.every(Number.isFinite), name);
  for (let i = 0; i < N.count; i++) assert.ok(Math.abs(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) - 1) < 1e-3, `${name} normal`);
  assert.ok(g.index.array.every(i => i < P.count), name);
}
const size = g => g.boundingBox.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(3));
const L = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];

test('bevelled solids are closed and face outward', () => {
  const cases = {
    box: [geo.box(1, 1, 1, 0.05), 1], round: [geo.box(1, 1, 1, { bevel: 0.05, segments: 3 }), 1], sharp: [geo.box(2, 1, 1, 0), 2],
    extrude: [geo.extrude(L, 1, 0.02), 3], extrudeY: [geo.extrude(L, 1, { axis: 'y' }), 3], extrudeX: [geo.extrude(L.slice().reverse(), 1, { axis: 'x', segments: 2 }), 3],
    cyl: [geo.cylinder(0.5, 1, { sides: 32 }), Math.PI / 4], slab: [geo.slab(1, 1, 0.2, 0.05), 0.2],
  };
  for (const [n, [g, v]] of Object.entries(cases)) {
    sound(g, n); assert.equal(openEdges(g), 0, n);
    assert.ok(volume(g) > v * 0.95 && volume(g) <= v * 1.001, `${n}: ${volume(g)}`);
  }
  assert.equal(tris(geo.box(1, 1, 1, 0)), 12);
  assert.equal(tris(geo.box(1, 1, 1, 0.01)), 44);
  assert.equal(geo.box(1, 2, 1, { base: true }).boundingBox.min.y, 0);
  assert.deepEqual(size(geo.extrude(L, 0.5, { axis: 'y' })), [2, 0.5, 2]);
});

test('UVs are in metres', () => {
  const U = geo.box(4, 2, 1, 0).attributes.uv; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < U.count; i++) { lo = Math.min(lo, U.getX(i)); hi = Math.max(hi, U.getX(i)); }
  assert.ok(Math.abs(hi - lo - 4) < 1e-4);
});

test('triangulation covers concave outlines', () => {
  const t = triangulate(L); let a = 0;
  for (let i = 0; i < t.length; i += 3) { const [p, q, r] = [L[t[i]], L[t[i + 1]], L[t[i + 2]]]; a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2; }
  assert.ok(Math.abs(a - 3) < 1e-9);
});

test('tubes, cables, pipes and trims', () => {
  const path = [[0, 0, 0], [2, 0, 0], [2, 0, 2]];
  for (const [n, g] of Object.entries({ tube: geo.tube(path, 0.1, { bend: 0.3 }), smooth: geo.tube(path, 0.05, { smooth: true }), coping: geo.trim(path, 'coping'), flipped: geo.trim(path, 'coping', { flip: true }) })) {
    sound(g, n); assert.equal(openEdges(g), 0, n); assert.ok(volume(g) > 0, n);
  }
  for (const p of Object.keys(PROFILES)) sound(geo.trim(path, p), p);
  sound(geo.trim([[0, 0, 0], [2, 0, 0], [2, 0, 2], [0, 0, 2]], 'skirting', { loop: true }), 'loop');
  // the profile stands out to the left of travel
  assert.ok(geo.trim([[0, 0, 0], [2, 0, 0]], 'skirting').boundingBox.min.z < -0.01);
  sound(geo.pipe(path, 0.05, { wall: [0, -1, 0], standoff: 0.05 }), 'pipe');
  const c = geo.cable([0, 3, 0], [4, 3, 0], { sag: 0.5 }); sound(c, 'cable');
  assert.ok(Math.abs(c.boundingBox.min.y - 2.5) < 0.03);
  sound(geo.lathe([[0, 0], [0.3, 0], [0.2, 0.5], [0, 0.6]], { at: [1, 0, 0] }), 'lathe');
});

test('panels, seams and greebles', () => {
  const p = geo.panels(4, 2, { cols: 4, rows: 2, depth: 0.02 }); sound(p, 'panels');
  assert.deepEqual(size(p), [4, 2, 0.02]);
  sound(geo.panels(4, 2, { cell: 1, stagger: 0.5, inset: 0.01, bolts: true, jitter: 0.1, vary: 0.2 }), 'panels+');
  const s = geo.seams(3, 2, { every: 1, depth: 0.01 }); sound(s, 'seams');
  assert.ok(Math.abs(s.boundingBox.min.z + 0.01) < 1e-6);
  for (let i = 0; i < s.attributes.normal.count; i++) assert.ok(s.attributes.normal.getZ(i) > 0);
  const g1 = geo.greebles(1.2, 0.8, { seed: 3, depth: 0.08 }), g2 = geo.greebles(1.2, 0.8, { seed: 3, depth: 0.08 });
  sound(g1, 'greebles'); assert.deepEqual(g1.attributes.position.array, g2.attributes.position.array);
  assert.ok(g1.boundingBox.max.z <= 0.1 && g1.boundingBox.max.x <= 0.61);
  // placed on a floor
  const f = geo.panels(2, 2, { at: [5, 1, 5], normal: [0, 1, 0], depth: 0.05 });
  assert.ok(Math.abs(f.boundingBox.min.y - 1) < 1e-5 && Math.abs(f.boundingBox.max.y - 1.05) < 1e-5);
});

test('builder and merge', () => {
  const b = geo.builder(); b.box([0, 0, 0], [1, 1, 1], { bevel: 0 }).at([3, 0, 0], 0, () => b.box([0, 0, 0], [1, 1, 1], { bevel: 0 }));
  assert.deepEqual(size(b.build()), [4, 1, 1]);
  const m = geo.merge([geo.box(1, 1, 1, 0), { geometry: new THREE.BoxGeometry(1, 1, 1), at: [3, 0, 0] }]);
  assert.equal(tris(m), 24); assert.deepEqual(size(m), [4, 1, 1]);
});

test('automatic bevelling of existing meshes', () => {
  const shape = new THREE.Shape(L.map(p => new THREE.Vector2(...p)));
  for (const [src, o] of [[new THREE.BoxGeometry(1, 1, 1), {}], [new THREE.BoxGeometry(1, 1, 1), { keepUv: true }], [new THREE.CylinderGeometry(0.5, 0.5, 1, 16), {}], [new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }), {}]]) {
    const g = geo.bevel(src, 0.03, o);
    assert.notEqual(g, src); sound(g, src.type); assert.equal(openEdges(g), 0, src.type);
    const s = src.index ? src : geo.merge([src]);
    assert.ok(volume(g) > volume(s) * 0.95 && volume(g) < volume(s), src.type);
  }
  const ball = new THREE.SphereGeometry(1, 32, 16); assert.equal(geo.bevel(ball, 0.01), ball);
  const root = new THREE.Group(), orig = new THREE.BoxGeometry(1, 1, 1), m = new THREE.Mesh(orig, new THREE.MeshStandardMaterial());
  m.scale.set(2, 1, 0.5); root.add(m);
  const r = geo.autoBevel(root, { width: 0.01 });
  assert.equal(r.count, 1); assert.notEqual(m.geometry, orig); assert.deepEqual(size(m.geometry), [1, 1, 1]);
  r.undo(); assert.equal(m.geometry, orig);
});

test('batches hide single items without extra draw calls', () => {
  const src = new MeshBuilder().mat('paint', '#804020').box([0, 0.5, 0], [1, 1, 1], { bevel: 0 }).toKit('b');
  const items = [0, 1, 2].map(i => ({ src, m: trs([i * 2, 0, 0], 0.3), on: 'wall', range: 20 }));
  const b = kitBatch(items, new THREE.MeshBasicMaterial(), 'x');
  assert.equal(b.tris, 36); assert.equal(items[0].on, 'wall');
  setShown(items[1], false); b.flush();
  assert.equal(b.tris, 24); assert.equal(b.geo.drawRange.count, 72);
  assert.ok(!Array.from(b.live.subarray(0, 72)).some(i => i >= src.n && i < src.n * 2));
  for (const it of items) setShown(it, false); b.flush(); assert.equal(b.mesh.visible, false);
  setShown(items[2], true); b.flush(); assert.equal(b.mesh.visible, true); assert.equal(b.tris, 12);
  b.dispose();
  const fr = frame([0, 0, 1]), d = { d: DECALS.crack1, mesh: quad([0, 0, 0], fr, 1, 1, { flip: true }), t: fr.t, hand: -1, opacity: 1 };
  const db = decalBatch([d], new THREE.MeshBasicMaterial(), 'd');
  const T = db.geo.attributes.drTan; assert.ok(T.getX(0) < -0.9 && T.getW(0) < 0);
  db.dispose();
  // restraint rides along with the cell and the kind
  const mb = kitBatch([{ src, m: trs([0, 0, 0]), mute: 1 }], new THREE.MeshBasicMaterial(), 'm');
  assert.equal(mb.geo.attributes.drSurf.array[0], src.srf[0] + 192); mb.dispose();
  const md = decalBatch([{ ...d, d: DECALS.tag2, mute: 1 }, { ...d, mute: 1 }], new THREE.MeshBasicMaterial(), 'md');
  assert.equal(md.geo.attributes.drPar.array[0], 12); assert.equal(md.geo.attributes.drPar.array[6 * 4], 1); md.dispose();
});

test('collection sorts fixed, moving, hidden and ignored geometry', () => {
  const root = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ name: 'concrete' });
  const add = (x, name, parent = root) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); m.position.x = x; m.name = name; parent.add(m); return m; };
  add(0, 'wall'); const crate = add(3, 'crate'); add(6, 'hide_rubble'); add(9, 'later').visible = false; add(12, 'off').userData.dress = false; add(15, 'mine').userData.dress = true; add(18, 'ignored');
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 3); for (let i = 0; i < 3; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 2, 5, 0)); root.add(inst);
  const crowd = new THREE.Group(); crowd.name = 'crowd'; crowd.userData.character = true; const ppl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.8, 0.5), mat, 2); ppl.setMatrixAt(1, new THREE.Matrix4().makeTranslation(4, 0, 4)); crowd.add(ppl); root.add(crowd);
  const C = collect(root, { box: [-5, -5, -5, 30, 10, 10], props: new Map([[crate, { id: 'crate', kind: 'crate', breakable: true, visible: true }]]), skip: ['ignored'] });
  const at = x => C.soup.ray(x, 0, 3, 0, 0, -1, 5, 0xffff);
  assert.ok(at(0).flags & F.DECAL);
  assert.ok(at(3).flags & F.MOVING && !(at(3).flags & F.DECAL));
  assert.ok(at(6).flags & F.MOVING);
  assert.ok(at(9).flags & F.HIDDEN && !(at(9).flags & F.SOLID));
  assert.ok(at(12).flags & F.NOSTAND && !(at(12).flags & F.DECAL));
  assert.equal(at(15), null); assert.equal(at(18), null);
  assert.ok(C.soup.below(4, 8, 0, 5));
  assert.equal(C.props[0].id, 'crate');
  const seen = []; eachPerson(crowds(root), (x, y, z) => seen.push([x, y, z]));
  assert.deepEqual(seen, [[0, 0, 0], [4, 0, 4]]);
});

test('props a set culls by distance are still collected', () => {
  const root = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ name: 'wood' });
  const make = (name, n, cap = n, size = 2) => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), mat, cap); m.name = name; m.count = n; m.frustumCulled = false;
    for (let i = 0; i < cap; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 4 - 6, 1, 0));
    root.add(m); return m;
  };
  const stall = make('inst_stall0', 3), far = make('inst_stall0_far', 3); far.visible = false; far.userData.noGI = true;
  const pool = make('chips', 2, 50), traffic = make('t', 3); traffic.userData.tick = () => {};
  const tiny = make('beads', 3, 3, 0.03);
  assert.deepEqual([stall, far, pool, traffic, tiny].map(culledProps), [true, false, false, false, false]);
  const { soup } = collect(root, { box: [-20, -5, -20, 20, 10, 20] });
  assert.equal(soup.n, 36);
  const hit = soup.below(-2, 5, 0, 10);
  assert.ok(hit && soup.flags[hit.t] & F.THING && soup.flags[hit.t] & F.NOSTAND && !(soup.flags[hit.t] & F.DECAL));
});
