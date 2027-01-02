// Landmarks seen from afar: Urithiru, the palace and windblades of Kholinar, and the mass of distant cities.
import * as THREE from './three.js';
import { lib, loadTex } from './models.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE } from './light.js';
import { col, tint, mixc, ss, gn, rng } from './out-kit.js';
import { moodU } from './out-mats.js';
import { crag } from './out-land.js';
import { dome } from './out-build.js';

const TAU = Math.PI * 2;

/**
 * Masonry for large or distant buildings, with rows of windows drawn per pixel.
 * uv = (metres along the wall, metres up the wall); BLANK leaves a face without windows.
 */
export async function facadeMat(O, key = 'facade', { bay = 4, storey = 5, win = [0.4, 0.55], lit = 0.4, glow = [1.0, 0.62, 0.3], day = 0.15, tex = 'ashlar', strata = 0, fog = 1 } = {}) {
  if (O.mats[key]) return O.mats[key];
  const U = moodU(O), t = await loadTex(tex, true), avg = new THREE.Color().setRGB(...lib.avg[tex], THREE.SRGBColorSpace), f = v => (+v).toFixed(3);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); m.userData.raw = true; m.userData.albedo = [0.9, 0.9, 0.9];
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { tF: { value: t }, tNz: { value: lib.noise }, uNight: U.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMW; varying vec2 vMU; varying vec3 vMN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMW = (modelMatrix*vec4(position, 1.0)).xyz; vMU = uv; vMN = normalize(mat3(modelMatrix)*objectNormal);');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tF, tNz; uniform float uNight; varying vec3 vMW; varying vec2 vMU; varying vec3 vMN;' + LIGHT_PARS + '\nfloat mh(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }')
      .replace('#include <map_fragment>', `
      vec3 wP = vMW, wN = normalize(vMN); vec4 fld = vec4(0.0);
      vec2 q = abs(wN.y) > 0.7 ? wP.xz : vec2(wP.x + wP.z, -wP.y);
      vec3 tc = texture2D(tF, q/9.0).rgb/vec3(${f(avg.r)}, ${f(avg.g)}, ${f(avg.b)});
      vec3 nz = texture2D(tNz, q*0.013).rgb, nz2 = texture2D(tNz, vec2(q.x*0.08, q.y*0.006)).rgb;
      vec3 alb = vColor.rgb*mix(vec3(1.0), clamp(tc, 0.4, 1.8), 0.6)*(0.82 + 0.36*nz.r)*(0.88 + 0.24*nz2.g);
      ${strata ? `float sb = texture2D(tNz, vec2(q.x*0.002, wP.y*0.02 + nz.g*0.05)).r; alb *= mix(vec3(0.86, 0.8, 0.78), vec3(1.12, 1.04, 0.94), smoothstep(0.35, 0.65, sb));` : ''}
      // courses of tile and weathering on roofs
      if (wN.y > 0.25 && vMU.y < -500.0) {
        vec2 along = normalize(vec2(-wN.z, wN.x) + 1e-4); float sl = 1.0 - wN.y;
        vec2 rq = vec2(dot(wP.xz, along), wP.y/max(sqrt(max(1.0 - wN.y*wN.y, 0.0)), 0.2));
        float px = fwidth(rq.y)*2.5, fadeR = 1.0 - smoothstep(0.3, 1.0, px);
        float row = floor(rq.y*2.5), tileH = mh(vec2(floor(rq.x*1.6 + row*0.5), row));
        float pitched = smoothstep(0.03, 0.1, sl);
        alb *= mix(1.0, (0.82 + 0.3*tileH)*(0.8 + 0.25*fract(rq.y*2.5)), fadeR*pitched);
        vec3 st = texture2D(tNz, wP.xz*0.09).rgb; alb *= 0.8 + 0.4*st.r; alb = mix(alb, alb*vec3(0.85, 0.95, 0.8), smoothstep(0.55, 0.7, st.g)*0.6);
      }
      float wm = 0.0, on = 0.0;
      if (vMU.y > -500.0 && abs(wN.y) < 0.6) {
        vec2 cellS = vec2(${f(bay)}, ${f(storey)}), c = vMU/cellS, id = floor(c), u = fract(c) - 0.5;
        vec2 aa = fwidth(c)*0.75 + 1e-4; vec2 hs = vec2(${f(win[0] / 2)}, ${f(win[1] / 2)});
        // round-headed openings
        vec2 e = vec2(u.x/hs.x, u.y/hs.y); float inside = max(abs(e.x), abs(e.y)); if (e.y > 0.3) inside = max(abs(e.x), length(vec2(e.x, (e.y - 0.3)/0.7)));
        float w1 = max(aa.x/hs.x, aa.y/hs.y); wm = 1.0 - smoothstep(1.0 - w1, 1.0 + w1, inside);
        float hsh = mh(id + floor(wP.xz*0.05)*7.0), grp = mh(floor(id/vec2(4.0, 1.0)) + 3.1);
        on = step(1.0 - ${f(lit)}, hsh*0.6 + grp*0.4)*(0.5 + hsh);
        // far off, windows melt into their average
        float melt = smoothstep(0.25, 0.7, max(aa.x, aa.y)); float avgW = ${f(win[0] * win[1] * 0.9)};
        wm = mix(wm, avgW, melt); on = mix(on*wm, avgW*${f(lit)}, melt);
        float band = (1.0 - smoothstep(0.0, 0.06 + aa.y, abs(fract(c.y) ))) *(1.0 - melt); alb *= 1.0 - band*0.25;
      }
      diffuseColor.rgb = mix(alb, vec3(0.03, 0.03, 0.035), wm*0.85);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.88, 0.3, wm);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vec3(${glow.map(f).join()}) * on * mix(${f(day)}, 3.2, uNight);`);
    fs = litShader(fs, false).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${BOUNCE}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vColor.a; reflectedLight.indirectSpecular *= vColor.a*0.6; reflectedLight.directDiffuse *= mix(1.0, vColor.a, 0.5);')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
      { float fd = fogDensity*${f(fog)}; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fd*fd*vFogDepth*vFogDepth)); }
      #endif`);
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['facade', key, bay, storey, win, lit, glow, day, tex, strata, fog].join();
  return (O.mats[key] = m);
}
export const BLANK = [0, -1000];

