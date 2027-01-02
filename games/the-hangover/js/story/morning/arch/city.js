// Outdoors: casino towers, the skyline, mountains, terrain and streets.
// From `medium` up the city itself is built by skyline.js; what is here serves the lighter tiers.
import * as THREE from '../../../../vendor/three.js';
import { random } from '../../../core/math.js';
import { canvas, canvasTex, text, SERIF, SANS } from './art.js';
import { fbm, fbm2, ridged, noise2, dataTex, normalTex } from './mats.js';
import { geo } from './kit.js';
import * as S from './skyline.js';

const PI = Math.PI, TAU = PI * 2;

// ---------------------------------------------------------------- facade textures (shared across places)
const FAC = {
  // wall, glass, style
  gold: ['#c89a48', '#8a6020', 'band'], cream: ['#e4d8c0', '#4a5a68', 'punched'], white: ['#e8e8e4', '#3a5068', 'fins'], blue: ['#5a7898', '#2a4464', 'curtain'],
  bronze: ['#6a5040', '#2a2420', 'curtain'], rose: ['#d8b0a0', '#4a4048', 'punched'], teal: ['#4a8a88', '#1e4448', 'band'], dark: ['#2a2c30', '#14161a', 'curtain'],
  sand: ['#cbb48c', '#5a5048', 'punched'], silver: ['#b8c0c8', '#506070', 'fins'],
};
const KEYS = Object.keys(FAC), GRID = 4;
let facSheet = null;
// Every facade style in one sheet, so that a whole skyline is a single draw call.
function facadeSheet(size) {
  if (facSheet?.size === size) return facSheet;
  const S = size * GRID, A = canvas(S, S), E = canvas(S, S), a = A.getContext('2d'), e = E.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  KEYS.forEach((kind, idx) => {
    const [wall, glass, style] = FAC[kind], r = random(kind.length * 977 + kind.charCodeAt(1)), N = 8, c = size / N;
    a.save(); e.save(); for (const q of [a, e]) { q.translate((idx % GRID) * size, (idx / GRID | 0) * size); q.beginPath(); q.rect(0, 0, size, size); q.clip(); }
    a.fillStyle = wall; a.fillRect(0, 0, size, size);
    // floodlit piers and bands, the way casino towers are washed at night
    const wash = { gold: '#c89a40', cream: '#8a7a60', white: '#7090c0', blue: '#2040c0', bronze: '#604020', rose: '#c04070', teal: '#208080', dark: '#302040', sand: '#907040', silver: '#6080a0' }[kind];
    e.globalAlpha = kind === 'white' || kind === 'silver' ? 0.25 : 0.45; e.fillStyle = wash; e.fillRect(0, 0, size, size); e.globalAlpha = 1;
    const lit = ['#ffd890', '#ffe8c0', '#ffc070', '#fff4e0', '#c8dcff'];
    for (let j = 0; j < N; j++) {
      const rowOn = r() < 0.8;
      for (let i = 0; i < N; i++) {
        const x = i * c, y = j * c; let wx = x + c * 0.2, wy = y + c * 0.22, ww = c * 0.6, wh = c * 0.56;
        if (style === 'band') { wx = x + 1; ww = c - 2; wy = y + c * 0.18; wh = c * 0.66; }
        if (style === 'curtain') { wx = x + 1; ww = c - 2; wy = y + 1; wh = c * 0.8; }
        if (style === 'fins') { wx = x + c * 0.28; ww = c * 0.44; wy = y + c * 0.1; wh = c * 0.8; }
        const g = a.createLinearGradient(wx, wy, wx + ww, wy + wh); g.addColorStop(0, glass); g.addColorStop(1, wall);
        a.fillStyle = glass; a.fillRect(wx, wy, ww, wh); a.globalAlpha = 0.18 + r() * 0.2; a.fillStyle = g; a.fillRect(wx, wy, ww, wh); a.globalAlpha = 1;
        a.fillStyle = 'rgba(0,0,0,.25)'; a.fillRect(wx, wy, ww, Math.max(1, c * 0.06));
        e.fillStyle = 'rgba(0,0,0,.75)'; e.fillRect(wx, wy, ww, wh);
        if (rowOn && r() < 0.42) { e.globalAlpha = 0.35 + r() * 0.65; e.fillStyle = lit[r() * lit.length | 0]; e.fillRect(wx + 1, wy + 1, ww - 2, wh - 2); if (r() < 0.4) { e.fillStyle = 'rgba(0,0,0,.6)'; e.fillRect(wx + 1, wy + 1, ww * r(), wh - 2); } e.globalAlpha = 1; }
      }
      a.fillStyle = 'rgba(0,0,0,.12)'; a.fillRect(0, j * c, size, Math.max(1, c * 0.05));
    }
    a.restore(); e.restore();
  });
  return (facSheet = { size, map: canvasTex(A), em: canvasTex(E) });
}
// Facade material; one tile covers 8 bays x 8 floors (about 28 m). The style index rides in u, offset by 1000 tiles.
export function facade(k, kind = 'cream', o = {}) {
  const night = o.night ?? k.night, dusk = k.dusk;
  const h = k.custom(`fac_${night ? 'n' : dusk ? 'd' : 'l'}`, T => {
    const t = facadeSheet(k.lite ? 64 : k.lo ? 128 : 256);
    const m = new T.MeshStandardMaterial({ map: t.map, roughness: 0.7, metalness: 0, color: night ? 0x50505c : 0xffffff });
    if (night || dusk) { m.emissive = new T.Color(0xffffff); m.emissiveMap = t.em; m.emissiveIntensity = night ? 1.3 : 1.1; }
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFac;').replace('#include <uv_vertex>', '#include <uv_vertex>\n{ float id = floor((uv.x + 500.0) / 1000.0); vFac = vec3(uv.x - id * 1000.0, uv.y, id); }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFac;
vec2 facUv() { float id = floor(vFac.z + 0.5); vec2 cell = vec2(mod(id, ${GRID}.0), ${GRID - 1}.0 - floor(id / ${GRID}.0)); return (cell + 0.004 + fract(vFac.xy) * 0.992) / ${GRID}.0; }`)
        .replace('#include <map_fragment>', `vec2 fUv = facUv(), fGx = dFdx(vFac.xy) / ${GRID}.0, fGy = dFdy(vFac.xy) / ${GRID}.0; fGx = clamp(fGx, -0.03, 0.03); fGy = clamp(fGy, -0.03, 0.03);
vec4 fTex = textureGrad(map, fUv, fGx, fGy); diffuseColor *= fTex; float fId = floor(vFac.z + 0.5); float fGlass = (fId < 0.5 || (fId > 2.5 && fId < 4.5) || (fId > 5.5 && fId < 7.5)) ? 1.0 : 0.0;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.8, ${night ? '0.6' : '0.32'}, fGlass);`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${night ? '0.0' : '0.4'} * fGlass;`)
        .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= textureGrad(emissiveMap, fUv, fGx, fGy).rgb;\n#endif');
    };
    m.customProgramCacheKey = () => 'facade' + night;
    return m;
  }, { uvs: 1 / 28 });
  return { ...h, uo: Math.max(0, KEYS.indexOf(kind)) * 1000 };
}
export const FACADES = KEYS;

