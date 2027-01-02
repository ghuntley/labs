// Reads model packs written by tests/shrek/nature/kit.py.
export async function inflate(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(s).arrayBuffer();
}

export async function readPack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x4e415431) throw new Error('not a nature pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const body = await inflate(new Uint8Array(buf, 8 + n));
  return { meta, body };
}

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });

// -> { pos, nrm, uv, col (linear), wind (bytes), index }
export function decodePart(body, P) {
  const nv = P.nv, q = new Uint16Array(body, P.p, nv * 3), n8 = new Int8Array(body, P.n, nv * 3), t = new Uint16Array(body, P.uv, nv * 2), c = new Uint8Array(body, P.c, nv * 3);
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) { const k = i % 3; pos[i] = P.lo[k] + q[i] / 65535 * P.ext[k]; nrm[i] = n8[i] / 127; col[i] = LIN[c[i]]; }
  for (let i = 0; i < nv * 2; i++) { const k = i & 1; uv[i] = P.ulo[k] + t[i] / 65535 * P.uext[k]; }
  return { mat: P.m, pos, nrm, uv, col, wind: new Uint8Array(body, P.w, nv * 4), index: nv > 65535 ? new Uint32Array(body, P.i, P.ni) : new Uint16Array(body, P.i, P.ni) };
}
