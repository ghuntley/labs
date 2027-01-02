import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parsePack } from '../../games/house-of-leaves/js/gfx/assets.js';
import { unpack } from '../../games/house-of-leaves/js/gfx/props.js';
import { Mesh } from '../../games/house-of-leaves/js/gfx/mesh.js';
import { MATS, MAT_NAMES, SEAMS, carves, surfaceTables } from '../../games/house-of-leaves/js/gfx/mats.js';
import { IRR, SKIES } from '../../games/house-of-leaves/js/gfx/matinfo.js';
import { analyse, SHELL, FAR, FLAT_FACE, CURVED, CUTS, SOLID, BUILT } from '../../games/house-of-leaves/js/gfx/shell.js';
import { AGE, DECALS, dress, albedoOf } from '../../games/house-of-leaves/js/gfx/dress.js';
import { buildWorld, bakeField } from '../../games/house-of-leaves/js/gfx/world.js';
import { makeEnv, turnSH, lensFor } from '../../games/house-of-leaves/js/gfx/looks.js';
import { COATS, PELTS, dressPelt, peltUniforms } from '../../games/house-of-leaves/js/gfx/coats.js';
import { CREATURES } from '../../games/house-of-leaves/js/gfx/figure.js';
import { QUALITY, TIERS } from '../../games/house-of-leaves/js/gfx/quality.js';
import { STYLES } from '../../games/house-of-leaves/js/themes.js';
import { buildLevel } from '../../games/house-of-leaves/js/maps.js';

const root = new URL('../../games/house-of-leaves/assets/', import.meta.url);
const props = () => { const b = inflateSync(readFileSync(new URL('p/props.bin', root))); return unpack(parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); };
const view = buf => ({ e: v => [...new Float32Array(buf, v * SHELL, 4)], k: v => [...new Uint8Array(buf, v * SHELL + 16, 4)] });
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('every material has relief, and the maps for it ship', () => {
  for (const k of MAT_NAMES) assert.ok(MATS[k].depth > 0 && MATS[k].depth < 0.1, k);
  assert.deepEqual(MAT_NAMES.slice(0, 2), ['ash', 'ashfloor'], 'the shader dims the first two layers');
  assert.ok(carves(MATS.brick.id) && carves(MATS.bark.id) && !carves(MATS.marble.id));
  assert.ok(MAT_NAMES.length <= 40, 'two sheets of twenty hold every height map');
  for (const f of ['relief0', 'relief1', 'grime', 'streaks', 'decals']) assert.ok(existsSync(new URL(`m/${f}.webp`, root)), f);
  const t = surfaceTables(); assert.ok(t.a.every(Number.isFinite) && t.c.every(Number.isFinite));
});

test('the shape reader finds the edges of a block and the bend of a column', () => {
  const box = new Mesh().set('brick').box(0, 0, 0, 1, 2, 0.5, 0), B = view(analyse(box.f, box.i8, box.u8, box.n, box.idx));
  assert.equal(B.k(0)[0], FLAT_FACE | CUTS | SOLID);
  const e = B.e(0); near(e[0] + e[1] + e[2] + e[3], 3, 0.01, 'opposite edges span the face');

  const col = new Mesh().set('bark').cyl(0, 0, 0, 0.3, 0.3, 4, 16), C = view(analyse(col.f, col.i8, col.u8, col.n, col.idx));
  assert.equal(C.k(0)[0], CURVED | CUTS | SOLID);
  near(C.e(0)[3], 1 / 0.3, 0.3, 'curvature'); near(Math.abs(C.e(0)[1]), 1, 0.02, 'axis'); assert.ok(C.k(0)[2] < 20);

  const ball = new Mesh().set('rock').sphere(0, 0, 0, 1, 16), S = view(analyse(ball.f, ball.i8, ball.u8, ball.n, ball.idx));
  near(S.e(60)[3], 1, 0.15, 'curvature of a ball'); assert.ok(S.k(60)[2] > 200);

  // an inside corner is no edge, and smooth stone is never cut
  const room = new Mesh().set('brick'); room.quad([0, 0, 0], [4, 0, 0], [0, 3, 0]); room.quad([0, 0, 4], [0, 0, -4], [0, 3, 0]);
  assert.equal(analyse(room.f, room.i8, room.u8, room.n, room.idx), null);
  const slab = new Mesh().set('marble').box(0, 0, 0, 1, 1, 1, 0);
  assert.equal(view(analyse(slab.f, slab.i8, slab.u8, slab.n, slab.idx)).k(0)[0], FLAT_FACE);
});

