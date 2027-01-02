// Vessels and waterfront works, and the deck of the ship the story sails on.
import * as THREE from './three.js';
import { fb, ss, clamp, lerp, col, tint, mixc, curve, sag, rng, template } from './out-kit.js';
import { landMat, upland, crag, sheet } from './out-land.js';
import { clothMat, vary } from './out-mats.js';
import * as P from './out-props.js';
import { sea } from './out-water.js';
import { TAU, polar, ready } from './out-field.js';

const G = (nu, nv, f) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv, i, j)));
const TAR = '#4a3c30', ROPE = '#6e604a', DARK = '#6a5440', MID = '#8e745c', PALE = '#b09a80';

export async function sailMats(O) {
  vary(O, 'hull', 'planks', { side: THREE.DoubleSide, cut: false, base: -6 });
  await clothMat(O, 'sail', { amp: 0.12 });
}
/** Mast timber that thins away when the lens backs into it. */
function sparMat(O) {
  const m = vary(O, 'spar', 'wood', { cut: false }), was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n{ if (vViewPosition.z < 4.5 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(2.0, 4.5, vViewPosition.z)) discard; }'); };
  m.customProgramCacheKey = () => key.call(m) + '|spar';
}

/** A square sail bellied toward -z, hung from a yard at y. */
export function squareSail(g, y, z, w0, w1, h, c, { belly = 1.2, n = 8, ph = 0, band, key = 'sail', x = 0 } = {}) {
  const C = col(c), B = band && col(band);
  const S = G(n, n, (u, v) => { const s = u * 2 - 1, w = lerp(w0, w1, v) / 2, b = Math.sin(u * Math.PI) * Math.max(0, Math.sin(Math.min(1, v * 0.85 + 0.05) * Math.PI)) ** 0.8; return [x + s * w, y - v * h + (1 - s * s) * v * v * h * 0.12, z - b * belly - v * belly * 0.3]; });
  g.grid(key, S, C, { uv: (i, j) => [Math.sin((i / n) * Math.PI) * (j / n) * 0.8, ph], c: (i, j) => (B && Math.abs(i - n / 2) < n * 0.14 ? B : tint(C, (i % 2 ? 0.95 : 1) * (1 - (j / n) * 0.12))), ao: (i, j) => 0.8 + 0.2 * (j / n) });
  return [S[n][0], S[n][n]];
}
/** A three-cornered sail between head, tack and clew. */
export function jib(g, a, b, c, color, { belly = 0.6, n = 5, ph = 0, key = 'sail' } = {}) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), Cv = new THREE.Vector3(...c), N = new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(Cv, A)).normalize();
  const S = G(n, n, (u, v) => { const p = A.clone().lerp(Bv.clone().lerp(Cv, u), v); p.addScaledVector(N, Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9) * belly); return [p.x, p.y, p.z]; });
  g.grid(key, S, color, { uv: (i, j) => [(j / n) * 0.6 * Math.sin((i / n) * Math.PI), ph] });
}
/** A furled sail bundled along a yard. */
function furled(g, y, z, w, c, r = 0.22) {
  g.tube('sail', Array.from({ length: 9 }, (_, i) => [lerp(-w / 2, w / 2, i / 8), y - r * 0.8, z - r * 0.5]), t => r * (0.35 + 0.65 * Math.sin(t * Math.PI)) * (1 + 0.18 * Math.sin(t * 40)), c, 6, { uv: () => [0, 0] });
}
const line = (g, a, b, r = 0.02) => g.rod('plain', a, b, r, TAR, 3);

/** Coil of rope lying flat. */
export function coil(g, x, y, z, r = 0.4) {
  const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 4, q = r * (1 - t * 0.55); pts.push([x + Math.cos(a) * q, y + 0.03 + t * 0.03, z + Math.sin(a) * q]); }
  g.tube('plain', pts, 0.035, ROPE, 4);
}

/** Hull shell: half-breadth and sheer as functions of t (0 stern at +z, 1 bow at -z). */
function hullShell(g, { len, beam, depth, free, sheer = 0.6, n = 14, m = 6, c = MID, stripe, deck = true }) {
  const half = t => beam / 2 * (t < 0.45 ? lerp(0.62, 1, Math.sin((t / 0.45) * 1.5708)) : Math.max(0.01, Math.max(0, Math.cos(((t - 0.45) / 0.55) * 1.5708)) ** 0.8));
  const top = t => free + sheer * (2 * t - 1) ** 2 + sheer * 0.5 * ss(0.3, 0, t);
  const keel = t => -depth * (1 - ss(0.75, 1, t) * 0.9) * (1 - ss(0.15, 0, t) * 0.5);
  const zAt = t => lerp(len / 2, -len / 2, t);
  const sec = (t, v) => { const s = v * 2 - 1, a = Math.abs(s), w = half(t) * (Math.max(0, Math.sin(Math.min(1, a) * 1.5708)) ** 0.6); return [Math.sign(s) * w, lerp(keel(t), top(t), a ** 1.8), zAt(t)]; };
  const C = col(c), S = stripe && col(stripe);
  const rows = G(m * 2, n, (u, v) => sec(v, u));
  g.grid('hull', rows, C, { flip: true, c: (i) => { const a = Math.abs(i / m - 1); return S && a > 0.8 ? S : a < 0.45 ? tint(C, 0.6) : C; }, ao: i => 0.7 + 0.3 * Math.abs(i / m - 1), uv: (i, j) => [j / n * len, i / m * (depth + free)] });
  // transom
  for (let i = 0; i < m * 2; i++) g.tri('hull', [0, top(0), zAt(0)], rows[0][i], rows[0][i + 1], tint(C, 0.85));
  if (deck) g.grid('hull', G(1, n, (u, v) => { const t = lerp(0.01, 0.97, v); return [(u * 2 - 1) * half(t) * 0.97, top(t) - Math.min(0.9, free * 0.5 + 0.1), zAt(t)]; }), tint(C, 1.25));
  for (const s of [0, m * 2]) g.tube('wood', rows.map(r => r[s]), Math.max(0.04, beam * 0.018), DARK, 4);
  return { half, top, zAt };
}