// A tower block with a crown. Footprint w x d centred at x, z.
export function tower(k, x, z, w, d, h, kind = 'cream', o = {}) {
  if (S.richCity(k)) return S.tower(k, x, z, w, d, h, kind, o);
  const y = o.y || 0, f = facade(k, kind, o), night = o.night ?? k.night, trim = night ? k.glow(FAC[kind][0], 0.22, o.far) : k.c(o.trim || FAC[kind][0], o.far ? 'far' : 'matte');
  const neon = o.neon || '#ffcc66';
  k.at(x, y, z, o.ry || 0, () => {
    const shape = o.shape || 'slab';
    if (shape === 'curve') {
      const R = w * 0.9, a = 0.6, pts = [];
      for (let i = 0; i <= 10; i++) { const t = -a + 2 * a * i / 10; pts.push([Math.sin(t) * R, R - Math.cos(t) * R]); }
      for (let i = 10; i >= 0; i--) { const t = -a + 2 * a * i / 10; pts.push([Math.sin(t) * (R - d), R - Math.cos(t) * (R - d)]); }
      k.slab(f, pts, h, 0); k.slab(trim, pts, 3, h);
      if (night) k.slab(k.glow(neon, 2.5, o.far), pts.map(p => [p[0] * 1.005, p[1]]), 1.2, h - 2);
      return;
    }
    if (shape === 'round') { k.cyl(f, w / 2, h, 0, 0, 0, { seg: 28 }); k.cyl(trim, w / 2 + 0.5, 3, 0, h, 0, { seg: 28 }); k.cyl(f, w / 3, 10, 0, h + 3, 0, { seg: 20 }); if (night) k.cyl(k.glow(neon, 2.5, o.far), w / 2 + 0.7, 1.2, 0, h - 1, 0, { seg: 28, open: true }); return; }
    const wings = shape === 'y' ? 3 : 1;
    for (let i = 0; i < wings; i++) k.at(0, 0, 0, i * TAU / 3, () => {
      const cz = wings > 1 ? w / 2 : 0;
      k.box(f, w, h, d, 0, 0, cz, { b: 0, skip: 'b' });
      k.box(trim, w + 1, 2.5, d + 1, 0, h, cz, 0);
      if (wings === 1 && shape === 'step') { k.box(f, w * 0.7, h * 0.18, d * 0.8, 0, h, cz, { b: 0, skip: 'b' }); k.box(trim, w * 0.72, 2, d * 0.84, 0, h * 1.18, cz, 0); k.box(f, w * 1.5, h * 0.3, d * 1.3, 0, 0, cz, { b: 0, skip: 'b' }); if (night) k.box(k.glow(neon, 2.6, o.far), w * 0.73, 1, d * 0.86, 0, h * 1.18, cz, 0); }
      if (!k.lo && wings === 1) for (let j = 1; j < 4; j++) k.box(trim, 1.2, h, d + 0.6, -w / 2 + w * j / 4, 0, cz, 0);
      if (!o.far || !k.lo) { k.box(trim, w * 0.5, h * 0.06 + 3, d * 0.7, 0, h + 2.5, cz, 0); for (const s of [-1, 1]) k.box(trim, 2, h, d + 0.8, s * (w / 2 - 1), 0, cz, 0); }
      if (night || k.dusk) { const g = k.glow(neon, night ? 2.6 : 1.2, o.far); k.box(g, w + 1.4, 1, d + 1.4, 0, h + 0.6, cz, 0); if (o.strips) for (const s of [-1, 1]) k.box(g, 0.8, h, d + 1.2, s * w / 2, 0, cz, 0); }
    });
    if (o.spire) { k.cyl(trim, 3, 30, 0, h, 0, { r2: 0.3, seg: 8 }); if (night) k.ball(k.glow('#ff3020', 4, o.far), 1.5, 0, h + 31, 0); }
  });
}