/** Scale of the current frame, so that windows keep their size in metres. */
const scaleOf = g => Math.hypot(g.m.elements[0], g.m.elements[1], g.m.elements[2]);

/** Round or many-sided tower stage with windows. */
export function drum(g, key, x, y, z, r0, r1, h, c, { seg = 16, win = true, cap = true, a0 = 0, a1 = TAU, sz = 1, ao = 0.75, flat = false } = {}) {
  const s = scaleOf(g), full = a1 - a0 > 6.28, n = full ? seg : seg + 1, P = [];
  for (const [r, yy] of [[r0, 0], [r1, h]]) P.push(Array.from({ length: n }, (_, i) => { const a = a0 - ((a1 - a0) * i) / seg; return [x + Math.cos(a) * r, y + yy, z + Math.sin(a) * r * sz]; }));
  const circ = ((r0 + r1) / 2) * (a1 - a0);
  g.grid(key, P, c, { close: full, flat, uv: (i, j) => (win ? [(i / seg) * circ * s, j * h * s] : BLANK), ao: (i, j) => (j ? 1 : ao) });
  if (cap && full) g.grid(key, [P[1], P[1].map(() => [x, y + h, z])], c, { close: true, uv: () => BLANK, n: () => [0, 1, 0] });
}
/** Block with windows on its four sides. */
export function block(g, key, w, h, d, x, y, z, c, { win = true, taper = 0, ao = 0.7, roofC } = {}) {
  const s = scaleOf(g), b = g.buf(key), C = col(c), hw = w / 2, hd = d / 2, tw = hw - taper, td = hd - taper;
  const cs = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; let run = (x * 7.3 + z * 3.1) % 50;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4], L = (i % 2 ? d : w), nx = (ax + bx) / 2, nz = (az + bz) / 2, o = b.n, ny = taper / h;
    const uv = (u, v) => (win ? [u * s, v * s] : BLANK);
    g.v(b, x + ax * hw, y, z + az * hd, nx, ny, nz, C, ao, ...uv(run, 0)); g.v(b, x + bx * hw, y, z + bz * hd, nx, ny, nz, C, ao, ...uv(run + L, 0));
    g.v(b, x + bx * tw, y + h, z + bz * td, nx, ny, nz, C, 1, ...uv(run + L, h)); g.v(b, x + ax * tw, y + h, z + az * td, nx, ny, nz, C, 1, ...uv(run, h));
    b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); run += L;
  }
  const o = b.n, RC = roofC ? col(roofC) : tint(C, 0.85); for (const [ax, az] of cs) g.v(b, x + ax * tw, y + h, z + az * td, 0, 1, 0, RC, 1, ...BLANK); b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
