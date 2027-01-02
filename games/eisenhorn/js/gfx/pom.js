// Silhouette parallax occlusion mapping.
// The view ray is marched through a height field carved below each surface. Where the ray
// leaves through a convex edge of a solid, or grazes out of a curved one, before it meets
// the relief, the fragment is discarded, so outlines follow the stones and furrows.
// A second march toward the key light lets the relief shadow itself.

// Depth of relief in metres for each surface at its natural tile size.
export const RELIEF = {
  ashlar: 0.05, blocks: 0.08, flag: 0.035, tiles: 0.025, marble: 0.008, onyx: 0.012, panel: 0.035, wood: 0.008, parquet: 0.008,
  velvet: 0.004, plate: 0.02, tread: 0.012, rust: 0.012, concrete: 0.015, wallc: 0.015, brick: 0.035, cobble: 0.055, paving: 0.03,
  snow: 0.04, basalt: 0.08, rock: 0.16, ash: 0.06, dirt: 0.06, grass: 0.05, mud: 0.04, sand: 0.03, xeno: 0.06, bark: 0.05,
  rubble: 0.09, corr: 0.04, planks: 0.025, slate: 0.04, plaster: 0.012, linen: 0.004, meadow: 0.04, scree: 0.1, mosaic: 0.012,
  books: 0.07, glass: 0.012, pane: 0.008,
};
// Relief shallower than this never carves an outline.
export const CARVE_MIN = 0.02;

export const reliefDepth = (name, tile, natural) => (RELIEF[name] || 0) * Math.min(2.5, Math.max(0.5, Math.sqrt(tile / (natural || tile))));

// Shared march. The caller defines `float pomH(vec2 uv)`, 1 at the top of the relief and 0 at its floor.
// uPom: x most steps, y reach in metres, z shadow steps, w strength of the self shadow.
export const POM_GLSL = /* glsl */`
uniform vec4 uPom;
// Marches from uv along duv (uv per metre travelled). Depth below the shell after t metres is c*t - q*t*t.
// tEnd bounds the march; open says the ray leaves the solid there. Returns t, or -1 when the ray escapes.
// hit receives the depth reached as a fraction of D.
float pomMarch(vec2 uv, vec2 duv, float c, float q, float D, float tEnd, bool open, float steps, out float hit){
  float dt = tEnd / steps, t0 = 0., g0 = (1. - pomH(uv)) * D, t = 0.;
  hit = 0.;
  if (g0 <= D * .004) return 0.;
  for (int i = 1; i <= 64; i++) {
    if (float(i) > steps) break;
    t = dt * float(i);
    float d = c * t - q * t * t, g = (1. - pomH(uv + duv * t)) * D - d;
    if (g <= 0.) {
      float t1 = t, g1 = g;
      for (int j = 0; j < 3; j++) {
        if (uPom.x < 14.) break;
        float tm = .5 * (t0 + t1), gm = (1. - pomH(uv + duv * tm)) * D - (c * tm - q * tm * tm);
        if (gm > 0.) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; }
      }
      t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0., 1.));
      hit = clamp((c * t - q * t * t) / D, 0., 1.);
      return t;
    }
    t0 = t; g0 = g;
  }
  if (open) return -1.;
  hit = clamp((c * tEnd - q * tEnd * tEnd) / D, 0., 1.);
  return tEnd;
}
// Length of the march through a shell of depth D that bends away with q. open is set when the ray escapes.
float pomSpan(float c, float q, float D, inout bool open){
  if (q < 1e-4) return D / c;
  float disc = c * c - 4. * q * D;
  if (disc <= 0.) { open = true; return c / q; }
  return 2. * D / (c + sqrt(disc));
}
// Soft visibility of the key light from a point hit*D below the shell.
float pomShadow(vec2 uv, vec2 duv, float c, float D, float hit){
  float n = uPom.z; if (n < 1. || hit < .03) return 1.;
  float d0 = hit * D, span = min(d0 / max(c, .12), D * 6.), occ = 0.;
  for (int i = 1; i <= 16; i++) {
    if (float(i) > n) break;
    float f = float(i) / n, t = span * f, d = d0 * (1. - f);
    occ = max(occ, (d - (1. - pomH(uv + duv * t)) * D) / D * (1. - f * .6));
  }
  return 1. - smoothstep(0., .22, occ) * uPom.w;
}
// How many steps a ray deserves: more at grazing angles and when the relief covers many pixels.
float pomSteps(float c, float px){ return floor(clamp(mix(uPom.x, uPom.x * .35, c) , 4., max(4., min(uPom.x, px * 1.5)))); }
`;