/** A rowing boat, bow toward -z. */
export function skiff(g, { len = 4.6, beam = 1.7, c = MID, stripe, oars = true, lo = false } = {}) {
  const H = hullShell(g, { len, beam, depth: 0.35, free: 0.45, sheer: 0.22, n: lo ? 8 : 12, m: lo ? 3 : 4, c, stripe, deck: false });
  for (const t of [0.25, 0.5, 0.72]) g.box('wood', H.half(t) * 1.85, 0.05, 0.3, 0, 0.28, H.zAt(t), PALE, { bev: 0 });
  g.box('planks', beam * 0.45, 0.04, len * 0.55, 0, -0.12, 0.1, DARK, { bev: 0 });
  if (oars) for (const s of [-1, 1]) { g.rod('wood', [s * 0.3, 0.36, 1.2], [s * 0.2, 0.36, -1.3], 0.025, PALE, 4); g.box('wood', 0.14, 0.02, 0.6, s * 0.2, 0.35, -1.4, PALE, { bev: 0 }); }
}
/** A small fishing boat with one lateen sail. */
export function fisher(g, R, { len = 8, sail = '#b8a888', lo = false } = {}) {
  const H = hullShell(g, { len, beam: len * 0.3, depth: 0.7, free: 0.8, sheer: 0.5, n: lo ? 8 : 12, m: 4, c: R.pick(P.WOOD), stripe: R.pick(['#6a3a30', '#3a5a60', '#8a7040']) });
  const z = H.zAt(0.62), h = len * 0.9;
  g.rod('wood', [0, 0, z], [0, h, z - 0.4], 0.1, DARK, 5, 0.06);
  const a = [0.15, 1.6, H.zAt(0.95)], b = [0.15, h * 1.25, H.zAt(0.15)];
  g.rod('wood', a, b, 0.06, DARK, 4); jib(g, b, a, [0.5, 1.8, H.zAt(0.12)], sail, { belly: 0.7, n: lo ? 3 : 5, ph: R() });
}

/** A merchantman under sail, bow toward -z, waterline at y = 0. About 30 m long. */
export function vessel(g, R, { len = 30, sail = '#c4b8a0', band, flag = '#2c4c9a', furl = false, lo = false, masts = 3 } = {}) {
  const beam = len * 0.27, free = len * 0.1, H = hullShell(g, { len, beam, depth: len * 0.08, free, sheer: len * 0.04, n: lo ? 10 : 18, m: lo ? 4 : 6, c: R.pick(['#7a6048', '#6e5a48', '#80684e']), stripe: R.pick(['#5a3a30', '#34504e', '#7a6440', '#3a3a40']) });
  const dk = t => H.top(t) - 0.9;
  // stern castle and forecastle
  const cz = H.zAt(0.12), cw = H.half(0.12) * 1.9; g.box('hull', cw, free * 0.9, len * 0.2, 0, dk(0.12) - 0.5, cz, MID, { bev: 0 }); g.box('wood', cw + 0.4, 0.25, len * 0.21, 0, dk(0.12) + free * 0.9 - 0.5, cz, DARK, { bev: 0 });
  if (!lo) { for (let i = -1; i <= 1; i++) P.pane(g, i * cw * 0.28, dk(0.12) + free * 0.3, cz + len * 0.1 + 0.03, cw * 0.16, free * 0.3, '#e8a050'); g.box('gold', cw + 0.1, 0.15, 0.1, 0, dk(0.12) + free * 0.7, cz + len * 0.1, '#c8a868', { bev: 0 }); }
  g.box('hull', H.half(0.8) * 1.7, free * 0.6, len * 0.1, 0, dk(0.8) - 0.4, H.zAt(0.8), MID, { bev: 0 });
  const bow = [0, H.top(1) + len * 0.1, H.zAt(1) - len * 0.28]; g.rod('wood', [0, H.top(0.9), H.zAt(0.9)], bow, len * 0.008, DARK, 5, len * 0.004);
  const tops = [];
  for (let i = 0; i < masts; i++) {
    const t = masts === 1 ? 0.5 : lerp(0.3, 0.72, i / (masts - 1)), z = H.zAt(t), y0 = dk(t), h = len * (i === 1 || masts === 1 ? 0.78 : 0.66) * (i === 0 && masts > 2 ? 0.85 : 1), w = beam * (i === 1 ? 1.9 : 1.6);
    g.rod('wood', [0, y0, z], [0, y0 + h, z], len * 0.011, DARK, 6, len * 0.004); tops.push([0, y0 + h * 0.8, z]);
    g.cyl('wood', beam * 0.16, beam * 0.18, 0.3, 0, y0 + h * 0.55, z, DARK, 8);
    const tiers = lo ? 2 : 3;
    for (let k = 0; k < tiers; k++) {
      const f0 = 0.2 + (k / tiers) * 0.75, f1 = 0.2 + ((k + 1) / tiers) * 0.75, ww = w * (1 - k * 0.25), yy = y0 + h * f1;
      g.rod('wood', [-ww * 0.45, yy, z - 0.4], [ww * 0.45, yy, z - 0.4], len * 0.005, DARK, 4);
      if (furl) furled(g, yy, z - 0.4, ww * 0.85, sail, len * 0.012);
      else squareSail(g, yy, z - 0.5, ww * 0.85, ww, h * (f1 - f0) * 0.92, sail, { belly: len * 0.05, n: lo ? 3 : 6, ph: R(), band: k === 0 ? band : null });
    }
    if (!lo) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) line(g, [s * H.half(t), H.top(t), z + k * 0.9], [s * 0.3, y0 + h * 0.55, z], 0.05);
    if (i === Math.min(1, masts - 1)) P.pennant(g, 0, y0 + h + 0.2, z, len * 0.18, len * 0.04, flag, R());
  }
  if (!furl) jib(g, tops[tops.length - 1], bow, [0, H.top(1) + 1.5, H.zAt(1) + 1], sail, { belly: 0.8, n: lo ? 3 : 5, ph: R() });
  if (!lo) { line(g, tops[tops.length - 1], bow, 0.05); for (let i = 1; i < tops.length; i++) line(g, tops[i - 1], tops[i], 0.05); line(g, tops[0], [0, H.top(0) + 2, H.zAt(0)], 0.05); }
}

