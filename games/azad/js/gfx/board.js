// The great board: an irregular mosaic of terraced cells. Ownership and
// highlights live in a one-texel-per-cell texture read by the board shader.
import * as THREE from './three.js';
import { geometry } from '../../core/board.js';
import { COLORS, PLAIN, FOREST, MARSH, WATER, ASH, WALL, GRID, BLOOM, FIRE } from '../../core/data.js';
import { T } from '../tuning.js';
import { patch, shared, instances, mesh, has } from './models.js';
import { maps, surf, prepare } from './arch.js';
import { shade, TIERS, light } from './shade.js';
import { VERT_PARS, VERT_MAIN, head, body } from './boardshader.js';

// Palettes for each board: [terrain] -> list of inlay colours.
const PAL = [
  { // Origin: warm earth, ochre, verdigris
    [PLAIN]: [0xc8923c, 0xb5652e, 0xd4b06a, 0x9c4a32, 0x6f8f5a, 0xc77b4a], [FOREST]: [0x2f6a4c, 0x3d7d4a], [MARSH]: [0x5d6440, 0x6b6a48], [WATER]: [0x1f5f8a, 0x2a78a0],
    [ASH]: [0x3a3634], [WALL]: [0x8d8478], [GRID]: [0xd8cfc0, 0x4a6a8a], [BLOOM]: [0x7fae4a, 0xc86a9a], [FIRE]: [0x4a1c10], side: 0x6a4a34, inlay: 0xe8c070 },
  { // Form: lapis, ivory, slate, gold
    [PLAIN]: [0x3c5a8c, 0x5a78a8, 0xcfc6b0, 0x7a6a9a, 0x2f4a6a, 0xa89a80], [FOREST]: [0x2c5a58, 0x35685a], [MARSH]: [0x55605a, 0x5f6658], [WATER]: [0x163a6a, 0x1c4a80],
    [ASH]: [0x34343a], [WALL]: [0x9a948c], [GRID]: [0xd0a850, 0x2a3048], [BLOOM]: [0x6aa060, 0xb070a0], [FIRE]: [0x4a1c10], side: 0x3a4058, inlay: 0xd8b060 },
  { // Becoming: violet, coral, teal, a riot
    [PLAIN]: [0x8a4a9a, 0xc85a6a, 0x3a9a9a, 0xd89a40, 0x5a5ac0, 0x4aa070], [FOREST]: [0x1f6a5a, 0x2a7a60], [MARSH]: [0x5a5a48, 0x665a50], [WATER]: [0x1a6a9a, 0x2088b0],
    [ASH]: [0x3a3436], [WALL]: [0x8a8088], [GRID]: [0xe0d0e8, 0x6a3a8a], [BLOOM]: [0x58b060, 0xe070a8], [FIRE]: [0x4a1c10], side: 0x4a3050, inlay: 0xf0c8a0 },
];
export const HL = { none: 0, move: 1, hit: 2, card: 3, sel: 4, hint: 5, hover: 6, danger: 7, goal: 8 };

const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b; };

// What gathers at the margins of each kind of ground.
const CLUTTER = {
  [PLAIN]: { p: 0.3, n: 2, k: ['pebbles', 'pebbles', 'crag', 'obelisk', 'ruin', 'grass'] },
  [FOREST]: { p: 0.8, n: 3, k: ['grass', 'grass', 'shrooms', 'pebbles'], mix: 0x6a8a40, k2: 0.6 },
  [MARSH]: { p: 0.7, n: 3, k: ['grass', 'shrooms', 'pebbles'], mix: 0x7a7a48, k2: 0.6 },
  [WATER]: { p: 0.35, n: 2, k: ['lily', 'lily', 'pebbles'] },
  [ASH]: { p: 0.7, n: 2, k: ['pebbles', 'crag', 'ruin'], mix: 0x3a3634, k2: 0.8 },
  [WALL]: { p: 0.4, n: 1, k: ['pebbles', 'ruin'] },
  [GRID]: { p: 0.4, n: 1, k: ['antenna', 'spires'], k2: 0.2 },
  [BLOOM]: { p: 0.8, n: 3, k: ['grass', 'shrooms', 'spires'], k2: 0.1 },
};

