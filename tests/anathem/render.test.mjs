// The pure halves of rendering: relief analysis of meshes and the dressing of places.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { analyse, corner, covered, Probes, DEPTH, FAR } from '../../games/anathem/core/relief.js';
import { Site, dress, contactMap, tucked, GRIME, CLUTTER, THEMES } from '../../games/anathem/core/dress.js';
import { layout, ENVS, screens } from '../../games/anathem/core/layouts.js';

const asset = f => new URL(`../../games/anathem/assets/${f}`, import.meta.url);

function kit() {
  const raw = inflateRawSync(readFileSync(asset('kit.bin'))), b = new Uint8Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), off = 4 + n;
  const view = (T, o, k) => new T(b.buffer, off + o, k), out = {};
  for (const [name, e] of Object.entries(head.pieces)) {
    const nv = e.nv, qp = view(Uint16Array, e.p, nv * 3), qn = view(Int8Array, e.n, nv * 3), pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = e.lo[k] + qp[k * nv + i] / 65535 * e.ext[k]; nrm[i * 3 + k] = qn[k * nv + i] / 127; }
    const index = view(e.big ? Uint32Array : Uint16Array, e.i, e.ni), mat = new Array(e.ni / 3);
    for (const [m, s, c] of e.g) mat.fill(head.mats[m], s / 3, (s + c) / 3);
    out[name] = { name, pos, nrm, index, mat };
  }
  return out;
}
const K = kit();

// An axis-aligned block with flat faces.
function block(w, h, d, x = 0, y = 0, z = 0, mat = 'block') {
  const pos = [], nrm = [], index = [], H = [w / 2, h / 2, d / 2], C = [x, y + h / 2, z];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const i = (a + 1) % 3, j = (a + 2) % 3, o = pos.length / 3;
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = [0, 0, 0], n = [0, 0, 0]; v[a] = s * H[a]; v[i] = p * H[i]; v[j] = q * H[j]; n[a] = s;
      pos.push(v[0] + C[0], v[1] + C[1], v[2] + C[2]); nrm.push(...n);
    }
    s > 0 ? index.push(o, o + 1, o + 2, o, o + 2, o + 3) : index.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), index: new Uint32Array(index), mat: new Array(12).fill(mat) };
}
function drum(r, h, n = 24) {
  const pos = [], nrm = [], index = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; for (const y of [0, h]) { pos.push(Math.sin(a) * r, y, Math.cos(a) * r); nrm.push(Math.sin(a), 0, Math.cos(a)); } }
  for (let i = 0; i < n; i++) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), index: new Uint32Array(index), mat: new Array(n * 2).fill('ashlar') };
}
const feed = (S, m) => { for (let t = 0; t < m.mat.length; t++) S.add(m.pos, m.index.subarray(t * 3, t * 3 + 3), m.mat[t]); return S; };

test('every surface with relief has a height map', () => {
  for (const [m, d] of Object.entries(DEPTH)) {
    assert.ok(d > 0 && d < 0.3, m);
    assert.ok(existsSync(asset(`${m === 'metal' ? 'plate' : m}_h.webp`)), m);
  }
  for (const f of ['wear', 'streak', 'grime', 'plate_n', 'props_n', 'books_n']) assert.ok(existsSync(asset(f + '.webp')), f);
});

test('probes find the nearest surface and its side', () => {
  const G = new Probes(1), m = block(2, 2, 2);
  for (let i = 0; i < m.index.length; i += 3) G.add(m.pos, m.index[i], m.index[i + 1], m.index[i + 2], 7);
  const h = G.cast([0.2, 1, 3], [0, 0, -1], 5);
  assert.ok(Math.abs(h.t - 2) < 1e-5 && !h.back && G.owner[h.id] === 7);
  assert.ok(G.cast([0, 1, 0], [1, 0, 0], 5).back);
  assert.equal(G.cast([0.2, 1, 3], [0, 0, -1], 1), null);
  assert.equal(G.cast([0.2, 1, 3], [0, 0, -1], 5, 7), null);
});