/** A timber pier running from the origin toward -z, its deck at y. */
export function pier(g, R, { len = 20, w = 3, y = 0.3, drop = 5, lo = false, head = true } = {}) {
  const step = lo ? 0.8 : 0.32;
  for (let z = 0; z < len; z += step) g.box('planks', w + R.range(-0.08, 0.08), 0.08, step - 0.03, R.range(-0.03, 0.03), y - 0.08 + R.range(-0.01, 0.01), -z, tint(R.pick(P.WOOD), R.range(0.85, 1.1)), { bev: 0, skip: 'b' });
  for (const s of [-1, 1]) g.box('wood', 0.2, 0.25, len, s * (w / 2 - 0.3), y - 0.33, -len / 2, DARK, { bev: 0 });
  for (let z = 0.5; z <= len; z += 3) {
    for (const s of [-1, 1]) { const tall = Math.round(z / 3) % 2 ? 0.9 : 0.25; g.cyl('wood', 0.17, 0.14, drop + y + tall, s * (w / 2 + 0.05), -drop, -z, DARK, 7); if (!lo) g.cyl('plain', 0.18, 0.18, 0.8, s * (w / 2 + 0.05), -1.9, -z, '#2e3228', 7, false); }
    g.beam('wood', [-w / 2, y - 1.6, -z], [w / 2, y - 0.4, -z], 0.12, 0.12, DARK);
  }
  if (head) { g.in(-4, 0, -len - 1.5, -Math.PI / 2, g => pier(g, R, { len: 8, w: 3, y, drop, lo, head: false })); g.in(w / 2 - 0.3, y, -len + 1, Math.PI, g => P.lampPost(g, '#ffb060', 2.8)); }
}
/** Rack of drying nets. */
export function nets(g, R, len = 4) {
  for (const s of [-1, 1]) { g.beam('wood', [s * len / 2, -0.2, -0.6], [s * len / 2, 2.3, 0.1], 0.09, 0.09, DARK); g.beam('wood', [s * len / 2, -0.2, 0.6], [s * len / 2, 2.3, -0.1], 0.09, 0.09, DARK); }
  g.rod('wood', [-len / 2 - 0.3, 2.15, 0], [len / 2 + 0.3, 2.15, 0], 0.05, DARK, 5);
  for (const s of [-1, 1]) g.grid('rag', G(8, 5, (u, v) => [lerp(-len / 2 + 0.2, len / 2 - 0.2, u), 2.15 - v * (1.5 + 0.3 * Math.sin(u * 7)), s * (v * 0.55 + Math.sin(u * 20) * 0.05)]), '#6e6650', { uv: (i, j) => [0.35 + (j / 5) * 0.45, 0.4] });
  for (let i = 0; i < 7; i++) g.ball('plain', 0.08, lerp(-len / 2 + 0.4, len / 2 - 0.4, i / 6), 1.0, 0.45, '#a88860', [1, 1, 1], 5);
}
/** Bleached driftwood. */
export const driftT = k => template('drift' + k, g => { const R = rng(k + 500), L = R.range(1.5, 3.5), c = [1.5, 1.45, 1.4];
  g.tube('bark', curve([[-L / 2, 0.08, 0], [0, 0.14, R.range(-0.2, 0.2)], [L / 2, 0.06, R.range(-0.2, 0.2)]], 6), [0.16, 0.12, 0.05], c, 6, { cap: true });
  for (let i = 0; i < 3; i++) { const x = R.range(-L / 3, L / 3); g.rod('bark', [x, 0.12, 0], [x + 0.5, R.range(0.1, 0.5), R.range(-0.6, 0.6)], 0.05, c, 4, 0.01); } });

