// Savings and relief for the tiers phones use: cheaper characters in shadow and reflection
// passes, the per-object opt-out from reflections, and shared trimming of crowded lights.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createLights } from '../../../games/the-matrix/gfx/lights.js';
import { createGlobals } from '../../../games/the-matrix/gfx/hook.js';
import { G, LIGHT_TEX_W, LIGHT_ROWS } from '../../../games/the-matrix/gfx/shaders.js';
import { QUALITY, qualityFor } from '../../../games/the-matrix/gfx/tiers.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';
import { severity, layersFor, cellsOf, fitGrid, plan } from '../../../games/the-matrix/gfx/lightshare.js';
import { createFigures, levelsOf, levelNow, coarser, shadowLevels, mirrorLevels, skipInMirror, limitCasters } from '../../../games/the-matrix/gfx/figures.js';
import { findOptedOut } from '../../../games/the-matrix/gfx/reflect.js';

// ---------------------------------------------------------------- lights
function rig(tier) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 400);
  camera.position.set(0, 1.6, 8); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  const g = createGlobals(), R = { scene, q: qualityFor(tier), settings: {}, debug: {} }, L = createLights(R, g);
  scene.add(L.group);
  const step = (dt = 0.016) => L.update(camera, dt, 0, new Map());
  const again = () => { L.cutN = -1; L.snap = true; step(); };
  return { L, step, again, g, R, camera };
}
const kept = L => { const k = L.active.filter(i => i.l).map(i => i.r / i.r0).sort((a, b) => a - b); return k[k.length >> 1]; };
const rangeOf = (L, l) => L.active.find(i => i.l === l).r;
// The lights the shader finds at a point, read the way mxCell does.
function lightsAt({ L, g }, x, y, z) {
  const [ox, oz, inv, n] = g.get(G.GRID), nt = g.get(G.LIGHTS)[1], [y0, ih, last] = g.get(G.LAYERS), d = L.tex.image.data;
  let at = Math.floor((z - oz) * inv) * n + Math.floor((x - ox) * inv);
  if (last > 0.5) at += Math.min(last, Math.max(0, Math.floor((y - y0) * ih))) * n * n;
  const out = [];
  for (let j = 0; j < nt * 4; j++) { const id = d[(LIGHT_ROWS * LIGHT_TEX_W + at * nt) * 4 + j]; if (!id) break; out.push(L.active[id - 1]); }
  return out;
}
const floors = (r, n = 6, gap = 30) => { const out = []; for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) out.push(r.L.add({ pos: [(i % 3) * 1.5 - 1.5, 2.5 + f * gap, (i / 3 | 0) * 1.5], intensity: 20, range: 12 })); return out; };

test('only low and medium take the savings', () => {
  for (const t of Object.keys(QUALITY)) {
    const want = t === 'low' || t === 'medium';
    assert.equal(!!QUALITY[t].shareTrim, want, t); assert.equal(!!QUALITY[t].leanFigures, want, t);
  }
});

test('lights on floors far apart stop starving each other', () => {
  for (const tier of ['low', 'medium']) {
    const r = rig(tier), ls = floors(r, tier === 'low' ? 5 : 6);
    r.R.debug.noshare = true; r.again();
    const before = kept(r.L); assert.ok(before < TUNE.trimSevere, `${tier} ${before}`);
    r.R.debug.noshare = false; r.again();
    assert.ok(r.L.trimInfo.layers > 1); assert.equal(kept(r.L), 1);
    const low = lightsAt(r, 0, 1, 0), high = lightsAt(r, 0, 31, 0);
    assert.equal(low.length, ls.length / 2); assert.ok(low.every(i => i.y < 8));
    assert.equal(high.length, ls.length / 2); assert.ok(high.every(i => i.y > 8));
    r.step(); assert.equal(kept(r.L), 1, 'holds between recomputations');
    // every light is found wherever it reaches
    for (const it of r.L.active) for (const dy of [-11, -6, 0, 6, 11]) assert.ok(lightsAt(r, it.x + 1, it.y + dy, it.z).includes(it));
    r.L.shareTrim = false; r.again();
    assert.equal(kept(r.L), before); assert.equal(r.g.get(G.LAYERS)[2], 0);
  }
});

