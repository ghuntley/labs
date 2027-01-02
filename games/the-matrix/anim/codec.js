// Decoder and sampler for the packed clip library (assets/anim/*.mxa).
// Container: deflate( 'MXA1' | u32 json length | json header | binary ).
// Each track is a run of keys at irregular frames, quantised to int16 and delta coded.
import { NB, NCH, Pose } from './skeleton.js';
import { qnorm } from './math.js';

export async function inflate(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8[0] === 0x4d && u8[1] === 0x58) return u8;
  if (typeof DecompressionStream === 'function' && typeof Blob === 'function' && Blob.prototype.stream) {
    try {
      const ds = new DecompressionStream('deflate');
      const out = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
      return new Uint8Array(out);
    } catch { /* fall through to the script decoder */ }
  }
  // Safari before 16.4 has no DecompressionStream
  const { unzlibSync } = await import('../vendor/addons/libs/fflate.module.js');
  return unzlibSync(u8);
}

// Decoded clips, so memory can be handed back between chapters.
export const decoded = new Set();
const _kt = { t: new Int32Array(256), v: new Float32Array(1024) };

export const QS = 1 / 16383;   // rotation quantum
export const PS = 1 / 2000;    // position quantum (0.5 mm)
export const CS = 1 / 255;

export function readPack(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x3141584d) throw new Error('bad animation pack');
  const n = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + n)));
  const bin = u8.subarray(8 + n);
  const clips = {};
  for (const name in head.clips) clips[name] = new Clip(name, head.clips[name], bin);
  return clips;
}

