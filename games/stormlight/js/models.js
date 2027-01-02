// Blender-built props and creatures, and the physically based surfaces they share.
import * as THREE from './three.js';
import { pack, image, json } from './assets.js';
import { surface, SURF_STATE, setSurfaceTier } from './surface.js';
import { measure, FAR } from '../core/relief.js';
export { surface };

// Relief depth in metres for each scanned surface.
export const DEPTH = { ground: 0.07, cliff: 0.3, dirt: 0.05, moss: 0.05, obsidian: 0.05, sand: 0.04, ash: 0.04, mud: 0.05, grass: 0.04, blocks: 0.05, ashlar: 0.025, flag: 0.05, paving: 0.035, marble: 0.006, plaster: 0.012, planks: 0.02, wood: 0.008, bark: 0.05, coral: 0.04, cracked: 0.05, roof: 0.05, bands: 0.012 };
const MATTE = new Set(['ground', 'cliff', 'dirt', 'moss', 'sand', 'grass', 'cracked', 'ash', 'mud']);
const COURSED = new Set(['blocks', 'ashlar', 'paving', 'marble', 'planks', 'wood', 'flag', 'roof']);

const STONE = { wear: 0.7, wearC: [1.35, 1.32, 1.28], age: 0.8, imp: 0.4, grow: 1, cav: 0.6 };
const TIMBER = { wear: 0.8, wearC: [1.6, 1.45, 1.25], age: 0.7, imp: 0.6, grow: 0.5, cav: 0.5, polish: 1 };
// material -> [texture, metres per tile, roughness, metalness, extra]
const SURF = {
  rock: ['ground', 3, 1, 0, { ...STONE, wear: 0.4 }], cliff: ['cliff', 9, 1, 0, { ...STONE, wear: 0.3 }], stone: ['blocks', 3, 1, 0, STONE], ashlar: ['ashlar', 4, 1, 0, { ...STONE, age: 0.6, grow: 0.6 }],
  marble: ['marble', 3, 1, 0, { wear: 0.4, wearC: [1.1, 1.1, 1.1], age: 0.35, imp: 1, grow: 0.2, cav: 0.3, polish: 1, sss: [0.25, 0.18, 0.12] }],
  plaster: ['plaster', 3, 1, 0, { gain: 1.7, ...STONE, wear: 0.6, wearC: [0.8, 0.75, 0.7], cav: 0.3 }],
  planks: ['planks', 2, 1, 0, { gain: 1.5, ...TIMBER }], wood: ['wood', 1.2, 1, 0, { gain: 2.2, ...TIMBER, grow: 0.3 }], bark: ['bark', 1.5, 1, 0, { wear: 0.2, age: 0.6, imp: 0.2, grow: 1, cav: 0.6 }],
  cloth: ['linen', 0.5, 0.9, 0, { side: 2, grain: 0.5, bump: 0.7, wear: 0.4, wearC: [1.3, 1.3, 1.3], age: 0.6, imp: 0.3, grow: 0, sss: [0.5, 0.45, 0.4], through: 0.5 }],
  metal: ['brushed', 0.5, 0.3, 1, { grain: 1, bump: 0.5, wear: 1, wearC: [1.4, 1.4, 1.4], age: 0.4, imp: 1, grow: 0 }],
  gold: ['brushed', 0.6, 0.32, 1, { base: '#d8b060', grain: 1, bump: 0.5, wear: 1, wearC: [1.3, 1.3, 1.3], age: 0.35, imp: 1, grow: 0 }],
  glow: [null, 0, 1, 0, { glow: 3.5 }], leaf: ['vein', 0.5, 0.6, 0, { side: 2, sway: 1, grain: 1, bump: 0.7, wear: 0, age: 0.1, imp: 0.4, grow: 0, sss: [0.5, 0.6, 0.25], through: 0.8 }],
  shell: ['coral', 0, 0.62, 0.05, { side: 2, detail: 1, tile: 2.5, wear: 0.5, wearC: [1.4, 1.3, 1.2], age: 0.4, imp: 0.6, grow: 0, cav: 0.5, sss: [0.35, 0.15, 0.08], rim: 0.6 }],
  cards: ['foliage', 0, 0.8, 0, { cards: 1 }],
  crystal: ['facet', 1.2, 0.2, 0.2, { glow: 0.22, side: 2, base: '#8a8a9a', grain: 1, bump: 0.8, wear: 0.3, age: 0.1, imp: 0.6, grow: 0, sss: [0.8, 0.8, 0.8], through: 0.8 }],
  plain: ['grain', 0.8, 0.6, 0, { grain: 1, bump: 0.5, wear: 0.6, wearC: [1.4, 1.35, 1.3], age: 0.5, imp: 0.8, grow: 0.1 }],
  roof: ['roof', 3, 1, 0, STONE], obsidian: ['obsidian', 4, 0.7, 0.1, { wear: 0.5, wearC: [2, 2, 2.2], age: 0.3, imp: 0.8, grow: 0, cav: 0.5 }],
  bands: ['bands', 14, 1, 0, { gain: 1.1, wear: 0.4, age: 0.35, imp: 0.6, grow: 0.2, cav: 0.15 }],
  paper: ['fibre', 0.4, 0.85, 0, { grain: 1, bump: 0.5, wear: 0.5, wearC: [0.85, 0.75, 0.6], age: 0.4, imp: 0.3, grow: 0, sss: [0.5, 0.4, 0.3], through: 0.3 }],
  moss: ['moss', 3, 1, 0, STONE], iron: ['forged', 0.8, 0.45, 0.9, { base: '#6e6a66', grain: 1, bump: 0.7, rust: 1, wear: 1, wearC: [2.2, 2.2, 2.3], age: 0.6, imp: 1, grow: 0 }], flame: [null, 0, 1, 0, { glow: 4 }],
};
export const lib = { models: {}, mats: {}, tex: {}, time: SURF_STATE.time, wind: SURF_STATE.wind, wet: SURF_STATE.wet };

