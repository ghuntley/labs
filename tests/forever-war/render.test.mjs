import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MAPS, makeWorld } from '../../games/forever-war/js/maps.js';
import { World } from '../../games/forever-war/js/world.js';
import { PROPS } from '../../games/forever-war/js/proptable.js';
import { ENVS } from '../../games/forever-war/js/gfx/envs.js';
import { SKIES } from '../../games/forever-war/js/gfx/skydata.js';
import { TIERS, ORDER } from '../../games/forever-war/js/gfx/quality.js';
import { RELIEF, KIT_RELIEF, solidPars, solidMarch, kitPars, kitMarch } from '../../games/forever-war/js/gfx/relief.js';
import { SURFACES, Solids, SolidBatch, IDENTITY, FLAT, ROUND, curvature } from '../../games/forever-war/js/gfx/solids.js';
import { clutter, themeOf, grimeOf, DECAL, OUTLINES } from '../../games/forever-war/js/gfx/clutter.js';
import { fogOf, airOf, sourceOf, lampGlow, inSpace } from '../../games/forever-war/js/gfx/atmos.js';

const asset = p => existsSync(new URL(`../../games/forever-war/assets/${p}`, import.meta.url));
const worlds = Object.keys(MAPS).map(makeWorld);
const at = (x, y, z, r = 0) => [Math.cos(r), 0, -Math.sin(r), 0, 0, 1, 0, 0, Math.sin(r), 0, Math.cos(r), 0, x, y, z, 1];
const vec = (a, i, n = 3) => a.slice(i * n, i * n + n);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Every attribute is complete and finite, and every triangle faces along its normals.
function sound(b) {
  const n = b.count;
  for (const [k, w] of [['p', 3], ['n', 3], ['u', 2], ['c', 3], ['a', 4], ['b', 4], ['e', 4], ['f', 4]]) {
    assert.equal(b[k].length, n * w, k);
    assert.ok(b[k].every(Number.isFinite), `${k} is finite`);
  }
  assert.ok(b.i.length > 0 && b.i.length % 3 === 0);
  for (let t = 0; t < b.i.length; t += 3) {
    const [i, j, k] = b.i.slice(t, t + 3), face = cross(sub(vec(b.p, j), vec(b.p, i)), sub(vec(b.p, k), vec(b.p, i)));
    const nrm = [0, 1, 2].map(c => b.n[i * 3 + c] + b.n[j * 3 + c] + b.n[k * 3 + c]);
    assert.ok(dot(face, nrm) > 0, `triangle ${t / 3} faces outward`);
  }
}
// Flags of the face whose normal is `n`.
const flagsOf = (b, n) => { for (let i = 0; i < b.count; i++) if (dot(vec(b.n, i), n) > 0.99 && b.f[i * 4 + 2] === 0) return b.f[i * 4 + 1]; return -1; };

test('each graphics tier costs at least as much as the one below, and phones keep the essentials', () => {
  for (let i = 1; i < ORDER.length; i++) {
    const lo = TIERS[ORDER[i - 1]], hi = TIERS[ORDER[i]];
    for (const k of ['maxPx', 'shadow', 'bloom', 'ao', 'contact', 'gi', 'vol', 'dof', 'rays', 'tex', 'lights']) assert.ok(hi[k] >= lo[k], `${ORDER[i]} ${k}`);
    if (RELIEF[ORDER[i - 1]]) RELIEF[ORDER[i]].forEach((v, j) => assert.ok(v >= RELIEF[ORDER[i - 1]][j]));
  }
  assert.equal(RELIEF.min, null);
  const low = TIERS.low, high = TIERS.high;
  assert.ok(RELIEF.low[0] > 0 && low.ao && low.contact && low.vol && low.bloom);
  assert.ok(high.gi && high.dof && high.vol > 4 && RELIEF.high[1] > 0);
  for (const q of Object.values(RELIEF)) if (q) {
    for (const mode of [{ height: true, cut: true }, { height: true, cut: false }, { height: false, cut: false }]) assert.doesNotMatch(solidPars(q, mode) + solidMarch(mode), /undefined|NaN/);
    for (const K of Object.values(KIT_RELIEF)) assert.doesNotMatch(kitPars(q, K, 1024).glsl + kitMarch(!!K.round), /undefined|NaN/);
  }
});

