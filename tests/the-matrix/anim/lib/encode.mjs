// Packs sequences into the .mxa container read by anim/codec.js.
import { deflateSync } from 'node:zlib';
import { NB, NCH } from '../../../../games/the-matrix/anim/skeleton.js';
import { QS, PS, CS } from '../../../../games/the-matrix/anim/codec.js';

class Buf {
  constructor() { this.b = Buffer.alloc(1 << 20); this.o = 0; }
  need(n) { if (this.o + n > this.b.length) { const nb = Buffer.alloc(this.b.length * 2 + n); this.b.copy(nb); this.b = nb; } }
  u8(v) { this.need(1); this.b.writeUInt8(v, this.o++); }
  u16(v) { this.need(2); this.b.writeUInt16LE(v, this.o); this.o += 2; }
  i16(v) { this.need(2); this.b.writeInt16LE(v, this.o); this.o += 2; }
}

// Greedy key reduction: keep the fewest keys whose linear interpolation stays within tol.
function reduce(vals, n, dim, tol) {
  const ok = (a, b) => {
    for (let i = a + 1; i < b; i++) {
      const t = (i - a) / (b - a); let e = 0;
      for (let d = 0; d < dim; d++) { const v = vals[a * dim + d] + (vals[b * dim + d] - vals[a * dim + d]) * t - vals[i * dim + d]; e = Math.max(e, Math.abs(v)); }
      if (e > tol) return false;
    }
    return true;
  };
  let flat = true;
  for (let i = 1; i < n && flat; i++) for (let d = 0; d < dim; d++) if (Math.abs(vals[i * dim + d] - vals[d]) > tol) { flat = false; break; }
  if (flat) return [0];
  const keys = [0]; let a = 0;
  while (a < n - 1) {
    let b = a + 1;
    while (b < n - 1 && b - a < 200 && ok(a, b + 1)) b++;
    keys.push(b); a = b;
  }
  return keys;
}

function writeTrack(buf, vals, n, dim, scale, tol) {
  const keys = reduce(vals, n, dim, tol);
  buf.u16(keys.length);
  for (let k = 1; k < keys.length; k++) { const s = keys[k] - keys[k - 1]; if (s < 255) buf.u8(s); else { buf.u8(255); buf.u16(s); } }
  for (let d = 0; d < dim; d++) {
    let prev = 0;
    for (const k of keys) {
      const v = Math.round(vals[k * dim + d] / scale);
      if (dim === 1) buf.u8(Math.max(0, Math.min(255, v)));
      else { buf.i16(v - prev); prev = v; }
    }
  }
}

export function encode(clips) {
  const buf = new Buf(), head = { clips: {} };
  for (const [name, { seq, info = {}, tol = 0.0012 }] of Object.entries(clips)) {
    const n = seq.n, o = buf.o;
    const P = new Float64Array(n * 3); seq.f.forEach((p, i) => P.set(p.p, i * 3));
    for (const v of P) if (!Number.isFinite(v)) throw new Error(`${name}: bad root`);
    writeTrack(buf, P, n, 3, PS, 0.0015);
    const V = new Float64Array(n * 4);
    for (let b = 0; b < NB; b++) {
      let prev = null;
      for (let i = 0; i < n; i++) {
        const q = Array.from(seq.f[i].q.subarray(b * 4, b * 4 + 4));
        const l = Math.hypot(...q); if (!(l > 0.5)) throw new Error(`${name}: bad rotation on bone ${b} frame ${i}`);
        let s = 1 / l;
        if (prev ? q[0] * prev[0] + q[1] * prev[1] + q[2] * prev[2] + q[3] * prev[3] < 0 : q[3] < 0) s = -s;
        prev = q.map(v => v * s); V.set(prev, i * 4);
      }
      writeTrack(buf, V, n, 4, QS, b < 6 ? tol * 0.6 : tol);
    }
    const C = new Float64Array(n);
    for (let c = 0; c < NCH; c++) { for (let i = 0; i < n; i++) C[i] = Math.max(0, Math.min(1, seq.f[i].c[c])); writeTrack(buf, C, n, 1, CS, 0.02); }
    head.clips[name] = { o, n, d: +seq.dur.toFixed(4), ...(seq.loop ? { l: 1 } : {}), ...info };
  }
  let h = Buffer.from(JSON.stringify(head));
  const pre = Buffer.alloc(8); pre.write('MXA1'); pre.writeUInt32LE(h.length, 4);
  return deflateSync(Buffer.concat([pre, h, buf.b.subarray(0, buf.o)]), { level: 9 });
}
