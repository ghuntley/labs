// Decoder for the packed meshes written by tests/tomb-of-annihilation/art/pack.py.
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };

export async function inflate(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // a server may already have undone the gzip
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export function decode(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x57495431) throw new Error('Damaged asset');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const v = {};
  for (const [k, [t, off, len]] of Object.entries(head.views)) {
    const a = new TYPES[t](buf, 8 + n + off, len), s = head.scale?.[k];
    v[k] = s ? Float32Array.from(a, x => x * s) : a;
  }
  return { ...head, v };
}