test('a severe cut is shared and spares character keys', () => {
  const r = rig('medium');
  for (let i = 0; i < 12; i++) r.L.add({ pos: [(i % 4) * 2 - 3, 2.8, (i >> 2) * 2 - 2], intensity: i < 2 ? 200 : 30, range: 10 });
  const key = r.L.add({ type: 'spot', pos: [0, 2.4, -5], target: [0, 1.5, 0], intensity: 12, range: 12, angle: 1.1, only: 'chars' });
  const away = r.L.add({ pos: [0, 2.5, -22], intensity: 2, range: 6 });
  r.R.debug.noshare = true; r.again();
  const k0 = rangeOf(r.L, key), a0 = rangeOf(r.L, away);
  assert.ok(k0 < 2 && a0 < 6, `${k0} ${a0}`);
  r.R.debug.noshare = false; r.again();
  assert.equal(r.L.trimInfo.amount, 1);
  assert.ok(rangeOf(r.L, key) > k0 * 2, `${rangeOf(r.L, key)}`);
  assert.equal(rangeOf(r.L, away), 6, 'a light away from the crowd keeps its range');
  // nothing was dropped: each light is listed at points inside its range
  for (const it of r.L.active) for (const [dx, dz] of [[0, 0], [0.5, 0.3], [-0.6, 0.2], [0.1, 0.7]]) {
    const p = [it.x + dx * it.r, it.y - 0.3 * it.r, it.z + dz * it.r];
    if (it.co > -1.5) { p[0] = it.x + it.dx * it.r * 0.6; p[1] = it.y + it.dy * it.r * 0.6; p[2] = it.z + it.dz * it.r * 0.6; }
    assert.ok(lightsAt(r, ...p).includes(it));
  }
});

test('mild trimming and the upper tiers are left as they were', () => {
  const same = (tier, n, gap = 3) => {
    const r = rig(tier);
    for (let i = 0; i < n; i++) r.L.add({ pos: [(i % 5) * gap - 2 * gap, 3, (i / 5 | 0) * gap], intensity: 20, range: 12 });
    r.R.debug.noshare = true; r.again(); const a = r.L.active.map(i => i.r), k = kept(r.L);
    r.R.debug.noshare = false; r.again();
    assert.deepEqual(r.L.active.map(i => i.r), a, tier); assert.equal(r.L.trimInfo, null); assert.equal(r.g.get(G.LAYERS)[2], 0);
    return k;
  };
  const k = same('medium', 10, 5.5); assert.ok(k < 1 && k >= TUNE.trimMild, `${k}`);
  assert.ok(same('high', 30) < TUNE.trimSevere);
  same('ultra', 40);
  assert.equal(severity(1), 0); assert.equal(severity(0.1), 1);
  const mid = severity((TUNE.trimMild + TUNE.trimSevere) / 2); assert.ok(mid > 0.3 && mid < 0.7);
});

test('ranges grow back gently and snap on a cut', () => {
  const r = rig('medium'), ls = [];
  for (let i = 0; i < 14; i++) ls.push(r.L.add({ pos: [(i % 4) * 2 - 3, 2.8, (i >> 2) * 2 - 3], intensity: 20, range: 10 }));
  r.again(); const full = rangeOf(r.L, ls[0]);
  ls[0].shareK = 0.05; // as if it had been held shorter
  r.step(0.05); const k1 = rangeOf(r.L, ls[0]);
  for (let i = 0; i < 10; i++) r.step(0.05);
  const k2 = rangeOf(r.L, ls[0]); r.again();
  assert.ok(0.5 < k1 && k1 < k2 && k2 < full, `${[k1, k2, full]}`);
  assert.ok(Math.abs(rangeOf(r.L, ls[0]) - full) < 1e-9);
});

