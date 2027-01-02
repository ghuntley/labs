import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const G = new URL('../../../games/shrek-the-third/', import.meta.url).pathname;
const V = await import(G + 'core/vocab.js');
const { MANIFEST } = await import(G + 'world/manifest.js');
const { SIZES } = await import(G + 'world/sizes.js');
const { EXTRA, ALIASES } = await import(G + 'world/extra.js');
const L = await import(G + 'world/layout.js');
const { THEMES, parseList, parseDecals, themeOf, THEME_ALIAS } = await import(G + 'world/themes.js');
const { planClutter, planDecals, corridors, segDist } = await import(G + 'world/place.js');
const { DECAL_CELLS, DECAL_GRID } = await import(G + 'world/decalcells.js');
const { resolveId, LIB } = await import(G + 'gfx/library.js');
const { Collide } = await import(G + 'core/collide.js');

// Header of every model in the bundles.
const models = new Map();
for (const f of readdirSync(G + 'assets/world').filter(f => f.endsWith('.glb'))) {
  const b = readFileSync(G + 'assets/world/' + f), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  for (const i of J.scenes[0].nodes) { const n = J.nodes[i]; models.set(n.name, { ...n.extras, parts: (n.children || []).map(c => J.nodes[c]) }); }
}
const name = (k, i = 0) => k + (MANIFEST[k].v[i] ? '.' + MANIFEST[k].v[i] : '');

test('every prop, held item and pickup has a model', () => {
  for (const k of [...V.PROPS, ...EXTRA.PROPS, 'coin', 'secret', 'heart']) assert.ok(MANIFEST[k], k);
  for (const k of [...V.HELD, ...EXTRA.HELD]) assert.ok(MANIFEST['h_' + k], k);
  for (const k in MANIFEST) MANIFEST[k].v.forEach((_, i) => assert.ok(models.get(name(k, i))?.parts.length, name(k, i)));
  for (const [a, b] of Object.entries(ALIASES)) { const [k, v] = b.split(':'), e = MANIFEST[k] || MANIFEST['h_' + k] || MANIFEST['c_' + k]; assert.ok(e, a); if (v) assert.ok(e.v.includes(v), b); }
});

test('trees, houses and rocks come in several variants with LODs', () => {
  for (const k of ['oak', 'pine', 'birch', 'house', 'house_tall', 'shopfront', 'boulder', 'rocks', 'bush']) { assert.ok(MANIFEST[k].v.length >= 2, k); }
  for (const k of ['oak', 'pine', 'house', 'boulder']) assert.ok(models.has(name(k) + '@1'), k + ' lod');
});

test('default models stay close to their nominal size and stand on the ground', () => {
  const grown = /tree|oak|pine|birch|willow|cypress|palm|bush|hedge|fern|lilypad/, sunk = /castle_far|ship|bridge/;
  for (const k of V.PROPS) {
    const m = models.get(name(k)), [w, h, d] = SIZES[k];
    const ext = [m.hi[0] - m.lo[0], m.hi[1] - Math.max(0, m.lo[1]), m.hi[2] - m.lo[2]];
    if (sunk.test(k)) continue;
    assert.ok(m.lo[1] < 0.15 && m.lo[1] > (grown.test(k) ? -0.8 : -0.15), `${k} base at ${m.lo[1]}`);
    assert.ok(ext[1] > h * (grown.test(k) || k === 'bench' ? 0.3 : 0.6) && ext[1] < h * 1.6 + 0.1, `${k} height ${ext[1]} vs ${h}`);
    assert.ok(Math.max(ext[0], ext[2]) < Math.max(w, d) * (grown.test(k) ? 2.2 : 1.6) + 0.15, `${k} footprint ${ext} vs ${w}x${d}`);
  }
});

test('moving parts and marks are well formed', () => {
  const marks = new Set(['fire', 'torch', 'candle', 'light', 'cloth', 'water', 'fountain', 'steam', 'chimney', 'glow', 'sparkles', 'smoke', 'embers']);
  for (const [n, m] of models) {
    for (const [t, list] of Object.entries(m.marks)) for (const mk of list) { assert.ok(mk.info || marks.has(t), `${n}: ${t}`); assert.ok(mk.p.every(Number.isFinite), n); }
    for (const p of m.parts.slice(1)) assert.ok(['hinge', 'slide', 'spin', 'sway', 'wheel', 'show', 'none'].includes(p.extras.kind || 'hinge'), `${n}.${p.name}`);
    if (m.marks.cloth && !n.includes('@')) assert.ok(m.parts.some(p => p.name === 'cloth'), n);
  }
  for (const k of ['door', 'door_grand', 'gate', 'chest', 'chest_treasure', 'wardrobe']) assert.ok(models.get(name(k)).parts.length > 1, k);
});

test('assets fit the budget', () => {
  const d = G + 'assets/world', total = readdirSync(d).reduce((s, f) => s + statSync(join(d, f)).size, 0);
  assert.ok(total < 16 * 1048576, `${total} bytes`);
  for (const f of ['CREDITS.md', 'foliage.webp', 'pictures.webp', 'decals.webp', 'decals_n.webp']) assert.ok(existsSync(join(d, f)), f);
});

