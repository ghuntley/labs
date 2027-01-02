import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from '../../games/dungeon-crawler-carl/js/three.js';
import { Geo } from '../../games/dungeon-crawler-carl/js/geo.js';
import { SETS, setTextures } from '../../games/dungeon-crawler-carl/js/world.js';
import { hasRelief, carves } from '../../games/dungeon-crawler-carl/js/surface.js';
import { setLighting } from '../../games/dungeon-crawler-carl/js/light.js';
import { QUALITY, Governor, cheaper } from '../../games/dungeon-crawler-carl/js/stage.js';
import { buildShell } from '../../games/dungeon-crawler-carl/js/arch.js';
import { makeLayout } from '../../games/dungeon-crawler-carl/core/layout.js';

const asset = f => new URL(`../../games/dungeon-crawler-carl/assets/${f}`, import.meta.url);

test('every set has its surfaces, relief and environment light', () => {
  for (const [name, d] of Object.entries(SETS)) {
    assert.ok(d.env && d.age > 0, name);
    for (const t of setTextures(name)) {
      const files = t.startsWith('env:') ? [`env_${t.slice(4)}.webp`] : [`t_${t}_a.webp`, `t_${t}_n.webp`, ...(hasRelief(t) ? [`t_${t}_h.webp`] : [])];
      for (const f of files) assert.ok(existsSync(asset(f)), `${name}: ${f}`);
    }
  }
  for (const f of ['detail.webp', 'wear.webp']) assert.ok(existsSync(asset(f)), f);
});

test('rendering cost scales down for phones', () => {
  const order = ['min', 'low', 'medium', 'high', 'ultra'].map(k => QUALITY[k]);
  for (let i = 1; i < order.length; i++) for (const k of ['tier', 'pom', 'reach', 'selfShadow', 'ao', 'contact', 'gi', 'vol', 'lights']) assert.ok((order[i][k] || 0) >= (order[i - 1][k] || 0), k);
  assert.ok(QUALITY.low.pom > 0 && QUALITY.low.pom < QUALITY.high.pom);
  setLighting(QUALITY.min); assert.ok(!carves('blocks', 2));
  setLighting(QUALITY.low); assert.ok(carves('blocks', 2) && !carves('wood', 1.5));
  setLighting(QUALITY.high); assert.ok(carves('wood', 1.5) && !carves('marble', 2));
});

/** Each solid vertex, carried back out of its volume, lands where the mesh put it. */
function checkSolids(g, winding = true) {
  const S = g.solid, n = S.count;
  assert.equal(S.ce.length, n * 4); assert.equal(S.ha.length, n * 4); assert.equal(S.ro.length, n * 4);
  assert.ok([...S.p, ...S.ce, ...S.ha, ...S.ro].every(Number.isFinite));
  const centre = [];
  for (let i = 0; i < n; i++) {
    const c = new THREE.Vector3().fromArray(S.ce, i * 4), h = new THREE.Vector3().fromArray(S.ha, i * 4), q = new THREE.Quaternion().fromArray(S.ro, i * 4), code = S.ce[i * 4 + 3];
    if (code >= 64) assert.ok(Math.hypot(c.x, c.z) <= Math.max(h.x, h.z) * 1.1 + 1e-3 && Math.abs(c.y) <= h.y + 1e-3);
    else assert.ok(Math.abs(c.x) <= h.x + 1e-3 && Math.abs(c.y) <= h.y + 1e-3 && Math.abs(c.z) <= h.z + 1e-3);
    centre.push(new THREE.Vector3().fromArray(S.p, i * 3).sub(c.applyQuaternion(q)));
  }
  for (let i = 0; i < S.i.length; i += 3) { // one triangle, one volume; faces wind the way their normals point
    for (const k of [1, 2]) assert.ok(centre[S.i[i]].distanceTo(centre[S.i[i + k]]) < 1e-2);
    if (!winding) continue;
    const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromArray(S.p, S.i[i + k] * 3)), f = b.sub(a).cross(c.sub(a));
    if (f.length() > 1e-6) assert.ok(f.dot(new THREE.Vector3().fromArray(S.n, S.i[i] * 3)) > 0);
  }
  return n;
}

