// The rebuilt act sets: every pack decodes, every file it names ships, props and walking space survive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parsePack } from '../../../games/spaceballs/js/stage/assets.js';
import { decodeGeo, decodeLight, decodeSH, HDR, encHdr, d16, d32 } from '../../../games/spaceballs/js/stage/codec.js';
import { Batcher, surfaces, KIND } from '../../../games/spaceballs/js/stage/batch.js';
import { BUILT } from '../../../games/spaceballs/js/stage/built.js';
import { sets as views } from '../../../games/spaceballs/js/stage/view.js';
import { sets as data } from '../../../games/spaceballs/js/stage/index.js';
import { ease, alarmed, fileOf, BUDGET } from '../../../games/spaceballs/js/stage/world.js';
import { content } from '../../../games/spaceballs/js/core/content.js';

const A = fileURLToPath(new URL('../../../games/spaceballs/assets/stage/', import.meta.url));
const HERE = fileURLToPath(new URL('./', import.meta.url));
const cache = new Map();
const pack = p => { if (!cache.has(p)) { const b = inflateSync(readFileSync(A + p)); cache.set(p, parsePack(new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))); } return cache.get(p); };
const CLEAR = existsSync(HERE + 'clear.json') ? JSON.parse(readFileSync(HERE + 'clear.json', 'utf8')) : {};
const credits = readFileSync(A + 'CREDITS.md', 'utf8');

test('decoders round-trip', () => {
  assert.deepEqual([...d16(Uint16Array.from([5, 3, 65535, 1, 1, 1]), 3, 2)], [5, 1, 8, 2, 7, 3]);
  assert.deepEqual([...d32(Uint8Array.from([4, 3, 0, 0, 0, 0, 0, 0]), 2)], [2, 0]);
  for (const v of [0.01, 0.2, 1, 8, 40]) assert.ok(Math.abs(HDR[encHdr(v)] - v) / v < 0.06, String(v));
});

test('easing snaps first, then follows time', () => {
  const e = ease(5); assert.equal(e(1, 0.016), 1);
  const v = e(0, 0.1); assert.ok(v > 0.5 && v < 0.7);
  const f = ease(5); f(1, 0); for (let i = 0; i < 10; i++) f(0, 0.01); assert.ok(Math.abs(f(0, 0) - v) < 1e-6);
  e.reset(); assert.equal(e(0, 0.016), 0);
  assert.ok(alarmed({ look: 'alarm' }) && alarmed({ look: { base: 'bridgeRed' } }) && !alarmed({ look: 'bridge', set: {} }));
});

test('every built set has a view and a build script', () => {
  const files = readdirSync(A + 'set').filter(f => f.endsWith('.lit.bin')).map(f => f.slice(0, -8)).sort();
  assert.deepEqual([...BUILT].sort(), files);
  for (const id of Object.keys(views)) { assert.ok(BUILT.has(id), id); assert.ok(existsSync(`${HERE}sets/${id}.py`), id); assert.ok(content.sets[id], id); }
  for (const id of Object.keys(data)) assert.ok(views[id], `${id} adjusts data without a view`);
  assert.ok(BUDGET.min.size < BUDGET.low.size && BUDGET.low.mb <= 60 && BUDGET.min.mb <= 12);
});

const used = new Set(), kits = new Set();
function checkTex(tex, who) {
  for (const [n, e] of Object.entries(tex)) {
    used.add(n);
    if (e.gfx) { for (const s of ['', '_n', ...(e.d ? ['_h'] : [])]) assert.ok(existsSync(`${A}../gfx/tex/${e.gfx}${s}.webp`), `${who}: gfx ${e.gfx}${s}`); continue; }
    assert.ok(existsSync(`${A}tex/${n}.webp`), `${who}: ${n}`);
    if (!e.flat) assert.ok(existsSync(`${A}tex/${n}_n.webp`), `${who}: ${n}_n`);
    if (e.d || e.mm) assert.ok(existsSync(`${A}tex/${n}_x.webp`), `${who}: ${n}_x`);
    for (const s of (e.src || '').split(',').filter(Boolean)) {
      const [k, i] = s.split(':'); assert.ok(k === 'ph' || k === 'acg', `${n}: unknown source ${s}`);
      assert.ok(credits.includes(i), `${i} is not credited`);
    }
  }
}
function checkGeo(g, who, ntex) {
  for (const l of g.lods) { assert.equal(l.length % 3, 0); let hi = 0; for (const i of l) if (i > hi) hi = i; assert.ok(hi < g.n, `${who}: index out of range`); }
  let hi = 0; for (const s of g.S) if (s > hi) hi = s; assert.ok(hi < g.surfs.length, `${who}: surface out of range`);
  for (const s of g.surfs) { assert.ok(s[0] < ntex && s.every(Number.isFinite), `${who}: bad surface`); }
  for (let i = 0; i < g.P.length; i++) if (!Number.isFinite(g.P[i])) assert.fail(`${who}: bad position`);
  for (const I of g.lods) for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (g.S[a] !== g.S[b] || g.S[a] !== g.S[c] || (g.grp && g.grp[a] !== g.grp[b])) assert.fail(`${who}: triangle spans two surfaces`); }
}