export async function loadTex(name, srgb) {
  const key = name; if (lib.tex[key]) return lib.tex[key];
  return (lib.tex[key] = image('tex/' + name).then(img => {
    let src = img;
    if (lib.maxTex && img.width > lib.maxTex) { const c = document.createElement('canvas'); c.width = c.height = lib.maxTex; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
    const t = new THREE.Texture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = lib.aniso || 4; t.needsUpdate = true; t.flipY = false; return t;
  }));
}
const heightTex = name => (DEPTH[name] ? loadTex(name + '_h') : null);

/** Terrain and cliff material. `tile` is the metres one repeat covers. */
export async function groundMat(a, b, o = {}) {
  const [ta, na, tb, nb, ha, hb] = await Promise.all([loadTex(a, true), loadTex(a + '_n'), b && loadTex(b, true), b && loadTex(b + '_n'), o.far ? null : heightTex(a), b && !o.far ? heightTex(b) : null]);
  const tile = o.tile || 5, depth = o.far ? 0 : (o.depth ?? DEPTH[a] * Math.min(2.5, Math.max(0.8, tile / 4)));
  return surface(ta, na, { macro: true, ground: true, matte: MATTE.has(a) ? 0.35 : 0, splat: tb, splatN: nb, h: ha, h2: hb, depth, tile, keep: COURSED.has(a), wear: 0.25, age: 0.5, imp: 0.5, grow: 0, cav: 0.45, ...o });
}

export async function loadModels(gfx) {
  lib.noise = SURF_STATE.noise = gfx.noise; lib.maxTex = gfx.q.tex; lib.aniso = Math.min(8, gfx.r.capabilities.getMaxAnisotropy());
  SURF_STATE.q = gfx.q; gfx.onTier = setSurfaceTier;
  const [P, avg, wear] = await Promise.all([pack('props'), json('assets/tex/avg.json'), loadTex('wear')]);
  lib.P = P; lib.avg = avg; SURF_STATE.wear = wear;
  await Promise.all(P.mats.map(async (name, i) => {
    const [t, tile0, rough, metal, x = {}] = SURF[name]; let m; const tile = x.tile || tile0 || 1.2;
    const fin = { wear: x.wear, wearC: x.wearC, age: x.age, imp: x.imp, grow: x.grow, cav: x.cav, polish: x.polish, sss: x.sss, through: x.through, rim: x.rim, seam: x.seam, tile, form: true };
    if (x.cards) { m = surface(await loadTex(t, true), null, { rough, side: 2, sway: true, cards: true, sss: [0.45, 0.55, 0.2], through: 0.7 }); m.alphaTest = 0.4; m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping; }
    else if (name === 'glow' || name === 'flame') { m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(x.glow, x.glow, x.glow) }); }
    else if (x.grain) {
      const [a, n] = await Promise.all([loadTex(t), loadTex(t + '_n')]);
      m = surface(a, n, { ...fin, rough, metal, side: x.side, sway: x.sway, glow: x.glow, color: x.base, grain: x.grain, rust: x.rust });
      m.normalScale.setScalar(x.bump);
    } else {
      const [a, n, h] = await Promise.all([loadTex(t, true), loadTex(t + '_n'), heightTex(t)]);
      m = surface(a, n, { ...fin, h, depth: DEPTH[t], rough: x.detail ? rough * 1.15 : rough, metal, side: x.side, detail: x.detail });
      m.userData.tex = t;
      if (x.gain) m.color.setScalar(x.gain);
    }
    m.name = name; m.userData.tile = tile; lib.mats[i] = m; lib.mats[name] = m;
  }));
}
/** A copy of a shared surface, for one-off changes such as drawing both sides. */
export function variant(name, o) {
  const s = lib.mats[name], m = surface(s.map, s.normalMap, { ...s.userData.o, ...o }); m.color.copy(s.color); m.normalScale.copy(s.normalScale); m.userData.tile = s.userData.tile; return m;
}

