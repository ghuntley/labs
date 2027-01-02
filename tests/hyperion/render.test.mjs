// Geometry measured for relief shading, and the clutter and decals laid over each place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { measure, chamferBox, FAR } from '../../games/hyperion/js/relief.js';
import { dress, DECALS, PROPS } from '../../games/hyperion/js/clutter.js';
import { decode, undelta, interleave } from '../../games/hyperion/js/pack.js';
import { ALBEDO, SKIES } from '../../games/hyperion/js/gfx/baked.js';
import { SCENES } from '../../games/hyperion/js/campaign.js';
import { buildLayout } from '../../games/hyperion/js/places.js';
import { Layout } from '../../games/hyperion/js/world.js';
import { T } from '../../games/hyperion/js/tuning.js';

const root = new URL('../../games/hyperion/', import.meta.url);
const asset = f => new URL(`assets/${f}`, root);
const src = f => readFileSync(new URL(`js/${f}`, root), 'utf8');

test('every carved surface has a height map and the shared layers exist', () => {
  const body = src('gfx/materials.js').match(/RELIEF = \{([^}]*)\}/)[1];
  const names = [...body.matchAll(/(\w+):/g)].map(m => m[1]);
  assert.ok(names.length > 20);
  for (const n of names) { assert.ok(n in ALBEDO, n); assert.ok(existsSync(asset(`tex/${n}_h.webp`)), n); }
  for (const f of readdirSync(asset('tex/'))) if (f.endsWith('_h.webp')) assert.ok(names.includes(f.slice(0, -7)), f);
  for (const f of ['wear', 'grain', 'decals', 'foliage_n']) assert.ok(existsSync(asset(`tex/${f}.webp`)), f);
});

test('the decal atlas and the prop builders match their names', () => {
  const py = readFileSync(new URL('./art/wear.py', import.meta.url), 'utf8').match(/DECALS = \[([^\]]*)\]/)[1];
  assert.deepEqual([...py.matchAll(/d_(\w+)/g)].map(m => m[1]), DECALS);
  const js = src('gfx/dressing.js');
  for (const k in PROPS) assert.match(js, new RegExp(`\\n  ${k}: \\(\\) =>`), k);
});

test('a measured box knows its corners', () => {
  const b = chamferBox(4, 2, 3, 0);
  const m = measure(b.pos, b.nrm, b.uv, b.idx);
  for (let i = 0; i < b.pos.length / 3; i++) {
    const e = [...m.edge.slice(i * 4, i * 4 + 4)].sort((x, y) => x - y), want = [...b.edge.slice(i * 4, i * 4 + 4)].sort((x, y) => x - y);
    e.forEach((v, k) => assert.ok(Math.abs(v - want[k]) < 1e-4, `${e} vs ${want}`));
    assert.ok(Math.abs(m.surf[i * 4 + 3] - b.surf[i * 4 + 3]) < 1e-4);
    assert.ok(m.surf[i * 4 + 2] > 0 && m.surf[i * 4 + 2] <= m.surf[i * 4 + 3] * 0.1 + 1e-6);
  }
});

test('inside corners and lone sheets are not treated as edges', () => {
  // a floor meeting a wall that rises from it
  const pos = new Float32Array([0, 0, 0, 2, 0, 0, 2, 0, 2, 0, 0, 2, 0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0]);
  const nrm = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const m = measure(pos, nrm, uv, [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]);
  assert.ok(m.edge.every(v => v === FAR));
});

test('a cylinder reports its curvature', () => {
  const n = 24, R = 0.5, pos = [], nrm = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) for (const y of [0, 2]) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * R, y, Math.sin(a) * R); nrm.push(Math.cos(a), 0, Math.sin(a)); uv.push(i / n, y / 3); }
  for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const m = measure(new Float32Array(pos), new Float32Array(nrm), new Float32Array(uv), idx);
  assert.ok(Math.abs(m.surf[8] - 1 / R) < 0.1, `curvature ${m.surf[8]}`);
  assert.ok(m.surf[9] < 0.05);
});

test('chamfered boxes are closed and face outward', () => {
  const b = chamferBox(2, 1, 3, 0.05), P = i => [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]];
  let vol = 0;
  for (let t = 0; t < b.idx.length; t += 3) {
    const [A, B, C] = [P(b.idx[t]), P(b.idx[t + 1]), P(b.idx[t + 2])];
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
  }
  assert.ok(vol > 5.9 && vol < 6, `volume ${vol}`);
});