export class Clip {
  constructor(name, m, bin) {
    this.name = name; this.m = m; this.n = m.n; this.dur = m.d; this.loop = !!m.l;
    this.rate = (m.n - 1) / m.d; this.bin = bin; this.q = null; this.p = null; this.c = null;
  }
  decode() {
    if (this.q) return this;
    const n = this.n, m = this.m, dv = new DataView(this.bin.buffer, this.bin.byteOffset, this.bin.byteLength);
    let o = m.o;
    this.q = new Float32Array(n * NB * 4); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * NCH);
    if (_kt.t.length < n) { _kt.t = new Int32Array(n); _kt.v = new Float32Array(n * 4); }
    const kt = _kt.t, kv = _kt.v;
    decoded.add(this);
    const track = (dst, stride, at, dim, scale, rot) => {
      const cnt = dv.getUint16(o, true); o += 2;
      let f = 0;
      for (let k = 0; k < cnt; k++) { if (k) { let s = dv.getUint8(o++); if (s === 255) { s = dv.getUint16(o, true); o += 2; } f += s; } kt[k] = f; }
      for (let d = 0; d < dim; d++) {
        let v = 0;
        for (let k = 0; k < cnt; k++) {
          if (dim === 1) { v = dv.getUint8(o++); }
          else { v += dv.getInt16(o, true); o += 2; }
          kv[k * dim + d] = v * scale;
        }
      }
      if (cnt === 1) { for (let i = 0; i < n; i++) for (let d = 0; d < dim; d++) dst[i * stride + at + d] = kv[d]; return; }
      for (let k = 0; k < cnt - 1; k++) {
        const a = kt[k], b = kt[k + 1], span = b - a;
        for (let i = a; i < b; i++) { const t = (i - a) / span; for (let d = 0; d < dim; d++) dst[i * stride + at + d] = kv[k * dim + d] + (kv[k * dim + dim + d] - kv[k * dim + d]) * t; if (rot) qnorm(dst, i * stride + at); }
      }
      for (let i = kt[cnt - 1]; i < n; i++) for (let d = 0; d < dim; d++) dst[i * stride + at + d] = kv[(cnt - 1) * dim + d];
    };
    track(this.p, 3, 0, 3, PS, false);
    for (let b = 0; b < NB; b++) track(this.q, NB * 4, b * 4, 4, QS, true);
    for (let c = 0; c < NCH; c++) track(this.c, NCH, c, 1, CS, false);
    return this;
  }
  // Bytes held while decoded.
  get bytes() { return this.q ? this.q.byteLength + this.p.byteLength + this.c.byteLength : 0; }
  // Drop the decoded frames; the next sample decodes them again.
  release() { this.q = this.p = this.c = null; decoded.delete(this); }
  // Sample at time t (seconds) into pose. Catmull-Rom keeps slow motion free of kinks.
  sample(t, out, cubic = true) {
    if (!this.q) this.decode();
    this.used = true;
    const n = this.n, last = n - 1;
    let f;
    if (this.loop) { f = (t * this.rate) % last; if (f < 0) f += last; }
    else { f = t * this.rate; if (f < 0) f = 0; else if (f > last) f = last; }
    let i1 = Math.floor(f); if (i1 >= last) i1 = last - 1;
    const u = f - i1, i2 = i1 + 1;
    const Q = this.q, P = this.p, C = this.c, S = NB * 4;
    if (cubic && n > 3) {
      let i0 = i1 - 1, i3 = i2 + 1;
      if (i0 < 0) i0 = this.loop ? last - 1 : 0;
      if (i3 > last) i3 = this.loop ? 1 : last;
      const u2 = u * u, u3 = u2 * u;
      const w0 = -0.5 * u3 + u2 - 0.5 * u, w1 = 1.5 * u3 - 2.5 * u2 + 1, w2 = -1.5 * u3 + 2 * u2 + 0.5 * u, w3 = 0.5 * u3 - 0.5 * u2;
      const oq = out.q, a0 = i0 * S, a1 = i1 * S, a2 = i2 * S, a3 = i3 * S;
      for (let b = 0; b < S; b += 4) {
        const x1 = Q[a1 + b], y1 = Q[a1 + b + 1], z1 = Q[a1 + b + 2], q1 = Q[a1 + b + 3];
        const s0 = (Q[a0 + b] * x1 + Q[a0 + b + 1] * y1 + Q[a0 + b + 2] * z1 + Q[a0 + b + 3] * q1 < 0 ? -w0 : w0);
        const s2 = (Q[a2 + b] * x1 + Q[a2 + b + 1] * y1 + Q[a2 + b + 2] * z1 + Q[a2 + b + 3] * q1 < 0 ? -w2 : w2);
        const s3 = (Q[a3 + b] * x1 + Q[a3 + b + 1] * y1 + Q[a3 + b + 2] * z1 + Q[a3 + b + 3] * q1 < 0 ? -w3 : w3);
        const x = Q[a0 + b] * s0 + x1 * w1 + Q[a2 + b] * s2 + Q[a3 + b] * s3;
        const y = Q[a0 + b + 1] * s0 + y1 * w1 + Q[a2 + b + 1] * s2 + Q[a3 + b + 1] * s3;
        const z = Q[a0 + b + 2] * s0 + z1 * w1 + Q[a2 + b + 2] * s2 + Q[a3 + b + 2] * s3;
        const w = Q[a0 + b + 3] * s0 + q1 * w1 + Q[a2 + b + 3] * s2 + Q[a3 + b + 3] * s3;
        const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
        oq[b] = x * l; oq[b + 1] = y * l; oq[b + 2] = z * l; oq[b + 3] = w * l;
      }
      for (let d = 0; d < 3; d++) out.p[d] = P[i0 * 3 + d] * w0 + P[i1 * 3 + d] * w1 + P[i2 * 3 + d] * w2 + P[i3 * 3 + d] * w3;
    } else {
      const oq = out.q, a1 = i1 * S, a2 = i2 * S;
      for (let b = 0; b < S; b += 4) {
        const x1 = Q[a1 + b], y1 = Q[a1 + b + 1], z1 = Q[a1 + b + 2], q1 = Q[a1 + b + 3];
        const s = Q[a2 + b] * x1 + Q[a2 + b + 1] * y1 + Q[a2 + b + 2] * z1 + Q[a2 + b + 3] * q1 < 0 ? -u : u, r = 1 - u;
        const x = x1 * r + Q[a2 + b] * s, y = y1 * r + Q[a2 + b + 1] * s, z = z1 * r + Q[a2 + b + 2] * s, w = q1 * r + Q[a2 + b + 3] * s;
        const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
        oq[b] = x * l; oq[b + 1] = y * l; oq[b + 2] = z * l; oq[b + 3] = w * l;
      }
      for (let d = 0; d < 3; d++) out.p[d] = P[i1 * 3 + d] + (P[i2 * 3 + d] - P[i1 * 3 + d]) * u;
    }
    for (let d = 0; d < NCH; d++) out.c[d] = C[i1 * NCH + d] + (C[i2 * NCH + d] - C[i1 * NCH + d]) * u;
    return out;
  }
  frame(i, out = new Pose()) {
    if (!this.q) this.decode();
    i = Math.max(0, Math.min(this.n - 1, i));
    out.q.set(this.q.subarray(i * NB * 4, (i + 1) * NB * 4)); out.p.set(this.p.subarray(i * 3, i * 3 + 3)); out.c.set(this.c.subarray(i * NCH, (i + 1) * NCH));
    return out;
  }
}