const srgb = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LUT = Float32Array.from({ length: 256 }, (_, i) => srgb(i / 255));
const UNLIT = new Set([12, 13, 23, 24]);

/** Decoded model: float arrays in model space with projected UVs and measured relief. */
export function model(name) {
  if (lib.models[name]) return lib.models[name];
  const P = lib.P, d = P.models[name] || P.models.rock, V = P.v, [v0, nv, i0, ni, lx, ly, lz, ex, ey, ez] = d;
  const p0 = new Float32Array(nv * 3), n0 = new Float32Array(nv * 3), m0 = V.mat.subarray(v0, v0 + nv), k0 = V.part.subarray(v0, v0 + nv), rig = !!P.rigs[name];
  for (let i = 0; i < nv; i++) {
    const s = v0 + i; p0[i * 3] = lx + (V.pos[s * 3] / 65535) * ex; p0[i * 3 + 1] = ly + (V.pos[s * 3 + 1] / 65535) * ey; p0[i * 3 + 2] = lz + (V.pos[s * 3 + 2] / 65535) * ez;
    for (let c = 0; c < 3; c++) n0[i * 3 + c] = V.nrm[s * 3 + c] / 127;
  }
  const R = measure(p0, n0, V.idx.subarray(i0, i0 + ni), { group: i => m0[i] * 256 + (rig ? k0[i] : 0), skip: i => UNLIT.has(m0[i]), ground: rig ? undefined : 0 });
  const n = R.src.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = R.uv, mat = new Uint8Array(n), part = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const j = R.src[i], s = v0 + j; mat[i] = m0[j]; part[i] = k0[j];
    for (let c = 0; c < 3; c++) { pos[i * 3 + c] = p0[j * 3 + c]; nor[i * 3 + c] = n0[j * 3 + c]; col[i * 4 + c] = LUT[V.col[s * 4 + c]]; }
    col[i * 4 + 3] = 0.35 + 0.65 * (V.col[s * 4 + 3] / 255);
    if (mat[i] === 24) { const q = part[i] & 3; uv[i * 2] = (part[i] >> 2) * 0.5 + (q === 1 || q === 2 ? 0.5 : 0); uv[i * 2 + 1] = q >= 2 ? 0 : 1; continue; }
    const t = 1 / lib.mats[mat[i]].userData.tile;
    if (mat[i] === 13) { uv[i * 2] = (pos[i * 3] + pos[i * 3 + 1] * 0.5) * t; uv[i * 2 + 1] = (pos[i * 3 + 2] + pos[i * 3 + 1] * 0.5) * t; continue; }
    uv[i * 2] *= t; uv[i * 2 + 1] *= t;
  }
  return (lib.models[name] = { name, pos, nor, col, uv, edge: R.edge, form: R.form, mat, part, idx: R.idx, nv: n, min: [lx, ly, lz], size: [ex, ey, ez] });
}

