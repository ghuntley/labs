// Reads, subsets and writes anim packs in Node. Mirrors py/anim/codec.py.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { parsePack } from '../../runtime/core/pack.js';
import { NB, NCH, BODY, CHANNELS, REF_JOINTS, REF_HEIGHT, Pose } from '../../runtime/anim/skeleton.js';

const QS = 1 / 8191, PS = 1 / 1000, YS = 1 / 2000;

export function readFile(f) { const b = zlib.inflateSync(fs.readFileSync(f)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }

export function writeFile(f, meta, data) {
  let h = Buffer.from(JSON.stringify({ meta, arrays: { data: ['u8', 0, data.length, 1] } }));
  if (h.length % 4) h = Buffer.concat([h, Buffer.alloc(4 - (h.length % 4), 32)]);
  const pre = Buffer.alloc(8); pre.write('BKT1'); pre.writeUInt32LE(h.length, 4);
  const out = zlib.deflateSync(Buffer.concat([pre, h, Buffer.from(data)]), { level: 9 });
  fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true }); fs.writeFileSync(f, out);
  return out.length;
}

// Collects encoded clips from several packs into one.
export class Writer {
  constructor(meta = {}) {
    this.meta = { kind: 'anim', v: 1, bones: BODY, joints: BODY.map((_, i) => Array.from(REF_JOINTS.subarray(i * 3, i * 3 + 3), v => +v.toFixed(4))), channels: CHANNELS, height: REF_HEIGHT, ...meta, clips: {} };
    this.parts = new Map();
  }
  put(name, m, bytes) { this.parts.set(name, { m: { ...m }, bytes }); }
  copy(pack, name, as = name) {
    if (pack.meta.bones.join() !== this.meta.bones.join() || pack.meta.channels.join() !== this.meta.channels.join()) throw new Error('packs use different bone layouts');
    const m = pack.meta.clips[name]; this.put(as, m, pack.arrays.data.subarray(m.o, m.o + m.len));
  }
  add(def, tol) { const { name, q, p, c, rm, ...m } = def; this.put(name, { ...m, n: p.length / 3, loop: !!m.loop, ...(rm ? { rm: 1 } : {}) }, encode(def, tol)); }
  save(f) {
    let o = 0; const bufs = [];
    for (const [n, { m, bytes }] of this.parts) { this.meta.clips[n] = { ...m, o, len: bytes.length }; bufs.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length)); o += bytes.length; }
    return writeFile(f, this.meta, Buffer.concat(bufs));
  }
}

const varint = (b, v) => { while (v > 127) { b.push((v & 127) | 128); v >>>= 7; } b.push(v); };
const zig = (b, v) => varint(b, v >= 0 ? v * 2 : -v * 2 - 1);

function reduce(v, D, tol, rot) {
  const n = v.length / D, err = (a, b) => {
    let e = 0; const t4 = [0, 0, 0, 0];
    for (let i = a + 1; i < b; i++) {
      const t = (i - a) / (b - a); let l = 0;
      for (let d = 0; d < D; d++) { t4[d] = v[a * D + d] + (v[b * D + d] - v[a * D + d]) * t; l += t4[d] * t4[d]; }
      l = rot ? 1 / Math.sqrt(l) : 1;
      for (let d = 0; d < D; d++) e = Math.max(e, Math.abs(t4[d] * l - v[i * D + d]));
      if (e > tol) return e;
    }
    return e;
  };
  let flat = true; for (let i = D; i < v.length && flat; i++) if (Math.abs(v[i] - v[i % D]) > tol) flat = false;
  if (flat) return [0];
  const keys = [0]; let a = 0;
  while (a < n - 1) {
    let lo = a + 1, hi = 0, step = 1;
    for (;;) { const c = Math.min(n - 1, a + 240, lo + step); if (c === lo) break; if (err(a, c) <= tol) { lo = c; step *= 2; } else { hi = c; break; } }
    while (hi && hi - lo > 1) { const mid = (lo + hi) >> 1; if (err(a, mid) <= tol) lo = mid; else hi = mid; }
    keys.push(lo); a = lo;
  }
  return keys;
}

function track(b, v, D, scale, tol, rot = false) {
  const keys = reduce(v, D, tol, rot);
  varint(b, keys.length); for (let i = 1; i < keys.length; i++) varint(b, keys[i] - keys[i - 1]);
  for (let d = 0; d < (rot ? 3 : D); d++) {
    let prev = 0; const sc = scale.length ? scale[d] : scale;
    for (const k of keys) { const s = rot && v[k * 4 + 3] < 0 ? -1 : 1, x = Math.round((v[k * D + d] * s) / sc); zig(b, x - prev); prev = x; }
  }
}

// def: { q, p, c?, rm? } as for anim.addClip.
export function encode(def, tol = 0.0016) {
  const n = def.p.length / 3, b = [];
  track(b, def.p, 3, PS, 0.0012);
  if (def.rm) track(b, def.rm, 4, [PS, PS, PS, YS], 0.002);
  const t = new Float64Array(n * 4);
  for (let j = 0; j < NB; j++) {
    for (let i = 0; i < n; i++) {
      const o = (i * NB + j) * 4; let s = 1;
      if (i && t[i * 4 - 4] * def.q[o] + t[i * 4 - 3] * def.q[o + 1] + t[i * 4 - 2] * def.q[o + 2] + t[i * 4 - 1] * def.q[o + 3] < 0) s = -1;
      for (let d = 0; d < 4; d++) t[i * 4 + d] = def.q[o + d] * s;
    }
    track(b, t, 4, QS, tol * (j < 4 ? 0.6 : BODY[j].startsWith('toe') ? 1.5 : j >= 14 ? 0.8 : 1), true);
  }
  const dflt = new Pose().c, c1 = new Float64Array(n);
  for (let j = 0; j < NCH; j++) { for (let i = 0; i < n; i++) c1[i] = Math.min(1, Math.max(0, def.c ? def.c[i * NCH + j] : dflt[j])); track(b, c1, 1, 1 / 255, 0.03); }
  return Uint8Array.from(b);
}
