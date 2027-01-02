// Draws decals, strewn litter, the small geometry that breaks up outlines, and the soft shade beneath people's feet.
import { THREE, tex } from './assets.js';
import { G, patch, pendingTex, tier } from './materials.js';
import { DECALS, COVER } from './scatter.js';
import { rng } from '../../core/util.js';
import { FXU } from './fx.js';

const CUT = 'if (c > 0.5) { float k = c < 1.5 ? uCut.x : c < 2.5 ? uCut.y : c < 3.5 ? uCut.z : c < 4.5 ? uCut.w : uCutC; if (k > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }';
// Blending that leaves the alpha of the frame alone, where gloss is kept for reflections.
const keepAlpha = { blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

let atlas = null;
const loadAtlas = () => { const p = tex('decals', { repeat: false }).then(t => (atlas = t)).catch(() => null); pendingTex.push(p); return p; };

/** cutOf(d) gives the wall a mark leaves with; H(x, z) drapes flat marks over the ground. */
export function decalMeshes(list, { bake, cutOf = () => 0, H = null, lift = 0.012 } = {}) {
  const out = [];
  for (const cover of [false, true]) {
    const mine = list.filter(d => COVER.has(d.k) === cover); if (!mine.length) continue;
    const P = [], N = [], U = [], C = [], B = [], K = [], I = []; const o = [0, 0, 0];
    for (const d of mine) {
      const cell = DECALS.indexOf(d.k), cu = (cell % 4) / 4, cv = 1 - (Math.floor(cell / 4) + 1) / 4;
      const c = Math.cos(d.ry), s = Math.sin(d.ry), n = d.flat && H ? Math.min(6, Math.ceil(Math.max(d.w, d.h) / 0.8)) : 1, base = P.length / 3, cut = cutOf(d);
      const nrm = d.flat ? [0, 1, 0] : [s, 0, c];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const a = i / n, b = j / n, u = (a - 0.5) * d.w, v = (b - 0.5) * d.h; let x, y, z;
        if (d.flat) { x = d.x + u * c - v * s; z = d.z - u * s - v * c; const g = H ? H(x, z) : d.y; y = (Math.abs(g - d.y) > 0.6 ? d.y : g) + lift; }
        else { x = d.x + u * c + s * lift; y = d.y + v; z = d.z - u * s + c * lift; }
        P.push(x, y, z); N.push(...nrm); U.push(cu + (0.01 + 0.98 * (d.flip ? 1 - a : a)) / 4, cv + (0.01 + 0.98 * b) / 4); C.push(1, 1, 1, d.a); K.push(cut);
        if (bake && cover) { bake(x + nrm[0] * 0.1, y + nrm[1] * 0.1, z + nrm[2] * 0.1, ...nrm, o, true); B.push(o[0], o[1], o[2]); }
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; I.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    const common = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...keepAlpha };
    let m;
    if (cover) {
      m = new THREE.MeshStandardMaterial({ ...common, vertexColors: true, roughness: 0.75, map: atlas || new THREE.Texture(), blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      if (!atlas) loadAtlas().then(t => { if (t) { m.map = t; m.needsUpdate = true; } });
      if (bake) { g.setAttribute('bake', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('cut', new THREE.Float32BufferAttribute(K, 1)); }
      patch(m, { key: 'decal', bake: !!bake, occ: true });
    } else {
      g.setAttribute('dcut', new THREE.Float32BufferAttribute(K, 1));
      m = new THREE.ShaderMaterial({ ...common, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
        uniforms: { tA: { value: atlas }, uCut: G.uCut, uCutC: G.uCutC, uFogD: FXU.uFogD },
        vertexShader: `attribute vec4 color; attribute float dcut; uniform vec4 uCut; uniform float uCutC, uFogD; varying vec2 vUv; varying float vA;
          void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; vA = color.a * exp(-uFogD * uFogD * d * d); gl_Position = projectionMatrix * mv; float c = dcut; ${CUT} }`,
        fragmentShader: `uniform sampler2D tA; varying vec2 vUv; varying float vA;
          void main(){ vec4 t = texture2D(tA, vUv); gl_FragColor = vec4(mix(vec3(1.0), min(t.rgb * 4.0 + 0.12, vec3(1.0)), t.a * vA), 1.0); }` });
      if (!atlas) loadAtlas().then(t => { m.uniforms.tA.value = t; });
    }
    const me = new THREE.Mesh(g, m); me.receiveShadow = cover; me.renderOrder = cover ? 2 : 1; me.matrixAutoUpdate = false; me.userData.decal = true; out.push(me);
  }
  return out;
}

// ------------------------------------------------------------------ little solids
class Bits {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, col, k = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.c.push(col.r * k, col.g * k, col.b * k); }
  }
  /** A lump: an irregular ring with a crown. */
  lump(x, y, z, rx, ry, rz, rot, col, r, sides = 5, rough = 0.3) {
    const c = Math.cos(rot), s = Math.sin(rot), ring = [], mid = [];
    const T = (u, v, w) => [x + u * c + w * s, y + v, z - u * s + w * c];
    for (let i = 0; i < sides; i++) { const a = i / sides * 6.283, j = 1 + (r() - 0.5) * rough * 2, j2 = 0.75 + (r() - 0.5) * rough; ring.push(T(Math.cos(a) * rx * j, -ry * 0.2, Math.sin(a) * rz * j)); mid.push(T(Math.cos(a + 0.3) * rx * j2, ry * (0.55 + r() * 0.2), Math.sin(a + 0.3) * rz * j2)); }
    const top = T((r() - 0.5) * rx * 0.5, ry, (r() - 0.5) * rz * 0.5);
    for (let i = 0; i < sides; i++) { const k = (i + 1) % sides, sh = 0.85 + r() * 0.3; this.tri(ring[i], mid[i], ring[k], col, sh * 0.8); this.tri(ring[k], mid[i], mid[k], col, sh * 0.85); this.tri(mid[i], top, mid[k], col, sh); }
  }
  /** A block turned by rot about y and tipped by tilt. */
  block(x, y, z, w, h, d, rot, col, tilt = 0, r = Math.random) {
    const c = Math.cos(rot), s = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    const V = []; for (let i = 0; i < 8; i++) { const u = (i & 1 ? 0.5 : -0.5) * w, v0 = (i & 2 ? 1 : 0) * h, w0 = (i & 4 ? 0.5 : -0.5) * d, v = v0 * ct - w0 * st, ww = v0 * st + w0 * ct; V.push([x + u * c + ww * s, y + v, z - u * s + ww * c]); }
    for (const [a, b, cc, dd] of [[2, 6, 7, 3], [4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2]]) { const k = 0.85 + r() * 0.25; this.tri(V[a], V[b], V[cc], col, k); this.tri(V[a], V[cc], V[dd], col, k); }
  }
  /** A flat or folded flake. */
  flake(x, y, z, w, d, rot, col, fold = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), T = (u, v, h) => [x + u * c + v * s, y + h, z - u * s + v * c];
    const a = T(-w / 2, 0, fold), b = T(0, -d / 2, 0.004), e = T(w / 2, 0, fold), f = T(0, d / 2, 0.004);
    this.tri(a, f, b, col); this.tri(b, f, e, col, 0.85);
  }
  blade(x, y, z, h, w, rot, lean, col) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const a = [x - c * w, y, z - s * w], b = [x + c * w, y, z + s * w], t = [x - s * lean, y + h, z + c * lean];
    const i0 = this.p.length; this.tri(a, b, t, col); this.tri(b, a, t, col);
    for (let i = 0; i < 6; i++) { this.n[i0 + i * 3] = 0; this.n[i0 + i * 3 + 1] = 1; this.n[i0 + i * 3 + 2] = 0; if (i % 3 !== 2) for (let k = 0; k < 3; k++) this.c[i0 + i * 3 + k] *= 0.55; }
  }
  /** A crooked stick lying on the ground, tapering to its tip. */
  stick(x, y, z, len, rad, rot, col, r, fork = true) {
    let a = rot, px = x - Math.cos(rot) * len / 2, pz = z + Math.sin(rot) * len / 2, w = rad; const n = 4;
    const ring = (cx, cz, ang, w, h) => { const sx = Math.sin(ang) * w, sz = Math.cos(ang) * w; return [[cx + sx, y + h, cz + sz], [cx, y + h + w * 1.3, cz], [cx - sx, y + h, cz - sz]]; };
    let A = ring(px, pz, a, w, -w * 0.4);
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.7; const l = len / n * (0.7 + r() * 0.6); px += Math.cos(a) * l; pz -= Math.sin(a) * l; w *= 0.78;
      const B = ring(px, pz, a, w, -w * 0.4 + (i === 1 ? rad * 0.8 : 0)), k = 0.8 + r() * 0.4;
      for (let j = 0; j < 2; j++) { this.tri(A[j], B[j], B[j + 1], col, k); this.tri(A[j], B[j + 1], A[j + 1], col, k); }
      if (fork && i === 1) { const fa = a + (r() < 0.5 ? 0.8 : -0.8), fl = len * 0.4; this.stick(px + Math.cos(fa) * fl / 2, y, pz - Math.sin(fa) * fl / 2, fl, w * 0.8, fa, col, r, false); }
      A = B;
    }
  }
  /** A hanging spike, for icicles. */
  spike(x, y, z, rad, len, col) {
    const t = [x, y - len, z], R = [0, 1, 2, 3].map(i => [x + Math.cos(i * 1.571) * rad, y, z + Math.sin(i * 1.571) * rad]);
    for (let i = 0; i < 4; i++) this.tri(R[i], R[(i + 1) % 4], t, col, 0.9 + i * 0.05);
  }
  mesh(mat, bake, cuts) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (bake) {
      const n = this.p.length / 3, b = new Float32Array(n * 3), o = [0, 0, 0];
      for (let i = 0; i < n; i += 3) { const j = i * 3; bake(this.p[j], this.p[j + 1] + 0.05, this.p[j + 2], this.n[j], this.n[j + 1], this.n[j + 2], o, true); for (let k = 0; k < 3; k++) b.set(o, j + k * 3); }
      g.setAttribute('bake', new THREE.BufferAttribute(b, 3)); g.setAttribute('cut', new THREE.BufferAttribute(cuts || new Float32Array(n), 1));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}