/** A box with chamfered edges, centred on the origin. Each face owns half of every chamfer around it. */
export function bevelBox(w, h, d, b) {
  const H = [w / 2, h / 2, d / 2]; b = Math.min(b, Math.min(...H) * 0.45);
  const pos = [], nor = [], idx = [];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const ua = (a + 1) % 3, va = (a + 2) % 3, base = pos.length / 3;
    const ring = (A) => (b > 0 ? [-A, -A + b, A - b, A] : [-A, A]);
    const U = ring(H[ua]), W = ring(H[va]), N = U.length;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * H[a]; p[ua] = U[i]; p[va] = W[j]; n[a] = s;
      if (b > 0) {
        const ou = i === 0 ? -1 : i === 3 ? 1 : 0, ov = j === 0 ? -1 : j === 3 ? 1 : 0;
        if (ou || ov) {
          // outer ring lies on the middle of the chamfer
          const k = ou && ov ? b * 2 / 3 : b / 2; p[a] = s * (H[a] - k);
          if (ou) { p[ua] = ou * (H[ua] - k); n[ua] = ou; } if (ov) { p[va] = ov * (H[va] - k); n[va] = ov; }
          const l = Math.hypot(...n); for (let c = 0; c < 3; c++) n[c] /= l;
        }
      }
      pos.push(...p); nor.push(...n);
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const q = base + j * N + i, e = q + 1, g = q + N, r = g + 1;
      if (s > 0) idx.push(q, e, r, q, r, g); else idx.push(q, r, e, q, g, r);
    }
  }
  return { pos, nor, idx };
}

