import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import * as G from '../../games/earth/js/geo.js';
import * as F from '../../games/earth/js/field.js';
import { Terrain, sampleGrid, splitDist } from '../../games/earth/js/terrain.js';
import { SourceStore, plan } from '../../games/earth/js/sources.js';
import { PACKS } from '../../games/earth/js/packindex.js';
import { packLayers, PackStore } from '../../games/earth/js/packs.js';
import { sunDir, moonDir, timeForSun, scenicTime } from '../../games/earth/js/astro.js';
import { SITES } from '../../games/earth/js/sites.js';
import { perspective } from '../../games/earth/js/mat.js';
import { T } from '../../games/earth/js/tuning.js';
import { loadWorld, loadPack, data } from './world.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (±${tol})`);
const cfg = { S: 32, C: 64 };

test('the planet is the WGS 84 ellipsoid in metres', () => {
  near(G.len(G.surface(G.dirDeg(0, 0))), 6378137, 1e-6);
  near(G.len(G.surface(G.dirDeg(90, 0))), 6356752.314245, 1e-5);
  // one degree of longitude on the equator
  near(G.dist(G.surface(G.dirDeg(0, 0)), G.surface(G.dirDeg(0, 1))), 111318, 2);
  for (const [la, lo, h] of [[0, 0, 0], [46, 7.6, 4478], [-33.9, 151.2, 2], [89.9, -120, 3e7], [-60, 179.9, 0.5]]) {
    const n = G.dirDeg(la, lo), q = G.geodetic(G.surface(n, h));
    near(q.h, h, 1e-3, 'height');
    assert.ok(G.angleBetween(q.n, n) < 1e-9);
  }
});

test('headings run clockwise from north', () => {
  const n = G.dirDeg(30, 40);
  assert.ok(G.latOf(G.travel(n, G.headingDir(n, 0), 1000)) > G.latOf(n));
  assert.ok(G.lonOf(G.travel(n, G.headingDir(n, Math.PI / 2), 1000)) > G.lonOf(n));
  near(G.headingOf(n, G.headingDir(n, 2.1)), 2.1, 1e-9);
  near(G.groundDist(n, G.travel(n, G.east(n), 12345)), 12345, 1e-3);
});

test('cube faces tile the sphere without gaps', () => {
  for (let f = 0; f < 6; f++) {
    const [N, U, V] = G.FACES[f];
    assert.deepEqual(G.cross(U, V).map((v) => v + 0), N);
    for (const [s, t] of [[0, 0], [0.7, -0.3], [-0.99, 0.95]]) {
      const c = G.dirCube(G.cubeDir(f, s, t));
      assert.equal(c.face, f); near(c.s, s, 1e-9); near(c.t, t, 1e-9);
    }
  }
  // every edge midpoint is shared with exactly one other face
  const mids = [];
  for (let f = 0; f < 6; f++) for (const [s, t] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) mids.push(G.cubeDir(f, s, t));
  for (const m of mids) assert.equal(mids.filter((o) => G.dist(o, m) < 1e-9).length, 2);
});

test('bundled elevation matches real geography', async () => {
  const w = await loadWorld(), h = (la, lo) => F.globalHeight(w, la * G.DEG, lo * G.DEG);
  assert.ok(h(33, 88) > 4000, 'Tibet');
  assert.ok(h(72, -40) > 2500, 'Greenland');
  assert.ok(h(-3, -62) < 300 && h(-3, -62) > -50, 'Amazon');
  assert.ok(h(0, -140) < -3000, 'Pacific');
  assert.ok(h(-80, 90) > 2500, 'Antarctica');
});

test('bundled data stays small and covers every site', async () => {
  let total = 0;
  for (const dir of ['', 'sites/']) for (const f of readdirSync(data(dir))) { const s = statSync(data(dir + f)); if (s.isFile()) total += s.size; }
  assert.ok(total < 6e6, `${total} bytes`);
  assert.deepEqual(PACKS.map((p) => p[0]), SITES.map((s) => s.id));
  for (const s of SITES) {
    const p = await loadPack(s.id), m = p.dem.at(-1);
    const x = G.mercX(s.lon * G.DEG) * m.scale - m.px, y = G.mercY(s.lat * G.DEG) * m.scale - m.py;
    assert.ok(x > 0 && y > 0 && x < m.w && y < m.h, s.id);
    assert.ok(m.dem.every(Number.isFinite));
  }
  const peak = (await loadPack('everest')).dem.at(-1).dem.reduce((a, b) => Math.max(a, b));
  assert.ok(peak > 8000 && peak < 8900, `Everest ${peak}`);
});

const vertex = (t, i, j, k = 0) => [0, 1, 2].map((c) => { const o = (j * F.GV + i) * 6; return t.center[c] + t.verts[o + c] + t.verts[o + 3 + c] * k; });