test('spots claim only the cells their cone reaches, and all of those', () => {
  const G = { ox: -32, oz: -32, cell: 2, n: 32, lay: { y0: -4, h: 2.5, n: 8 } };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let t = 0; t < 12; t++) {
    const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.7, rnd() - 0.5).normalize(), ang = 0.2 + rnd() * 1.2;
    const it = { x: rnd() * 6 - 3, y: rnd() * 8, z: rnd() * 6 - 3, dx: d.x, dy: d.y, dz: d.z, co: Math.cos(ang), l: {} };
    const r = 10, cells = new Set(cellsOf(G, it, r)), all = cellsOf(G, { ...it, co: -2 }, r).length;
    assert.ok(cells.size < all);
    for (let i = 0; i < 400; i++) {
      const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); if (v.dot(d) < it.co) continue;
      v.multiplyScalar(rnd() * r * 0.999).add(new THREE.Vector3(it.x, it.y, it.z));
      const k = Math.min(7, Math.max(0, Math.floor((v.y + 4) / 2.5)));
      assert.ok(cells.has(k * 1024 + Math.floor((v.z + 32) / 2) * 32 + Math.floor((v.x + 32) / 2)), `missed at angle ${ang}`);
    }
  }
  assert.equal(layersFor([{ x: 0, y: 2, z: 0, l: {} }, { x: 0, y: 3, z: 0, l: {} }]), null);
  const lay = layersFor([{ y: -30, l: {} }, { y: 60, l: {} }]); assert.ok(lay.n <= 12 && lay.y0 + lay.n * lay.h > 60);
});

test('a crowd of lights seen from afar, or too dense to separate, still resolves', () => {
  const G = { ox: -160, oz: -60, cell: 10, n: 32, lay: null };
  const mk = (i, x, z) => ({ x, y: 2.5, z, r: 2.5, r0: 8, dx: 0, dy: -1, dz: 0, co: -2, flags: 0, decay: 2, power: 10 + i, l: { priority: 1 } });
  const room = Array.from({ length: 14 }, (_, i) => mk(i, (i % 4) * 2.5, (i >> 2) * 2.5));
  const fit = fitGrid(G, room); assert.ok(fit.fitted && fit.cell < 3);
  const heap = Array.from({ length: 10 }, (_, i) => mk(i, 1, 1)); heap.push(mk(10, 18, 18));
  const { R } = plan({ ox: -24, oz: -24, cell: 1.5, n: 32, lay: null }, heap, 8, 1);
  assert.ok(Math.abs(R[0] - 2.5) < 0.1, 'a heap no trim can separate keeps the plain trim'); assert.equal(R[10], 8);
});

// ---------------------------------------------------------------- figures
function lodGeo(shared = true, sizes = [300, 120, 30]) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  if (!shared) { const idx = sizes.map(n => new THREE.Uint16BufferAttribute(new Uint16Array(n), 1)); geo.setIndex(idx[0]); return { geo, idx }; }
  const all = new Uint16Array(sizes.reduce((a, b) => a + b, 0)); let at = 0;
  const range = sizes.map(n => { const r = [at, n]; at += n; return r; });
  const L = { index: new THREE.BufferAttribute(all, 1), idx: range.map(([s, n]) => new THREE.BufferAttribute(all.subarray(s, s + n), 1)), range };
  geo.setIndex(L.index); geo.setDrawRange(...range[0]);
  return { geo, idx: L.idx, L };
}
function figure(scene, z, o = {}) {
  const root = new THREE.Group(); root.name = 'fig:x'; root.position.set(o.x || 0, 0, z); scene.add(root);
  const fig = { root, meshes: [], lods: [], height: 1.8, rec: { lead: !!o.lead }, sockets: { handR: new THREE.Object3D() } };
  root.add(fig.sockets.handR);
  const add = (name, geo, cast = true) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.name = name; m.castShadow = cast; root.add(m); fig.meshes.push(m); return m; };
  fig.headPart = lodGeo(o.shared); add('head', fig.headPart.geo);
  const w = lodGeo(o.shared); fig.lods.push(w); add('wear', w.geo);
  for (const n of ['eyes', 'mouth', 'lashes']) add(n, new THREE.BufferGeometry(), false);
  return fig;
}
function stage(tier = 'medium') {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 200);
  camera.position.set(0, 1.6, 0); camera.lookAt(0, 1.6, -10); camera.updateMatrixWorld();
  const R = { scene, q: qualityFor(tier), debug: {} }; let around = null;
  const F = createFigures(R, fn => { around = fn; }), figs = new Map();
  const add = (z, o = {}) => { const fig = figure(scene, z, o), a = { id: 'a' + figs.size, alive: true, data: {}, team: 'foe', ...o.a }; figs.set(a, { fig, held: {} }); return fig; };
  // what one pass draws of each mesh: indices, or nothing
  const drawn = (shadow) => {
    const out = new Map();
    scene.traverseVisible(m => {
      if (!m.isMesh || (shadow && !m.castShadow)) return;
      const next = (c, s, g) => out.set(m, Math.min(g.drawRange.count, g.index ? g.index.count - g.drawRange.start : 0));
      m.onBeforeShadow();
      if (around) around(next, null, camera, scene, m.geometry, m.material, m, null); else next(camera, scene, m.geometry);
      m.onAfterShadow();
    });
    return out;
  };
  const tile = { texel: 0.015, light: new THREE.DirectionalLight(), rect: [0, 0, 1024] };
  const shadow = (t = tile) => { F.update(figs, {}, camera, false); F.shadow(t); const d = drawn(true); F.end(); return d; };
  const mirror = clear => { F.update(figs, {}, camera, false); F.mirror(camera, clear); const d = drawn(false); F.end(); return d; };
  return { F, R, scene, camera, figs, add, drawn, shadow, mirror, tile };
}
const part = (fig, n) => fig.meshes.find(m => m.name === n);