test('built and placed shapes carry their edges into the world', () => {
  const m = new Mesh().shaped(0.5, true); m.age(0.8, 'slab'); m.set('brick').box(0, 0, 0, 2, 1, 1);
  const V = view(m.shell);
  assert.deepEqual(V.e(0), [0, 2, FAR, 1], 'the underside is open, so the foot is no edge');
  assert.equal(V.k(0)[0], FLAT_FACE | CUTS | SOLID | BUILT); assert.equal(V.k(0)[2], Object.keys(SEAMS).indexOf('slab')); assert.equal(V.k(0)[3], 204);

  const P = props(), w = new Mesh(8).shaped(0.4);
  w.at(5, 0, 5, Math.PI / 2, 2).add(P.log).pop();
  const W = view(w.shell), L = { f: P.log.shell.f };
  near(W.e(0)[3], L.f[3] / 2, 1e-3, 'a larger log bends less');
  near(Math.abs(W.e(0)[2]), Math.abs(L.f[0]), 0.02, 'and its axis turns with it');
  for (const k of ['tree', 'pine', 'ruincolumn', 'crag', 'gate']) { const p = P[k], b = new Uint8Array(analyse(p.f, p.i8, p.u8, p.n, p.idx, { round: true })); let cut = 0; for (let i = 0; i < p.n; i++) if (b[i * SHELL + 16] & CUTS) cut++; assert.ok(cut > 8, `${k} has a carved outline`); }
});

test('places are dressed to suit them, the same way every time', () => {
  for (const k in STYLES) assert.ok(AGE[k], `${k} has an age`);
  for (const k in AGE) { const A = AGE[k]; for (const d of [...A.wall, ...A.floor]) assert.ok(DECALS.includes(d), d); for (const s of A.seams || []) if (s) assert.ok(SEAMS[s], s); }
  assert.ok(!AGE.ash.seams && !AGE.ash.bits.length, 'the labyrinth stays seamless and bare');
  props();
  const L = buildLevel({ kind: 'rooms', style: ['asylum', 'garage', 'lab'], n: 3, size: [12, 12] }, 'dress');
  const run = q => { const m = new Mesh(); const d = dress(L, q, () => m, null); return { d, fit: m.n, bits: d.bits.reduce((s, b) => s + b.n, 0) }; };
  const a = run(QUALITY.high), b = run(QUALITY.high), lo = run(QUALITY.min);
  assert.ok(a.d.count > 10 && a.bits > 100 && a.fit > 100);
  assert.equal(a.d.count, b.d.count); assert.equal(a.bits, b.bits);
  assert.ok(lo.d.count < a.d.count && lo.bits === 0 && lo.fit === 0);
  const r = L.rooms[0], spot = { x: r.x0 + 0.6, z: r.cz, r: 2.5 }, m0 = new Mesh();
  for (const m of dress(L, QUALITY.high, () => m0, null, [], [spot]).bits) for (let i = 0; i < m.n; i++) assert.ok(Math.hypot(m.f[i * 8] - spot.x, m.f[i * 8 + 2] - spot.z) > 0.8, 'clutter keeps off what play needs');
  for (const m of a.d.decals) for (let i = 0; i < m.n; i++) assert.ok(L.at(m.f[i * 8] + m.i8[i * 32 + 12] / 127 * 0.3, m.f[i * 8 + 2] + m.i8[i * 32 + 14] / 127 * 0.3) >= 0 || m.i8[i * 32 + 13], 'wall marks stay on walls');
});