// Triangles of solid static geometry bucketed on a half-metre grid.
function solid(meshes) {
  const cells = new Map();
  for (const g of meshes) {
    const { P, I, S, surfs } = g;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], k = KIND[surfs[S[a]][7]]; if ((k && k !== 'unlit') || g.grp?.[a]) continue;
      const t = [a, I[i + 1], I[i + 2]].map(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
      const x0 = Math.floor(Math.min(t[0][0], t[1][0], t[2][0]) * 2), x1 = Math.floor(Math.max(t[0][0], t[1][0], t[2][0]) * 2);
      const z0 = Math.floor(Math.min(t[0][2], t[1][2], t[2][2]) * 2), z1 = Math.floor(Math.max(t[0][2], t[1][2], t[2][2]) * 2);
      if ((x1 - x0) * (z1 - z0) > 4000) continue;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const c = `${x},${z}`; let l = cells.get(c); if (!l) cells.set(c, l = []); l.push(t); }
    }
  }
  return cells;
}
// Does a triangle cross the upright segment at (x, z) between y0 and y1, or pass within r of it?
function hits(t, x, z, y0, y1, r) {
  const [a, b, c] = t;
  if (Math.max(a[1], b[1], c[1]) < y0 || Math.min(a[1], b[1], c[1]) > y1) return false;
  // sample the triangle's edges and interior densely enough for a body-sized probe
  const L = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]));
  if (Math.min(a[0], b[0], c[0]) > x + r || Math.max(a[0], b[0], c[0]) < x - r || Math.min(a[2], b[2], c[2]) > z + r || Math.max(a[2], b[2], c[2]) < z - r) return false;
  // distance in plan from the probe to the triangle, then the height of the plane there
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz); if (nl < 1e-9) return false;
  if (Math.abs(ny / nl) > 0.5) {
    const det = ux * vz - uz * vx, px = x - a[0], pz = z - a[2], s = (px * vz - pz * vx) / det, q = (ux * pz - uz * px) / det;
    if (s < 0 || q < 0 || s + q > 1) return false;
    const y = a[1] + s * uy + q * vy; return y > y0 && y < y1;
  }
  const n = Math.min(200, Math.ceil(L / 0.05));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const s = i / n, q = j / n, px = a[0] + s * ux + q * vx - x; if (Math.abs(px) > r) continue;
    const pz = a[2] + s * uz + q * vz - z; if (px * px + pz * pz > r * r) continue;
    const y = a[1] + s * uy + q * vy; if (y > y0 && y < y1) return true;
  }
  return false;
}