test('bounds and keep-out shapes', () => {
  assert.deepEqual(L.rectOf({ bounds: [5, 5, -5, -5] }), [-5, -5, 5, 5]);
  assert.deepEqual(L.rectOf({ bounds: [-1, 0, -2, 3, 9, 4] }), [-1, -2, 3, 4]);
  assert.deepEqual(L.rectOf({ center: [10, 0, 0], radius: 2 }), [8, -2, 12, 2]);
  const out = L.keepOutFn([[0, 0, 2], [10, 10, 12, 12], { path: [[-20, 0], [-20, 20]], width: 2 }, { pos: [30, 0, 0], r: 1 }]);
  assert.ok(out(1, 0) && out(11, 11) && out(-20.5, 10) && out(30, 0.5));
  assert.ok(!out(5, 5) && !out(2.5, 0)); assert.ok(out(2.5, 0, 1));
});

test('heightfield sampling matches the surface', () => {
  const f = (x, z) => x * 0.5 + z * 0.25, F = new L.Field([0, 0, 10, 20], f, 10, 20);
  assert.ok(Math.abs(F.at(3.3, 7.7) - f(3.3, 7.7)) < 1e-4);
  assert.ok(Math.abs(F.slope(5, 5) - Math.atan(Math.hypot(0.5, 0.25)) * 180 / Math.PI) < 0.1);
  const H = new L.Field([0, 0, 10, 10], (x) => (x > 5 ? null : 2), 10);
  assert.ok(H.hole && H.H.every(v => v === 2));
});

test('terrain layers follow slope, height and painted shapes', () => {
  const h = (x) => (x < 0 ? 0 : x * 1.5), F = new L.Field([-40, -40, 40, 40], h, 80);
  const S = L.bakeSplat({ layers: ['grass', { mat: 'rock', slope: [35, 90] }, { mat: 'snow', above: 45, soft: 2 }, { mat: 'dirt', path: [[-20, -40], [-20, 40]], width: 4 }, { mat: 'cobble', circle: [-8, 20, 4] }] }, F, 128, resolveId);
  assert.equal(S.matAt(-32, 0), 'grass'); assert.equal(S.matAt(15, 0), 'rock'); assert.equal(S.matAt(38, 0), 'snow');
  assert.equal(S.matAt(-20, -10), 'dirt'); assert.equal(S.matAt(-8, 20), 'cobble');
  for (let i = 0; i < S.w.length; i += S.M) { let s = 0; for (let k = 0; k < S.M; k++) s += S.w[i + k]; assert.ok(Math.abs(s - 1) < 1e-3); }
  assert.ok(S.cover(-32, 0, L.isGreen) > 0.9);
});

test('terrain accepts loose spellings and every preset', () => {
  const F = new L.Field([-50, -50, 50, 50], (x, z) => Math.sin(x * 0.1) * 6 + z * 0.2, 50);
  for (const preset in L.PRESETS) { for (const l of L.PRESETS[preset]) assert.ok(LIB[l.mat], l.mat); const S = L.bakeSplat({ preset, water: 0 }, F, 32, resolveId); assert.ok(S.layers.length >= 1, preset); }
  assert.equal(L.bakeSplat({ mat: 'grass', auto: false }, F, 16, resolveId).M, 1);
  assert.ok(L.bakeSplat({ mat: 'grass' }, F, 32, resolveId).layers.some(l => l.id === 'rock'));
  const P = L.bakeSplat({ paint: x => (x < 0 ? 'sand' : 'mud') }, F, 32, resolveId); assert.equal(P.matAt(-30, 0), 'sand'); assert.equal(P.matAt(30, 0), 'mud');
  const O = L.bakeSplat({ mat: 'grass', layers: { dirt: x => (x > 0 ? 1 : 0) } }, F, 32, resolveId); assert.equal(O.matAt(30, 0), 'dirt'); assert.equal(O.matAt(-30, 0), 'grass');
  const data = new Uint8Array(4 * 4 * 4); for (let i = 0; i < 16; i++) data[i * 4 + (i % 4 < 2 ? 0 : 1)] = 255;
  const I = L.bakeSplat({ layers: ['grass', 'sand'], splat: { data, width: 4, height: 4 } }, F, 16, resolveId); assert.equal(I.matAt(-45, 0), 'grass'); assert.equal(I.matAt(45, 0), 'sand');
  assert.ok(L.bakeSplat({ layers: ['grass', 'dirt', 'rock'] }, F, 32, resolveId).M >= 2);
});

