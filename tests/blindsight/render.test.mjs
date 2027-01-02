import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { analyse, solids, thinness, chamferBox, WEAR_ONLY, NO_EDGE } from '../../games/blindsight/js/gfx/shape.js';
import { finish, hasFinish, RELIEF_TIERS, reliefBudget, GRAIN } from '../../games/blindsight/js/gfx/finish.js';
import { ALBEDO, RELIEF, DECALS, SKIES } from '../../games/blindsight/js/gfx/baked.js';
import { dress, dressingModels, SIZE } from '../../games/blindsight/js/dressing.js';
import { buildLayout, SET_NAMES } from '../../games/blindsight/js/places.js';
import { LOOKS } from '../../games/blindsight/js/looks.js';
import { decode } from '../../games/blindsight/js/pack.js';

const asset = f => new URL(`../../games/blindsight/assets/${f}`, import.meta.url);
const KIT = {};
for (const f of readdirSync(asset('kit'))) {
  const b = gunzipSync(readFileSync(asset('kit/' + f))), pk = decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  for (const [n, m] of Object.entries(pk.models)) KIT[n] = { ...m, pk };
}
function part(name, mat) {
  const { pk, g } = KIT[name], [, start, cnt] = g.find(x => x[0] === mat), { pos, nrm, uv, tri } = pk.v, map = new Map(), P = [], N = [], T = [], I = [];
  for (let i = start; i < start + cnt; i++) {
    const k = tri[i];
    if (!map.has(k)) { map.set(k, map.size); P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); N.push(nrm[k * 3] / 127, nrm[k * 3 + 1] / 127, nrm[k * 3 + 2] / 127); T.push(uv[k * 2] / 128, uv[k * 2 + 1] / 128); }
    I.push(map.get(k));
  }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(T), idx: Uint32Array.from(I) };
}

