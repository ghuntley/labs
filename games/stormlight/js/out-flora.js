// Growing things: leaf and grass cards, wind-bent Rosharan trees, ground cover and the soft life of the chasms.
import * as THREE from './three.js';
import { lib, variant } from './models.js';
import { image } from './assets.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE } from './light.js';
import { template, rng, col, tint, mixc, lerp, clamp, ss, gn, curve } from './out-kit.js';
import { hideMat } from './out-mats.js';

const TAU = Math.PI * 2;
export const LEAF = 0, BROAD = 1, GRASS = 2, TALL = 3, FERN = 4, VINE = 5, BLOOM = 6, CREEP = 7;

// cells of the ground cover atlas
export const SWARD = 0, SEED = 1, TUSSOCK = 2, STRAW = 3, HERB = 4, POSY = 5, CLOVER = 6, MAT = 7;

const atlas = {};
function loadAtlas(name) {
  return (atlas[name] ||= image(name).then(img => {
    let src = img; const max = (lib.maxTex || 1024) * 2;
    if (img.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = max / 2; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
    const t = new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = lib.aniso || 4; t.needsUpdate = true; return t;
  }));
}

/**
 * Card foliage. Sway rides in the whole part of u. `near` clears leaves from in front of the lens;
 * `far` shrinks ground cover away with distance.
 */
export async function floraMat(O, key = 'flora', { near = 3.5, far = 0, sway = 0.08, through = 0.6, lift = 0.02, sat = 0.72, map: name = 'tex/flora', gain = 1 } = {}) {
  if (O.mats[key]) return O.mats[key];
  const map = await loadAtlas(name);
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.alphaToCoverage = O.q.msaa > 0; m.userData.raw = true; m.userData.leafy = true; m.userData.albedo = [0.09, 0.12, 0.04]; if (far) m.userData.noBake = true; m.shadowSide = THREE.DoubleSide;
  const f = v => v.toFixed(3);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { uTime: lib.time, uWind: lib.wind, uWet: lib.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying vec3 vFW;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nfloat fsw = floor(uv.x/2.0); vMapUv = vec2(uv.x - fsw*2.0, uv.y); fsw /= 15.0;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 fm = modelMatrix;
      #ifdef USE_INSTANCING
      fm = modelMatrix*instanceMatrix;
      #endif
      vec3 fw = (fm*vec4(position, 1.0)).xyz;
      float gust = sin(uTime*0.7 + fw.x*0.08 + fw.z*0.05)*0.5 + 0.5;
      float k = fsw*${f(sway)}*uWind*(0.5 + gust);
      vec2 push = vec2(sin(uTime*2.1 + fw.x*0.9 + fw.z*0.6) + 0.6*gust, cos(uTime*1.7 + fw.z*1.1 + fw.y)*0.7)*k;
      mat3 f3 = mat3(fm); transformed += (vec3(push.x, 0.0, push.y)*f3)/max(dot(f3[0], f3[0]), 1e-4);
      ${far ? `transformed *= 1.0 - smoothstep(${f(far * 0.7)}, ${f(far)}, distance(fm[3].xyz, cameraPosition));` : ''} }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFW = cameraPosition + (vec4(mvPosition.xyz, 0.0)*viewMatrix).xyz;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uClear, uWet; varying vec3 vFW;' + LIGHT_PARS)
      .replace('#include <map_fragment>', `
      vec4 tx = texture2D(map, vMapUv);
      // keep thin blades from dissolving in the smaller mip levels
      vec2 tq = vMapUv*vec2(2048.0, 1024.0); float mip = max(0.0, 0.5*log2(max(dot(dFdx(tq), dFdx(tq)), dot(dFdy(tq), dFdy(tq)))));
      float al = tx.a*(1.0 + mip*${far ? '0.12' : '0.22'});
      ${near ? `float clr = max(uClear, ${f(near)}); float keep = smoothstep(clr*0.55, clr, vViewPosition.z);
      if (keep < 1.0 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > keep) discard;` : ''}
      diffuseColor = vec4(mix(vec3(dot(tx.rgb, vec3(0.3, 0.6, 0.1))), tx.rgb, ${f(sat)})*(1.0 - uWet*0.3)*${f(gain)}, al);`)
      .replace('#include <alphatest_fragment>', `#ifdef ALPHA_TO_COVERAGE
      diffuseColor.a = clamp((diffuseColor.a - 0.42)/max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard;
      #else
      if (diffuseColor.a < 0.42) discard; diffuseColor.a = 1.0;
      #endif`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb*${f(lift)}*vColor.a; gScatter = vec3(0.45, 0.55, 0.2); gThrough = ${f(through)};`);
    fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.2; material.specularColor *= 0.5; material.specularColorBlended = material.specularColor;');
    fs = litShader(fs, true).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 wP = vFW, wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}`)
      .replace('#include <aomap_fragment>', '{ float ao = vColor.a*(1.0 - fld.a*0.6); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*0.4*(1.0 - uShut); reflectedLight.directDiffuse *= mix(1.0, ao, 0.6); reflectedLight.directSpecular *= ao*0.3; }');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['flora', near, far, sway, through, lift, sat, gain].join();
  // shadows need the sway bits stripped from u as well
  const d = new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
  d.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x - floor(uv.x/2.0)*2.0, uv.y);'); };
  d.customProgramCacheKey = () => 'flora-depth'; m.userData.depth = d;
  return (O.mats[key] = m);
}

