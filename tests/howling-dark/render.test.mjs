import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { decode, kitParts } from '../../games/howling-dark/js/pack.js';
import { mapsOf, RELIEF, SEAMS, SCATTER, ageOf, shaped } from '../../games/howling-dark/js/surfaces.js';
import { analyse, chamferBox, FAR } from '../../games/howling-dark/js/relief.js';
import { dress, styleOf, DECALS, CLUTTER, FITTINGS } from '../../games/howling-dark/js/dressing.js';
import { PLACES, buildLayout } from '../../games/howling-dark/js/places.js';
import { QUALITY, LEVELS, budget } from '../../games/howling-dark/js/gfx/renderer.js';

const asset = f => new URL(`../../games/howling-dark/assets/${f}`, import.meta.url);
const kit = name => decode(new Uint8Array(inflateSync(readFileSync(asset(`kit/${name}.bin`)))));
const masks = F => { const s = []; for (let i = 3; i < F.form.length; i += 4) s.push(F.form[i]); return s; };

test('every surface in the world has its maps', () => {
  const used = new Set();
  for (const f of readdirSync(asset('kit/'))) for (const g of kit(f.slice(0, -4)).meta.g) used.add(g.m);
  for (const id of PLACES) {
    const L = buildLayout(id);
    for (const it of L.items) if (it.prim) used.add(it.m);
    if (L.terrain) for (const k of ['a', 'b', 'rock']) used.add(L.terrain[k]);
  }
  for (const m of used) {
    const maps = mapsOf(m); assert.ok(maps, `no surface called ${m}`);
    for (const f of maps) assert.ok(existsSync(asset(f)), f);
  }
  for (const f of ['wear', 'decals', 'decals_n']) assert.ok(existsSync(asset(`tex/${f}.webp`)), f);
  for (const m of [...Object.keys(RELIEF), ...Object.keys(SEAMS), ...Object.keys(SCATTER)]) assert.ok(mapsOf(m), m);
  for (const m of used) if (shaped(m)) assert.ok(ageOf(m).every(v => v >= 0), m);
});

test('a chamfered block is closed, faces outward and knows its edges', () => {
  for (const b of [0, 0.05]) {
    const B = chamferBox(2, 1, 3, b, 1);
    let vol = 0;
    for (let i = 0; i < B.idx.length; i += 3) {
      const [p, q, r] = [0, 1, 2].map(k => [...B.pos.slice(B.idx[i + k] * 3, B.idx[i + k] * 3 + 3)]);
      const u = q.map((v, k) => v - p[k]), v = r.map((w, k) => w - p[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const o = B.idx[i] * 3; assert.ok(n[0] * B.nrm[o] + n[1] * B.nrm[o + 1] + n[2] * B.nrm[o + 2] > 0, 'winding agrees with the normal');
      vol += (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
    assert.ok(vol > 5.9 && vol < 6.001, `volume ${vol}`);
    assert.ok(Math.abs(B.clip[0] + B.clip[1] - (3 - 2 * b)) < 1e-5);
  }
  assert.ok(masks(chamferBox(8, 4, 1, 0.02, 1, [0, 0], null, SEAMS.concrete)).some(m => m & 64), 'broad faces are panelled');
  assert.ok(!masks(chamferBox(1, 1, 1, 0.02, 1, [0, 0], null, SEAMS.concrete)).some(m => m & 64));
});

test('relief is read from the shape of a mesh', () => {
  const read = (B, o) => analyse([{ ...B, want: true, seam: o?.seam }], o)[0];
  const box = chamferBox(2, 2, 2, 0, 1);
  const F = read(box, { ground: false });
  assert.equal(F.idx.length, box.idx.length);
  assert.ok(masks(F).every(m => m === 15), 'all four edges of each face may be carved');
  for (let i = 0; i < F.clip.length; i += 4) assert.ok(Math.abs(F.clip[i] + F.clip[i + 1] + F.clip[i + 2] + F.clip[i + 3] - 4) < 1e-4);
  // standing on the ground, the lower edges stay whole
  const up = { ...box, pos: box.pos.map((v, i) => (i % 3 === 1 ? v + 1 : v)) };
  assert.ok(masks(read(up)).some(m => m !== 15));
  // a thin slab takes shallow relief
  assert.ok(read(chamferBox(2, 0.1, 2, 0, 1), { ground: false }).form[2] <= 0.031);
  assert.ok(masks(read(chamferBox(2, 2, 2, 0.03, 1), { ground: false })).includes(16), 'chamfers are recognised');
  assert.ok(masks(read(chamferBox(9, 6, 1, 0, 1), { ground: false, seam: SEAMS.concrete })).some(m => m & 64));
  // real models: masonry is carved at its corners, rock along its curve
  const wall = analyse(kitParts(kit('ruinwall')).map(p => ({ ...p, want: true })))[0];
  assert.ok(masks(wall).filter(m => m & 15).length > 50);
  const rock = analyse(kitParts(kit('rock1')).map(p => ({ ...p, want: true, lumpy: true })))[0];
  let bent = 0; for (let i = 0; i < rock.form.length; i += 4) { assert.ok(rock.form[i + 2] >= 0 && rock.form[i + 2] <= 0.4 + 1e-6); if (rock.form[i + 3] === 32 && rock.form[i] + rock.form[i + 1] > 0.1) bent++; }
  assert.ok(bent > 50);
  assert.ok(rock.clip.every(c => c >= 0 && c <= FAR));
});

test('every place is dressed, the same way each visit, clear of where people stand', () => {
  for (const m of [...Object.keys(CLUTTER), ...FITTINGS]) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const id of PLACES) {
    assert.ok(styleOf(id), `${id} has no dressing`);
    const L = buildLayout(id), D = L.dressing;
    assert.ok(D.props.length + D.decals.length > 0, id);
    for (const p of D.props) { assert.ok(CLUTTER[p.m] || FITTINGS.includes(p.m), p.m); assert.ok([p.x, p.y, p.z, p.ry, p.s].every(Number.isFinite), id); }
    for (const d of D.decals) { assert.ok(DECALS.includes(d.kind), d.kind); assert.ok([d.x, d.y, d.z, d.size, d.ry, d.a].every(Number.isFinite) && d.size > 0, id); }
    for (const s of D.solids) for (const q of [L.spawn, ...L.stops]) assert.ok(Math.hypot(s.x - q.x, s.z - q.z) > 1.5, `${id}: clutter crowds a stop`);
  }
  const L = buildLayout('hangar'); L.solids = L.solids.filter(s => s.top === undefined);
  assert.deepEqual(dress(L), L.dressing);
});

test('quality rises step by step and phones carry a lighter load', () => {
  for (const k of ['relief', 'reach', 'vol', 'gi', 'clutter', 'dof', 'bloom', 'shadow']) {
    for (let i = 1; i < LEVELS.length; i++) assert.ok(QUALITY[LEVELS[i]][k] >= QUALITY[LEVELS[i - 1]][k], `${k} at ${LEVELS[i]}`);
    assert.ok(QUALITY.high[k] > 0, k);
  }
  for (const l of LEVELS) {
    const d = budget(l, false), m = budget(l, true);
    for (const k of ['relief', 'reach', 'vol', 'gi', 'clutter', 'dof']) assert.ok(m[k] <= d[k], `${k} on a phone at ${l}`);
    if (l !== 'min') assert.ok((m.vol || m.haze) && m.ao && m.relief && m.dof && m.bloom && m.clutter, `every effect survives at ${l}`);
  }
  assert.ok(budget('medium', true).relief > 0 && budget('medium', true).dof > 0);
});