test('every surface has its maps, and relief wherever it is marched', () => {
  for (const [m, s] of Object.entries(SURFACES)) {
    if (m === 'plain') continue;
    assert.ok(asset(`mat/${m}.webp`) && asset(`mat/${m}_n.webp`), m);
    assert.equal(asset(`mat/${m}_h.webp`), s.d > 0, `${m} height`);
  }
  for (const k in KIT_RELIEF) assert.ok(asset(`models/${k}_h.webp`), k);
  for (const f of ['grime.webp', 'decals.webp', 'decals_n.webp']) assert.ok(asset(f), f);
  for (const s in SKIES) assert.ok(asset(`sky/${s}.webp`), s);
  for (const W of worlds) {
    const used = W.geo.filter(g => ['box', 'cyl', 'ball', 'roof', 'ring', 'lathe', 'disc'].includes(g.k)).map(g => g.mat);
    const L = W.def.ground || {};
    for (const l of [L.a, L.b, L.c, L.d]) if (l) used.push(l.m || l);
    if (W.def.city?.m) used.push(W.def.city.m);
    for (const m of used) assert.ok(SURFACES[m] || m === 'glow' || m === 'glass', `${W.id}: ${m}`);
  }
  for (const [id, e] of Object.entries(ENVS)) for (const s of [e.sky?.sky, e.sky?.env, e.sky?.hdri]) if (s) assert.ok(SKIES[s], `${id}: ${s}`);
});

test('boxes, chamfered boxes, tubes and turned shapes are closed and face outward', () => {
  const plain = new SolidBatch(); plain.box(at(1, 0, 2, 0.4), 2, 1, 3, [1, 1, 1]); sound(plain); assert.equal(plain.i.length / 3, 12);
  const bev = new SolidBatch(); bev.box(at(1, 0, 2, 0.4), 2, 1, 3, [1, 1, 1], { bevel: 0.02, depth: 0.01 }); sound(bev); assert.equal(bev.i.length / 3, 44);
  // chamfering keeps the enclosed volume nearly whole and the mesh watertight
  let vol = 0; for (let t = 0; t < bev.i.length; t += 3) { const [a, b, c] = bev.i.slice(t, t + 3).map(i => vec(bev.p, i)); vol += dot(a, cross(b, c)) / 6; }
  assert.ok(vol < 6 && vol > 5.99, `volume ${vol}`);
  const tube = new SolidBatch(); tube.tube([0, 0, 0], [1, 3, 0.5], 0.5, 0.3, [1, 1, 1], { depth: 0.05, open1: true }); sound(tube); assert.ok(tube.cut);
  assert.equal(tube.f[0], ROUND);
  for (const [name, pts] of Object.entries(OUTLINES)) {
    const b = new SolidBatch(); b.turned(at(0, 0, 0, 1), pts, [1, 1, 1], { seg: 10, lump: name === 'sack' ? (a, t) => 1 + 0.1 * Math.sin(a * 3 + t * 5) : null }); sound(b);
  }
});

test('relief may cut free edges only, so joined walls show no cracks', () => {
  const S = new Solids(() => 0), m1 = at(0, 0, 0), m2 = at(2, 0, 0);
  const s1 = S.box(m1, 2, 2, 2); S.box(m2, 2, 2, 2);
  const b = new SolidBatch(); b.box(m1, 2, 2, 2, [1, 1, 1], { depth: 0.05, solids: S, self: s1 }); sound(b);
  // front face: u runs along +x and v runs down. Left and top are open; right is joined and the foot stands on the ground.
  assert.equal(flagsOf(b, [0, 0, 1]), 1 | 4);
  assert.equal(flagsOf(b, [0, 1, 0]), 1 | 4 | 8);
  const alone = new SolidBatch(); alone.box(IDENTITY, 1, 1, 1, [1, 1, 1], { depth: 0.05 }); assert.equal(flagsOf(alone, [0, 0, 1]), 15);
  const shut = new SolidBatch(); shut.box(IDENTITY, 1, 1, 1, [1, 1, 1], { depth: 0.05, open: false }); assert.equal(shut.cut, false);
  // relief never runs deeper than the solid is thick, and edge distances span the face
  const thin = new SolidBatch(); thin.box(IDENTITY, 4, 4, 0.04, [1, 1, 1], { depth: 0.09 });
  for (let i = 0; i < thin.count; i++) {
    assert.equal(thin.f[i * 4], FLAT);
    if (Math.abs(thin.n[i * 3 + 2]) > 0.9) { assert.ok(thin.b[i * 4 + 3] < 0.02); assert.ok(Math.abs(thin.e[i * 4] + thin.e[i * 4 + 1] - 4) < 1e-9); }
  }
});

test('curvature measures a sphere and ignores a plane', () => {
  const P = [], N = [], I = [], R = 2, n = 16;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, t = 0.3 + j / n * 2.5, d = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
    P.push(...d.map(v => v * R)); N.push(...d);
    if (i < n && j < n) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
  }
  for (const c of curvature(P, N, I)) assert.ok(Math.abs(c - 1 / R) < 0.05, `${c}`);
  assert.deepEqual([...curvature([0, 0, 0, 1, 0, 0, 0, 0, 1], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2])], [0, 0, 0]);
});

