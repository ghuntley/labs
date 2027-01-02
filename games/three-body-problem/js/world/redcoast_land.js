// Radar Peak and the country around it: layered ground, broken cliffs, forested ranges and a sea of cloud.
import * as THREE from '../gfx/three.js';
import { patch, U, FOG_GLSL } from '../gfx/mats.js';
import { COMMON } from '../gfx/glsl.js';
import { pine } from '../gfx/nature.js';
import { NOREFL } from '../gfx/renderer.js';
import { fxMesh } from './common.js';
import { Geo, TX, need, PI } from './redcoast_kit.js';
import { rng, smooth, clamp } from '../util.js';

// ---------------------------------------------------------------- noise
const PERM = new Float32Array(512); { const R = rng(1969); for (let i = 0; i < 512; i++) PERM[i] = R(); }
const H = (i, j) => PERM[(((i * 73856093) ^ (j * 19349663)) >>> 7) & 511];
export function vn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = H(i, j), q = H(i + 1, j), r = H(i, j + 1), s = H(i + 1, j + 1);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
export const fbm = (x, z, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, z); t += a; const n = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 3.1; x = n + 1.7; a *= 0.5; } return s / t; };
export const ridged = (x, z, o = 5) => { let s = 0, a = 0.5, t = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vn(x, z) * 2 - 1); n *= n * w; w = clamp(n * 1.8, 0, 1); s += a * n; t += a; const m = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 5.3; x = m + 2.9; a *= 0.5; } return s / t; };

