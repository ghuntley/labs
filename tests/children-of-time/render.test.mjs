import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import * as THREE from '../../games/skyspine/vendor/three.module.min.js';
import { analyse, sinkDepth, reliefDepth, CURVED, PANEL, CHAMFER } from '../../games/children-of-time/js/relief.js';
import { clusters, pick, Floor, walls, fixtures, topOf } from '../../games/children-of-time/js/scatter.js';
import { QUALITY } from '../../games/children-of-time/js/gfx.js';
import { rng } from '../../games/children-of-time/js/util.js';

const assets = new URL('../../games/children-of-time/assets/', import.meta.url);
const read = g => analyse(g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, g.index.array, undefined, { bevel: g.userData.bevel ?? null });
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} is not within ${tol} of ${b}`);

function pack(name) {
  const b = readFileSync(new URL(name + '.bin', assets)), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), dv = new DataView(buf), hl = dv.getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), at = {}; let o = 8 + hl;
  for (const k of ['p', 'n', 'uv', 'c', 'b', 'e', 'i']) if (h.sizes[k] !== undefined) { at[k] = o; o += h.sizes[k]; }
  const pos = Float32Array.from(new Uint16Array(buf, at.p, h.nv * 3), (v, i) => h.lo[i % 3] + v / 65535 * h.ext[i % 3]);
  const uv = Float32Array.from(new Uint16Array(buf, at.uv, h.nv * 2), (v, i) => h.ulo[i & 1] + v / 65535 * h.uext[i & 1]);
  const nor = Float32Array.from(new Int8Array(buf, at.n, h.nv * 3), v => v / 127);
  const index = h.big ? new Uint32Array(buf, at.i, h.ni) : new Uint16Array(buf, at.i, h.ni);
  return { h, pos, nor, uv, index, bevel: at.e === undefined ? null : new Uint8Array(buf, at.e, h.nv), group: m => { const g = h.groups.find(x => x[0] === m); return { start: g[1], count: g[2] }; } };
}

test('a grazing ray leaves a curved surface before it reaches the floor of the relief', () => {
  assert.equal(sinkDepth(0.3, 0), Infinity);
  assert.ok(sinkDepth(0.1, 1) < 0.01);
  assert.ok(sinkDepth(0.9, 1) > 0.5);
  near(reliefDepth(2, { depth: 0.05, max: 1 }), 0.1, 1e-9);
  near(reliefDepth(100, { depth: 0.05, max: 1 }), 1, 1e-9);
  near(reliefDepth(100, { depth: 0.05, max: 1, bend: 0.1 }, 2), 0.05, 1e-9);
});

test('curvature is read from cylinders and spheres', () => {
  const cyl = new THREE.CylinderGeometry(2, 2, 10, 32, 10, true), { A, B } = read(cyl);
  const v = 33 * 5 + 8;
  assert.equal(B[v * 4 + 3], CURVED);
  near(A[v * 4 + 3], 0.5, 0.08, 'around'); near(B[v * 4], 0, 0.05, 'along');
  near(Math.abs(A[v * 4 + 1]), 0, 0.1, 'axis'); assert.equal(B[v * 4 + 2], 1);
  const s = read(new THREE.SphereGeometry(4, 32, 16)), w = 33 * 8 + 5;
  near(s.A[w * 4 + 3], 0.25, 0.05); near(s.B[w * 4], 0.25, 0.05);
});

test('the inside of a shell is never cut', () => {
  const g = new THREE.SphereGeometry(4, 24, 12), i = g.index.array;
  for (let t = 0; t < i.length; t += 3) [i[t + 1], i[t + 2]] = [i[t + 2], i[t + 1]];
  g.attributes.normal.array.forEach((x, k, a) => { a[k] = -x; });
  assert.equal(read(g).B[(25 * 6 + 3) * 4 + 2], 0);
  const cave = pack('cave'), r = analyse(cave.pos, cave.nor, cave.uv, cave.index, [cave.group('soil')], { panels: false });
  assert.equal(r.B[cave.index[cave.group('soil').start] * 4 + 2], 0);
});

test('box faces know their size and convex edges; a floor has none', () => {
  const { A, B } = read(new THREE.BoxGeometry(2, 1, 3));
  for (let v = 0; v < 24; v++) { assert.equal(B[v * 4 + 3], PANEL); assert.equal(B[v * 4], 15); assert.ok([1, 2, 3].some(x => Math.abs(A[v * 4 + 2] - x) < 1e-3)); }
  const f = read(new THREE.PlaneGeometry(10, 10, 4, 4).rotateX(-Math.PI / 2));
  assert.equal(f.B[3], PANEL); assert.equal(f.B[0], 0); near(f.A[2], 10, 1e-3);
});

test('modelled props carry micro-bevels and consistent shape data', () => {
  for (const name of ['console', 'cover0', 'set_small', 'pillar', 'tree0']) {
    const p = pack(name), hard = !/pillar|tree/.test(name);
    if (hard) assert.ok(p.bevel && p.bevel.some(x => x), `${name} has bevels`);
    const gs = p.h.groups.filter(g => /hull|plate|metal|bark|paint/.test(g[0])).map(([, start, count]) => ({ start, count }));
    const { A, B } = analyse(p.pos, p.nor, p.uv, p.index, gs, { panels: hard, bevel: p.bevel });
    assert.ok(A.every(Number.isFinite) && B.every(Number.isFinite), name);
    const n = [0, 0, 0];
    for (const g of gs) for (let t = g.start; t < g.start + g.count; t += 3) { const m = B[p.index[t] * 4 + 3]; n[m]++; assert.equal(B[p.index[t + 1] * 4 + 3], m); assert.equal(B[p.index[t + 2] * 4 + 3], m); }
    if (hard) assert.ok(n[PANEL] > 0 && n[CHAMFER] > 0, name); else assert.ok(n[CURVED] > 0);
  }
});

test('every surface with relief has its maps', () => {
  const src = readFileSync(new URL('../../games/children-of-time/js/materials.js', import.meta.url), 'utf8');
  const table = src.slice(src.indexOf('const LOOK'), src.indexOf('export const lookOf'));
  const names = [...table.matchAll(/(\w+): \{[^}]*depth:/g)].map(m => m[1]);
  assert.ok(names.length >= 20);
  for (const n of [...names, 'portia', 'ant', 'beetle', 'tarantula', 'scytodes']) for (const k of ['_h', '_n', '_r']) assert.ok(existsSync(new URL(`${n}${k}.webp`, assets)), n + k);
  for (const f of ['wear', 'decals', 'decals_n', 'decals_r']) assert.ok(existsSync(new URL(f + '.webp', assets)));
  for (const f of readdirSync(assets)) if (/^tree\d\.bin$/.test(f)) assert.ok(existsSync(new URL(f.replace('.', '_lo.'), assets)));
});

test('quality tiers scale rendering cost down for phones', () => {
  const order = ['min', 'low', 'medium', 'high', 'ultra'].map(k => QUALITY[k]);
  for (let i = 1; i < order.length; i++) {
    const a = order[i - 1], b = order[i];
    assert.ok(b.shade.level >= a.shade.level && (b.shade.steps ?? 0) >= (a.shade.steps ?? 0) && (b.shade.reach ?? 0) >= (a.shade.reach ?? 0) && b.density >= a.density);
  }
  const { low, medium, high } = QUALITY;
  assert.ok(!low.shade.steps && !low.post);
  assert.ok(medium.shade.clip && medium.shade.steps <= 12 && !medium.shade.shadow && !medium.vol && !medium.gi);
  assert.ok(high.shade.clip && high.shade.shadow && high.vol && high.gi && high.ao && high.dof && high.bloom);
});

test('clutter gathers in repeatable clusters', () => {
  const make = () => clusters(rng(5), 10, [2, 4], 1, R => ({ x: R() * 20, z: R() * 20 }));
  const a = make(); assert.deepEqual(a, make());
  assert.ok(a.length >= 20 && a.length <= 40);
  assert.equal(clusters(rng(1), 5, [1, 1], 1, () => null).length, 0);
  assert.equal(pick(rng(2), { a: 0, b: 1 }), 'b');
});

test('rooms yield free floor, walls and lamps', () => {
  const room = pack('set_comms'), F = new Floor(-6, -5, 6, 5);
  for (const [m, s, c] of room.h.groups) if (!/glow|glass|screen/.test(m)) F.fill(room.pos, room.index, s, c);
  assert.ok(F.free(0, 0.6, 0.5), 'the stage is clear');
  assert.ok(!F.free(1.4, -3.1), 'a console stands here');
  assert.ok(F.edges().length > 5);
  const g = room.group('hull'), W = walls(room.pos, room.index, g.start, g.count);
  assert.ok(W.length > 8 && W.every(w => w.w >= 0.8 && Math.abs(Math.hypot(w.nx, w.nz) - 1) < 0.01));
  const l = room.group('glow'), L = fixtures(room.pos, room.index, l.start, l.count, 1, 0.3);
  assert.ok(L.length > 4 && L.some(f => f.y > 3));
});

test('marks laid on the canopy branch follow its upper surface', () => {
  const b = pack('bough'), g = b.group('bark'), top = topOf(b.pos, b.index, g.start, g.count, -2.5, -60, 2.5, 60, 0.2, -2.3);
  for (const z of [-40, -10, 0, 25]) { near(top(0, z), 0.1, 0.2, 'crown'); assert.ok(top(2, z) < -0.6 && top(-2, z) < -0.6, 'flanks fall away'); }
  assert.equal(topOf(b.pos, b.index, 0, 0, 0, 0, 1, 1, 0.5, -7)(0.3, 0.3), -7);
});