test('a block exposes its outer edges for silhouette cutting', () => {
  const m = block(2, 2, 2), R = analyse(m, { ground: false });
  assert.equal(R.facets.length, 6);
  assert.ok(R.edges.length === 24 && R.edges.every(e => e.open));
  const out = new Float32Array(8), v = m.index[0], p = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
  corner(R, 0, v, p, out, 0);
  assert.ok(out[7] > 0, 'some edge may be cut');
  assert.ok(Math.min(...out.slice(0, 4)) < 1e-5);
  assert.ok(out[4] > 0.1);
  corner(R, 0, v, p, out, 0, { off: new Set(R.edges.map(e => e.id)) });
  assert.deepEqual([...out.slice(0, 4)], [FAR, FAR, FAR, FAR]); assert.equal(out[7], 0);
  // edges resting on the ground stay closed
  assert.ok(analyse(m, { ground: true }).edges.some(e => !e.open));
});

test('a neighbour closes the edge it touches', () => {
  const G = new Probes(1), m = block(2, 2, 2, 2);
  for (let i = 0; i < m.index.length; i += 3) G.add(m.pos, m.index[i], m.index[i + 1], m.index[i + 2], 1);
  assert.ok(covered(G, [1, 2, 0], [0, 1, 0], [1, 0, 0], 0.05, 0));
  assert.ok(!covered(G, [-1, 2, 0], [0, 1, 0], [-1, 0, 0], 0.05, 0));
});

test('a drum learns how tightly it bends', () => {
  const m = drum(0.5, 3), R = analyse(m), out = new Float32Array(8);
  corner(R, 4, m.index[12], [0, 0, 0], out, 0);
  assert.equal(out[6], 1);
  assert.ok(Math.abs(out[3] - 2) < 0.3, `curvature ${out[3]}`);
  assert.ok(out[5] < 0.3);
});

test('kit pieces analyse to finite values', () => {
  for (const n of ['wall', 'wall_win', 'arcade', 'table', 'rock1', 'gcolumn', 'plinth', 'machine']) {
    const m = K[n], R = analyse(m), out = new Float32Array(8);
    for (let t = 0; t < R.nt; t += 3) {
      const v = m.index[t * 3]; corner(R, t, v, [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]], out, 0);
      assert.ok(out.every(Number.isFinite), n);
    }
  }
});

// A plain stand-in for the built place: its floor, walls and obstacles.
function siteOf(L) {
  const S = new Site({ ground: L.ground && !L.high ? () => ({ y: L.ground.y || 0, mat: L.ground.a }) : null, base: L.ground && !L.high ? L.ground.y || 0 : 0, reach: 60 });
  for (const it of L.items) if (it.k === '#box' && !it.rx && !it.rz && !it.ry && it.y < 10) feed(S, block(it.w, it.h, it.d, it.x, it.y, it.z, it.mat));
  if (!L.ground) feed(S, block(60, 0.5, 60, 0, -0.5, 0, 'flag'));
  const R = L.room;
  if (R && !R.r) for (const s of [-1, 1]) { feed(S, block(R.w * 2, R.h, 0.6, 0, 0, s * (R.d + 0.3), 'ashlar')); feed(S, block(0.6, R.h, R.d * 2, s * (R.w + 0.3), 0, 0, 'ashlar')); }
  for (const c of L.cols) { const w = c.r ?? Math.min(c.hw, c.hd); feed(S, block(w * 2, 1, w * 2, c.x, 0, c.z, 'ashlar')); }
  return S;
}

test('every theme names real clutter and decals', () => {
  for (const e of ENVS) assert.ok(THEMES[e], e);
  for (const k of Object.keys(CLUTTER)) assert.ok(K[k], k);
  for (const [e, t] of Object.entries(THEMES)) {
    const w = s => (s ? s.split(' ') : []);
    for (const k of [...w(t.wall), ...w(t.flat), ...w(t.wild)]) assert.ok(CLUTTER[k], `${e}: ${k}`);
    for (const k of w(t.flat)) assert.equal(CLUTTER[k][2], 'flat', `${e}: ${k}`);
    for (const k of [...w(t.top), ...w(t.fit)]) assert.ok(K[k], `${e}: ${k}`);
    for (const k of [...w(t.floor), ...w(t.face)]) assert.ok(GRIME.includes(k), `${e}: ${k}`);
  }
});

