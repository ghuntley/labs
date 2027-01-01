// Bit packing for the factory layout, so a whole base fits one 3 KiB checkpoint.
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOK = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) LOOK[ALPHA.charCodeAt(i)] = i;

export class Writer {
  constructor() { this.s = ''; this.acc = 0; this.n = 0; }
  put(v, bits) {
    this.acc = ((this.acc << bits) | (v & ((1 << bits) - 1))) >>> 0; this.n += bits;
    while (this.n >= 6) { this.n -= 6; this.s += ALPHA[(this.acc >>> this.n) & 63]; }
    this.acc &= (1 << this.n) - 1;
    return this;
  }
  // Exp-Golomb style: small numbers are short.
  vput(v, k = 3) {
    v += 1 << k;
    let len = 31 - Math.clz32(v);
    for (let i = k; i < len; i++) this.put(0, 1);
    this.put(1, 1);
    while (len > 12) { len -= 12; this.put((v >>> len) & 4095, 12); }
    return this.put(v & ((1 << len) - 1), len);
  }
  done() { return this.n ? this.s + ALPHA[(this.acc << (6 - this.n)) & 63] : this.s; }
}
export class Reader {
  constructor(s) { this.s = s; this.i = 0; this.acc = 0; this.n = 0; this.bad = false; }
  get(bits) {
    while (this.n < bits) {
      const ch = this.i < this.s.length ? this.s.charCodeAt(this.i++) : 999;
      const v = ch < 128 ? LOOK[ch] : -1;
      if (v < 0) { this.bad = true; return 0; }
      this.acc = ((this.acc << 6) | v) & 0xffffff; this.n += 6;
    }
    this.n -= bits;
    return (this.acc >> this.n) & ((1 << bits) - 1);
  }
  vget(k = 3) {
    let len = k;
    while (!this.get(1)) { if (this.bad || ++len > 20) { this.bad = true; return 0; } }
    let v = 1;
    while (len > 12) { len -= 12; v = v * 4096 + this.get(12); }
    return v * (1 << len) + this.get(len) - (1 << k);
  }
  get left() { return (this.s.length - this.i) * 6 + this.n; }
}
export const isCode = (s, max) => typeof s === 'string' && s.length <= max && /^[A-Za-z0-9_-]*$/.test(s);

// layout = { blds: [[cell, k, d, r]], belts: Map(cell -> [d, d2]) }
const N = 64, STEP = [1, N, -1, -N];
const stepOk = (c, d) => { const x = c % N, y = (c / N) | 0; return d === 0 ? x < N - 1 : d === 1 ? y < N - 1 : d === 2 ? x > 0 : y > 0; };

export function packLayout(blds, belts) {
  const w = new Writer();
  const sorted = blds.slice().sort((a, b) => a[0] - b[0]);
  w.vput(sorted.length, 4);
  let prev = 0;
  for (const [c, k, d, r, hasR] of sorted) {
    w.vput(c - prev, 5); prev = c;
    w.put(k, 4).put(d, 2);
    if (hasR) w.put(r + 1, 5);
  }
  // belts as runs following the flow
  const cells = [...belts.keys()].sort((a, b) => a - b);
  const fed = new Set();
  for (const c of cells) { const d = belts.get(c)[0]; if (stepOk(c, d) && belts.has(c + STEP[d])) fed.add(c + STEP[d]); }
  const used = new Set(), runs = [];
  const walk = c0 => {
    const run = { c: c0, d: belts.get(c0)[0], turns: [] };
    used.add(c0);
    let c = c0, d = run.d;
    for (;;) {
      if (!stepOk(c, d)) break;
      const n = c + STEP[d];
      if (!belts.has(n) || used.has(n)) break;
      const nd = belts.get(n)[0], t = (nd - d + 4) % 4;
      if (t === 2) break;
      run.turns.push(t); used.add(n); c = n; d = nd;
    }
    runs.push(run);
  };
  for (const c of cells) if (!fed.has(c) && !used.has(c)) walk(c);
  for (const c of cells) if (!used.has(c)) walk(c);
  runs.sort((a, b) => a.c - b.c);
  w.vput(runs.length, 4);
  prev = 0;
  for (const r of runs) {
    w.vput(r.c - prev, 5); prev = r.c;
    w.put(r.d, 2).vput(r.turns.length, 3);
    for (const t of r.turns) { if (t === 0) w.put(0, 1); else w.put(1, 1).put(t === 1 ? 0 : 1, 1); }
  }
  const cross = cells.filter(c => belts.get(c)[1] >= 0);
  w.vput(cross.length, 3);
  prev = 0;
  for (const c of cross) { w.vput(c - prev, 5); prev = c; w.put(belts.get(c)[1], 2); }
  return w.done();
}

export function unpackLayout(code, { hasR, kinds, maxB, maxL }) {
  const r = new Reader(code), blds = [], belts = new Map();
  const nb = r.vget(4);
  if (r.bad || nb > maxB) return null;
  let c = 0;
  for (let i = 0; i < nb; i++) {
    c += r.vget(5);
    const k = r.get(4), d = r.get(2);
    if (r.bad || c >= N * N || k < 1 || k >= kinds) return null;
    blds.push([c, k, d, hasR(k) ? r.get(5) - 1 : -1]);
  }
  const nr = r.vget(4);
  if (r.bad || nr > maxL) return null;
  c = 0;
  for (let i = 0; i < nr; i++) {
    c += r.vget(5);
    let d = r.get(2), at = c;
    const len = r.vget(3);
    if (r.bad || c >= N * N || belts.has(c) || belts.size + len + 1 > maxL) return null;
    belts.set(at, [d, -1]);
    for (let j = 0; j < len; j++) {
      if (!stepOk(at, d)) return null;
      at += STEP[d];
      if (r.get(1)) d = (d + (r.get(1) ? 3 : 1)) % 4;
      if (r.bad || belts.has(at)) return null;
      belts.set(at, [d, -1]);
    }
  }
  const nx = r.vget(3);
  if (r.bad || nx > maxL) return null;
  c = 0;
  for (let i = 0; i < nx; i++) {
    c += r.vget(5);
    const d2 = r.get(2), b = belts.get(c);
    if (r.bad || !b || b[1] >= 0 || (b[0] + d2) % 2 === 0) return null;
    b[1] = d2;
  }
  return r.bad || r.left >= 6 ? null : { blds, belts };
}
