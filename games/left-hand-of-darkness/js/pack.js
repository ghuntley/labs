// Decoder for the compressed containers written by tests/left-hand-of-darkness/art/pack.py.
export async function inflate(buf) {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export function decode(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n)));
  const base = 8 + n;
  const view = (T, [o, len]) => new T(bytes.slice(base + o, base + o + len).buffer);
  return {
    meta,
    i16: r => view(Int16Array, r), u16: r => view(Uint16Array, r), u32: r => view(Uint32Array, r),
    i8: r => view(Int8Array, r), u8: r => view(Uint8Array, r), f32: r => view(Float32Array, r),
    // anim.bin counts elements rather than bytes
    i16n: ([o, c]) => view(Int16Array, [o, c * 2]),
  };
}
// Undo per-channel delta coding stored channel-major.
export function undelta(a, ch, T = Int16Array) {
  const n = a.length / ch, out = new T(a.length);
  for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) << 16 >> 16; out[i * ch + c] = v; } }
  return out;
}
export function interleave(a, ch) {
  const n = a.length / ch, out = new a.constructor(a.length);
  for (let c = 0; c < ch; c++) for (let i = 0; i < n; i++) out[i * ch + c] = a[c * n + i];
  return out;
}
