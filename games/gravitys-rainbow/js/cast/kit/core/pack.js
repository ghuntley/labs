// Container shared by every kit asset. Written by py/kitpack.py.
// zlib stream of: 'BKT1', u32 header length, JSON header, payload.
// The header is { meta, arrays: { name: [type, byteOffset, count, stride] } }.
const TYPES = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };

export async function inflate(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(s).arrayBuffer();
}

export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x424b5431) throw new Error('not a kit pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const arrays = {}, stride = {};
  for (const [k, [t, o, c, s]] of Object.entries(head.arrays)) { arrays[k] = new TYPES[t](buf, off + o, c); stride[k] = s; }
  return { meta: head.meta, arrays, stride, buf };
}

export const readPack = async buf => parsePack(await inflate(buf));

// Builds a pack in the browser or in Node. arrays: { name: TypedArray | [TypedArray, stride] }.
export async function writePack(meta, arrays = {}) {
  const names = Object.fromEntries(Object.entries(TYPES).map(([k, T]) => [T.name, k]));
  const table = {}, parts = []; let off = 0;
  for (const [k, v] of Object.entries(arrays)) {
    const [a, s] = Array.isArray(v) ? v : [v, 1];
    table[k] = [names[a.constructor.name], off, a.length, s]; parts.push([off, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)]);
    off += Math.ceil(a.byteLength / 4) * 4;
  }
  let h = JSON.stringify({ meta, arrays: table }); let hb = new TextEncoder().encode(h);
  if (hb.length % 4) { h += ' '.repeat(4 - (hb.length % 4)); hb = new TextEncoder().encode(h); }
  const buf = new Uint8Array(8 + hb.length + off), dv = new DataView(buf.buffer);
  dv.setUint32(0, 0x424b5431); dv.setUint32(4, hb.length, true); buf.set(hb, 8);
  for (const [o, p] of parts) buf.set(p, 8 + hb.length + o);
  return new Response(new Blob([buf]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
}
