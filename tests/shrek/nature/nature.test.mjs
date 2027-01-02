import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, SCATTER, WATERS, THEMES as THEME_IDS, DECALS, PROPS, EMITTERS, LIGHTS } from '../../../games/shrek/engine/vocab.js';
import { World } from '../../../games/shrek/engine/world.js';
import { random } from '../../../games/shrek/engine/math.js';
import { readPack, decodePart } from '../../../games/shrek/nature/pack.js';
import { Field, regionDist, waterLevel, roamDistance } from '../../../games/shrek/nature/field.js';
import { place, kindOf, infoOf, occupancy, KINDS } from '../../../games/shrek/nature/flora.js';
import { groundOf, splat, terrainGeometry, GROUNDS, BACKDROPS } from '../../../games/shrek/nature/terrain.js';
import { BIOMES, biomeOf, plotsOf } from '../../../games/shrek/nature/biomes.js';
import { WATERS as W } from '../../../games/shrek/nature/water.js';
import { THEMES, THEME_PLANTS, layout } from '../../../games/shrek/nature/clutter.js';
import { decalKind } from '../../../games/shrek/nature/decals.js';
import { fit } from '../../../games/shrek/nature/props.js';
import { LIBRARY } from '../../../games/shrek/gfx/library.js';

const pack = n => { const b = readFileSync(new URL(`../../../games/shrek/assets/nature/${n}.bin`, import.meta.url)); return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const packs = Object.fromEntries(await Promise.all(['trees', 'plants', 'rocks', 'props', 'clutter'].map(async n => [n, await pack(n)])));
const OWN = new Set(['leaf', 'solid', 'paint', 'gloss', 'glow', 'ember', 'gilt', 'banner', 'canvas']);

test('every vocabulary id is provided', () => {
  const kinds = new Set(['trees', 'plants', 'rocks'].flatMap(n => Object.keys(packs[n].meta).map(k => k.split('.')[0])));
  for (const k of [...PLANTS, ...SCATTER, ...KINDS]) { assert.ok(kindOf(k), k); assert.ok(kinds.has(kindOf(k)), `model ${k}`); }
  for (const k of WATERS) assert.ok(W[k] || k === 'waterfall', k);
  for (const k of THEME_IDS) assert.ok(THEMES[k], k);
  for (const k of DECALS) assert.ok(decalKind(k), k);
  for (const k of [...PROPS, 'keepsake', 'ball']) assert.ok(packs.props.meta[k] || k === 'rock_big', k);
});

test('tables refer to real things', () => {
  for (const [id, B] of Object.entries(BIOMES)) {
    assert.ok(GROUNDS[B.ground] && BACKDROPS[B.backdrop] && LIGHTS.includes(B.light), id);
    for (const [k] of [...B.trees, ...B.plants, ...(B.crops || []), ...(B.belt || [])]) assert.ok(kindOf(k), `${id} ${k}`);
    for (const k of B.far) assert.ok(kindOf(k), k);
    for (const f of [...B.fx.day, ...B.fx.night]) assert.ok(EMITTERS.includes(f), f);
    for (const [d] of B.decals || []) assert.ok(decalKind(d), d);
  }
  for (const G of Object.values(GROUNDS)) for (const l of G.layers) assert.ok(LIBRARY[l], l);
  for (const T of Object.values(THEMES)) {
    for (const [k] of T.items) assert.ok(packs.clutter.meta[k], k);
    for (const [d] of [...(T.decals || []), ...(T.walls || [])]) assert.ok(decalKind(d), d);
  }
  for (const L of Object.values(THEME_PLANTS)) for (const [k] of L) assert.ok(infoOf(k), k);
  assert.equal(biomeOf({ nature: 'old_forest' }).id, 'forest');
  assert.equal(biomeOf({ nature: {} }), null);
});

test('packed models are sound', () => {
  for (const [n, P] of Object.entries(packs)) for (const [id, M] of Object.entries(P.meta)) for (const pp of M.parts) {
    const mat = pp.m.split(':').pop(); assert.ok(OWN.has(mat) || LIBRARY[mat], `${n}/${id}: ${mat}`);
    const d = decodePart(P.body, pp);
    assert.ok(d.index.every(i => i < pp.nv), id); assert.ok(d.pos.every(Number.isFinite), id);
  }
});

const def = { id: 't', bounds: [-40, -5, -40, 40, 20, 40], marks: { a: [10, 10] },
  terrain: { size: [100, 100], shapes: [{ path: [[0, -50], [0, 50]], width: 4 }, { hill: [-25, 0, 12, -3] }] },
  water: [{ kind: 'pond', y: -1 }], colliders: [{ box: [20, 2, -20, 6, 4, 6] }] };
const world = new World(def), field = new Field(world, def, { res: 128 }); field.occupy([[25, 25, 6]]);

test('scattering respects paths, water, colliders, marks and avoid zones', () => {
  const items = place({ kind: 'oak', area: [-45, -45, 45, 45], count: 80, seed: 3 }, field, { taken: occupancy() });
  assert.ok(items.length > 40);
  for (const t of items) {
    assert.ok(Math.abs(t.x) > 2, 'off the path'); assert.ok(field.height(t.x, t.z) > -1.1, 'on land');
    assert.ok(Math.hypot(t.x - 25, t.z - 25) > 6); assert.ok(Math.hypot(t.x - 10, t.z - 10) > 3); assert.ok(Math.max(Math.abs(t.x - 20), Math.abs(t.z + 20)) > 3);
  }
  assert.deepEqual(place({ kind: 'oak', area: [-45, -45, 45, 45], count: 80, seed: 3 }, field, { taken: occupancy() }), items);
  const lilies = place({ kind: 'lilypads', count: 20 }, field);
  assert.ok(lilies.length > 5 && lilies.every(l => Math.abs(l.y + 1) < .05));
  assert.ok(place({ kind: 'reeds', count: 30 }, field).every(p => Math.abs(Math.hypot(p.x + 25, p.z) - 7) < 4));
  assert.equal(place({ kind: 'bush', points: [[0, 0], [1, 2, 3]] }, field).length, 2);
  const few = place({ kind: 'fern', area: [5, 5, 40, 40], density: 1 }, field, { density: .3 }).length, many = place({ kind: 'fern', area: [5, 5, 40, 40], density: 1 }, field).length;
  assert.ok(few < many * .5);
  assert.equal(place({ kind: 'elm', path: [[30, -40], [30, 0]], every: 10, offset: 5, anywhere: true }, field).length, 8);
});

test('regions and water levels', () => {
  assert.ok(regionDist({ poly: [[0, 0], [4, 0], [4, 4], [0, 4]] }, 2, 2) < 0);
  assert.equal(waterLevel({ path: [[0, 5, 0], [10, 3, 0]], width: 2 }, 5, 0), 4);
  assert.equal(waterLevel({ disc: [0, 0, 2], y: 1 }, 3, 0), null);
});

test('terrain mesh sits on the simulation surface and weights sum to one', () => {
  const T = world.terrain;
  for (const g of terrainGeometry(T, 1)) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 97) assert.ok(Math.abs(p.getY(i) - T.height(p.getX(i), p.getZ(i))) < 1e-4); }
  const G = groundOf({ ...def, nature: { paint: [{ mat: 'cobble', disc: [30, 0, 5] }] } }, BIOMES.meadow);
  assert.equal(G.layers[5], 'cobble');
  splat(field, G);
  for (let c = 0; c < field.nx * field.nz; c += 31) { let s = 0; for (let q = 0; q < G.layers.length; q++) s += field.weights[c * G.layers.length + q]; assert.ok(Math.abs(s - 1) < 1e-3); }
  assert.ok(field.at(field.grass, 0, 30) < .1 && field.at(field.grass, 30, 0) < .1 && field.at(field.grass, 15, 35) > .8);
});

