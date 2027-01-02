// Rendering support: block edges, set dressing, assets, quality tiers and the lens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PROGRAMS, loadSim } from '../../games/templeos/core/catalog.js';
import { LOOK } from '../../games/templeos/core/tuning.js';
import { Hub } from '../../games/templeos/core/hub.js';
import { layout, floorFinder, FLUSH, FREE, INNER } from '../../games/templeos/core/masonry.js';
import { plan, arena, themeOf, THEMES } from '../../games/templeos/core/dressing.js';
import AfterEgypt from '../../games/templeos/core/games/egypt.js';
import { TIERS, HANDHELD, tierFor } from '../../games/templeos/js/gfx/renderer.js';
import { SURF, DECAL, GROUNDS, patchGeo, carves } from '../../games/templeos/js/gfx/world.js';
import { DECAL_KINDS } from '../../games/templeos/js/gfx/decals.js';
import { ENVS, ROOMS } from '../../games/templeos/js/gfx/env.js';
import { KITS } from '../../games/templeos/js/gfx/models.js';
import { lens } from '../../games/templeos/js/gfx/post.js';
import { L, light, setQuality, syncLook } from '../../games/templeos/js/gfx/shade.js';
import * as THREE from '../../games/templeos/js/gfx/three.js';

const game = f => new URL('../../games/templeos/' + f, import.meta.url);
const has = f => existsSync(game('assets/' + f));
const pack = k => { const b = inflateSync(readFileSync(game(`assets/${k}.bin`))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()); };
const KIT = Object.assign({}, ...KITS.map(pack));
const B = (x, y, z, w, h, d, o = {}) => ({ x, y, z, w, h, d, mat: 'castle', ...o });
const face = (P, b, ax, sg) => P.filter(p => p.b === b && p.ax === ax && p.sg === sg);
const area = P => P.reduce((a, p) => a + (p.u1 - p.u0) * (p.v1 - p.v0), 0);
const kinds = p => p.edge.map(e => e.k);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('a lone block has six faces and only free edges', () => {
  const b = B(0, 5, 0, 2, 2, 2), P = layout([b]);
  assert.equal(P.length, 6); near(area(P), 24);
  for (const p of P) assert.deepEqual(kinds(p), [FREE, FREE, FREE, FREE]);
});

test('a block on the ground loses its underside and meets the floor in a corner', () => {
  const b = B(0, 1, 0, 2, 2, 2), P = layout([b], { ground: () => 0 });
  assert.equal(face(P, b, 1, -1).length, 0);
  assert.deepEqual(kinds(face(P, b, 0, 1)[0]), [FREE, FREE, INNER, FREE]);
  const sunk = B(0, .5, 0, 2, 2, 2), side = face(layout([sunk], { ground: () => 0 }), sunk, 2, 1);
  assert.equal(side.length, 1); near(side[0].v0 + sunk.y, 0); assert.equal(side[0].edge[2].k, INNER);
});

test('neighbouring blocks hide shared faces and run on into each other', () => {
  const a = B(0, 1, 0, 2, 2, 2), b = B(2, 1, 0, 2, 2, 2), P = layout([a, b]);
  assert.equal(face(P, a, 0, 1).length, 0); assert.equal(face(P, b, 0, -1).length, 0);
  assert.deepEqual(kinds(face(P, a, 2, 1)[0]), [FREE, FLUSH, FREE, FREE]);
  assert.deepEqual(kinds(face(P, b, 1, 1)[0]), [FLUSH, FREE, FREE, FREE]);
});

test('a pillar on a floor splits the floor and makes inside corners', () => {
  const floor = B(0, -.5, 0, 10, 1, 10), pillar = B(0, 2, 0, 2, 4, 2), P = layout([floor, pillar]);
  const top = face(P, floor, 1, 1);
  near(area(top), 96);
  assert.ok(top.some(p => kinds(p).includes(INNER)));
  assert.equal(face(P, pillar, 1, -1).length, 0);
  assert.equal(face(P, pillar, 0, -1)[0].edge[2].k, INNER);
  for (const p of top) { // every bound lies outside its patch
    assert.ok(p.edge[0].at <= p.u0 + 1e-9 && p.edge[1].at >= p.u1 - 1e-9 && p.edge[2].at <= p.v0 + 1e-9 && p.edge[3].at >= p.v1 - 1e-9);
  }
});