/** Runs fn and leaves whatever it drew without windows. */
export function solid(g, key, fn) { const b = g.buf(key), s = b.n; fn(); for (let i = s; i < b.n; i++) { b.uv[i * 2] = 0; b.uv[i * 2 + 1] = -1000; } }
export const turn = (g, key, prof, x, y, z, c, seg = 12, o) => solid(g, key, () => g.lathe(key, prof, x, y, z, c, seg, o));

export async function markMats(O) {
  await Promise.all([facadeMat(O, 'tower', { bay: 5, storey: 6, win: [0.45, 0.6], lit: 0.45, glow: [1.0, 0.72, 0.42], day: 0.25, tex: 'bands', strata: 1, fog: 0.55 }),
    facadeMat(O, 'facade', { bay: 3.2, storey: 3.6, win: [0.38, 0.5], lit: 0.4, fog: 0.7 }), facadeMat(O, 'palace', { bay: 5, storey: 8, win: [0.35, 0.62], lit: 0.55, fog: 0.6, day: 0.2 })]);
}

const tierR = t => 100 - t * 6.2 - t * t * 0.22;
/** Urithiru: ten great circular tiers, each eighteen storeys, stepping up to a crown. Front toward +z. About 200 m across at scale 1. */
export function urithiru(g, { lo = false } = {}) {
  const K = 'tower', R = rng(77), seg = lo ? 40 : 72, stone = col('#b4a898'), dark = col('#8a8074');
  let y = 0; const A0 = Math.PI / 2 + 2.2, A1 = A0 + 4.4; // open toward the back, where it joins the mountain
  // plinth sunk into the peak
  turn(g, K, [[135, -60], [114, -10], [106, 0], [0, 0]], 0, 0, 0, dark, seg, { sz: 0.85 });
  for (let t = 0; t < 10; t++) {
    const r = tierR(t), h = t === 0 ? 22 : 17, c = mixc(stone, t % 2 ? '#bcae9c' : '#a89c8e', 0.6), rn = t < 9 ? tierR(t + 1) : 14;
    // three bands of galleries per tier, parted by string courses
    for (let b = 0; b < 3; b++) {
      const bh = h / 3, rr = r - b * 0.5;
      drum(g, K, 0, y + b * bh, 0, rr, rr - 0.3, bh - 0.9, c, { seg, cap: false, a0: A0, a1: A1, sz: 0.85, ao: 0.7 });
      drum(g, K, 0, y + (b + 1) * bh - 0.9, 0, rr + 0.9, rr + 0.9, 0.9, tint(c, 1.1), { seg, cap: false, win: false, a0: A0, a1: A1, sz: 0.85 });
    }
    // terrace on top, with a parapet and planted beds
    const ring = (rr, yy) => Array.from({ length: seg + 1 }, (_, i) => { const a = A0 - ((A1 - A0) * i) / seg; return [Math.cos(a) * rr, yy, Math.sin(a) * rr * 0.85]; });
    g.grid(K, [ring(r, y + h), ring(r - 1.5, y + h), ring(Math.max(1, rn - 3), y + h)], c, { uv: () => BLANK, n: () => [0, 1, 0], c: (i, j) => (j === 0 ? tint(c, 1.05) : (i * 7 + t * 3) % 11 < 5 ? col('#5e6a40') : tint(c, 0.9)), ao: (i, j) => (j === 2 ? 0.6 : 1) });
    drum(g, K, 0, y + h, 0, r - 0.2, r - 0.2, 1.3, tint(c, 1.05), { seg, cap: false, win: false, a0: A0, a1: A1, sz: 0.85 });
    // buttress ribs and balconies
    const ribs = lo ? 12 : 22 - t;
    for (let i = 0; i <= ribs; i++) {
      const a = A0 - ((A1 - A0) * i) / ribs, px = Math.cos(a) * r, pz = Math.sin(a) * r * 0.85, ry = Math.atan2(Math.cos(a), Math.sin(a) / 0.85);
      g.in(px, y, pz, ry, g => { block(g, K, i % 4 === 0 ? 4 : 1.8, h + (i % 4 === 0 ? 5 : 1.5) - (i % 8 === 0 && t % 2 === 0 ? 0 : 3), 3, 0, 0, 0.3, tint(c, 0.95), { win: false, taper: 0.4 }); if (i % 8 === 0 && t % 2 === 0) turn(g, K, [[2.2, h + 5], [1.6, h + 7], [0, h + 9]], 0, 0, 0.3, tint(c, 1.05), 8); });
      if (!lo && i < ribs && R() < 0.3) { const a2 = a - (A1 - A0) / ribs / 2; g.in(Math.cos(a2) * r, y + h / 3, Math.sin(a2) * r * 0.85, ry, g => block(g, K, 6, 1, 4, 0, 0, 1.5, tint(c, 1.1), { win: false })); }
    }
    y += h;
  }
  // the sheer back
  for (const a of [A0, A0 - (A1 - A0)]) { let yy = 0; for (let t = 0; t < 10; t++) { const r = tierR(t), h = t === 0 ? 22 : 17, px = Math.cos(a) * r, pz = Math.sin(a) * r * 0.85; g.in(px / 2, yy, pz / 2, Math.atan2(-pz, px), g => block(g, K, Math.hypot(px, pz), h, 2, 0, 0, 0, dark, { win: true })); yy += h; } }
  // crown
  drum(g, K, 0, y, 0, 26, 24, 10, stone, { seg: 24 }); y += 10;
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; turn(g, K, [[2.6, y - 10], [2.2, y + 4], [2.8, y + 5], [0, y + 9]], Math.cos(a) * 27, 0, Math.sin(a) * 27, stone, 8); }
  drum(g, K, 0, y, 0, 12, 10, 14, stone, { seg: 20 }); turn(g, K, [[12, y + 14], [12.5, y + 16], [8, y + 17], [6, y + 24], [2, y + 30], [0, y + 44]], 0, 0, 0, tint(stone, 1.1), 16);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; turn(g, K, [[1.6, y], [1.2, y + 12], [0, y + 20]], Math.cos(a) * 13, 0, Math.sin(a) * 13, stone, 6); }
  // grand stair and gate on the front
  for (let i = 0; i < 6; i++) block(g, K, 30 - i * 2, 2, 6, 0, -10 + i * 2, 85 + 30 - i * 5, tint(stone, 0.95), { win: false });
  for (const s of [-1, 1]) { drum(g, K, s * 20, -10, 92, 7, 6, 44, stone, { seg: 12 }); turn(g, K, [[7.5, 34], [7.5, 36], [4, 40], [0, 52]], s * 20, 0, 92, tint(stone, 1.1), 12); }
  // the ten Oathgate platforms spread before it
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i - 4.5) * 0.3, d = 150 + (i % 2) * 14, px = Math.cos(a) * d, pz = Math.sin(a) * d * 0.85; turn(g, K, [[14, -40], [12, -11], [12.5, -10.5], [12.5, -10], [0, -10]], px, 0, pz, dark, 14); drum(g, K, px, -10, pz, 3.5, 3.5, 4, stone, { seg: 10 }); turn(g, K, [[4, -6], [0, -2.5]], px, 0, pz, tint(stone, 1.1), 10);
    g.in(px * 0.8, -30, pz * 0.8, Math.atan2(px, pz), g => block(g, K, 5, 19.5, d * 0.35, 0, 0, 0, dark, { win: false })); }
}