test('neighbouring tiles share their edges exactly', async () => {
  const w = await loadWorld();
  const at = G.tileAt(G.dirDeg(46, 8), 11);
  const a = F.buildTile(w, at, null, null, cfg), b = F.buildTile(w, { ...at, x: at.x + 1 }, null, null, cfg), c = F.buildTile(w, { ...at, y: at.y + 1 }, null, null, cfg);
  for (let k = 0; k < F.GV; k++) {
    near(a.heights[k * F.GV + F.G], b.heights[k * F.GV], 0.05);
    assert.ok(G.dist(vertex(a, F.G, k), vertex(b, 0, k)) < 0.1);
    assert.ok(G.dist(vertex(a, k, F.G), vertex(c, k, 0)) < 0.1);
  }
  // across a cube edge: face 0's right edge meets face 5's left edge
  const l = F.buildTile(w, { face: 0, level: 6, x: 63, y: 20 }, null, null, cfg), r = F.buildTile(w, { face: 5, level: 6, x: 0, y: 20 }, null, null, cfg);
  for (let k = 0; k < F.GV; k += 8) assert.ok(G.dist(vertex(l, F.G, k), vertex(r, 0, k)) < 1);
  assert.deepEqual(F.buildTile(w, at, null, null, cfg).heights, a.heights);
});

test('a fully morphed child lies on its parent', async () => {
  const w = await loadWorld();
  const at = G.tileAt(G.dirDeg(28, 87), 10), p = F.buildTile(w, at, null, null, cfg);
  const c = F.buildTile(w, { face: at.face, level: 11, x: at.x * 2 + 1, y: at.y * 2 }, null, p.heights, cfg);
  const h = F.G / 2;
  assert.ok(G.dist(vertex(c, 0, 0, 1), vertex(p, h, 0)) < 0.05);
  assert.ok(G.dist(vertex(c, F.G, F.G, 1), vertex(p, F.G, h)) < 0.05);
  assert.ok(G.dist(vertex(c, 1, 1, 1), G.mix3(vertex(p, h, 0), vertex(p, h + 1, 1), 0.5)) < 0.05);
  assert.ok(G.dist(vertex(c, 3, 2, 1), G.mix3(vertex(p, h + 1, 1), vertex(p, h + 2, 1), 0.5)) < 0.05);
  // morphing finishes before the parent takes over, and children are whole before they split
  for (const k of [1.3, 1.7, 2.3, 2.6]) assert.ok(splitDist(10, k) * T.morphStartRatio > splitDist(11, k));
});

test('an upgraded tile remembers the surface it replaces', async () => {
  const w = await loadWorld();
  const at = G.tileAt(G.dirDeg(46, 8), 12), a = F.buildTile(w, at, null, null, cfg);
  const from = a.heights.map((v) => v + 25);
  const b = F.buildTile(w, { ...at, from }, null, null, cfg);
  near(Math.hypot(b.settle[0], b.settle[1], b.settle[2]), 25, 0.01);
  assert.deepEqual(b.verts, a.verts);
});

test('site packs shape the offline terrain', async () => {
  const w = await loadWorld(), p = await loadPack('matterhorn');
  const at = G.tileAt(G.dirDeg(45.9763, 7.6586), 11);
  const layers = packLayers([p], F.tileFrame(at.face, at.level, at.x, at.y), cfg);
  assert.ok(layers.dem.length > 0);
  const t = F.buildTile(w, at, layers, null, cfg);
  assert.ok(t.hmax > 4000 && t.hmax < 4800, `${t.hmax}`);
  assert.ok(t.hmax - t.hmin > 1000);
  const store = new PackStore(async () => { throw new Error('gone'); });
  assert.equal(await store.get('matterhorn').done, null);
});

test('grid sampling follows the mesh', () => {
  const h = new Float32Array(F.GV * F.GV).map((_, i) => (i % F.GV) + 2 * ((i / F.GV) | 0));
  near(sampleGrid(h, 0.5, 0.25), 32, 1e-5);
  near(sampleGrid(h, 1, 1), 96, 1e-5);
  assert.equal(F.gridIndices().length, F.G * F.G * 6 + 4 * F.G * 6);
});

test('flat plateaus read as lakes and zero as sea', () => {
  const N = 32, dem = new Float32Array(N * N).map((_, i) => ((i % N) < 8 ? 0 : (i % N) < 24 ? 300 : 300 + i));
  const { water, lake } = F.classifyWater(dem, N, N);
  assert.equal(water[16 * N + 2], 255); assert.equal(lake[16 * N + 16], 255); assert.equal(lake[16 * N + 28], 0);
});

function fakeTerrain(w, maxLevel = 9) {
  const jobs = [];
  let live = 0;
  const worker = { postMessage(m) { if (m.type === 'build') jobs.push(m); } };
  const gpu = { create: () => (live++, {}), destroy: () => live-- };
  const t = new Terrain({ gpu, workers: [worker], cfg: { ...cfg, maxLevel, split: 1.3, cache: 150 }, stream: false });
  const pump = (cam, n = 400) => {
    for (let i = 0; i < n; i++) {
      t.update(cam, null, 0.1);
      for (const m of jobs.splice(0)) worker.onmessage({ data: { ...F.buildTile(w, m, null, m.parent, cfg), type: 'tile', id: m.id, complete: true } });
      if (t.settled && i > 3) break;
    }
  };
  return { t, pump, live: () => live };
}

