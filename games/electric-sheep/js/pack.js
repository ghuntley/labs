// Decoder for the gzipped containers written by tests/electric-sheep/art/pack.py.
const TYPES = { f4: Float32Array, u2: Uint16Array, i2: Int16Array, u1: Uint8Array, i1: Int8Array, u4: Uint32Array };

export async function gunzip(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).arrayBuffer();
}

export function unpack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x45534231) throw new Error('bad pack');
  const n = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const out = { ...meta };
  for (const [k, [off, len, t]] of Object.entries(meta.bufs)) out[k] = new TYPES[t](buf, 8 + n + off, len);
  return out;
}