/** A windblade: a tall curved fin of striated rock. Runs along x. */
export function windblade(g, { len = 80, h = 50, th = 5, bend = 14, seed = 1, lo = false, c } = {}) {
  const n = lo ? 14 : 28, m = lo ? 5 : 10, P = [], R = rng(seed), ph = R() * 6, pk = R.range(0.35, 0.65);
  const spine = t => [ (t - 0.5) * len, Math.sin(t * 2.6 + ph) * bend ];
  const top = t => h * Math.max(0, Math.sin(Math.PI * (t < pk ? (t / pk) * 0.5 : 0.5 + ((t - pk) / (1 - pk)) * 0.5))) ** 0.8 * (0.85 + 0.25 * gn(t * 6, seed)) ;
  // one closed section per station: up one face and down the other
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, z] = spine(t), [x2, z2] = spine(t + 0.01), l = Math.hypot(x2 - x, z2 - z), nx = -(z2 - z) / l, nz = (x2 - x) / l, H = top(t), row = [];
    for (let j = 0; j <= m * 2; j++) { const s = j <= m ? 1 : -1, v = j <= m ? j / m : 2 - j / m, w = th * (1 - v) ** 0.8 * (0.4 + 0.6 * Math.sin(Math.PI * t)) * (1 + 0.25 * gn(t * 12 + seed, v * 5)) + th * 0.5 * (1 - ss(0, 0.2, v)), lean = v * v * th * 1.5;
      row.push([x + nx * (s * w + lean), v * H - 4, z + nz * (s * w + lean)]); }
    P.push(row);
  }
  // rows run along x; within a row we climb the +n face first
  g.grid('crag', P, c || [1, 1, 1], { flip: true, uv: () => [0, 1], ao: (i, j) => 0.6 + 0.4 * (1 - Math.abs(i - m) / m) });
}