for (const file of BUILT) test(`${file}: packs are whole`, () => {
  const [id, v] = file.split('-'), def = content.sets[id];
  assert.ok(def, id); if (v) assert.ok(def.variants?.[v], `${id} has no variant ${v}`);
  assert.equal(fileOf(id, v), file);
  const lpk = pack(`set/${file}.lit.bin`), L = lpk.meta, gpk = pack(`set/${L.geo}.bin`), G = gpk.meta;
  assert.equal(G.id, id);
  checkTex(G.tex, file);
  for (const s of L.meta.src || []) assert.ok(credits.includes(s.split(':')[1]), s);
  const ntex = Object.keys(G.tex).length, meshes = [];
  let tris = 0, low = 0;
  if (G.lm) {
    const g = decodeGeo(gpk, G.lm); checkGeo(g, 'lm', ntex); meshes.push(g); tris += g.I.length / 3; low += g.I.length / 3;
    assert.ok(L.lm && g.lm && existsSync(`${A}set/${file}_lm.webp`) && existsSync(`${A}set/${file}_ld.webp`));
    if (L.ls) assert.ok(existsSync(`${A}set/${file}_ls.webp`));
  }
  if (G.vl) {
    const g = decodeGeo(gpk, G.vl), l = decodeLight(lpk, L.vl); checkGeo(g, 'vl', ntex); meshes.push(g);
    assert.equal(l.n, G.vl.np); let hi = 0; for (let i = 0; i < g.n; i++) hi = Math.max(hi, g.la[i], g.lb[i]); assert.ok(hi < l.n);
    tris += g.I.length / 3; low += g.lods[Math.min(1, g.lods.length - 1)].length / 3;
    let sum = 0; for (const e of l.E) sum += e; assert.ok(sum > 0 || L.sun, 'vertex light is black');
    // the batcher keeps every triangle
    const bank = { info: new Map(Object.keys(G.tex).map((n, i) => [n, { layer: i % 200, rect: null, e: {} }])) };
    const B = new Batcher(0); B.add(g, surfaces(g, Object.keys(G.tex), bank), g.I, 'vl', { light: { ...l, off: 0 } });
    assert.equal(B.build(() => null).reduce((n, m) => n + m.geometry.index.count, 0), g.I.length);
  }
  if (G.nl) { const g = decodeGeo(gpk, G.nl); checkGeo(g, 'nl', ntex); tris += g.I.length / 3; low += g.lods[Math.min(1, g.lods.length - 1)].length / 3; }
  const kit = G.kit.map(k => { kits.add(k); const pk = pack(`kit/${k}.bin`); checkTex(pk.meta.tex, k); for (const s of pk.meta.meta?.src || []) assert.ok(credits.includes(s.split(':')[1]), s); const g = decodeGeo(pk, pk.meta); checkGeo(g, k, Object.keys(pk.meta.tex).length); return g; });
  const inst = G.inst[1] ? gpk.f32(G.inst) : [], IS = decodeLight(lpk, L.is), IP = decodeSH(lpk, L.ip);
  assert.equal(L.ik.length, inst.length / 13);
  let so = 0, po = 0;
  for (let i = 0; i < L.ik.length; i++) {
    const g = kit[inst[i * 13]]; if (L.ik[i] === 's') so += g.m.np; else po++;
    tris += g.I.length / 3; if ((G.ix[i]?.lod || 0) <= 1) low += g.lods[Math.min(1, g.lods.length - 1)].length / 3;
  }
  assert.equal(so, IS?.n || 0); assert.equal(po, IP?.n || 0);
  assert.ok(low < 220000, `${file}: ${low} triangles on phones`); assert.ok(tris < 600000, `${file}: ${tris} triangles`);
  const vol = decodeSH(lpk, L.vol.ind); assert.equal(vol.n, L.vol.n[0] * L.vol.n[1] * L.vol.n[2]);
  assert.ok((L.meta.lamps || []).length >= (L.sun ? 0 : 3), `${file} declares too few lights`);
  for (const l of L.meta.lamps || []) assert.ok([...l.p, ...l.c, l.i, l.r].every(Number.isFinite) && l.i > 0 && l.r > 0);
  for (const n of G.groups) assert.ok(L.meta.pivots[n], `${n} has no pivot`);
  // every part the view script moves exists
  const src = readFileSync(new URL(`../../../games/spaceballs/js/stage/sets/${id}.js`, import.meta.url), 'utf8');
  for (const [, n] of src.matchAll(/S\.prop\('(\w+)'/g)) { assert.ok(def.props?.[n], `${id} has no prop ${n}`); assert.ok(G.groups.some(q => q === n || q.startsWith(n + '.')), `no parts for ${n}`); }
  for (const [, n] of src.matchAll(/S\.(?:move|slide|show|part)\('([\w.]+)'/g)) assert.ok(G.groups.includes(n), `no part ${n}`);

  if (file !== id) return;
  // walking space stays clear of new solid geometry
  assert.ok(CLEAR[id], `record walking space: node tests/spaceballs/stage/clear.mjs ${id}=<chapters>`);
  const cells = solid(meshes), skip = L.meta.allow || [], bad = [];
  for (const c of CLEAR[id].split(' ')) {
    const [x, y, z] = c.split(',').map(Number);
    if (skip.some(b => x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3])) continue;
    const seen = new Set(); let hit = false;
    for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) for (const t of cells.get(`${Math.floor((x + dx) * 2)},${Math.floor((z + dz) * 2)}`) || []) {
      if (hit || seen.has(t)) continue; seen.add(t); if (hits(t, x, z, y + 0.45, y + 1.5, 0.12)) hit = true;
    }
    if (hit) bad.push(c);
  }
  assert.deepEqual(bad, [], `${id}: geometry stands where actors walk`);
});

test('no stray files ship', () => {
  for (const f of readdirSync(A + 'tex')) { const n = f.replace(/\.webp$/, ''); assert.ok(used.has(n) || used.has(n.replace(/_[nx]$/, '')), `unused ${f}: run credits.py --prune`); }
  if (existsSync(A + 'kit')) for (const f of readdirSync(A + 'kit')) assert.ok(kits.has(f.slice(0, -4)), `unused ${f}`);
  for (const f of readdirSync(A + 'set')) assert.ok(statSync(`${A}set/${f}`).size < 1.5e6, `${f} is heavy`);
});
