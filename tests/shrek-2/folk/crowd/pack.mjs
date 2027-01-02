// Writes the compressed containers read by games/shrek-2/folk/crowd/pack.js.
// node pack.mjs mesh <dir>/manifest.json <out.bin>
// node pack.mjs motion <dir> <out.bin> set...
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { NB, HEAD, STRIDE } from '../../../../games/shrek-2/folk/crowd/rig.js';

const req = createRequire(import.meta.url);
let mo;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/pw/node_modules/meshoptimizer'].filter(Boolean)) { try { mo = await import(pathToFileURL(req.resolve(p)).href); break; } catch {} }
if (!mo) { console.error('npm i --prefix /tmp/pw meshoptimizer'); process.exit(1); }
const E = mo.MeshoptEncoder; await E.ready;

const TA = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
function container() {
  const chunks = [], blobs = {}; let size = 0;
  return {
    blobs,
    add(name, arr, t, c, mode = 'ATTRIBUTES') {
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), stride = c * arr.BYTES_PER_ELEMENT, count = bytes.length / stride;
      const enc = count ? E.encodeGltfBuffer(bytes, count, stride, mode, 0).slice() : new Uint8Array(0);
      blobs[name] = { o: size, n: enc.length, count, stride, t, c, mode };
      chunks.push(Buffer.from(enc)); size += enc.length;
      const pad = (4 - size % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; }
    },
    write(out, meta) {
      let js = Buffer.from(JSON.stringify({ ...meta, blobs })); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 32)]);
      const h = Buffer.alloc(8); h.write('S2CR', 0); h.writeUInt32LE(js.length, 4);
      mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, Buffer.concat([h, js, ...chunks]));
      console.log(out.split('/').pop(), ((size + js.length) / 1024).toFixed(0) + 'K', Object.entries(blobs).map(([k, b]) => `${k}:${(b.n / 1024) | 0}`).join(' '));
    },
  };
}

const [mode, src, out, ...rest] = process.argv.slice(2);
const K = container();
if (mode === 'mesh') {
  const man = JSON.parse(readFileSync(src, 'utf8')), blob = readFileSync(join(dirname(src), 'data.bin'));
  for (const [k, r] of Object.entries(man.arrays)) {
    const T = TA[r.t], a = new T(blob.buffer.slice(blob.byteOffset + r.o, blob.byteOffset + r.o + r.n * r.c * T.BYTES_PER_ELEMENT));
    K.add(k, a, r.t, r.c, r.mode || 'ATTRIBUTES');
  }
  K.write(out, man.meta);
} else {
  // Motion: each clip keeps only the tracks that differ from its base clip (or from rest); still tracks are stored once.
  const Q = 2047, tracks = [], sets = {};
  const quant = v => Math.round(v / 32767 * Q);
  for (const name of rest) {
    const meta = JSON.parse(readFileSync(join(src, name + '.json'), 'utf8')), b = readFileSync(join(src, name + '.bin'));
    const raw = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const get = (clip, i, t) => { const o = (clip.at + i) * STRIDE + t * 4; const v = [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]]; if (t === 0) return v.map(x => Math.round(x / 4)); if (v[3] < 0) for (let k = 0; k < 4; k++) v[k] = -v[k]; return v.map(quant); };
    const same = (a, c, tol) => a.every((x, k) => Math.abs(x - c[k]) <= tol);
    const clips = {};
    for (const [cn, clip] of Object.entries(meta.clips)) {
      const baseName = cn.includes('@') ? cn.split('@')[0] : null, base = baseName && meta.clips[baseName];
      const tr = [];
      for (let t = 0; t <= NB; t++) {
        const F = Array.from({ length: clip.n }, (_, i) => get(clip, i, t));
        if (base && F.every((f, i) => same(f, get(base, i, t), 6))) continue;
        if (!base && t > 0 && F.every(f => same(f, [0, 0, 0, Q], 2))) continue;
        const still = F.every(f => same(f, F[0], 2)), at = tracks.length / 4;
        if (still) tracks.push(...F[0]); else for (const f of F) tracks.push(...f);
        tr.push(t, at, still ? 0 : 1);
      }
      const { at: _, ...c } = clip; clips[cn] = { ...c, ...(base ? { base: baseName } : {}), tr };
    }
    sets[name] = { ...meta, clips };
  }
  K.add('tracks', Int16Array.from(tracks), 'i16', 4);
  K.write(out, { sets });
}