function spire(g, K, x, y, z, r, h, c, roof, { seg = 12, lo = false } = {}) {
  drum(g, K, x, y, z, r * 1.15, r, h * 0.62, c, { seg, cap: false });
  turn(g, K, [[r, h * 0.62], [r * 1.3, h * 0.64], [r * 1.3, h * 0.67], [r * 0.8, h * 0.67]], x, y, z, tint(c, 1.08), seg);
  drum(g, K, x, y + h * 0.67, z, r * 0.78, r * 0.72, h * 0.13, c, { seg, cap: false });
  turn(g, K, [[r * 0.95, h * 0.8], [r * 0.6, h * 0.86], [r * 0.25, h * 0.95], [0, h * 1.12]], x, y, z, roof, seg);
  if (!lo) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; turn(g, K, [[r * 0.14, h * 0.66], [r * 0.12, h * 0.72], [0, h * 0.78]], x + Math.cos(a) * r * 1.18, y, z + Math.sin(a) * r * 1.18, tint(c, 1.05), 5); }
}

/** The palace of Kholinar on its rock, among the windblades. About 200 m across. */
export function kholinar(g, { lo = false, blades = true } = {}) {
  const K = 'palace', R = rng(12), c = col('#c8b8a0'), roof = col('#4a5a78'), seg = lo ? 8 : 14;
  g.in(0, -10, 0, 0, g => crag(g, { r: 62, h: 42, top: 0.82, seed: 5, seg: lo ? 20 : 36, rings: lo ? 8 : 14, beds: 6, crown: 1, rough: 0.15, sink: 10, sz: 0.8 }));
  const y = 30;
  // curtain wall and drum towers
  drum(g, K, 0, y - 6, 0, 50, 48, 16, tint(c, 0.9), { seg: 24, sz: 0.8, flat: false });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; spire(g, K, Math.cos(a) * 48, y - 8, Math.sin(a) * 38.4, 5, R.range(30, 40), tint(c, 0.95), roof, { seg: lo ? 6 : 10, lo: true }); }
  // halls stepping inward
  block(g, K, 64, 18, 34, 0, y + 8, 0, c); block(g, K, 30, 16, 56, 0, y + 8, 0, tint(c, 0.96));
  g.in(0, y + 26, 0, Math.PI / 2, g => solid(g, K, () => g.prism(K, [[-18, 0], [18, 0], [0, 10]], -33, 33, roof)));
  block(g, K, 36, 16, 26, 0, y + 26, 0, tint(c, 1.04));
  drum(g, K, 0, y + 42, 0, 13, 12.5, 10, c, { seg: 20 });
  solid(g, K, () => dome(g, K, 0, y + 52, 0, 13, roof, { h: 1.25, seg: lo ? 12 : 20, finial: false }));
  turn(g, K, [[2.5, y + 67], [2, y + 74], [0, y + 92]], 0, 0, 0, col('#b89a58'), 8);
  const S = [[-20, -14, 6, 78], [20, -14, 6, 70], [-20, 14, 5.5, 62], [20, 14, 5.5, 66], [0, -30, 7, 96], [-34, 0, 4.5, 48], [34, 0, 4.5, 52], [0, 30, 4, 40]];
  for (const [x, z, r, h] of S) spire(g, K, x, y + 6, z, r, h, tint(c, R.range(0.95, 1.05)), roof, { seg, lo });
  if (!lo) for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) g.in(i * 12, y + 8, s * 19, 0, g => block(g, K, 2, 16, 5, 0, 0, 0, tint(c, 0.92), { win: false, taper: 0.6 }));
  if (blades) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + R() * 0.4, d = R.range(85, 130); g.in(Math.cos(a) * d, -6, Math.sin(a) * d, -a + R.range(0.6, 1.4), g => windblade(g, { len: R.range(60, 110), h: R.range(30, 60), th: R.range(4, 7), bend: R.range(8, 20), seed: i + 3, lo })); }
}