test('kit models measure to finite values', () => {
  for (const name of ['crate', 'barrel', 'rock1', 'house1', 'pillar']) {
    const pk = decode(new Uint8Array(inflateSync(readFileSync(asset(`kit/${name}.bin`))))), m = pk.meta;
    let found = 0;
    for (const g of m.g) {
      if (!(g.m in ALBEDO)) continue;
      const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = Float32Array.from(q, (v, i) => m.lo[i % 3] + v / 65535 * m.ext[i % 3]);
      const r = measure(pos, Float32Array.from(interleave(pk.i8(g.nr), 3), v => v / 127), Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256), g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array));
      assert.ok(r.edge.every(Number.isFinite) && r.surf.every(Number.isFinite), name);
      for (let i = 0; i < r.edge.length; i += 4) if (r.edge[i] < FAR || r.surf[i] + r.surf[i + 1] > 0.05) found++;
    }
    assert.ok(found > 0, name);
  }
});

test('every place on foot is dressed, repeatably, without touching play', () => {
  const seen = new Set(); let decals = 0, props = 0, trim = 0;
  for (const s of SCENES) {
    const key = `${s.env}|${s.mode}|${JSON.stringify(s.o)}`; if (seen.has(key)) continue; seen.add(key);
    const L = buildLayout(s.env, s.o, s.mode), before = [L.items.length, L.solids.length, L.lights.length];
    const D = dress(L, 1);
    assert.deepEqual([L.items.length, L.solids.length, L.lights.length], before, s.id);
    if (L.flight) { assert.equal(D.props.length + D.decals.length, 0); continue; }
    assert.ok(D.theme, `${s.id} has a floor to dress`);
    assert.ok(D.decals.length > 0, `${s.id} has decals`);
    for (const d of D.decals) assert.ok(DECALS.includes(d.k) && [d.x, d.y, d.z, d.w, d.h, d.ry, d.a].every(Number.isFinite) && d.w > 0, `${s.id} ${d.k}`);
    for (const p of D.props) {
      assert.ok(p.k in PROPS && [p.x, p.y, p.z, p.s, p.ry].every(Number.isFinite), `${s.id} ${p.k}`);
      // nothing tall stands where the player starts
      if (PROPS[p.k] * p.s > 0.45 && Math.abs(p.y - L.ground(p.x, p.z)) < 0.1) assert.ok(Math.hypot(p.x - L.spawn.x, p.z - L.spawn.z) > 1, `${s.id} ${p.k} at the start`);
    }
    for (const k of D.kit) assert.ok(existsSync(asset(`kit/${k.m}.bin`)), k.m);
    for (const t of D.trim) {
      assert.ok(t.m in ALBEDO || ['steel', 'glow', 'plain'].includes(t.m), t.m);
      assert.ok((t.prim === 'box' ? [t.w, t.h, t.d] : [t.r, t.h]).every(v => v > 0 && Number.isFinite(v)), `${s.id} trim`);
    }
    decals += D.decals.length; props += D.props.length; trim += D.trim.length;
  }
  assert.ok(decals > 1000 && props > 5000 && trim > 500);
  const L = buildLayout('keats');
  assert.deepEqual(dress(L, 1).props, dress(L, 1).props);
  assert.ok(dress(L, 0.5).props.length < dress(L, 1).props.length * 0.75, 'lighter settings place less');
});

test('rooms get trim and wall stains only on bare wall', () => {
  const L = new Layout('testroom'); L.room(12, 16, 5, { wall: 'brick', floor: 'flag', window: [6, 1, 3.5] }); L.start(0, 6);
  const D = dress(L, 1);
  assert.ok(D.trim.length > 4);
  for (const d of D.decals) if (d.wall && d.wall[1] === 1) assert.ok(Math.abs(d.x) - d.w / 2 >= 3 - 1e-6 || d.y + d.h / 2 <= 1.01 || d.y - d.h / 2 >= 3.49, 'stain across the window');
});

test('every photographed light named by a place exists', () => {
  for (const s of SCENES) {
    const e = buildLayout(s.env, s.o, s.mode).env;
    if (e.ibl) assert.ok(SKIES[e.ibl], s.id);
    else assert.ok(SKIES[e.sky] || e.sky === 'grad', s.id);
  }
});

test('depth of field stays gentle in play', () => {
  assert.ok(T.dofPlayK < T.dofTalkK / 3 && T.dofPlayFromM >= 20);
});
