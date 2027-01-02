// Simplify and pack the meshes from people.py and the motion from motion.py.
//   npm i --prefix /tmp/gt meshoptimizer
//   node tests/the-matrix/crowd/pack.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';

let MO;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/gt/node_modules/meshoptimizer/index.js'].filter(Boolean)) {
  try { MO = await import(p.startsWith('/') ? pathToFileURL(p).href : p); break; } catch {}
}
if (!MO) { console.error('meshoptimizer missing: npm i --prefix /tmp/gt meshoptimizer'); process.exit(1); }
const { MeshoptEncoder: enc, MeshoptSimplifier: sim } = MO;
await enc.ready; await sim.ready;

const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
const WORK = (process.env.MX_CROWD_CACHE || '/tmp/mx-crowd-cache') + '/work';
const OUT = GAME + '/assets/crowd';
mkdirSync(OUT + '/p', { recursive: true });

// Container: 'MXC1', u32 json length, json, then 4-aligned blobs. meta.b[name] = [offset, bytes, count, stride, mode]
function container(meta, blobs) {
  const parts = []; let off = 0; meta.b = {};
  for (const [name, data, count, stride, mode] of blobs) {
    const u8 = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const c = mode === 'Z' ? deflateSync(u8, { level: 9 }) : mode === 'R' ? u8 : enc.encodeGltfBuffer(u8, count, stride, mode, 0);
    meta.b[name] = [off, c.length, count, stride, mode];
    const pad = (4 - (c.length % 4)) % 4; parts.push(Buffer.from(c), Buffer.alloc(pad)); off += c.length + pad;
  }
  let js = Buffer.from(JSON.stringify(meta)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const h = Buffer.alloc(8); h.write('MXC1', 0); h.writeUInt32LE(js.length, 4);
  return Buffer.concat([h, js, ...parts]);
}

function readBody(id) {
  const meta = JSON.parse(readFileSync(`${WORK}/${id}.json`, 'utf8'));
  const buf = readFileSync(`${WORK}/${id}.bin`), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
  const n = meta.nv; let o = 0;
  const f = k => { const a = new Float32Array(ab, o, n * k); o += n * k * 4; return a; };
  const u = k => { const a = new Uint8Array(ab, o, n * k); o += n * k; return a; };
  const B = { meta, n, pos: f(3), nrm: f(3), uv: f(2), w: f(4), col: f(3), mask: f(3), ex: f(2), j: u(4), part: u(1) };
  o = Math.ceil(o / 4) * 4; B.idx = new Uint32Array(ab, o, meta.nt * 3);
  return B;
}

// Connected pieces of the hair cards, so that distant levels can drop whole cards.
function pieces(idx) {
  const par = new Map(), find = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
  for (const i of idx) if (!par.has(i)) par.set(i, i);
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); par.set(find(idx[t + 1]), a); par.set(find(idx[t + 2]), find(a)); }
  const g = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); if (!g.has(r)) g.set(r, []); g.get(r).push(idx[t], idx[t + 1], idx[t + 2]); }
  return [...g.values()];
}
const area = (P, idx) => { let s = 0; for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; } return s; };

function thinCards(B, cards, target) {
  if (cards.length / 3 <= target) return cards;
  const ps = pieces(cards).map(p => ({ p, a: area(B.pos, p) })).sort((x, y) => y.a - x.a);
  const out = [];
  for (const { p } of ps) {
    if (out.length / 3 >= target) break;
    let q = Uint32Array.from(p);
    if (q.length > 36) q = sim.simplify(q, B.pos, 3, Math.max(12, Math.floor(q.length / 6) * 3), 0.02)[0];
    for (const i of q) out.push(i);
  }
  return Uint32Array.from(out);
}

// The last level only casts shadows.
const LODS = [{ tris: 6000, cards: 800 }, { tris: 1800, cards: 200, err: 0.03 }, { tris: 560, cards: 0, err: 0.08 }];
const SHADOW_TRIS = 180;