/** Accumulates transformed static geometry, one buffer per material. */
export class Batch {
  constructor() { this.b = new Map(); this.placed = []; }
  get(mat) { let b = this.b.get(mat); if (!b) this.b.set(mat, (b = { pos: [], nor: [], col: [], uv: [], edge: [], form: [], idx: [], n: 0 })); return b; }
  /** `swap` maps material names to other materials. */
  add(name, x = 0, y = 0, z = 0, ry = 0, s = 1, tint = null, filter = null, swap = null) {
    const M = typeof name === 'string' ? model(name) : name, c = Math.cos(ry), sn = Math.sin(ry), [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    const maps = new Map(), sc = (sx + sy + sz) / 3;
    // shift the texture per placement so repeated props differ
    const off = this.still ? 0 : ((x * 0.731 + z * 0.377) % 1 + 1) % 1;
    if (!this.still) this.placed.push({ M, x, y, z, ry, sx, sy, sz });
    for (let i = 0; i < M.idx.length; i += 3) {
      const v = M.idx[i]; if (filter && !filter(v, M)) continue;
      let mat = lib.mats[M.mat[v]]; if (swap?.[mat.name]) mat = swap[mat.name]; let e = maps.get(mat); if (!e) maps.set(mat, (e = { b: this.get(mat), re: new Map() }));
      for (let k = 0; k < 3; k++) {
        const j = M.idx[i + k]; let o = e.re.get(j);
        if (o === undefined) {
          o = e.b.n++; e.re.set(j, o); const px = M.pos[j * 3] * sx, py = M.pos[j * 3 + 1] * sy, pz = M.pos[j * 3 + 2] * sz, nx = M.nor[j * 3], ny = M.nor[j * 3 + 1], nz = M.nor[j * 3 + 2];
          e.b.pos.push(x + px * c + pz * sn, y + py, z - px * sn + pz * c); e.b.nor.push(nx * c + nz * sn, ny, -nx * sn + nz * c);
          const t = tint && (M.mat[j] === 9 || M.mat[j] === 12 || M.mat[j] === 15 || tint.all) ? tint : null;
          e.b.col.push(M.col[j * 4] * (t ? t.r : 1), M.col[j * 4 + 1] * (t ? t.g : 1), M.col[j * 4 + 2] * (t ? t.b : 1), M.col[j * 4 + 3]);
          if (M.mat[j] === 24) e.b.uv.push(M.uv[j * 2], M.uv[j * 2 + 1]);
          else { const us = sx > 1.5 ? sx : 1; e.b.uv.push(M.uv[j * 2] * us + off, M.uv[j * 2 + 1] * us + off * 0.61); }
          for (let q = 0; q < 4; q++) e.b.edge.push(Math.min(FAR, M.edge[j * 4 + q] * sc));
          e.b.form.push(M.form[j * 4] / sc, M.form[j * 4 + 1] / sc, M.form[j * 4 + 2] * sc, M.form[j * 4 + 3]);
        }
        e.b.idx.push(o);
      }
    }
    return this;
  }
  /** Adds raw three geometry (already in world space) with projected UVs. */
  geo(matName, g, color = 0xffffff, tile) {
    const mat = typeof matName === 'string' ? lib.mats[matName] : matName, b = this.get(mat), t = 1 / (tile || mat.userData.tile || 2), col = new THREE.Color(color);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color, base = b.n;
    const I = g.index ? g.index.array : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
    const R = measure(P, N, I);
    for (let i = 0; i < R.src.length; i++) {
      const j = R.src[i];
      b.pos.push(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); b.nor.push(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]);
      if (C) b.col.push(C.getX(j) * col.r, C.getY(j) * col.g, C.getZ(j) * col.b, 1); else b.col.push(col.r, col.g, col.b, 1);
      b.uv.push(R.uv[i * 2] * t, R.uv[i * 2 + 1] * t);
      for (let q = 0; q < 4; q++) { b.edge.push(R.edge[i * 4 + q]); b.form.push(R.form[i * 4 + q]); }
    }
    for (let i = 0; i < R.idx.length; i++) b.idx.push(base + R.idx[i]);
    b.n += R.src.length; g.dispose(); return this;
  }
  /** A box standing on y. `o.bevel` sets the chamfer; `o.shell` marks enclosing walls whose edges are hidden. */
  box(matName, w, h, d, x, y, z, color = 0xffffff, ry = 0, o = {}) {
    const mat = typeof matName === 'string' ? lib.mats[matName] : matName, b = this.get(mat), t = 1 / (o.tile || mat.userData.tile || 2), col = new THREE.Color(color);
    const shell = o.shell ?? this.shell, thin = Math.min(w, h, d);
    const bev = shell || mat.isMeshBasicMaterial || thin < 0.04 ? 0 : o.bevel ?? Math.min(0.03, Math.max(0.006, thin * 0.06));
    const G = bevelBox(w, h, d, bev), c = Math.cos(ry), sn = Math.sin(ry), base = b.n, H = [w / 2, h / 2, d / 2], per = bev > 0 ? 16 : 4;
    const limit = thin * 0.25, ao = o.ao ?? 1;
    // texture origin follows the world position so neighbouring pieces continue each other
    const ou = x * c - z * sn, ov = x * sn + z * c;
    for (let i = 0; i < G.pos.length / 3; i++) {
      const f = (i / per) | 0, a = f >> 1, px = G.pos[i * 3], py = G.pos[i * 3 + 1], pz = G.pos[i * 3 + 2], nx = G.nor[i * 3], ny = G.nor[i * 3 + 1], nz = G.nor[i * 3 + 2];
      b.pos.push(x + px * c + pz * sn, y + h / 2 + py, z - px * sn + pz * c); b.nor.push(nx * c + nz * sn, ny, -nx * sn + nz * c); b.col.push(col.r, col.g, col.b, ao);
      let u, v, hu, hv, U0, V0;
      if (a === 0) { u = pz; v = -py; hu = H[2]; hv = H[1]; U0 = ov; V0 = -(y + h / 2); } else if (a === 1) { u = px; v = pz; hu = H[0]; hv = H[2]; U0 = ou; V0 = ov; } else { u = px; v = -py; hu = H[0]; hv = H[1]; U0 = ou; V0 = -(y + h / 2); }
      b.uv.push((u + U0) * t, (v + V0) * t);
      if (shell) { b.edge.push(FAR, FAR, FAR, FAR); b.form.push(0, 0, -10, 0); }
      else { b.edge.push(u + hu, v + hv, hu - u, a !== 1 && y < 0.05 ? FAR : hv - v); b.form.push(0, 0, limit, 0); }
    }
    for (const i of G.idx) b.idx.push(base + i);
    b.n += G.pos.length / 3;
    if (!shell && !this.still && y < 0.3 && h > 0.15) this.placed.push({ box: [w, h, d], x, y, z, ry });
    return this;
  }
  build(shadow = true) {
    const grp = new THREE.Group();
    for (const [mat, b] of this.b) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      if (mat.isMeshBasicMaterial) { const c3 = new Float32Array(b.n * 3); for (let i = 0; i < b.n; i++) for (let k = 0; k < 3; k++) c3[i * 3 + k] = b.col[i * 4 + k]; g.setAttribute('color', new THREE.BufferAttribute(c3, 3)); }
      else {
        g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        if (mat.userData.o?.form) { g.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.edge, 4)); g.setAttribute('aForm', new THREE.Float32BufferAttribute(b.form, 4)); }
      }
      g.setIndex(b.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow && !mat.isMeshBasicMaterial; m.receiveShadow = !mat.isMeshBasicMaterial; m.matrixAutoUpdate = false; grp.add(m);
    }
    return grp;
  }
}

