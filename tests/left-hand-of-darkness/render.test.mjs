// The geometry analysis behind relief and wear, and the planning of clutter and decals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { relief, solids, chamferBox, DEPTH, FAR } from '../../games/left-hand-of-darkness/js/gfx/relief.js';
import { plan, occupancy, kindOf, DECAL } from '../../games/left-hand-of-darkness/js/gfx/scatter.js';
import { family } from '../../games/left-hand-of-darkness/js/gfx/surface.js';
import { buildLayout, SETS } from '../../games/left-hand-of-darkness/js/sets.js';
import { inflate, decode, undelta, interleave } from '../../games/left-hand-of-darkness/js/pack.js';

const A = new URL('../../games/left-hand-of-darkness/assets/', import.meta.url);

// A box of six separate quads, two metres to a texture repeat.
function box(w, h, d, x = 0, y = 0, z = 0, turn = 0) {
  const pos = [], nrm = [], uv = [], idx = [], H = [w / 2, h / 2, d / 2], c = Math.cos(turn), s = Math.sin(turn);
  for (let k = 0; k < 3; k++) for (const sg of [-1, 1]) {
    const i = (k + 1) % 3, j = (k + 2) % 3, o = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[k] = sg * H[k]; p[i] = a * H[i]; p[j] = b * H[j]; n[k] = sg;
      const rot = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c], P = rot(p);
      pos.push(P[0] + x, P[1] + y + h / 2, P[2] + z); nrm.push(...rot(n));
      uv.push((k === 0 ? P[2] : P[0]) / 2, (k === 1 ? P[2] : P[1]) / 2);
    }
    idx.push(...(sg > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}
const merge = (...B) => {
  const out = { pos: [], nrm: [], uv: [], idx: [] };
  for (const b of B) { const o = out.pos.length / 3; out.pos.push(...b.pos); out.nrm.push(...b.nrm); out.uv.push(...b.uv); out.idx.push(...Array.from(b.idx, i => i + o)); }
  return { pos: new Float32Array(out.pos), nrm: new Float32Array(out.nrm), uv: new Float32Array(out.uv), idx: new Uint16Array(out.idx) };
};
const SIDE = 4, TOP = 12; // first vertices of the +x and +y faces
const bits = m => [0, 1, 2, 3].filter(i => m & (1 << i)).length;
const read = (b, d = 0.05, o) => relief(b.pos, b.nrm, b.uv, b.idx, d, o);

async function load(name) {
  const f = readFileSync(new URL(`kit/${name}.bin`, A)), pk = decode(await inflate(f.buffer.slice(f.byteOffset, f.byteOffset + f.length))), m = pk.meta;
  const parts = m.g.map(g => {
    const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = Float32Array.from(q, (v, i) => m.lo[i % 3] + v / 65535 * m.ext[i % 3]);
    return { name: g.m, extra: !!g.d, pos, nrm: Float32Array.from(interleave(pk.i8(g.nr), 3), v => v / 127), uv: Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256), idx: g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array) };
  });
  const v = a => ({ x: a[0], y: a[1], z: a[2] });
  return { parts, box: { min: v(m.lo), max: v(m.lo.map((l, i) => l + m.ext[i])) } };
}

test('every surface with relief has a height map, and the wear and decal maps exist', () => {
  for (const n of Object.keys(DEPTH)) { assert.ok(existsSync(new URL(`tex/${n}_h.webp`, A)), n); assert.ok(existsSync(new URL(`tex/${n}_n.webp`, A)), n); assert.ok(family(n)); }
  for (const f of readdirSync(new URL('tex/', A))) if (f.endsWith('_h.webp')) assert.ok(DEPTH[f.slice(0, -7)], `${f} is unused`);
  for (const f of ['wear', 'decals']) assert.ok(existsSync(new URL(`tex/${f}.webp`, A)));
  assert.deepEqual(Object.values(DECAL).sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
});

test('a free block may be cut along every outer edge', () => {
  const R = read(box(2, 2, 2, 0, 1, 0), 0.05, { ground: false });
  for (let i = 0; i < 24; i++) {
    assert.equal(R.shell[i * 4 + 1], 255); assert.equal(R.shell[i * 4 + 2], -1);
    assert.ok(Math.abs(R.shell[i * 4] - 0.025) < 1e-5);
    assert.ok(Math.abs(R.edge[i * 4] + R.edge[i * 4 + 1] - 1) < 1e-5);
  }
});

test('edges resting on the ground, buried against a neighbour or on thin slabs stay whole', () => {
  const cut = (R, v) => bits(R.shell[v * 4 + 1] >> 4);
  assert.equal(cut(read(box(2, 2, 2)), SIDE), 3);
  const pair = merge(box(2, 2, 2, 0, 1, 0), box(2, 2, 2, 2.001, 1, 0));
  assert.equal(cut(read(pair, 0.05, { ground: false, hits: solids([pair]) }), TOP), 3);
  assert.equal(cut(read(box(2, 0.02, 2, 0, 1, 0), 0.05, { ground: false }), TOP), 0);
});

test('a turned block has its mapping squared to its sides', () => {
  const R = read(box(3, 1, 1.5, 0, 1, 0, 0.5), 0.05, { ground: false });
  assert.ok(R.edge[TOP * 4] < FAR);
  assert.equal(bits(R.shell[TOP * 4 + 1] >> 4), 4);
});

test('rounded surfaces report their curvature', async () => {
  const { parts } = await load('log'), p = parts[0], R = read(p, DEPTH[p.name]);
  let k = 0, n = 0;
  for (let i = 0; i < p.pos.length / 3; i++) if (R.shell[i * 4 + 2] >= 0 && R.shell[i * 4 + 1] > 0) { k += R.shell[i * 4 + 1]; n++; }
  assert.ok(n > 10);
  // one repeat around a log about a third of a metre in radius turns through a full circle
  assert.ok(k / n > 3 && k / n < 10, `curvature ${k / n}`);
});

test('real models analyse cleanly and interiors keep their corners closed', async () => {
  for (const name of ['house1', 'r_cell', 'crates', 'well']) {
    const { parts } = await load(name), solid = parts.filter(p => !/glow|glass|pane/.test(p.name)), hits = solids(solid);
    for (const p of solid) {
      const R = read(p, DEPTH[p.name] || 0, { hits, ground: !name.startsWith('r_') });
      for (const v of R.shell) assert.ok(Number.isFinite(v));
      if (name === 'r_cell' && p.name === 'floor') for (let i = 0; i < p.pos.length / 3; i++) if (p.nrm[i * 3 + 1] > 0.9) assert.equal(R.shell[i * 4 + 1], 0);
    }
  }
  assert.ok((await load('house1')).parts.some(p => p.extra), 'ornament is kept apart for slower devices');
});

test('a chamfered box is closed and faces outward', () => {
  const { pos, idx } = chamferBox(2, 1, 0.5, 0.05); let vol = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => Array.from(pos.slice(idx[t + k] * 3, idx[t + k] * 3 + 3)));
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok(vol > 0.97 && vol < 1, `volume ${vol}`);
});

