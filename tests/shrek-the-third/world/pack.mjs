// Packs the baked models from build.py into meshopt-compressed GLB bundles and writes world/manifest.js.
//   npm i --prefix /tmp/pw meshoptimizer && node tests/shrek-the-third/world/pack.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { analyse } from '../../../games/shrek-the-third/gfx/shape.js';
import { LIB, carves } from '../../../games/shrek-the-third/gfx/library.js';

const req = createRequire(join(process.env.PW_DIR || '/tmp/pw', 'x.js'));
const { MeshoptEncoder } = await import(req.resolve('meshoptimizer'));
await MeshoptEncoder.ready;
const SRC = process.env.KIT_OUT || '/tmp/kit', GAME = resolve(import.meta.dirname, '../../../games/shrek-the-third'), DST = join(GAME, 'assets/world');
mkdirSync(DST, { recursive: true });
const IDS = Object.keys(LIB), STRIDE = 18;

const models = readdirSync(SRC).filter(f => f.endsWith('.json')).sort().map(f => ({ ...JSON.parse(readFileSync(join(SRC, f), 'utf8')), file: join(SRC, f.replace('.json', '.bin')) }));
const groups = {};
for (const m of models) (groups[m.meta.group || 'props'] ||= []).push(m);

const manifest = {};
let total = 0;
for (const [gname, list] of Object.entries(groups)) {
  const chunks = []; let len = 0, raw = 0;
  const G = { asset: { version: '2.0', generator: 'shrek-the-third world pack' }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], buffers: [], bufferViews: [], accessors: [], meshes: [], nodes: [], scenes: [{ nodes: [] }], scene: 0 };
  const view = (bytes, count, stride, mode) => {
    const enc = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
    const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; }
    G.bufferViews.push({ buffer: 1, byteOffset: raw, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: len, byteLength: enc.length, byteStride: stride, count, mode } } });
    chunks.push(enc); len += enc.length; raw += Math.ceil((count * stride) / 4) * 4;
    return G.bufferViews.length - 1;
  };
  const acc = (bv, off, ct, type, count, extra = {}) => { G.accessors.push({ bufferView: bv, byteOffset: off, componentType: ct, type, count, ...extra }); return G.accessors.length - 1; };

  const small = new Set(list.filter(m => !m.lod && m.streams.reduce((a, s) => a + s.ni / 3, 0) < 500).map(m => m.name));
  for (const m of list) {
    if (m.lod && small.has(m.name)) continue;
    const buf = readFileSync(m.file), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    const root = { name: m.name + (m.lod ? '@' + m.lod : ''), children: [], extras: { lo: m.lo, hi: m.hi, marks: m.marks, meta: m.meta } };
    const used = new Set(); let tris = 0;
    m.parts.forEach((part, pi) => {
      const prims = [];
      for (const s of m.streams.filter(s => s.part === pi)) {
        const A = new Float32Array(ab, s.off, s.nv * STRIDE); let I = new Uint32Array(ab.slice(s.off + s.nv * STRIDE * 4, s.off + s.nv * STRIDE * 4 + s.ni * 4));
        const [remap, nv] = MeshoptEncoder.reorderMesh(I, true, true);
        const B = new Float32Array(nv * STRIDE);
        for (let i = 0; i < s.nv; i++) if (remap[i] !== 0xffffffff) B.set(A.subarray(i * STRIDE, i * STRIDE + STRIDE), remap[i] * STRIDE);
        const lo = [1e9, 1e9, 1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9, -1e9, -1e9], ch = [0, 1, 2, 6, 7];
        for (let i = 0; i < nv; i++) for (let k = 0; k < 5; k++) { const v = B[i * STRIDE + ch[k]]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
        const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-4), uext = Math.max(hi[3] - lo[3], hi[4] - lo[4], 1e-4);
        const bits = s.layer === 'leaf' ? 2047 : ext > 20 ? 16383 : 4095, ps = ext / bits, us = uext / (s.layer === 'solid' ? Math.min(32767, Math.max(1023, 2 ** Math.ceil(Math.log2(uext * 400)) - 1)) : 8191);
        // curvature and, for relief models, edge distances
        let an = null;
        if (s.layer === 'solid' && !m.lod) {
          let carve = false; for (let i = 0; i < nv; i++) { const L = LIB[IDS[B[i * STRIDE + 12]]]; if (L && L.d >= 0.015) { carve = true; break; } }
          if (carve) { const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = B[i * STRIDE + k]; N[i * 3 + k] = B[i * STRIDE + 3 + k]; } an = analyse(P, N, I, { floorY: m.meta.held ? undefined : -part.pivot[1], maxTris: 120000 }); }
        }
        const out = new ArrayBuffer(nv * 24), u16 = new Uint16Array(out), u8 = new Uint8Array(out), i8 = new Int8Array(out);
        for (let i = 0; i < nv; i++) {
          const o = i * STRIDE, b = i * 24, h = i * 12;
          for (let k = 0; k < 3; k++) u16[h + k] = Math.round((B[o + k] - lo[k]) / ps);
          u8[b + 6] = Math.round(Math.min(1, B[o + 16]) * 255); u8[b + 7] = Math.round(Math.min(1, Math.max(0, B[o + 17])) * 63) * 4;
          for (let k = 0; k < 3; k++) i8[b + 8 + k] = Math.round(B[o + 3 + k] * 63) * 2;
          const cv = an ? an.s[i * 4] : 0; u8[b + 11] = Math.min(252, Math.round(Math.sqrt(cv) * 10) * 4);
          u16[h + 6] = Math.round((B[o + 6] - lo[3]) / us); u16[h + 7] = Math.round((B[o + 7] - lo[4]) / us);
          for (let k = 0; k < 8; k++) u8[b + 16 + k] = Math.round(B[o + 8 + k]);
          if (s.layer === 'solid') used.add(B[o + 12]);
        }
        const bv = view(u8, nv, 24, 'ATTRIBUTES');
        const attributes = { POSITION: acc(bv, 0, 5123, 'VEC3', nv, { min: [0, 0, 0], max: [0, 1, 2].map(k => Math.round((hi[k] - lo[k]) / ps)) }), _WA: acc(bv, 6, 5121, 'VEC2', nv, { normalized: true }), NORMAL: acc(bv, 8, 5120, 'VEC3', nv, { normalized: true }), _CV: acc(bv, 11, 5121, 'SCALAR', nv), TEXCOORD_0: acc(bv, 12, 5123, 'VEC2', nv), _C: acc(bv, 16, 5121, 'VEC4', nv, { normalized: true }), _M: acc(bv, 20, 5121, 'VEC4', nv, { normalized: true }) };
        if (an && m.meta.relief) {
          // edge distances in 1/256 m, only where the material carves
          const E = new Uint16Array(nv * 4); let any = false;
          for (let i = 0; i < nv; i++) { const L = LIB[IDS[B[i * STRIDE + 12]]]; const ok = L && carves(L) && an.s[i * 4 + 3] === 1; for (let k = 0; k < 4; k++) E[i * 4 + k] = ok ? Math.min(65535, Math.max(0, Math.round(an.e[i * 4 + k] * 256))) : 65535; if (ok) { any = true; } }
          if (any) attributes._E = acc(view(new Uint8Array(E.buffer), nv, 8, 'ATTRIBUTES'), 0, 5123, 'VEC4', nv);
        }
        const idx = nv < 65536 ? Uint16Array.from(I) : I;
        const ia = acc(view(new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength), I.length, idx.BYTES_PER_ELEMENT, 'TRIANGLES'), 0, nv < 65536 ? 5123 : 5125, 'SCALAR', I.length);
        prims.push({ attributes, indices: ia, extras: { layer: s.layer, q: [lo[0], lo[1], lo[2], ps, lo[3], lo[4], us].map(v => +v.toPrecision(7)) } });
        tris += I.length / 3;
      }
      if (!prims.length && pi === 0) return;
      const { name, pivot, ...anim } = part;
      const node = { name, translation: pivot, extras: anim };
      if (prims.length) { G.meshes.push({ name: `${root.name}.${name}`, primitives: prims }); node.mesh = G.meshes.length - 1; }
      G.nodes.push(node); root.children.push(G.nodes.length - 1);
    });
    G.nodes.push(root); G.scenes[0].nodes.push(G.nodes.length - 1);
    const [kind, variant] = m.name.split('.');
    const e = (manifest[kind] ||= { g: gname, v: [], m: [], t: 0 });
    if (!m.lod) { e.v.push([m.meta.vi || 0, variant || '']); e.t = Math.max(e.t, tris); if (m.meta.r) e.r = m.meta.r; }
    for (const u of used) if (!e.m.includes(u)) e.m.push(u);
  }
  G.buffers = [{ byteLength: len }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  let js = Buffer.from(JSON.stringify(G)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const bin = Buffer.concat([...chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.length)), Buffer.alloc((4 - (len % 4)) % 4)]);
  const head = Buffer.alloc(12), c1 = Buffer.alloc(8), c2 = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8);
  c1.writeUInt32LE(js.length, 0); c1.writeUInt32LE(0x4e4f534a, 4); c2.writeUInt32LE(bin.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  writeFileSync(join(DST, gname + '.glb'), Buffer.concat([head, c1, js, c2, bin]));
  total += bin.length; console.log(`${gname}.glb  ${list.length} models  ${(bin.length / 1024).toFixed(0)} KB`);
}
const lines = Object.keys(manifest).sort().map(k => { const e = manifest[k]; e.v = e.v.sort((a, b) => a[0] - b[0]).map(v => v[1]); e.m.sort((a, b) => a - b); return `  ${JSON.stringify(k)}: ${JSON.stringify(e)},`; });
writeFileSync(join(GAME, 'world/manifest.js'), `// Generated by tests/shrek-the-third/world/pack.mjs. g bundle, v variants, m material indices, t triangles.\nexport const MANIFEST = {\n${lines.join('\n')}\n};\n`);
console.log(`total ${(total / 1048576).toFixed(2)} MB`);