const sizeOf = (kind, v) => {
  const e = MANIFEST[kind]; if (!e) return null; const vi = typeof v === 'number' ? v % e.v.length : Math.max(0, e.v.indexOf(v)), m = models.get(name(kind, vi));
  return { w: m.hi[0] - m.lo[0], h: m.hi[1], d: m.hi[2] - m.lo[2], cx: 0, cz: 0, tris: e.t, vi };
};
const env = (out = () => false) => ({ b: [-15, -15, 15, 15], size: sizeOf, ground: (x, z) => (Math.abs(x) < 15 && Math.abs(z) < 15 ? 0 : null), out,
  wall: (x, z, max) => { const c = [[x + 15, 1, 0, -15, z], [15 - x, -1, 0, 15, z], [z + 15, 0, 1, x, -15], [15 - z, 0, -1, x, 15]].sort((a, b) => a[0] - b[0])[0]; return c[0] <= max ? { d: c[0], nx: c[1], nz: c[2], x: c[3], z: c[4] } : null; },
  wallAt: (x, y, z, dx, dz) => ({ pos: [x + dx, y, z + dz], normal: [-dx, 0, -dz] }) });

test('every theme has valid clutter and decals', () => {
  for (const t of [...V.THEMES, ...EXTRA.THEMES]) assert.ok(THEMES[t], t);
  for (const t in THEME_ALIAS) assert.ok(THEMES[THEME_ALIAS[t]], t);
  assert.equal(themeOf('nonsense'), 'street');
  const decals = readFileSync(G + 'world/decals.js', 'utf8');
  for (const [t, th] of Object.entries(THEMES)) {
    for (const k of ['wall', 'edge', 'floor']) for (const e of parseList(th[k])) { assert.ok(MANIFEST[e.kind], `${t}: ${e.kind}`); if (e.variant) assert.ok(MANIFEST[e.kind].v.includes(e.variant), `${t}: ${e.kind}:${e.variant}`); }
    for (const k of ['decals', 'wallDecals']) for (const e of parseDecals(th[k])) assert.ok(DECAL_CELLS[e.kind] || DECAL_CELLS[e.kind + '1'] || DECAL_CELLS[e.kind + '2'] || decals.includes(` ${e.kind}: [`), `${t}: decal ${e.kind}`);
    if (th.grass) assert.ok(readFileSync(G + 'world/grass.js', 'utf8').includes(`  ${th.grass}: {`), th.grass);
    const items = planClutter({ theme: t, density: 1, seed: 3 }, env());
    assert.ok(items.length >= 5, `${t} placed ${items.length}`);
  }
  for (const c of Object.values(DECAL_CELLS)) assert.ok(c.i < DECAL_GRID[0] * DECAL_GRID[1]);
  for (const k of ['crack', 'stain', 'moss', 'poster', 'puddle', 'leaves', 'scorch', 'graffiti']) assert.ok(DECAL_CELLS[k], k);
});

test('clutter respects keep-outs, budgets and seeds', () => {
  const out = L.keepOutFn([[0, 0, 8], [-15, -15, -5, 15]]);
  const a = planClutter({ theme: 'forest', seed: 9 }, env(out)), b = planClutter({ theme: 'forest', seed: 9 }, env(out));
  assert.deepEqual([...a], [...b]);
  for (const i of a) assert.ok(!out(i.x, i.z), `${i.kind} inside keep-out`);
  const low = planClutter({ theme: 'market', level: 0, density: 5 }, env());
  assert.ok(low.tris <= 6000);
  const dl = planDecals({ theme: 'tavern' }, env());
  assert.ok(dl.some(d => d.normal[1] === 0) && dl.some(d => d.kind === 'spill') && dl.every(d => !d.kind.startsWith('c_')));
  assert.equal(planClutter({ theme: 'street', count: 0 }, env()).length, 0);
});

test('routes join every mark', () => {
  const pts = [[0, 0], [10, 0], [10, 10], [0, 10]], s = corridors(pts);
  for (const p of pts) assert.ok(s.some(([a, b]) => a === p || b === p));
  assert.equal(segDist(5, 2, [0, 0], [10, 0]), 2);
});

test('the scene scan finds floors, walls and obstacles', async () => {
  const THREE = await import(G + 'vendor/three.module.min.js');
  const { Scan, SURF } = await import(G + 'world/scan.js');
  const root = new THREE.Group(), mat = id => { const m = new THREE.MeshStandardMaterial(); m.userData.lib = id; return m; };
  const box = (w, h, d, x, y, z, id) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(id)); m.position.set(x, y, z); root.add(m); };
  box(20, 0.2, 20, 0, -0.1, 0, 'grass'); box(20, 4, 0.3, 0, 2, -5, 'castle_stone'); box(1, 1, 1, 3, 0.5, 3, 'planks');
  const w = new Collide({ floor: 0 }), S = new Scan([-8, -8, 8, 8], 0.4, (x, z) => w.base(x, z)).add(root, []);
  const k = S.idx(0, 0); assert.ok(Math.abs(S.vis[k]) < 1e-5); assert.equal(S.surf[k], SURF.green); assert.equal(S.occ[k], 0);
  assert.equal(S.occ[S.idx(3, 3)], 1); assert.equal(S.tall[S.idx(0, -5)], 3);
});