// The little lattice tower.
export function lattice(k, x, y, z, h = 160, o = {}) {
  if (S.richCity(k)) return S.lattice(k, x, y, z, h, o);
  const night = o.night ?? k.night, m = night ? k.glow('#ffb850', 1.8, o.far) : k.c('#6a5a48', 'far'), s = h / 160;
  const W = t => (2 + 26 * (1 - t) ** 2.6) * s;
  k.at(x, y, z, o.ry || 0.4, () => {
    const N = 12, P = (i, c) => { const t = i / N, w = W(t); return [(c & 1 ? 1 : -1) * w, t * h * 0.92, (c & 2 ? 1 : -1) * w]; };
    for (let c = 0; c < 4; c++) k.tube(m, Array.from({ length: N + 1 }, (_, i) => P(i, c)), 1.6 * s, { r1: 0.5 * s, seg: 4 });
    for (let i = 0; i < N; i++) for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { k.rod(m, P(i, a), P(i + 1, b), 0.45 * s, 3); if (!k.lo) k.rod(m, P(i, b), P(i + 1, a), 0.45 * s, 3); }
    for (const t of [0.2, 0.4, 0.85]) k.box(m, W(t) * 2.5, 3 * s, W(t) * 2.5, 0, t * h * 0.92, 0, 0);
    k.cyl(m, 1.2 * s, h * 0.1, 0, h * 0.92, 0, { r2: 0.2, seg: 5 });
  });
}
export function pyramid(k, x, y, z, w = 180, o = {}) {
  if (S.richCity(k)) { S.pyramid(k, x, y, z, w, o); if (o.night ?? k.night) beam(k, [x, y + w * 0.6, z], 900, 5, '#cfe0ff', 0.35); return; }
  const night = o.night ?? k.night, h = w * 0.6;
  k.cyl(k.c('#1a1c22', 'gloss'), w * 0.7, h, x, y, z, { r2: 0, seg: 4, ry: PI / 4 });
  if (night) { for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.rod(k.glow('#ffe0a0', 2, o.far), [x + Math.sin(a) * w * 0.7, y, z + Math.cos(a) * w * 0.7], [x, y + h, z], 0.8, 3); } beam(k, [x, y + h, z], 900, 6, '#cfe0ff', 0.5); }
}
export function needle(k, x, y, z, h = 300, o = {}) {
  if (S.richCity(k)) return S.needle(k, x, y, z, h, o);
  const night = o.night ?? k.night, m = k.c('#d8d4cc', 'far');
  k.cyl(m, 9, h * 0.8, x, y, z, { r2: 6, seg: 10 });
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.rod(m, [x + Math.sin(a) * 22, y, z + Math.cos(a) * 22], [x + Math.sin(a) * 5, y + h * 0.6, z + Math.cos(a) * 5], 3, 5); }
  k.lathe(m, [[6, 0], [20, 8], [22, 16], [18, 26], [10, 32], [2, 34]], x, y + h * 0.78, z, { seg: 16 });
  k.cyl(m, 2, h * 0.15, x, y + h * 0.88, z, { r2: 0.4, seg: 6 });
  if (night) { k.cyl(k.glow('#ff60c0', 3, o.far), 22.4, 3, x, y + h * 0.78 + 13, z, { seg: 16, open: true }); k.cyl(k.glow('#60c0ff', 3, o.far), 19, 2, x, y + h * 0.78 + 24, z, { seg: 16, open: true }); }
}
export function wheel(k, x, y, z, r = 70, o = {}) {
  if (S.richCity(k)) return S.wheel(k, x, y, z, r, o);
  const night = o.night ?? k.night, m = night ? k.glow('#ff4080', 2.5, o.far) : k.c('#e8e8e8', 'far');
  k.at(x, y + r + 10, z, o.ry || 0, () => {
    k.torus(m, r, 1.2, 0, 0, 0, { rx: PI / 2, seg: 40 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; k.rod(m, [0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.3, 3); k.ball(night ? k.glow('#ffd0f0', 3, o.far) : m, 3, Math.cos(a) * r, Math.sin(a) * r, 0, null, 6); }
    for (const s of [-1, 1]) k.rod(k.c('#cccccc', 'far'), [0, 0, 0], [s * r * 0.4, -r - 10, 8], 1.5, 4);
  });
}
// A soft additive beam of light going up.
export function beam(k, from, len, r, color, a = 0.3, tilt = [0, 0]) {
  if (k.lite) return null;
  const g = new THREE.CylinderGeometry(r * 3, r, len, 12, 1, true); g.translate(0, len / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(a) } },
    vertexShader: 'varying float vY; varying float vF; void main(){ vY=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 c; varying float vY; varying float vF; void main(){ gl_FragColor=vec4(c*vF*vF*(1.-vY)*(1.-vY),1.); }' });
  const s = new THREE.Mesh(g, m); s.position.set(...k.world(...from)); s.rotation.set(tilt[0], 0, tilt[1]); s.renderOrder = 4; s.userData.hgIgnore = true; k.add(s); k.owned.push(g, m); return s;
}

