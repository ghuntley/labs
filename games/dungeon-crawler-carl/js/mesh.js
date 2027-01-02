// Decoder for the baked model packs written by tests/dungeon-crawler-carl/art/sculpt.py.
/** Decode one model pack into typed arrays. */
export function decodeMesh(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const bytes = new Uint8Array(buf, 4 + len), nv = head.nv, ni = head.ni;
  const u16 = (k, n, c, acc) => {
    const o = head.off[k][0], out = new Int32Array(n * c);
    for (let j = 0; j < c; j++) {
      let run = 0;
      for (let i = 0; i < n; i++) {
        const v = bytes[o + j * n + i] | (bytes[o + (c + j) * n + i] << 8);
        run = acc ? (run + v) & 0xffff : v;
        out[i * c + j] = run;
      }
    }
    return out;
  };
  const u8 = (k, T) => {
    // skeletons with fewer than four bones store fewer influences
    const [o, size] = head.off[k], c = Math.min(4, size / nv), out = new T(nv * 4), src = new T(buf, 4 + len + o, nv * c);
    for (let j = 0; j < c; j++) for (let i = 0; i < nv; i++) out[i * 4 + j] = src[j * nv + i];
    return out;
  };
  const code = u16('idx', ni, 1, false), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  for (let i = 0, hw = 0; i < ni; i++) { const v = hw - code[i]; index[i] = v; if (v >= hw) hw = v + 1; }
  const q = u16('pos', nv, 3, true), t = u16('uv', nv, 2, true), n = u8('nrm', Int8Array);
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), mask = new Float32Array(nv), uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    for (let c = 0; c < 3; c++) {
      pos[i * 3 + c] = head.lo[c] + q[i * 3 + c] / 16383 * (head.hi[c] - head.lo[c]);
      nrm[i * 3 + c] = n[i * 4 + c] / 127;
    }
    mask[i] = n[i * 4 + 3] / 127;
    uv[i * 2] = t[i * 2] / 16383; uv[i * 2 + 1] = t[i * 2 + 1] / 16383;
  }
  fillNormals(pos, nrm, index);
  const skin = head.off.si ? { si: u8('si', Uint8Array), sw: u8('sw', Uint8Array) } : null;
  return { head, index, pos, nrm, tan: tangents(pos, nrm, uv, index), uv, mask, skin };
}

// Decimation leaves a few folded fins whose face normals cancel to zero. A zero
// normal turns into NaN in the shader, so rebuild those from their own faces.
function fillNormals(p, n, idx) {
  const nv = n.length / 3, bad = new Uint8Array(nv);
  let any = false;
  for (let i = 0; i < nv; i++) if (Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) < 0.5) { bad[i] = 1; any = true; }
  if (!any) return;
  const acc = new Float32Array(nv * 3);
  for (let i = 0; i < idx.length; i += 3) {
    if (!bad[idx[i]] && !bad[idx[i + 1]] && !bad[idx[i + 2]]) continue;
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      if (!bad[o / 3]) continue;
      // keep to one side of a fold so the faces cannot cancel again
      const s = acc[o] * x + acc[o + 1] * y + acc[o + 2] * z < 0 ? -1 : 1;
      acc[o] += x * s; acc[o + 1] += y * s; acc[o + 2] += z * s;
    }
  }
  for (let i = 0; i < nv; i++) {
    if (!bad[i]) continue;
    const o = i * 3, l = Math.hypot(acc[o], acc[o + 1], acc[o + 2]);
    if (l > 0) { n[o] = acc[o] / l; n[o + 1] = acc[o + 1] / l; n[o + 2] = acc[o + 2] / l; }
    else { n[o] = 0; n[o + 1] = 1; n[o + 2] = 0; }
  }
}

// Must match tangents() in tests/dungeon-crawler-carl/art/sculpt.py.
function tangents(p, n, uv, idx) {
  const nv = p.length / 3, T = new Float32Array(nv * 3), B = new Float32Array(nv * 3), out = new Float32Array(nv * 4);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const s1 = uv[b * 2] - uv[a * 2], t1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], t2 = uv[c * 2 + 1] - uv[a * 2 + 1];
    let r = s1 * t2 - s2 * t1; if (Math.abs(r) < 1e-12) r = 1e-12;
    for (let k = 0; k < 3; k++) {
      const e1 = p[b * 3 + k] - p[a * 3 + k], e2 = p[c * 3 + k] - p[a * 3 + k];
      const tt = (e1 * t2 - e2 * t1) / r, bb = (e2 * s1 - e1 * s2) / r;
      T[a * 3 + k] += tt; T[b * 3 + k] += tt; T[c * 3 + k] += tt;
      B[a * 3 + k] += bb; B[b * 3 + k] += bb; B[c * 3 + k] += bb;
    }
  }
  for (let i = 0; i < nv; i++) {
    const o = i * 3, nx = n[o], ny = n[o + 1], nz = n[o + 2];
    let x = T[o], y = T[o + 1], z = T[o + 2];
    const d = nx * x + ny * y + nz * z; x -= nx * d; y -= ny * d; z -= nz * d;
    let l = Math.hypot(x, y, z);
    if (l < 1e-9) { x = ny * 0.1 - nz * 0.9; y = nz * 0.3 - nx * 0.1; z = nx * 0.9 - ny * 0.3; l = Math.hypot(x, y, z) || 1; }
    x /= l; y /= l; z /= l;
    const cx = ny * z - nz * y, cy = nz * x - nx * z, cz = nx * y - ny * x;
    out[i * 4] = x; out[i * 4 + 1] = y; out[i * 4 + 2] = z;
    out[i * 4 + 3] = cx * B[o] + cy * B[o + 1] + cz * B[o + 2] < 0 ? -1 : 1;
  }
  return out;
}
