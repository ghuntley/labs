// Hair, beards and brows grown strand by strand for one character (tests/big-lebowski/art/cast_build/grooms.py).
// Each groom streams in with its character and is expanded here into layered cards.
import * as THREE from '../../gfx/three.js';
import { unpack } from './pack.js';
import { packNormals, packUV, withLods, useLod, freeShared } from './assemble.js';
import { actorQuality } from '../shared.js';
import { FIBRE_VPARS, FIBRE_MOVE, FIBRE_EXPAND } from './hairlight.js';
import { Lashes } from './lashes.js';
import { buildFibres, followAnchors, VIEW, noteView } from './fibres.js';
import { TUNING as T } from './tuning.js';

export const STRANDS = 'groom/strands.webp';
const atlasOf = detail => (detail >= 3 ? 'groom/strands.hi.webp' : STRANDS);
const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);

/** Grooms loaded so far, by name. */
export class Grooms {
  constructor(assets, tex, detail = 3) { this.assets = assets; this.tex = tex; this.map = new Map(); this.atlas = atlasOf(detail); this.hi = detail >= 3 && T.fibreShare > 0; }
  load(name) {
    let g = this.map.get(name);
    this.tex.get(this.atlas);
    if (g) { g.t = this.tex.epoch; return g; }
    g = { name, data: null, t: this.tex.epoch };
    const get = f => this.assets.buffer(`assets/cast/groom/${f}.bin`).then(unpack).then(decode);
    // single hairs are a separate file that only desktop tiers fetch
    const hi = this.hi ? get(name + '.hi').catch(e => { console.warn('cast groom', name, e); return null; }) : null;
    g.p = this.tex.track(Promise.all([get(name), hi]).then(([d, h]) => { d.hi = h; g.data = d; }).catch(e => { console.warn('cast groom', name, e); }));
    this.map.set(name, g); return g;
  }
  get(name) { return this.map.get(name)?.data || null; }
  trim(live, keep) { for (const [k, g] of this.map) if (g.data && !live.has(k) && this.tex.epoch - g.t > keep) { this.free(g); this.map.delete(k); } }
  free(g) { for (const F of g.data?.grown?.values() || []) if (!F.none) { freeShared(F); F.geo.dispose(); } }
  dispose() { for (const g of this.map.values()) this.free(g); this.map.clear(); }
}

function decode(pk) {
  const M = pk.meta, V = r => (r ? pk.view(r) : null);
  const parts = M.parts.map(p => ({ ...p, hdr: V(p.hdr), pos: pk.f32(p.pos, M.qs), side: V(p.side), nrm: V(p.nrm), att: V(p.att), anc: V(p.anc), fib: V(p.fib),
    cloth: p.cloth ? { ...p.cloth, P: Float32Array.from(p.cloth.P), free: Uint8Array.from(p.cloth.free) } : null }));
  const at = new Map();
  if (M.anc) { const a = V(M.anc), q = pk.f32(M.ancp, M.qs); for (let i = 0; i < a.length; i++) at.set(a[i], [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]); }
  return { ...M, parts, at };
}

// How much wider the fewer cards of each coarser LOD are drawn, and how many rows they skip.
const WIDEN = [1, 1.45, 2.1, 1], SKIP = [1, 2, 3, 1];

/**
 * Expand one part into geometry in bind space. `from` is the finest LOD wanted.
 * help: { clothBind, hairCloth, restOnBack, over }
 */
