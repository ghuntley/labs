// Single eyelashes for close-ups on desktop, grown over the strips the lash cards lie on so that they follow the lids.
import * as THREE from '../../gfx/three.js';
import { FIBRE_W } from './fibres.js';

const SEG = 6;

export class Lashes {
  constructor(K, rand, k = 1, scale = 1) {
    const L = K.lash, off = K.face.nskin + K.face.nmouth, n = K.face.nlash;
    // strips are stored as three rows (root, middle, tip) of equal length
    const strips = [];
    for (let i = 0; i < n;) {
      let j = i; while (j < n && L.uv[j * 2 + 1] === L.uv[i * 2 + 1] && L.kind[j] === L.kind[i]) j++;
      const c = j - i; strips.push({ o: off + i, c, low: L.kind[i] > 0.5 }); i += c * 3;
    }
    const S = [];
    for (const s of strips) {
      const count = Math.round((s.low ? 30 : 110) * k);
      let lean = 0;
      for (let i = 0; i < count; i++) {
        if (i % 4 === 0) lean = (rand() - 0.5) * 0.05;
        const u = (i + rand()) / count, edge = Math.min(1, u * 6, (1 - u) * 8);
        S.push({ s, u, len: (0.6 + 0.45 * rand()) * (0.5 + 0.5 * edge), lean: lean + (rand() - 0.5) * 0.03, lift: (rand() - 0.5) * 0.0012 * scale, w: (s.low ? 0.00009 : 0.00013) * (0.7 + 0.6 * rand()) * scale, r: rand() });
      }
    }
    this.S = S;
    const nv = S.length * SEG * 2, g = this.geo = new THREE.BufferGeometry();
    this.P = new Float32Array(nv * 3); this.T = new Float32Array(nv * 3);
    const N = new Float32Array(nv * 3), hr = new Uint8Array(nv * 4), h2 = new Uint8Array(nv * 4), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), I = [];
    S.forEach((l, i) => {
      for (let j = 0; j < SEG; j++) {
        const t = j / (SEG - 1);
        for (let e = 0; e < 2; e++) {
          const v = (i * SEG + j) * 2 + e;
          N[v * 3 + 1] = 0.3; N[v * 3 + 2] = 0.95; J[v * 4] = K.bi.head; W[v * 4] = 255;
          hr.set([150, l.r * 255, 0, (l.s.low ? 90 : 255) * (1 - 0.5 * t * t)], v * 4);
          h2.set([t * 255, e * 255, Math.max(1, Math.round(l.w * (1 - 0.75 * t) / FIBRE_W)), 128], v * 4);
        }
        if (j < SEG - 1) { const v = (i * SEG + j) * 2; I.push(v, v + 1, v + 3, v, v + 3, v + 2); }
      }
    });
    const A = (a, c, nrm = false) => new THREE.BufferAttribute(a, c, nrm);
    g.setAttribute('position', A(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aTan', A(this.T, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', A(N, 3)); g.setAttribute('aHair', A(hr, 4, true)); g.setAttribute('aHair2', A(h2, 4, true));
    g.setAttribute('skinIndex', A(J, 4)); g.setAttribute('skinWeight', A(W, 4, true)); g.setIndex(I);
  }
  update(F) {
    const P = this.P, T = this.T, q = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const row = (s, r, u, o) => {
      const x = Math.min(Math.max(u, 0), 1) * (s.c - 1), i = Math.min(s.c - 2, Math.floor(x)), f = x - i, a = (s.o + r * s.c + i) * 3;
      for (let c = 0; c < 3; c++) q[o + c] = F[a + c] + (F[a + 3 + c] - F[a + c]) * f;
    };
    for (let i = 0; i < this.S.length; i++) {
      const l = this.S[i];
      row(l.s, 0, l.u, 0); row(l.s, 1, l.u + l.lean * 0.4, 3); row(l.s, 2, l.u + l.lean, 6);
      // a quadratic through root and tip, bent by the middle
      for (let j = 0; j < SEG; j++) {
        const t = (j / (SEG - 1)) * l.len, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t, v = (i * SEG + j) * 6;
        for (let d = 0; d < 3; d++) {
          const m = 2 * q[3 + d] - 0.5 * (q[d] + q[6 + d]) + (d === 1 ? l.lift : 0);
          const p = a * q[d] + b * m + c * q[6 + d]; P[v + d] = P[v + 3 + d] = p;
          T[v + d] = (1 - t) * (m - q[d]) + t * (q[6 + d] - m);
        }
        const n = Math.hypot(T[v], T[v + 1], T[v + 2]) || 1;
        for (let d = 0; d < 3; d++) T[v + 3 + d] = T[v + d] = T[v + d] / n;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aTan.needsUpdate = true;
  }
}
