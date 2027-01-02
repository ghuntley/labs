import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflate, decode, undelta, interleave, mendNormals } from '../../games/time-enough-for-love/js/pack.js';
import { reliefOf, FAR } from '../../games/time-enough-for-love/js/relief.js';
import { clutterFor, themeOf, DECALS, THEMES } from '../../games/time-enough-for-love/js/clutter.js';
import { DEPTH, POM, family } from '../../games/time-enough-for-love/js/gfx/surface.js';
import { SETS, buildLayout } from '../../games/time-enough-for-love/js/sets.js';
import { COURSES } from '../../games/time-enough-for-love/js/courses.js';
import { lookFor } from '../../games/time-enough-for-love/js/looks.js';

const G = new URL('../../games/time-enough-for-love/', import.meta.url);

// An axis-aligned box with one quad per face, wound outward.
function box(w, h, d, y0 = 0) {
  const pos = [], nrm = [], uv = [], idx = [];
  const face = (n, u, v, su, sv, c) => {
    const o = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let i = 0; i < 3; i++) { pos.push(c[i] + u[i] * a * su / 2 + v[i] * b * sv / 2); nrm.push(n[i]); } uv.push((a + 1) / 4 * su, (b + 1) / 4 * sv); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const y = y0 + h / 2;
  face([0, 0, 1], [1, 0, 0], [0, 1, 0], w, h, [0, y, d / 2]); face([0, 0, -1], [-1, 0, 0], [0, 1, 0], w, h, [0, y, -d / 2]);
  face([1, 0, 0], [0, 0, -1], [0, 1, 0], d, h, [w / 2, y, 0]); face([-1, 0, 0], [0, 0, 1], [0, 1, 0], d, h, [-w / 2, y, 0]);
  face([0, 1, 0], [1, 0, 0], [0, 0, -1], w, d, [0, y0 + h, 0]); face([0, -1, 0], [1, 0, 0], [0, 0, 1], w, d, [0, y0, 0]);
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx: Uint16Array.from(idx), on: true };
}
function cylinder(r, h, n = 24) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) for (const y of [0, h]) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * r, y, -Math.sin(a) * r); nrm.push(Math.cos(a), 0, -Math.sin(a)); uv.push(i / n * 3, y); }
  for (let i = 0; i < n; i++) { const o = i * 2; idx.push(o, o + 2, o + 3, o, o + 3, o + 1); }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx: Uint16Array.from(idx), on: true };
}

test('relief finds the outer corners of a box and keeps within its thickness', () => {
  const [p] = reliefOf([box(2, 1.5, 1)]);
  assert.deepEqual([...p.edge.slice(0, 4)].map(v => +v.toFixed(3)), [0, 0, 2, 1.5]);
  assert.equal(p.shell[0], 0); assert.equal(p.shell[2], 3);
  assert.equal(p.faces.length, 6);
  const f = p.faces[0]; assert.ok(Math.abs(f.hw - 1) < 1e-4 && Math.abs(f.hh - 0.75) < 1e-4 && Math.abs(f.c[1] - 0.75) < 1e-4);
  const [thin] = reliefOf([box(2, 2, 0.04)]);
  assert.ok(thin.shell[1] <= 0.02, 'a thin slab takes only shallow relief');
  const [wall] = reliefOf([{ ...box(10, 5, 1), still: false }], 6);
  assert.equal(wall.shell[2], 0, 'large indoor walls are never carved');
});

test('an open sheet has no corners to carve', () => {
  const b = box(2, 2, 2); b.idx = b.idx.slice(0, 6);
  const [p] = reliefOf([b]);
  assert.ok([...p.edge.slice(0, 4)].every(v => v === FAR));
});

test('relief measures the curvature of a rounded body', () => {
  const [p] = reliefOf([cylinder(0.5, 2)]);
  const k = p.shell[3 * 10];
  assert.ok(Math.abs(k - 2) < 0.3, `curvature ${k}`);
  assert.ok(p.shell[3 * 10 + 1] < 0.1);
});

test('every surface with relief has a height map, and phones trace fewer steps', () => {
  for (const n of Object.keys(DEPTH)) assert.ok(existsSync(new URL(`assets/tex/${n}_h.webp`, G)), n);
  assert.ok(existsSync(new URL('assets/tex/decals.webp', G)));
  for (let i = 2; i < POM.length; i++) assert.ok(POM[i].max > POM[i - 1].max && POM[i].range > POM[i - 1].range);
  assert.equal(family('brick'), 0); assert.equal(family('planks'), 1); assert.equal(family('rust'), 2);
  assert.equal(DECALS.length, 16);
  const src = readFileSync(new URL('js/gfx/dressing.js', G), 'utf8');
  for (const t of Object.values(THEMES)) { for (const k of [...t.bits, ...t.edge]) assert.ok(src.includes(`\n  ${k}: [`), k); for (const k of t.wall) assert.ok(DECALS.includes(k)); }
});

test('clutter is repeatable, bounded and kept out of the way', () => {
  const layouts = [...SETS.map(s => buildLayout(s)), ...Object.entries(COURSES).map(([c, C]) => buildLayout(C.set, { course: c, len: 400 }))];
  for (const L of layouts) {
    const a = clutterFor(L, 1), name = L.id + (L.course?.id || '');
    assert.deepEqual(clutterFor(L, 1).bits.slice(0, 50), a.bits.slice(0, 50), name);
    if (!themeOf(L)) { assert.equal(a.bits.length, 0); continue; }
    assert.ok(a.bits.length > 0 && a.bits.length < 5000, `${name}: ${a.bits.length}`);
    assert.ok(clutterFor(L, 0.35).bits.length < a.bits.length, name);
    for (const b of a.bits) {
      assert.ok(Number.isFinite(b.x + b.y + b.z + b.s), name);
      if (L.indoor) assert.ok(Math.abs(b.x) < L.room.room[0] && Math.abs(b.z) < L.room.room[1], name);
      if (L.course && ['crate', 'keg', 'sack', 'drum', 'jar', 'rock'].includes(b.k)) assert.ok(Math.abs(b.x - L.course.cx(Math.min(L.course.len, Math.max(0, -b.z)))) > L.course.w, name);
    }
    for (const m of a.marks) assert.ok(DECALS.includes(m.k) && Number.isFinite(m.x + m.z + m.w + m.l + m.ry), name);
    const look = lookFor('summer', L); assert.ok(look.age > 0 && look.soil, name);
  }
});

test('every vertex of every figure has a normal to light it by', async () => {
  for (const f of readdirSync(new URL('assets/cast/', G)).filter(f => f.endsWith('.bin'))) {
    const pk = decode(await inflate(readFileSync(new URL(`assets/cast/${f}`, G)))), m = pk.meta;
    const pos = Float32Array.from(undelta(pk.i16(m.p), 3), v => v / 32767 * m.sc);
    const n = mendNormals(interleave(pk.i8(m.nr), 3), pos, undelta(pk.i16(m.i), 1, Uint16Array));
    for (let i = 0; i < n.length; i += 3) if (Math.hypot(n[i], n[i + 1], n[i + 2]) < 60) assert.fail(`${f}: vertex ${i / 3} has no normal`);
  }
});
