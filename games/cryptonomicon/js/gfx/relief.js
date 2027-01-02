// Silhouette parallax occlusion mapping.
// Every scanned surface carries a height field carved into a shell beneath its mesh.
// View rays are marched through that shell. A ray that leaves through an open edge of
// a slab, or grazes back out of a curved one, is discarded, so the outline of walls,
// steps and columns follows the relief. The sun is shadowed by the same field.
//
// Geometry side: each vertex knows its distance to up to four open edges of its face
// (`edge`) and the shell it belongs to (`shell`: depth m, curvature 1/m, height above
// ground m, wear). This file has no renderer dependency.

// depth: relief as a fraction of one texture repeat.
// kind: how the surface ages. seam: panel size in metres. sss: light bleeding through.
const K = (kind, depth, o = {}) => ({ kind, depth, wear: 0.6, age: 1, seam: 0, sss: 0, ...o });
export const KINDS = { stone: 0, wood: 1, metal: 2, plaster: 3, cloth: 4, earth: 5, polish: 6, roof: 7 };
export const SURF = {
  brick: K('stone', 0.014), stone: K('stone', 0.014), fort: K('stone', 0.02), cobble: K('stone', 0.016), church: K('stone', 0.01),
  rubble: K('earth', 0.03), rock: K('earth', 0.03), cliff: K('earth', 0.028), mossrock: K('earth', 0.03), coral: K('earth', 0.02),
  pebbles: K('earth', 0.02), gravel: K('earth', 0.014), mud: K('earth', 0.016), dirt: K('earth', 0.012), forest: K('earth', 0.014), grass: K('earth', 0.012),
  sand: K('earth', 0.008, { sss: 0.1 }), snow: K('earth', 0.014, { sss: 0.6 }), burnt: K('earth', 0.014), asphalt: K('earth', 0.004, { age: 0.6 }),
  roof: K('roof', 0.03), slate: K('roof', 0.014), thatch: K('roof', 0.035), bamboo: K('wood', 0.018),
  bark: K('earth', 0.03), palm: K('earth', 0.016),
  iron: K('metal', 0.016), rust: K('metal', 0.006, { seam: 1.6 }), paint: K('metal', 0.003, { seam: 1.4, wear: 1 }),
  planks: K('wood', 0.01), pine: K('wood', 0.008), deck: K('wood', 0.008), floor: K('wood', 0.004, { age: 0.5, wear: 0.4 }),
  parquet: K('wood', 0.003, { age: 0.4 }), panel: K('wood', 0.012, { age: 0.5 }), wood: K('wood', 0.002, { age: 0.5, wear: 0.9 }),
  tiles: K('polish', 0.004, { age: 0.4 }), marble: K('polish', 0.0015, { age: 0.3, sss: 0.25, wear: 0.3 }),
  concrete: K('plaster', 0.004, { seam: 2.4, wear: 0.8 }), plaster: K('plaster', 0.003, { wear: 0.8 }), stucco: K('plaster', 0.007, { wear: 0.9 }),
  cloth: K('cloth', 0.008, { sss: 0.5, wear: 0.2, age: 0.5 }), carpet: K('cloth', 0.005, { wear: 0.2, age: 0.6 }), tatami: K('cloth', 0.004, { wear: 0.2, age: 0.5 }), leather: K('cloth', 0.004, { wear: 0.7, age: 0.5, sss: 0.1 }),
};
// terrain relief is gentler than on walls
export const GROUND_RELIEF = { cobble: 0.4, rubble: 0.6, pebbles: 0.6, fort: 0.5, grass: 0.6, forest: 0.7, gravel: 0.5, dirt: 0.7 };
export function surface(name, o = {}) {
  const s = { ...(SURF[name] || K('stone', 0.008)) };
  if ((o.metal ?? 0) >= 0.3) Object.assign(s, { kind: 'metal', seam: o.metal > 0.8 ? 0 : 1.5, wear: o.metal > 0.8 ? 0.3 : 1, age: o.metal > 0.8 ? 0.2 : 0.7, depth: Math.min(s.depth, 0.004) });
  s.depth = o.relief ?? s.depth * Math.min(1.5, Math.max(0.5, o.bump ?? 1));
  if (o.grime !== undefined) s.age *= Math.min(1.3, 0.35 + o.grime * 3);
  if (o.seam !== undefined) s.seam = o.seam;
  if (o.age !== undefined) s.age = o.age;
  if (o.wear !== undefined) s.wear = o.wear;
  return s;
}