let bitMats = new Map(), bitTier = null;
function bitMat(bake, weather) {
  if (bitTier !== tier) { bitMats = new Map(); bitTier = tier; }
  const key = `${bake}${weather}`; let m = bitMats.get(key);
  if (!m) { m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: 'bits', bake, weather, occ: true,
    albedo: 'float bn = texture2D(uNoise, vWPos.xz * 3.1 + vWPos.y * 2.3).b; diffuseColor.rgb *= 0.75 + 0.5 * bn; gRough = 0.7 + bn * 0.3;' }); bitMats.set(key, m); }
  return m;
}

const PAL = { stone: ['#7a7268', '#6a645c', '#8a8074'], pebble: ['#8a847a', '#6e6a64', '#9a9084'], grit: ['#5a5650', '#6e6860'], brick: ['#7a4a3a', '#6a4a40', '#84584a'], shard: ['#7a746c', '#5e5a56', '#8c847a'],
  scrap: ['#5a4634', '#6e5a44', '#3e342c'], chip: ['#a08058', '#8a6c48'], shaving: ['#c0a070', '#b08c5c'], straw: ['#b89a58', '#a08448', '#c8ac68'], paper: ['#b8b2a4', '#a8a08c', '#9a9280'],
  leaf: ['#7a5a2c', '#8a6a30', '#5e4a2a', '#6a6a30'], twig: ['#4a3c30', '#5a4a3a'], cone: ['#5a3e28'], clod: ['#4a3e32', '#5a4c3e'], tuft: ['#5a6a30', '#6a7038', '#7a7440'], crystal: ['#8a60c8', '#60c8a0'] };

