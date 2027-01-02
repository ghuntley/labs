// What each sculpted creature is covered in. The surfaces themselves are layers of assets/m/coats.webp.
import { clamp, smooth } from '../util.js';

// layer order in the sheet. rough, bump: strength of the normal, depth: metres of relief per metre of tile, fur: sheen
export const COATS = {
  hide: { id: 0, rough: 0.55, bump: 0.8, depth: 0.01, fur: 0 },
  fur: { id: 1, rough: 0.62, bump: 1.1, depth: 0.02, fur: 1 },
  char: { id: 2, rough: 0.8, bump: 1.2, depth: 0.03, fur: 0 },
  stone: { id: 3, rough: 0.85, bump: 1.2, depth: 0.035, fur: 0 },
  horn: { id: 4, rough: 0.38, bump: 0.8, depth: 0.008, fur: 0 },
  shroud: { id: 5, rough: 0.9, bump: 1, depth: 0.02, fur: 0.6 },
  slab: { id: 6, rough: 0.85, bump: 1.1, depth: 0.025, fur: 0 },
  sinew: { id: 7, rough: 0.48, bump: 0.7, depth: 0.01, fur: 0 },
};

const ramp = (a, b, x) => smooth((x - a) / (b - a));
// Where a second coat grows over the first, in bind space. J: joints; ao: baked openness.
const WHERE = {
  none: () => 0,
  // shag over the head, shoulders, back, forearms and legs; bare across chest and belly
  mane: (x, y, z, J) => {
    const hip = J[1], chest = J[10], sh = J[21], ax = Math.abs(x);
    const legs = ramp(hip + 0.05, hip - 0.2, y), top = ramp(chest + 0.02, chest + 0.2, y);
    const back = ramp(0.02, -0.12, z) * ramp(hip - 0.1, hip + 0.2, y), arms = ramp(sh + 0.22, sh + 0.36, ax) * (y > hip + 0.2 ? 1 : 0);
    const snout = ramp(0.24, 0.34, z) * ramp(chest + 0.1, chest + 0.2, y);
    return Math.max(legs, top, back, arms) * (1 - snout);
  },
  // crust over the back and outer limbs, raw in the hollows
  crust: (x, y, z, J, ao, n) => clamp(0.3 + ramp(0.3, 0.85, ao) * 0.55 + ramp(0.1, -0.15, z) * 0.3 + n * 0.5, 0, 1),
  patch: (x, y, z, J, ao, n) => clamp(0.5 + n * 1.6, 0, 1),
  // a pelt along the spine of a four-legged beast
  spine: (x, y, z, J, ao, n) => clamp(ramp(J[1] - 0.12, J[1] + 0.08, y) * 1.1 + n * 0.4 - ramp(J[7], J[10], z) * 0.8, 0, 1),
};

// base, over: coats. where: how the second lies on the first. hard: coat of horns, claws and plates.
// tile: metres per repeat. col, overCol, hardCol: albedo. ember: light in the fissures. wet: damp sheen.
// wear: how much raised edges are rubbed. rough, bump, depth: override the coat's own. mark: 1 tabby stripes, 2 horn paling to the tip, 3 the same with iron shackles and dark hooves below.
export const PELTS = {
  minotaur: { base: 'hide', over: 'fur', where: 'mane', hard: 'horn', tile: 0.5, col: [0.085, 0.05, 0.036], overCol: [0.05, 0.03, 0.02], hardCol: [0.2, 0.17, 0.13], wet: 0.15, wear: 0.4, mark: 3 },
  growl: { base: 'sinew', over: 'char', where: 'crust', hard: 'horn', tile: 0.6, col: [0.04, 0.024, 0.021], overCol: [0.03, 0.028, 0.028], hardCol: [0.13, 0.115, 0.1], ember: 1, wear: 0.5, mark: 2 },
  shade: { base: 'sinew', over: 'shroud', where: 'patch', hard: 'horn', tile: 0.5, col: [0.065, 0.063, 0.073], overCol: [0.042, 0.042, 0.05], hardCol: [0.12, 0.115, 0.11], ember: 0.5, wet: 0.2, wear: 0.3 },
  echo: { base: 'shroud', over: 'shroud', where: 'none', hard: 'horn', tile: 0.6, col: [0.05, 0.065, 0.072], hardCol: [0.14, 0.16, 0.16], ember: 0.4, wear: 0.4 },
  lurker: { base: 'sinew', over: 'hide', where: 'patch', hard: 'horn', tile: 0.45, col: [0.055, 0.042, 0.055], overCol: [0.042, 0.04, 0.05], hardCol: [0.14, 0.13, 0.13], ember: 0.6, wet: 0.4, wear: 0.4, mark: 2 },
  maw: { base: 'hide', over: 'sinew', where: 'patch', hard: 'horn', tile: 0.7, col: [0.05, 0.058, 0.04], overCol: [0.065, 0.04, 0.032], hardCol: [0.2, 0.18, 0.13], ember: 0.4, wet: 0.5, wear: 0.3 },
  keeper: { base: 'stone', over: 'char', where: 'crust', hard: 'slab', tile: 0.8, col: [0.08, 0.076, 0.072], overCol: [0.05, 0.047, 0.045], hardCol: [0.11, 0.105, 0.1], ember: 0.8, wear: 1 },
  colossus: { base: 'slab', over: 'stone', where: 'patch', hard: 'stone', tile: 0.9, col: [0.09, 0.09, 0.098], overCol: [0.07, 0.07, 0.076], hardCol: [0.12, 0.12, 0.128], ember: 0.8, wear: 1 },
  stalker: { base: 'sinew', over: 'fur', where: 'spine', hard: 'horn', tile: 0.35, col: [0.05, 0.042, 0.04], overCol: [0.035, 0.032, 0.032], hardCol: [0.14, 0.125, 0.11], ember: 0.5, wet: 0.25, wear: 0.3 },
  panther: { base: 'fur', over: 'fur', where: 'none', hard: 'horn', tile: 0.22, col: [0.028, 0.028, 0.035], hardCol: [0.3, 0.28, 0.24], wear: 0.1, rough: 0.5 },
  cat: { base: 'fur', over: 'fur', where: 'none', hard: 'horn', tile: 0.16, col: [0.2, 0.11, 0.055], hardCol: [0.3, 0.28, 0.24], wear: 0, mark: 1, bump: 0.45, depth: 0.004 },
};
export const peltOf = name => PELTS[name] || PELTS.shade;