// ---------------------------------------------------------------- ground material
const LAND = ['crag', 'soil', 'turf', 'snow'];
function landMat(S, o) {
  const fine = !S.k.lo, u = {};
  LAND.forEach((n, i) => { u['tL' + i] = { value: TX[n] }; u['tM' + i] = { value: TX[n + '_n'] }; });
  u.tDeck = { value: TX.deck };
  const C = c => ({ value: new THREE.Color(c) });
  Object.assign(u, { uTurf: C(o.turf ?? 0xffffff), uSoil: C(o.soil ?? 0xffffff), uCrag: C(o.crag ?? 0xffffff), uWood: C(o.wood ?? 0x2c3a24), uWood2: C(o.wood2 ?? 0x4a4a26), uClay: C(o.clay ?? 0x8a6a48), uLK: { value: new THREE.Vector4(o.clayDepth ?? 0, o.top ?? 0, o.bump ?? 1, 0) } });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  return patch(m, 'ground', {
    key: 'rcland' + (fine ? 'f' : 'l'), macro: 0, wet: o.wet ?? 0.3, u,
    vpars: 'attribute vec4 aL; varying vec4 vLy;\n', vmain: 'vLy = aL;',
    fpars: `varying vec4 vLy; uniform sampler2D tL0, tL1, tL2, tL3, tM0, tM1, tM2, tM3, tDeck; uniform vec3 uTurf, uSoil, uCrag, uWood, uWood2, uClay; uniform vec4 uLK;
float hb(float w, float h){ return clamp((w * 1.6 - .3) + (h - .5) * 1.4 * (1. - abs(w * 2. - 1.)), 0., 1.); }\n`,
    frag: [
      ['#include <map_fragment>', `
      vec3 lN = normalize(vWN); float lD = length(vW - cameraPosition);
      vec3 nzA = texture2D(tNoise, vW.xz * .013).rgb, nzB = texture2D(tNoise, vW.xz * .11 + .3).rgb, nzC = texture2D(tDeck, vW.xz * .0021).rgb;
      float farK = smoothstep(30., 160., lD);
      // rock, projected from three sides
      vec3 tw = pow(abs(lN), vec3(5.)); tw /= tw.x + tw.y + tw.z;
      vec2 ux = vec2(vW.z, -vW.y) / 9., uz = vec2(vW.x, -vW.y) / 9., uy = vW.xz / 9.;
      vec3 rk = texture2D(tL0, ux).rgb * tw.x + texture2D(tL0, uz).rgb * tw.z + texture2D(tL0, uy).rgb * tw.y;
      vec3 mx = texture2D(tM0, ux).rgb, mz = texture2D(tM0, uz).rgb, my = texture2D(tM0, uy).rgb;
      float rh = mx.b * tw.x + mz.b * tw.z + my.b * tw.y;
      vec3 rb = vec3(0., -(mx.g - .5), mx.r - .5) * tw.x + vec3(mz.r - .5, -(mz.g - .5), 0.) * tw.z + vec3(my.r - .5, 0., my.g - .5) * tw.y;
      ${fine ? `vec2 bx = ux * .137 + .2, bz = uz * .137 + .6;
      vec3 big = texture2D(tL0, bx).rgb * (tw.x + tw.y * .5) + texture2D(tL0, bz).rgb * (tw.z + tw.y * .5);
      vec3 bmx = texture2D(tM0, bx).rgb, bmz = texture2D(tM0, bz).rgb;
      rk *= mix(vec3(1.), clamp(big * 6.5, .4, 1.8), .5);
      rb += (vec3(0., -(bmx.g - .5), bmx.r - .5) * tw.x + vec3(bmz.r - .5, -(bmz.g - .5), 0.) * tw.z) * (.5 + farK * .3);
      rh = mix(rh, bmx.b * tw.x + bmz.b * tw.z + .5 * tw.y, farK * .7);` : ''}
      // bedding planes and the clay cap of the summit
      float bed = vW.y * .35 + vW.x * .04 + nzA.r * 3.;
      float strata = texture2D(tNoise, vec2(bed * .21, .37)).g;
      rk *= uCrag * (.8 + .4 * strata);
      float streak = texture2D(tNoise, vec2((vW.x + vW.z) * .05, vW.y * .004)).r;
      rk *= .7 + .6 * streak;
      if (uLK.x > 0.) { float cl = smoothstep(uLK.y - uLK.x - 1.5, uLK.y - uLK.x + 1.5, vW.y + (nzB.r - .5) * 5. + (nzA.g - .5) * 6.); rk = mix(rk, uClay * (.5 + dot(rk, vec3(.33)) * 4.) * (.8 + .4 * strata), cl * .6); }
      // soil, turf and snow from above
      vec2 g1 = vW.xz / 3.5, g2 = mat2(.8, .6, -.6, .8) * vW.xz / 11. + .3;
      float mixK = smoothstep(.35, .65, nzA.g) * .6 + farK * .4;
      vec3 so = mix(texture2D(tL1, g1).rgb, texture2D(tL1, g2).rgb, min(mixK, 1.)) * uSoil;
      vec3 sm = texture2D(tM1, g1).rgb;
      vec3 tu = mix(texture2D(tL2, g1 * .8).rgb, texture2D(tL2, g2 * .7).rgb, min(mixK + .2, 1.)) * uTurf;
      vec3 tm = texture2D(tM2, g1 * .8).rgb;
      tu *= .75 + .5 * nzA.r; so *= .8 + .4 * nzB.g;
      float wT = hb(clamp(vLy.x + (nzB.r - .5) * .7 + (nzA.r - .5) * .5, 0., 1.) * step(.001, vLy.x), tm.b);
      vec3 col = mix(so, tu, wT); vec3 gm = mix(sm, tm, wT);
      float steep = smoothstep(mix(.8, .62, farK), mix(.6, .42, farK), lN.y + (nzB.g - .5) * .25 + (nzC.b - .5) * .3 * farK);
      float wR = hb(max(steep, vLy.z), rh);
      col = mix(col, rk, wR);
      vec3 bend = mix(vec3(gm.r - .5, 0., gm.g - .5) * 1.6, rb * 2.2, wR);
      float hgt = mix(gm.b, rh, wR), rgh = mix(.92, .8, wR);
      // snow lies in the hollows first
      if (vLy.y > .001) {
        vec3 sn = texture2D(tL3, g1 * .7).rgb, nm = texture2D(tM3, g1 * .7).rgb;
        float drift = texture2D(tDeck, vW.xz * vec2(.012, .02)).g;
        float w = (vLy.y + (drift - .5) * 1.3 + (nzB.r - .5) * .35) * smoothstep(.55, .8, lN.y);
        float wS = smoothstep(.42, .62, w + (.5 - hgt) * .5);
        col = mix(col, sn * vec3(.92, .96, 1.04), wS); bend = mix(bend, vec3(nm.r - .5, 0., nm.g - .5), wS); rgh = mix(rgh, .6, wS);
      }
      // forest seen from far off: crowns packed over the slopes
      if (vLy.w > .001) {
        vec3 f1 = texture2D(tDeck, vW.xz * .011).rgb, f2 = texture2D(tDeck, vW.xz * .047 + .5).rgb;
        float crown = f2.r * .6 + f1.r * .4;
        vec3 wd = mix(uWood, uWood2, smoothstep(.35, .7, nzC.g + (f1.b - .5) * .5)) * (.25 + 1.5 * crown * crown);
        float wF = smoothstep(.3, .6, vLy.w + (nzC.b - .5) * .6 + (f1.g - .5) * .5) * smoothstep(mix(.4, .15, farK), mix(.62, .4, farK), lN.y + (f1.b - .5) * .3);
        ${fine ? `float e = .004; vec2 fu = vW.xz * .047 + .5; float fx = texture2D(tDeck, fu + vec2(e, 0.)).r - f2.r, fz = texture2D(tDeck, fu + vec2(0., e)).r - f2.r;
        bend = mix(bend, vec3(-fx, 0., -fz) * 6., wF);` : ''}
        col = mix(col, wd, wF); rgh = mix(rgh, 1., wF);
      }
      diffuseColor.rgb *= col;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;'],
      ['#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * bend * uLK.z);'],
    ],
  });
}

// ---------------------------------------------------------------- the land itself
// g(x,z) height; lay(x,y,z,ny,out) fills [turf, snow, rock, forest]; shade(x,y,z) optional brightness.
export class Land {
  constructor(S, g, o = {}) {
    this.S = S; this.g = g; this.o = o; this.G = new Geo({ aL: 4 });
    if (S.dry) return;
    need(S, ...LAND, ...LAND.map(n => n + '_n'), 'deck');
    S.k.lands.push({ x: o.cx || 0, z: o.cz || 0, r: 3000, fn: g, mat: o.mat || 'dirt', col: new THREE.Color(o.col ?? 0x8a8070) });
    S.after(() => {
      const m = landMat(S, o), mesh = new THREE.Mesh(this.G.build(), m); mesh.name = 'rcland'; mesh.receiveShadow = true; mesh.layers.set(NOREFL); mesh.frustumCulled = false;
      S.group.add(mesh); this.mesh = mesh;
    });
  }
  // A grid dense about (cx,cz) and stretching to `size`.
  grid({ cx = 0, cz = 0, size = 6000, n = 200, core = 60, lay, skip } = {}) {
    if (this.S.dry) return this;
    if (this.S.k.lo) n = Math.round(n * 0.5);
    const G = this.G, g = this.g, base = G.k, half = size / 2;
    // even spacing inside the core, growing geometrically beyond it
    const inner = 0.55, slope = core / inner * (1 - inner); let K = 4; for (let i = 0; i < 30; i++) K = Math.log(1 + (half - core) * K / slope);
    const at = i => { const u = i / n * 2 - 1, s = Math.sign(u), a = Math.abs(u); if (a < inner) return s * a / inner * core; const t = (a - inner) / (1 - inner); return s * (core + (half - core) * (Math.exp(K * t) - 1) / (Math.exp(K) - 1)); };
    const X = [], Y = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) X.push(at(i));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) Y[j * (n + 1) + i] = g(cx + X[i], cz + X[j]);
    const L = [0, 0, 0, 0], c = [1, 1, 1], W = n + 1;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const q = j * W + i, i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n, j + 1);
      const dx = (Y[j * W + i1] - Y[j * W + i0]) / (X[i1] - X[i0]), dz = (Y[j1 * W + i] - Y[j0 * W + i]) / (X[j1] - X[j0]), l = Math.hypot(dx, 1, dz);
      const x = cx + X[i], z = cz + X[j], y = Y[q];
      // hollows hold shade
      const st = Math.max(2, Math.round(n / 50)), a0 = Math.max(0, i - st), a1 = Math.min(n, i + st), b0 = Math.max(0, j - st), b1 = Math.min(n, j + st);
      const avg = (Y[j * W + a0] + Y[j * W + a1] + Y[b0 * W + i] + Y[b1 * W + i]) / 4, span = (X[a1] - X[a0]) / 2;
      const ao = clamp(1 - (avg - y) / span * 1.2, 0.45, 1.12);
      L[0] = L[1] = L[2] = L[3] = 0; lay(x, y, z, 1 / l, L);
      c[0] = c[1] = c[2] = ao;
      G.v(x, y, z, -dx / l, 1 / l, -dz / l, 0, 0, c); G.e('aL', L[0], L[1], L[2], L[3]);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (skip && skip(cx + X[i], cz + X[j])) continue;
      const a = base + j * W + i; G.i.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
    return this;
  }
  // A mass of jointed rock from y0 to y1: vertical fractures, a few ledges, weathered shoulders.
  crag(x, z, r, y0, y1, { seed = 1, sx = 1, sz = 1, ry = 0, taper = 0.25, snow = 0, turf = 0, sides = 11, bed = 0, lean = [0, 0] } = {}) {
    if (this.S.dry) return this;
    const G = this.G, R = rng(seed * 7919 + 13), lo = this.S.k.lo, n = lo ? 7 : sides, h = y1 - y0, o = R() * 100;
    const rows = clamp(Math.round(h / (bed || Math.max(0.8, r * 0.7))), 2, lo ? 4 : 14), cs = Math.cos(ry), sn = Math.sin(ry);
    const col = Array.from({ length: n }, (_, i) => ({ a: (i + R.range(-0.35, 0.35)) / n * PI * 2, k: R.range(0.7, 1.2), top: R.range(-0.06, 0.04) }));
    const ledge = Array.from({ length: rows + 1 }, () => (R() < 0.3 ? R.range(0.06, 0.16) : 0)); let inset = 1; const ins = ledge.map(l => (inset -= l * 0.6));
    const P = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows; P.push(col.map((c, i) => {
        const q = r * c.k * Math.max(0.35, ins[j]) * (1 - taper * t) * (0.86 + 0.28 * vn(o + i * 0.9, t * h / (r * 1.5))), px = Math.cos(c.a) * q * sx, pz = Math.sin(c.a) * q * sz;
        const y = y0 + h * t + (j === rows ? c.top * Math.min(h, r * 3) : (vn(o + i, j * 1.7) - 0.5) * h / rows * 0.6);
        return [x + px * cs + pz * sn + lean[0] * t, y, z - px * sn + pz * cs + lean[1] * t];
      }));
    }
    const capR = P[rows].map(p => [x + lean[0] + (p[0] - x - lean[0]) * 0.72, p[1] + r * R.range(0.08, 0.2), z + lean[1] + (p[2] - z - lean[1]) * 0.72]); P.push(capR);
    const mid = [x + lean[0] + R.range(-0.2, 0.2) * r, y1 + r * 0.28, z + lean[1] + R.range(-0.2, 0.2) * r];
    // each column keeps its own vertices so that fractures stay crisp while beds run smooth
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n, base = G.k, tone = R.range(0.85, 1.1);
      for (let j = 0; j <= rows + 1; j++) {
        const A = P[j][i], B = P[j][i2], C = P[Math.min(rows + 1, j + 1)][i], D = P[Math.max(0, j - 1)][i];
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - D[0], vy = C[1] - D[1], vz = C[2] - D[2];
        let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const s = tone * (0.6 + 0.4 * smooth(0, 0.6, j / rows)), top = j > rows;
        for (const V of [A, B]) { G.v(V[0], V[1], V[2], nx, top ? 1 : ny, nz, 0, 0, [s, s, s]); G.e('aL', top || ny > 0.6 ? turf : 0, snow, top && turf ? 0.3 : 1, 0); }
        if (j) G.q(base + j * 2 - 2, base + j * 2, base + j * 2 + 1, base + j * 2 - 1);
      }
      const m = G.v(mid[0], mid[1], mid[2], 0, 1, 0, 0, 0, [tone, tone, tone]); G.e('aL', turf, snow, turf ? 0.3 : 1, 0);
      G.i.push(base + (rows + 1) * 2, m, base + (rows + 1) * 2 + 1);
    }
    return this;
  }
  // A broken stone lying on the ground.
  stone(x, y, z, s, seed, o = {}) { const R = rng(seed + 99); return this.crag(x, z, s, y - s * 0.4, y + s * R.range(0.4, 0.9), { seed, sx: R.range(0.8, 1.5), sz: R.range(0.7, 1.1), ry: R() * 6, taper: 0.3, sides: 7, bed: s * 0.5, ...o }); }
}

// ---------------------------------------------------------------- cloud
const NOISE = `
float cH(vec2 p){ vec4 a = textureLod(tDeck, p, 3.); vec4 b = textureLod(tDeck, p * 2.3 + .37, 3.); return (a.g - .5) * 1.3 + a.r * .75 + (b.r - .5) * .3; }`;
// A rolling deck of cloud below the summit. `y` is its mean height, `amp` the height of its billows.
export function cloudDeck(S, y, { amp = 60, scale = 2600, lit = 0xfff0e0, dark = 0x50607a, gain = 1, sun = null, glow = 0.6, cover = 0, cx = 0, cz = 0, size = 9000, drift = 1 } = {}) {
  need(S, 'deck');
  const out = { y };
  S.after(() => {
    const lo = S.k.lo, n = lo ? 90 : 220, G = new Geo();
    const at = i => { const u = i / n * 2 - 1; return Math.sign(u) * (Math.abs(u) * 0.12 + Math.abs(u) ** 3 * 0.88) * size / 2; };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) G.v(at(i), 0, at(j));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; G.i.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const M = S.R.mood || S.M;
    const u = { tDeck: { value: TX.deck }, uTime: U.uTime, uSunDir: sun ? { value: new THREE.Vector3(...sun).normalize() } : U.uSunDir, uLit: { value: new THREE.Color(lit).multiplyScalar(gain) }, uDark: { value: new THREE.Color(dark) },
      uK: { value: new THREE.Vector4(1 / scale, amp * 0.6, glow, cover) }, uFogC: { value: S.R.scene.fog.color }, uFog: { value: new THREE.Vector2(M.fog, M.fall) }, uDrift: { value: drift } };
    const head = `uniform sampler2D tDeck; uniform float uTime, uDrift; uniform vec4 uK; varying vec3 vW; varying float vH; ${NOISE}
      vec2 cP(vec2 w){ return w * uK.x + vec2(uTime * .0006, uTime * .0002) * uDrift; }`;
    const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: head + `void main(){ vec4 w = modelMatrix * vec4(position, 1.); float h = cH(cP(w.xz)); vH = h; w.y += (h - .45) * uK.y; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + FOG_GLSL + head + `uniform vec3 uSunDir, uLit, uDark, uFogC; uniform vec2 uFog;
      float fine(vec2 p, float l){ vec2 w = p + (texture2D(tDeck, p * 1.7).gb - .5) * .08; return cH(p) + (textureLod(tDeck, w * 4.3, l + 1.5).r - .5) * .2 + (textureLod(tDeck, w * 11., l + 2.).r - .5) * .07 + (texture2D(tDeck, w * 7.).b - .5) * .08; }
      void main(){
        vec2 p = cP(vW.xz); vec3 V = normalize(vW - cameraPosition); float d = length(vW - cameraPosition);
        float e = .008 + d * .00001, lod = clamp(log2(d * uK.x * 3.), 0., 6.), h = fine(p, lod), hx = fine(p + vec2(e, 0.), lod), hz = fine(p + vec2(0., e), lod);
        float k = uK.y * uK.x / e * 1.3;
        vec3 N = normalize(vec3(-(hx - h) * k, 1., -(hz - h) * k));
        vec3 L = normalize(vec3(uSunDir.x, max(uSunDir.y, .12), uSunDir.z));
        // shadow cast by the billows toward the sun
        float sh = 1.; vec2 sd = normalize(L.xz + 1e-4);
        for (int i = 1; i <= ${lo ? 3 : 7}; i++) { float t = float(i) * ${lo ? '.03' : '.014'}; float rise = t / (uK.x * uK.y) * L.y / max(length(L.xz), .2); sh = min(sh, sat(1. - (cH(p + sd * t) - h - rise) * 5.)); }
        float dif = sat(dot(N, L) * .6 + .45), occ = sat(.35 + h * 1.);
        vec3 c = uDark * (.35 + .8 * occ) + uLit * dif * dif * (.15 + .85 * sh) * (.6 + .4 * occ);
        float fw = pow(sat(dot(V, L)), 6.); c += uLit * fw * uK.z * (.4 + .6 * sat(h));
        if (uK.w > 0. && h < uK.w + (texture2D(tDeck, p * 5.).b - .5) * .3) discard;
        float f = min(.97, fogAmt(vW - cameraPosition, uFog.x, uFog.y)); f = max(f, smoothstep(2500., 4400., d));
        gl_FragColor = vec4(mix(c, uFogC, f), 1.); }` });
    const o = S.add(fxMesh(G.build(), m, 0)); o.position.set(cx, y, cz); out.u = u; out.mesh = o;
  });
  return out;
}
// Soft banks of mist hanging in the air. list: [x, y, z, w, h]
export function wisps(S, list, { c = 0xc8d0e0, a = 0.35, drift = 2 } = {}) {
  need(S, 'deck');
  S.after(() => {
    const G = new Geo({ aW: 4 }), R = rng(5);
    for (const [x, y, z, w, h] of list) { const s = R(), b = G.k; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { G.v(x, y, z, 0, 0, 1, i, j); G.e('aW', w, h, s, 0); } G.q(b, b + 1, b + 2, b + 3); }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tDeck: { value: TX.deck }, uTime: U.uTime, uC: { value: new THREE.Color(c) }, uA: { value: new THREE.Vector2(a, drift) } },
      vertexShader: `attribute vec4 aW; uniform float uTime; uniform vec2 uA; varying vec2 vU; varying float vS; varying float vF;
        void main(){ vU = uv; vS = aW.z; vec3 c = position; c.x += sin(uTime * .05 + aW.z * 40.) * uA.y * 10.;
        vec3 toC = cameraPosition - c; float d = length(toC); vec3 r = normalize(vec3(toC.z, 0., -toC.x));
        vF = smoothstep(aW.x * .3, aW.x * 1.5, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(c + r * uv.x * aW.x + vec3(0., uv.y * aW.y, 0.), 1.); }`,
      fragmentShader: `uniform sampler2D tDeck; uniform vec3 uC; uniform vec2 uA; uniform float uTime; varying vec2 vU; varying float vF; varying float vS;
        void main(){ vec2 p = vU * vec2(.35, .18) + vS * 7. + vec2(uTime * .004, 0.); float n = texture2D(tDeck, p).g * .6 + texture2D(tDeck, p * 2.7).b * .4;
        float m = (1. - smoothstep(.2, 1., length(vU))) ; float al = smoothstep(.35, .75, n + m * .35 - .1) * m * uA.x * vF;
        gl_FragColor = vec4(uC * (.8 + .3 * (vU.y * .5 + .5)), al); }` });
    S.add(fxMesh(G.build(), m, 2));
  });
}