/** Bark that thins away when the lens comes up against a trunk. */
function trunkMat(O) {
  if (O.mats.trunk) return;
  const m = variant('bark', { cut: false }), was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); if (/uniform float uClear/.test(sh.fragmentShader)) sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n{ float clr = max(uClear*0.8, 2.6); if (vViewPosition.z < clr && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(clr*0.45, clr, vViewPosition.z)) discard; }'); };
  m.customProgramCacheKey = () => key.call(m) + '|trunk'; O.mats.trunk = m;
}

export async function grow(O, o = {}) {
  trunkMat(O);
  await Promise.all([floraMat(O, 'flora', o.tree), floraMat(O, 'turf', { map: 'outdoors/cover', near: 0, far: o.far || 60, sway: 0.04, through: 0.25, lift: 0.0, sat: 0.8, gain: 0.85 }),
    hideMat(O, 'flesh', { tex: 'moss', grain: 0.25, rough: 0.5, sway: 0.04, sss: [0.6, 0.6, 0.3], through: 0.8, tile: 0.5 })]);
}

const U = (cell, u, sw) => (cell % 4) * 0.25 + 0.004 + u * 0.242 + Math.round(clamp(sw, 0, 1) * 15) * 2;
const Vv = (cell, v) => (cell >> 2) * 0.5 + 0.496 - v * 0.492;

