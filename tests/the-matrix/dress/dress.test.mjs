// Unit tests for placement rules, configuration, decal projection and the library.
//   node --test tests/the-matrix/dress/dress.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve as pathResolve } from 'node:path';
import { rooms, street, run, surf } from './fixture.mjs';
import { Soup, F } from '../../../games/the-matrix/dress/soup.js';
import { K } from '../../../games/the-matrix/dress/layout.js';
import { TUNE, LEVELS, levelFor } from '../../../games/the-matrix/dress/tuning.js';
import { PAGES, DECALS, PROPS, CELLS, KIT, DECAL_GROUPS, decalIds, propIds, parseMix, surfCell, RULED } from '../../../games/the-matrix/dress/catalog.js';
import { THEMES, STYLES } from '../../../games/the-matrix/dress/themes.js';
import { SETS as TABLE, guessTheme } from '../../../games/the-matrix/dress/sets.js';
import { resolve, merge, themeName, LAYERS, DECAL_LAYERS } from '../../../games/the-matrix/dress/config.js';
import { keepOut, NO_SOLID, thingOf } from '../../../games/the-matrix/dress/safety.js';
import { classify, reliefDepth, suits, kindByName } from '../../../games/the-matrix/dress/surface.js';
import { frame, project, snap } from '../../../games/the-matrix/dress/project.js';
import { hull, hullDist, hullArea, arenasOf, mergeArenas } from '../../../games/the-matrix/dress/arena.js';
import { encodeInts, encodeArena, decodeInts, decodeTrace } from '../../../games/the-matrix/dress/trace.js';
import { TRACES } from '../../../games/the-matrix/dress/traces.js';
import { rng, srgb, areaBox, segBox, boxHit, dot } from '../../../games/the-matrix/dress/util.js';
import { SETS } from '../../../games/the-matrix/core/registry.js';
import { World } from '../../../games/the-matrix/core/world.js';
import { pathsOf } from '../../../games/the-matrix/dress/plan.js';

const GAME = pathResolve(import.meta.dirname, '../../../games/the-matrix');
const mid = b => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
const flatDist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const solid = r => r.props.filter(p => !p.flat && p.on === 'floor' && !p.gen);
const sig = r => JSON.stringify([r.props.map(p => [p.id, p.box.map(v => +v.toFixed(3))]), r.decals.map(d => [d.d.id, d.c.map(v => +v.toFixed(3))])]);
const dense = (o = {}) => ({ theme: 'industrial', density: 2, ...o });
let base; const B = () => (base ||= run(rooms({ stairs: true })));

// ------------------------------------------------------------------ library
test('the library covers the requested decals, props and themes', () => {
  for (const g of ['crack', 'stain', 'leak', 'damp', 'peel', 'scuff', 'oil', 'tyre', 'gum', 'manhole', 'drain', 'vent', 'grate', 'line', 'poster', 'flyer', 'graffiti', 'rust', 'soot', 'moss', 'seam', 'hatch']) assert.ok(decalIds(g).length, g);
  for (const p of ['newspaper', 'cup', 'can1', 'bottle', 'box_m', 'crate', 'pallet', 'trash_can', 'trash_bag', 'rubble_m', 'brick', 'leaves', 'cable_coil', 'pipe_valve', 'junction_box', 'wall_vent', 'ac_unit', 'hvac', 'mug', 'greeble1']) assert.ok(PROPS[p], p);
  assert.deepEqual(Object.keys(THEMES).sort(), ['alley', 'home', 'hotel', 'industrial', 'office', 'roof', 'ruin', 'ship', 'street', 'subway']);
});

test('every name used by a theme or the set table exists', () => {
  const miss = [];
  const chk = (where, mix, ids) => { for (const e of parseMix(mix)) if (!ids(e.name).length) miss.push(`${where}: ${e.name}`); };
  for (const [n, t] of Object.entries({ ...THEMES, ...STYLES })) {
    for (const l of LAYERS) {
      const L = t[l]; if (!L || l === 'runs') continue;
      chk(`${n}.${l}`, L.mix, propIds);
      for (const [id] of L.list || []) chk(`${n}.${l}`, id, propIds);
      if (L.max && typeof L.max === 'object') for (const id of Object.keys(L.max)) if (!PROPS[id]) miss.push(`${n}.${l}.max ${id}`);
    }
    chk(`${n}.kitchen`, t.kitchen, propIds);
    for (const [l, L] of Object.entries(t.decals || {})) {
      assert.ok(DECAL_LAYERS.includes(l), `${n}.decals.${l}`);
      if (L) { chk(`${n}.decals.${l}`, L.mix, decalIds); chk(`${n}.decals.${l}.road`, L.road, decalIds); }
    }
  }
  const entry = (id, e) => {
    if (!e) return;
    if (e.theme && typeof e.theme === 'string') assert.ok(themeName(e.theme), `${id}: ${e.theme}`);
    for (const a of e.avoid || []) if (!propIds(a).length && !propIds('#' + a).length && !decalIds(a).length) miss.push(`${id} avoid ${a}`);
    for (const [l, m] of Object.entries(e.add || {})) chk(`${id}.add.${l}`, m, l.startsWith('decals.') ? decalIds : propIds);
    for (const [l, m] of Object.entries(e.layers || {})) {
      const d = l.startsWith('decals.');
      assert.ok(d ? DECAL_LAYERS.includes(l.slice(7)) : LAYERS.includes(l), `${id}.layers.${l}`);
      if (typeof m === 'string' || m?.mix) chk(`${id}.layers.${l}`, m.mix || m, d ? decalIds : propIds);
    }
    for (const z of e.zones || []) entry(id + ' zone', z);
    if (e.outside && typeof e.outside === 'object') entry(id + ' outside', e.outside);
    for (const [v, x] of Object.entries(e.variants || {})) { assert.ok(SETS[id]?.variants?.[v], `${id}: unknown variant ${v}`); entry(`${id}/${v}`, x); }
  };
  for (const [id, e] of Object.entries(TABLE)) entry(id, e);
  for (const id of RULED) if (!PROPS[id]) miss.push(`rule ${id}`);
  assert.deepEqual(miss, []);
});

