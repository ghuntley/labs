// Reads the compressed containers written by tests/shrek-2/folk/crowd/pack.mjs.
import { MeshoptDecoder } from '../../vendor/addons/libs/meshopt_decoder.module.js';

const TA = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
export async function readCrowd(buf) {
  await MeshoptDecoder.ready;
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x53324352) throw new Error('not a crowd pack');
  const jl = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), bin = new Uint8Array(buf, 8 + jl);
  const data = {};
  for (const k in meta.blobs) {
    const b = meta.blobs[k], out = new Uint8Array(b.count * b.stride);
    if (b.count) MeshoptDecoder.decodeGltfBuffer(out, b.count, b.stride, bin.subarray(b.o, b.o + b.n), b.mode);
    data[k] = new TA[b.t](out.buffer);
  }
  return { ...meta, data };
}