test('solids carry the volume the shader carves', () => {
  for (const carve of [true, false]) {
    const g = new Geo(0.5, { carve, bevel: 0.03 });
    g.box(1, 0, 2, 1, 2, 0.5); g.push(3, 1, -2, 0.7, 0.2, 0.4, 1.5); g.block(0, 0, 0, 1, 1, 1, 0.08, { bottom: true }); g.box(0, 2, 0, 2, 0.3, 0.3, { skip: 'lr', bottom: true }); g.pop();
    g.beam([0, 0, 0], [2, 1, 0], 0.4, 0.3); g.cyl(5, 0, 5, 0.5, 0.4, 3, 12); g.tube([[0, 3, 0], [4, 3, 1]], 0.15, 8);
    g.spandrel(6, 3, 1.5, 6, 0.8, 9, { ring: 0.4 });
    assert.ok(checkSolids(g) > 100);
    const before = g.count; g.push(0, 0, 0, 0, 0, 0, [2, 1, 1]); g.box(0, 0, 0, 1, 1, 1); g.pop();
    assert.ok(g.count > before, 'stretched boxes fall back to plain surfaces');
  }
});

test('architecture builds sound solids for every kind of set', () => {
  for (const [set, lay] of [['hall', 'maze'], ['hall', 'entry'], ['floor2', 'maze'], ['workshop', 'hall2'], ['gym', 'arena'], ['menagerie', 'hall2'], ['guild', 'room'], ['nest', 'arena'], ['rave', 'arena']]) {
    const L = makeLayout(lay, set, 81, 3), G = {}, q = L.rects[0];
    const E = lay === 'maze' ? [] : [[q.x0, q.z0, q.x1, q.z0, 0, 1], [q.x1, q.z1, q.x0, q.z1, 0, -1]].map(([ax, az, bx, bz, nx, nz]) => { const len = Math.hypot(bx - ax, bz - az); return { ax, az, bx, bz, nx, nz, dx: (bx - ax) / len, dz: (bz - az) / len, len }; });
    const w = { L, E, def: SETS[set], q: QUALITY.high, geo: (k, s) => (G[k + (s?.[0] || '')] ||= new Geo(0.5, k === 'floor' ? null : { carve: true, bevel: 0.025 })) };
    buildShell(w, () => {}, () => L.rects, () => 1);
    for (const g of Object.values(G)) { assert.ok(g.p.every(Number.isFinite), set); if (g.solid) checkSolids(g, false); }
  }
});

test('props carry a surface class and edge data for every vertex', () => {
  const b = gunzipSync(readFileSync(asset('props.bin'))), hl = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + hl)), o = 4 + hl, seen = new Set();
  for (const [name, M] of Object.entries(head.models)) for (const P of Object.values(M.parts)) {
    assert.ok(P.e !== undefined && o + P.e + P.nv * 4 <= b.length, name);
    for (let i = 0; i < P.nv; i++) { const c = b[o + P.s + i * 4 + 3] >> 4; assert.ok(c <= 10, name); seen.add(c); }
  }
  assert.equal(seen.size, 11);
});

test('slow devices lose resolution first and then a preset', () => {
  const run = (fps, s) => { const g = new Governor(); let stuck = false; for (let t = 0; t < s; t += 1 / fps) stuck = g.step(1 / fps) || stuck; return [g, stuck]; };
  assert.deepEqual([run(60, 30)[0].scale, run(60, 30)[1]], [1, false]);
  const [g, stuck] = run(30, 60); assert.equal(g.scale, 0.6); assert.ok(!stuck, 'a 30 fps cap is no reason to drop a preset');
  assert.ok(!run(15, 8)[1]); assert.ok(run(15, 30)[1]);
  assert.deepEqual(['high', 'medium', 'low', 'min'].map(cheaper), ['medium', 'low', 'low', 'min']);
});