test('assets match their manifests and fit the budget', () => {
  const dir = join(GAME, 'assets/dress');
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  assert.ok(walk(dir).reduce((n, f) => n + statSync(f).size, 0) <= 10 * 2 ** 20);
  assert.match(readFileSync(join(dir, 'CREDITS.md'), 'utf8'), /CC0/);
  for (const [p] of PAGES) for (const s of ['c', 'n']) assert.ok(existsSync(join(dir, `decals/${p}_${s}.webp`)));
  for (const s of ['c', 'n', 'o']) assert.ok(existsSync(join(dir, `kit_${s}.webp`)));
  const glb = readFileSync(join(dir, 'kit.glb')), J = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  assert.ok(J.extensionsUsed.includes('EXT_meshopt_compression'));
  const nodes = new Map(J.nodes.map(n => [n.name, J.accessors[J.meshes[n.mesh].primitives[0].indices].count / 3]));
  for (const [id, p] of Object.entries(PROPS)) {
    assert.equal(nodes.get(id), p.tris, id);
    if (p.lo) assert.equal(nodes.get(id + '@lo'), p.lo, id);
    assert.ok(['floor', 'top', 'wall', 'ceil'].includes(p.on), id);
    assert.ok(p.size.every(v => v > 0 && v < 12), id);
    if (p.on === 'floor' || p.on === 'top') assert.ok(Math.abs(p.b[1]) < 0.08, `${id} rests on the ground (${p.b[1]})`);
    if (p.on === 'wall') assert.ok(p.b[2] > -0.15 && p.b[2] < 0.05, `${id} backs onto the wall (${p.b[2]})`);
    if (p.on === 'ceil') assert.ok(Math.abs(p.b[4]) < 0.1, `${id} hangs from the ceiling (${p.b[4]})`);
  }
  for (const [id, d] of Object.entries(DECALS)) {
    assert.ok(PAGES[d.page] && d.uv[0] >= 0 && d.uv[2] <= 1 && d.uv[2] > d.uv[0] && d.uv[3] > d.uv[1], id);
    assert.ok(['over', 'stain', 'gloss'].includes(d.mode), id);
  }
  assert.equal(Object.values(CELLS).filter(c => c[0] < KIT.surf).length, KIT.surf);
  assert.equal(surfCell('metal_rust').name, 'rust');
  assert.equal(surfCell('nonsense').name, 'plain');
});

test('lookup accepts ids, groups, aliases, tags and prefixes', () => {
  assert.deepEqual(decalIds('crack1'), ['crack1']);
  assert.ok(decalIds('crack').length > 2);
  assert.deepEqual(decalIds('tire'), DECAL_GROUPS.tyre);
  assert.ok(decalIds('poster*').every(i => i.startsWith('poster')));
  assert.deepEqual(propIds('barrel'), ['drum']);
  assert.ok(propIds('#litter').length > 5);
  assert.deepEqual(propIds('no-such-thing'), []);
  assert.deepEqual(parseMix('a*3 b, c*0.5'), [{ name: 'a', w: 3 }, { name: 'b', w: 1 }, { name: 'c', w: 0.5 }]);
  assert.deepEqual(parseMix({ a: 2 }), [{ name: 'a', w: 2 }]);
});