// A box of separate faces, mapped one repeat to the metre.
function box(w, h, d, at = [0, 0, 0], into = { pos: [], nrm: [], uv: [], idx: [] }) {
  const H = [w / 2, h / 2, d / 2];
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const u = (k + 1) % 3, v = (k + 2) % 3, o = into.pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[k] = s * H[k]; p[u] = a * H[u]; p[v] = b * H[v]; n[k] = s;
      into.pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); into.nrm.push(...n); into.uv.push(p[u], p[v]);
    }
    into.idx.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => i + o));
  }
  return into;
}
const typed = m => ({ pos: Float32Array.from(m.pos), nrm: Float32Array.from(m.nrm), uv: Float32Array.from(m.uv), idx: Uint32Array.from(m.idx) });
function cylinder(r, h, n = 24) {
  const m = { pos: [], nrm: [], uv: [], idx: [] };
  for (let i = 0; i <= n; i++) for (const y of [0, h]) { const a = i / n * Math.PI * 2; m.pos.push(Math.sin(a) * r, y, Math.cos(a) * r); m.nrm.push(Math.sin(a), 0, Math.cos(a)); m.uv.push(a * r, y); }
  for (let i = 0; i < n; i++) { const k = i * 2; m.idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  return typed(m);
}
const edgesOf = (r, j) => [...r.edge.slice(j * 4, j * 4 + 4)];
const PLACES = [...SET_NAMES.map(s => [s, 'default']), ...Object.keys(LOOKS).filter(k => k.includes('.')).map(k => k.split('.'))];
const cutCount = r => r.edge.filter(e => e < WEAR_ONLY).length;

test('every surface has its maps', () => {
  for (const n of Object.keys(RELIEF)) {
    for (const s of ['', '_n', '_h']) assert.ok(existsSync(asset(`tex/${n}${s}.webp`)), n + s);
    const [depth, mean] = RELIEF[n]; assert.ok(depth > 0 && depth < 0.1 && mean > 0 && mean < 1, n);
  }
  for (const f of ['wear', 'grain_n', 'decals', 'decals_n']) assert.ok(existsSync(asset(`tex/${f}.webp`)), f);
  const used = new Set(Object.values(KIT).flatMap(m => m.g.map(g => g[0])));
  for (const [s, look] of PLACES) { const L = buildLayout(s, look); for (const it of L.items) if (it.prim) used.add(it.m); if (L.terrain) for (const k of ['a', 'b', 'rock']) if (L.terrain[k]) assert.ok(RELIEF[L.terrain[k]], `${s}: ${L.terrain[k]}`); }
  for (const n of used) {
    if (/^(scan|glow$|lamp$|pane$|globe$|chalk$|leaf$)/.test(n)) continue;
    assert.ok(hasFinish(n), `no finish for ${n}`);
    if (!GRAIN.has(n)) assert.ok(finish(n).depth > 0, `no relief for ${n}`);
  }
  for (const n of ['brick', 'bark', 'rock', 'thorn', 'baklava', 'greeble', 'hull']) assert.ok(finish(n).cut, n);
  assert.ok(!finish('linen').cut && !finish('wood').cut);
  assert.ok(Object.keys(ALBEDO).includes('cladding'));
});

test('relief grows with quality and yields to the frame-rate governor', () => {
  for (let i = 1; i < RELIEF_TIERS.length; i++) { assert.ok(RELIEF_TIERS[i].steps > RELIEF_TIERS[i - 1].steps); assert.ok(RELIEF_TIERS[i].min <= RELIEF_TIERS[i - 1].min); }
  assert.equal(reliefBudget(0)[0], 0);
  assert.ok(reliefBudget(1)[0] > 0 && reliefBudget(1)[3] === 1, 'phones still get carved outlines');
  assert.ok(reliefBudget(3, 0.8)[0] < reliefBudget(3, 1)[0]);
  assert.equal(reliefBudget(3, 0.6)[0], 0);
});

test('every place with ground underfoot is lit by a photograph', () => {
  for (const [k, o] of Object.entries(LOOKS)) {
    if (o.ibl) assert.ok(existsSync(asset(`tex/env_${o.ibl}.webp`)), k);
    if (o.sky === 'grad') assert.ok(o.ibl, `${k} has no photographed light`);
    else assert.ok(SKIES[o.sky] || ['space', 'void'].includes(o.sky), k);
    if (o.age) assert.equal(o.age.length, 4);
  }
});

test('a box knows its corners', () => {
  const r = analyse(typed(box(2, 1, 0.5)));
  assert.ok(r.clips); assert.equal(r.src.length, 24);
  for (let j = 0; j < r.src.length; j++) {
    const e = edgesOf(r, j).sort((a, b) => a - b);
    assert.ok(e[0] < 1e-5 && e[1] < 1e-5 && e[2] > 0.49 && e[3] <= 2.001, String(e));
    assert.ok(Math.abs(r.tan[j * 4 + 3] - 1) < 1e-4 && Math.abs(r.bit[j * 4 + 3] - 1) < 1e-4);
    assert.ok(r.curv[j * 4 + 3] > 0 && r.curv[j * 4 + 3] < 0.5, 'relief stays shallower than the box');
  }
  const soft = analyse(typed(box(2, 1, 0.5)), { clip: false });
  assert.ok(!soft.clips && cutCount(soft) === 0 && soft.edge.every(e => e >= WEAR_ONLY && e < NO_EDGE));
});

test('corners resting on the ground or against a neighbour are left whole', () => {
  const free = cutCount(analyse(typed(box(1, 1, 1, [0, 0.5, 0]))));
  const grounded = cutCount(analyse(typed(box(1, 1, 1, [0, 0.5, 0])), { floor: 0.01 }));
  assert.ok(grounded < free && grounded > 0);
  // a lintel over a pier: the seam between them must not open
  const both = typed(box(1, 1, 1, [0, 1.5, 0], box(0.4, 1, 1, [-0.3, 0.5, 0])));
  const inside = solids(both.pos, both.idx);
  assert.ok(inside([0, 1.5, 0]) && inside([-0.3, 0.5, 0]) && !inside([0.3, 0.5, 0]));
  const pier = typed(box(0.4, 1, 1, [-0.3, 0.5, 0]));
  assert.ok(cutCount(analyse(pier, { inside })) < cutCount(analyse(pier)));
});

test('a cylinder knows its curve', () => {
  const r = analyse(cylinder(0.5, 2));
  assert.ok(r.clips);
  for (let j = 0; j < r.src.length; j++) {
    assert.ok(Math.abs(r.curv[j * 4] - 2) < 0.1, `around ${r.curv[j * 4]}`);
    assert.ok(Math.abs(r.curv[j * 4 + 2]) < 0.05);
    assert.ok(r.curv[j * 4 + 3] <= 0.16);
  }
  assert.ok(analyse(cylinder(0.5, 2), { lite: true }).curv.every((v, i) => i % 4 === 3 || v === 0));
});

test('chamfered boxes are closed and their chamfers wear', () => {
  const c = chamferBox(1, 0.6, 0.4, 0.02, 3), n = c.pos.length / 3, uv = new Float32Array(n * 2);
  let vol = 0;
  for (let i = 0; i < c.idx.length; i += 3) {
    const [a, b, d] = [0, 1, 2].map(k => [...c.pos.slice(c.idx[i + k] * 3, c.idx[i + k] * 3 + 3)]);
    vol += (a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
  }
  assert.ok(vol > 0.23 && vol < 0.24, `volume ${vol}`);
  for (let i = 0; i < n; i++) { uv[i * 2] = c.pos[i * 3] + c.pos[i * 3 + 2]; uv[i * 2 + 1] = c.pos[i * 3 + 1] + c.pos[i * 3 + 2] * 0.5; }
  const r = analyse({ pos: c.pos, nrm: c.nrm, uv, idx: Uint32Array.from(c.idx) });
  assert.equal(cutCount(r), 0);
  assert.ok(r.edge.some(e => e === WEAR_ONLY) && r.edge.some(e => e > WEAR_ONLY + 0.1 && e < NO_EDGE));
});

test('modelled thorns, hulls, rock and trunks can be carved', () => {
  for (const [m, mat] of [['spire', 'thorn'], ['pillar', 'comb'], ['spine', 'bellows'], ['theseus', 'shell'], ['asteroid', 'cragrock'], ['tree', 'bark']]) {
    const g = part(m, mat), r = analyse(g, { floor: 0.01 });
    assert.ok(r.clips, m); assert.equal(r.idx.length, g.idx.length);
    for (const a of [r.tan, r.bit, r.curv, r.edge]) assert.ok(a.every(Number.isFinite), m);
  }
});

test('thin parts of a body are found', () => {
  const c = cylinder(0.005, 0.002, 8), kind = new Uint8Array(c.pos.length / 3);
  assert.ok(thinness({ pos: c.pos, nrm: c.nrm, tri: c.idx, kind })[4] > 0.9);
  const w = cylinder(0.2, 0.2, 8);
  assert.equal(thinness({ pos: w.pos, nrm: w.nrm, tri: w.idx, kind })[4], 0);
});

test('places are dressed the same way every time and keep clear of people', () => {
  let dressed = 0;
  for (const [s, look] of PLACES) {
    const L = buildLayout(s, look), of = n => KIT[n], D = dress(L, of), names = new Set(dressingModels(L));
    for (const n of names) { assert.ok(KIT[n], n); assert.ok(SIZE[n] > 0, n); }
    assert.deepEqual(dress(L, of), D);
    if (D.props.length) dressed++;
    for (const p of D.props) {
      assert.ok(names.has(p.m), `${s}: ${p.m}`);
      assert.ok([p.x, p.y, p.z, p.ry, p.s].every(Number.isFinite));
      for (const [k, m] of Object.entries(L.marks)) assert.ok(Math.hypot(m.x - p.x, m.z - p.z) > 0.5, `${s}: ${p.m} on ${k}`);
    }
    for (const d of D.decals) { assert.ok(DECALS.names.includes(d.k), d.k); assert.ok(d.size > 0 && d.a > 0 && d.a <= 1 && [d.x, d.y, d.z].every(Number.isFinite)); }
    assert.ok(dress(L, of, 0.5).props.length <= D.props.length);
  }
  assert.ok(dressed >= 14);
});
