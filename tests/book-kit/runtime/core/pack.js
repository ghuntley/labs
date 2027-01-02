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