// ------------------------------------------------------------------ the playable ship
export async function ship(O) {
  const { W, L, R, B } = O, kind = O.kind, air = kind === 'airship', g = O.g.at(0, 0, 0), lo = !O.hi;
  await Promise.all([ready(O, { cr: '#7c746c', rtile: 30, big: true, fog: 0.7, top: [0.08, 0.1, 0.05], topK: 0.5 }), sailMats(O)]);
  sparMat(O); vary(O, 'deck', 'planks', { matte: 0.35, rough: 1.3, ground: true, macro: true, keep: true, cut: false });
  const X = L.hx + 0.8, Z = L.hz + 2, stern = Z + 4.5, bowZ = -Z - 14, flag = W.site.tint || ['#2c4c9a', '#2e6a66', '#7a2e28'][L.seed % 3];
  const sailC = air ? '#b8b0a0' : '#c2b69c';
  if (air) { W.style = { fog: 0.4, vol: 0.5 }; const S = await import('./out-sky.js'); await S.below(O, 'land', -90); g.at(0, 0, 0); }
  else { W.style = { fog: 0.6 }; sea(O, -4, { deep: [0.008, 0.045, 0.07], shallow: [0.05, 0.2, 0.2], amp: 1.3, chop: 1.15, foam: 0.7, flow: 4, wake: [0, -5, X + 0.3, 30] }); }

  // plan of the deck: full breadth over the whole walkable waist, a raked bow forward
  const half = z => (z > -Z + 2 ? X * (1 - ss(Z, stern, z) * 0.12) : Math.max(0.05, X * Math.max(0, Math.cos(clamp((-Z + 2 - z) / (-Z + 2 - bowZ), 0, 1) * 1.5708)) ** 0.85));
  const sheer = z => 1.15 + ss(-Z + 2, bowZ, z) * 1.6;
  const zs = []; for (let z = stern; z > -Z + 2; z -= 3) zs.push(z); for (let i = 0; i <= 14; i++) zs.push(lerp(-Z + 2, bowZ, i / 14));
  // deck planking in strakes of slightly different weathering
  const strakes = 14;
  for (let i = 0; i < strakes; i++) for (let z = -Z + 2, k = 0; z < stern; k++) {
    const l = Math.min(stern - z, R.range(5, 11)), x0 = -X + (i / strakes) * 2 * X, x1 = x0 + (2 * X) / strakes, c = tint('#c8b49a', R.range(0.9, 1.03)).lerp(col('#a8a49c'), R() * 0.5);
    g.quad('deck', [x0, 0, z + l], [x1, 0, z + l], [x1, 0, z], [x0, 0, z], c); z += l;
  }
  const fore = zs.filter(z => z <= -Z + 2);
  g.grid('deck', fore.map(z => [[-half(z), 0, z], [half(z), 0, z]]), '#b8a48c', { uv: (i, j, p) => [p[0], p[2]], n: () => [0, 1, 0] });
  // hull: tumblehome below, bulwark above
  const prof = [[1.0, null], [1.03, 0], [1.04, -1.2], [1.0, -2.6], [0.9, -4], [0.7, -5.5], [0.3, -6.5], [0, -6.8]];
  const hullC = [col('#5a4634'), col(mixc(flag, '#4a4038', 0.55)), col('#7a6450'), col('#6e5a48'), col('#4a4038'), col('#3a342e'), col('#3a342e'), col('#3a342e')];
  for (const s of [-1, 1]) {
    const rows = prof.map(([k, y]) => zs.map(z => { const f = ss(-Z, bowZ, z); return [s * half(z) * k + s * 0.12 * k, y ?? sheer(z), z + (y === null ? 0 : -y * f * 0.5)]; }));
    g.grid('hull', rows, '#806850', { flip: s < 0, c: (i, j) => hullC[j], ao: (i, j) => 1 - j * 0.05, uv: (i, j, p) => [p[2], -p[1]] });
    // inner face of the bulwark
    g.grid('hull', [zs.map(z => [s * half(z), 0, z]), zs.map(z => [s * half(z), sheer(z), z])], '#8a7058', { flip: s > 0, ao: (i, j) => (j ? 1 : 0.6), uv: (i, j, p) => [p[2], -p[1]] });
    g.tube('wood', zs.map(z => [s * (half(z) + 0.06), sheer(z) + 0.04, z]), 0.16, PALE, 6, { sq: 0.5 });
    g.tube('wood', zs.map(z => [s * (half(z) * 1.03 + 0.16), -0.05, z]), 0.12, TAR, 5);
    g.tube('gold', zs.map(z => [s * (half(z) * 1.04 + 0.16), -1.2, z]), 0.06, '#b89858', 4);
    // frames, waterway and scuppers
    g.box('wood', 0.35, 0.06, Z * 2 - 3, s * (X - 0.18), 0, -0.5, DARK, { bev: 0.01 });
    for (let z = -Z + 2.5; z < Z - 1.6; z += 1.6) {
      g.box('wood', 0.18, 1.1, 0.22, s * (X - 0.09), 0, z, DARK, { bev: 0.02 });
      if (!lo) { g.box('plain', 0.02, 0.1, 0.3, s * (X - 0.01), 0.08, z + 0.8, '#1a1410', { bev: 0 }); if (Math.round(z / 1.6) % 3 === 0) { g.box('wood', 0.5, 0.1, 0.12, s * (X - 0.3), 0.85, z + 0.4, MID, { bev: 0 }); for (let q = 0; q < 3; q++) g.tube('plain', [[s * (X - 0.25), 0.9, z + 0.3 + q * 0.1], [s * (X - 0.3), 0.6, z + 0.3 + q * 0.12], [s * (X - 0.26), 0.3, z + 0.35 + q * 0.1]], 0.03, ROPE, 3); } }
    }
    // open rail above the cap along the waist
    g.box('wood', 0.14, 0.08, Z * 2 - 4, s * (X + 0.06), 1.62, -0.5, PALE, { bev: 0.01 });
    for (let z = -Z + 1.6; z < Z - 2.4; z += lo ? 1.2 : 0.5) g.cyl('wood', 0.04, 0.035, 0.42, s * (X + 0.06), 1.2, z, MID, 5, false);
    // ports along the side
    for (let z = -16; z <= 18; z += 4) { g.box('wood', 0.1, 0.8, 0.9, s * (X * 1.035 + 0.14), -0.95, z, TAR, { bev: 0 }); g.box('gold', 0.12, 0.08, 1.0, s * (X * 1.035 + 0.15), -0.15, z, '#a88a50', { bev: 0 }); }
  }
  // stem and transom
  g.tube('wood', curve([[0, -6.5, bowZ + 3.5], [0, -3, bowZ + 1], [0, 0, bowZ - 0.1], [0, 2.8, bowZ - 0.4], [0, 3.6, bowZ - 1.2]], 10), [0.3, 0.3, 0.25, 0.15], DARK, 6);
  g.ball('gold', 0.45, 0, 3.5, bowZ - 1.3, '#c8a868', [0.8, 1, 1.5], 8);
  g.box('hull', X * 1.8, 7, 0.3, 0, -3.5, stern, '#6e5a48', { bev: 0 });

  // gratings over the hold
  for (const z of [-14, -1]) {
    g.box('plain', 2.6, 0.02, 3, 0, 0, z, '#100c08', { bev: 0, skip: 'b' });
    for (const s of [-1, 1]) { g.box('wood', 0.25, 0.06, 3.5, s * 1.42, 0, z, MID, { bev: 0.01 }); g.box('wood', 2.6, 0.06, 0.25, 0, 0, z + s * 1.62, MID, { bev: 0.01 }); }
    for (let i = 0; i < 9; i++) g.box('wood', 0.08, 0.045, 3, -1.2 + i * 0.3, 0, z, PALE, { bev: 0, skip: 'b' });
    for (let i = 0; i < 10; i++) g.box('wood', 2.6, 0.04, 0.08, 0, 0, z - 1.4 + i * 0.311, PALE, { bev: 0, skip: 'b' });
    (W.rugs ||= []).push([0, z, 1.6, 1.8]);
  }

  // ---- quarterdeck and cabin
  const cz = Z - 1.5;
  g.box('hull', X * 2, 3, 6, 0, 0, Z + 1.5, '#8a6e54', { bev: 0 });
  g.box('deck', X * 2 + 0.3, 0.3, 6.5, 0, 3, Z + 1.4, '#b09a80', { bev: 0.03 });
  g.in(0, 0, cz, Math.PI, g => {
    for (const x of [-X + 0.2, -3.8, -1.6, 1.6, 3.8, X - 0.2]) { g.box('wood', 0.3, 3, 0.25, x, 0, 0.1, DARK); g.beam('wood', [x, 2.3, 0.1], [x, 3.0, 0.4], 0.2, 0.2, DARK); }
    g.box('wood', X * 2, 0.3, 0.3, 0, 2.7, 0.12, DARK); g.box('gold', X * 2 + 0.3, 0.07, 0.07, 0, 3.12, 0.37, '#c8a868', { bev: 0 });
    g.box('wood', X * 2, 0.5, 0.1, 0, 0, 0.05, DARK, { bev: 0 });
    for (const x of [-5.3, -2.7, 2.7, 5.3]) {
      P.pane(g, x, 1.15, 0.03, 1.1, 1.0, '#d88a40', 0.15);
      for (const y of [1.05, 2.15]) g.box('wood', 1.4, 0.12, 0.18, x, y, 0.08, PALE, { bev: 0.01 });
      for (const k of [-0.6, -0.2, 0.2, 0.6]) g.box('wood', Math.abs(k) > 0.5 ? 0.12 : 0.04, 1.0, 0.1, x + k, 1.15, 0.07, PALE, { bev: 0 });
      g.box('wood', 1.1, 0.04, 0.08, x, 1.65, 0.06, PALE, { bev: 0 });
      g.box('wood', 1.2, 0.35, 0.06, x, 0.6, 0.04, MID, { bev: 0.02 });
    }
    g.in(0, 0, 0.05, 0, g => g.model('door'), 0.68);
    for (const s of [-1, 1]) { g.rod('iron', [s * 1.6, 2.5, 0.2], [s * 1.6, 2.5, 0.55], 0.02, '#ffffff', 4); P.lampGlass(g, s * 1.6, 2.3, 0.55, '#ffb060', 1.5); }
    // balustrade of the quarterdeck
    g.box('wood', X * 2, 0.1, 0.16, 0, 4.25, 0.2, PALE, { bev: 0.01 });
    for (let x = -X + 0.2; x < X; x += lo ? 0.8 : 0.32) g.lathe('wood', [[0.05, 0], [0.07, 0.3], [0.035, 0.6], [0.05, 0.95]], x, 3.3, 0.2, MID, 5);
    for (const s of [-1, 1]) P.banner(g, s * 4.5, 4.2, 0.32, 1.6, 1.1, flag, { ph: R(), nv: 4, tail: 0.1 });
  });
  for (const s of [-1, 1]) { g.box('wood', 0.16, 0.1, 6, s * X, 4.25, Z + 1.5, PALE, { bev: 0 }); for (let z = cz; z < stern; z += 0.6) g.cyl('wood', 0.05, 0.04, 0.95, s * X, 3.3, z, MID, 5, false); P.lampGlass(g, s * (X - 0.5), 5.2, stern - 0.3, '#ffb060', 3); g.cyl('iron', 0.05, 0.05, 1.6, s * (X - 0.5), 3.3, stern - 0.3, '#ffffff', 5); }
  g.box('wood', X * 2, 0.1, 0.16, 0, 4.25, stern - 0.2, PALE, { bev: 0 }); for (let x = -X; x < X; x += 0.6) g.cyl('wood', 0.05, 0.04, 0.95, x, 3.3, stern - 0.2, MID, 5, false);
  B.add('wheel', 0, 3.3, Z, Math.PI, 1.3);
  g.rod('wood', [0, 3.3, stern - 0.3], [0, 10, stern + 1.5], 0.08, DARK, 5, 0.04); g.in(0, 0, stern + 1.5, -Math.PI / 2, g => P.pennant(g, 0, 10, 0, 5, 1.8, flag, 0.3));
  for (const s of [-1, 1]) W.pre.push(['lamp', s * (X - 0.6), Z - 3]);

  // ---- forecastle fittings, forward of the walkable deck
  const fz = -Z + 1;
  g.lathe('wood', [[0.6, 0], [0.45, 0.2], [0.4, 0.7], [0.6, 0.8], [0.6, 1.0], [0, 1.0]], 0, 0, fz - 3, MID, 10);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod('wood', [0, 0.9, fz - 3], [Math.cos(a) * 1.8, 0.95, fz - 3 + Math.sin(a) * 1.8], 0.05, PALE, 4); }
  for (const s of [-1, 1]) {
    for (const q of [0, 0.8]) g.cyl('wood', 0.18, 0.16, 0.8, s * 2.2 + q * s, 0, fz - 7, DARK, 8); g.box('wood', 1.6, 0.2, 0.25, s * 2.6, 0.5, fz - 7, DARK, { bev: 0.02 });
    coil(g, s * 4.5, 0, fz - 1.5, 0.6); coil(g, s * 3.2, 0, fz - 5, 0.45);
    g.in(s * 5.2, 0, fz + 0.3, s > 0 ? Math.PI : 0, g => P.stores(g, R, 4));
    // anchors stowed at the bows
    const az = -Z - 6, ax = s * (half(az) + 0.4); g.beam('wood', [s * (half(az) - 0.5), 1.6, az], [ax + s * 1.0, 2.2, az - 0.5], 0.35, 0.35, DARK);
    g.rod('iron', [ax + s * 0.3, 1.5, az], [ax + s * 0.3, -1.5, az], 0.1, '#ffffff', 5); g.tube('iron', curve([[ax + s * 0.3, -0.8, az - 1], [ax + s * 0.3, -1.6, az], [ax + s * 0.3, -0.8, az + 1]], 7), 0.1, '#ffffff', 5);
  }
  g.in(0, 0, fz - 9.5, 0, g => { for (const s of [-1, 1]) g.box('wood', 0.15, 2, 0.15, s * 0.5, 0, 0, DARK, { bev: 0 }); g.box('wood', 1.4, 0.15, 0.25, 0, 2, 0, DARK, { bev: 0 }); g.lathe('gold', [[0.3, 0], [0.2, 0.2], [0.15, 0.45], [0, 0.5]], 0, 1.45, 0, '#c8a868', 10); });
  const sprit = [0, 7, bowZ - 13];
  g.rod('wood', [0, 0.6, bowZ + 7], sprit, 0.38, DARK, 8, 0.14);
  for (const s of [-1, 1]) { line(g, [s * 3, 1.8, bowZ + 6], [0, 5, bowZ - 7], 0.03); line(g, [s * 2, 0, bowZ + 5], [0, 6, bowZ - 10], 0.03); }
  line(g, [0, -1.5, bowZ + 0.5], [0, 5.5, bowZ - 8.5], 0.04);

  // ---- masts and rigging
  const masts = O.take('mast').sort((a, b) => a.z - b.z), heads = [];
  masts.forEach((m, i) => {
    const z = m.z, x = m.x, h = i ? 27 : 24, w = i ? 17 : 15;
    g.cyl('spar', 0.36, 0.26, h * 0.6, x, 0, z, '#9a8068', 12); g.cyl('wood', 0.26, 0.1, h * 0.45, x, h * 0.55, z - 0.45, '#8a7058', 8);
    for (let y = 2.4; y < h * 0.55; y += 3) g.cyl('spar', 0.375 - (y / h) * 0.17, 0.375 - (y / h) * 0.17, 0.12, x, y, z, '#4a4038', 12, false);
    g.cyl('spar', 0.6, 0.5, 0.3, x, 0, z, DARK, 12);
    // fife rail
    for (const s of [-1, 1]) { g.box('wood', 0.14, 0.12, 1.8, x + s * 0.85, 0.85, z, PALE, { bev: 0.01 }); for (const q of [-0.8, 0.8]) g.box('wood', 0.12, 0.9, 0.12, x + s * 0.85, 0, z + q, DARK, { bev: 0 }); for (let q = 0; q < 5; q++) g.cyl('wood', 0.025, 0.025, 0.35, x + s * 0.85, 0.8, z - 0.6 + q * 0.3, PALE, 4); }
    O.foot(x, z, 0.8, 0.8, 0, 0.5, true);
    const ty = h * 0.56; g.cyl('planks', 1.7, 1.9, 0.25, x, ty, z, MID, 10); g.cyl('wood', 1.9, 1.9, 0.08, x, ty + 1.1, z, DARK, 10, false);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; g.rod('wood', [x + Math.cos(a) * 1.85, ty, z + Math.sin(a) * 1.85], [x + Math.cos(a) * 1.85, ty + 1.1, z + Math.sin(a) * 1.85], 0.03, DARK, 3); }
    const tiers = [[ty - 0.8, w * 0.92, w, 7.5], [h * 0.8, w * 0.62, w * 0.88, h * 0.8 - ty - 1.4], [h * 0.96, w * 0.4, w * 0.58, h * 0.14]];
    tiers.forEach(([y, w0, w1, sh], k) => {
      const yz = z - (k ? 0.9 : 0.7);
      g.tube('wood', [[x - w0 / 2 - 0.8, y, yz], [x, y, yz], [x + w0 / 2 + 0.8, y, yz]], [0.08, 0.2, 0.08], DARK, 6);
      if (air && k === 0) { furled(g, y, yz, w0, sailC, 0.35); return; }
      const [c0, c1] = squareSail(g, y - 0.1, yz - 0.15, w0, w1, sh, sailC, { belly: 1.8 - k * 0.4, n: lo ? 5 : 10, ph: R(), band: k === 1 ? mixc(flag, sailC, 0.35) : null, x });
      if (k === 0) for (const [s, c] of [[-1, c0], [1, c1]]) line(g, c, [s * X, 1.3, z + 6], 0.025);
      for (const s of [-1, 1]) { line(g, [x + s * (w0 / 2 + 0.6), y, yz], [x, y + 3.5, z - 0.3], 0.02); if (k < 2) line(g, [x + s * (w0 / 2 + 0.6), y, yz], [s * (X - 1), k ? 8 : 4.3, Math.min(stern, z + 14)], 0.02); }
    });
    // shrouds with ratlines
    for (const s of [-1, 1]) {
      const n = lo ? 3 : 5, foot = k => [s * (X + 0.35), 1.3, z + 0.2 + k * (3.2 / n)], head = k => [x + s * 0.9, ty, z + k * 0.12];
      g.box('wood', 0.6, 0.15, 4, s * (X + 0.4), 0.9, z + 1.6, DARK, { bev: 0 });
      for (let k = 0; k < n; k++) { line(g, foot(k), head(k), 0.035); g.ball('wood', 0.13, ...foot(k), TAR, [0.6, 1, 1], 6); }
      if (!lo) for (let y = 2; y < ty - 1; y += 0.55) { const t = (y - 1.3) / (ty - 1.3), a = foot(0).map((v, q) => lerp(v, head(0)[q], t)), b = foot(n - 1).map((v, q) => lerp(v, head(n - 1)[q], t)); g.rod('plain', a, b, 0.015, ROPE, 3); }
      for (let k = 0; k < 2; k++) line(g, [x + s * 1.7, ty + 0.2, z + k * 0.6], [x + s * 0.2, h * 0.82, z - 0.4], 0.03);
      line(g, [x + s * 0.2, h * 0.9, z - 0.4], [s * (X + 0.3), 1.3, Math.min(stern - 1, z + 9)], 0.03);
    }
    g.in(x, 0, z - 0.45, Math.PI / 2, g => P.pennant(g, 0, h + 0.3, 0, 7, 1.1, flag, R()));
    heads.push([x, ty, z, h]);
  });
  if (heads.length) {
    const [x, ty, z, h] = heads[0];
    line(g, [x, ty, z], [0, 4.2, bowZ - 4.5], 0.04); line(g, [x, h * 0.85, z - 0.4], sprit, 0.035);
    jib(g, [x, h * 0.78, lerp(z, sprit[2], 0.1)], [0, sprit[1] + 0.6, sprit[2] + 1.5], [0.8, 6.5, bowZ + 1], sailC, { belly: 1.2, n: lo ? 4 : 8, ph: 0.2 });
    jib(g, [x, ty + 1, z - 3], [0, 5, bowZ - 3], [0.6, 5.5, -Z - 3], tint(sailC, 0.92), { belly: 1.0, n: lo ? 4 : 7, ph: 0.6 });
    for (let i = 1; i < heads.length; i++) { const [x2, t2, z2, h2] = heads[i]; line(g, [x2, t2, z2], [x, 7, z], 0.04); line(g, [x2, h2 * 0.9, z2], [x, ty + 1, z], 0.035); line(g, [x2, h2 * 0.95, z2], [x, h * 0.82, z], 0.03); }
    const L2 = heads[heads.length - 1]; for (const s of [-1, 1]) line(g, [L2[0], L2[3] * 0.85, L2[2]], [s * (X - 0.5), 4.3, stern - 0.5], 0.03);
  }
  // the ship's boat stowed on chocks forward
  g.in(-3.6, 0.75, fz - 4.5, 0.25, g => skiff(g, { len: 4.4, beam: 1.6, stripe: '#6a3a30' }), 1, 0, Math.PI);
  for (const q of [-1, 1]) g.box('wood', 1.6, 0.3, 0.2, -3.6 + q * 0.25, 0, fz - 4.5 + q, DARK, { bev: 0, ry: 0.25 });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = R.range(-18, 16); if (O.open(s * 6, z, 1)) coil(O.low.at(0, 0, 0), s * (X - 0.6), 0, z, R.range(0.3, 0.45)); }

  if (air) {
    // fabrial housings on outriggers that hold the Fourth Bridge aloft
    for (const s of [-1, 1]) for (const z of [-14, -2, 10]) {
      g.beam('wood', [s * X, -0.6, z], [s * (X + 6), 0.2, z], 0.6, 0.5, DARK); g.beam('wood', [s * (X - 0.5), -3.5, z], [s * (X + 5), 0, z], 0.3, 0.3, DARK);
      const cx = s * (X + 6.5); g.lathe('gold', [[0.3, -1.6], [1.1, -0.9], [1.2, -0.7], [0.9, -0.7]], cx, 0.3, z, '#c8a868', 10); g.lathe('gold', [[0.9, 1.3], [1.2, 1.3], [1.1, 1.5], [0.2, 2.2], [0, 2.8]], cx, 0.3, z, '#c8a868', 10);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.rod('gold', [cx + Math.cos(a) * 1.1, -0.4, z + Math.sin(a) * 1.1], [cx + Math.cos(a) * 1.1, 1.6, z + Math.sin(a) * 1.1], 0.05, '#c8a868', 4); }
      g.lathe('pane', [[0, -0.9], [0.7, 0], [0.7, 0.6], [0, 1.4]], cx, 0.3, z, '#60b0ff', 6); const b = g.buf('pane'); for (let q = b.n - 28; q < b.n; q++) { b.uv[q * 2] = 0.8; b.uv[q * 2 + 1] = 0.8; }
    }
    O.lamp(0, 4, 0, '#80c0ff', 10, 20);
  } else await seascape(O, kind);
  W.skipDress = (x, z) => z > Z - 2 || Math.abs(x) > X - 0.4;
  W.rock = !air; W.blocks = [{ x: 0, z: Z + 1.5, hx: X + 0.3, hz: 3.3, top: 3.4 }];
}

