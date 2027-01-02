// Bullion: cast ingots, stacked on pallets and packed in crates.
import { THREE, F, H, fine, iron } from './kit.js';
import { budget } from './budget.js';
import { timber, cratewood } from './machines.js';
import { pic } from './art.js';

export const gold = () => F('gold', { color: 0xffb848, alb: 0.4, metal: 1, grime: 0, macro: 0.12, age: 0, wear: 0.1, rough: 0.9 });

// Collects many ingots into one mesh. Each is a tapered block, l along x.
export class Ingots {
  constructor() { this.p = []; this.c = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); }
  add(x, y, z, ry = 0, rx = 0, rz = 0, s = 1, k = 1) {
    const l = 0.13 * s, w = 0.05 * s, h = 0.045 * s, t = 0.007 * s;
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.one);
    const V = [[-l, 0, -w], [l, 0, -w], [l, 0, w], [-l, 0, w], [-l + t * 1.5, h, -w + t], [l - t * 1.5, h, -w + t], [l - t * 1.5, h, w - t], [-l + t * 1.5, h, w - t]].map(a => this.v.set(...a).applyMatrix4(this.m).toArray());
    for (const [a, b, c, d] of [[4, 7, 6, 5], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]]) { this.p.push(...V[a], ...V[b], ...V[c], ...V[a], ...V[c], ...V[d]); }
    this.c.push(k);
  }
  emit(b, mat = gold()) {
    const n = this.p.length / 3; if (!n) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.computeVertexNormals();
    b.add(g, mat, { relief: 0 });
    const G = b.piece(mat, {}).g, c0 = (G.count - n) * 3;
    for (let i = 0; i < n; i++) { const k = this.c[(i / 30) | 0] * (i % 30 < 6 ? 1 : 0.72); G.c[c0 + i * 3] *= k; G.c[c0 + i * 3 + 1] *= k; G.c[c0 + i * 3 + 2] *= k; }
  }
}
export function pallet(b, w, d, x = 0, z = 0, y = 0) {
  const t = timber(), n = fine() ? 6 : 3;
  for (let i = 0; i < n; i++) b.box(t, w, 0.025, d / n * 0.75, x, y + 0.1, z - d / 2 + (i + 0.5) * d / n, { bevel: 0 });
  for (const s of [-1, 0, 1]) b.box(t, 0.08, 0.1, d, x + s * (w / 2 - 0.05), y, z, { bevel: 0 });
}
// Cross-laid stack. w, d in metres.
export function stack(I, r, x, y, z, w, d, layers, s = 1, ry = 0, ragged = 0) {
  const L = 0.275 * s, Wd = 0.112 * s, h = 0.047 * s, c = Math.cos(ry), sn = Math.sin(ry);
  for (let j = 0; j < layers; j++) {
    const turn = j % 2, A = turn ? d : w, B = turn ? w : d, na = Math.max(1, Math.floor(A / L)), nb = Math.max(1, Math.floor(B / Wd));
    for (let a = 0; a < na; a++) for (let q = 0; q < nb; q++) {
      const edge = a === 0 || q === 0 || a === na - 1 || q === nb - 1;
      if (!edge && j < layers - 1 - (ragged ? 1 : 0)) continue;
      if (ragged && j === layers - 1 && r() < ragged) continue;
      let u = (a - (na - 1) / 2) * L, v = (q - (nb - 1) / 2) * Wd; if (turn) [u, v] = [v, u];
      I.add(x + u * c + v * sn, y + j * h, z - u * sn + v * c, ry + (turn ? H : 0) + r.range(-0.02, 0.02), 0, 0, s, r.range(0.8, 1.05));
    }
  }
}
export const density = n => Math.round(n * budget().dens * (fine() > 1 ? 1 : 0.6));

// Stand-ins for the library models, in their own frames.
export function goldstack(S, b) {
  const I = new Ingots(); stack(I, S.rr, 0, 0, 0, 0.62, 0.62, 7, 1.5, 0, 0.3); I.emit(b);
}
export function goldcrate(S, b) {
  const m = cratewood(), t = timber(), w = 0.5, h = 0.36, d = 0.64;
  b.box(m, w, 0.03, d, 0, 0, 0, { bevel: 0 });
  for (const s of [-1, 1]) { b.box(m, 0.03, h, d, s * (w / 2 - 0.015), 0, 0, { bevel: 0 }); b.box(m, w, h, 0.03, 0, 0, s * (d / 2 - 0.015), { bevel: 0 }); b.box(iron(), w + 0.01, 0.03, d + 0.01, 0, 0.05 + (s + 1) * 0.06, 0, { bevel: 0 }); }
  for (const s of [-1, 1]) b.box(t, 0.05, h, 0.05, s * (w / 2 - 0.02), 0, d / 2 - 0.02, { bevel: 0 });
  pic(b, 'stencil', 0.14, 0.14, 0, 0.21, d / 2 + 0.004, { k: 0.8 });
  const I = new Ingots(); stack(I, S.rr, 0, h - 0.12, 0, 0.42, 0.56, 3, 1, 0, 0.4); I.emit(b);
  b.box(m, w, 0.03, d, w / 2 + 0.12, 0, 0, { rz: 1.2, bevel: 0 });
}
export const HOARD = { goldstack, goldcrate };