test('levels of detail are read from either layout and only ever coarsened', () => {
  for (const shared of [true, false]) {
    const p = lodGeo(shared), lv = levelsOf(p.geo, p);
    assert.equal(levelNow(p.geo, lv), 0);
    assert.equal(coarser(lv, 0, 2), 2); assert.equal(coarser(lv, 2, 1), 2);
    if (shared) p.geo.setDrawRange(5, 10); else p.geo.setIndex(new THREE.Uint16BufferAttribute([0, 1, 2], 1));
    assert.equal(levelNow(p.geo, lv), -1);
  }
  const p = lodGeo(true, [300, 120, 0]); assert.equal(coarser(levelsOf(p.geo, p), 0, 2), 1, 'an empty level is skipped');
  p.geo.userData.part = { L: p.L }; assert.equal(levelsOf(p.geo).n, 3);
});

test('shadows use coarser bodies and keep close faces whole', () => {
  for (const shared of [true, false]) {
    const s = stage(), near = s.add(-1.5, { lead: true }), mid = s.add(-4.5, { lead: true }), far = s.add(-12, { lead: true }), back = s.add(4, { lead: true });
    const d = s.shadow();
    assert.equal(d.get(part(near, 'head')), 300); assert.equal(d.get(part(near, 'wear')), 120);
    assert.equal(d.get(part(mid, 'head')), 120); assert.equal(d.get(part(mid, 'wear')), 120);
    assert.equal(d.get(part(far, 'wear')), 30); assert.equal(d.get(part(back, 'head')), 30, 'out of view');
    assert.equal(s.drawn(true).get(part(far, 'wear')), 300, 'the main view is untouched');
    assert.equal(s.shadow({ ...s.tile, texel: 0.08 }).get(part(near, 'head')), 30, 'coarse cascades');
  }
  assert.deepEqual(shadowLevels({ dist: 1, seen: true, lead: true }, 0.04), [1, 1]);
  const hi = stage('high'), f = hi.add(-12); assert.equal(hi.shadow().get(part(f, 'wear')), 300);
});