const geoCache = {};
function cached(name, key = '', filter, tint) {
  const k = name + key; if (geoCache[k]) return geoCache[k];
  const B = new Batch(); B.still = true;
  return (geoCache[k] = B.add(name, 0, 0, 0, 0, 1, tint, filter).build());
}
export function prop(name, tint, dim) {
  const t = tint ? new THREE.Color(tint) : null; const g = cached(name, tint || '', null, t).clone();
  if (dim) g.traverse(o => { if (o.material?.isMeshBasicMaterial) { const k = 'dim' + o.material.name; o.material = lib.mats[k] ||= Object.assign(o.material.clone(), { name: k, color: new THREE.Color(dim, dim, dim) }); } });
  g.traverse(o => { o.matrixAutoUpdate = true; o.userData.shared = true; }); return g;
}
export function instanced(name, list, shadow = true) {
  const grp = new THREE.Group(), src = cached(name), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  if (!list.length) return grp;
  for (const c of src.children) {
    const im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
    list.forEach((o, i) => { q.setFromAxisAngle(up, o.ry || 0); const s = o.s || 1; m4.compose(new THREE.Vector3(o.x, o.y || 0, o.z), q, new THREE.Vector3(s, s * (o.sy || 1), s)); im.setMatrixAt(i, m4); });
    im.castShadow = shadow && !c.material.isMeshBasicMaterial; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.shared = true; grp.add(im);
  }
  return grp;
}