/** One card: `o` centre of its foot (or middle with `mid`), `R` half-width vector, `Up` full height vector. */
export function card(g, key, cell, o, R, Up, c, { n = [0, 1, 0], n1 = n, ao = 0.6, ao1 = 1, sw = 0, sw1 = 1, mid = false, c1 = c } = {}) {
  const b = g.buf(key), C = col(c), C1 = col(c1), i = b.n, k = mid ? -0.5 : 0;
  const x = o[0] + Up[0] * k, y = o[1] + Up[1] * k, z = o[2] + Up[2] * k;
  g.v(b, x - R[0], y - R[1], z - R[2], n[0], n[1], n[2], C, ao, U(cell, 0, sw), Vv(cell, 0));
  g.v(b, x + R[0], y + R[1], z + R[2], n[0], n[1], n[2], C, ao, U(cell, 1, sw), Vv(cell, 0));
  g.v(b, x + R[0] + Up[0], y + R[1] + Up[1], z + R[2] + Up[2], n1[0], n1[1], n1[2], C1, ao1, U(cell, 1, sw1), Vv(cell, 1));
  g.v(b, x - R[0] + Up[0], y - R[1] + Up[1], z - R[2] + Up[2], n1[0], n1[1], n1[2], C1, ao1, U(cell, 0, sw1), Vv(cell, 1));
  b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
/** A bent strip through points, `side` its half-width vector. v runs 0..1 along it (or 1..0 hanging). */
export function strip(g, key, cell, pts, side, c, { n = [0, 1, 0], hang = false, ao = [0.6, 1], sw = [0, 1], taper = 0 } = {}) {
  const b = g.buf(key), C = col(c), i0 = b.n, L = pts.length - 1;
  pts.forEach((p, j) => {
    const t = j / L, w = 1 - taper * t, s = lerp(sw[0], sw[1], t), a = lerp(ao[0], ao[1], t), v = Vv(cell, hang ? 1 - t : t);
    g.v(b, p[0] - side[0] * w, p[1] - side[1] * w, p[2] - side[2] * w, n[0], n[1], n[2], C, a, U(cell, 0, s), v);
    g.v(b, p[0] + side[0] * w, p[1] + side[1] * w, p[2] + side[2] * w, n[0], n[1], n[2], C, a, U(cell, 1, s), v);
    if (j) { const q = i0 + j * 2; b.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
  });
}

const rnd3 = R => { const v = new THREE.Vector3(R.range(-1, 1), R.range(-1, 1), R.range(-1, 1)); return v.lengthSq() < 0.01 ? v.set(1, 0, 0) : v.normalize(); };
/** A puff of leaf cards around `p`, lit as part of a crown centred on `ctr`. */
function puff(g, R, p, ctr, rad, n, size, cell, c, { flat = 0.7, key = 'flora' } = {}) {
  const C = col(c);
  for (let i = 0; i < n; i++) {
    const d = rnd3(R), q = rad * Math.cbrt(R.range(0.15, 1)), o = [p[0] + d.x * q, p[1] + d.y * q * flat, p[2] + d.z * q];
    const out = new THREE.Vector3(o[0] - ctr[0], (o[1] - ctr[1]) * 1.3 + 0.4, o[2] - ctr[2]).normalize();
    const fn = d.clone().multiplyScalar(0.8).add(rnd3(R)).add(new THREE.Vector3(0, 0.5, 0)).normalize();
    const a = new THREE.Vector3().crossVectors(fn, rnd3(R)).normalize(), b = new THREE.Vector3().crossVectors(fn, a), s = size * R.range(0.75, 1.25);
    const nn = out.clone().lerp(d, 0.35).normalize(), shade = clamp(0.45 + 0.4 * (q / rad) + 0.25 * nn.y, 0.35, 1);
    card(g, key, cell, o, [a.x * s / 2, a.y * s / 2, a.z * s / 2], [b.x * s, b.y * s, b.z * s], tint(C, R.range(0.85, 1.12)), { mid: true, n: [nn.x, nn.y, nn.z], ao: shade, ao1: shade, sw: 0.5, sw1: 1 });
  }
}

// ------------------------------------------------------------------ trees
const bark = (g, pts, r0, r1, c, seg, flare = 0) => g.tube('trunk', pts, t => lerp(r0, r1, t) * (1 + flare * (1 - ss(0, 0.25, t))), c, seg, { ao: (i, j) => 0.75 + 0.25 * ss(0, 2, j) });

/**
 * Tree kinds. stump: stout markel tree swept downwind. spread: broad umbrella crown. tall: forest tree.
 * shin: upright broadleaf of Shinovar. palm: knobbed trunk with a head of fronds.
 */
export function tree(g, kind, seed, { lod = 0, h, leaf } = {}) {
  const R = rng(seed * 101 + kind.length), lo = lod > 0, seg = lo ? 5 : 9, bs = lo ? 3 : 5;
  const K = {
    stump: { h: 6.5, r: 0.55, lean: 0.3, split: 0.36, limbs: 7, reach: 0.45, up: 0.32, puff: 1.6, flat: 0.6, cell: LEAF, leaf: [0.82, 0.86, 0.72], bark: [1.5, 1.4, 1.35], size: 1.25 },
    spread: { h: 6.2, r: 0.48, lean: 0.15, split: 0.42, limbs: 7, reach: 0.6, up: 0.32, puff: 1.8, flat: 0.5, cell: LEAF, leaf: [0.92, 0.86, 0.66], bark: [1.4, 1.3, 1.25], size: 1.3 },
    tall: { h: 11, r: 0.55, lean: 0.08, split: 0.42, limbs: 9, reach: 0.32, up: 0.3, puff: 2.1, flat: 0.75, cell: LEAF, leaf: [0.72, 0.82, 0.7], bark: [1.3, 1.25, 1.2], size: 1.6 },
    shin: { h: 8.5, r: 0.36, lean: 0.03, split: 0.34, limbs: 10, reach: 0.36, up: 0.4, puff: 1.8, flat: 0.85, cell: LEAF, leaf: [0.8, 0.92, 0.75], bark: [1.3, 1.2, 1.15], size: 1.4 },
    scrub: { h: 4.4, r: 0.36, lean: 0.4, split: 0.36, limbs: 5, reach: 0.48, up: 0.28, puff: 1.2, flat: 0.6, cell: LEAF, leaf: [0.95, 0.86, 0.64], bark: [1.4, 1.3, 1.2], size: 1.0 },
  }[kind];
  if (kind === 'palm') return palm(g, R, h || 7, lo, leaf);
  h = h || K.h; const lc = leaf || K.leaf, top = h * K.split;
  const trunkAt = t => [K.lean * h * t * t * 1.6 + gn(t * 3, seed) * 0.15, t * h * 0.8 - 0.3, gn(t * 3 + 9, seed) * 0.2];
  const trunk = Array.from({ length: lo ? 4 : 8 }, (_, i) => trunkAt((i / (lo ? 3 : 7)) * (K.split + 0.25) / 0.8));
  bark(g, trunk, K.r, K.r * 0.45, K.bark, seg, 0.7);
  if (!lo) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + R(); bark(g, curve([[Math.cos(a) * K.r * 0.5, 0.7, Math.sin(a) * K.r * 0.5], [Math.cos(a) * K.r * 1.6, 0.15, Math.sin(a) * K.r * 1.6], [Math.cos(a + 0.3) * K.r * 3.2, -0.15, Math.sin(a + 0.3) * K.r * 3.2]], 5), K.r * 0.45, 0.04, K.bark, 5); }
  const ends = [];
  for (let i = 0; i < K.limbs; i++) {
    const t = (K.split + (i / K.limbs) * 0.25) / 0.8, s = trunkAt(Math.min(t, 1)), a = i * 2.4 + R() * 0.6, L = h * K.reach * R.range(0.7, 1.15) * (kind === 'shin' || kind === 'tall' ? 1.15 - (i / K.limbs) * 0.6 : 1);
    const e = [s[0] + Math.cos(a) * L + K.lean * h * 0.35, Math.min(h, s[1] + h * K.up * R.range(0.6, 1.3)), s[2] + Math.sin(a) * L];
    const m = [lerp(s[0], e[0], 0.5) + R.range(-0.3, 0.3), lerp(s[1], e[1], 0.65), lerp(s[2], e[2], 0.5) + R.range(-0.3, 0.3)];
    bark(g, curve([s, m, e], lo ? 3 : 6), K.r * 0.5, 0.05, K.bark, bs); ends.push(e);
    if (!lo) for (let k = 0; k < 2; k++) { const b = a + R.range(-1, 1), q = [lerp(m[0], e[0], 0.6), lerp(m[1], e[1], 0.6), lerp(m[2], e[2], 0.6)], f = [q[0] + Math.cos(b) * L * 0.5, q[1] + R.range(0.1, 0.8), q[2] + Math.sin(b) * L * 0.5]; bark(g, [q, f], 0.07, 0.02, K.bark, 4); ends.push(f); }
  }
  ends.push([trunk[trunk.length - 1][0] + K.lean, Math.max(top, trunk[trunk.length - 1][1]) + h * 0.15, 0]);
  const c = ends.reduce((s, e) => [s[0] + e[0] / ends.length, s[1] + e[1] / ends.length, s[2] + e[2] / ends.length], [0, 0, 0]);
  const sc = h / K.h;
  for (let i = 0; i < ends.length; i++) { const main = lo || i % 3 === 0; puff(g, R, ends[i], [c[0], c[1] - 0.6, c[2]], K.puff * sc * (main ? 1 : 0.7), lo ? 9 : main ? 16 : 7, K.size * sc * (lo ? 1.9 : 1), K.cell, lc, { flat: K.flat }); }
}
function palm(g, R, h, lo, leaf) {
  const lean = R.range(0.1, 0.25), pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [lean * h * t * t, t * h - 0.3, 0]; });
  g.tube('trunk', pts, t => (0.32 - t * 0.12) * (1 + 0.12 * Math.sin(t * 40)) * (1 + (1 - ss(0, 0.15, t)) * 0.5), [1.5, 1.4, 1.3], lo ? 5 : 8);
  const top = pts[8], n = lo ? 8 : 14;
  for (let i = 0; i < n; i++) frond(g, top, (i / n) * TAU + R() * 0.3, h * R.range(0.4, 0.55), R.range(0.2, 0.9), leaf || [0.85, 0.95, 0.75], lo ? 3 : 5);
}
/** An arching fern frond. */
export function frond(g, o, a, L, rise, c, n = 4, key = 'flora', w = 0.5) {
  const dx = Math.cos(a), dz = Math.sin(a), pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([o[0] + dx * L * t * (1 - rise * 0.4), o[1] + L * (rise * 1.3 * t - 0.75 * t * t * (1.1 - rise * 0.5)), o[2] + dz * L * t * (1 - rise * 0.4)]); }
  strip(g, key, FERN, pts, [-dz * L * w, 0, dx * L * w], c, { n: [dx * 0.3, 1, dz * 0.3], ao: [0.55, 1] });
}
export const treeT = (kind, k, lod = 0) => template(`tree-${kind}${k}-${lod}`, g => tree(g, kind, k + 1, { lod }));