/** ground(mat) gives the mean colour of a surface, so that stones belong where they lie. */
export function clutterMesh(list, { bake, weather, ground, snow = 0, seed = 1 }) {
  if (!list.length) return null;
  const B = new Bits(), r = rng(seed), col = new THREE.Color(), tmp = new THREE.Color(), cache = {};
  for (const it of list) {
    const { k, x, y, z, s, ry } = it, pal = PAL[k]; col.set(pal[Math.floor(it.v * pal.length) % pal.length]);
    const gc = cache[it.mat] ||= ground(it.mat);
    if (/stone|pebble|grit|shard|clod|tuft/.test(k)) col.lerp(gc, 0.55);
    if (k === 'clod' && snow > 0.3) col.set('#d8e0ea');
    col.multiplyScalar(0.8 + r() * 0.4);
    switch (k) {
      case 'stone': B.lump(x, y, z, 0.09 * s, 0.07 * s, 0.07 * s, ry, col, r); break;
      case 'pebble': for (let i = 0; i < 3; i++) B.lump(x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.3, 0.035 * s, 0.025 * s, 0.03 * s, ry + i, col, r, 4); break;
      case 'grit': for (let i = 0; i < 4; i++) B.lump(x + (r() - 0.5) * 0.4, y, z + (r() - 0.5) * 0.4, 0.018 * s, 0.012 * s, 0.016 * s, ry + i, col, r, 3); break;
      case 'clod': B.lump(x, y, z, 0.1 * s, 0.05 * s, 0.09 * s, ry, col, r, 5, 0.4); break;
      case 'shard': B.block(x, y - 0.01, z, 0.16 * s, 0.05 * s, 0.11 * s, ry, col, (r() - 0.5) * 0.7, r); break;
      case 'brick': B.block(x, y - 0.01, z, (r() < 0.5 ? 0.22 : 0.12) * s, 0.065 * s, 0.1 * s, ry, col, (r() - 0.5) * 0.5, r); break;
      case 'scrap': B.block(x, y, z, 0.4 * s, 0.02, 0.06 * s, ry, col, (r() - 0.5) * 0.2, r); break;
      case 'chip': B.block(x, y, z, 0.06 * s, 0.012, 0.025 * s, ry, col, 0, r); break;
      case 'shaving': for (let i = 0; i < 4; i++) B.flake(x + (r() - 0.5) * 0.3, y + 0.004, z + (r() - 0.5) * 0.3, 0.04, 0.025, ry + i * 2, col, 0.015); break;
      case 'straw': for (let i = 0; i < 6; i++) B.flake(x + (r() - 0.5) * 0.5, y + 0.006, z + (r() - 0.5) * 0.5, 0.16 * s, 0.012, r() * 6.28, col, 0.006); break;
      case 'paper': if (r() < 0.4) B.lump(x, y + 0.01, z, 0.04, 0.06, 0.04, ry, col, r, 5, 0.4); else B.block(x, y + 0.004, z, 0.15, 0.003, 0.2, ry, col, 0.02, r); break;
      case 'leaf': for (let i = 0; i < 3; i++) B.flake(x + (r() - 0.5) * 0.4, y + 0.01, z + (r() - 0.5) * 0.4, 0.09 * s, 0.06 * s, ry + i * 2.1, tmp.copy(col).multiplyScalar(0.8 + r() * 0.4), 0.015); break;
      case 'twig': B.stick(x, y, z, 0.4 * s, 0.011 * s, ry, col, r); break;
      case 'cone': B.lump(x, y, z, 0.05, 0.05, 0.035, ry, col, r, 5); break;
      case 'tuft': for (let i = 0; i < 6; i++) B.blade(x + (r() - 0.5) * 0.12, y - 0.01, z + (r() - 0.5) * 0.12, (0.12 + r() * 0.14) * s, 0.012, r() * 6.28, 0.08 * s, col); break;
      case 'crystal': B.lump(x, y, z, 0.04 * s, 0.16 * s, 0.04 * s, ry, col, r, 4, 0.2); break;
    }
  }
  return B.mesh(bitMat(!!bake, weather && snow <= 0.3), bake);   // snow would turn every twig into a white stick
}