// ------------------------------------------------------------ slabs
export const FAR = 500; // distance given to an edge that is not open
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// An oriented box. e: column-major 4x4 taking a frame centred on the box into the batch.
export function slab(e, w, h, d) {
  const ax = [], half = [w / 2, h / 2, d / 2];
  for (let i = 0; i < 3; i++) { const v = [e[i * 4], e[i * 4 + 1], e[i * 4 + 2]], l = Math.hypot(v[0], v[1], v[2]) || 1; ax.push([v[0] / l, v[1] / l, v[2] / l]); half[i] *= l; }
  const c = [e[12], e[13], e[14]], r = [0, 1, 2].map(k => Math.abs(ax[0][k]) * half[0] + Math.abs(ax[1][k]) * half[1] + Math.abs(ax[2][k]) * half[2]);
  return { c, ax, half, lo: [c[0] - r[0], c[1] - r[1], c[2] - r[2]], hi: [c[0] + r[0], c[1] + r[1], c[2] + r[2]] };
}
export function inside(s, p) {
  const x = p[0], y = p[1], z = p[2];
  if (x < s.lo[0] || x > s.hi[0] || y < s.lo[1] || y > s.hi[1] || z < s.lo[2] || z > s.hi[2]) return false;
  const qx = x - s.c[0], qy = y - s.c[1], qz = z - s.c[2];
  for (let k = 0; k < 3; k++) { const a = s.ax[k]; if (Math.abs(qx * a[0] + qy * a[1] + qz * a[2]) >= s.half[k]) return false; }
  return true;
}
export const at = (s, l) => [0, 1, 2].map(k => s.c[k] + s.ax[0][k] * l[0] + s.ax[1][k] * l[1] + s.ax[2][k] * l[2]);

// Spatial hash over slabs.
export class Grid {
  constructor(list, cell = 4) {
    this.cell = cell; this.map = new Map(); this.big = []; this.list = list;
    for (const s of list) {
      const x0 = Math.floor((s.lo[0] - 0.1) / cell), x1 = Math.floor((s.hi[0] + 0.1) / cell), z0 = Math.floor((s.lo[2] - 0.1) / cell), z1 = Math.floor((s.hi[2] + 0.1) / cell);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64) { this.big.push(s); continue; }
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 4096 + z; let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(s); }
    }
  }
  hit(p, self) {
    const a = this.map.get(Math.floor(p[0] / this.cell) * 4096 + Math.floor(p[2] / this.cell));
    if (a) for (const s of a) if (s !== self && inside(s, p)) return s;
    for (const s of this.big) if (s !== self && inside(s, p)) return s;
    return null;
  }
}

// For each of the six faces (index axis*2 + (sign>0)), whether each of its four sides is
// closed by a neighbour.
// Sides are ordered [-a, +a, -b, +b] with a = axis+1, b = axis+2.
const L3 = [0, 0, 0], P3 = [0, 0, 0];
export const OPEN_FACES = [0, 1, 2].flatMap(f => [-1, 1].map(sg => ({ f, sg, a: (f + 1) % 3, b: (f + 2) % 3, closed: [false, false, false, false] })));
export const SHUT_FACES = OPEN_FACES.map(F => ({ ...F, closed: [true, true, true, true] }));
export function expose(s, grid, { shut, probe = 0.03 } = {}) {
  const faces = [];
  for (let f = 0; f < 3; f++) for (const sg of [-1, 1]) {
    const a = (f + 1) % 3, b = (f + 2) % 3, closed = [false, false, false, false], full = [false, false, false, false];
    const inset = Math.min(0.02, s.half[f] * 0.5);
    for (let i = 0; i < 4; i++) {
      const k = i < 2 ? a : b, o = i < 2 ? b : a, ks = i & 1 ? 1 : -1, n = s.half[o] > 1 ? 5 : 3; let hits = 0;
      for (let t = 0; t < n; t++) {
        L3[o] = (t / (n - 1) * 2 - 1) * 0.92 * s.half[o]; L3[f] = sg * (s.half[f] - inset); L3[k] = ks * (s.half[k] + probe);
        for (let q = 0; q < 3; q++) P3[q] = s.c[q] + s.ax[0][q] * L3[0] + s.ax[1][q] * L3[1] + s.ax[2][q] * L3[2];
        if (grid.hit(P3, s) || shut?.(P3, s)) { closed[i] = true; hits++; }
      }
      full[i] = hits === n;
    }
    faces.push({ f, sg, a, b, closed, full });
  }
  return faces;
}