// ------------------------------------------------------------------ undergrowth
export const bushT = (k, lod = 0, cell = LEAF) => template(`bush${k}-${lod}-${cell}`, g => {
  const R = rng(k + 40);
  if (!lod) for (let i = 0; i < 4; i++) { const a = R() * TAU; g.rod('bark', [0, -0.1, 0], [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5], 0.04, '#8a7a6a', 3, 0.01); }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + k; puff(g, R, [Math.cos(a) * 0.45 * (i ? 1 : 0), 0.65 + (i ? 0 : 0.3), Math.sin(a) * 0.45 * (i ? 1 : 0)], [0, 0.2, 0], 0.65, lod ? 5 : 11, lod ? 1.3 : 0.85, cell, [1, 1, 1], { flat: 0.75 }); }
});
const COVER = { [GRASS]: SWARD, [TALL]: SEED, [BLOOM]: POSY };
/** A patch of grass about a metre across. Takes a cell of the cover atlas, or one of the older names. */
export const turfT = (k, cell = GRASS, n = 7, hgt = 0.5) => coverT(k, COVER[cell] ?? SWARD, n, Math.min(hgt, 0.6) * 0.75);
export const coverT = (k, cell = SWARD, n = 7, hgt = 0.22, spread = 0.7) => template(`cover${k}-${cell}-${n}-${hgt}-${spread}`, g => {
  const R = rng(k + 70 + cell * 13);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * spread, b = (i / n) * Math.PI + R() * 0.6, h = hgt * R.range(0.65, 1.35), w = h * R.range(0.55, 0.75), lean = R.range(-0.25, 0.25);
    const rx = Math.cos(b) * w, rz = Math.sin(b) * w, v = R.range(0.85, 1.1);
    card(g, 'turf', cell, [Math.cos(a) * d, -0.02, Math.sin(a) * d], [rx, 0, rz], [-Math.sin(b) * h * lean, h, Math.cos(b) * h * lean], [0.6 * v, 0.6 * v, 0.58 * v], { c1: [v, v, v * 0.97], n: [0, 1, 0], n1: [-Math.sin(b) * 0.25, 1, Math.cos(b) * 0.25], ao: 0.75, ao1: 1 });
  }
});
/** Cover lying flat on the ground. */
export const matT = (k, cell = MAT) => template(`mat${k}-${cell}`, g => { const R = rng(k + 20 + cell); for (let i = 0; i < 3; i++) { const a = R() * TAU, s = R.range(0.35, 0.6), c = Math.cos(a) * s, n = Math.sin(a) * s; card(g, 'turf', cell, [R.range(-0.4, 0.4), 0.07 + i * 0.015, R.range(-0.4, 0.4)], [c, 0.02, n], [-n * 2, 0.03, c * 2], [0.72, 0.72, 0.7], { mid: true, ao: 0.85, ao1: 0.85, sw: 0, sw1: 0.1 }); } });
export const fernT = (k, lod = 0) => template(`fern${k}-${lod}`, g => { const R = rng(k + 90), n = lod ? 5 : 9; for (let i = 0; i < n; i++) frond(g, [0, 0, 0], (i / n) * TAU + R() * 0.5, R.range(0.55, 0.95), R.range(0.5, 1.0), [0.8, 0.82, 0.78], lod ? 2 : 4, 'flora', 0.5); });
export const creepT = k => matT(k, k % 2 ? CLOVER : MAT);

