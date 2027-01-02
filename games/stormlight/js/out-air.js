// Country seen from the air: woods of many small crowns, and towns grown along their streets.
import * as THREE from './three.js';
import { lib } from './models.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE } from './light.js';
import { gn, fb, clamp, tint, mixc, rng, template } from './out-kit.js';
import * as M from './out-marks.js';
import * as F from './out-flora.js';
import { STYLES } from './out-build.js';

const TAU = Math.PI * 2, polar = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];

// ------------------------------------------------------------------ canopy
let crownTex = null;
/** A tiling map of packed tree crowns: rg slope, b height, a a random value per crown. */
export function crowns() {
  if (crownTex) return crownTex;
  const N = 256, H = new Float32Array(N * N), I = new Float32Array(N * N), R = rng(77);
  const blob = (cx, cy, r, k, id) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x - cx, y - cy) / r; if (d >= 1) continue;
      const v = Math.sqrt(1 - d * d) * k, o = ((y + N) % N) * N + ((x + N) % N); if (v > H[o]) { H[o] = v; I[o] = id; }
    }
  };
  for (let i = 0; i < 150; i++) {
    const cx = R() * N, cy = R() * N, r = R.range(11, 19), k = R.range(0.65, 1), id = R();
    blob(cx, cy, r * 0.8, k * 0.85, id);
    for (let j = 0; j < 9; j++) { const [dx, dy] = polar(R() * TAU, r * R() * 0.6); blob(cx + dx, cy + dy, r * R.range(0.3, 0.5), k * R.range(0.75, 1.05) * (1 - Math.hypot(dx, dy) / r * 0.4), id); }
  }
  const D = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, dx = (at(x + 1, y) - at(x - 1, y)) * 5, dy = (at(x, y + 1) - at(x, y - 1)) * 5;
    D[o * 4] = clamp(0.5 - dx * 0.5, 0, 1) * 255; D[o * 4 + 1] = clamp(0.5 - dy * 0.5, 0, 1) * 255; D[o * 4 + 2] = clamp(H[o], 0, 1) * 255; D[o * 4 + 3] = I[o] * 255;
  }
  const t = (crownTex = new THREE.DataTexture(D, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** Shared by the crown meshes and the woodland painted on the ground. */
export const CROWN_GLSL = `
vec3 crownC(float id, float h, float drift){ vec3 c = mix(vec3(0.045, 0.062, 0.022), vec3(0.085, 0.095, 0.032), id); c = mix(c, vec3(0.10, 0.085, 0.04), step(0.93, id)*0.7);
  c *= mix(vec3(0.85, 1.0, 1.0), vec3(1.2, 1.05, 0.85), drift); return c*(0.45 + 0.8*h); }
`;

/** Massed foliage for crowns seen from afar. */
export function canopyMat(O) {
  if (O.mats.canopy) return O.mats.canopy;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); m.userData.raw = true; m.userData.albedo = [0.05, 0.07, 0.02]; m.userData.noBake = true;
  const t = crowns();
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { tCr: { value: t }, tNz: { value: lib.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN;').replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
      mm = modelMatrix*instanceMatrix;
      #endif
      vCW = (mm*vec4(transformed, 1.0)).xyz; vCN = normalize(mat3(mm)*objectNormal); }`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCr, tNz; varying vec3 vCW; varying vec3 vCN;' + LIGHT_PARS + CROWN_GLSL)
      .replace('#include <map_fragment>', `vec3 wP = vCW, gN = normalize(vCN);
      vec2 q = wP.xz + wP.y*vec2(0.7, -0.5);
      vec4 a = texture2D(tCr, q/9.0), b = texture2D(tCr, q/3.5 + 0.3);
      float hh = a.b*0.65 + b.b*0.35, drift = smoothstep(0.35, 0.65, texture2D(tNz, wP.xz*0.004).r);
      diffuseColor.rgb = crownC(0.5, 0.35 + hh*0.9, drift)*vColor.rgb;
      vec3 wN = normalize(gN + vec3(a.r - 0.5 + (b.r - 0.5)*0.6, 0.0, a.g - 0.5 + (b.g - 0.5)*0.6)*2.0); vec4 fld = vec4(0.0);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wN, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.2; material.specularColor *= 0.4; material.specularColorBlended = material.specularColor;');
    fs = litShader(fs, false).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${BOUNCE}`)
      .replace('#include <aomap_fragment>', '{ float ao = vColor.a*(0.5 + 0.6*hh); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*0.5; reflectedLight.directDiffuse *= mix(1.0, ao, 0.7); reflectedLight.directSpecular *= ao; }');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'out-canopy';
  return (O.mats.canopy = m);
}

/** One lumpy crown. */
function crown(g, R, x, y, z, r, c, { seg = 7, tall = 0.8, lean = 0, cards = 5 } = {}) {
  // sprays of leaves break up the outline
  for (let q = 0; q < cards; q++) {
    const a = q * 2.4 + R(), e = 0.1 + (q / cards) * 1.3, n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], o = [x + n[0] * r * 0.85, y + n[1] * r * tall * 0.85, z + n[2] * r * 0.85];
    const w = r * 0.6, U = [-Math.cos(a) * Math.sin(e) * w * 2, Math.cos(e) * w * 2, -Math.sin(a) * Math.sin(e) * w * 2];
    F.card(g, 'flora', F.LEAF, o, [-Math.sin(a) * w, 0, Math.cos(a) * w], U, [c[0] * 0.55, c[1] * 0.6, c[2] * 0.48], { mid: true, n: [n[0], n[1] + 0.4, n[2]], ao: 0.6 + e * 0.3, ao1: 0.6 + e * 0.3, sw: 0, sw1: 0 });
  }
  r *= 0.85;
  const rows = [], seed = R() * 50, prof = [[0.3, -1.6], [1, -0.2], [0.85, 0.45], [0.4, 0.9], [0.02, 1]];
  for (const [k, t] of prof) rows.push(Array.from({ length: seg }, (_, i) => { const a = (-i / seg) * TAU, q = r * k * (1 + gn(Math.cos(a) * 1.2 + seed, Math.sin(a) * 1.2 + t) * 0.45); return [x + Math.cos(a) * q + lean * t * r, y + t * r * tall, z + Math.sin(a) * q]; }));
  g.grid('canopy', rows, c, { close: true, ao: (i, j) => [0.45, 0.7, 0.9, 1, 1][j], n: (i, j, p) => [p[0] - x, (p[1] - y) / tall + r * 0.35, p[2] - z] });
}
/** A stand of trees of mixed height and hue. */
export const standT = k => template('stand' + k, g => {
  const R = rng(k + 1300), n = [8, 10, 7][k % 3];
  for (let i = 0; i < n; i++) {
    const [x, z] = i ? polar(i * 2.4 + R(), 2.5 + Math.sqrt(i) * 2.8) : [0, 0], r = R.range(2.2, 3.8), v = R.range(0.8, 1.25), w = R();
    crown(g, R, x, R.range(3.5, 7) * (i ? 1 : 1.2), z, r, [v * (0.9 + w * 0.3), v, v * (1.1 - w * 0.3)], { seg: 6, cards: 3, tall: k === 2 ? 1.1 : R.range(0.65, 0.9), lean: 0.15 });
  }
});
export const loneT = k => template('lone' + k, g => { const R = rng(k + 1400); crown(g, R, 0, 4, 0, 3, [1, 1, 1], { cards: 7 }); crown(g, R, 2.2, 3.2, 1, 2.3, [0.9, 0.95, 0.9]); crown(g, R, -1.5, 3, -1.6, 2.1, [1.1, 1.05, 0.9]); });

export function woods(O, H, n, reach, where, { s = [1, 1.6], c = [1, 1, 1] } = {}) {
  const { R } = O; let left = Math.round(n * Math.max(0.45, O.k));
  for (let t = 0; t < n * 8 && left > 0; t++) {
    const [x, z] = polar(R() * TAU, reach * Math.sqrt(R())), w = where(x, z); if (R() > w) continue; left--;
    const k = Math.floor(R() * 3), sc = R.range(...s) * (0.7 + 0.4 * clamp(w, 0, 1)) * (1 + Math.hypot(x, z) / 1200), e = 9 * sc, hs = [H(x + e, z), H(x - e, z), H(x, z + e), H(x, z - e)], low = Math.min(...hs), drop = Math.max(...hs) - low; if (drop > 9 * sc || where(x + e, z) <= 0 || where(x - e, z) <= 0 || where(x, z + e) <= 0 || where(x, z - e) <= 0) continue; const v = R.range(0.8, 1.15) * (0.9 + 0.2 * fb(x * 0.01, z * 0.01, 2));
    O.put('stand' + k, standT(k), x, H(x, z) - 1.5 - drop * 0.35, z, R() * TAU, sc, [c[0] * v, c[1] * v, c[2] * v], { receive: false, inst: true });
  }
}
export const lone = (O, H, x, z, s = 1) => { const k = Math.floor(O.R() * 2), v = O.R.range(0.8, 1.2); O.put('lone' + k, loneT(k), x, H(x, z) - 1, z, O.R() * TAU, s, [v, v, v], { receive: false, inst: true }); };

// ------------------------------------------------------------------ towns
/** A strip of trodden ground or paving laid over the land. */
export function track(g, H, pts, w = 4, c = '#7a6c58', lift = 0.5) {
  const rows = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ww = w * (0.85 + 0.3 * gn(p[0] * 0.05, p[1] * 0.05)), nx = (-(b[1] - a[1]) / l) * ww / 2, nz = ((b[0] - a[0]) / l) * ww / 2; rows.push([[p[0] + nx, H(p[0] + nx, p[1] + nz) + lift, p[1] + nz], [p[0] - nx, H(p[0] - nx, p[1] - nz) + lift, p[1] - nz]]); });
  g.grid('facade', rows, c, { flip: true, uv: () => M.BLANK, n: () => [0, 1, 0], ao: () => 0.9 });
}

const ROOFS = ['#7a5a48', '#6e6258', '#857060', '#5e5a56', '#8a6448', '#6a5446'];
/** A town grown outward along a few winding streets, its houses shoulder to shoulder. */
export function settlement(O, H, cx, cz, r, { S = STYLES.alethi, wall = true, roofs = ['gable', 'hip', 'slope', 'gable', 'flat'], ok = () => true, keep = true, ry = 0.4, trees = true } = {}) {
  const { R } = O, g = O.far.at(0, 0, 0), fine = O.hi, cell = fine ? 7 : 10, grid = new Map(), seed = R() * 40;
  const key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  const free = (x, z, rad) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const L = grid.get(key(x + i * cell, z + j * cell)); if (L) for (const p of L) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (p[2] + rad) ** 2) return false; } return true; };
  const take = (x, z, rad) => { const k = key(x, z); (grid.get(k) || grid.set(k, []).get(k)).push([x, z, rad]); };
  const edge = a => r * (1 + 0.18 * gn(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3) + (wall ? 0 : 0.15 * gn(Math.cos(a) * 3 + seed, Math.sin(a) * 3)));
  const inside = (x, z) => { const d = Math.hypot(x - cx, z - cz); return d / edge(Math.atan2(z - cz, x - cx)); };
  const roofC = () => tint(mixc(R.pick(S.roof), R.pick(ROOFS), 0.6), R.range(0.7, 1.05));
  const house = (x, z, a, d) => {
    const w = R.range(5.5, 9) * (fine ? 1 : 1.3), dp = R.range(6, 10) * (fine ? 1 : 1.2), rad = Math.max(w, dp) * 0.42;
    if (!ok(x, z) || !free(x, z, rad)) return;
    take(x, z, rad);
    const y = Math.min(H(x, z), H(x + 3, z + 3), H(x - 3, z - 3));
    M.farHouse(g, R, x, y, z, a + R.range(-0.06, 0.06), { w, d: dp, h: R.range(4, 8) * (1.45 - d * 0.6), c: tint(R.pick(S.wall), R.range(0.6, 0.85)), roof: roofC(), kind: R() < 0.015 ? 'tower' : R.pick(roofs), fine: fine && Math.hypot(x, z) < 500 });
  };
  const core = keep ? clamp(r * 0.2, 12, 30) : 8;
  if (keep) { for (let i = -1; i <= 1; i++) take(cx + Math.sin(ry) * i * core * 0.6, cz + Math.cos(ry) * i * core * 0.6, core * 0.8); }
  // streets out from the middle, with lanes branching off
  const streets = [], nS = r > 90 ? 6 : 4;
  const grow = (x, z, a, len, w, depth) => {
    const pts = [[x, z]];
    for (let t = 0; t < len; t += 8) {
      a += gn(x * 0.02 + seed, z * 0.02) * 0.25; x += Math.cos(a) * 8; z += Math.sin(a) * 8;
      if (!ok(x, z) || inside(x, z) > (depth ? 0.95 : wall ? 1.02 : 1.5)) break;
      pts.push([x, z]); take(x, z, w * 0.5);
      if (depth < 2 && t > 10 && R() < 0.22) grow(x, z, a + (R() < 0.5 ? 1 : -1) * R.range(1.2, 1.8), len * 0.5, w * 0.7, depth + 1);
    }
    if (pts.length > 2) streets.push([pts, w]);
  };
  for (let i = 0; i < nS; i++) { const a = ry + (i / nS) * TAU + R.range(-0.3, 0.3); grow(cx + Math.cos(a) * core, cz + Math.sin(a) * core, a, r * 1.8, 5, 0); }
  if (r > 80) { const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, [dx, dz] = polar(a, edge(a) * 0.55); pts.push([cx + dx, cz + dz]); take(cx + dx, cz + dz, 2); } streets.push([pts, 4]); }
  for (const [pts, w] of streets) if (pts.every(p => ok(p[0], p[1]))) track(g, H, pts, w, '#857a68', 0.4);
  // frontages first, then whatever fits behind
  for (const [pts, w] of streets) for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], a = Math.atan2(z1 - z0, x1 - x0);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const off = w * 0.5 + 5 + k * 9, x = x0 - Math.sin(a) * off * s, z = z0 + Math.cos(a) * off * s, d = inside(x, z); if (d < 1 || (!wall && R() < 0.3)) house(x, z, -a, Math.min(d, 1)); }
  }
  const tries = Math.round((r * r) / (fine ? 14 : 30));
  for (let i = 0; i < tries; i++) { const a = R() * TAU, [dx, dz] = polar(a, Math.sqrt(R()) * edge(a) * 0.97), x = cx + dx, z = cz + dz, d = inside(x, z); if (R() < d * d * 0.5) continue; house(x, z, -a + (R() < 0.5 ? 0 : 1.57) + gn(x * 0.02, z * 0.02) * 0.5, d); }
  if (trees) for (let i = 0; i < r * 0.5; i++) { const a = R() * TAU, [dx, dz] = polar(a, Math.sqrt(R()) * edge(a) * 1.25), x = cx + dx, z = cz + dz; if (ok(x, z) && free(x, z, 2.5)) { take(x, z, 3); lone(O, H, x, z, R.range(0.7, 1.2)); } }
  if (keep) M.temple(O.far.at(cx, H(cx, cz), cz, ry, clamp(r / 420, 0.22, 0.5)), { kind: 'hall', c: '#a89c88', roof: tint(S.roof[0], 0.8), lo: true });
  if (wall) {
    const n = 28, C = '#857c6e', pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, [dx, dz] = polar(a, edge(a) + 8); return [cx + dx, cz + dz]; });
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (!ok(mx, mz)) return;
      const y0 = Math.min(H(...p), H(...q)) - 5, y1 = Math.max(H(...p), H(...q)) + 8, w = O.far.at(mx, y0, mz, Math.atan2(q[0] - p[0], q[1] - p[1]));
      M.block(w, 'facade', 3.2, y1 - y0, l + 0.5, 0, 0, 0, tint(C, R.range(0.92, 1.05)), { win: false, taper: 0.4 });
      M.block(w, 'facade', 0.8, 1.3, l, 1.0, y1 - y0, 0, tint(C, 1.05), { win: false });
      if (i % 3 === 0) { const t = O.far.at(p[0], H(...p) - 4, p[1]); M.drum(t, 'facade', 0, 0, 0, 4.6, 4, 16, tint(C, 1.05), { seg: 10, win: false }); M.drum(t, 'facade', 0, 16, 0, 4.6, 4.6, 1.6, C, { seg: 10, win: false }); if (i % 2) M.turn(t, 'facade', [[4.8, 17.6], [2, 21], [0, 24]], 0, 0, 0, roofC(), 10); }
    });
  }
  O.far.at(0, 0, 0);
}

/** A farmstead: house, barn and shed around a yard, with a few trees. */
export function farmstead(O, H, x, z, ry) {
  const { R } = O, g = O.far.at(0, 0, 0), c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  const put = (u, v, a, o) => { const [px, pz] = at(u, v); M.farHouse(g, R, px, H(px, pz), pz, ry + a, { c: tint('#a89a84', R.range(0.7, 0.9)), roof: tint(R.pick(ROOFS), 0.85), fine: O.hi, ...o }); };
  put(0, -7, 0, { w: 10, d: 6.5, h: 4.5, kind: 'gable' }); put(9, 3, 1.57, { w: 12, d: 7, h: 4, kind: 'hip' }); if (R() < 0.7) put(-8, 4, 1.4, { w: 6, d: 5, h: 3, kind: 'slope' });
  for (const [a, b] of [[[-12, 12], [4, 12]], [[-12, -10], [-12, 12]]]) { const p = at(...a), q = at(...b), l = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; const lo = Math.min(H(...p), H(...q)) - 1; M.block(O.far.at(mx, lo, mz, Math.atan2(q[0] - p[0], q[1] - p[1])), 'facade', 0.8, H(mx, mz) - lo + 1.2, l, 0, 0, 0, '#7a7266', { win: false }); }
  O.far.at(0, 0, 0);
  for (let i = 0; i < 5; i++) { const [px, pz] = at(-14 + i * 6 + R.range(-2, 2), R.range(-18, -14)); lone(O, H, px, pz, R.range(0.6, 1.0)); }
}