test('see-through and turned blocks hide nothing', () => {
  const a = B(0, 1, 0, 2, 2, 2), glass = B(2, 1, 0, 2, 2, 2, { opacity: .5 }), turned = B(-2, 1, 0, 2, 2, 2, { ry: .3 });
  const P = layout([a, glass, turned]);
  assert.equal(P.filter(p => p.b === a).length, 6);
});

test('floors are found under things', () => {
  const f = floorFinder([B(0, 1, 0, 4, 2, 4)], () => 0);
  assert.equal(f(0, 2, 0), 2); assert.equal(f(5, 0, 0), 0); assert.equal(f(0, .5, 0), 0);
});

test('block geometry faces outward, with and without bevels', () => {
  for (const b of [B(3, 2, -1, 2, 3, 4), B(0, 0, 0, 2, 3, 4, { ry: .7 })]) for (const bevel of [0, .05]) {
    const g = patchGeo(layout([b]), bevel), p = g.attributes.position, n = g.attributes.normal, I = g.index.array;
    assert.ok(bevel ? I.length > 36 : I.length === 36);
    const v = i => new THREE.Vector3().fromBufferAttribute(p, i), c = new THREE.Vector3(b.x, b.y, b.z);
    for (let i = 0; i < I.length; i += 3) {
      const [A, C, D] = [v(I[i]), v(I[i + 1]), v(I[i + 2])], w = C.clone().sub(A).cross(D.clone().sub(A));
      assert.ok(w.dot(A.clone().add(C).add(D).divideScalar(3).sub(c)) > 0, 'inward triangle');
      assert.ok(w.dot(new THREE.Vector3().fromBufferAttribute(n, I[i])) > 0, 'normal disagrees');
    }
  }
});

// ------------------------------------------------------------------ dressing
const groundOf = g => { const G = g.world.ground; return G ? (G.flat ? () => G.y || 0 : (x, z) => g.h(x, z)) : null; };
const dress = (g, density = 1) => plan(g, { patches: layout(g.blocks, { ground: groundOf(g) }), density });
const cover = (D, g) => {
  if (!D.cover) return [];
  const c = g.cam.at || (g.cam.e ? [g.cam.e.x, 0, g.cam.e.z] : [0, 0, 0]), i0 = Math.floor(c[0] / D.cell), j0 = Math.floor(c[2] / D.cell), out = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) out.push(...D.cover(i0 + i, j0 + j));
  return out;
};
const worlds = [['hub', new Hub({ seed: 1 })]];
for (const p of PROGRAMS.filter(p => p.mod)) worlds.push([p.id, new (await loadSim(p.id))({ seed: 1 })]);
for (const s of Object.getOwnPropertyNames(AfterEgypt.prototype).filter(n => n.startsWith('make_'))) worlds.push(['egypt:' + s.slice(5), new AfterEgypt({ seed: 1, scene: s.slice(5) })]);
const world = id => worlds.find(w => w[0] === id)[1];