test('reflections skip small parts', () => {
  const s = stage(), f = s.add(-3, { lead: true });
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.02)), bag = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.4));
  f.sockets.handR.add(phone, bag);
  let d = s.mirror(false);
  assert.ok(!d.has(part(f, 'eyes')) && !d.has(part(f, 'mouth')) && !d.has(part(f, 'lashes')) && !d.has(phone));
  assert.ok(d.has(bag)); assert.equal(d.get(part(f, 'wear')), 120);
  assert.ok(part(f, 'eyes').visible && phone.visible);
  d = s.mirror(true); assert.ok(d.has(part(f, 'eyes')) && !d.has(part(f, 'lashes')), 'a clear mirror keeps eyes up close');
  part(f, 'eyes').userData.noReflect = false; assert.ok(s.mirror(false).has(part(f, 'eyes')));
  assert.deepEqual(mirrorLevels({ dist: 20, lead: true }, false), [2, 2]);
  assert.ok(skipInMirror('lens', { dist: 20, lead: true }, false));
  // shadows drawn from inside the mirrored pass see their own choices
  s.F.update(s.figs, {}, s.camera, false); s.F.mirror(s.camera, false);
  const back = s.F.suspend(); assert.ok(phone.visible);
  s.F.shadow(s.tile); assert.equal(s.drawn(true).get(part(f, 'head')), 120); s.F.end(); back();
  assert.ok(!phone.visible); assert.equal(s.drawn(false).get(part(f, 'head')), 30);
  s.F.end(); assert.ok(phone.visible);
});

test('crowded scenes limit how many distant extras cast shadows', () => {
  const crowd = n => Array.from({ length: n }, (_, i) => ({ extra: true, casts: true, dist: 3 + i * 2, seen: true, alive: true, was: true }));
  assert.equal(limitCasters(crowd(TUNE.figCrowd)), 0);
  const c = crowd(14); c[13].extra = false;
  const lost = limitCasters(c);
  assert.ok(lost > 0 && c[13].cast, 'leads always cast');
  assert.ok(c.filter(f => f.dist * 0.85 < TUNE.figKeepNearM).every(f => f.cast));
  assert.equal(c.filter(f => f.extra && f.cast && f.dist * 0.85 >= TUNE.figKeepNearM).length, TUNE.figFarCasters);
  assert.ok(limitCasters(crowd(14), 1) > lost);
  const s = stage(); for (let i = 0; i < 12; i++) s.add(-4 - i * 2);
  s.shadow(); assert.ok(s.F.info.dropped > 0);
  for (const { fig } of s.figs.values()) assert.ok(fig.root.visible);
});

test('choices made by set code stand', () => {
  // finale's trimFigures marks the figures it manages
  let s = stage(); const fs = Array.from({ length: 12 }, (_, i) => s.add(-4 - i * 2));
  fs[0].root.userData.finCast = true; part(fs[1], 'wear').castShadow = false;
  let d = s.shadow();
  assert.equal(s.F.info.dropped, 0); assert.ok(s.F.info.managed);
  assert.ok(!d.has(part(fs[1], 'wear')) && !part(fs[1], 'wear').castShadow);
  assert.equal(d.get(part(fs[11], 'wear')), 30);
  // rescue's budget picks levels in its own hooks
  s = stage(); const f = s.add(-12, { lead: true }), m = part(f, 'wear'), w = f.lods[0];
  m.onBeforeShadow = () => w.geo.setDrawRange(...w.L.range[1]); m.onAfterShadow = () => w.geo.setDrawRange(...w.L.range[0]);
  d = s.shadow();
  assert.equal(d.get(m), 120, 'the level it asked for is drawn'); assert.equal(d.get(part(f, 'head')), 300, 'and nothing else is changed');
  assert.ok(s.mirror(false).has(part(f, 'eyes')));
  // opt-outs
  s = stage(); const k = s.add(-12); k.root.userData.keepDetail = true;
  assert.equal(s.shadow().get(part(k, 'wear')), 300);
  delete k.root.userData.keepDetail; s.F.env = { leanFigures: false };
  assert.equal(s.shadow().get(part(k, 'wear')), 300);
});

test('figures are found without a list when their geometry carries levels', () => {
  const s = stage(), f = s.add(-12); f.lods[0].geo.userData.part = { L: f.lods[0].L };
  s.F.update(undefined, undefined, s.camera, false); s.F.shadow(s.tile);
  assert.equal(s.drawn(true).get(part(f, 'wear')), 30); s.F.end();
});

test('objects opt out of reflections', () => {
  const root = new THREE.Group(), a = new THREE.Group(), b = new THREE.Mesh(), c = new THREE.Mesh(), e = new THREE.Mesh();
  a.userData.noReflect = true; a.add(b); c.userData.norefl = 1; root.add(a, c, e);
  assert.deepEqual(findOptedOut(root), [a, c]);
});
