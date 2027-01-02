// Decoder for the deflated packs written by tests/eisenhorn/art.
export function parsePack(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const ab = u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? u8.buffer : u8.slice().buffer;
  const dv = new DataView(ab);
  if (dv.getUint32(0) !== 0x45495331) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), off = 8 + n;
  const get = (T, [o, len]) => new T(ab, off + o, len);
  return { meta, u8: r => get(Uint8Array, r), i8: r => get(Int8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r) };
}

// Model authored in Blender: positions, normals, colour, [rough, metal, glow, ao], class, optional skin or part.
export function decodeModel(pk, e) {
  const n = e.n, qp = pk.u16(e.p), qn = pk.i8(e.nr), qc = pk.u8(e.c), qa = pk.u8(e.a);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Uint8Array(n * 4), attr = new Uint8Array(n * 4), cls = pk.u8(e.k);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = e.lo[k] + qp[k * n + i] / 65535 * e.ext[k];
      nrm[i * 3 + k] = qn[k * n + i] / 127;
      col[i * 4 + k] = qc[k * n + i];
    }
    col[i * 4 + 3] = cls[i];
    for (let k = 0; k < 4; k++) attr[i * 4 + k] = qa[k * n + i];
  }
  const m = { n, pos, nrm, col, attr, index: e.big ? pk.u32(e.i) : pk.u16(e.i), lo: e.lo, ext: e.ext, marks: e.marks || {} };
  if (e.j) {
    const j = pk.u8(e.j), w = pk.u8(e.w); m.j = new Uint8Array(n * 4); m.w = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { m.j[i * 4 + k] = j[k * n + i]; m.w[i * 4 + k] = w[k * n + i]; }
  }
  if (e.g) m.g = pk.u8(e.g);
  return m;
}

export function decodeBody(pk) {
  const m = pk.meta, n = m.n, raw = pk.u8(m.v), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), j = new Uint8Array(n * 4), w = new Uint8Array(n * 4), jaw = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 24;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / 32767 * m.sc; nrm[i * 3 + k] = dv.getInt8(o + 8 + k) / 127; }
    jaw[i] = raw[o + 11] * 2;
    uv[i * 2] = dv.getUint16(o + 12, true) / 65535; uv[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
    for (let k = 0; k < 4; k++) { j[i * 4 + k] = raw[o + 16 + k]; w[i * 4 + k] = raw[o + 20 + k]; }
  }
  return { n, pos, nrm, uv, j, w, jaw, index: pk.u16(m.i), r: m.r, J: Float32Array.from(m.J), eye: m.eye, female: !!m.f, mean: m.mean, calm: !!m.calm };
}

export function decodeProps(pk) {
  const out = {};
  for (const [k, e] of Object.entries(pk.meta.m)) {
    const n = e.n, qp = pk.u16(e.p), qn = pk.i8(e.nr), qt = pk.u16(e.t);
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) { pos[i * 3 + c] = e.lo[c] + qp[c * n + i] / 65535 * e.ext[c]; nrm[i * 3 + c] = qn[c * n + i] / 127; }
      uv[i * 2] = qt[i] / 65535; uv[i * 2 + 1] = qt[n + i] / 65535;
    }
    out[k] = { n, pos, nrm, uv, index: pk.u16(e.i), lo: e.lo, ext: e.ext, cut: !!e.cut, relief: !!e.relief };
  }
  return out;
}