/** Islands, a far coast and other sails around a ship under way. */
async function seascape(O, kind) {
  const { R } = O, lo = !O.hi, side = R() < 0.5 ? 1 : -1;
  const lm = await landMat({ a: 'ground', b: 'grass', cb: [0.8, 0.82, 0.95], cr: '#7c746c', tile: 20, rtile: 40, big: true, fog: 0.75, haze: [0, 120, 0.35], snow: [330, 0.7] });
  const isles = Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + (i - 2) * 0.6 + 0.25 + R.range(-0.1, 0.1), [x, z] = polar(a, R.range(900, 1400)); return [x, z, R.range(120, 240), R.range(40, 110)]; });
  const h = (x, z) => {
    let y = -30;
    const c = ss(1000, 1600, x * side + fb(z * 0.002, 3.1, 3) * 300); y += c * (60 + 300 * upland(x * 0.0016, z * 0.0016, O.seed, 4));
    for (const [ix, iz, r, hh] of isles) { const d = Math.hypot(x - ix, z - iz) / r + fb(x * 0.01, z * 0.01, 2) * 0.3; if (d < 1.3) y = Math.max(y, -30 + ss(1.25, 0.5, d) * (50 + hh * (0.4 + upland(x * 0.006, z * 0.006, 3, 3)))); }
    return y;
  };
  sheet(O, lm, h, { size: 4200, seg: 200, warp: 0.6, cover: (x, z, y) => ss(10, 40, y) * 0.8 });
  for (const [ix, iz, r] of isles.slice(0, 4)) for (let k = 0; k < 1; k++) { const a = Math.atan2(-iz, -ix) + R.range(-0.8, 0.8), d = r * R.range(1.2, 1.5); crag(O.far.at(ix + Math.cos(a) * d, -8, iz + Math.sin(a) * d, R() * 3), { r: R.range(10, 22), h: R.range(30, 70), top: R.range(0.3, 0.7), seed: R.int(1, 999), seg: 12, rings: 12, beds: 7, sink: 5 }); }
  const spots = [[110, -260, 0.9], [-150, -400, -0.9], [-side * 320, 120, 2.2], [60, -620, 1.2], [-side * 420, -200, 0.2]];
  spots.forEach(([x, z, ry], i) => vessel(O.far.at(x, -4.3, z, ry, R.range(1.1, 1.5)), R, { lo: lo || i > 1, flag: R.pick(['#7a2e28', '#2e6a66', '#8a6a2a']), band: i % 2 ? '#8a4a3a' : null, masts: i === 4 ? 2 : 3 }));
  if (kind === 'akinah') for (let i = 0; i < 18; i++) { const [x, z] = polar(R() * TAU, R.range(100, 420)); crag(O.far.at(x, -8, z, R() * 3), { r: R.range(8, 16), h: R.range(30, 80), top: R.range(0.25, 0.5), rough: 0.4, seed: i + 5, seg: 12, rings: 14, beds: 6, lean: [R.range(-0.1, 0.1), R.range(-0.1, 0.1)], sink: 5 }); }
}