/**
 * Breaks the straight outline of built things: coping stones and rubble along wall heads, weeds in the joints,
 * icicles under eaves, rivets and straps on iron and timber.
 * boxes: [{ b, exp, M: { name, fin }, col, cut }]
 */
export function trimMesh(boxes, { bake, weather, snow = 0, age = 0.5, outdoor, density = 1, seed = 2, near }) {
  const B = new Bits(), r = rng(seed), cuts = [], col = new THREE.Color(), ice = new THREE.Color('#c8dcf0'), iron = new THREE.Color('#2e2c2a'), weed = new THREE.Color('#5e6a34');
  let budget = 2500 * density;
  for (const { b, exp, M, col: base, cut = 0 } of boxes) {
    if (budget <= 0) break; if (b.ry || Math.max(b.w, b.d) < 0.6) continue;
    const start = B.p.length / 3, top = b.y + b.h, name = M.name, rough = /stone|rock|rubble|brick|block/.test(name) && !/sandstone|brickroad/.test(name);
    // the four head edges: [x0, z0, dx, dz, len, nx, nz], in the order of the top face's edges
    const E = [[b.x - b.w / 2, b.z - b.d / 2, 0, 1, b.d, -1, 0], [b.x + b.w / 2, b.z - b.d / 2, 0, 1, b.d, 1, 0], [b.x - b.w / 2, b.z + b.d / 2, 1, 0, b.w, 0, 1], [b.x - b.w / 2, b.z - b.d / 2, 1, 0, b.w, 0, -1]];
    const thin = Math.min(b.w, b.d);
    E.forEach(([x0, z0, dx, dz, len, nx, nz], j) => {
      if (!exp.t?.[j] || len < 0.5) return;
      const along = (step, fn) => { for (let t = step * r(); t < len; t += step * (0.6 + r() * 0.8)) { const x = x0 + dx * t, z = z0 + dz * t; if (near && !near(x, z)) continue; if (budget-- <= 0) return; fn(x, z, t); } };
      const rot = dx ? 0 : Math.PI / 2;
      if (rough && b.h > 0.4 && thin > 0.2) along(0.35, (x, z) => { const s = 0.05 + r() * 0.07; B.lump(x - nx * s * 0.8, top - s * 0.3, z - nz * s * 0.8, s * 1.4, s, s, rot + r(), col.copy(base).multiplyScalar(0.7 + r() * 0.5), r); });
      else if (outdoor && /concrete|sandstone/.test(name) && b.h > 0.5 && age > 0.4 && !snow) along(1.6, (x, z) => { for (let i = 0; i < 5; i++) B.blade(x - nx * 0.08 + (r() - 0.5) * 0.1, top - 0.01, z - nz * 0.08 + (r() - 0.5) * 0.1, 0.08 + r() * 0.14, 0.01, r() * 6.28, 0.06, weed); });
      if (outdoor && snow > 0.3 && b.y > 1.5) along(0.22, (x, z) => { if (r() < 0.6) B.spike(x - nx * 0.02, b.y + 0.01, z - nz * 0.02, 0.015 + r() * 0.02, 0.08 + r() * r() * 0.4, ice); });
      else if (outdoor && snow > 0.3 && b.h > 0.4) along(0.5, (x, z) => B.lump(x - nx * 0.1, top - 0.02, z - nz * 0.1, 0.25, 0.07 + r() * 0.05, 0.14, rot, col.set('#e4eaf2'), r, 5, 0.2));
    });
    // straps and bolt heads on ironwork and heavy timber
    if ((/metal|rust/.test(name) || (M.fin.wear === 4)) && b.h > 0.5 && Math.max(b.w, b.d) > 0.8) {
      const F = { l: E[0], r: E[1], f: E[2], b: E[3] };
      for (const k in F) { if (!exp[k]) continue; const [x0, z0, dx, dz, len, nx, nz] = F[k]; if (len < 0.6) continue;
        for (let t = 0.08; t < len; t += 0.3) for (const y of [b.y + 0.08, top - 0.08]) { B.lump(x0 + dx * t + nx * 0.004, y, z0 + dz * t + nz * 0.004, 0.018, 0.018, 0.018, 0, col.copy(base).lerp(iron, 0.5), r, 4, 0); budget--; } }
    }
    if (/boards|planks|darkplanks|plankwall/.test(name) && b.h > 1.8 && thin < 0.5 && Math.max(b.w, b.d) > 1.5 && b.y < 0.5) {
      const F = thin === b.w ? ['l', 'r'] : ['f', 'b'], map = { l: E[0], r: E[1], f: E[2], b: E[3] };
      for (const k of F) { const [x0, z0, dx, dz, len, nx, nz] = map[k];
        for (const y of [b.y + 0.35, top - 0.4]) { B.block(x0 + dx * len / 2 + nx * 0.02, y, z0 + dz * len / 2 + nz * 0.02, len, 0.12, 0.04, dx ? 0 : Math.PI / 2, col.copy(base).multiplyScalar(0.7), 0, r); budget -= 4;
          for (let t = 0.2; t < len; t += 0.6) B.block(x0 + dx * t + nx * 0.042, y + 0.05, z0 + dz * t + nz * 0.042, 0.025, 0.025, 0.01, dx ? 0 : Math.PI / 2, iron, 0, r); } }
    }
    for (let i = start; i < B.p.length / 3; i++) cuts.push(cut);
  }
  return B.mesh(bitMat(!!bake, weather), bake, bake ? new Float32Array(cuts) : null);
}

