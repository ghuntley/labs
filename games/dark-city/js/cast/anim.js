// Clip lookup, sampling and blending. A pose buffer holds one local quaternion per track.
export class Anims {
  constructor(kit) {
    Object.assign(this, kit.anim); this.B = kit.B;
    const mask = (names) => { const m = new Float32Array(this.nt); for (const n of names) m[this.B[n]] = 1; return m; };
    const arm = (s) => ['shoulder', 'upperArm', 'foreArm', 'hand'].map((b) => b + s);
    const upper = mask(['spine', 'chest', 'upperChest', 'neck', 'head', ...arm('L'), ...arm('R')]); upper[this.B.spine] = 0.6;
    this.masks = { upper, head: mask(['neck', 'head']), arms: mask([...arm('L'), ...arm('R')]), armR: mask(arm('R')), armL: mask(arm('L')), full: null };
    this.memo = new Map();
  }
  // Finds the clip for a pose, act or gait. Returns null when unknown.
  find(name, sex = 'm', kind = 'pose') {
    if (!name) return null;
    const key = sex + kind + name; if (this.memo.has(key)) return this.memo.get(key);
    const C = this.clips, n = kind === 'pose' && this.alias[name] ? this.alias[name] : name, o = sex === 'f' ? 'm' : 'f';
    const c = C[`${sex}_${n}`] || C[n] || C[`${o}_${n}`] || null;
    this.memo.set(key, c); return c;
  }
  buffer() { const p = new Float32Array(this.nt * 4 + 5); for (let i = 0; i < this.nt; i++) p[i * 4 + 3] = 1; p[this.nt * 4 + 1] = 1; p[this.nt * 4 + 3] = p[this.nt * 4 + 4] = 0.25; return p; }

  // Blends clip c at time t into out with weight w (1 replaces).
  sample(c, t, out, w = 1, mask = null) {
    let f = t * c.fps, i0, i1;
    if (c.loop) { f = ((f % c.n) + c.n) % c.n; i0 = Math.floor(f); i1 = (i0 + 1) % c.n; }
    else { f = Math.min(Math.max(f, 0), c.n - 1); i0 = Math.floor(f); i1 = Math.min(i0 + 1, c.n - 1); }
    const u = f - i0, R = this.rot, nt = this.nt, A = (c.s + i0) * nt * 4, B = (c.s + i1) * nt * 4;
    for (let b = 0; b < nt; b++) {
      const k = b * 4, ww = mask ? w * mask[b] : w; if (ww <= 0) continue;
      const a = A + k, o = B + k;
      let x = R[a], y = R[a + 1], z = R[a + 2], q = R[a + 3];
      const s = x * R[o] + y * R[o + 1] + z * R[o + 2] + q * R[o + 3] < 0 ? -u : u, r = 1 - u;
      x = x * r + R[o] * s; y = y * r + R[o + 1] * s; z = z * r + R[o + 2] * s; q = q * r + R[o + 3] * s;
      if (ww < 1) {
        const g = (x * out[k] + y * out[k + 1] + z * out[k + 2] + q * out[k + 3] < 0 ? -ww : ww), h = 1 - ww;
        x = out[k] * h + x * g; y = out[k + 1] * h + y * g; z = out[k + 2] * h + z * g; q = out[k + 3] * h + q * g;
      }
      const l = 1 / (Math.sqrt(x * x + y * y + z * z + q * q) || 1);
      out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = q * l;
    }
    const e = nt * 4, ra = (c.s + i0) * 3, rb = (c.s + i1) * 3, ga = (c.s + i0) * 2, gb = (c.s + i1) * 2;
    if (!mask) for (let i = 0; i < 3; i++) { const v = this.root[ra + i] + (this.root[rb + i] - this.root[ra + i]) * u; out[e + i] += (v - out[e + i]) * w; }
    for (let i = 0; i < 2; i++) {
      const g = mask ? w * mask[this.B[i ? 'handR' : 'handL']] : w, v = this.grip[ga + i] + (this.grip[gb + i] - this.grip[ga + i]) * u;
      out[e + 3 + i] += (v - out[e + 3 + i]) * g;
    }
    return out;
  }
}

// out = mix(a, out, w): pulls `out` back toward a.
export function blendFrom(a, out, w, nt) {
  for (let k = 0; k < nt * 4; k += 4) {
    const g = a[k] * out[k] + a[k + 1] * out[k + 1] + a[k + 2] * out[k + 2] + a[k + 3] * out[k + 3] < 0 ? -w : w, h = 1 - w;
    const x = a[k] * h + out[k] * g, y = a[k + 1] * h + out[k + 1] * g, z = a[k + 2] * h + out[k + 2] * g, q = a[k + 3] * h + out[k + 3] * g;
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + q * q) || 1);
    out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = q * l;
  }
  for (let i = nt * 4; i < nt * 4 + 5; i++) out[i] = a[i] + (out[i] - a[i]) * w;
}