/** A fleshy leaf from `o` heading `a`. */
export function fleshy(g, o, a, L, w, rise, droop, c, c1 = c, n = 5) {
  const dx = Math.cos(a), dz = Math.sin(a), P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, ww = w * Math.sin(Math.min(1, t * 0.95 + 0.08) * Math.PI) ** 0.7 + 0.003, r = L * t * (1 - rise * 0.5), y = o[1] + L * (rise * t - droop * t * t), x = o[0] + dx * r, z = o[2] + dz * r;
    P.push([[x - dz * ww, y + ww * 0.35, z + dx * ww], [x, y, z], [x + dz * ww, y + ww * 0.35, z - dx * ww]]); }
  g.grid('flesh', P, c, { c: (i, j) => mixc(c, c1, j / n).multiplyScalar(i === 1 ? 0.8 : 1), ao: (i, j) => 0.5 + 0.5 * (j / n), uv: (i, j) => [0.3, j / n] });
}
/** Frillbloom: tiers of ruffled, soft fans. */
export function frill(g, R, { h = 1, c = '#4e7a50', c1 = '#b0607a', n = 9, lo = false } = {}) {
  for (let i = 0; i < n; i++) {
    const t = i / n, a = i * 2.4, L = h * (1 - t * 0.55) * R.range(0.8, 1.1), nu = lo ? 4 : 8, nv = lo ? 2 : 4, ph = R() * 6, P = [];
    for (let j = 0; j <= nv; j++) { const v = j / nv, row = []; for (let k = 0; k <= nu; k++) { const u = k / nu - 0.5, th = a + u * (0.5 + v * 1.3), r = L * v * (0.9 - t * 0.5) + 0.03, fr = Math.sin(k * 2.2 + ph) * 0.07 * L * v; row.push([Math.cos(th) * r, L * (v * (0.5 + t * 0.7) - v * v * 0.35 * (1 - t)) + fr + t * h * 0.15, Math.sin(th) * r]); } P.push(row); }
    g.grid('flesh', P, c, { c: (k, j) => mixc(c, c1, ss(0.4, 1, j / nv)), ao: (k, j) => 0.4 + 0.6 * (j / nv), uv: (k, j) => [0.35, (j / nv) * 0.6] });
  }
}
export const FRILLS = [['#3a5a40', '#8a4a58'], ['#46583a', '#9a7444'], ['#3a5650', '#6e5478'], ['#4e5e38', '#8e8c54'], ['#5a4444', '#a06448']];
export const frillT = (k, lo = false) => template(`frill${k}${lo}`, g => { const [c, c1] = FRILLS[k % 5]; frill(g, rng(k + 11), { c, c1, lo, n: lo ? 6 : 10 }); });
/** Tube growths and anemone-like polyps. */
export const tubesT = k => template(`tubes${k}`, g => {
  const R = rng(k + 300), [c, c1] = FRILLS[(k + 2) % 5];
  for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * 0.3, h = R.range(0.25, 0.8), r = R.range(0.04, 0.08), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const b = g.buf('flesh'), s = b.n; g.lathe('flesh', [[r * 0.8, 0], [r, h * 0.6], [r * 1.5, h], [r * 1.1, h], [r * 0.6, h * 0.8]], x, -0.02, z, c, 7, { smooth: true, c: j => mixc(c, c1, [0, 0.3, 1, 0.8, 0][j]), ao: j => [0.5, 0.9, 1, 0.7, 0.2][j] });
    for (let q = s; q < b.n; q++) { b.uv[q * 2] = 0.4; b.uv[q * 2 + 1] = 0.2; } }
});
/** Rosette of thick leaves, as grows in the lee of rocks. */
export const rosetteT = k => template(`ros${k}`, g => { const R = rng(k + 55), pal = [['#4a5e34', '#8a8a50'], ['#5a6a40', '#a07050'], ['#46604a', '#7a9a70']][k % 3]; for (let i = 0; i < 12; i++) fleshy(g, [0, 0.02, 0], i * 2.4, R.range(0.35, 0.55) * (1 - i * 0.04), 0.07, 0.5 + i * 0.07, 0.45, pal[0], pal[1], 4); });
/** Hasper-like shelf fungus or cushions of moss. */
export const cushionT = k => template(`cush${k}`, g => { const R = rng(k + 5); for (let i = 0; i < 5; i++) { const b = g.buf('flesh'), s = b.n, r = R.range(0.15, 0.35); g.ball('flesh', r, R.range(-0.4, 0.4), 0, R.range(-0.4, 0.4), tint('#5a6a2a', R.range(0.7, 1.2)), [1, 0.45, 1], 7); for (let q = s; q < b.n; q++) { b.uv[q * 2] = 0; b.uv[q * 2 + 1] = 0; } } });