// Emits a box centred on the origin. half extents in metres; faces from expose().
// out(p, n, edge[4], chamfered) adds a vertex and returns its index; tri(a,b,c).
// o: { seg:[x,y,z], bevel }
export function boxMesh(half, faces, o, out, tri) {
  const c = o.bevel || 0, H = half.slice();
  // grow across closed sides so a chamfer there is buried in the neighbour
  const grow = [[0, 0], [0, 0], [0, 0]];
  const sideClosed = (k, ks) => faces.some(F => F.full && ((F.a === k && F.full[ks > 0 ? 1 : 0]) || (F.b === k && F.full[ks > 0 ? 3 : 2])));
  for (const F of faces) {
    const i = F.sg > 0 ? 1 : 0;
    if (c && sideClosed(F.f, F.sg)) grow[F.f][i] = c;
  }
  const lo = [0, 1, 2].map(k => -H[k] - grow[k][0]), hi = [0, 1, 2].map(k => H[k] + grow[k][1]);
  const seg = o.seg || [1, 1, 1];
  const corner = new Map(); // for chamfer strips
  for (const F of faces) {
    const { f, sg, a, b, closed } = F;
    // keep (a, b, n) right-handed
    const n = [0, 0, 0]; n[f] = sg;
    const A0 = lo[a] + c, A1 = hi[a] - c, B0 = lo[b] + c, B1 = hi[b] - c, na = seg[a], nb = seg[b], idx = [];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const p = [0, 0, 0]; p[f] = sg > 0 ? hi[f] : lo[f]; p[a] = A0 + (A1 - A0) * i / na; p[b] = B0 + (B1 - B0) * j / nb;
      const e = [p[a] - A0 + (closed[0] ? FAR : 0), A1 - p[a] + (closed[1] ? FAR : 0), p[b] - B0 + (closed[2] ? FAR : 0), B1 - p[b] + (closed[3] ? FAR : 0)];
      idx.push(out(p, n, e, false));
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const q = j * (na + 1) + i;
      if (sg > 0) { tri(idx[q], idx[q + 1], idx[q + na + 2]); tri(idx[q], idx[q + na + 2], idx[q + na + 1]); }
      else { tri(idx[q], idx[q + na + 2], idx[q + 1]); tri(idx[q], idx[q + na + 1], idx[q + na + 2]); }
    }
  }
  if (!c) return;
  // chamfer strips and corners, wound to face outward
  const P = (s, f) => [0, 1, 2].map(k => (s[k] > 0 ? hi[k] - (k === f ? 0 : c) : lo[k] + (k === f ? 0 : c)));
  const N = f => s => { const n = [0, 0, 0]; n[f] = s[f]; return n; };
  const E0 = [0, 0, 0, 0];
  const vert = (s, f) => {
    const key = `${s[0]}${s[1]}${s[2]}${f}`;
    if (!corner.has(key)) corner.set(key, out(P(s, f), N(f)(s), E0, true));
    return corner.get(key);
  };
  const face = vs => {
    const [p0, p1, p2] = vs.map(([s, f]) => P(s, f));
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const mid = [0, 1, 2].map(k => (p0[k] + p1[k] + p2[k]) / 3 - (lo[k] + hi[k]) / 2);
    const id = vs.map(([s, f]) => vert(s, f)); if (dot(cr, mid) < 0) id.reverse();
    tri(id[0], id[1], id[2]); if (id.length === 4) tri(id[0], id[2], id[3]);
  };
  for (let k = 0; k < 3; k++) {
    const f = (k + 1) % 3, g = (k + 2) % 3;
    for (const sf of [-1, 1]) for (const sg of [-1, 1]) {
      const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[k] = -1; s1[k] = 1; s0[f] = s1[f] = sf; s0[g] = s1[g] = sg;
      face([[s0, f], [s1, f], [s1, g], [s0, g]]);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; face([[s, 0], [s, 1], [s, 2]]); }
}

// ------------------------------------------------------------ shading
// steps: most samples along a view ray; refine: bisections; shade: samples toward the sun.
export const reliefPars = ({ steps, refine = 3, shade }) => `
#define POM_STEPS ${steps}
#define POM_REFINE ${refine}
#define POM_SHADE ${shade}
float pomJit() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
`;