export function buildStrands(W, A, G, part, body, FP, k, from, help) {
  const K = W.K, nb = K.bones.length, { hdr, pos: P, side, nrm, att, anc } = part, s = body.s * k;
  const ox = body.off[0] * k, oy = body.off[1] * k, oz = body.off[2] * k;
  // choose the cards and rows of every LOD
  const list = []; let p0 = 0, nv = 0; const ni = [0, 0, 0, 0], nl = G.hi ? 4 : 3;
  // Lesser tiers thin the finest cards to a budget, keeping those the next LOD keeps and widening the rest.
  const most = from === 0 && part.kind !== 'brow' ? (T.cardMost[W.detail] || 0) * (part.kind === 'beard' ? 0.5 : 1) : 0;
  let thin = 1, flat = false, skip0 = part.skip?.[0] ?? 1, share1 = 0;
  if (most) {
    let all = 0, two = 0, next = 0, long = 0;
    for (let c = 0; c < part.n; c++) {
      const h = c * 8; if (!(hdr[h + 3] & 1)) continue;
      const r = Math.ceil((hdr[h] - 1) / skip0) * 2; all += r * (hdr[h + 2] - 1); two += r; if (hdr[h + 3] & 2) next += r; long = Math.max(long, hdr[h]);
    }
    if (all > most) {
      flat = true;
      if (two > most * 2 && long > 10 && skip0 === 1) { skip0 = 2; two *= 0.53; next *= 0.53; }
      thin = Math.min(1, most / two); share1 = next / two;
    }
  }
  const extra = thin < 1 ? Math.max(0, (thin - share1) / Math.max(1e-3, 1 - share1)) : 1, widen0 = Math.min(1.5, 1 / Math.sqrt(Math.max(thin, share1)));
  for (let c = 0; c < part.n; c++) {
    const h = c * 8, n = hdr[h], cols = hdr[h + 2], mask = hdr[h + 3];
    for (let l = from; l < nl; l++) {
      if (!(mask >> l & 1)) continue;
      if (l === 0 && thin < 1 && !(mask & 2) && (c * 0.7548777) % 1 >= extra) continue;
      const skip = l === 0 ? skip0 : part.skip?.[l] ?? SKIP[l], rows = [];
      for (let r = 0; r < n - 1; r += skip) rows.push(r);
      rows.push(n - 1);
      const cc = l === 1 || l === 2 || (l === 0 && flat) ? 2 : cols;
      list.push({ c, p0, rows, cc, l }); nv += rows.length * cc; ni[l] += (rows.length - 1) * (cc - 1) * 6;
    }
    p0 += n;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const hr = new Uint8Array(nv * 4), h2 = new Uint8Array(nv * 4), raw = new Float32Array(nv * 3);
  const cl0 = part.cloth, bones = nb + A.nDyn + (cl0 ? cl0.rows * cl0.cols : 0);
  const J = new (bones > 256 ? Uint16Array : Uint8Array)(nv * 4), Wt = new Uint8Array(nv * 4);
  const Idx = nv > 65535 ? Uint32Array : Uint16Array, idx = ni.map(n => new Idx(n)), io = [0, 0, 0, 0];
  const bind = anc ? new Uint16Array(nv) : null;
  let o = 0;
  for (const { c, p0, rows, cc, l } of list) {
    const h = c * 8, n = hdr[h], R = G.tiles[hdr[h + 1]], rnd = hdr[h + 4], bend = hdr[h + 5] / 255, flip = hdr[h + 6];
    let dx = 0, dy = 0, dz = 0;
    if (anc) { const a = anc[c], q = G.at.get(a); if (q) { dx = FP[a * 3] * k - (q[0] * s + ox); dy = FP[a * 3 + 1] * k - (q[1] * s + oy); dz = FP[a * 3 + 2] * k - (q[2] * s + oz); } }
    const widen = (part.widen?.[l] ?? WIDEN[l]) * (l === 0 ? widen0 : 1);
    for (let r = 0; r < rows.length; r++) {
      const i = p0 + rows[r], a = (p0 + Math.max(0, rows[r] - 1)) * 3, b = (p0 + Math.min(n - 1, rows[r] + 1)) * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2], len = Math.hypot(tx, ty, tz) || 1; tx /= len; ty /= len; tz /= len;
      const sx = side[i * 4] / 127, sy = side[i * 4 + 1] / 127, sz = side[i * 4 + 2] / 127, w = (side[i * 4 + 3] + 128) * G.ws * widen;
      const bx = sy * tz - sz * ty, by = sz * tx - sx * tz, bz = sx * ty - sy * tx;
      const nx = nrm[i * 4] / 127, ny = nrm[i * 4 + 1] / 127, nz = nrm[i * 4 + 2] / 127, t = rows[r] / (n - 1);
      for (let j = 0; j < cc; j++) {
        const u = j / (cc - 1), q = u - 0.5, d = cc > 2 ? q * q * 4 * bend * w : 0, v = o + r * cc + j;
        const x = P[i * 3] + sx * q * w - bx * d, y = P[i * 3 + 1] + sy * q * w - by * d, z = P[i * 3 + 2] + sz * q * w - bz * d;
        raw[v * 3] = x; raw[v * 3 + 1] = y; raw[v * 3 + 2] = z;
        pos[v * 3] = x * s + ox + dx; pos[v * 3 + 1] = y * s + oy + dy; pos[v * 3 + 2] = z * s + oz + dz;
        // a rounded lock turns its normals a little across its width
        const e = q * 0.5;
        nor[v * 3] = nx + sx * e; nor[v * 3 + 1] = ny + sy * e; nor[v * 3 + 2] = nz + sz * e;
        len = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1; nor[v * 3] /= len; nor[v * 3 + 1] /= len; nor[v * 3 + 2] /= len;
        tan[v * 3] = tx; tan[v * 3 + 1] = ty; tan[v * 3 + 2] = tz;
        uv[v * 2] = R[0] + (flip ? 1 - u : u) * (R[2] - R[0]); uv[v * 2 + 1] = R[3] - t * (R[3] - R[1]);
        hr[v * 4] = nrm[i * 4 + 3] + 128; hr[v * 4 + 1] = rnd; hr[v * 4 + 2] = att[i * 4]; hr[v * 4 + 3] = att[i * 4 + 1];
        h2[v * 4] = att[i * 4 + 2]; h2[v * 4 + 1] = u * 255; h2[v * 4 + 2] = l === 3 ? 255 : l * 100; h2[v * 4 + 3] = 0;
        J[v * 4] = K.bi.head; Wt[v * 4] = 255;
        if (bind) bind[v] = anc[c];
      }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < cc - 1; j++) {
      const v = o + r * cc + j, I = idx[l]; let m = io[l];
      I[m++] = v; I[m++] = v + 1; I[m++] = v + cc + 1; I[m++] = v; I[m++] = v + cc + 1; I[m++] = v + cc; io[l] = m;
    }
    o += rows.length * cc;
  }
  for (let l = 0; l < from; l++) idx[l] = idx[from];
  let cl = null;
  if (cl0) {
    const it = { pos: raw, n: nv, cloth: cl0 }; help.hairCloth(it);
    const CP = new Float32Array(cl0.P.length); for (let i = 0; i < CP.length; i += 3) { CP[i] = cl0.P[i] * s + ox; CP[i + 1] = cl0.P[i + 1] * s + oy; CP[i + 2] = cl0.P[i + 2] * s + oz; }
    cl = { ...cl0, ...help.restOnBack(cl0, K), P: CP, base: nb + A.nDyn, hair: true };
    if (help.over) { help.over(pos, raw); help.over(CP, cl0.P); }
    A.nDyn += cl0.rows * cl0.cols; A.cloth.push(cl);
    for (let v = 0; v < nv; v++) if (it.cw[v] > 0) help.clothBind(cl, it.cuv[v * 2], it.cuv[v * 2 + 1], it.cw[v], J, Wt, v * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', packNormals(nor)); g.setAttribute('aTan', packNormals(tan)); g.setAttribute('uv', packUV(uv));
  g.setAttribute('aHair', attr(hr, 4, true)); g.setAttribute('aHair2', attr(h2, 4, true));
  g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(Wt, 4, true));
  A.geos.push(g);
  const hp = G.hi?.parts.find(p => p.name === part.name);
  // fibres are grown the first time they are wanted, and shared between outfits wherever they would come out the same
  let fibres = null;
  if (hp && from === 0 && T.fibreShare > 0) {
    const key = cl ? null : `${part.name}|${body.name}|${k}|${help.head}`, rest = anc ? Float32Array.from(FP) : null;
    fibres = () => {
      const store = G.grown ||= new Map();
      let F = key && store.get(key);
      if (!F) { F = buildFibres(W, G.hi, { ...hp, cloth: cl0 }, body, rest, k, { ...help, cloth: cl }, T.fibreShare) || { none: true }; if (key) store.set(key, F); }
      return F.none ? null : F;
    };
    fibres.own = !key;
  }
  return { ...withLods(g, idx.slice(0, nl)), grow: fibres, under: ni[3] > 0, tex: W.grooms.atlas, strands: part.kind, face: !!anc, beard: part.kind === 'beard', bind, look: part.look || {} };
}

// Depth for shadows. The caster is pushed away from the light, so that the outer hair is not shadowed by itself
// while the shadow it throws on the face keeps its outline.
function depthMaterial(W, t, inset) {
  W._sd ||= new Map(); if (W._sd.has(inset)) return W._sd.get(inset);
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); W._sd.set(inset, m);
  m.customProgramCacheKey = () => 'cast-stranddepth' + inset;
  m.userData.velocity = { vertexShader: THREE.ShaderLib.depth.vertexShader };
  m.onBeforeCompile = sh => {
    sh.uniforms.tHair = t;
    sh.vertexShader = 'attribute vec4 aHair; varying vec3 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = vec3(uv, aHair.w);')
      .replace('#include <project_vertex>', `#include <project_vertex>\nmvPosition.z -= ${inset.toFixed(3)}; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'uniform sampler2D tHair; varying vec3 vH;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(tHair, vH.xy).a * vH.z < 0.4) discard;');
  };
  return m;
}

/** Materials and meshes for one part of a groom. */
export function dressStrands(W, fig, rec, hr) {
  const geo = fig.shareGeo(hr), face = hr.strands !== 'hair';
  const hp = { ...hr.look, ...(hr.strands === 'hair' ? rec.hairP : hr.strands === 'beard' ? rec.beardP : rec.browP) };
  const hc = hp.c || (hr.strands === 'beard' && rec.groom?.beardColor) || (hr.strands === 'brow' && rec.groom?.browColor) || rec.hairColor || '#1a1410';
  if (hr.bind) W.followFace(fig, geo, hr);
  const taa = !!actorQuality.taa, soft = !taa && W.detail >= 1 && fig.headMin === 0 && (W.detail >= 2 || hr.strands !== 'brow');
  const cut = hp.cut ?? T.hairCut;
  const U = { tHair: W.tex.get(hr.tex), uHairC: { value: new THREE.Color(hc) }, uHairC2: { value: new THREE.Color(hp.c2 || hc) },
    uHairP: { value: new THREE.Vector4(hp.rough ?? 0.4, hp.shine ?? 1, hp.c2 ? (hp.mix ?? 1) : 0, soft ? cut : T.hairCutHard) },
    // root darkening, scatter of light through the hair, variation between strands, opacity
    uHairQ: { value: new THREE.Vector4(hp.root ?? 0.5, hp.through ?? 1, hp.vary ?? 1, hp.alpha ?? 1) } };
  const defines = { C_STRAND: 1, ...(face ? { C_BEARD: 1 } : {}), ...(taa ? { C_TAA: 1 } : {}) };
  const off = face ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } : {};
  const blend = { side: THREE.DoubleSide, ...off, transparent: true, depthWrite: false, forceSinglePass: true };
  const name = hr.strands;
  if (face && !soft && !taa) {
    // thin facial hair seen from afar, or on a modest device, is blended in one pass
    U.uHairP.value.w = 2;
    const m = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines: { ...defines, C_HAIRPASS2: 1 }, params: blend }), name, { shadow: false });
    m.renderOrder = 1; fig.lods.push({ geo, idx: hr.lods, L: hr.L, head: true, cut: null });
    return m;
  }
  const m = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines, params: { side: THREE.DoubleSide, ...off } }), name, { shadow: name !== 'brow' });
  if (name === 'hair') fig.hairMesh = m; else fig.hairMesh ||= m;
  if (name !== 'brow') m.customDepthMaterial = depthMaterial(W, U.tHair, face ? 0.008 : 0.03);
  const softTo = face ? 2 : W.detail >= 3 ? 1 : 0;
  const entry = { geo, idx: hr.lods, L: hr.L, head: true, cut: soft ? U.uHairP.value : null, softTo, cuts: [cut, T.hairCutHard] };
  fig.lods.push(entry);
  if (name === 'brow') m.userData.maxLod = 1;
  const cards = [m];
  if (soft) {
    const m2 = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines: { ...defines, C_HAIRPASS2: 1 }, params: blend }), name + '2', { shadow: false });
    m2.renderOrder = 1; m2.userData.maxLod = name === 'brow' ? 1 : softTo; m2.userData.fx = true; cards.push(m2);
  }
  if (hr.grow) (fig.growers ||= []).push(() => {
    const F = hr.fibres ||= hr.grow(); if (!F) return;
    if (hr.grow.own && !fig.asm.geos.includes(F.geo)) fig.asm.geos.push(F.geo);
    const FU = { ...U, uView: VIEW, uThick: { value: 1 }, uHairQ: { value: new THREE.Vector4(hp.root ?? 0.5, hp.through ?? 1, hp.vary ?? 1, hp.fibreAlpha ?? 1) } };
    const fd = { C_STRAND: 1, C_FIBRE: 1, ...(face ? { C_BEARD: 1 } : {}), ...(taa ? { C_TAA: 1 } : {}) };
    if (F.anchors.length) { FU.tFollow = followAnchors(fig, F.anchors); fd.C_FOLLOW = 1; }
    const parts = [];
    const add = (from, n, soft) => {
      if (n <= 0) return;
      const fg = fig.shareGeo(F);
      const fm = fig.mesh(fg, fig.mat('hair', FU, { physical: false, defines: soft ? { ...fd, C_HAIRPASS2: 1 } : fd, params: soft ? blend : { side: THREE.DoubleSide, ...off } }), name + (soft ? 'Fringe' : 'Fibres'), { shadow: false });
      const before = fm.onBeforeRender; fm.onBeforeRender = function (r, ...rest) { noteView(r); before.call(this, r, ...rest); };
      if (taa) fm.material.userData.velocity = { uniforms: FU, defines: fd, vertexShader: FIBRE_VPARS + '\n' + THREE.ShaderLib.depth.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FIBRE_MOVE + '\n').replace('#include <project_vertex>', '#include <project_vertex>\n{' + FIBRE_EXPAND + '}') };
      if (soft) { fm.renderOrder = 1; fm.userData.fx = true; }
      fm.userData.hidden = true; fm.visible = false; parts.push({ mesh: fm, from, n });
    };
    // frames gathered over time resolve dithered coverage; otherwise the body of the hair is solid and its fringe blended
    if (taa) add(0, F.fibres, false); else { add(0, F.core, false); add(F.core, F.fibres - F.core, true); }
    let caster = null;
    if (!hr.under && name !== 'brow') {
      // nothing of the cards shows beneath these fibres, but they still cast the shadow
      const cm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); fig.mats.push(cm);
      const cg = fig.shareGeo(hr); if (hr.bind) cg.setAttribute('position', geo.attributes.position);
      useLod(cg, hr.L, 1);
      caster = fig.mesh(cg, cm, name + 'Shadow'); caster.customDepthMaterial = m.customDepthMaterial; caster.userData.hidden = true; caster.visible = false; caster.userData.fx = true;
    }
    (fig.fibres ||= []).push({ parts, cards, caster, entry, F, thick: FU.uThick, under: hr.under });
  });
  return m;
}

/** Grow this figure's single hairs, once. */
export function growFibres(fig) {
  const G = fig.growers; if (!G) return; fig.growers = null;
  fig.C.tex.owned(fig.texHeld, () => { for (const g of G) g(); });
  if (fig.fibres && fig.lashMesh) dressLashes(fig.C.W, fig, fig.rec, fig.rec.groom?.lash || '#0c0908');
  fig.vis();
}

/** Swap between single hairs and cards. share: 0 for cards, up to 1 for every fibre. */
export function showFibres(fig, share) {
  const on = share > 0;
  for (const f of fig.fibres) {
    if (f.share === share) continue;
    f.share = share;
    if (on) {
      for (const p of f.parts) if (p.n) p.mesh.geometry.setDrawRange(p.from * f.F.per, Math.max(1, Math.round(p.n * share)) * f.F.per);
      f.thick.value = 1 / Math.sqrt(share);
    }
    if (f.on === on) continue;
    f.on = on; for (const p of f.parts) p.mesh.userData.hidden = !on;
    if (f.caster) f.caster.userData.hidden = !on;
    for (const c of f.cards) c.userData.hidden = on && !f.under;
    f.entry.fixed = on && f.under ? 3 : null;
    if (f.under && f.cards[1]) f.cards[1].userData.hidden = on;
  }
  if (fig.fibresOn !== on) { fig.fibresOn = on; const l = fig.lod, h = fig.headLod; fig.lod = -1; fig.applyLod(l, h); }
}

/** Single lashes in place of the lash cards while fibres show. */
export function dressLashes(W, fig, rec, color) {
  const taa = !!actorQuality.taa, L = fig.lashes = new Lashes(W.K, fig.rand, Math.min(1.3, rec.lashes ?? 1), fig.body.s * fig.k);
  L.update(fig.face.P); fig.own.push(L.geo);
  const c = new THREE.Color(color);
  const U = { tHair: W.tex.get(W.grooms.atlas), uHairC: { value: c }, uHairC2: { value: c }, uHairP: { value: new THREE.Vector4(0.5, 0.4, 0, 0.5) },
    uHairQ: { value: new THREE.Vector4(0, 0.2, 0.3, Math.min(1, 0.9 * (rec.lashes ?? 1))) }, uView: VIEW, uThick: { value: 1 } };
  const fd = { C_STRAND: 1, C_FIBRE: 1, C_BEARD: 1, ...(taa ? { C_TAA: 1 } : { C_HAIRPASS2: 1 }) };
  const m = fig.mesh(L.geo, fig.mat('hair', U, { physical: false, defines: fd, params: taa ? { side: THREE.DoubleSide } : { side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true } }), 'lashFibres', { shadow: false });
  const before = m.onBeforeRender; m.onBeforeRender = function (r, ...rest) { noteView(r); before.call(this, r, ...rest); };
  if (taa) m.material.userData.velocity = { uniforms: U, defines: fd, vertexShader: FIBRE_VPARS + '\n' + THREE.ShaderLib.depth.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{' + FIBRE_EXPAND + '}') };
  m.renderOrder = 2; m.userData.fx = true; m.userData.hidden = true;
  fig.fibres.push({ parts: [{ mesh: m, from: 0, n: 0 }], cards: [fig.lashMesh], caster: null, entry: {}, F: { per: 0 }, thick: U.uThick, under: false });
}