// ------------------------------------------------------------------ shade underfoot
/** Soft contact shadows that follow everyone on their feet, drawn in one call. */
export class FootShade {
  constructor(max = 96) {
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ia', this.a); g.setAttribute('ib', this.b); this.max = max; this.n = 0;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, ...keepAlpha, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor,
      uniforms: { uK: { value: 0.6 } },
      vertexShader: `attribute vec4 ia; attribute vec4 ib; varying vec2 vP; varying float vA;
        void main(){ vP = position.xz * 2.0; vA = ib.z; vec2 o = position.xz * ib.xy; float c = cos(ia.w), s = sin(ia.w);
          gl_Position = projectionMatrix * viewMatrix * vec4(ia.x + o.x * c + o.y * s, ia.y + 0.03, ia.z - o.x * s + o.y * c, 1.0); }`,
      fragmentShader: `uniform float uK; varying vec2 vP; varying float vA;
        void main(){ float d = length(vP); float a = (1.0 - smoothstep(0.0, 1.0, d)); a = a * a * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 0.5, d))); gl_FragColor = vec4(vec3(a * vA * uK), 1.0); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  begin(k) { this.n = 0; this.mat.uniforms.uK.value = k; }
  add(x, y, z, ry, w, d, a = 1) { if (this.n >= this.max) return; this.a.setXYZW(this.n, x, y, z, ry); this.b.setXYZW(this.n, w, d, a, 0); this.n++; }
  end() { this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.visible = this.n > 0; }
}