// Marches view ray R (into the surface) starting at uv0 on a surface with normal N.
// gu, gv: gradients of u and v per metre. D: shell depth in metres. curv: 1/radius.
// H(uv) returns depth below the shell in 0..1.
// With `edges`, E is the distance to four open edges and gE0..gE3 their gradients.
// Leaves pomUv, pomZ (0..1), pomOff (metres travelled along the surface), pomK.
export const reliefMarch = (H, { edges = false, round = '0.0' } = {}) => `
  vec2 pomUv = uv0; float pomZ = 0.0, pomK = 0.0; vec3 pomOff = vec3(0.0);
  float pomC = -dot(R, N);
  if (D > 0.0004 && pomC > 0.015) {
    vec3 T = R + N * pomC; float tl = length(T);
    ${edges ? `vec4 dE = vec4(dot(gE0, T), dot(gE1, T), dot(gE2, T), dot(gE3, T));
    vec4 tE = vec4(dE.x < -1e-4 ? E.x / -dE.x : 1e6, dE.y < -1e-4 ? E.y / -dE.y : 1e6, dE.z < -1e-4 ? E.z / -dE.z : 1e6, dE.w < -1e-4 ? E.w / -dE.w : 1e6);
    float tOut = max(min(min(tE.x, tE.y), min(tE.z, tE.w)), 0.0);
    float eMin = min(min(E.x, E.y), min(E.z, E.w));
    // near an open edge follow the true ray, elsewhere ease off at grazing angles
    float cc = mix(max(pomC, 0.06), max(pomC, 0.14), smoothstep(D * 4.0, D * 16.0, eMin));` : 'float cc = curv > 0.0 ? pomC : max(pomC, 0.14);'}
    ${edges ? 'if (curv > 0.0) cc = pomC;' : ''}
    float bend = curv * tl * tl * 0.5, tmax = D / cc; bool exits = false;
    if (bend > 1e-4) { float disc = cc * cc - 4.0 * bend * D; if (disc < 0.0) { tmax = cc / bend; exits = true; } else tmax = (cc - sqrt(disc)) / (2.0 * bend); }
    tmax = min(tmax, D * 14.0);
    ${edges ? 'if (tOut < tmax) { tmax = tOut; exits = true; }' : ''}
    vec2 duv = vec2(dot(gu, T), dot(gv, T)) * tmax;
    float n = clamp(ceil(mix(float(POM_STEPS), max(3.0, float(POM_STEPS) * 0.35), cc) * pomLod), 3.0, float(POM_STEPS));
    #define POM_Z(s) ((cc * (s) * tmax - bend * (s) * (s) * tmax * tmax) / D)
    ${edges ? `#define POM_H(s) max(${H}(uv0 + duv * (s)), pomRound(E + dE * ((s) * tmax), D, ${round}))` : `#define POM_H(s) ${H}(uv0 + duv * (s))`}
    float prev = 0.0, prevGap = POM_H(0.0), hit = -1.0, gap = prevGap;
    float jit = 0.35 + 0.65 * pomJit();
    if (prevGap <= 0.003) hit = 0.0;
    else for (int i = 0; i < POM_STEPS; i++) {
      float s = float(i) >= n - 1.0 ? 1.0 : (float(i) + jit) / n;
      gap = POM_H(s) - POM_Z(s);
      if (gap <= 0.0) { hit = s; break; }
      prev = s; prevGap = gap;
    }
    if (hit > 0.0) {
      float lo = prev, hi = hit, gl = prevGap, gh = gap;
      for (int i = 0; i < POM_REFINE; i++) {
        float m = 0.5 * (lo + hi), g = POM_H(m) - POM_Z(m);
        if (g <= 0.0) { hi = m; gh = g; } else { lo = m; gl = g; }
      }
      hit = mix(lo, hi, clamp(gl / max(gl - gh, 1e-4), 0.0, 1.0));
    } else if (hit < 0.0) { if (exits) discard; hit = 1.0; }
    pomUv = uv0 + duv * hit; pomZ = clamp(POM_Z(hit), 0.0, 1.0); pomOff = T * (hit * tmax); pomK = 1.0;
    #undef POM_Z
    #undef POM_H
  }
`;
// Worn arrises: the surface falls away toward an open edge.
export const reliefRound = `
float pomRound(vec4 e, float D, float k) {
  float m = min(min(e.x, e.y), min(e.z, e.w)) / max(D * k, 1e-5);
  return m < 1.0 ? (1.0 - sqrt(max(1.0 - (1.0 - m) * (1.0 - m), 0.0))) * 0.7 : 0.0;
}`;

// Soft shadow cast by the relief toward light L.
export const reliefShade = H => `
  float pomLit = 1.0;
#if POM_SHADE > 0
  if (pomK > 0.0 && pomZ > 0.03) {
    float lc = dot(L, N);
    if (lc > 0.03) {
      vec3 Lt = L - N * lc; float reach = min(pomZ * D / max(lc, 0.12), D * 8.0);
      vec2 luv = vec2(dot(gu, Lt), dot(gv, Lt)) * reach; float occ = 0.0, j = pomJit() * 0.7;
      for (int i = 0; i < POM_SHADE; i++) {
        float s = (float(i) + 0.3 + j) / float(POM_SHADE), z = pomZ * (1.0 - s);
        occ = max(occ, (z - ${H}(pomUv + luv * s)) * (1.0 - s * 0.7));
      }
      pomLit = 1.0 - smoothstep(0.02, 0.3, occ) * 0.8;
    }
  }
#endif
`;