/** Rigidly articulated creature. */
export class Creature {
  constructor(name, scale = 1, tint) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.body.scale.setScalar(scale); this.root.add(this.body); this.name = name; this.t = Math.random() * 10; this.atk = 0; this.walk = 0; this.die = 0;
    const rig = lib.P.rigs[name], t = tint ? Object.assign(new THREE.Color(tint), { all: true }) : null;
    this.parts = rig.map((r, i) => {
      const g = new THREE.Group(), par = r.p >= 0 ? rig[r.p].o : [0, 0, 0]; g.position.set(r.o[0] - par[0], r.o[1] - par[1], r.o[2] - par[2]);
      const m = cached(name, ':' + i + (tint || ''), (v, M) => M.part[v] === i, t).clone(); m.position.set(-r.o[0], -r.o[1], -r.o[2]); m.traverse(o => { o.matrixAutoUpdate = true; }); g.add(m);
      return { g, r, home: g.position.clone() };
    });
    this.parts.forEach(p => (p.r.p >= 0 ? this.parts[p.r.p].g : this.body).add(p.g));
    const M = model(name); this.height = (M.min[1] + M.size[1]) * scale; this.biped = name === 'thunderclast';
  }
  update(dt, speed, windup, dead) {
    this.t += dt; this.walk = damp1(this.walk, Math.min(speed / 3, 1.2), 6, dt); this.ph = (this.ph || 0) + dt * (this.biped ? 3 : 7) * (0.4 + this.walk);
    this.atk = damp1(this.atk, windup, windup > this.atk ? 5 : 18, dt); if (dead) this.die = Math.min(1, this.die + dt * 1.5);
    const T = this.t, A = this.atk, W = this.walk;
    for (const { g, r, home } of this.parts) {
      const i = r.i || 0, side = i % 2 ? 1 : -1, ph = this.ph + (this.biped ? i * Math.PI : (i % 2) * Math.PI + Math.floor(i / 2) * 1.9);
      g.rotation.set(0, 0, 0);
      switch (r.role) {
        case 'body': g.position.y = home.y + Math.sin(T * 1.5) * 0.03 * home.y + Math.abs(Math.sin(this.ph)) * 0.04 * home.y * W - this.die * home.y * 0.6; g.rotation.x = -A * 0.12 + this.die * 0.2; g.rotation.z = this.die * (this.biped ? 0.2 : 0.25); break;
        case 'chest': g.rotation.x = 0.15 - A * 0.35 + Math.sin(T) * 0.03 + this.die * 0.9; g.rotation.y = Math.sin(this.ph) * 0.12 * W; break;
        case 'head': g.rotation.x = Math.sin(T * 1.3) * 0.05 - A * 0.3; g.rotation.y = Math.sin(T * 0.7) * 0.15; break;
        case 'tail': g.rotation.y = Math.sin(T * 1.6 - i * 0.7) * 0.12; g.rotation.x = -A * 0.08; break;
        case 'leg': if (this.biped || home.y < 2.2 && Math.abs(home.x) < 1) { g.rotation.x = Math.sin(ph) * 0.5 * W; } else { g.rotation.y = Math.sin(ph) * 0.3 * W; g.rotation.z = side * Math.max(0, Math.cos(ph)) * 0.25 * W - side * this.die * 0.3; } break;
        case 'shin': g.rotation.x = this.biped || Math.abs(home.x) < 1 ? Math.max(0, -Math.cos(ph)) * 0.6 * W : 0; break;
        case 'arm': if (this.biped) { g.rotation.x = -Math.sin(ph) * 0.4 * W - A * 2.2; g.rotation.z = side * 0.1; } else { g.rotation.x = -A * 0.7 + Math.sin(T * 2 + i) * 0.06; g.rotation.y = side * A * 0.4; } break;
        case 'claw': g.rotation.x = this.biped ? -0.3 - A * 0.5 : A * 0.5 + Math.sin(T * 2.3 + i) * 0.08; break;
        case 'tendril': g.rotation.y = Math.sin(T * 1.2 + i * 1.7) * 0.35; g.rotation.z = Math.sin(T * 1.7 + i) * 0.2 + A * 0.3; g.rotation.x = Math.cos(T * 1.4 + i * 2) * 0.2; break;
        case 'wing': g.rotation.z = side * Math.sin(T * 28) * 0.7; break;
      }
    }
  }
  dispose() { this.root.removeFromParent(); }
}
const damp1 = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
