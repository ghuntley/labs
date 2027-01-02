// Hair and beards at runtime: expands stored guide strands into cards over a scalp cap.
import * as THREE from '../three.js';
import { BONE } from '../core/rig.js';
import { registerMaterial } from '../core/engine.js';
import { decode, octDecode } from './pack.js';
import { colorOf } from './recipe.js';
import { wearer, mapperFor } from './wearer.js';

// Seam with the rest of attire. index.js calls, through plugins.js:
//   install(api)            register the `hair` family
//   decodeGroom(asset)      after loading any asset whose meta.type is 'hair' or 'beard'
//   hairPart(api, look, asset, spec) -> part { kind, id, asset, mat, mats, geo, mesh, sim, lod, tris, calls,
//                                             refresh(lod), setColor(rgb, slot), apply?(dt), dispose?() }
// Grooms are listed in <base>/hair.bin ({ items: { id: { file, tris, bytes } } }) and live under <base>/hair/.


export function decodeGroom(a) {
  const pk = a.pk, M = a.meta, A = pk.arrays;
  const g = { n: M.cards || 0 };
  if (g.n) {
    Object.assign(g, { cpos: decode(pk, 'cpos'), cnrm: octDecode(decode(pk, 'cnrm')), wid: decode(pk, 'cwid'), sh: A.csh, card: A.card, card2: A.card2, cj: A.cj, cw: A.cw });
    g.start = new Uint32Array(g.n + 1);
    for (let i = 0; i < g.n; i++) g.start[i + 1] = g.start[i] + g.card[i * 4];
  }
  if (A.pos) Object.assign(g, { pos: decode(pk, 'pos'), nrm: octDecode(decode(pk, 'nrm')), tan: octDecode(decode(pk, 'tan')), uv: decode(pk, 'uv'), caux: A.caux, j: A.j, w: A.w, idx: decode(pk, 'idx') });
  a.groom = g; return g;
}

const u8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * Builds card geometry for the first `count` cards. cpos, cposCap: fitted positions.
 * keep(i) may drop cards; squeeze(P, i) may move points (under hats).
 */
