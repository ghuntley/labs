// Writes kit packs from Node (same layout as py/kitpack.py).
import zlib from 'node:zlib';
const T = { Uint8Array: 'u8', Int8Array: 'i8', Uint16Array: 'u16', Int16Array: 'i16', Uint32Array: 'u32', Int32Array: 'i32', Float32Array: 'f32' };
// arrays: { name: TypedArray | [TypedArray, stride] }
export function writePack(meta, arrays = {}) {
  const head = { meta, arrays: {} }, parts = []; let off = 0;
  for (const [k, v] of Object.entries(arrays)) {
    const [a, s] = Array.isArray(v) ? v : [v, 1];
    head.arrays[k] = [T[a.constructor.name], off, a.length, s];
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4;
    parts.push(b, Buffer.alloc(pad)); off += b.length + pad;
  }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]);
  const pre = Buffer.alloc(8); pre.write('BKT1'); pre.writeUInt32LE(h.length, 4);
  return zlib.deflateSync(Buffer.concat([pre, h, ...parts]), { level: 9 });
}