test('every world is dressed with things that exist', () => {
  let dressed = 0;
  for (const [id, g] of worlds) {
    const before = JSON.stringify([g.props.length, g.blocks.length, g.ents.length, g.blocks[0]]);
    const D = dress(g), small = cover(D, g);
    assert.equal(JSON.stringify([g.props.length, g.blocks.length, g.ents.length, g.blocks[0]]), before, `${id}: dressing changed the world`);
    if (D.theme) assert.ok(THEMES[D.theme]);
    if (D.props.length || small.length) dressed++;
    for (const p of [...D.props, ...small]) { assert.ok(KIT[p.m], `${id}: no model ${p.m}`); assert.ok(Number.isFinite(p.x + p.y + p.z + p.ry + p.s) && p.s > 0, `${id}: bad ${p.m}`); }
    for (const d of D.decals) { assert.ok(DECAL_KINDS.includes(d.k), `${id}: no decal ${d.k}`); assert.ok(Number.isFinite(d.x + d.y + d.z + d.s + d.sy + d.a + d.o) && d.s > 0, `${id}: bad decal ${d.k}`); }
    for (const t of D.trim) { assert.ok(t.w > 0 && t.h > 0 && t.d > 0, `${id}: empty trim`); assert.ok(t.mat.startsWith('#') || has(t.mat + '_h.webp'), `${id}: trim ${t.mat}`); }
    for (const b of g.blocks) if (!b.mat.startsWith('#')) assert.ok(SURF[b.mat] && has(b.mat + '_h.webp'), `${id}: no relief for ${b.mat}`);
    const G = g.world.ground; if (G?.flat) assert.ok(SURF[G.flat] && has(G.flat + '_h.webp'), `${id}: no relief for ${G.flat}`);
    assert.ok(D.decals.length <= 260 && D.props.length <= 320, `${id}: too much dressing`);
  }
  assert.ok(dressed >= worlds.length - 4, `only ${dressed} of ${worlds.length} worlds dressed`);
});

test('dressing repeats for the same world and thins out on weaker devices', () => {
  for (const id of ['hub', 'castle', 'egypt:camp', 'tictactoe', 'logic']) {
    const g = world(id), a = dress(g), b = dress(g);
    assert.deepEqual(a.props, b.props, id); assert.deepEqual(a.decals, b.decals, id); assert.deepEqual(cover(a, g), cover(b, g), id);
  }
  const g = world('egypt:camp');
  assert.ok(cover(dress(g, .4), g).length < cover(dress(g, 1), g).length);
  assert.ok(dress(world('hub'), .25).decals.length < dress(world('hub'), 1).decals.length);
});

test('clutter and decals switch off', () => {
  const keep = { ...LOOK };
  try {
    Object.assign(LOOK, { clutter: 0, decals: 0, trim: 0 });
    for (const [id, g] of worlds) { const D = dress(g); assert.equal(D.props.length + D.decals.length + D.trim.length, 0, id); assert.equal(D.cover, null, id); }
  } finally { Object.assign(LOOK, keep); }
});

test('clutter keeps off roads, stations, walls and fields of play', () => {
  const hub = world('hub');
  for (const p of dress(hub).props) if (p.y < 2) for (const s of hub.stations) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 2, `${p.m} crowds ${s.id}`);
  for (const id of ['varoom', 'halogen']) {
    const g = world(id), { pts, half } = g.world.road, D = dress(g);
    for (const p of [...D.props, ...cover(D, g)]) for (const q of pts) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > half, `${id}: ${p.m} on the road`);
  }
  for (const id of ['castle', 'dungen']) {
    const g = world(id), D = dress(g);
    assert.ok(D.props.length > 5);
    for (const p of [...D.props, ...cover(D, g)]) { assert.ok(g.g.free(p.x, p.z), `${id}: ${p.m} inside a wall`); assert.ok(!'wt'.includes(g.g.at(g.g.ci(p.x), g.g.cj(p.z)))); }
  }
  for (const [id, g] of worlds) {
    const A = arena(g.cam), D = dress(g);
    if (!A || A.side || g.g?.free || !['desert', 'grass', 'dry', 'snow', 'works'].includes(D.theme)) continue;
    for (const p of D.props) if (/^(barrel|crate|drum|hay|woodpile|pallet|tyres|sacks|amphorae|cone)$/.test(p.m))
      assert.ok(!(p.x > A.x0 && p.x < A.x1 && p.z > A.z0 && p.z < A.z1), `${id}: ${p.m} in the field of play`);
  }
  assert.equal(themeOf(hub), 'temple');
});