test('clutter and decals are repeatable, scale with quality and keep clear of people', async () => {
  const lib = {}, raw = {}, probes = {};
  const LOW = /^(pebble|cinder|chip|straw|twig|cone|tuft|paper|scrap|lump|shard)$/;
  for (const id of ['street', 'village', 'domain', 'hearth', 'factory', 'hills']) {
    const L = buildLayout(id, { mood: 'day' });
    for (const it of L.items) if (!it.prim && !lib[it.m]) {
      const { parts, box: b } = await load(it.m), faces = [], solid = parts.filter(p => !/^(leaf|glow|pane|glass|banner)$/.test(p.name));
      for (const p of solid) if (DEPTH[p.name] || p.name === 'plaster') read(p, 0, { faces });
      lib[it.m] = { box: b, faces }; raw[it.m] = solid;
    }
    const o = { hits: n => (probes[n] ||= solids(raw[n])), busy: L.indoor ? occupancy(raw[L.items[0].m], L.room.room[0], L.room.room[1]) : null };
    const full = plan(L, lib, o), less = plan(L, lib, { ...o, density: 0.35 });
    assert.ok(full.props.length > 0 && full.decals.length > 0, id);
    assert.ok(less.props.length + less.decals.length < full.props.length + full.decals.length, id);
    assert.deepEqual(plan(L, lib, o), full);
    for (const p of full.props) {
      assert.ok([p.x, p.y, p.z, p.s].every(Number.isFinite));
      if (!LOW.test(p.k) && !L.course) for (const m of Object.values(L.marks)) assert.ok(Math.hypot(m.x - p.x, m.z - p.z) >= 1, `${id}: ${p.k} on a mark`);
      if (o.busy) assert.ok(!o.busy(p.x, p.z, 0));
    }
    for (const d of full.decals) assert.ok(d.c >= 0 && d.c < 16 && d.w > 0 && d.h > 0);
  }
  assert.equal(plan(buildLayout('street'), lib, { density: 0 }).props.length, 0);
  // visions and the myths stay untouched
  for (const id of ['seeing', 'white', 'dawnice', 'tent']) assert.equal(kindOf(buildLayout(id)), null);
  assert.ok(SETS.filter(s => kindOf(buildLayout(s))).length > SETS.length * 0.8);
});

test('each quality preset costs at least as much as the one below', () => {
  const src = readFileSync(new URL('../../games/left-hand-of-darkness/js/gfx/renderer.js', import.meta.url), 'utf8');
  const Q = Object.values(new Function(`return ${src.match(/export const QUALITY = (\{[\s\S]*?\n\});/)[1]}`)());
  assert.equal(Q.length, 5);
  for (const k of ['tier', 'clutter', 'maxPx', 'bloom', 'ao', 'contact', 'gi', 'vol', 'haze', 'rays', 'dof', 'shadow', 'lights', 'density'])
    for (let i = 1; i < Q.length; i++) assert.ok(Q[i][k] >= Q[i - 1][k], `${Q[i].name} ${k}`);
  // phones on Low keep a cheaper form of each effect
  for (const k of ['clutter', 'bloom', 'ao', 'haze', 'dof', 'shadow']) assert.ok(Q[1][k] > 0, k);
});