let stoneTex = null;
let plinth = null;
export async function loadBoard() { [stoneTex, plinth] = await Promise.all([maps('stone'), Promise.all([maps('grass'), maps('ash'), surf('marble', 0x6a6058), surf('metal', 0xd8b060, { r: 0.6 })])]); }

export class Board {
  constructor(q) {
    this.q = q; this.root = new THREE.Group(); this.decor = new THREE.Group(); this.root.add(this.decor);
    this.colors = COLORS.map(c => new THREE.Color(c));
    this.s = null; this.crystals = [];
  }
  // ---- layout
  X(c) { return this.g.x(c) * T.cellM; }
  Z(c) { return this.g.y(c) * T.cellM; }
  Y(c) { const s = this.s; return T.floorM + s.hgt[c] * T.stepM - (s.ter[c] === WATER ? 0.1 : s.ter[c] === MARSH ? 0.04 : 0); }
  pos(c, out = new THREE.Vector3()) { return out.set(this.X(c), this.Y(c), this.Z(c)); }
  get radius() { return (this.g.rad + 0.8) * T.cellM; }
  cellAt(x, z) {
    if (!this.g) return -1;
    const fx = x / T.cellM, fz = z / T.cellM, r = fz / 0.8660254, q = fx - r / 2;
    let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(-q - r), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs + q + r);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    return this.g.at(rq, rr);
  }
  groundAt(x, z) { const c = this.cellAt(x, z); return c < 0 ? 0 : Math.max(this.Y(c), 0.05); }
  /** First cell hit by a ray, marching down through the terraces. */
  pick(ray) {
    if (!this.g || ray.direction.y > -0.01) return -1;
    const top = T.floorM + 3 * T.stepM;
    let t = Math.max(0, (top - ray.origin.y) / ray.direction.y);
    const end = -ray.origin.y / ray.direction.y;
    for (let i = 0; i < 400 && t <= end; i++, t += 0.12) {
      const x = ray.origin.x + ray.direction.x * t, y = ray.origin.y + ray.direction.y * t, z = ray.origin.z + ray.direction.z * t, c = this.cellAt(x, z);
      if (c >= 0 && y <= this.Y(c) + 0.02) return c;
    }
    return -1;
  }

  // ---- construction
  set(s) {
    this.clear();
    this.s = s; this.g = geometry(s.rad);
    const n = this.g.n;
    this.data = new Uint8Array(n * 4 * 2); // row 0: owner rgb + strength; row 1: highlight, battle scars
    this.dtex = new THREE.DataTexture(this.data, n, 2, THREE.RGBAFormat); this.dtex.needsUpdate = true;
    this.own = new Float32Array(n * 4); this.hl = new Uint8Array(n);
    this.outline = this.makeOutline();
    this.mat = this.material();
    this.rebuild();
    this.sync(s, true);
  }
  clear() {
    for (const o of [this.top, this.base]) if (o) { o.traverse(x => { if (x.isInstancedMesh) { x.material.dispose(); x.dispose(); } else x.geometry?.dispose(); }); this.root.remove(o); }
    this.top = this.base = null; this.mat?.dispose(); this.dtex?.dispose();
    this.clearDecor(); this.s = null; this.g = null;
  }
  clearDecor() { for (const o of [...this.decor.children]) { this.decor.remove(o); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); } this.crystals = []; }

  makeOutline() {
    const g = this.g, R = T.cellM / Math.sqrt(3), seed = this.s.seed, J = T.jitter * T.cellM * (this.s.board === 1 ? 0.6 : 1);
    const key = (x, z) => [Math.round(x * 20), Math.round(z * 20)];
    const warp = (x, z, k) => { const [a, b] = key(x, z); const an = hash(a, b, seed) * 6.283, d = J * k * (0.4 + 0.6 * hash(b, a, seed + 1)); return [x + Math.cos(an) * d, z + Math.sin(an) * d]; };
    const out = [];
    for (let c = 0; c < g.n; c++) {
      const cx = this.X(c), cz = this.Z(c), pts = [];
      // corner k sits between directions k and k+1; direction d points at angle -60d (z south)
      for (let k = 0; k < 6; k++) {
        const a0 = (-60 * k + 30) * Math.PI / 180, a1 = (-60 * k - 30) * Math.PI / 180;
        const p0 = [cx + Math.cos(a0) * R, cz + Math.sin(a0) * R], p1 = [cx + Math.cos(a1) * R, cz + Math.sin(a1) * R];
        pts.push(warp(p0[0], p0[1], 1));
        const w0 = pts[pts.length - 1], w1 = warp(p1[0], p1[1], 1), [ma, mb] = key((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
        const off = (hash(ma, mb, seed + 7) - 0.5) * J * 1.3, an = hash(mb, ma, seed + 9) * 6.283;
        pts.push([(w0[0] + w1[0]) / 2 + Math.cos(an) * off, (w0[1] + w1[1]) / 2 + Math.sin(an) * off]);
      }
      out.push(pts);
    }
    return out;
  }

  material() {
    const m = shade.rich ? new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 });
    const pal = PAL[this.s.board];
    this.u = { tCell: { value: this.dtex }, uN: { value: this.g.n }, tStone: { value: stoneTex[0] }, tStoneN: { value: stoneTex[1] }, tStoneM: { value: stoneTex[2] },
      tSoil: { value: plinth[0][0] }, tSoilN: { value: plinth[0][1] }, tSoilM: { value: plinth[0][2] }, tCinder: { value: plinth[1][0] }, tCinderN: { value: plinth[1][1] }, tCinderM: { value: plinth[1][2] }, uInlay: { value: new THREE.Color(pal.inlay) }, uAsh: { value: 0 }, uStyle: { value: this.s.board } };
    const detail = this.q.detail;
    return patch(m, 'board' + detail, sh => {
      const t = TIERS[shade.tier];
      Object.assign(sh.uniforms, this.u, shared);
      sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
      light(sh, { head: head(t, shade.tier), scatter: shade.tier > 1 });
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', body(t, shade.tier, detail))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rgh,.05,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(tilt,0.)).xyz);')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(mix(clearcoatNormal,normal,.6));\n#endif')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=emit;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1.-smoothstep(.35,.55,rgh)) * (1. - met);\n#endif')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= mix(1., occ, .7);');
    });
  }

  rebuild() {
    const s = this.s, g = this.g, pal = PAL[s.board];
    this.sig = s.ter.join('') + s.hgt.join('');
    const P = [], N = [], A = [], B = [], I = [], L = [], R = [], X = [], idx = [];
    const ca = new THREE.Color(), cb = new THREE.Color(), cs = new THREE.Color();
    const chamfer = shade.tier ? 0 : 0.035; // with relief on, the carved lip shapes the edge instead
    let n = 0, rim = [0, 0, 0, 0], ext = [0, 0], nbId = -1;
    const vert = (x, y, z, nx, ny, nz, c, e, ter, side, lx, lz) => { P.push(x, y, z); N.push(nx, ny, nz); A.push(ca.r, ca.g, ca.b); B.push(cb.r, cb.g, cb.b); I.push(c, e, ter, side); L.push(lx, lz, nbId); R.push(...rim); X.push(...ext); return n++; };
    const tri = (a, b, c) => { // wind to face along the normal
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      if ((uy * vz - uz * vy) * N[a * 3] + (uz * vx - ux * vz) * N[a * 3 + 1] + (ux * vy - uy * vx) * N[a * 3 + 2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
    };
    const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    const green = t => t === FOREST || t === MARSH || t === BLOOM;
    for (let c = 0; c < g.n; c++) {
      const ter = s.ter[c], list = pal[ter], cx = this.X(c), cz = this.Z(c), y = this.Y(c), o = this.outline[c], m = o.length;
      // colours drift in broad regions, with some scatter
      const reg = Math.min(0.999, Math.max(0, (vnoise(cx * 0.11 + 9, cz * 0.11 + 4, s.seed) - 0.5) * 1.8 + 0.5)), pick = hash(c, 1, s.seed) < 0.72 ? reg : hash(c, 2, s.seed);
      const k0 = Math.floor(pick * list.length);
      ca.set(list[k0]).multiplyScalar(0.8 + 0.12 * Math.max(0, s.hgt[c])); cb.set(list[(k0 + 1 + Math.floor(hash(c, 3, s.seed) * (list.length - 1))) % list.length]);
      if (list.length > 2 && hash(c, 4) < 0.5) cb.lerp(ca, 0.55);
      const low = d => { const nb = g.nb[c * 6 + d]; return nb < 0 ? 0.15 : this.Y(nb); };
      const seg = [];
      for (let i = 0; i < m; i++) {
        const a = o[i], b = o[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
        let nx = -tz, nz = tx; if (nx * (a[0] - cx) + nz * (a[1] - cz) < 0) { nx = -nx; nz = -nz; }
        seg.push({ a, b, l, tx, tz, nx, nz, d: i >> 1, drop: Math.max(0, y - low(i >> 1)) });
      }
      // inset of each corner for the chamfer
      const inset = o.map((p, i) => { const k = chamfer && (seg[i].drop > 0.001 || seg[(i + m - 1) % m].drop > 0.001) ? chamfer : 0, dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz); return [p[0] - (dx / l) * k, p[1] - (dz / l) * k, k / l]; });
      // top: one facet per half side, so each knows the neighbour across its edge
      for (let i = 0; i < m; i++) {
        const S = seg[i], nb = g.nb[c * 6 + S.d]; nbId = nb;
        rim = [S.nx, S.nz, S.nx * S.a[0] + S.nz * S.a[1], S.drop > 0.001 ? S.drop : 0];
        ext = [nb >= 0 && green(s.ter[nb]) ? 1 : 0, nb >= 0 && s.ter[nb] !== WATER ? 1 : 0];
        const p = inset[i], q = inset[(i + 1) % m];
        tri(vert(cx, y, cz, 0, 1, 0, c, 1, ter, 0, 0, 0), vert(p[0], y, p[1], 0, 1, 0, c, p[2], ter, 0, p[0] - cx, p[1] - cz), vert(q[0], y, q[1], 0, 1, 0, c, q[2], ter, 0, q[0] - cx, q[1] - cz));
        if (chamfer && S.drop > 0.001) {
          const k = 0.7071, V = (x, yy, z, e) => vert(x, yy, z, S.nx * k, k, S.nz * k, c, e, ter, 0, x - cx, z - cz);
          quad(V(p[0], y, p[1], p[2]), V(q[0], y, q[1], q[2]), V(S.b[0], y - chamfer, S.b[1], 0), V(S.a[0], y - chamfer, S.a[1], 0));
        }
      }
      nbId = -1;
      // skirts down to lower neighbours
      cs.set(pal.side).lerp(ca, 0.35); ca.copy(cs);
      let run = hash(c, 9) * 10;
      for (let i = 0; i < m; i++) {
        const S = seg[i], u0 = run; run += S.l;
        if (S.drop <= 0.001) continue;
        const top = y - chamfer, bot = low(S.d);
        rim = [S.tx, S.tz, top, bot];
        // an end is open where the outline turns sharply away
        const open = (O, sx, sz) => O.drop > 0.05 && (O.nx * sx + O.nz * sz) > 0.6;
        const e0 = open(seg[(i + m - 1) % m], -S.tx, -S.tz), e1 = open(seg[(i + 1) % m], S.tx, S.tz);
        const V = (pt, yy, f) => { ext = [e0 ? f * S.l : 99, e1 ? (1 - f) * S.l : 99]; return vert(pt[0], yy, pt[1], S.nx, 0, S.nz, c, u0 + f * S.l, ter, 1, S.nx, S.nz); };
        quad(V(S.a, top, 0), V(S.b, top, 1), V(S.b, bot, 1), V(S.a, bot, 0));
      }
    }
    const geo = new THREE.BufferGeometry();
    const at = (k, a, w) => geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), w));
    at('position', P, 3); at('normal', N, 3); at('aCol', A, 3); at('aCol2', B, 3); at('aInfo', I, 4); at('aLoc', L, 3); at('aRim', R, 4); at('aEnd', X, 2);
    geo.setIndex(idx); geo.computeBoundingSphere();
    if (this.top) { this.top.geometry.dispose(); this.top.geometry = geo; }
    else { this.top = new THREE.Mesh(geo, this.mat); this.top.receiveShadow = true; this.top.castShadow = this.q.shadow > 1024; this.root.add(this.top); }
    if (!this.base) this.makeBase();
    this.decorate();
  }

  makeBase() {
    // a moulded plinth that hugs the mosaic
    const N = 128, rad = new Float32Array(N), g = this.g;
    for (let c = 0; c < g.n; c++) {
      if (!g.edge[c]) continue;
      const o = this.outline[c];
      for (let i = 0; i < 12; i++) {
        if (g.nb[c * 6 + (i >> 1)] >= 0) continue;
        const A = o[i], B = o[(i + 1) % 12];
        for (let j = 0; j <= 8; j++) { const x = A[0] + ((B[0] - A[0]) * j) / 8, z = A[1] + ((B[1] - A[1]) * j) / 8, k = Math.floor(((Math.atan2(z, x) / (Math.PI * 2)) + 1) % 1 * N) % N; rad[k] = Math.max(rad[k], Math.hypot(x, z)); }
      }
    }
    for (let i = 0; i < N; i++) if (!rad[i]) rad[i] = rad[(i + N - 1) % N] || this.radius - 1;
    // a taut envelope: never inside the mosaic, never dipping sharply into its notches
    const span = Math.max(2, Math.round(N / (this.radius * 4)));
    let sm = Array.from(rad, (_, i) => { let m = 0; for (let k = -span; k <= span; k++) m = Math.max(m, rad[(i + k + N) % N] - Math.abs(k) * 0.06); return m; });
    for (let it = 0; it < 4; it++) sm = sm.map((v, i) => Math.max(rad[i], (sm[(i + N - 1) % N] + 2 * v + sm[(i + 1) % N]) / 4));
    // polished dark stone with brass bands, every arris bevelled
    const prof = [[-4, 0.16, 0], [0.1, 0.16, 1], [0.12, 0.185, 1], [0.135, 0.195, 1], [0.2, 0.195, 1], [0.215, 0.185, 1], [0.24, 0.15, 0], [0.3, 0.15, 0], [0.31, 0.14, 0], [0.33, 0.14, 0], [0.34, 0.15, 0], [0.44, 0.13, 1], [0.455, 0.135, 1], [0.49, 0.115, 1], [0.5, 0.1, 0], [0.55, 0.03, 0], [0.56, 0.015, 0], [0.56, 0.0, 0]];
    const sets = [{ P: [], U: [], I: [] }, { P: [], U: [], I: [] }];
    const at = (i, k, y) => { const a = ((i + 0.5) / N) * Math.PI * 2, r = sm[i % N] + k; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < prof.length - 1; j++) {
      const [k0, y0, m] = prof[j], [k1, y1] = prof[j + 1], S = sets[m], n = S.P.length / 3;
      for (const q of [at(i, k0, y0), at(i + 1, k0, y0), at(i, k1, y1), at(i + 1, k1, y1)]) { S.P.push(...q); S.U.push(q[0] / 3 + q[1], q[2] / 3 + q[1]); }
      S.I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    this.base = new THREE.Group();
    sets.forEach((S, i) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(S.P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(S.U, 2));
      geo.setIndex(S.I); geo.computeVertexNormals(); prepare(geo, { depth: 0 });
      const me = new THREE.Mesh(geo, plinth[2 + i]); me.receiveShadow = true; this.base.add(me);
    });
    if (has('bollard')) {
      const studs = []; for (let i = 0; i < N; i += this.q.detail ? 8 : 16) { const [x, , z] = at(i, 0.39, 0); studs.push({ x, y: 0.13, z, s: 0.8 }); }
      this.base.add(instances('bollard', studs));
    }
    this.root.add(this.base);
  }

  decorate() {
    this.clearDecor();
    if (!has('grove')) return;
    const s = this.s, g = this.g, sets = {}, small = {}, lo = this.q.detail ? '' : '_lo';
    const add = (k, it) => (sets[k] ||= []).push(it);
    for (let c = 0; c < g.n; c++) {
      const t = s.ter[c], x = this.X(c), z = this.Z(c), y = this.Y(c), h = k => hash(c, k, s.seed);
      // keep the middle of each cell clear for a piece
      const around = (k, i, cnt, d = 0.72) => { const a = h(k) * 6.283 + (i / cnt) * 6.283 + h(k + i) * 0.6; return [x + Math.cos(a) * d, z + Math.sin(a) * d, a]; };
      if (s.crux[c]) {
        const big = s.crux[c] > 1;
        const dais = mesh('crux' + lo, { tint: 0x8a8478 }); dais.position.set(x, y, z); dais.scale.setScalar(big ? 1.25 : 1.05); dais.castShadow = false;
        const cr = mesh('crystal' + lo, { tint: 0xffe0a0 }); cr.scale.setScalar(big ? 1.5 : 1.1); cr.position.set(x, y + 2.6, z); cr.castShadow = false;
        this.decor.add(dais, cr); this.crystals.push({ c, dais, cr, y: y + (big ? 3.1 : 2.7) });
        continue;
      }
      if (t === FOREST) for (let i = 0; i < 3; i++) { const [px, pz] = around(10, i, 3, 0.68); add((s.board + (h(20 + i) < 0.3 ? 1 : 0)) % 2 ? 'grove2' : 'grove', { x: px, y, z: pz, ry: h(30 + i) * 6, s: 0.75 + h(40 + i) * 0.45 }); }
      else if (t === MARSH) for (let i = 0; i < 2; i++) { const [px, pz] = around(10, i, 2, 0.6); add('reeds', { x: px, y, z: pz, ry: h(30 + i) * 6, s: 1.1 }); }
      else if (t === BLOOM) for (let i = 0; i < 2; i++) { const [px, pz] = around(10, i, 2, 0.62); add('flowers', { x: px, y, z: pz, ry: h(30 + i) * 6, s: 1.3 }); }
      else if (t === FIRE) add('embers', { x, y, z, ry: h(3) * 6, s: 1.6 });
      else if (t === GRID && h(5) < 0.5) { const [px, pz] = around(10, 0, 1, 0.75); add('pylon', { x: px, y, z: pz, s: 1.2 }); }
      else if (t === WALL) for (let d = 0; d < 6; d++) {
        const nb = g.nb[c * 6 + d]; if (nb >= 0 && s.ter[nb] === WALL) continue;
        if ((d + c) % 2 && nb >= 0) continue;
        const a = -d * Math.PI / 3; add('rampart', { x: x + Math.cos(a) * 0.78, y, z: z + Math.sin(a) * 0.78, ry: -a + Math.PI / 2, s: 0.95 });
      }
      // scattered detail around the margin of each cell
      const kit = has('pebbles') && CLUTTER[t];
      if (kit && h(60) < kit.p * (this.q.clutter ?? 1)) {
        const cnt = 1 + Math.floor(h(61) * kit.n), list = PAL[s.board][t];
        for (let i = 0; i < cnt; i++) {
          const [px, pz] = around(62, i, cnt, 0.74 + h(70 + i) * 0.1), kind = kit.k[Math.floor(h(80 + i) * kit.k.length)];
          const tint = new THREE.Color(list[Math.floor(h(90 + i) * list.length)]).lerp(new THREE.Color(kit.mix ?? 0x9a948c), kit.k2 ?? 0.5);
          (small[kind] ||= []).push({ x: px, y: y - 0.01, z: pz, ry: h(100 + i) * 6.3, s: 0.7 + h(110 + i) * 0.6, tint });
        }
      }
    }
    for (const [k, list] of Object.entries(sets)) this.decor.add(instances(k + lo, list, { shadow: this.q.shadow > 0 && k !== 'flowers' && k !== 'reeds', sway: k === 'grove' || k === 'grove2' || k === 'reeds' || k === 'flowers' ? 0.03 : 0 }));
    for (const [k, list] of Object.entries(small)) this.decor.add(instances(k, list, { shadow: this.q.shadow > 1024 && k !== 'grass' && k !== 'lily', sway: k === 'grass' ? 0.12 : 0, rim: 0.2 }));
  }

  setColors(list) { this.colors = list.map(c => new THREE.Color(c)); }

  sync(s, now = false) {
    this.s = s;
    if (s.ter.join('') + s.hgt.join('') !== this.sig) this.rebuild();
    for (const k of this.crystals) {
      const o = s.own[k.c], col = o >= 0 ? this.colors[o] : null;
      k.dais.material.userData.u.uTint.value.set(col || 0x777066); k.cr.material.userData.u.uTint.value.set(col || 0xffd890);
    }
    if (now) this.update(10);
  }
  /** Leaves a scorch where a piece was struck down. */
  scar(c, k = 0.5) { if (!this.g || c < 0 || c >= this.g.n) return; const i = (this.g.n + c) * 4 + 1; this.data[i] = Math.min(255, this.data[i] + k * 255); this.dtex.needsUpdate = true; }
  highlight(map) { // map: Map|object cell -> HL
    this.hl.fill(0);
    if (map) for (const [c, v] of map) this.hl[c] = v;
    for (let c = 0; c < this.g.n; c++) this.data[(this.g.n + c) * 4] = this.hl[c];
    this.dtex.needsUpdate = true;
  }
  update(dt) {
    if (!this.s) return;
    const s = this.s, k = Math.min(1, dt / T.claimS * 2.5); let dirty = false;
    for (let c = 0; c < this.g.n; c++) {
      const o = s.own[c], i = c * 4, want = o >= 0 ? 1 : 0, col = o >= 0 ? this.colors[o] : null;
      let a = this.own[i + 3];
      if (col) {
        const same = Math.abs(this.own[i] - col.r) + Math.abs(this.own[i + 1] - col.g) + Math.abs(this.own[i + 2] - col.b) < 0.01;
        if (same && a === 1) continue;
        if (a < 0.02 || dt > 1) { this.own[i] = col.r; this.own[i + 1] = col.g; this.own[i + 2] = col.b; }
        else { this.own[i] += (col.r - this.own[i]) * k; this.own[i + 1] += (col.g - this.own[i + 1]) * k; this.own[i + 2] += (col.b - this.own[i + 2]) * k; if (Math.abs(this.own[i] - col.r) + Math.abs(this.own[i + 1] - col.g) + Math.abs(this.own[i + 2] - col.b) < 0.02) { this.own[i] = col.r; this.own[i + 1] = col.g; this.own[i + 2] = col.b; } }
      } else if (a === 0) continue;
      a = want > a ? Math.min(1, a + k) : Math.max(0, a - k); this.own[i + 3] = a;
      this.data[i] = this.own[i] * 255; this.data[i + 1] = this.own[i + 1] * 255; this.data[i + 2] = this.own[i + 2] * 255; this.data[i + 3] = a * 255; dirty = true;
    }
    if (dirty) this.dtex.needsUpdate = true;
    const t = shared.uTime.value;
    for (const q of this.crystals) { q.cr.rotation.y = t * 0.6 + q.c; q.cr.position.y = q.y + Math.sin(t * 1.3 + q.c) * 0.12; }
  }
}