// Ground far below, sprinkled with lights at night.
let gridTex;
export function cityGround(k, night) {
  if (S.richCity(k)) return S.ground(k, night);
  return k.custom('cityground' + night, T => {
    if (!gridTex) {
      const S = 512, A = canvas(S, S), E = canvas(S, S), a = A.getContext('2d'), e = E.getContext('2d'), r = random(3);
      a.fillStyle = '#8a8070'; a.fillRect(0, 0, S, S); e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
      for (let i = 0; i < 500; i++) { const v = 90 + r() * 90 | 0; a.fillStyle = `rgb(${v},${v * 0.95 | 0},${v * 0.88 | 0})`; a.fillRect(r() * S, r() * S, 4 + r() * 14, 4 + r() * 14); }
      for (let i = 0; i < 8; i++) { a.fillStyle = '#55524e'; a.fillRect(i * 64, 0, 4, S); a.fillRect(0, i * 64, S, 4); for (let j = 0; j < 64; j++) { e.fillStyle = r() < 0.8 ? '#ffb060' : '#ffffff'; e.globalAlpha = 0.5 + r() * 0.5; e.fillRect(i * 64 + 1, j * 8, 2, 2); e.fillRect(j * 8, i * 64 + 1, 2, 2); } }
      for (let i = 0; i < 1500; i++) { e.fillStyle = ['#ffc070', '#fff0d0', '#ff8040', '#80c0ff'][r() * 4 | 0]; e.globalAlpha = r() * 0.8; e.fillRect(r() * S, r() * S, 1.5, 1.5); }
      gridTex = { a: canvasTex(A, { repeat: true }), e: canvasTex(E, { repeat: true }) };
    }
    return new T.MeshStandardMaterial({ map: gridTex.a, roughness: 1, color: night ? 0x303038 : 0xffffff, emissive: night ? 0xffffff : 0x000000, emissiveMap: gridTex.e, emissiveIntensity: 1.6 });
  }, { uvs: 1 / 500, noShadow: true });
}

// Rock-and-scree material for distant ranges, tinted per vertex.
export function rangeMat(k) {
  return k.custom('range', T => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    if (!k.lite) { m.map = dataTex('rangeC', 256, (u, v) => { const n = 0.72 + fbm(u, v, 8, 5) * 0.5; return [n, n, n]; }, { srgb: true }); m.normalMap = normalTex('rangeN', 256, (u, v) => 1 - Math.abs(fbm(u, v, 6, 5) * 2 - 1) * 2, 9); }
    return m;
  }, { uvs: 1 / 260, vc: true, noShadow: true });
}
// A ring of mountains around (x, z). `stretch` lengthens the ring along Z.
export function mountains(k, o = {}) {
  const R = o.r || 1800, H = o.h || 260, y = o.y || 0, cx = o.x || 0, cz = o.z || 0, seed = (o.seed || 1) * 13.7, night = o.night ?? k.night, st = o.stretch || 0;
  const n = k.lite ? 64 : k.lo ? 160 : 256, rows = k.lite ? 4 : k.lo ? 10 : 16, depth = o.depth || R * 0.45;
  const low = new THREE.Color(night ? '#14161e' : o.low || '#a89480'), high = new THREE.Color(night ? '#1a1c28' : o.color || '#7a6a66');
  const g = geo.gridG(n, rows, (u, v) => {
    const a = u * TAU, d = R + v * depth, px = Math.sin(a) * d, pz = Math.cos(a) * d, X = cx + px, Z = cz + pz + Math.sign(pz) * st * Math.min(1, Math.abs(pz) / (d * 0.5));
    const f = 1 / (o.scale || 700), env = Math.sin(Math.min(1, v * 1.15) * PI * 0.62) ** 1.4;
    const mass = 0.25 + 1.3 * Math.max(0, fbm2(X * f * 0.35 + seed, Z * f * 0.35, 3) - 0.3) * 1.8;
    const h = H * env * mass * (0.35 + 1.5 * ridged(X * f + seed, Z * f, 5)) * (o.mask ? o.mask(a) : 1);
    return [X, y - 15 + h, Z];
  }, 0, 0, (u, v, p) => [p[0] + p[1] * 0.7, p[2] + p[1] * 0.7]);
  for (let i = 0; i < g.i.length; i += 3) { const t = g.i[i + 1]; g.i[i + 1] = g.i[i + 2]; g.i[i + 2] = t; }
  geo.smooth(g);
  g.c = new Float32Array(g.p.length); const c = new THREE.Color();
  for (let i = 0; i < g.p.length; i += 3) {
    const t = Math.min(1, Math.max(0, (g.p[i + 1] - y) / (H * 0.8))), steep = 1 - g.n[i + 1];
    c.copy(low).lerp(high, Math.min(1, t * 0.8 + steep * 1.5)).multiplyScalar(0.85 + 0.3 * noise2(g.p[i] / 90, g.p[i + 2] / 90));
    g.c[i] = c.r; g.c[i + 1] = c.g; g.c[i + 2] = c.b;
  }
  const ch = k.chunk; k.chunk = 0; k.in(o.layer || 'far', () => k.put(rangeMat(k), g)); k.chunk = ch;
}