// Shape of an arbitrary mesh, per vertex: [curvature, exposure].
// curvature is 1/radius over smooth convex regions, for carving outlines, and 0 elsewhere.
// exposure marks the narrow chamfers and tight ridges along outer corners, where wear gathers.
// Broad faces stay clean: a vertex takes the exposure of the widest face it belongs to.
export function shapeOf(m) {
  if (m.shape) return m.shape;
  const { pos, nrm, index, n } = m, size = Math.max(...m.ext, 1e-3), grid = 2000 / size;
  const key = new Map(), id = new Int32Array(n); let w = 0;
  for (let i = 0; i < n; i++) {
    const k = (Math.round(pos[i * 3] * grid) + 4096) * 67108864 + (Math.round(pos[i * 3 + 1] * grid) + 4096) * 8192 + Math.round(pos[i * 3 + 2] * grid) + 4096;
    let j = key.get(k); if (j === undefined) { j = w++; key.set(k, j); } id[i] = j;
  }
  const sum = new Float32Array(w), cnt = new Float32Array(w), avg = new Float32Array(w * 3), num = new Float32Array(w);
  for (let i = 0; i < n; i++) { const j = id[i]; num[j]++; for (let a = 0; a < 3; a++) avg[j * 3 + a] += nrm[i * 3 + a]; }
  const edge = (i, j) => {
    const a = i * 3, b = j * 3, ex = pos[b] - pos[a], ey = pos[b + 1] - pos[a + 1], ez = pos[b + 2] - pos[a + 2], l2 = ex * ex + ey * ey + ez * ez;
    if (l2 < 1e-12) return;
    const k = ((nrm[b] - nrm[a]) * ex + (nrm[b + 1] - nrm[a + 1]) * ey + (nrm[b + 2] - nrm[a + 2]) * ez) / l2;
    sum[id[i]] += k; cnt[id[i]]++; sum[id[j]] += k; cnt[id[j]]++;
  };

  // facets, their width and the creases between them
  const T = index.length / 3 | 0, fn = new Float32Array(T * 3), wide = new Float32Array(T), crease = new Float32Array(T), beside = new Float32Array(T), open = new Map();
  const len = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let t = 0; t < T; t++) {
    const a = index[t * 3], b = index[t * 3 + 1], c = index[t * 3 + 2];
    edge(a, b); edge(b, c); edge(c, a);
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-14) continue;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
    wide[t] = l / Math.max(len(a, b), len(b, c), len(c, a));
    for (let e = 0; e < 3; e++) {
      const p = index[t * 3 + e], q = index[t * 3 + (e + 1) % 3], o = index[t * 3 + (e + 2) % 3];
      const i0 = Math.min(id[p], id[q]), i1 = Math.max(id[p], id[q]), kk = i0 * 1048576 + i1, prev = open.get(kk);
      if (prev === undefined) { open.set(kk, t); continue; }
      const d = fn[t * 3] * fn[prev * 3] + fn[t * 3 + 1] * fn[prev * 3 + 1] + fn[t * 3 + 2] * fn[prev * 3 + 2];
      if (d > 0.9) continue;
      beside[t] = Math.max(beside[t], wide[prev]); beside[prev] = Math.max(beside[prev], wide[t]);
      // convex when this facet falls away behind its neighbour's plane
      const side = (pos[o * 3] - pos[p * 3]) * fn[prev * 3] + (pos[o * 3 + 1] - pos[p * 3 + 1]) * fn[prev * 3 + 1] + (pos[o * 3 + 2] - pos[p * 3 + 2]) * fn[prev * 3 + 2];
      const k = side < 0 ? 1 : -1;
      crease[t] += k; crease[prev] += k;
    }
  }
  const narrow = Math.min(0.08, Math.max(0.002, size * 0.025)), expo = new Float32Array(n).fill(-1);
  const fall = x => 1 - Math.min(1, Math.max(0, x));
  for (let t = 0; t < T; t++) {
    if (!wide[t]) continue;
    const thin = fall((wide[t] - narrow) / narrow);
    let v = 0;
    // a chamfer is much narrower than the faces it joins
    if (crease[t] > 0) v = thin * (1 - fall((beside[t] / wide[t] - 1.5) / 1.5));
    else if (crease[t] === 0 && thin > 0) {
      // tight convex ridges on smooth forms
      let k = 0; for (let e = 0; e < 3; e++) { const j = id[index[t * 3 + e]]; k += cnt[j] ? sum[j] / cnt[j] : 0; }
      v = thin * Math.min(0.6, Math.max(0, (k / 3) * narrow - 0.3));
    }
    for (let e = 0; e < 3; e++) { const i = index[t * 3 + e]; expo[i] = expo[i] < 0 ? v : Math.min(expo[i], v); }
  }
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const j = id[i], k = cnt[j] ? sum[j] / cnt[j] : 0, spread = Math.max(0, 1 - Math.hypot(avg[j * 3], avg[j * 3 + 1], avg[j * 3 + 2]) / num[j]);
    out[i * 2] = spread < 0.03 ? Math.max(0, k) : 0;
    out[i * 2 + 1] = Math.max(0, expo[i]);
  }
  return (m.shape = out);
}