test('level of detail refines near the camera and covers the globe once', async () => {
  const w = await loadWorld(), { t, pump, live } = fakeTerrain(w, 8);
  const n = G.dirDeg(10, 20);
  pump(G.surface(n, 2e7));
  assert.ok(t.levelAt(n) <= 3);
  const area = t.draw.reduce((s, d) => s + 1 / 4 ** d.level, 0);
  assert.ok(area > 1.5 && area <= 6 + 1e-9);
  pump(G.surface(n, 30000));
  assert.equal(t.levelAt(n), 8);
  assert.ok(Number.isFinite(t.heightAt(n)));
  const keys = new Set(t.draw.map((d) => d.key));
  for (const d of t.draw) for (let p = d.parent; p; p = p.parent) assert.ok(!keys.has(p.key));
  assert.ok(t.draw.every((d) => d.arrive >= 0 && d.arrive <= 1));
  // wandering off releases what was left behind
  t.cfg.cache = 60;
  const far = G.surface(G.dirDeg(-10, -160), 2e7);
  for (let i = 0; i < 200; i++) t.update(far, null, 0.1);
  assert.ok(t.levelAt(n) < 8);
  assert.equal(live(), t.count);
});

test('streamed sources are bounded and failures back off', async () => {
  const fr = (la, lo, l) => { const a = G.tileAt(G.dirDeg(la, lo), l); return F.tileFrame(a.face, a.level, a.x, a.y); };
  assert.equal(plan('dem', fr(10, 10, 2), 100), null);
  assert.equal(plan('dem', fr(89, 10, 10), 100), null);
  for (const l of [6, 10, 14, 18]) {
    const p = plan('img', fr(45, 179.99, l), 248);
    assert.ok(p && p.z <= 12 && (p.x1 - p.x0 + 1) * (p.y1 - p.y0 + 1) <= 9);
  }
  let calls = 0;
  const down = new SourceStore({ fetcher: async () => { calls++; throw new Error('offline'); } });
  await Promise.all([0, 1, 2, 3, 4, 5].map((i) => down.request('dem', 5, i, 3).done));
  assert.equal(down.available, false);
  await down.request('dem', 5, 9, 3).done;
  assert.ok(calls <= 6);

  const px = new Uint8ClampedArray(512 * 512 * 4);
  for (let i = 0; i < 512 * 512; i++) { px[i * 4] = 128 + 1; px[i * 4 + 1] = i % 200; }
  const up = new SourceStore({ limit: 4, fetcher: async (u) => (u.includes('/0/') ? { status: 404 } : { ok: true, status: 200, blob: async () => null }) });
  up.decode = async () => px;
  assert.equal((await up.request('dem', 6, 0, 5).done).state, 'empty');
  const p = plan('dem', fr(46, 8, 10), 96);
  await Promise.all(up.entries(p, 0).map((e) => e.done));
  const m = up.mosaic(p);
  assert.ok(m.dem[0] >= 256 && m.dem[0] < 456);
  assert.equal(up.cachedPlan({ ...p, z: p.z + 1, x0: p.x0 * 2, x1: p.x1 * 2 + 1, y0: p.y0 * 2, y1: p.y1 * 2 + 1 }).z, p.z);
});

test('the sun stands where it should', () => {
  const [la, lo] = G.latLonDeg(sunDir(Date.UTC(2027, 5, 21, 12)));
  near(la, 23.44, 0.1); near(lo, 0, 1.5);
  near(G.latLonDeg(sunDir(Date.UTC(2027, 2, 20, 18)))[1], -90, 3);
  near(G.len(moonDir(Date.UTC(2027, 0, 1))), 1, 1e-9);
  const n = G.dirDeg(40, -100), day = Date.UTC(2027, 3, 10);
  near(Math.asin(G.dot(sunDir(timeForSun(day, n, 20, true)), n)) / G.DEG, 20, 1.5);
  for (const s of SITES) {
    const m = G.dirDeg(s.lat, s.lon);
    for (const d of [Date.UTC(2027, 0, 1), Date.UTC(2027, 6, 1)]) assert.ok(G.dot(sunDir(scenicTime(d, m, s.heading * G.DEG, s.sunEl)), m) > 0.05, s.id);
  }
});

test('reversed depth keeps order from a metre to sixty thousand kilometres', () => {
  const P = perspective(1, 1.5, 0.05, 1e9, true);
  const z = (d) => Math.fround((P[10] * -d + P[14]) / d);
  let prev = Infinity;
  for (let d = 0.1; d < 1e8; d *= 1.01) { const v = z(d); assert.ok(v < prev && v > 0); prev = v; }
});