test('runtime code avoids what older Safari lacks', () => {
  for (const f of readdirSync(join(GAME, 'dress')).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(join(GAME, 'dress', f), 'utf8');
    assert.doesNotMatch(s, /\(\?<[=!]/, f);
    assert.doesNotMatch(s, /requestIdleCallback|deviceMemory|\.filter\s*=\s*['"`]|https?:\/\//, f);
    assert.doesNotMatch(s, /Math\.random/, f);
  }
});

// ------------------------------------------------------------------ configuration
test('env.dress overrides the table', () => {
  const def = (dress, extra = {}) => ({ id: 'btr-alley', view() {}, env: { dress }, ...extra });
  assert.equal(resolve(def(undefined)).recipe.name, 'alley');
  assert.equal(resolve(def(false)), null);
  assert.equal(resolve(def('office')).recipe.name, 'office');
  assert.equal(resolve(def(0.5)).k.clutter, 0.5);
  const c = resolve(def({ density: 0.5, clutter: 0.5, decals: false }));
  assert.equal(c.k.clutter, 0.25); assert.equal(c.k.decals, 0);
  assert.equal(resolve(def({ auto: false, place: [{ prop: 'crate', pos: [0, 0, 0] }] })).recipe, null);
  assert.equal(resolve(def(undefined), '', [false]), null);
  assert.equal(resolve(def(undefined), '', [{ density: 2 }]).k.clutter, 2);
  // bare places stay bare unless asked
  for (const id of ['construct', 'awk-code', 'awk-interrogation', 'dojo']) assert.equal(resolve({ ...SETS[id], env: {} }), null, id);
  assert.equal(resolve({ id: 'construct', env: { dress: 'faint' } }).recipe.name, 'faint');
});

test('variants merge over the set and lists add up', () => {
  const def = { id: 'x', view() {}, env: { dress: { theme: 'home', keepOut: [[0, 0, 1, 1]] } }, variants: { v: { env: { dress: { density: 0.5, keepOut: [[2, 2, 3, 3]] } } }, off: { env: { dress: false } } } };
  const c = resolve(def, 'v');
  assert.equal(c.recipe.name, 'home'); assert.equal(c.k.clutter, 0.5); assert.equal(c.keepOut.length, 2);
  assert.equal(resolve(def, 'off'), null);
  // the merged definition the view passes already carries the variant's value
  const merged = { ...def, env: def.variants.v.env };
  assert.equal(resolve(merged, 'v', [], { baseEnv: def.env.dress }).recipe.name, 'home');
  assert.deepEqual(merge({ theme: 'home', density: 2 }, { replace: true, theme: 'ship' }), { theme: 'ship' });
  // replacing the table holds for variants and for calls made during build
  const own = { replace: true, theme: 'hotel', keepOut: [[0, 0, 1, 1]] }, alt = { replace: true, theme: 'hotel', keepOut: [[2, 2, 3, 3]] };
  const laf = { id: 'lafayette', view() {}, env: { dress: own }, variants: { bricked: { env: { dress: alt } } } };
  const rv = resolve(laf, 'bricked'), rc = resolve(laf, '', [{ density: 0.5 }]);
  assert.deepEqual(rv.keepOut, alt.keepOut); assert.ok(!rv.arenas && !rv.avoid && !rv.add);
  assert.deepEqual(rc.keepOut, own.keepOut); assert.ok(!rc.avoid && rc.k.clutter === 0.5);
});

test('layers can be scaled, replaced and extended', () => {
  const c = resolve({ id: 'x', env: { dress: { theme: 'alley', layers: { litter: 0.5, wall: false, base: 'crate', 'decals.mid': false }, add: { corner: 'drum*2' } } } });
  assert.equal(c.recipe.litter.rate, THEMES.alley.litter.rate / 2);
  assert.equal(c.recipe.wall, null); assert.equal(c.recipe.base.mix, 'crate'); assert.equal(c.recipe.decals.mid, null);
  assert.ok(c.recipe.corner.mix.some(e => e.name === 'drum' && e.w === 2));
  assert.ok(THEMES.alley.wall, 'the shared recipe is untouched');
});

test('every set in the game has a table entry and unknown sets get a guess', t => {
  // sets added later fall back to a guess until the table catches up
  for (const id of Object.keys(SETS)) if (!(id in TABLE)) t.diagnostic(`no dressing entry for ${id}, guessing ${guessTheme(SETS[id])}`);
  assert.ok(Object.keys(SETS).filter(id => id in TABLE).length > 40);
  assert.equal(guessTheme({ id: 'new-rooftop', view() {} }), 'roof');
  assert.equal(guessTheme({ id: 'x', look: 'construct', view() {} }), null);
  assert.equal(guessTheme({ id: 'x' }), null);
});

test('quality scales cost and min draws nothing', () => {
  assert.equal(levelFor({ detail: 0 }).on, false);
  for (let i = 1; i < LEVELS.length; i++) for (const k of ['tris', 'decals', 'viewM', 'density']) assert.ok(LEVELS[i][k] > LEVELS[i - 1][k], k);
  assert.ok(LEVELS[2].tris + LEVELS[2].dtris <= 40000);
  assert.ok(levelFor({ detail: 2, handheld: true }).tris < LEVELS[2].tris);
  assert.equal(levelFor({ detail: 3, shadows: 0 }).shadows, false);
});

test('traces round-trip and decode', () => {
  const a = [0, 5, -3, 100000, -7, 12, 0, 0, 99999];
  assert.deepEqual(decodeInts(encodeInts(a, 3), 3), a);
  for (const [id, t] of Object.entries(TRACES)) {
    assert.ok(SETS[id], id);
    const d = decodeTrace(t);
    for (const p of [...d.walk, ...d.fight, ...d.cams.map(c => c.pos)]) assert.ok(p.every(Number.isFinite), id);
  }
});

// ------------------------------------------------------------------ geometry queries
test('soup queries find the right triangles', () => {
  const s = new Soup(), a = surf(s, 'concrete');
  s.box(0, 0, 0, 2, 1, 2, a); s.build([-5, -5, 5, 5]);
  assert.equal(s.below(1, 3, 1, 5).y, 1);
  assert.equal(s.above(1, -1, 1, 5).y, 0);
  assert.equal(s.column(0.5, 1.2, -1, 5).length, 2);
  const h = s.ray(-3, 0.5, 1, 1, 0, 0, 10); assert.ok(Math.abs(h.d - 3) < 1e-6); assert.deepEqual(h.n, [-1, 0, 0]);
  assert.equal(s.ray(-3, 1.5, 1, 1, 0, 0, 10), null);
  assert.ok(s.overlaps(2.2, 0.5, 1, 1, 0, 0.3, 0.2, 0.3));
  assert.ok(!s.overlaps(2.5, 0.5, 1, 1, 0, 0.3, 0.2, 0.3));
});

test('surfaces are classified and relief is read', () => {
  const m = o => ({ name: '', color: { r: 0.5, g: 0.5, b: 0.5 }, roughness: 0.8, metalness: 0, userData: {}, ...o });
  assert.equal(kindByName('tx_brick_red'), 'brick');
  assert.equal(classify(m({ name: 'asphalt' })).kind, 'asphalt');
  assert.ok(classify(m({ name: 'window_glass' })).flags & F.GLASS);
  assert.equal(classify(m({ name: 'd_grime' })).flags, F.MARK);
  assert.equal(classify(m({ isShaderMaterial: true })).flags, 0);
  assert.equal(classify(m({ userData: { mx: { id: 'brick', kind: 'std', avg: [0.3, 0.2, 0.1] } } })).kind, 'brick');
  assert.equal(classify(m({ userData: { dress: { kind: 'wood' } } })).kind, 'wood');
  const fin = (name, kind) => classify(m({ name, userData: { finish: { kind } } })).kind;
  assert.equal(fin('tx_marble', 'stone'), 'polished'); assert.equal(fin('tx_carpet', 'fabric'), 'carpet'); assert.equal(fin('tx_asphalt', 'ground'), 'asphalt');
  assert.equal(fin('tx_pavers', 'concrete'), 'paving'); assert.equal(fin('tx_floor', 'concrete'), 'concrete'); assert.equal(fin('tx_wood', 'metal'), 'metal');
  assert.ok(!(classify(m({ userData: { dress: false } })).flags & F.DECAL));
  assert.equal(reliefDepth(m({ normalMap: {}, userData: { pom: { depth: 0.03 } } })), 0.03);
  assert.equal(reliefDepth(m({ userData: { pom: { depth: 0.03 } } })), 0);
  assert.equal(reliefDepth(m({ userData: { mx: { id: 'brick', kind: 'std' }, pom: false } })), 0);
  assert.ok(suits('corrode', 'metal') && !suits('corrode', 'brick') && !suits('crack', 'carpet'));
});

test('decals conform to the geometry under them', () => {
  const s = new Soup(), a = surf(s, 'concrete'), g = surf(s, 'glass', { flags: F.SOLID | F.GLASS });
  s.quad([-2, 0, 2], [0, 0, 2], [0, 0, -2], [-2, 0, -2], a);
  s.quad([0, 0.03, 2], [2, 0.03, 2], [2, 0.03, -2], [0, 0.03, -2], a);
  s.quad([3, 0, 2], [5, 0, 2], [5, 0, -2], [3, 0, -2], g);
  s.build([-6, -6, 6, 6]);
  const fr = frame([0, 1, 0]);
  const m = project(s, [0, 0, 0], fr, 1, 1, { depth: 0.1, lift: 0 });
  assert.ok(Math.abs(m.cover - 1) < 1e-3 && Math.abs(m.spread - 0.03) < 1e-3);
  for (let i = 0; i < m.pos.length; i += 3) {
    assert.ok(Math.abs(m.pos[i]) <= 0.5001 && Math.abs(m.pos[i + 2]) <= 0.5001);
    assert.ok(Math.abs(m.pos[i + 1] - (m.pos[i] > 1e-4 ? 0.03 : m.pos[i] < -1e-4 ? 0 : m.pos[i + 1])) < 1e-4);
  }
  assert.ok(m.uv.every(v => v > -1e-6 && v < 1 + 1e-6));
  assert.ok(Math.abs(project(s, [2, 0.03, 0], fr, 1, 1).cover - 0.5) < 1e-3);
  assert.equal(project(s, [4, 0, 0], fr, 1, 1), null);
  // winding faces out
  for (let i = 0; i < m.pos.length; i += 9) {
    const P = m.pos, ux = P[i + 3] - P[i], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vz = P[i + 8] - P[i + 2];
    assert.ok(uz * vx - ux * vz > 0);
  }
  // on a wall the image stands upright and reads left to right
  const w = frame([0, 0, 1]); assert.ok(dot(w.b, [0, 1, 0]) > 0.99 && dot(w.t, [1, 0, 0]) > 0.99);
  assert.ok(Math.abs(snap(s, [-1, 0.2, 0], [0, 1, 0]).p[1]) < 1e-6);
});

test('dense flat geometry collapses to a quad', () => {
  const s = new Soup(), a = surf(s, 'concrete');
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const x = i * 0.1 - 1, z = j * 0.1 - 1; s.quad([x, 0, z + 0.1], [x + 0.1, 0, z + 0.1], [x + 0.1, 0, z], [x, 0, z], a); }
  s.build([-2, -2, 2, 2]);
  const m = project(s, [0, 0, 0], frame([0, 1, 0]), 1.5, 1.5, { maxTris: 48 });
  assert.equal(m.pos.length / 9, 2); assert.ok(m.cover > 0.95);
});

// ------------------------------------------------------------------ layout
test('layout finds floor, walls, corners, the doorway, tops and stairs', () => {
  const { L } = B();
  const area = L.nodes.length * L.cell ** 2;
  assert.ok(area > 170 && area < 195, `area ${area}`);
  assert.equal(L.corners.filter(c => c.h > 2).length, 8);
  assert.equal(L.doors.length, 1);
  assert.ok(flatDist([L.doors[0].x, 0, L.doors[0].z], [2, 0, 0]) < 0.3);
  for (const w of L.walls.filter(w => w.h > 2 && w.x < 2.5)) {
    const a = w.at(0), b = w.at(w.len);
    assert.ok(!(Math.min(a[0], b[0]) < 1.8 && Math.max(a[0], b[0]) > 2.2), 'no wall runs through the partition');
    assert.ok(Math.abs(a[0]) < 8.05 && Math.abs(b[0]) < 8.05);
    assert.ok(Math.abs(w.h - 3.2) < 0.1);
  }
  assert.ok(L.tops.some(t => Math.abs(t.y - 0.76) < 0.01 && Math.abs(t.area - 1.6) < 0.4));
  assert.ok(L.nodes.some(n => n.k & K.STAIR && n.x > 5 && n.z > 3.5));
  assert.ok(L.nodes.every(n => Math.abs(n.ceil - 3.2) < 0.01 || n.ceil < 3.2));
});

// ------------------------------------------------------------------ placement
test('placement is deterministic per seed', () => {
  assert.equal(sig(run(rooms({ stairs: true }))), sig(B()));
  assert.notEqual(sig(run(rooms({ stairs: true, dress: { theme: 'industrial', density: 1.5, seed: 7 } }))), sig(B()));
  const a = rng('x'), b = rng('x'); assert.equal(a(), b());
});

test('items rest on floors, walls, tops and ceilings without entering geometry', () => {
  const r = B(), on = new Set(r.props.map(p => p.on));
  for (const k of ['floor', 'wall', 'ceil']) assert.ok(on.has(k), k);
  assert.ok(r.props.some(p => p.layer === 'corner') && r.props.some(p => p.layer === 'base'));
  for (const p of r.props) {
    const b = p.box;
    assert.ok(b.every(Number.isFinite));
    assert.ok(b[0] > -8.05 && b[3] < 8.05 && b[2] > -6.05 && b[5] < 6.05 && b[1] > -0.05 && b[4] < 3.25, `${p.id} inside the rooms`);
    if (p.gen) continue;
    assert.ok(!boxHit(b, [1.92, 0, -6, 2.08, 3, -0.62]) && !boxHit(b, [1.92, 0, 0.62, 2.08, 3, 6]), `${p.id} clear of the partition`);
    if (p.on === 'floor') assert.ok(Math.abs(b[1]) < 0.03, p.id);
    if (p.on === 'top') assert.ok(Math.abs(b[1] - 0.76) < 0.03, p.id);
    if (p.on === 'ceil') { assert.ok(Math.abs(b[4] - 3.2) < 0.05, p.id); assert.ok(b[1] >= TUNE.ceilClearM - 0.01); }
    if (p.on === 'wall') assert.ok(Math.min(Math.abs(b[0] + 8), Math.abs(b[3] - 8), Math.abs(b[2] + 6), Math.abs(b[5] - 6), Math.abs(b[3] - 1.9), Math.abs(b[0] - 2.1)) < 0.05, `${p.id} touches a wall`);
  }
  const S = solid(r);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) assert.ok(flatDist(mid(S[i].box), mid(S[j].box)) > 0.1, 'items do not stack in one spot');
});

test('every theme and style dresses the fixture', () => {
  for (const t of [...Object.keys(THEMES), ...Object.keys(STYLES)]) {
    const r = run(rooms({ dress: { theme: t, density: 1.5 } }), { detail: 2 });
    assert.deepEqual(r.warnings, []);
    assert.ok(r.props.length + r.decals.length > 0, t);
    if (THEMES[t]) assert.ok(r.props.length > 5 && r.decals.length > 5, `${t}: ${r.props.length} props, ${r.decals.length} decals`);
  }
});

test('budgets hold and lower tiers place less', () => {
  const lo = run(rooms({ dress: dense({ density: 4 }) }), { detail: 1 }), md = run(rooms({ dress: dense({ density: 4 }) }), { detail: 2 });
  assert.ok(lo.P.tris <= LEVELS[1].tris && md.P.tris <= LEVELS[2].tris);
  assert.ok(lo.decals.length <= LEVELS[1].decals && md.decals.length <= LEVELS[2].decals);
  assert.ok(lo.P.tris < md.P.tris && lo.decals.length < md.decals.length);
  const few = run(rooms({ dress: dense({ density: 0.3 }) })), many = run(rooms({ dress: dense({ density: 1.2 }) }));
  assert.ok(few.props.length < many.props.length && few.decals.length < many.decals.length);
  for (const p of md.props) if (p.size < TUNE.shadowMinM) assert.equal(p.shadow, false, p.id);
});

test('clutter keeps clear of anchors, routes, doors and stairs', () => {
  const r = run(rooms({ stairs: true, dress: dense() }));
  const anchors = [[-6, 0, 3], [-1, 0, 2], [5, 0, -2]];
  assert.ok(r.safe.routes.length >= 2);
  for (const p of solid(r)) {
    const c = mid(p.box);
    for (const a of anchors) assert.ok(flatDist(c, a) > TUNE.anchorClearM * 0.8, `${p.id} on an anchor`);
    assert.ok(flatDist(c, [2, 0, 0]) > 0.9, `${p.id} in the doorway`);
    assert.ok(!(c[0] > 4.8 && c[2] > 3.3), `${p.id} on the stairs`);
    for (const path of r.safe.routes) for (const n of path) assert.ok(flatDist(c, [n.x, 0, n.z]) > TUNE.routeClearM * 0.7, `${p.id} on a route`);
    assert.equal(r.safe.floor(c[0], 0, c[2], 0, 0.01, 0.01, NO_SOLID), 0);
  }
});

test('recorded play, cover, props and cameras are respected', () => {
  const walk = Array.from({ length: 36 }, (_, i) => [-7.5 + i * 0.25, 0, -5.5]);
  const trace = { walk, use: [{ pos: [7.5, 0, -3], r: 1.2 }], fight: [[-7.5, 0, 0]], cams: [{ pos: [3, 0.5, -4], look: [7.8, 0.5, -5.8] }] };
  const colliders = [{ box: [-7.9, 0.5, 4.5, 0.2, 1, 2], tag: 'cover' }];
  const props = [{ id: 'p', kind: 'crate', moving: true, box: [-5, 0, 5, -4, 1, 6] }];
  const r = run(rooms({ dress: dense({ density: 3 }), colliders }), { trace, props });
  assert.ok(solid(r).length > 5);
  for (const p of solid(r)) {
    const c = mid(p.box);
    for (const w of walk) assert.ok(flatDist(c, w) > TUNE.walkClearM * 0.8, `${p.id} on a walked path`);
    assert.ok(flatDist(c, [7.5, 0, -3]) > 1.1, `${p.id} at an interaction`);
    assert.ok(flatDist(c, [-7.5, 0, 0]) > 1, `${p.id} in a fight`);
    assert.ok(!(c[0] < -7.1 && c[2] > 3.5 && c[2] < 5.5), `${p.id} against cover`);
    assert.ok(!boxHit(p.box, props[0].box, 0.25), `${p.id} in a moving prop`);
    assert.ok(!segBox(trace.cams[0].pos, trace.cams[0].look, p.box, 0.2), `${p.id} across a shot`);
  }
});

test('fight outlines are built, merged and stored', () => {
  const H = hull([[0, 0], [4, 0], [4, 3], [0, 3], [2, 1], [4, 0]]);
  assert.equal(H.length, 4); assert.equal(hullArea(H), 12);
  assert.equal(hullDist(H, 2, 1), 0); assert.equal(hullDist(H, 6, 1), 2); assert.equal(hullDist([[0, 0], [2, 0]], 1, 1), 1);
  const pts = [[0, 0, 0], [3, 0, 0], [3, 0, 3], [40, 0, 0], [41, 0, 2], [43, 0, 0], [1, 10, 1], [2, 10, 2], [3, 10, 0]];
  const A = arenasOf(pts);
  assert.equal(A.length, 3, 'separate places and storeys stay apart');
  assert.equal(mergeArenas([{ y: 0, hull: H }, { y: 0, hull: hull([[1, 0], [5, 0], [5, 3], [1, 3]]) }, { y: 8, hull: H }]).length, 2);
  const back = decodeTrace({ a: [encodeArena({ y: 14, hull: [[-3.5, 2], [4, -1.5], [6, 8]] })] }).arenas[0];
  assert.deepEqual(back, { y: 14, hull: [[-3.5, 2], [4, -1.5], [6, 8]] });
});

test('solid clutter stays off the whole floor a fight covers', () => {
  // fighters circled the left room and never crossed its middle
  const ring = Array.from({ length: 24 }, (_, i) => [-3 + Math.cos(i / 24 * 6.283) * 3.5, 0, Math.sin(i / 24 * 6.283) * 4]);
  const open = { theme: { from: 'industrial', open: { rate: 30, mix: 'crate drum', max: 60 } }, density: 2 };
  const r = run(rooms({ dress: open }), { trace: { fight: ring, arenas: arenasOf(ring) } });
  assert.ok(r.L.find(-3, 0, 2, 0.5).k & K.FIGHT, 'the middle of the ring is cleared');
  assert.ok(r.L.find(-7.5, 0, -5.5, 0.5).k & K.FIGHT, 'and the corners of the room around it');
  assert.ok(!(r.L.find(6, 0, -4, 0.5).k & K.FIGHT), 'the room next door is left alone');
  assert.ok(solid(r).length > 2);
  for (const p of solid(r)) assert.ok(mid(p.box)[0] > 2, `${p.id} in the arena`);
  // traces without outlines are covered too
  assert.ok(run(rooms({ dress: open }), { trace: { fight: ring } }).L.find(-3, 0, 2, 0.5).k & K.FIGHT);
  // declared arenas, and opting out
  const d = run(rooms({ dress: { ...open, arenas: [[2, -7, 9, 7], { at: [-6, 0, -4], r: 1.5 }] } }));
  for (const p of solid(d)) { const c = mid(p.box); assert.ok(c[0] < 2 && flatDist(c, [-6, 0, -4]) > 1.4, `${p.id} in a declared arena`); }
  const off = run(rooms({ dress: { ...open, arenas: false } }), { trace: { fight: ring, arenas: arenasOf(ring) } });
  assert.ok(solid(off).some(p => mid(p.box)[0] < 1.5));
  assert.equal(merge({ arenas: [[0, 0, 1, 1]] }, { arenas: [[2, 2, 3, 3]] }).arenas.length, 2);
});

test('every recorded fight has an outline and the known arenas are covered', () => {
  for (const [id, t] of Object.entries(TRACES)) {
    const d = decodeTrace(t);
    if (d.fight.length > 10) assert.ok(d.arenas.length, `${id} has fights but no arena`);
    for (const a of d.arenas) assert.ok(Number.isFinite(a.y) && a.hull.length >= 2 && a.hull.flat().every(Number.isFinite), id);
  }
  const covered = (id, x, z, y = 0, v = '') => decodeTrace(TRACES[id], v).arenas.some(a => Math.abs(a.y - y) < 1.5 && hullDist(a.hull, x, z) < TUNE.arenaClearM[0])
    || [].concat(resolve({ id, view() {}, env: {} }, v).arenas || []).map(areaBox).some(b => x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] - 0.5 && y <= b[4]);
  // the rooftop brawl, including where vents once stood
  const roof = SETS['gov-roof'].anchors;
  for (const [x, z] of [[8.3, 3.2], [6.3, 8.5], ...['duel', 'agent', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'].filter(k => roof[k]).map(k => [roof[k][0], roof[k][2]])]) assert.ok(covered('gov-roof', x, z), `gov-roof ${x},${z}`);
  for (const [id, x, z, y] of [['gov-lobby', 0, -7], ['gov-lobby', 6, -20], ['fin-subway', 0, -25], ['fin-subway', 0, 30], ['fin-street', 13, -55], ['btr-walls', 0, 0], ['btr-walls', 4, 0, 14]]) assert.ok(covered(id, x, z, y), `${id} ${x},${z}`);
  for (const [id, v, x, z] of [['hotel', 'day', 0, -5], ['hotel', 'night', 5, 1], ['lafayette', 'bricked', 0, 0]]) assert.ok(covered(id, x, z, 0, v), `${id}:${v} ${x},${z}`);
});

test('recorded fights apply only to the variant they happened in', () => {
  const ring = Array.from({ length: 24 }, (_, i) => [Math.floor(-3 + Math.cos(i / 24 * 6.283) * 3.5), 0, Math.floor(Math.sin(i / 24 * 6.283) * 4)]);
  const t = { w: encodeInts([10, 0, 0], 3), v: { fight: { f: encodeInts(ring.flat(), 3), a: arenasOf(ring.map(([i, y, j]) => [i + 0.5, y, j + 0.5])).map(encodeArena) } } };
  assert.equal(decodeTrace(t).arenas.length, 1);
  assert.equal(decodeTrace(t, 'fight').fight.length, 24);
  for (const v of ['', 'talk']) { const d = decodeTrace(t, v); assert.equal(d.fight.length + d.arenas.length, 0); assert.equal(d.fought.length, 24); assert.equal(d.walk.length, 1); }
  // sets played in one variant only
  assert.equal(decodeTrace({ f: t.v.fight.f, a: t.v.fight.a }, '').arenas.length, 1);
  const open = { theme: { from: 'industrial', open: { rate: 30, mix: 'crate drum', max: 60 } }, density: 2 };
  assert.ok(run(rooms({ dress: open }), { trace: decodeTrace(t, 'fight') }).L.find(-3, 0, 2, 0.5).k & K.FIGHT);
  const calm = run(rooms({ dress: open }), { trace: decodeTrace(t, 'talk') });
  assert.ok(!(calm.L.find(-3, 0, 2, 0.5).k & K.FIGHT) && solid(calm).some(p => mid(p.box)[0] < 1.5));
  // the red pill scene in the Lafayette
  for (const v of ['', 'night', 'day']) {
    assert.equal(decodeTrace(TRACES.lafayette, v).arenas.length, 0, v);
    assert.ok(!resolve({ id: 'lafayette', view() {}, env: {} }, v).arenas, v);
  }
  for (const [id, e] of Object.entries(TRACES)) for (const v of Object.keys(e.v || {})) assert.ok(!v || SETS[id].variants?.[v], `${id}:${v}`);
});

test('ceiling cables run as a bundle along the room', () => {
  const r = run(rooms({ dress: { theme: { from: 'custom', ceil: { rate: 3, mix: 'hanging_cables', max: 3 } } } }));
  const C = r.props.filter(p => p.id === 'hanging_cables');
  assert.ok(C.length >= 1 && C.length <= 3);
  for (const p of C) {
    const [w, , d] = p.p.size;
    assert.ok(p.gen && Math.min(w, d) < 0.3 && Math.max(w, d) > 2.4, `${w} x ${d}`);
    assert.ok(Math.abs(p.box[4] - 3.2) < 0.05 && p.box[1] >= TUNE.ceilClearM - 0.01);
    assert.ok(p.box[3] < 1.95 || p.box[0] > 2.05, 'stays in one room');
  }
  assert.ok(PROPS.hanging_cables.size[0] < 0.3, 'the model is a bundle too');
  const off = run(rooms({ dress: { theme: { from: 'custom', runs: { rate: 6, kinds: ['droop'] } }, avoid: ['hanging_cables'] } }));
  assert.equal(off.props.length, 0);
});

test('automatic dressing keeps a restrained palette', () => {
  const chroma = c => { const v = srgb(c); return Math.max(...v) - Math.min(...v); };
  for (const p of Object.values(PROPS)) if (p.tints && p.id !== 'suitcase') { assert.ok(p.quiet, p.id); for (const c of p.quiet) assert.ok(chroma(c) <= 0.22, `${p.id} ${c}`); }
  const r = run(rooms({ dress: dense({ place: [{ prop: 'drum', pos: [5, 0, 2] }, { decal: 'tag2', pos: [-3, 1.6, -5.9], normal: '+z' }] }) }));
  assert.ok(!r.made[0][0].mute && !r.made[1][0].mute, 'hand placements keep their colours');
  assert.ok(PROPS.drum.tints.includes(r.made[0][0].tint));
  const auto = r.props.filter(p => !p.manual);
  assert.ok(auto.length && auto.every(p => p.mute === TUNE.mute));
  for (const p of auto) if (p.tint) assert.ok(p.p.quiet.includes(p.tint));
  assert.ok(r.decals.some(d => !d.manual && d.mute > 0) && !r.decals.some(d => d.d.mode !== 'over' && d.mute));
  assert.ok(run(rooms({ dress: dense({ mute: 0 }) })).props.every(p => !p.mute));
  // what does not belong stays out
  const used = t => LAYERS.flatMap(l => [...parseMix(t[l]?.mix).map(e => e.name), ...(t[l]?.list || []).map(e => e[0])]).flatMap(n => propIds(n));
  for (const t of ['street', 'subway', 'hotel']) for (const id of ['wet_floor', 'cone']) assert.ok(!used(THEMES[t]).includes(id), `${id} in ${t}`);
  const ten = run(rooms({ wall: 'plaster', dress: { ...TABLE['btr-tenement'], density: 3 } }));
  assert.ok(ten.decals.length > 5 && !ten.decals.some(d => d.d.group === 'tag'));
  // exclusions for the ground outside
  const out = run(rooms({ ceiling: false, floor: 'asphalt', dress: { theme: 'hotel', outside: { theme: 'alley', layers: { base: { rate: 6, mix: 'drum crate' } }, density: 2, avoid: ['drum'] } } }));
  assert.ok(out.props.some(p => p.id === 'crate') && !out.props.some(p => p.id === 'drum'));
});

test('the wrecked lobby gets granite debris and soot on a modest budget', () => {
  const def = { id: 'gov-lobby', view() {}, env: {}, variants: { wrecked: {} } }, c = resolve(def, 'wrecked');
  assert.equal(c.recipe.name, 'wreck'); assert.ok(c.aftermath); assert.equal(c.arenas, false);
  const W = STYLES.wreck;
  for (const l of LAYERS) for (const e of parseMix(W[l]?.mix)) for (const id of propIds(e.name)) assert.match(id, /^granite_/, id);
  assert.match(W.decals.floor.mix, /soot/); assert.match(W.decals.mid.mix, /soot/);
  // an author's own version of the same thing
  const own = { ...def, env: { dress: { theme: 'lobby', layers: { base: false }, keepOut: [[-9, -40, 9, 10]] } }, variants: { wrecked: { env: { dress: { theme: 'wreck', density: 0.5, layers: { open: false }, keepOut: [[-2, -38, 2, -24]] } } } } };
  const o = resolve(own, 'wrecked');
  assert.ok(o.recipe.base && !o.recipe.open && o.aftermath); assert.equal(o.keepOut.length, 2);
  // debris gathers around what broke, even where the fight was
  const R = rooms({ floor: 'polished', wall: 'polished', dress: { theme: 'wreck', density: 2, aftermath: true } });
  R.def.props = { p1: { kind: 'pillar', pos: [-6, 0, -4], size: [1, 3, 1], breakable: true } };
  const fight = [[-6, 0, -3], [-5, 0, -3], [-4, 0, -3], [-6, 0, -2]];
  const r = run(R, { detail: 2, trace: { fight, arenas: arenasOf(fight) } });
  assert.ok(r.props.length > 5 && r.props.every(p => p.id.startsWith('granite')));
  assert.ok(r.decals.some(d => d.d.group === 'soot'));
  assert.ok(r.P.tris <= LEVELS[2].tris * W.budget);
  const near = r.props.filter(p => flatDist(mid(p.box), [-6, 0, -4]) < 4).length;
  assert.ok(near / r.props.length > 0.2, `${near} of ${r.props.length} near the pillar`);
});

test('keep-out areas, limits, zones and exclusions apply', () => {
  assert.deepEqual(keepOut([0, 0, 2, 2]).box, [0, -1e4, 0, 2, 1e4, 2]);
  assert.equal(keepOut('a', { a: [1, 0, 1, 0] }).r, 1);
  assert.equal(keepOut({ path: [[0, 0, 0], [1, 0, 0]], r: 2 }).r, 2);
  assert.deepEqual(areaBox({ pos: [0, 1, 0], size: [2, 2, 2] }), [-1, 0, -1, 1, 2, 1]);
  const left = [-9, -1, -7, 2, 5, 7];
  const r = run(rooms({ dress: dense({ keepOut: [{ box: left, what: 'all' }], avoid: ['drum', 'oil'] }) }));
  assert.ok(r.props.length && r.decals.length);
  for (const p of r.props) assert.ok(mid(p.box)[0] > 2, p.id);
  for (const d of r.decals) assert.ok(d.c[0] > 2, d.d.id);
  assert.ok(!r.props.some(p => p.id === 'drum') && !r.decals.some(d => d.d.group === 'oil'));
  const a = run(rooms({ dress: dense({ area: [2, -7, 9, 7] }) }));
  for (const p of a.props.filter(p => !p.gen)) assert.ok(mid(p.box)[0] > 1.9, p.id);
  const z = run(rooms({ dress: { theme: 'office', density: 2, zones: [{ area: [2, -7, 9, 7], theme: { from: 'custom', base: { rate: 4, mix: 'drum' } } }] } }));
  const right = z.props.filter(p => mid(p.box)[0] > 2.1);
  assert.ok(right.length > 0 && right.every(p => p.id === 'drum'));
  assert.ok(z.props.some(p => mid(p.box)[0] < 1.9));
});

test('decals suit their surface and sink into relief', () => {
  const r = run(rooms({ wall: 'brick', wallO: { relief: 0.016 }, floor: 'carpet', dress: dense({ theme: 'hotel' }) }));
  for (const d of r.decals) {
    assert.ok(suits(d.d.group, d.kind), `${d.d.id} on ${d.kind}`);
    if (d.kind === 'brick') assert.ok(d.sink > 0 && d.sink < 0.016); else assert.equal(d.sink, 0);
    for (let i = 0; i < d.mesh.pos.length; i += 3) assert.ok(Math.abs(d.mesh.pos[i]) < 8.21 && Math.abs(d.mesh.pos[i + 2]) < 6.21);
  }
  assert.ok(r.decals.some(d => d.kind === 'brick'));
  const deep = run(rooms({ wall: 'concrete', wallO: { relief: 0.05 }, dress: dense() }));
  assert.ok(!deep.decals.some(d => d.relief === 0.05 && d.d.hard >= 0.7), 'rigid decals avoid deep relief');
  const glass = run(rooms({ wall: 'glass', wallO: { flags: F.SOLID | F.GLASS | F.NOSTAND }, dress: dense() }));
  assert.ok(!glass.props.some(p => p.on === 'wall') && !glass.decals.some(d => d.kind === 'glass'));
});

test('streets get kerb furniture and road marks', () => {
  const r = run(street());
  assert.ok(r.L.nodes.some(n => n.kerb));
  assert.ok(!r.L.nodes.some(n => n.k & K.STAIR), 'a kerb is not a stair');
  assert.ok(r.props.some(p => p.layer === 'kerb'));
  assert.ok(r.decals.some(d => d.kind === 'asphalt' && /oil|tyre|patch|pothole|manhole/.test(d.d.group)));
  for (const p of r.props.filter(p => p.layer === 'base' || p.layer === 'kerb')) assert.ok(Math.abs(p.box[1] - 0.15) < 0.03, p.id);
});

// ------------------------------------------------------------------ hand placement
test('parked cars and stalls merged into the set take no dressing', () => {
  const car = { box: [0, 0.7, 3, 1.8, 1.4, 4.6], yaw: Math.PI / 2, mat: 'metal' }, van = { box: [10, 1.5, 4, 2.5, 3, 9], yaw: Math.PI / 2, mat: 'metal' };
  const stall = { box: [-8, 0.7, -5.5, 3, 1.1, 1.6], mat: 'wood', tag: 'cover' }, unseen = { box: [8, 0.7, -5.5, 3, 1.1, 1.6], mat: 'wood', tag: 'cover' };
  const cols = new World({ colliders: [car, van, stall, { box: [0, 2, 0, 0.8, 4, 0.8], tag: 'cover' }, { box: [0, 1, 0, 2, 2, 5], mat: 'concrete' }] }).cols;
  assert.deepEqual(cols.map(thingOf), ['vehicle', 'vehicle', 'cover', null, null]);
  const S = street({ dress: { theme: { from: 'street', top: { rate: 5, mix: 'cup bottle', max: 50 }, base: { rate: 6, mix: 'box_m' }, wall: { rate: 6, list: [['wall_vent', 1, 1.2, 2]] } }, density: 2, routes: false } });
  const body = surf(S.soup, 'painted');
  for (const c of [car, van, stall]) { const [x, y, z, w, h, d] = c.box, [ex, ez] = c.yaw ? [d / 2, w / 2] : [w / 2, d / 2]; S.soup.box(x - ex, y - h / 2, z - ez, x + ex, y + h / 2, z + ez, body); }
  S.def.colliders = [car, van, stall, unseen];
  const r = run(S);
  assert.equal(r.safe.things.length, 4);
  assert.ok(r.props.length > 3 && r.decals.length > 3);
  const inside = (p, c, pad = 0) => { const [x, y, z, w, h, d] = c.box, [ex, ez] = c.yaw ? [d / 2, w / 2] : [w / 2, d / 2]; return Math.abs(p[0] - x) < ex + pad && Math.abs(p[2] - z) < ez + pad && p[1] > y - h / 2 + 0.1; };
  for (const c of S.def.colliders) {
    for (const p of r.props) assert.ok(!inside(mid(p.box), c), `${p.id} on an object`);
    for (const w of r.L.walls) assert.ok(!inside([w.x, w.y + 0.5, w.z], c, 0.05), 'an object read as a wall');
  }
  for (const d of r.decals) assert.ok(!inside(d.c, car, 0.05) && !inside(d.c, van, 0.05), `${d.d.id} on a vehicle`);
});

test('the market zone covers both rows of stalls and named routes are followed', () => {
  const def = SETS['fin-street'], zone = TABLE['fin-street'].zones.find(z => z.theme === 'market'), b = areaBox(zone.area);
  const stalls = def.colliders.filter(c => c.tag === 'cover' && c.mat === 'wood' && c.box[0] < 20);
  assert.ok(stalls.length > 10);
  for (const c of stalls) for (const x of [c.box[0] - 0.95, c.box[0] + 0.95]) assert.ok(x > b[0] && x < b[3] && c.box[2] > b[2] && c.box[2] < b[5], `stall at ${c.box[0]},${c.box[2]}`);
  for (const x of [3, 17]) assert.ok(x > b[0] && x < b[3]);
  assert.ok(pathsOf(def).length >= 3);
  assert.equal(pathsOf({ route: [[0, 0, 0], [1, 0, 0]], climb: [[0, 0, 0], [0, 1, 0]] }).length, 2);
  assert.equal(pathsOf({}).length, 0);
});

test('hand placement snaps, strips, scatters and builds runs', () => {
  const place = [
    { decal: 'poster1', pos: [-3, 1.6, -5.9], normal: '+z' },
    { decal: 'crack1', pos: [0, 0.1, 4], size: 1.5 },
    { decal: 'tape_line', pos: [-6, 0, -4], to: [0, 0, -4], normal: 'up' },
    { prop: 'crate', pos: [5, 0.2, 2], yaw: 0.5, tag: 'x' },
    { prop: 'junction_box', pos: [7.7, 1.5, 0] },
    { prop: 'sprinkler', pos: [5, 3, 0] },
    { prop: 'drum', pos: 'other' },
    { scatter: { mix: 'can1_down cup_down', at: [-5, 0, -3], r: 1.5, count: 10, exact: true } },
    { scatter: { mix: 'brick', area: [3, -5, 7, -3], count: 6, exact: true } },
    { scatter: { decals: 'stain', at: [5, 0, 0], r: 1, count: 3, exact: true } },
    { cable: { from: [-7, 3, 0], to: [1, 3, 0], sag: 0.5, count: 2 } },
    { pipe: { path: [[-7.9, 0, 5], [-7.9, 2.5, 5], [-7.9, 2.5, -5]], r: 0.05 } },
    { prop: 'nothing-here', pos: [0, 0, 0] },
  ];
  const r = run(rooms({ dress: { auto: false, place } }));
  const M = r.made;
  assert.equal(r.warnings.length, 1);
  assert.ok(dot(M[0][0].n, [0, 0, 1]) > 0.99 && Math.abs(M[0][0].c[2] + 6) < 1e-3);
  assert.ok(dot(M[1][0].n, [0, 1, 0]) > 0.99 && M[1][0].w === 1.5);
  assert.ok(Math.abs(M[2].reduce((s, d) => s + d.w, 0) - 6) < 1e-6);
  assert.ok(Math.abs(M[3][0].m[13]) < 1e-6 && M[3][0].tag === 'x' && M[3][0].manual);
  assert.ok(Math.abs(M[4][0].m[12] - 8) < 1e-3 && M[4][0].m[8] < -0.99);
  assert.ok(Math.abs(M[5][0].m[13] - 3.2) < 1e-3);
  assert.equal(M[6][0].m[12], 5);
  assert.equal(M[7].length, 10); for (const p of M[7]) assert.ok(flatDist(mid(p.box), [-5, 0, -3]) < 1.6);
  assert.equal(M[8].length, 6); for (const p of M[8]) assert.ok(p.box[1] < 0.05, 'flat areas scatter on the floor');
  assert.equal(M[9].length, 3);
  assert.ok(M[10][0].gen && M[10][0].box[1] < 2.7 && M[11][0].src.idx.length > 0);
});

test('hand placements take precedence over automatic ones', () => {
  const r = run(rooms({ dress: dense({ place: [{ prop: 'ibc_tank', pos: [-7.3, 0, -5.3] }] }) }));
  const t = r.made[0][0];
  for (const p of solid(r)) if (p !== t) assert.ok(!boxHit(p.box, t.box, -0.05), p.id);
});