test('fuller tiers build sound edge data, and cost falls with the tier', () => {
  props();
  for (const spec of [{ kind: 'rooms', style: ['bar', 'church'], n: 2 }, { kind: 'street', biome: 'nyc', n: 3 }, { kind: 'halls', sizes: [[4, 16], [40, 40]], arch: 1 }]) {
    let cut = 0, decals = 0;
    const R = { q: QUALITY.medium, mesh(m) { if (m.shell) for (let i = 0; i < m.n; i++) { for (let c = 0; c < 4; c++) if (!Number.isFinite(m.sf[i * 5 + c])) assert.fail('bad edge'); if (m.sk[i * SHELL + 16] & CUTS) cut++; } return { m }; } };
    const w = buildWorld(R, buildLevel(spec, 'r'), makeEnv(spec.kind === 'halls' ? 'deep' : 'day'));
    for (const e of w) if (e.o?.decal) decals++;
    assert.ok(cut > 0, `${spec.kind} has carved outlines`); assert.ok(decals > 0 || spec.kind === 'halls');
  }
  for (const k of ['pom', 'poms', 'reach', 'cs', 'gi', 'dof', 'decals', 'detail']) for (let i = 1; i < TIERS.length; i++) assert.ok((QUALITY[TIERS[i]][k] || 0) >= (QUALITY[TIERS[i - 1]][k] || 0), k);
  assert.ok(!QUALITY.low.pom && QUALITY.medium.pom > 0);
});

test('light bounces back in the colour of the room and round its corners', () => {
  const L = buildLevel({ kind: 'rooms', style: 'museum', n: 2, size: [10, 10], sides: 0 }, 'b'), env = makeEnv('interior');
  const F = bakeField(L, env, 0.5), r = L.rooms[0];
  const at = (A, x, z) => { const k = (Math.floor((z - F.z) / F.cell) * F.w + Math.floor((x - F.x) / F.cell)) * 4; return [A[k], A[k + 1], A[k + 2]].map(v => (v / 255) ** 2); };
  const d = at(F.a, r.cx, r.cz), c = at(F.c, r.cx, r.cz);
  assert.ok(c[0] > 0.02 && c[0] < d[0], 'bounce is fainter than the light itself');
  assert.ok(c[0] / c[2] > d[0] / d[2], 'red walls warm it');
  assert.ok(albedoOf(['boards'])[0] > albedoOf(['boards'])[2]);
});

test('irradiance turns with the sky', () => {
  const f = (s, x, y, z) => s[0] + s[3] * y + s[6] * z + s[9] * x + s[12] * x * y + s[15] * y * z + s[18] * (3 * z * z - 1) + s[21] * x * z + s[24] * (x * x - y * y);
  for (const k in SKIES) {
    const S = new Float32Array(IRR[k].flat()), rot = 1.1, c = Math.cos(rot), s = Math.sin(rot), o = turnSH(S, rot, new Float32Array(27));
    for (const [x, y, z] of [[0.6, 0.48, 0.64], [-0.8, 0, 0.6], [0, 0.6, -0.8]]) near(f(o, x, y, z), f(S, c * x - s * z, y, s * x + c * z), 1e-4, k);
  }
});

test('focus stays deep in play and closes in for conversation', () => {
  const play = lensFor('play', 4), fight = lensFor('play', 4, { combat: true }), talk = lensFor('talk', 2.6);
  assert.ok(fight[2] < play[2] && play[2] < talk[2]);
  assert.ok(play[1] >= 8, 'foes ahead stay sharp'); assert.ok(talk[1] < play[1]);
  const two = lensFor('talk', 4.5, { wide: true, spread: 2 }); assert.ok(two[3] > 2 && two[1] > 2, 'both people in a two-shot stay sharp');
});

