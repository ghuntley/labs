// Generated solids with the edge distances the surface shader expects.
import * as THREE from './three.js';
import { edgeField, FAR, CURVED } from './edges.js';

export function withEdges(g, mode) {
  if (g.attributes.edge) return g;
  const n = g.attributes.position.count;
  let e;
  if (mode === 'curved' || mode === 'none' || !g.index) e = new Float32Array(n * 4).fill(mode === 'curved' ? CURVED : FAR);
  else e = edgeField(g.attributes.position.array, g.attributes.normal.array, g.index.array);
  g.setAttribute('edge', new THREE.BufferAttribute(e, 4));
  return g;
}

// Collects quads into one indexed geometry.
export class Mesher {
  constructor() { this.P = []; this.N = []; this.T = []; this.E = []; this.I = []; }
  v(p, n, t, e) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.T.push(t[0], t[1]); this.E.push(e[0], e[1], e[2], e[3]); return this.P.length / 3 - 1; }
  // A grid of (nu+1) x (nv+1) vertices from f(i, j) -> [p, n, t, e], wound to face along its normals.
  grid(nu, nv, f) {
    const o = this.P.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...f(i, j));
    const P = this.P, N = this.N, a = o * 3, b = (o + 1) * 3, c = (o + nu + 1) * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const flip = (uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2] < 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = o + j * (nu + 1) + i, l = k + nu + 1;
      if (flip) this.I.push(k, l, k + 1, k + 1, l, l + 1); else this.I.push(k, k + 1, l, k + 1, l + 1, l);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(this.E, 4));
    g.setIndex(this.I); return g;
  }
}

const NONE = [FAR, FAR, FAR, FAR];
// Each face: normal axis, sign, and the two in-plane axes chosen so that textures are never mirrored.
const FACES = [[0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1], [2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1]];

/**
 * A box centred on the origin. `bevel` rounds its edges in geometry; without one the edges stay
 * sharp and are described to the shader instead. `open` lists faces to leave out, e.g. 'y-'.
 * `rows` adds cuts along y so that shading can vary up a wall.
 */
export function box(w, h, d, { tile = 3, off = [0, 0, 0], bevel = 0, rows = 1, skip = [], edges = true, inside = false } = {}) {
  const H = [w / 2, h / 2, d / 2], M = new Mesher(), b = Math.min(bevel, Math.min(w, h, d) * 0.3);
  const cuts = (half, n) => { const c = []; for (let i = 0; i <= n; i++) c.push(-half + b + (2 * (half - b)) * i / n); return b > 0 ? [-half, ...c, half] : c; };
  for (const [ax, s, ua, us, va, vs] of FACES) {
    if (skip.includes('xyz'[ax] + (s > 0 ? '+' : '-'))) continue;
    const cu = cuts(H[ua], ua === 1 ? rows : 1), cv = cuts(H[va], va === 1 ? rows : 1);
    M.grid(cu.length - 1, cv.length - 1, (i, j) => {
      const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = s * H[ax]; p[ua] = cu[i]; p[va] = cv[j]; n[ax] = s;
      const t = [(p[ua] + off[ua]) * us / tile, (p[va] + off[va]) * vs / tile];
      let e = edges ? [p[ua] + H[ua], H[ua] - p[ua], p[va] + H[va], H[va] - p[va]] : NONE;
      if (b > 0) {
        // pull the outer ring onto a quarter round shared with the neighbouring face
        const q = p.map((c, k) => Math.max(-H[k] + b, Math.min(H[k] - b, c))), o = p.map((c, k) => c - q[k]), l = Math.hypot(...o);
        for (let k = 0; k < 3; k++) { n[k] = o[k] / l; p[k] = q[k] + n[k] * b; }
        e = e.map(x => Math.max(0, x - b) + 0.006); // already round
      }
      if (inside) for (let k = 0; k < 3; k++) n[k] = -n[k];
      return [p, n, t, e];
    });
  }
  return M.build();
}

// A cylinder standing on y = -h/2 with chamfered rims.
export function cylinder(r, r2, h, { n = 32, tile = 3, bevel = 0.01 } = {}) {
  const b = Math.min(bevel, r * 0.2, r2 * 0.2, h / 4), y0 = -h / 2, y1 = h / 2;
  const prof = b > 0.002 ? [[0, y0], [r - b, y0], [r, y0 + b], [r2, y1 - b], [r2 - b, y1], [0, y1]] : [[0, y0], [r, y0], [r, y0], [r2, y1], [r2, y1], [0, y1]];
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), n), uv = g.attributes.uv, p = g.attributes.position, circ = Math.max(1, Math.round(Math.PI * 2 * r / tile));
  for (let i = 0; i < uv.count; i++) { const k = i % prof.length; if (k < 2 || k > 3) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, p.getY(i) / tile); }
  return withEdges(g, 'curved');
}