// ---------------------------------------------------------------- growth
// Conifers over a wide area, gathered into one draw.
export function conifers(S, n, x0, z0, x1, z1, g, { s = 1.5, avoid, tint = 0x8a9a88, seed = 3, near = 0, cx = 0, cz = 0 } = {}) {
  if (S.dry) return; const k = S.k, R = rng(seed), ch = k.chunk; k.chunk = 1e7;
  const m = Math.round(n * Math.max(0.35, S.dens)), c = new THREE.Color();
  for (let i = 0; i < m; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), sc = s * R.range(0.7, 1.35), v = R.range(0.7, 1.15);
    if (avoid?.(x, z)) continue;
    const y = g(x, z); if (Math.abs(g(x + 4, z) - y) + Math.abs(g(x, z + 4) - y) > 7) continue;
    k.far = Math.hypot(x - cx, z - cz) > near; c.set(tint).multiplyScalar(v);
    pine(k, R, x, z, sc, y - 0.5, c.getHex());
  }
  k.far = false; k.chunk = ch;
}
// Grass in clumps that stir in the wind. kinds picks among tall seeding grass (0), turf (1), dry stalks (2) and weeds (3).
export function meadow(S, n, x0, z0, x1, z1, g, { avoid, h = 0.7, c = 0xffffff, c2 = c, kinds = [0, 1, 1, 2], seed = 4, wind = 1, patchy = 0.35 } = {}) {
  if (S.dry) return; need(S, 'grass');
  const R = rng(seed), G = new Geo(), A = new THREE.Color(c), B = new THREE.Color(c2), C = new THREE.Color(), m = Math.round(n * (S.k.lo ? 0.35 : 1) * Math.min(1, S.dens + 0.2));
  for (let i = 0; i < m; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), f = fbm(x * 0.12 + seed, z * 0.12, 2), q = R(), kd = R.pick(kinds), sc = R.range(0.6, 1.35), a0 = R() * 3;
    if (q > smooth(patchy - 0.15, patchy + 0.2, f) || avoid?.(x, z)) continue;
    const y = g(x, z) - 0.04, hh = h * sc * (0.7 + f * 0.6) * (kd === 1 ? 0.7 : 1) * (S.k.lo ? 1.2 : 1), w = hh * 0.75;
    C.copy(A).lerp(B, clamp((fbm(x * 0.05, z * 0.05 + 9, 2) - 0.35) * 3 + R.range(-0.3, 0.3), 0, 1)).multiplyScalar(R.range(0.8, 1.15));
    const lo = [C.r * 0.4, C.g * 0.4, C.b * 0.4], hi = [C.r, C.g, C.b];
    for (let j = 0; j < (S.k.lo ? 2 : 3); j++) {
      const a = a0 + j * (S.k.lo ? 1.57 : 1.05), dx = Math.cos(a) * w, dz = Math.sin(a) * w, u0 = kd / 4 + 0.004, u1 = kd / 4 + 0.246, b = G.k;
      G.v(x - dx, y, z - dz, 0, 1, 0, u0, 0.995, lo); G.v(x + dx, y, z + dz, 0, 1, 0, u1, 0.995, lo); G.v(x + dx * 1.1, y + hh, z + dz * 1.1, 0, 1, 0, u1, 0.005, hi); G.v(x - dx * 1.1, y + hh, z - dz * 1.1, 0, 1, 0, u0, 0.005, hi);
      G.q(b, b + 1, b + 2, b + 3);
    }
  }
  S.after(() => {
    const mat = patch(new THREE.MeshStandardMaterial({ map: TX.grass, alphaTest: 0.4, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 'leaf', {
      key: 'rcgrass' + wind, sss: true, macro: 0.2, vpars: 'uniform float uTime;\n',
      vmain: `{ float t = 1. - uv.y; float ph = position.x * .23 + position.z * .17; float gust = sin(uTime * 1.4 - ph) * .6 + sin(uTime * 3.1 + ph * 3.7) * .2 + .3; transformed.x += gust * ${(0.1 * wind).toFixed(3)} * t * t; transformed.z += gust * ${(0.05 * wind).toFixed(3)} * t * t; }`,
      frag: [['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'],
        ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ngSss = vec4(.6, .55, .2, .8); gSssN = normal; gThru = .7;']],
    });
    const o = new THREE.Mesh(G.build(), mat); o.name = 'rcgrass'; o.receiveShadow = true; S.group.add(o);
  });
}