// Six vec4s for the shader.
export function peltUniforms(name, meta) {
  const P = peltOf(name), A = COATS[P.base], B = COATS[P.over], H = COATS[P.hard], J = meta.J;
  const quad = !!meta.quad, sh = quad ? 0 : J[21] + 0.06, shY = quad ? 0 : J[22];
  return new Float32Array([
    A.id, B.id, H.id, 1 / P.tile,
    P.rough ?? A.rough, P.rough ?? B.rough, H.rough, P.bump ?? A.bump,
    ...(P.overCol || P.col), P.ember || 0,
    ...P.hardCol, P.wear || 0,
    A.fur, B.fur, P.wet || 0, P.mark || 0,
    (P.depth ?? A.depth) * P.tile, sh, shY, quad ? J[1] : -J[16],
  ]);
}

// Reads curvature from the mesh and lays out the second coat. Returns a copy of the vertices with
// curvature in the spare byte of the normal and the weight of the second coat in the spare short of the position.
export function dressPelt(name, meta, v, idx) {
  const out = new Uint8Array(v), n = out.length / 24, sc = meta.sc;
  const S = new Int16Array(out.buffer), I = new Int8Array(out.buffer), U = new Uint16Array(out.buffer);
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = S[i * 12 + c] / 32767 * sc; Nn[i * 3 + c] = I[i * 24 + 8 + c] / 127; }
  let K = new Float32Array(n); const W = new Float32Array(n);
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e] * 3, b = idx[t + (e + 1) % 3] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1e-10) continue;
    const k = ((Nn[b] - Nn[a]) * dx + (Nn[b + 1] - Nn[a + 1]) * dy + (Nn[b + 2] - Nn[a + 2]) * dz) / l2;
    K[a / 3] += k; K[b / 3] += k; W[a / 3]++; W[b / 3]++;
  }
  for (let i = 0; i < n; i++) K[i] = W[i] ? K[i] / W[i] : 0;
  for (let pass = 0; pass < 2; pass++) {
    const T = new Float32Array(n);
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; T[a] += K[b]; T[b] += K[a]; }
    for (let i = 0; i < n; i++) T[i] = W[i] ? (K[i] + T[i] / W[i]) * 0.5 : 0;
    K = T;
  }
  // measured against the body's own range, so that a cat and a giant wear alike
  const sorted = K.slice().sort(), at = p => sorted[Math.min(n - 1, (p * n) | 0)], mid = at(0.5), hi = Math.max(at(0.97) - mid, 1e-3), lo = Math.max(mid - at(0.05), 1e-3);
  const where = WHERE[peltOf(name).where];
  for (let i = 0; i < n; i++) {
    const noise = S[i * 12 + 3] / 32767, ao = U[i * 12 + 6] / 65535;
    I[i * 24 + 11] = Math.round(clamp((K[i] - mid) / (K[i] > mid ? hi : lo), -1, 1) * 127);
    S[i * 12 + 3] = Math.round(clamp(where(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], meta.J, ao, noise), 0, 1) * 32767);
  }
  return out;
}