// ------------------------------------------------------------------ assets and quality
test('every scanned surface has normal and relief maps, and every setting has photographed light', () => {
  const names = new Set(Object.keys(SURF).filter(n => n !== 'flat'));
  for (const G of Object.values(GROUNDS)) for (const n of [G.a, G.b, G.c]) names.add(n);
  for (const n of names) for (const s of ['', '_n', '_h']) assert.ok(has(n + s + '.webp'), n + s);
  for (const f of ['wear.webp', 'decals.webp', 'detail.webp']) assert.ok(has(f), f);
  assert.equal(new Set(Object.values(DECAL)).size, 20);
  for (const [k, E] of Object.entries(ENVS)) {
    assert.ok(E.sky ? has(`sky_${E.sky}_e.png`) : ROOMS[E.probe] && has(`room_${E.probe}.png`), k);
    assert.ok(E.rim > 0 && E.vol >= 0 && E.dust, k);
    if (E.mode !== 2) assert.ok(E.look.fog[0] > 0, `${k} has no fog`);
  }
  for (const k of Object.keys(pack('cast').b)) assert.ok(has(`cast_${k}_n.webp`), k);
  for (const [n, e] of Object.entries(KIT)) assert.ok(e.w >= 27, `${n} lacks edge data`);
});

test('the credits name every photographed source', () => {
  const src = readFileSync(new URL('art/fetch.py', import.meta.url), 'utf8'), credits = readFileSync(game('assets/CREDITS.txt'), 'utf8');
  for (const [, id] of src.matchAll(/'\w+': '(\w+)'/g)) assert.ok(credits.includes(id), id);
});

test('each quality tier costs at least as much as the one below, and handhelds pay less', () => {
  const order = ['min', 'low', 'medium', 'high', 'ultra'];
  assert.deepEqual(Object.keys(TIERS), order);
  for (const k of ['surf', 'pom', 'clip', 'selfShadow', 'contact', 'gi', 'vol', 'glow', 'dof', 'clutter', 'ao', 'bloom']) {
    for (let i = 1; i < order.length; i++) assert.ok(TIERS[order[i]][k] >= TIERS[order[i - 1]][k], `${order[i]}.${k}`);
    assert.ok(TIERS.high[k] > 0, `high lacks ${k}`);
  }
  for (const t of order) { const q = tierFor(t, true); for (const k in HANDHELD) assert.ok(q[k] <= TIERS[t][k] && q[k] <= HANDHELD[k]); }
  setQuality(TIERS.high); assert.ok(carves('castle')); assert.ok(!carves('marble')); assert.ok(!carves('flat'));
  setQuality(TIERS.low); assert.ok(!carves('castle'));
});

test('shared light patches the standard shader', () => {
  for (const o of [{}, { sss: true, sheen: true, rim: .5 }, { rim: true }]) {
    const sh = light({ uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, o);
    assert.ok(sh.fragmentShader.includes('RE_Direct_Look') && sh.fragmentShader.includes('gSunVis;') && sh.uniforms.uBounce === L.uBounce);
    assert.equal(sh.fragmentShader.includes('#define SSS'), !!o.sss);
  }
  syncLook(); assert.equal(L.uLook.value.x, LOOK.imperfection);
  for (const [k, v] of Object.entries(LOOK)) assert.ok(Number.isFinite(v) && v >= 0, k);
});

test('the lens keeps the subject sharp', () => {
  // the shader holds focus out to (1 + band) times the focus distance
  for (const d of [4, 8, 20]) assert.ok(d * (1 + lens('follow', { dist: d }).band) >= d + 10);
  assert.equal(lens('fps', { dist: 14 }).near, 0);
  const f = lens('frame', { dist: 30, extent: 30 }); assert.ok(30 * f.band >= 15);
  assert.equal(lens('fixed', { dist: 5, dof: 2 }).k, 2); assert.ok(LOOK.dofMaxPx <= 6 && LOOK.bloomMax <= .5);
});