test('every creature wears a coat, worn along its ridges', () => {
  assert.ok(existsSync(new URL('m/coats.webp', root)));
  assert.deepEqual(Object.values(COATS).map(c => c.id), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const name of CREATURES) {
    const P = PELTS[name]; assert.ok(P, name);
    for (const c of [P.base, P.over, P.hard]) assert.ok(COATS[c], `${name}: ${c}`);
    const b = inflateSync(readFileSync(new URL(`c/${name}.bin`, root))), pk = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = pk.meta;
    const u = peltUniforms(name, m); assert.equal(u.length, 24); assert.ok(u.every(Number.isFinite), name);
    const src = pk.u8(m.v), out = dressPelt(name, m, src, pk.u16(m.i)), I = new Int8Array(out.buffer), S = new Int16Array(out.buffer);
    let ridge = 0, over = 0;
    for (let i = 0; i < m.n; i++) { if (I[i * 24 + 11] > 60) ridge++; if (S[i * 12 + 3] > 16000) over++; assert.equal(out[i * 24 + 16], src[i * 24 + 16]); }
    assert.ok(ridge > m.n * 0.02 && ridge < m.n * 0.3, `${name} has ridges to wear`);
    assert.equal(over > 0, P.where !== 'none', name);
  }
});

test('no daylight leaks into the hallway that runs out under the yard', () => {
  const L = buildLevel({ kind: 'house', route: ['living', 'hallMid'], hall: 20 }, 'h'), env = makeEnv('interior'), r = L.rooms.find(q => q.hidden);
  const sky = (F, x, z) => F.a[(Math.floor((z - F.z) / F.cell) * F.w + Math.floor((x - F.x) / F.cell)) * 4 + 3];
  for (const res of [0.5, 1]) {
    const inside = bakeField(L, env, res, true), outside = bakeField(L, env, res);
    for (const [x, z] of [[r.x0 + 0.01, r.cz], [r.x1 - 0.01, r.cz], [r.cx, r.z0 + 0.01]]) assert.equal(sky(inside, x, z), 0);
    assert.equal(sky(outside, r.cx, r.cz), 255, 'from the yard the ground above it is lit');
  }
});

test('the doors of the house stand open unless this scene keeps them shut', () => {
  // triangles of wall lying across the middle of a doorway
  const across = (L, d) => {
    const r = L.rooms[d.room]; let n = 0;
    buildWorld({ q: QUALITY.low, mesh(m) {
      for (let i = 0; i < m.idx.length; i += 3) {
        const v = [0, 1, 2].map(k => [0, 1, 2].map(c => m.f[m.idx[i + k] * 8 + c]));
        const lo = c => Math.min(...v.map(p => p[c])), hi = c => Math.max(...v.map(p => p[c]));
        const [a, b] = d.axis === 'z' ? [0, 2] : [2, 0], mid = d.axis === 'z' ? d.x + 0.3 : d.z + 0.3, at = d.axis === 'z' ? d.z : d.x;
        if (hi(b) - lo(b) < 0.01 && Math.abs(lo(b) - at) < 0.6 && lo(a) < mid && hi(a) > mid && lo(1) < 1.6 && hi(1) > 1.6) n++;
      }
      return {};
    } }, L, makeEnv('day'));
    return n;
  };
  const L = buildLevel({ kind: 'house', route: ['front', 'foyer'] }, 'h'), front = L.links.find(d => d.front);
  assert.equal(across(L, front), 0); assert.ok(L.reach(front.x, front.z));
  const C = buildLevel({ kind: 'house', route: ['living', 'west'] }, 'h'), side = C.links.find(d => d.window);
  assert.ok(C.reach(side.x, side.z) && across(C, side) === 0);
  assert.ok(!L.links.some(d => d.window) && L.at(side.x, side.z) < 0, 'unused casements are walled up');
  const S = buildLevel({ kind: 'house', route: ['living', 'foyer'], shut: true }, 'h');
  assert.ok(!S.pruned && S.sides.every(s => !s.room.out) && across(S, S.links.find(d => d.front)) > 0);
});