// Positions in which the head is enlarged, so that simplification spares the face.
function weighted(B, k) {
  let cx = 0, cy = 0, cz = 0, n = 0, lo = 9;
  for (let i = 0; i < B.n; i++) if (B.part[i] === 1) { cx += B.pos[i * 3]; cy += B.pos[i * 3 + 1]; cz += B.pos[i * 3 + 2]; n++; lo = Math.min(lo, B.pos[i * 3 + 1]); }
  cx /= n; cy /= n; cz /= n;
  const P = Float32Array.from(B.pos), y0 = lo - 0.02, y1 = lo + 0.1;
  for (let i = 0; i < B.n; i++) {
    const y = P[i * 3 + 1]; let t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); t = t * t * (3 - 2 * t);
    // only near the neck column, so raised hands and shoulders stay put
    const r = Math.hypot(P[i * 3] - cx, P[i * 3 + 2] - cz); t *= Math.min(1, Math.max(0, (0.24 - r) / 0.08));
    const s = 1 + (k - 1) * t;
    P[i * 3] = cx + (P[i * 3] - cx) * s; P[i * 3 + 1] = y0 + (y - y0) * s; P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * s;
  }
  return P;
}

function packBody(id) {
  const B = readBody(id), n = B.n, nc = B.meta.cards * 3;
  const solid = B.idx.slice(0, B.idx.length - nc), cards = B.idx.slice(B.idx.length - nc);
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { attr.set(B.nrm.subarray(i * 3, i * 3 + 3), i * 5); attr[i * 5 + 3] = B.uv[i * 2]; attr[i * 5 + 4] = B.uv[i * 2 + 1]; }
  const W = [0.4, 0.4, 0.4, 2, 2];
  const P1 = weighted(B, 1.8), P2 = weighted(B, 1.4);
  const levels = LODS.map((L, k) => {
    let s = solid; const P = k === 0 ? B.pos : k === 1 ? P1 : P2;
    if (solid.length / 3 > L.tris * 1.05) {
      [s] = sim.simplifyWithAttributes(solid, P, 3, attr, 5, W, null, L.tris * 3, k === 0 ? 0.006 : L.err, k === 0 ? ['RegularizeLight'] : ['Prune', 'RegularizeLight']);
      if (k > 0 && s.length / 3 > L.tris * 1.25) [s] = sim.simplifyWithAttributes(s, P, 3, attr, 5, W, null, L.tris * 3, 0.12, ['Prune', 'Permissive']);
    }
    const c = L.cards && nc ? thinCards(B, cards, L.cards) : new Uint32Array(0);
    return { s: Uint32Array.from(s), c: Uint32Array.from(c) };
  });
  let [sh] = sim.simplify(levels[2].s, B.pos, 3, SHADOW_TRIS * 3, 0.1, ['Prune', 'Permissive']);
  if (sh.length / 3 > SHADOW_TRIS * 1.5) [sh] = sim.simplifySloppy(levels[2].s, B.pos, 3, null, SHADOW_TRIS * 3, 0.1);
  levels.push({ s: Uint32Array.from(sh.length > 90 ? sh : levels[2].s), c: new Uint32Array(0) });
  // one vertex buffer shared by every level; each range keeps its own triangles
  const remap = new Uint32Array(n).fill(0xffffffff); let nv = 0;
  for (const L of levels) for (const k of ['s', 'c']) {
    if (!L[k].length) continue;
    const [rm, cnt] = enc.reorderMesh(L[k], true, false), back = new Uint32Array(cnt);
    for (let i = 0; i < rm.length; i++) if (rm[i] !== 0xffffffff) back[rm[i]] = i;
    for (let i = 0; i < cnt; i++) if (remap[back[i]] === 0xffffffff) remap[back[i]] = nv++;
    L[k] = L[k].map(i => remap[back[i]]);
  }

  if (nv >= 8192) throw new Error(id + ': too many vertices');
  // 24 bytes: pos i16x3 (1/16000 m), ao 7 bits + skin 7 bits | nrm i8x4 | uv u16x2 | joints u8x4 | weights u8x4
  const vb = new ArrayBuffer(nv * 24), dv = new DataView(vb);
  for (let i = 0; i < n; i++) {
    const r = remap[i]; if (r === 0xffffffff) continue; const o = r * 24;
    for (let c = 0; c < 3; c++) dv.setInt16(o + c * 2, Math.round(B.pos[i * 3 + c] * 16000), true);
    dv.setInt16(o + 6, Math.round(B.ex[i * 2] * 127) + 128 * Math.round(B.ex[i * 2 + 1] * 127), true);
    for (let c = 0; c < 3; c++) dv.setInt8(o + 8 + c, Math.round(B.nrm[i * 3 + c] * 127));
    dv.setInt8(o + 11, B.part[i]);
    for (let c = 0; c < 2; c++) dv.setUint16(o + 12 + c * 2, Math.round(B.uv[i * 2 + c] * 65535), true);
    let sum = 0; const w = [0, 1, 2, 3].map(c => Math.round(B.w[i * 4 + c] * 255)); sum = w.reduce((a, b) => a + b); w[0] += 255 - sum;
    for (let c = 0; c < 4; c++) { dv.setUint8(o + 16 + c, w[c] ? B.j[i * 4 + c] : 0); dv.setUint8(o + 20 + c, w[c]); }
  }
  const ib = [], lods = [];
  for (const L of levels) { lods.push([ib.length, L.s.length, L.c.length]); for (const i of L.s) ib.push(i); for (const i of L.c) ib.push(i); }
  const { nv: _a, nt: _b, cards: _c, src: _d, ...meta } = B.meta;
  const file = container({ ...meta, lods }, [['v', new Uint8Array(vb), nv, 24, 'ATTRIBUTES'], ['i', Uint16Array.from(ib), ib.length, 2, 'TRIANGLES']]);
  writeFileSync(`${OUT}/p/${id}.bin`, file);
  console.log(id.padEnd(9), nv, lods.map(l => (l[1] + l[2]) / 3).join('/'), (file.length / 1024).toFixed(0) + 'K');
  return { meta: { ...meta, tris: lods.slice(0, 3).map(l => (l[1] + l[2]) / 3) }, bytes: file.length };
}