export function buildCards(M, g, count, cpos = g.cpos, cap = g.pos, keep = null) {
  const nc = cap ? cap.length / 3 : 0;
  let nv = nc, ni = g.idx ? g.idx.length : 0;
  const use = [];
  for (let i = 0; i < count; i++) { if (keep && !keep(i)) continue; use.push(i); const K = g.card[i * 4]; nv += K * 2; ni += (K - 1) * 6; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), T = new Float32Array(nv * 4);
  const H = new Uint8Array(nv * 4), H2 = new Uint8Array(nv * 4), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4);
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const skull = M.fit?.skull || [0, 1.7, 0];
  let io = 0, v = nc;
  if (nc) {
    P.set(cap); N.set(g.nrm); UV.set(g.uv); J.set(g.j); W.set(g.w); I.set(g.idx); io = g.idx.length;
    for (let i = 0; i < nc; i++) {
      T[i * 4] = g.tan[i * 3]; T[i * 4 + 1] = g.tan[i * 3 + 1]; T[i * 4 + 2] = g.tan[i * 3 + 2];
      H[i * 4] = 60; H[i * 4 + 1] = g.caux[i * 2]; H[i * 4 + 2] = 128; H[i * 4 + 3] = g.caux[i * 2 + 1];
      H2[i * 4] = 255; H2[i * 4 + 1] = u8(0.5 + (g.pos[i * 3] - skull[0]) * 40);
    }
  }
  const src = new Int32Array(nv).fill(-1);
  for (const c of use) {
    const K = g.card[c * 4], r = M.tiles[g.card[c * 4 + 1]], rnd = g.card[c * 4 + 2], al = g.card[c * 4 + 3], o = g.start[c];
    const flip = rnd & 1, tint = g.card2[c * 4] || u8(0.5 + (g.cpos[o * 3] - skull[0]) * 40), fade = g.card2[c * 4 + 1], layer = g.card2[c * 4 + 2], tw = (g.card2[c * 4 + 3] - 128) / 127;
    for (let k = 0; k < K; k++) {
      const i = o + k, a = (k ? i - 1 : i) * 3, b = (k < K - 1 ? i + 1 : i) * 3, q = i * 3;
      let tx = cpos[b] - cpos[a], ty = cpos[b + 1] - cpos[a + 1], tz = cpos[b + 2] - cpos[a + 2];
      let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const nx = g.cnrm[q], ny = g.cnrm[q + 1], nz = g.cnrm[q + 2];
      let sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx;
      l = Math.hypot(sx, sy, sz); if (l < 1e-4) { sx = 1; sy = 0; sz = 0; l = 1; }
      sx /= l; sy /= l; sz /= l;
      // twist turns the card about its strand; shading keeps the normal of the mass
      sx += nx * tw; sy += ny * tw; sz += nz * tw; l = Math.hypot(sx, sy, sz); sx /= l; sy /= l; sz /= l;
      const hw = g.wid[i] * 0.5, t = k / (K - 1);
      for (let s = 0; s < 2; s++, v++) {
        const e = s ? hw : -hw;
        P[v * 3] = cpos[q] + sx * e; P[v * 3 + 1] = cpos[q + 1] + sy * e; P[v * 3 + 2] = cpos[q + 2] + sz * e;
        N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz;
        UV[v * 2] = (s ^ flip) ? r[2] : r[0]; UV[v * 2 + 1] = r[1] + (r[3] - r[1]) * t;
        T[v * 4] = tx; T[v * 4 + 1] = ty; T[v * 4 + 2] = tz; T[v * 4 + 3] = e;
        H[v * 4] = u8(t); H[v * 4 + 1] = g.sh[i]; H[v * 4 + 2] = rnd; H[v * 4 + 3] = fade && t > 0.5 ? Math.round(al * (1 - (fade / 255) * (t - 0.5) * 2)) : al;
        H2[v * 4 + 1] = tint; H2[v * 4 + 2] = layer; H2[v * 4 + 3] = (s ^ flip) ? 255 : 0;
        for (let m = 0; m < 4; m++) { J[v * 4 + m] = g.cj[i * 4 + m]; W[v * 4 + m] = g.cw[i * 4 + m]; }
        src[v] = i;
      }
      if (k < K - 1) { const b0 = v - 2; I[io++] = b0; I[io++] = b0 + 1; I[io++] = b0 + 2; I[io++] = b0 + 1; I[io++] = b0 + 3; I[io++] = b0 + 2; }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); geo.setAttribute('aTan', new THREE.BufferAttribute(T, 4));
  geo.setAttribute('aHair', new THREE.BufferAttribute(H, 4, true)); geo.setAttribute('aHair2', new THREE.BufferAttribute(H2, 4, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  return { geo, src, nc, tris: ni / 3 };
}

/** Index ranges: how many indices cover the cap plus the first n cards. */
function ranges(g, n) {
  const ends = new Uint32Array(n + 1); ends[0] = g.idx ? g.idx.length : 0;
  for (let i = 0; i < n; i++) ends[i + 1] = ends[i] + (g.card[i * 4] - 1) * 6;
  return ends;
}

/** Lets a beard follow the face morphs of the skin beneath it. */
function followFace(fig, built, reach) {
  const part = fig.parts?.head, morph = part?.morph; if (!morph?.list?.length) return null;
  const base = morph.base, nb = base.length / 3, pos = built.geo.attributes.position, P = pos.array, nv = P.length / 3;
  // coarse grid over the face vertices that move
  const moving = new Uint8Array(nb); for (const m of morph.list) for (const i of m.index) moving[i] = 1;
  const cell = 0.012, grid = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  for (let i = 0; i < nb; i++) {
    const k = key(Math.floor(base[i * 3] / cell), Math.floor(base[i * 3 + 1] / cell), Math.floor(base[i * 3 + 2] / cell));
    let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(i);
  }
  const bind = new Int32Array(nv).fill(-1), fall = new Float32Array(nv), users = new Map();
  for (let v = 0; v < nv; v++) {
    const s = built.src[v];
    if (s >= 0 && v > 0 && built.src[v - 1] === s) { bind[v] = bind[v - 1]; fall[v] = fall[v - 1]; }
    else {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let best = -1, bd = reach * reach;
      for (let R = 1; R <= 2 && best < 0; R++) for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) {
        const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
        for (const i of l) { const d = (base[i * 3] - x) ** 2 + (base[i * 3 + 1] - y) ** 2 + (base[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && moving[best]) { bind[v] = best; fall[v] = Math.min(1, 1.5 - Math.sqrt(bd) / reach); }
    }
    if (bind[v] >= 0) { let u = users.get(bind[v]); if (!u) users.set(bind[v], u = []); u.push(v); }
  }
  if (!users.size) return null;
  const list = [];
  for (const m of morph.list) {
    if (/^(eye|brow)/.test(m.name)) continue;
    const I = [], D = [];
    for (let i = 0; i < m.index.length; i++) {
      const u = users.get(m.index[i]); if (!u) continue;
      const dx = m.delta[i * 3], dy = m.delta[i * 3 + 1], dz = m.delta[i * 3 + 2];
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 2e-4) continue;
      for (const v of u) { I.push(v); D.push(dx * fall[v], dy * fall[v], dz * fall[v]); }
    }
    if (I.length) list.push({ m, I: Uint32Array.from(I), D: Float32Array.from(D), w: 0 });
  }
  const rest = P.slice(); pos.setUsage(THREE.DynamicDrawUsage);
  return () => {
    let dirty = false; for (const e of list) if (e.w !== e.m.w) { e.w = e.m.w; dirty = true; }
    if (!dirty) return;
    P.set(rest);
    for (const e of list) { if (!e.w) continue; const { I, D, w } = e; for (let i = 0; i < I.length; i++) { const o = I[i] * 3; P[o] += D[i * 3] * w; P[o + 1] += D[i * 3 + 1] * w; P[o + 2] += D[i * 3 + 2] * w; } }
    pos.needsUpdate = true;
  };
}

/** Refits a groom: the head carries what lies on it, the trunk what hangs below. */
export function fitGroom(fig, a, W = wearer(fig)) {
  const g = a.groom, M = mapperFor(W, a, 0); if (!M) return { cpos: g.cpos, cap: g.pos, map: null };
  if (W.fits.has(a.file)) return W.fits.get(a.file);
  const h = a.cage.head, p = [0, 0, 0], q = [0, 0, 0];
  const map = (x, y, z, out) => {
    M.one(5, x, y, z, p);
    const t = a.meta.type === 'beard' ? 0 : Math.min(1, Math.max(0, (h[1] - 0.9 * h[3] - y) / (1.3 * h[3])));
    if (t > 0) { M.one(0, x, y, z, q); const e = t * t * (3 - 2 * t); for (let i = 0; i < 3; i++) p[i] += (q[i] - p[i]) * e; }
    out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out;
  };
  const all = (src, f) => { if (!src) return src; const o = new Float32Array(src.length), v = [0, 0, 0]; for (let i = 0; i < src.length; i += 3) { f(src[i], src[i + 1], src[i + 2], v); o[i] = v[0]; o[i + 1] = v[1]; o[i + 2] = v[2]; } return o; };
  const r = { cpos: all(g.cpos, map), cap: all(g.pos, (x, y, z, o) => M.one(5, x, y, z, o)), map, radius: n => M.ratio[M.cageOf(BONE[n] ?? 0)] };
  W.fits.set(a.file, r); return r;
}

export function install(api) {
  const engine = api.engine, gl = api.gl; let tex = null;
  api.hairMap = () => tex ||= engine.assets.texture(api.path('hair/strands.webp'), { srgb: false, repeat: false, max: api.tier().hairTex }).catch(e => { console.warn('attire: hair atlas missing', e.message); return null; });
  api.hairMat = o => {
    if (!gl) {
      const m = engine.material('standard', { color: new THREE.Color(...o.color), roughness: 0.6, map: o.cards ? null : o.map || null });
      m.side = THREE.DoubleSide; m.userData.kit ||= { set() {}, setLight() {} }; return m;
    }
    const m = gl.hairMaterial(engine, o), kit = m.userData.kit, U = kit.uniforms, st = {};
    U.uFxC.value.y = engine.comfort?.motion ?? 1;
    const S = { wet: ['uHP', 'z'], snow: ['uHS', 'x'], frost: ['uHS', 'x'], dirt: ['uHS', 'y'], grey: ['uCol', 'w'] };
    kit.set = (n, v) => {
      st[n] = v;
      if (S[n]) U[S[n][0]].value[S[n][1]] = Math.min(1, Math.max(0, +v || 0)); else gl.fxSet(U, n, v, colorOf, api.gain(o));
      return kit;
    };
    kit.get = n => st[n] ?? 0;
    m.userData.attire = true;
    return m;
  };
  registerMaterial(engine.backend, 'hair', p => {
    if (p.attire) return api.hairMat(p.attire);
    const m = api.hairMat({ color: colorOf(p.color ?? p.hex ?? 'brown'), grey: p.grey, root: colorOf(p.root), tip: colorOf(p.tip), streak: colorOf(p.streak), shine: p.shine, map: p.map?.isTexture ? p.map : null, cutoff: p.alphaTest });
    for (const s of ['wet', 'snow', 'dirt']) if (p[s] != null) m.userData.kit.set(s, p[s]);
    return m;
  });
  api._loadHair = a => { decodeGroom(a); };
  api._hairPart = (look, a, g) => hairPart(api, look, a, g);
}

const SHARE = [1, 0.55, 0.3];

export async function hairPart(api, look, a, spec) {
  const M = a.meta, g = a.groom, fig = look.figure, tier = api.tier();
  const map = await api.hairMap();
  const fit = fitGroom(fig, a, look.wearer);
  const count = Math.max(Math.min(g.n, 24), Math.round(g.n * tier.hair));
  const built = buildCards(M, g, count, fit.cpos, fit.cap, fit.keep);
  const ends = fit.keep ? null : ranges(g, count);
  const twoPass = !!tier.fringe;
  const o = { map, cards: true, twoPass, color: spec.color, grey: spec.grey, root: spec.root, tip: spec.tip, streak: spec.streak || spec.split, split: !!spec.split,
    streakShare: spec.streakShare, shine: (spec.shine ?? 1) * api.tuning.hairShine * (M.shine ?? 1), attireOwned: !!fig.cast, dither: true, capTile: M.capTile };
  const mat = api.hairMat(o), mats = [mat], U = mat.userData.kit.uniforms;

  const bones = [], inv = [], J = fig.joints;
  for (let i = 0; i < M.nb; i++) { bones.push(fig.bones[i]); inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2])); }
  const part = { kind: M.type, id: M.id, asset: a, mat, mats, geo: built.geo, lod: -1, spec };
  part.sim = M.sims && api._motion ? api._motion(look, part, M, bones, inv, fit) : null;
  if (M.sims && !part.sim) for (const s of M.sims) for (let i = 0; i < s.rows * s.cols; i++) { bones[s.base + i] = fig.bones[BONE.head]; inv[s.base + i] = inv[BONE.head]; }
  const skel = new THREE.Skeleton(bones, inv), mesh = new THREE.SkinnedMesh(built.geo, mat);
  mesh.name = 'attire:' + M.id; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.userData.kit = { character: true, dynamic: true };
  if (mat.userData.depth) mesh.customDepthMaterial = mat.userData.depth;
  mesh.bind(skel, new THREE.Matrix4()); part.mesh = mesh;
  let fringe = null;
  if (twoPass && U?.uHP) {
    const fm = api.hairMat({ ...o, uniforms: U, fringe: true }); mats.push(fm);
    fringe = new THREE.SkinnedMesh(built.geo, fm); fringe.bind(skel, new THREE.Matrix4());
    fringe.frustumCulled = false; fringe.castShadow = false; fringe.receiveShadow = true; fringe.renderOrder = 2;
    fringe.userData.kit = { character: true, dynamic: true, noShadow: true }; mesh.add(fringe);
  }
  if (M.type === 'beard' && tier.hair >= 0.45) {
    const f = followFace(fig, built, 0.03);
    if (f) {
      // morphs carry the jaw now
      const j = built.geo.attributes.skinIndex.array; for (let i = 0; i < j.length; i++) if (j[i] === BONE.jaw) j[i] = BONE.head;
      part.apply = f;
    }
  }
  part.refresh = lod => {
    const n = Math.max(Math.min(count, 16), Math.round(count * SHARE[Math.min(lod, 2)]));
    const ni = ends ? ends[n] : built.tris * 3;
    built.geo.setDrawRange(0, ni); part.lod = lod; part.tris = ni / 3;
    const share = g.n ? (ends ? n : count) / g.n : 1;
    if (U?.uWide) { U.uWide.value = Math.min(1.2, (1 / Math.sqrt(share) - 1) * 0.9); U.uHS.value.w = 1 + (1 - share) * 0.5; }
    if (fringe) fringe.visible = lod === 0;
    part.calls = fringe?.visible ? 2 : 1;
  };
  part.setColor = (c, slot) => {
    if (!U?.uCol) { mat.color?.setRGB(...c); return; }
    const u = { root: U.uRoot, tip: U.uTip, streak: U.uStreak }[slot];
    if (u) u.value.set(c[0], c[1], c[2], slot === 'streak' ? (spec.streakShare ?? 0.25) : 1); else { U.uCol.value.set(c[0], c[1], c[2], U.uCol.value.w); fig.setScalp?.({ color: c }); }
  };
  for (const s of ['wet', 'snow', 'dirt']) if (look.recipe.state[s] != null) mat.userData.kit.set(s, look.recipe.state[s]);
  if (M.type === 'hair') fig.setScalp?.({ color: spec.color, amount: M.scalp ?? 1 });
  return part;
}