/** A great domed temple or palace for other cities. */
export function temple(g, { c = '#c0a888', roof = '#a87840', kind = 'azir', lo = false } = {}) {
  const K = 'palace', C = col(c), seg = lo ? 12 : 24;
  if (kind === 'azir') {
    for (let i = 0; i < 3; i++) block(g, K, 110 - i * 22, 12, 110 - i * 22, 0, i * 12 - 4, 0, tint(C, 0.9 + i * 0.05));
    drum(g, K, 0, 32, 0, 30, 30, 14, C, { seg }); solid(g, K, () => dome(g, K, 0, 46, 0, 31, roof, { seg, h: 1.05, finial: false }));
    turn(g, K, [[3, 77], [1.5, 84], [3, 87], [0, 100]], 0, 0, 0, roof, 8);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785, x = Math.cos(a) * 52, z = Math.sin(a) * 52; drum(g, K, x, 0, z, 11, 10, 34, C, { seg: 12 }); solid(g, K, () => dome(g, K, x, 34, z, 11, roof, { seg: 12, onion: true, finial: false })); const b = a + 0.785; drum(g, K, Math.cos(b) * 62, 0, Math.sin(b) * 62, 4, 3, 60, C, { seg: 8 }); solid(g, K, () => dome(g, K, Math.cos(b) * 62, 60, Math.sin(b) * 62, 4.5, roof, { seg: 8, onion: true, finial: false })); }
  } else {
    block(g, K, 50, 34, 90, 0, -4, 0, C); g.in(0, 30, 0, 0, g => solid(g, K, () => g.prism(K, [[-27, 0], [27, 0], [0, 22]], -46, 46, roof)));
    for (const s of [-1, 1]) spire(g, K, s * 24, -4, 44, 9, 95, C, roof, { seg: lo ? 8 : 12, lo });
    drum(g, K, 0, 30, -10, 16, 16, 22, C, { seg }); solid(g, K, () => dome(g, K, 0, 52, -10, 17, roof, { seg, h: 1.2, finial: false })); turn(g, K, [[2, 71], [0, 90]], 0, 0, -10, C, 6);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { block(g, K, 4, 26, 4, s * 30, -4, -38 + i * 14, tint(C, 0.92), { win: false, taper: 1 }); turn(g, K, [[1.6, 22], [0, 30]], s * 30, 0, -38 + i * 14, C, 4); }
  }
}

