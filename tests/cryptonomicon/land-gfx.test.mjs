import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import '../../games/cryptonomicon/js/gfx/build.js';
import { BUDGET, tierOf } from '../../games/cryptonomicon/js/gfx/land/budget.js';
import { SPECIES, species, BIG } from '../../games/cryptonomicon/js/gfx/land/flora.js';
import { recipe, fertility, outside } from '../../games/cryptonomicon/js/gfx/land/cover.js';
import { CARDS } from '../../games/cryptonomicon/js/gfx/cards.js';
import { QUALITY, TIERS } from '../../games/cryptonomicon/js/gfx/quality.js';
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';
import land from '../../games/cryptonomicon/js/gfx/ext/land.js';

const root = new URL('../../games/cryptonomicon/', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const tris = s => (s.leaf.index.count + (s.trunk ? s.trunk.index.count : 0)) / 3;

test('outdoor budgets follow the quality tiers and keep phones modest', () => {
  for (const t of TIERS) assert.equal(tierOf(QUALITY[t]), t);
  for (const k of Object.keys(BUDGET.min)) for (let i = 1; i < TIERS.length; i++) assert.ok(BUDGET[TIERS[i]][k] >= BUDGET[TIERS[i - 1]][k], `${k} ${TIERS[i]}`);
});

test('every plant grows finite geometry inside the atlas, cheaper with distance', () => {
  for (const [k, [u0, v0, u1, v1]] of Object.entries(CARDS)) assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0, k);
  for (const k of Object.keys(SPECIES)) {
    const s = [0, 1, 2].map(l => species(k, 0, l));
    for (const q of s) for (const g of [q.leaf, q.trunk]) if (g) for (const a of ['position', 'normal', 'uv', 'color']) assert.ok(g.attributes[a].array.every(Number.isFinite), `${k} ${a}`);
    assert.ok(s[0].leaf.index.count > 0, k);
    if (BIG.has(k)) assert.ok(tris(s[0]) < tris(s[1]) && tris(s[1]) < tris(s[2]) && tris(s[2]) < 4000, `${k} ${s.map(tris)}`);
  }
  const src = ['js/gfx/outdoor.js', 'js/gfx/trim.js', 'js/gfx/gorge.js', 'js/driveview.js', 'js/tunnelview.js'].map(read).join('\n');
  for (const [, k] of src.matchAll(/(?:trees|grove)\('(\w+)'/g)) assert.ok(SPECIES[k], k);
});

test('ground cover keeps off paths and tall growth stays outside', () => {
  const rec = recipe('jungle', {});
  assert.ok(fertility(rec, [1, 0]) < 0.05 && fertility(rec, [0, 0]) > 0.95);
  assert.equal(outside({ x0: -5, x1: 5, z0: -5, z1: 5 }, 8, 9), 5);
  for (const ch of CHAPTERS) for (const sc of ch.scenes) {
    const R = recipe(sc.set, sc.v); if (!R) continue;
    for (const l of R.layers) { assert.ok(SPECIES[l.kind], l.kind); if (['thicket', 'rattan', 'treefern', 'bush'].includes(l.kind)) assert.equal(l.where, 'out'); }
    for (const [k] of R.canopy || []) assert.ok(SPECIES[k], k);
  }
});

test('outdoor assets exist, fit the budget and use physical materials', () => {
  for (const m of land.models) assert.ok(existsSync(new URL('assets/' + m, root)), m);
  for (const p of land.props) for (const s of ['.bin', '.webp', '_n.webp', '_r.webp']) assert.ok(existsSync(new URL(`assets/${p}${s}`, root)), p + s);
  const dir = new URL('assets/ext/land/', root);
  const size = existsSync(dir) ? readdirSync(dir).reduce((a, f) => a + statSync(new URL(f, dir)).size, 0) : 0;
  assert.ok(size < 14e6, `${size} bytes`);
  for (const f of readdirSync(new URL('js/gfx/land/', root))) assert.ok(!/Mesh(Lambert|Phong|Toon)Material/.test(read('js/gfx/land/' + f)), f);
});

test('every architectural style builds sound geometry and keeps its footprint and random stream', async () => {
  const { SetCtx } = await import('../../games/cryptonomicon/js/gfx/setkit.js');
  const { STYLES, building } = await import('../../games/cryptonomicon/js/gfx/land/arch.js');
  const { SIGNS, ROOMS } = await import('../../games/cryptonomicon/js/gfx/land/street-atlas.js');
  const { GROUPS } = await import('../../games/cryptonomicon/js/gfx/land/windows.js');
  const { rng } = await import('../../games/cryptonomicon/core/util.js');
  assert.equal(ROOMS.length, 16);
  for (const g of Object.values(GROUPS)) for (const n of g) assert.ok(ROOMS.includes(n), n);
  for (const [k, st] of Object.entries(STYLES)) {
    for (const n of [...st.signs, ...st.blades, ...st.doors, st.rail, ...(st.posters || [])]) assert.ok(SIGNS[n], n);
    for (const lod of [0, 1, 2]) for (const shop of [false, true]) {
      const S = new SetCtx({ seed: 3, name: 'x', v: { night: shop } });
      const H = building(S, 5, -4, 0.3, 13, 10, 4, { style: k, lod, shop, cols: !shop, lit: shop ? 0.4 : 0, alone: lod === 1, wall: 'brick' });
      assert.ok(H > 8, k); assert.equal(S.cols.length, 1); assert.equal(S.cols[0].hw, 6.5);
      for (const g of S.b.groups.values()) assert.ok(g.p.every(Number.isFinite) && g.n.every(Number.isFinite), `${k} ${lod}`);
      assert.ok(S.fronts.win.x.aRoom.a.every(Number.isFinite), k);
    }
  }
  const S = new SetCtx({ seed: 9, name: 'shanghai' }), r = rng(9);
  S.house(0, 0, 0, 12, 10, 3, { shop: true, awning: [1, 2] });
  for (let i = 0; i < 4; i++) if (r() < 0.6) r();
  assert.equal(S.r(), r());
});

test('hero models unpack soundly and suit their era and side', async () => {
  const { inflateSync } = await import('node:zlib');
  const { parsePack } = await import('../../games/cryptonomicon/js/gfx/assets.js');
  const { PACKS, unpackHero, choose, onCourse, isHero } = await import('../../games/cryptonomicon/js/gfx/land/heroes.js');
  const { COURSES } = await import('../../games/cryptonomicon/core/games/drive.js');
  const open = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const old = open('models.bin').meta.models;
  for (const [p, names] of Object.entries(PACKS)) {
    for (const s of ['.webp', '_n.webp', '_r.webp']) assert.ok(existsSync(new URL(`assets/ext/land/${p}${s}`, root)), p + s);
    const pk = open(`ext/land/${p}.bin`);
    assert.deepEqual(Object.keys(pk.meta.models).sort(), [...names].sort());
    for (const n of names) {
      const hi = unpackHero(pk, n), lo = unpackHero(pk, n, true);
      assert.ok(hi.uv.every(v => v >= 0 && v <= 1) && hi.p.every(Number.isFinite), n);
      assert.ok(hi.i.every(i => i < hi.p.length / 3) && lo.i.every(i => i < lo.p.length / 3), n);
      assert.ok(lo.i.length < hi.i.length * 0.6 && hi.i.length / 3 < 30000, `${n} ${hi.i.length / 3}`);
      if (old[n]) for (const k of n === 'turret' ? [2] : [0, 2]) assert.ok(Math.abs(hi.size[k] / old[n].ext[k] - 1) < 0.3, `${n} ${hi.size} vs ${old[n].ext}`);
    }
  }
  assert.equal(choose('truck', { set: 'shanghai' }).n, 'truckus');
  assert.equal(choose('truck', { set: 'jungle' }).n, 'truck');
  assert.equal(choose('truck', { set: 'ruins', tint: 0x403830 }).n, 'truckburnt');
  assert.equal(choose('truck', { set: 'road', era: 90 }).n, 'lorry');
  assert.equal(choose('crate', {}), null);
  assert.equal(onCourse('jeep', COURSES['jeep:overtake'], 90, 'ride'), 'jeepney');
  assert.equal(onCourse('jeep', COURSES['jeep:strafe'], 40, 'ride'), 'jeep');
  for (const C of Object.values(COURSES)) for (const era of [40, 90]) for (const n of [C.ride, ...C.obs, C.lead, C.chase].filter(Boolean)) for (const role of ['ride', 'lead', 'obs']) {
    const h = onCourse(n, C, era, role, 1); assert.ok(h === n || isHero(h), h);
  }
});

// Builds a set in node and checks its geometry.
async function build(set, v = {}, o = {}) {
  const { SetCtx } = await import('../../games/cryptonomicon/js/gfx/setkit.js');
  const { OUT } = await import('../../games/cryptonomicon/js/gfx/outdoor.js');
  const warn = console.warn; console.warn = () => {};
  try { const S = new SetCtx({ seed: 5, name: set, v: { ...v }, ...o }); OUT[set](S); S.b.emitBoxes(); return S; } finally { console.warn = warn; }
}
const sound = (S, what) => { let n = 0; for (const b of [S.b, S.far]) for (const g of b.groups.values()) { n += g.count; assert.ok(g.p.every(Number.isFinite) && g.n.every(Number.isFinite) && g.uv.every(Number.isFinite) && g.c.every(Number.isFinite), what); assert.ok(g.i.every(i => i < g.count), what); } return n; };

test('walkable vessels build sound geometry and leave their decks clear', async () => {
  for (const [set, kind] of [['deck'], ['deck', 'cargo'], ['boat'], ['boat', 'yacht'], ['boat', 'pamboat'], ['open']]) {
    const S = await build(set, kind ? { kind } : {});
    assert.ok(sound(S, `${set} ${kind}`) > 500);
    assert.ok(S.free(S.spawn.x, S.spawn.z, 0.3), `${set} ${kind} spawn`);
    for (const p of S.spots) assert.ok(S.free(p.x, p.z, 0.2), `${set} ${kind} spot`);
  }
});