test('every place is dressed the same way each time, within budget, and the world is left alone', () => {
  const cells = new Set(Object.values(DECAL));
  for (const W of worlds) {
    assert.ok(themeOf(W), `${W.id} has a dressing theme`);
    const before = [W.geo.length, W.props.length, W.cols.length];
    const C = clutter(W, TIERS.ultra.scatter), again = clutter(W, TIERS.ultra.scatter);
    assert.deepEqual([W.geo.length, W.props.length, W.cols.length], before, W.id);
    assert.deepEqual(C.geo, again.geo); assert.deepEqual(C.decals, again.decals);
    assert.ok(C.geo.length + C.props.length + C.decals.length > 0, `${W.id} is dressed`);
    assert.ok(C.geo.length < 1500 && C.props.length < 600 && C.decals.length < 250, `${W.id}: ${C.geo.length} shapes, ${C.props.length} props, ${C.decals.length} decals`);
    const finishes = new Set(C.geo.map(g => `${g.mat}|${g.rough}|${g.metal}|${!!g.noshadow}`));
    assert.ok(finishes.size <= 12, `${W.id}: ${finishes.size} draw calls`);
    for (const g of C.geo) {
      assert.ok(SURFACES[g.mat] || g.mat === 'glow', `${W.id}: ${g.mat}`);
      assert.ok([g.x, g.y, g.z, g.r].every(Number.isFinite), W.id);
      if (g.k === 'box') assert.ok(g.w > 0 && g.h > 0 && g.d > 0, `${W.id} box`);
      else if (g.k === 'cyl') assert.ok(g.rad > 0 && g.h > 0, `${W.id} cyl`);
      else assert.ok(g.k === 'turned' && g.pts.length > 1, `${W.id} ${g.k}`);
      if (W.indoor) assert.ok(g.x > W.bounds[0] - 1.5 && g.x < W.bounds[2] + 1.5 && g.z > W.bounds[1] - 1.5 && g.z < W.bounds[3] + 1.5, `${W.id}: clutter outside the room`);
    }
    for (const p of C.props) assert.ok((PROPS[p.m] || p.m === 'bush') && p.s > 0 && Number.isFinite(p.x + p.y + p.z + p.r), `${W.id}: ${p.m}`);
    for (const d of C.decals) assert.ok(cells.has(d.cell) && d.w > 0 && d.h > 0 && d.a > 0 && d.a <= 1 && Number.isFinite(d.x + d.y + d.z + d.r), `${W.id} decal`);
    const less = clutter(W, TIERS.low.scatter), size = c => c.geo.length + c.props.length + c.decals.length;
    if (size(C) > 60) assert.ok(size(less) < size(C), `${W.id} thins out on low`);
    assert.equal(size(clutter(W, 0)), 0);
  }
  assert.ok(grimeOf(makeWorld('ward')) < grimeOf(makeWorld('wreck')));
});

test('every environment has bounded fog, haze, bounce and contact shadows', () => {
  for (const [id, e] of Object.entries(ENVS)) {
    const f = fogOf(e), power = (e.light || e.sky?.sun || [0, 0])[1], A = airOf(e, power, 0.5), exp = e.look?.exp ?? 1;
    assert.ok((f.d || 0) + (f.hd || 0) > 0, `${id} has depth fog`);
    for (const v of [...A.air, A.key, A.glow, A.shaft, A.contact, A.bounce]) assert.ok(Number.isFinite(v), id);
    assert.ok(A.key * A.air[0] * A.air[1] * exp <= 0.2, `${id}: haze stays subtle`);
    assert.ok(A.glow * exp <= 0.3 && A.contact <= 0.6, id);
    if (inSpace(e)) assert.equal(A.key + A.glow + A.bounce + A.contact, 0, id);
    else if (e.vacuum && !e.fog) assert.equal(A.key, 0, id);
    else if (power > 0) assert.ok(A.key > 0 && A.bounce > 0 && A.contact > 0, id);
  }
  assert.ok(airOf({ fog: { d: 0.01 } }, 3).key > airOf({ fog: { d: 0.001 } }, 3).key);
  assert.equal(lampGlow(0), 0); assert.equal(lampGlow(1e9, 10), 1.5);
});

test('only lamps with a visible source glow in the air', () => {
  const W = new World({ id: 't' });
  W.prop('streetlamp', 10, 0, { r: Math.PI / 2 }); W.emit('fire', -20, 0, 0);
  const s = sourceOf(W, { x: 12, y: 6, z: 0 });
  assert.ok(s && Math.abs(s.x - 11.9) < 0.01 && s.y > 6);
  assert.ok(sourceOf(W, { x: -20, y: 2, z: 1 }));
  assert.equal(sourceOf(W, { x: 50, y: 3, z: 50 }), null);
  assert.equal(sourceOf(W, { x: 12, y: 6, z: 0, fill: true }), null);
  const london = makeWorld('london');
  assert.ok(london.lights.every(l => sourceOf(london, l)));
});