function packMotion() {
  const meta = JSON.parse(readFileSync(`${WORK}/motion.json`, 'utf8'));
  const buf = readFileSync(`${WORK}/motion.bin`), a = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2), S = meta.stride, F = meta.frames;
  // delta along time, zigzag, split into byte planes per channel
  const out = new Uint8Array(F * S * 2);
  for (let c = 0; c < S; c++) { let prev = 0; for (let f = 0; f < F; f++) { const v = a[f * S + c], d = v - prev; prev = v; const z = ((d << 1) ^ (d >> 31)) & 0xffff; out[c * F + f] = z & 255; out[(S + c) * F + f] = z >> 8; } }
  const file = container(meta, [['m', out, F, S * 2, 'Z']]);
  writeFileSync(`${OUT}/motion.bin`, file);
  console.log('motion', F, 'frames', (file.length / 1024).toFixed(0) + 'K');
}

const only = process.argv.slice(2);
if (!only.length || only.includes('motion')) packMotion();
const ids = JSON.parse(readFileSync(`${WORK}/roster.json`, 'utf8')).filter(id => existsSync(`${WORK}/${id}.bin`));
const man = {}; let total = 0;
for (const id of ids) { const r = packBody(id); total += r.bytes; const { id: _, ...m } = r.meta; man[id] = m; }
writeFileSync(`${GAME}/crowd/manifest.js`, '// Generated by tests/the-matrix/crowd/pack.mjs. Do not edit.\n// Colours are linear means of each recolourable region. has: t(op) l(egs) a(ccent) h(air).\nexport const PEOPLE = {\n' + Object.entries(man).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},\n`).join('') + '};\n');
console.log('meshes', (total / 1048576).toFixed(2), 'MB');
