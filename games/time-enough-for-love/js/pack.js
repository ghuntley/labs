// Decoder for the compressed containers written by tests/time-enough-for-love/art/pack.py.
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
// A few vertices come without a normal, which would poison the lighting. Give them the
// normal of the faces around them, or point them straight out from the body's axis.
export function mendNormals(n, pos, idx) {
  const lost = new Map();
  for (let i = 0; i < n.length; i += 3) if (Math.hypot(n[i], n[i + 1], n[i + 2]) < 60) lost.set(i / 3, [0, 0, 0]);
  if (!lost.size) return n;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    if (!lost.has(a / 3) && !lost.has(b / 3) && !lost.has(c / 3)) continue;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const k of [a, b, c]) { const s = lost.get(k / 3); if (s) for (let j = 0; j < 3; j++) s[j] += f[j]; }
  }
  for (const [i, s] of lost) {
    let l = Math.hypot(...s);
    if (l < 1e-9) { s[0] = pos[i * 3]; s[1] = 0.1; s[2] = pos[i * 3 + 2]; l = Math.hypot(...s); }
    for (let j = 0; j < 3; j++) n[i * 3 + j] = Math.round(s[j] / l * 127);
  }
  return n;
}