test('crop plots stay inside their field', () => {
  const P = plotsOf(BIOMES.farmland, {}, [-50, -50, 50, 50], random(2));
  assert.ok(P.length > 6 && P.every(p => p.area[0] >= -50 && p.area[3] <= 50));
});

test('clutter keeps clear of marks and walls', () => {
  const room = { bounds: [-8, 0, -8, 8, 5, 8], floor: 0, marks: { a: [0, 0], b: [6, 0] }, colliders: [{ min: [-9, 0, -9], max: [9, 5, -8] }, { min: [-9, 0, 8], max: [9, 5, 9] }, { min: [-9, 0, -9], max: [-8, 5, 9] }, { min: [8, 0, -9], max: [9, 5, 9] }] };
  const w = new World(room), f = new Field(w, room, { res: 64 }); f.occupy();
  const L = layout({ theme: 'dungeon', field: f, world: w, play: [-8, -8, 8, 8], r: random(5), interior: true, sizeOf: () => [.8, .8, .8] });
  assert.ok(L.items.length > 5);
  for (const it of L.items) { assert.ok(Math.abs(it.x) < 8 && Math.abs(it.z) < 8 && it.y === 0); assert.ok(Math.hypot(it.x - 6, it.z) > 1); }
});

test('prop fitting', () => {
  assert.deepEqual(fit('barrel', [.7, 1, .7], { size: [1, 1, 1] }).toArray(), [1, 1, 1]);
  assert.deepEqual(fit('crate', [1, 1, 1], { size: [2, 2, 2] }).toArray(), [2, 2, 2]);
  assert.deepEqual(fit('mug', [.1, .15, .1], { size: [.6, .6, .6] }).toArray(), [1, 1, 1]);
  assert.deepEqual(fit('table', [2, 1, 1], { size: [4, 1, 1], data: { fit: 'exact' } }).toArray(), [2, 1, 1]);
});

test('distance from walked ground', () => {
  const d = roamDistance(field, [{ disc: [-30, 30, 5] }], [0, 0], 6);
  assert.equal(d(0, 30), 0); assert.equal(d(10, 10), 0); assert.equal(d(-30, 30), 0);
  assert.ok(d(40, -40) > 25);
});