/** A hipped roof over a w by d plan, ridge along the longer side. */
function hip(g, K, w, d, y, rise, c, o = 0.4) {
  const hw = w / 2 + o, hd = d / 2 + o, along = w >= d, rx = along ? hw - hd * 0.8 : 0, rz = along ? 0 : hd - hw * 0.8;
  const A = [-hw, y, hd], B = [hw, y, hd], C = [hw, y, -hd], D = [-hw, y, -hd], P = [-rx, y + rise, along ? 0 : rz], Q = [rx, y + rise, along ? 0 : -rz];
  solid(g, K, () => {
    if (along) { g.quad(K, A, B, Q, P, c, 0.8, 1); g.quad(K, C, D, P, Q, c, 0.8, 1); g.tri(K, B, C, Q, c, 0.9); g.tri(K, D, A, P, c, 0.9); }
    else { g.quad(K, B, C, Q, P, c, 0.8, 1); g.quad(K, D, A, P, Q, c, 0.8, 1); g.tri(K, A, B, P, c, 0.9); g.tri(K, C, D, Q, c, 0.9); }
  });
}
/** A gabled roof with overhanging eaves and walled ends. */
function gable(g, K, w, d, y, rise, c, wall, o = 0.4) {
  g.in(0, 0, 0, w > d ? Math.PI / 2 : 0, g => {
    const hw = Math.min(w, d) / 2, hd = Math.max(w, d) / 2, e = hw + o, f = hd + o, lo = y - (o * rise) / hw;
    solid(g, K, () => {
      g.quad(K, [e, lo, f], [e, lo, -f], [0, y + rise, -f], [0, y + rise, f], c, 0.8, 1); g.quad(K, [-e, lo, -f], [-e, lo, f], [0, y + rise, f], [0, y + rise, -f], c, 0.8, 1);
      g.tri(K, [-hw, y, hd], [hw, y, hd], [0, y + rise, hd], wall); g.tri(K, [hw, y, -hd], [-hw, y, -hd], [0, y + rise, -hd], wall);
    });
  });
}
/** One distant house for filling out a city. */
export function farHouse(g, R, x, y, z, ry, { w = 9, d = 9, h = 10, c = '#b0a490', roof = '#6a5a50', kind = 'flat', fine = false } = {}) {
  const K = 'facade';
  g.in(x, y, z, ry, g => {
    block(g, K, w, h + 4, d, 0, -4, 0, c, { roofC: tint(c, 0.62), ao: 0.55 });
    if (fine) block(g, K, w + 0.3, 0.35, d + 0.3, 0, h - 0.35, 0, tint(c, 1.08), { win: false, ao: 0.7, roofC: tint(c, 0.62) });
    const rise = Math.min(w, d) * (0.3 + ((x * 0.37 + z * 0.11) % 1 + 1) % 1 * 0.15);
    if (kind === 'dome') { const r = Math.min(w, d) * 0.36; drum(g, K, 0, h, 0, r, r, 1.2, c, { seg: 8, cap: false }); solid(g, K, () => dome(g, K, 0, h + 1.2, 0, r * 1.04, roof, { seg: 8, finial: false })); }
    else if (kind === 'gable') gable(g, K, w, d, h, rise, roof, c);
    else if (kind === 'hip') hip(g, K, w, d, h, rise, roof);
    else if (kind === 'slope') g.in(0, 0, 0, -Math.PI / 2, g => solid(g, K, () => {
      // the curved storm back of a Rosharan house
      const P = (fine ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.45, 1]).map(t => [-d / 2 - 0.2 + t * (d + 0.4), h + Math.sin(t * 1.5708) * Math.min(3.2, d * 0.35)]);
      g.prism(K, [[-d / 2 - 0.2, h - 0.1], [d / 2 + 0.2, h - 0.1], ...P.slice().reverse().slice(0, -1)], -w / 2 - 0.2, w / 2 + 0.2, roof, { side: roof });
    }));
    else if (kind === 'tower') { drum(g, K, 0, h, 0, w * 0.3, w * 0.26, h * 0.8, c, { seg: 8 }); turn(g, K, [[w * 0.34, h * 1.8], [0, h * 1.8 + w * 0.9]], 0, 0, 0, roof, 8); }
    else {
      if (fine) for (const [bw, bd, bx, bz] of [[w, 0.4, 0, d / 2 - 0.2], [w, 0.4, 0, -d / 2 + 0.2], [0.4, d, w / 2 - 0.2, 0], [0.4, d, -w / 2 + 0.2, 0]]) block(g, K, bw, 0.8, bd, bx, h, bz, tint(c, 1.05), { win: false });
      if (R() < 0.5) block(g, K, w * 0.5, 3.2, d * 0.5, w * 0.15, h, 0, tint(c, 0.95), { roofC: tint(c, 0.6) });
    }
    if (fine) {
      if (kind !== 'dome' && kind !== 'tower' && R() < 0.6) block(g, K, 0.9, rise + 1.2, 0.9, w * 0.25, h, d * 0.1, tint(c, 0.8), { win: false });
      // a lower wing
      if (R() < 0.35) { const ww = w * 0.5, wd = d * 0.6, wh = h * 0.6; block(g, K, ww, wh + 4, wd, w / 2 + ww / 2 - 0.2, -4, 0, tint(c, 0.93), { ao: 0.55, roofC: tint(c, 0.6) }); if (kind === 'gable' || kind === 'hip') g.in(w / 2 + ww / 2 - 0.2, 0, 0, 0, g => hip(g, K, ww, wd, wh, 1.6, tint(roof, 0.9), 0.3)); }
    }
  });
}