// The whole valley seen from height. `y` is street level (negative). The boulevard runs north from the origin.
export function skyline(k, o = {}) {
  if (S.richCity(k)) return S.skyline(k, o, beam);
  const y = o.y ?? -90, r = random(o.seed || 21), night = o.night ?? k.night, far = true, opt = { y, far, night };
  const dens = k.lite ? 0.3 : k.lo ? 0.6 : 1, ox = o.x || 0, oz = o.z || 0;
  k.in('far', () => {
    k.floor(cityGround(k, night), -2700, -2700, 2700, 2700, y);
    const kinds = ['gold', 'cream', 'white', 'blue', 'bronze', 'rose', 'teal', 'sand', 'silver', 'gold'];
    const neons = ['#ffcc66', '#ff4a8a', '#40c8ff', '#b070ff', '#ff7040', '#60ffb0', '#ffffff'];
    // hero towers lining the boulevard
    const heroes = o.heroes || [[-150, -260, 90, 22, 120, 'gold', 'curve'], [170, -330, 70, 24, 140, 'white', 'y'], [-190, -480, 80, 24, 110, 'cream', 'slab'], [210, -560, 90, 26, 150, 'blue', 'curve'], [-120, -700, 60, 30, 130, 'bronze', 'round'], [140, -820, 100, 24, 120, 'rose', 'slab'], [-260, -900, 80, 26, 160, 'teal', 'y'], [300, -1050, 90, 30, 170, 'gold', 'slab']];
    heroes.forEach(([x, z, w, d, h, kind, shape, ry], i) => tower(k, ox + x, oz + z, w, d, h, kind, { ...opt, shape, ry: ry ?? (x < 0 ? 0.5 + r() * 0.6 : -0.5 - r() * 0.6), neon: neons[i % neons.length], strips: i % 2 === 0, spire: i === 4 }));
    if (o.landmarks !== false) {
      lattice(k, ox + (o.lx ?? -160), y, oz + (o.lz ?? -700), 190, opt);
      pyramid(k, ox + 420, y, oz - 1300, 220, opt); needle(k, ox - 500, y, oz - 1500, 320, opt); wheel(k, ox + 60, y, oz - 1150, 75, { ...opt, ry: 0.3 });
    }
    // filler towers and low blocks
    for (let i = 0; i < (o.count || 70) * dens; i++) {
      const a = (r() - 0.5) * (o.arc || TAU), d = (o.near || 350) + r() ** 1.5 * 1300, x = ox + Math.sin(a) * d, z = oz - Math.cos(a) * d;
      if (Math.abs(x - ox) < 90 && z < oz) continue;
      if (o.skip?.(x, z)) continue;
      tower(k, x, z, 40 + r() * 60, 18 + r() * 14, 40 + r() * 90 * (1.2 - d / 1800), kinds[r() * kinds.length | 0], { ...opt, ry: r() * 3, neon: neons[r() * neons.length | 0], shape: ['slab', 'step', 'step', 'round', 'curve', 'slab'][r() * 6 | 0], strips: r() < 0.3 });
    }
    const low = night ? facade(k, 'bronze', opt) : k.c('#a89c8c', 'far'), low2 = night ? facade(k, 'sand', opt) : k.c('#c0b4a0', 'far');
    for (let i = 0; i < 260 * dens; i++) {
      const a = r() * TAU, d = (o.clear || (o.near ? o.near * 0.6 : 120)) + r() * 1200, x = Math.sin(a) * d, z = Math.cos(a) * d, w = 20 + r() * 60, h = 6 + r() * 22;
      if (o.skip?.(x, z)) continue;
      k.box(i % 2 ? low : low2, w, h, 20 + r() * 50, x, y, z, { b: 0, ry: (r() - 0.5) * 0.3, skip: 'b' });
      if (night && i % 2 === 0) k.box(k.glow(neons[i % neons.length], 1.8, true), w + 0.5, 0.8, 0.5, x, y + h - 1, z + 36, 0);
    }
    // traffic glitter along the boulevard
    if (night && !o.clear) for (let i = 0; i < 220 * dens; i++) { const z = oz - 100 - r() * 1800, s = r() < 0.5; k.box(k.glow(s ? '#fff0d0' : '#ff3020', 3, true), 2, 1, 4, ox + (s ? -8 : 8) + r() * 6 - 3 + Math.sin(z / 500) * 30, y + 0.5, z, 0); }
    if (night && !o.clear) for (let i = 0; i < 40 * dens; i++) { const z = oz - 150 - r() * 1400, s = r() < 0.5 ? -1 : 1; k.box(k.glow(neons[i % 7], 2.5, true), 3 + r() * 14, 6 + r() * 20, 2, ox + s * (40 + r() * 60), y + 10 + r() * 20, z, { ry: r(), b: 0 }); }
  });
  mountains(k, { r: 1900, h: 300, y, night, seed: 4, depth: 700 });
  if (night && !k.lo) for (let i = 0; i < 3; i++) { const b = beam(k, [ox - 300 + i * 320, y + 60, oz - 600 - i * 200], 700, 5, ['#a0c0ff', '#ffc0e0', '#c0ffe0'][i], 0.12); if (b) k.tick((dt, t) => { b.rotation.z = Math.sin(t * 0.3 + i * 2) * 0.35; b.rotation.x = Math.cos(t * 0.23 + i) * 0.25; }); }
}

