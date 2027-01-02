#!/usr/bin/env node
// Adds relief data for silhouette parallax and edge wear to a mesh pack, offline.
//   node tools/surface/prepare.mjs in.bin out.bin [--depth 0.02] [--no-cut] [--open] [--floor 0] [--scale 1]
// Reads and writes the plain interchange layout of CONTRACT.md. For compressed packs use
// surface.prepare() from Python, which decodes them through kitgeo.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { parsePack } from '../../runtime/core/pack.js';
import { analyzeRange, rescale } from '../../runtime/surface/geometry.js';

const TYPES = { Uint8Array: 'u8', Int8Array: 'i8', Uint16Array: 'u16', Int16Array: 'i16', Uint32Array: 'u32', Int32Array: 'i32', Float32Array: 'f32' };

export function writePack(meta, arrays, stride) {
  const head = { meta, arrays: {} }, parts = []; let off = 0;
  for (const [k, a] of Object.entries(arrays)) {
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    head.arrays[k] = [TYPES[a.constructor.name], off, a.length, stride[k] || 1];
    parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); off += a.byteLength;
  }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
  const pre = Buffer.alloc(8); pre.write('BKT1'); pre.writeUInt32LE(h.length, 4);
  return zlib.deflateSync(Buffer.concat([pre, h, ...parts]), { level: 6 });
}

export function preparePack({ meta, arrays, stride }, o = {}) {
  if (meta.codec) throw new Error('compressed pack: use surface.prepare() from Python or save with raw=True');
  const nv = arrays.pos.length / 3, s = o.scale || 1;
  const I = arrays.idx ? Uint32Array.from(arrays.idx) : Uint32Array.from({ length: nv }, (_, i) => i);
  const pos = Float32Array.from(arrays.pos, v => v * s), nrm = arrays.nrm ? Float32Array.from(arrays.nrm) : null;
  let range = meta.range || null;
  if (!range && meta.lods?.length > 1) range = meta.lods[0];
  const r = analyzeRange(pos, nrm, I, range, { cut: true, depth: 0.02, ...o, floor: typeof o.floor === 'number' ? o.floor * s : undefined });
  const out = { ...arrays }, st = { ...stride }, m = { ...meta };
  delete m.range;
  if (!r) return { meta: m, arrays: out, stride: st, stats: null };
  if (s !== 1) rescale(r, 1 / s);
  for (const k in arrays) {
    const w = stride[k] || 1, a = arrays[k];
    if (k === 'idx' || a.length !== nv * w || meta.side?.includes(k)) continue;
    const b = new a.constructor(r.count * w);
    for (let i = 0; i < r.count; i++) for (let j = 0; j < w; j++) b[i * w + j] = a[r.src[i] * w + j];
    out[k] = b;
  }
  out.idx = r.index; st.idx = 1;
  [r.r0, r.r1, r.r2].forEach((a, i) => { out['relief' + i] = a; st['relief' + i] = 4; });
  if (o.keepSrc) { out.src = Int32Array.from(r.src); st.src = 1; }
  else m.relief = { cut: r.cut };
  return { meta: m, arrays: out, stride: st, stats: { ...r.stats, cut: r.cut } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), o = {}, files = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--no-cut') o.cut = false; else if (a === '--open') o.open = true; else if (a === '--opts') Object.assign(o, JSON.parse(args[++i]));
    else if (a.startsWith('--')) o[a.slice(2)] = +args[++i]; else files.push(a);
  }
  if (files.length < 2) { console.error('usage: prepare.mjs in.bin out.bin [--depth m] [--no-cut] [--open] [--floor y] [--scale s]'); process.exit(1); }
  const b = zlib.inflateSync(fs.readFileSync(files[0]));
  const r = preparePack(parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), o);
  fs.writeFileSync(files[1], writePack(r.meta, r.arrays, r.stride));
  console.log(JSON.stringify(r.stats));
}
