// Decoder for the compressed containers written by tests/howling-dark/art/pack.py.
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
// The parts of one model built in Blender.
export function kitParts(pk) {
  const m = pk.meta;
  return m.g.map(g => {
    const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + q[i] / 65535 * m.ext[i % 3];
    return { name: g.m, pos, nrm: Float32Array.from(interleave(pk.i8(g.nr), 3), v => v / 127), uv: Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256),
      col: interleave(pk.u8(g.c), 4), idx: g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array) };
  });
}
