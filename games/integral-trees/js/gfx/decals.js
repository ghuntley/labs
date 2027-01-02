// Decals: stencils, stains, moss and scorch laid over surfaces. One merged mesh per scene.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './materials.js';

export const DECAL = { hull: 0, name: 1, hazard: 2, warn: 3, arrow: 4, navy: 5, triune: 6, stencil: 7, scorch: 8, moss: 9, lichen: 10, drips: 11, cracks: 12, rust: 13, tally: 14, sap: 15 };
let mat = null;
export async function decalMat() {
  if (mat) return mat;
  const map = await tex('tex/decals.webp', { repeat: false });
  return (mat ||= patch(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'decal'));
}
const cell = (i, u, v) => [((i % 4) + u) / 4, 1 - (Math.floor(i / 4) + 1 - v) / 4];

export class Decals {
  constructor() { this.P = []; this.N = []; this.T = []; this.I = []; }
  /** A grid of points f(u, v) -> [position, normal], so that decals can follow curved bark. */
  grid(kind, f, n = 1) {
    const i = DECAL[kind] ?? kind, o = this.P.length / 3;
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
      const [p, nn] = f(x / n, y / n); this.P.push(...p); this.N.push(...nn); this.T.push(...cell(i, x / n, y / n));
      if (x < n && y < n) { const a = o + y * (n + 1) + x; this.I.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    }
  }
  quad(kind, c, n, up, w, h = w) {
    const N = new THREE.Vector3(...n).normalize(), R = new THREE.Vector3().crossVectors(new THREE.Vector3(...up), N).normalize(), U = new THREE.Vector3().crossVectors(N, R);
    this.grid(kind, (u, v) => [[0, 1, 2].map(k => c[k] + R.getComponent(k) * (u - 0.5) * w + U.getComponent(k) * (v - 0.5) * h + N.getComponent(k) * 0.03), N.toArray()]);
  }
  build() {
    if (!this.I.length || !mat) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2));
    g.setIndex(this.I);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; m.userData.own = true;
    return m;
  }
}

/** Markings carried by a craft. */
export function craftDecals(kind) {
  const d = new Decals();
  if (kind === 'carm') {
    for (const s of [-1, 1]) {
      const n = [s, 0, 0], up = [0, 1, 0];
      d.quad('warn', [s * 3.6, -0.3, -2.8], n, up, 0.8); d.quad('hull', [s * 3.6, 0.75, -2.8], n, up, 1.2);
      d.quad('scorch', [s * 3.67, -0.3, 3.6], n, up, 1.4); d.quad('hazard', [s * 3.6, 0.25, 1.5], n, up, 0.9);
      d.quad(s < 0 ? 'name' : 'hull', [s * 1.1, 2.8, -2.4], [0, 1, 0], [0, 0, -1], 1.8);
    }
  } else if (kind === 'gen') d.quad('warn', [0, -4.6, 4.15], [0, 0, 1], [0, 1, 0], 1.2);
  return d.build();
}