test('dressing is repeatable and keeps walkways clear', () => {
  let total = 0, marks = 0;
  for (const e of ENVS) {
    const L = layout(e), S = siteOf(L), D = dress(L, S, { moss: L.indoor ? 0 : 0.6 });
    if (e === 'library' || e === 'grove') assert.deepEqual(dress(L, S, { moss: L.indoor ? 0 : 0.6 }), D);
    total += D.items.length; marks += D.decals.length;
    for (const d of D.decals) {
      assert.ok(GRIME.includes(d.kind) && d.a > 0 && d.a <= 1 && d.w > 0, e);
      const c = [d.u[1] * d.v[2] - d.u[2] * d.v[1], d.u[2] * d.v[0] - d.u[0] * d.v[2], d.u[0] * d.v[1] - d.u[1] * d.v[0]];
      assert.ok(c[0] * d.n[0] + c[1] * d.n[1] + c[2] * d.n[2] > 0.99, 'decal faces outward');
    }
    for (const it of D.items) {
      assert.ok(K[it.k], it.k); assert.ok([it.x, it.y, it.z, it.ry, it.s].every(Number.isFinite), e);
      const C = CLUTTER[it.k];
      if (!C || C[2] === 'flat' || L.space || it.y > 0.5) continue;
      assert.ok(tucked(L, it.x, it.z, C[0] * it.s), `${e}: ${it.k} stands in the way`);
      assert.ok(!L.spots.some(s => Math.hypot(s.x - it.x, s.z - it.z) < 1), `${e}: ${it.k} crowds a spot`);
    }
  }
  assert.ok(total > 300 && marks > 200, `${total} items, ${marks} decals`);
});

test('lighter settings place less', () => {
  const L = layout('foundry'), S = siteOf(L), n = a => { const D = dress(L, S, { amount: a }); return D.items.length + D.decals.length; };
  assert.ok(n(0.4) < n(1));
});

test('contact shade gathers at the foot of things', () => {
  const m = block(1, 1, 1), M = contactMap([{ pos: m.pos, idx: m.index }], { half: 16, n: 128 });
  const at = (x, z) => M.data[Math.floor((z + 16) * 4) * 128 + Math.floor((x + 16) * 4)];
  assert.ok(at(0.6, 0) < 200); assert.equal(at(10, 10), 255);
});

test('phones draw a lighter share of every effect', async () => {
  const { QUALITY, RELIEF, TIERS } = await import('../../games/anathem/core/device.js');
  for (let i = 1; i < TIERS.length; i++) for (const k of ['ao', 'gi', 'vol', 'dof', 'relief', 'dress', 'bloom', 'shadow', 'maxPx'])
    assert.ok(QUALITY[TIERS[i]][k] >= QUALITY[TIERS[i - 1]][k], `${TIERS[i]} ${k}`);
  for (let i = 2; i < RELIEF.length; i++) assert.ok(RELIEF[i].steps > RELIEF[i - 1].steps && RELIEF[i].reach > RELIEF[i - 1].reach);
  const H = QUALITY.high;
  assert.ok(H.ao && H.gi && H.vol && H.dof && H.bloom && H.dress && RELIEF[H.relief].clip);
  assert.ok(RELIEF[QUALITY.low.relief].steps <= 8 && !QUALITY.low.vol && !QUALITY.min.relief);
});

test('the camera keeps clear of tall shelves and looks over tables', () => {
  const L = layout('library'), S = screens(L), at = k => L.items.filter(i => i.k === k && !i.ghost);
  const blocks = i => S.some(c => Math.hypot(c.x - i.x, c.z - i.z) < 0.01);
  assert.ok(at('shelf').length && at('shelf').every(blocks));
  assert.ok(at('table').length && !at('table').some(blocks));
  for (const e of ENVS) assert.ok(screens(layout(e)).every(c => Number.isFinite(c.x) && Number.isFinite(c.z)), e);
});