// ---------------------------------------------------------------- terrain
// Rolling ground around a flat corridor or pad. mask(x, z) -> 0 on the flat, 1 fully rough. Returns the height function.
export function terrain(k, h, x0, z0, x1, z1, o = {}) {
  const n = o.n || (k.lite ? 16 : 64), amp = o.amp ?? 6, f = o.f || 0.01, y0 = o.y ?? -0.05;
  const H = o.H || ((x, z) => { const w = o.mask ? o.mask(x, z) : 1; return w <= 0 ? y0 : y0 + w * amp * (fbm2(x * f + 50, z * f + 50, 4) - 0.4) * 2.4; });
  const nz = o.nz || n, fx = o.fx || (u => x0 + (x1 - x0) * u);
  const g = geo.gridG(n, nz, (u, v) => { const x = fx(u), z = z1 - (z1 - z0) * v; return [x, H(x, z), z]; }, 0, 0, (u, v, p) => [p[0], -p[2]]);
  if (o.tint) { g.c = new Float32Array(g.p.length); for (let i = 0; i < g.p.length; i += 3) { const c = o.tint(g.p[i], g.p[i + 1], g.p[i + 2], g.n[i + 1]); g.c[i] = c[0]; g.c[i + 1] = c[1]; g.c[i + 2] = c[2]; } }
  k.put(o.tint && !h.col ? { ...h, col: [1, 1, 1] } : h, g);
  return H;
}
export const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- streets
export function roadPaint(k, x, z0, z1, o = {}) {
  const m = k.c(o.color || '#e8e4d8', 'matte'), w = o.w || 0.15, dash = o.dash || 0, gap = o.gap || 9, y = o.y ?? 0.012;
  if (!dash) { for (let z = z0; z > z1; z -= 200) k.floor(m, x - w / 2, Math.max(z1, z - 200), x + w / 2, z, y); return; }
  for (let z = z0; z > z1; z -= dash + gap) k.floor(m, x - w / 2, z - dash, x + w / 2, z, y);
}
// A cheap parked or distant car, nose +Z.
export const PAINTS = ['#8a1a1a', '#c8c8c8', '#1a1a1e', '#2a3a5a', '#e8e8e8', '#5a5e64', '#7a6a50', '#3a5a4a'];
export function carProxy(k, x, z, ry, col, y = 0, kind = 'sedan') {
  k.at(x, y, z, ry, () => {
    const p = k.c(col || k.rand.pick(PAINTS), 'gloss'), gl = k.c('#1a2028', 'gloss'), tyre = k.c('#151515', 'matte');
    if (kind === 'bus') { k.box(p, 2.5, 2.3, 10, 0, 0.5, 0, { b: 0.15 }); k.box(gl, 2.54, 0.8, 8.6, 0, 1.7, -0.4, 0); k.box(gl, 2.2, 0.9, 0.05, 0, 1.6, 5, 0); k.box(k.c('#202020'), 2.56, 0.08, 10, 0, 1.3, 0, 0); for (const sx of [-1, 1]) for (const sz of [-3.2, 3.4]) k.cyl(tyre, 0.5, 0.3, sx * 1.1 + 0.15, 0.5, sz, { rz: PI / 2, seg: 12 }); return; }
    if (kind === 'van') { k.box(p, 2.0, 1.9, 4.2, 0, 0.4, -0.5, { b: 0.15, seg: 2 }); k.box(p, 1.95, 0.8, 1.2, 0, 0.4, 2.0, { b: 0.15 }); k.box(gl, 1.8, 0.8, 0.1, 0, 1.25, 1.62, { rx: -0.35, b: 0 }); for (const sx of [-1, 1]) { k.box(gl, 0.04, 0.6, 0.8, sx, 1.35, 1.0, 0); for (const sz of [-1.7, 1.7]) k.cyl(tyre, 0.38, 0.26, sx * 0.9 + 0.13, 0.38, sz, { rz: PI / 2, seg: 12 }); } return; }
    const tall = kind === 'suv' ? 0.35 : 0;
    // side profile extruded across the width
    const body = [[-2.25, 0.3], [2.25, 0.3], [2.3, 0.62], [2.15, 0.82 + tall * 0.5], [1.1, 0.95 + tall * 0.6], [-1.6, 0.98 + tall * 0.6], [-2.25, 0.9 + tall * 0.5], [-2.3, 0.6]];
    k.ext(p, body, 1.8, 0, 0, 0, { ry: -PI / 2, key: 'carB' + tall });
    const cab = tall ? [[-2.1, 1.15], [1.1, 1.15], [0.5, 1.75], [-1.9, 1.75]] : [[-1.6, 0.95], [1.1, 0.93], [0.35, 1.4], [-0.9, 1.4]];
    k.ext(gl, cab, 1.5, 0, 0, 0, { ry: -PI / 2, key: 'carC' + tall });
    k.box(p, 1.46, 0.05, tall ? 2.4 : 1.25, 0, tall ? 1.73 : 1.38, tall ? -0.7 : -0.27, 0.02);
    k.box(p, 1.54, tall ? 0.6 : 0.45, 0.1, 0, 0.95 + tall * 0.6, -0.25, 0);
    if (!k.lite) {
      for (const sx of [-1, 1]) { for (const sz of [-1.4, 1.4]) { k.cyl(tyre, 0.33, 0.24, sx * 0.82 + 0.12, 0.33, sz, { rz: PI / 2, seg: 12 }); if (!k.lo) k.cyl(k.c('#a0a0a0', 'metal'), 0.2, 0.26, sx * 0.82 + 0.13, 0.33, sz, { rz: PI / 2, seg: 8 }); }
        k.box(k.c('#e8e8e0', 'gloss'), 0.4, 0.12, 0.05, sx * 0.6, 0.62, 2.28, 0); k.box(k.c('#a01010', 'gloss'), 0.4, 0.12, 0.05, sx * 0.6, 0.72, -2.29, 0); }
      k.ao(0, 0, 1.8, 4.4, 0.6);
    }
  });
}
// A parked car near the action: the cheap shared traffic model where there is one, blocks otherwise.
export function parkedCar(k, x, z, ry, col, y = 0, kind = 'sedan') {
  const P = k.ctx.props || k.V?.props, n = k._parked || 0;
  if (!k.lite && n < (k.lo ? 3 : 6) && P?.has?.(kind)) {
    k._parked = n + 1;
    const [wx, wy, wz] = k.world(x, y, z), e = k.M.elements;
    const data = { traffic: true, seed: n * 13 + 5 }; if (col && kind !== 'taxi') data.color = col;
    if (k.prop(kind, wx, wy, wz, ry + Math.atan2(e[8], e[10]), { data, still: true })) return;
  }
  carProxy(k, x, z, ry, col, y, kind === 'suv' || kind === 'van' || kind === 'bus' ? kind : 'sedan');
}
// Traffic signal on a mast arm reaching toward local +X.
export function signal(k, x, z, ry, reach = 9) {
  const m = k.c('#5a5e62', 'metal'), d = k.c('#1c1c1c');
  k.at(x, 0, z, ry, () => {
    k.cyl(m, 0.16, 7, 0, 0, 0, { r2: 0.12, seg: 8 }); k.rod(m, [0, 6.4, 0], [reach, 6.8, 0], 0.1, 6);
    for (let i = 1; i <= 3; i++) { const px = reach * (0.3 + i * 0.22); k.box(d, 0.4, 1.15, 0.3, px, 5.5, 0, 0); for (let j = 0; j < 3; j++) k.box(j === 2 ? k.glow('#30ff90', 3) : k.c(['#501010', '#504010'][j]), 0.22, 0.22, 0.04, px, 6.3 - j * 0.35, 0.16, 0); }
  });
}
export function bin(k, x, z, col = '#3a4a3a') { k.cyl(k.c(col), 0.3, 0.95, x, 0, z, { seg: 10 }); k.cyl(k.c('#222222'), 0.32, 0.08, x, 0.95, z, { seg: 10 }); }
export function streetBench(k, x, z, ry, w = 1.8) {
  k.at(x, 0, z, ry, () => { const wd = k.c('#8a6440', 'matte'), ir = k.c('#2a2a2a', 'metal'); for (let i = 0; i < 3; i++) { k.box(wd, w, 0.04, 0.13, 0, 0.44, -0.16 + i * 0.16, 0); if (i < 2) k.box(wd, w, 0.13, 0.04, 0, 0.6 + i * 0.18, -0.26, 0); } for (const s of [-1, 1]) { k.box(ir, 0.06, 0.45, 0.45, s * (w / 2 - 0.2), 0, 0, 0); k.box(ir, 0.06, 0.5, 0.05, s * (w / 2 - 0.2), 0.44, -0.28, 0); } });
}
// Wooden utility poles with sagging wires along a line.
export function poles(k, x0, z0, x1, z1, gap = 50, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / gap)), h = o.h || 11, wd = k.c('#5e4c3c', 'matte'), wire = k.c('#202020', 'matte'), ry = Math.atan2(x1 - x0, z1 - z0);
  const P = i => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n], arms = k.lo ? [-1.1, 1.1] : [-1.2, 0, 1.2];
  for (let i = 0; i <= n; i++) {
    const [x, z] = P(i), y = o.y ? o.y(x, z) : 0;
    k.at(x, y - 0.5, z, ry, () => { k.cyl(wd, 0.17, h + 0.5, 0, 0, 0, { r2: 0.12, seg: 6 }); k.box(wd, 2.8, 0.14, 0.14, 0, h - 0.4, 0, 0); if (!k.lo) for (const a of arms) k.cyl(k.c('#c8c8c0'), 0.06, 0.2, a, h - 0.26, 0, { seg: 5 }); });
    if (i < n && !k.lo && o.wires !== false) { const [X, Z] = P(i + 1), Y = o.y ? o.y(X, Z) : 0; for (const a of arms) { const ox = Math.cos(ry) * a, oz = -Math.sin(ry) * a; k.tube(wire, Array.from({ length: 7 }, (_, j) => { const t = j / 6; return [x + (X - x) * t + ox, y + (Y - y) * t + h - 0.6 - 4 * t * (1 - t) * 1.1, z + (Z - z) * t + oz]; }), o.wire || 0.02, { seg: 3 }); } }
  }
}
// A plain mid-rise or shop block with a shopfront on its +Z face.
export function block(k, x, z, w, d, h, ry = 0, o = {}) {
  k.at(x, 0, z, ry, () => {
    const wall = o.wall || k.m(o.srf || 'stucco', o.color || '#d8c8b0');
    k.box(wall, w, h, d, 0, 0, 0, { b: 0, skip: 'b' });
    k.box(o.trim || k.c('#e8e0d0', 'matte'), w + 0.3, 0.4, d + 0.3, 0, h, 0, 0);
    if (o.band) k.box(k.c(o.band), w + 0.1, 0.5, d + 0.1, 0, h - 1.2, 0, 0);
    const fz = d / 2;
    if (o.shop !== false) {
      k.box(k.night ? k.glow('#ffcf90', 0.9) : k.c('#2a3440', 'gloss'), w * 0.8, 2.4, 0.05, 0, 0.5, fz + 0.01, 0);
      if (o.awning) k.box(k.c(o.awning, 'cloth'), w * 0.86, 0.08, 1.6, 0, 3.3, fz + 0.75, { rx: 0.25, b: 0 });
      if (o.sign) { const c = k.atlas.sign(o.sign, { w: 512, h: 96, bg: o.signBg || '#f4f0e4', fg: o.signFg || '#b02030' }); k.pic(c, Math.min(w * 0.8, 8), Math.min(w * 0.8, 8) * 0.1875, 0, Math.min(h - 0.8, 4.4), fz + 0.06, 0, { glow: k.night ? 1.5 : 0 }); }
    }
    if (h > 7 && !k.lite) { const win = k.night ? k.glow('#ffd8a0', 0.7) : k.c('#34404c', 'gloss'); for (let y = 5; y < h - 2; y += 3.4) for (let i = -w / 2 + 2; i < w / 2 - 1; i += 3.2) if (!k.night || k.rand() < 0.4) k.quad(win, 1.6, 1.6, i, y, fz + 0.02); }
    if (!k.lo) for (let i = 0; i < 2; i++) k.box(k.c('#9a9a98'), 2, 1.2, 1.5, k.rand.range(-w / 3, w / 3), h + 0.4, k.rand.range(-d / 3, d / 3), 0);
  });
}
// Billboard on legs.
export function billboard(k, x, z, ry, cell, o = {}) {
  const w = o.w || 14, h = w * 0.3, y = o.y || 7, m = k.m('steel', '#6a6e72');
  k.at(x, 0, z, ry, () => {
    for (const s of [-0.3, 0.3]) k.cyl(m, 0.3, y, s * w, 0, -0.3, { seg: 8 });
    k.box(m, w + 0.4, h + 0.4, 0.4, 0, y - 0.2, -0.25, 0); k.box(m, w, 0.1, 1, 0, y - 0.5, 0.3, 0);
    k.pic(cell, w, h, 0, y + h / 2, -0.03, 0, { glow: k.night ? 1.2 : o.lit });
  });
}
export function ad(k, i) {
  const A = [['#c8102e', '#ffe14a', 'LOOSEST SLOTS', 'in the whole desert'], ['#10204a', '#ffd36a', 'THE BELLAVISTA', 'Fountains. Fortune. Fantasy.'], ['#f4e8d0', '#1a5a3a', 'INJURED?', 'Call Dewey 555-0199'], ['#ff6a00', '#ffffff', 'ALL YOU CAN EAT', 'Crab legs $12.99'], ['#2a0a3a', '#ff5ad0', 'VELVET & VICE', 'A revue. Nightly 9 PM'], ['#0a6a8a', '#ffffff', 'FIREWORKS NEXT EXIT', 'Cold drinks · Clean restrooms'], ['#1a1a1a', '#e8c060', 'THE PALACE', 'Live like an emperor'], ['#e8f0e0', '#a02a2a', 'DATE SHAKES', '2 miles · Since 1954']];
  i = ((i % A.length) + A.length) % A.length; const [bg, fg, t, s] = A[i];
  return k.atlas.cell('ad' + i, 480, 144, (c, w0, h0, r) => { c.scale(0.75, 0.75); const w = 640, h = 192;
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.globalAlpha = 0.15; c.fillStyle = fg; for (let j = 0; j < 12; j++) { c.beginPath(); c.moveTo(w * 0.85, h / 2); c.arc(w * 0.85, h / 2, 500, j * 0.52, j * 0.52 + 0.26); c.fill(); } c.globalAlpha = 1;
    text(c, t, w / 2, h * 0.42, 74, fg, { max: w * 0.9, w: 900, f: i % 2 ? SERIF : SANS }); text(c, s, w / 2, h * 0.78, 32, fg, { max: w * 0.85, w: 600 });
  });
}
