// Model library and static batching.
import { THREE, pack, unbox } from './assets.js';
import { kitMaterial, scanMaterial, surface, texScale, tier } from './materials.js';
import { emitBox, FAR } from './solids.js';
import { reliefCap } from './finish.js';
import { MODELS } from '../../core/modelmeta.js';

const lib = new Map();
let kitP, scanP;

export async function loadLibrary() {
  [kitP, scanP] = await Promise.all([pack('kit'), pack('scans').catch(() => null)]);
}

export function model(name) {
  let m = lib.get(name);
  if (m) return m;
  const meta = MODELS[name];
  if (!meta) { console.warn('missing model', name); return null; }
  const P = meta.s ? scanP : kitP; if (!P) return null;
  const h = P.head[name];
  m = { name, meta, pos: unbox(P.get(h.p), h.box), nrm: P.get(h.n), idx: P.get(h.i), scan: !!meta.s, pg: h.pg };
  if (m.scan) m.uv = P.get(h.uv); else { m.col = P.get(h.c); m.mat = P.get(h.m); m.edge = h.e ? P.get(h.e) : null; m.aux = h.x ? P.get(h.x) : null; }
  m.count = m.pos.length / 3;
  lib.set(name, m); return m;
}

function tinted(m, tint) {
  if (!tint) return m.col;
  const c = new THREE.Color(tint); const o = { r: 0, g: 0, b: 0 }; c.getRGB(o, THREE.SRGBColorSpace);
  const out = new Uint8Array(m.col);
  for (let i = 0; i < m.count; i++) {
    const k = m.mat[i * 4 + 2];
    if (k === 7 || k === 13 || k === 14 || k === 16 || m.mat[i * 4 + 1] > 200) continue;
    out[i * 4] *= o.r; out[i * 4 + 1] *= o.g; out[i * 4 + 2] *= o.b;
  }
  return out;
}

/** Standalone geometry, optionally only one moving group, shifted by -origin. */
export function geometry(name, { tint, group = null, origin = null } = {}) {
  const m = model(name); if (!m) return new THREE.BufferGeometry();
  const g = new THREE.BufferGeometry();
  let pos = m.pos;
  if (origin) { pos = pos.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i] -= origin[0]; pos[i + 1] -= origin[1]; pos[i + 2] -= origin[2]; } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3, true));
  if (m.scan) {
    g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2, true));
    const c = new THREE.Color(tint || '#ffffff'), col = new Float32Array(m.count * 3);
    for (let i = 0; i < m.count; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  } else {
    g.setAttribute('kcol', new THREE.BufferAttribute(tinted(m, tint), 4, true));
    g.setAttribute('kmat', new THREE.BufferAttribute(m.mat, 4, true));
    if (m.edge) g.setAttribute('kedge', new THREE.BufferAttribute(m.edge, 4, true));
    if (m.aux) g.setAttribute('kaux', new THREE.BufferAttribute(m.aux, 4, true));
  }
  let idx = m.idx;
  if (group !== null && !m.scan) { const keep = []; for (let i = 0; i < idx.length; i += 3) if (m.mat[idx[i] * 4 + 3] === group) keep.push(idx[i], idx[i + 1], idx[i + 2]); idx = new Uint32Array(keep); }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
export const materialFor = (name, o) => MODELS[name]?.s ? scanMaterial(model(name).pg, o) : kitMaterial(o);

export function mesh(name, o = {}) {
  const me = new THREE.Mesh(geometry(name, o), o.material || materialFor(name, o));
  me.castShadow = o.cast ?? true; me.receiveShadow = true; me.name = name;
  return me;
}

/** A model whose moving groups are separate children. */
export function jointed(name, joints, o = {}) {
  const root = new THREE.Group(); const k = MODELS[name].k;
  root.add(mesh(name, { ...o, group: 0 }));
  root.userData.j = {};
  joints.forEach((j, i) => { const p = mesh(name, { ...o, group: i + 1, origin: k[j], material: name === 'giraffe' ? kitMaterial({ spot: k[j] }) : undefined }); p.position.fromArray(k[j]); root.add(p); root.userData.j[j] = p; });
  return root;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function xform(o, out = new THREE.Matrix4()) {
  const s = o.s ?? 1;
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e);
  if (Array.isArray(s)) _s.fromArray(s); else _s.setScalar(s);
  return out.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s);
}

/** Collects static geometry per material and emits a few merged meshes. */
export class Batch {
  constructor(light = null) { this.groups = new Map(); this.light = light; this.inst = new Map(); this.cut = 0; this.tag = 0; this.rich = tier.detail > 0; this.ground = null; }
  g(key, mat, kind, cast = true) {
    let g = this.groups.get(key);
    if (!g) this.groups.set(key, g = { mat, kind, cast, pos: [], nrm: [], uv: [], col: [], km: [], idx: [], cut: [], edge: [], aux: [], fr: [], n: 0 });
    return g;
  }
  add(name, o) {
    const m = model(name); if (!m) return;
    if (o.inst) {
      const key = name + (o.cast === false ? 'n' : '');
      if (!this.inst.has(key)) this.inst.set(key, { name, list: [], cast: o.cast !== false });
      this.inst.get(key).list.push(o); return;
    }
    const cast = o.cast !== false;
    const g = m.scan ? this.g(`s${m.pg}${cast}`, scanMaterial(m.pg, { bake: !!this.light }), 'scan', cast) : this.g(`k${cast}`, kitMaterial({ bake: !!this.light, batched: this.rich }), 'kit', cast);
    xform(o, _m); _n.getNormalMatrix(_m);
    const col = m.scan ? null : tinted(m, o.tint); const tc = m.scan ? new THREE.Color(o.tint || '#ffffff') : null;
    const skip = o.skipKind;
    if (!m.scan && this.rich) {
      const S3 = Array.isArray(o.s) ? o.s : [o.s ?? 1, o.s ?? 1, o.s ?? 1], sc = (S3[0] + S3[1] + S3[2]) / 3, kc = Math.cos(o.ry || 0), ks = Math.sin(o.ry || 0), tilt = o.rx || o.rz;
      for (let i = 0; i < m.count; i++) {
        for (let k = 0; k < 4; k++) { const e = m.edge ? m.edge[i * 4 + k] : 30000; g.edge.push(e >= 30000 ? 30000 : Math.min(29999, e * sc)); }
        if (m.aux) { const a = i * 4, fl = m.aux[a + 3]; g.aux.push(m.aux[a], Math.min(255, m.aux[a + 1] * sc), fl & 64 ? m.aux[a + 2] : Math.min(255, m.aux[a + 2] / Math.sqrt(sc)), fl); }
        else g.aux.push(0, 255, 0, 0);
        g.fr.push(m.pos[i * 3] * S3[0], m.pos[i * 3 + 1] * S3[1], m.pos[i * 3 + 2] * S3[2], tilt ? 0 : (o.ry || 0));
      }
    }
    for (let i = 0; i < m.count; i++) {
      if (this.light) g.cut.push(this.cut);
      _v.fromArray(m.pos, i * 3).applyMatrix4(_m); g.pos.push(_v.x, _v.y, _v.z);
      _v.set(m.nrm[i * 3] / 127, m.nrm[i * 3 + 1] / 127, m.nrm[i * 3 + 2] / 127).applyMatrix3(_n).normalize(); g.nrm.push(_v.x, _v.y, _v.z);
      if (m.scan) { g.uv.push(m.uv[i * 2] / 65535, m.uv[i * 2 + 1] / 65535); g.col.push(tc.r, tc.g, tc.b); }
      else for (let k = 0; k < 4; k++) { g.col.push(col[i * 4 + k]); g.km.push(o.unlit && k === 2 && m.mat[i * 4 + 2] === 16 ? 2 : m.mat[i * 4 + k]); }
    }
    if (skip && !m.scan) { for (let i = 0; i < m.idx.length; i += 3) if (m.mat[m.idx[i] * 4 + 2] !== skip) g.idx.push(m.idx[i] + g.n, m.idx[i + 1] + g.n, m.idx[i + 2] + g.n); }
    else for (let i = 0; i < m.idx.length; i++) g.idx.push(m.idx[i] + g.n);
    g.n += m.count;
  }
  /** Quad grid in a plane. origin o, edges u and v (arrays), subdivided every `seg` metres. */
  quad(matKey, mat, o, u, v, { seg = 1.5, scale = 2, shade = null, cast = true, uvOff = 0, flipUV = false, rect = null, max = 48, edges = null } = {}) {
    const g = this.g(matKey + cast, mat, 'surf', cast);
    const lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (lu < 1e-4 || lv < 1e-4) return;
    const nu = Math.max(1, Math.min(max, Math.ceil(lu / seg))), nv = Math.max(1, Math.min(max, Math.ceil(lv / seg)));
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
    // world-anchored UVs so neighbouring pieces line up
    const du = u.map(c => c / lu), dv = v.map(c => c / lv);
    const ou = o[0] * du[0] + o[1] * du[1] + o[2] * du[2] + uvOff, ov = o[0] * dv[0] + o[1] * dv[1] + o[2] * dv[2];
    const ed = this.rich && !rect, E = edges?.d || [null, null, null, null], cap = edges ? reliefCap(edges.thick) : 1, gy = ed && this.ground ? this.ground(o[0] + u[0] / 2 + v[0] / 2, o[2] + u[2] / 2 + v[2] / 2) : 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv;
      const x = o[0] + u[0] * a + v[0] * b, y = o[1] + u[1] * a + v[1] * b, z = o[2] + u[2] * a + v[2] * b;
      g.pos.push(x, y, z); g.nrm.push(n.x, n.y, n.z);
      if (this.light) g.cut.push(this.cut);
      const s = (ou + a * lu) / scale, t = (ov + b * lv) / scale;
      if (rect) g.uv.push(rect[0] + a * rect[2], rect[1] + b * rect[3]); else if (flipUV) g.uv.push(t, s); else g.uv.push(s, t);
      if (ed) {
        const d0 = E[0] === null ? FAR : E[0] + a * lu, d1 = E[1] === null ? FAR : E[1] + (1 - a) * lu, d2 = E[2] === null ? FAR : E[2] + b * lv, d3 = E[3] === null ? FAR : E[3] + (1 - b) * lv;
        let cl = edges?.clip || 0;
        if (flipUV) { g.edge.push(d2, d3, d0, d1); cl = ((cl & 3) << 2) | ((cl & 12) >> 2); } else g.edge.push(d0, d1, d2, d3);
        g.aux.push(cap, cl, 0, this.ground && (lu > 8 || lv > 8) ? this.ground(x, z) : gy);
      }
      const c = shade ? shade(x, y, z, n) : 1;
      if (typeof c === 'number') g.col.push(c, c, c); else g.col.push(c[0], c[1], c[2]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = g.n + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; g.idx.push(a, b, d, a, d, c);
    }
    g.n += (nu + 1) * (nv + 1);
  }
  /** Axis box centred at x,z with its base at y, rotated by ry. `exp` marks its free edges (see solids.js). */
  box(matKey, mat, { x, y = 0, z, w, h, d, ry = 0, skip = '', exp = null, bevel = 0, carve = false, ...o }) {
    const B = { x, y, z, w, h, d, ry, skip };
    if (!this.rich || !exp || Math.min(w, h, d) < 1e-4) {
      const c = Math.cos(ry), s = Math.sin(ry);
      const R = (a, b, e) => [a * c + e * s, b, -a * s + e * c];
      const P = (a, b, e) => { const r = R(a, b, e); return [x + r[0], y + r[1], z + r[2]]; };
      const hw = w / 2, hd = d / 2;
      const F = { f: [P(-hw, 0, hd), R(w, 0, 0), [0, h, 0]], b: [P(hw, 0, -hd), R(-w, 0, 0), [0, h, 0]], r: [P(hw, 0, hd), R(0, 0, -d), [0, h, 0]],
        l: [P(-hw, 0, -hd), R(0, 0, d), [0, h, 0]], t: [P(-hw, h, hd), R(w, 0, 0), R(0, 0, -d)], d: [P(-hw, 0, -hd), R(w, 0, 0), R(0, 0, d)] };
      for (const k in F) if (!skip.includes(k)) this.quad(matKey, mat, ...F[k], o);
      return;
    }
    const cast = o.cast ?? true, scale = o.scale ?? 2, g = this.g(matKey + cast, mat, 'surf', cast), gy = this.ground ? this.ground(x, z) : 0;
    emitBox(B, exp, { bevel, cut: carve }, {
      grid: (k, p, u, v, n, edges) => this.quad(matKey, mat, p, u, v, { ...o, edges }),
      tri: (P, N) => {
        for (let i = 0; i < 3; i++) {
          const [px, py, pz] = P[i], n = N[i]; g.pos.push(px, py, pz); g.nrm.push(n[0], n[1], n[2]);
          if (this.light) g.cut.push(this.cut);
          g.uv.push((px + pz) / scale, (py + (Math.abs(n[1]) > 0.7 ? pz : 0)) / scale);
          const c = o.shade ? o.shade(px, py, pz, _v.set(n[0], n[1], n[2])) : 1;
          if (typeof c === 'number') g.col.push(c, c, c); else g.col.push(c[0], c[1], c[2]);
          g.edge.push(0.002, FAR, FAR, FAR); g.aux.push(0.001, 0, 0, gy);
          g.idx.push(g.n++);
        }
      },
    });
  }
  build(parent) {
    const out = [];
    for (const g of this.groups.values()) {
      if (!g.n) continue;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(g.pos), nrm = new Float32Array(g.nrm);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      if (g.kind === 'kit') {
        geo.setAttribute('kcol', new THREE.BufferAttribute(new Uint8Array(g.col), 4, true)); geo.setAttribute('kmat', new THREE.BufferAttribute(new Uint8Array(g.km), 4, true));
        if (g.fr.length) { geo.setAttribute('kedge', new THREE.BufferAttribute(new Int16Array(g.edge), 4, true)); geo.setAttribute('kaux', new THREE.BufferAttribute(new Uint8Array(g.aux), 4, true)); geo.setAttribute('kfr', new THREE.BufferAttribute(new Float32Array(g.fr), 4)); }
      } else {
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.uv), 2)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.col), 3));
        if (g.edge.length === g.n * 4) { geo.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(g.edge), 4)); geo.setAttribute('eaux', new THREE.BufferAttribute(new Float32Array(g.aux), 4)); }
      }
      if (this.light) {
        const b = new Float32Array(g.n * 3), c = [0, 0, 0], bd = this.rich && this.light.aim ? new Int8Array(g.n * 3) : null, dv = [0, 0, 0];
        for (let i = 0; i < g.n; i++) {
          const j = i * 3; this.light(pos[j], pos[j + 1], pos[j + 2], nrm[j], nrm[j + 1], nrm[j + 2], c, g.kind !== 'surf'); b[j] = c[0]; b[j + 1] = c[1]; b[j + 2] = c[2];
          if (bd) { this.light.aim(pos[j], pos[j + 1], pos[j + 2], nrm[j], nrm[j + 1], nrm[j + 2], dv); bd[j] = dv[0] * 127; bd[j + 1] = dv[1] * 127; bd[j + 2] = dv[2] * 127; }
        }
        geo.setAttribute('bake', new THREE.BufferAttribute(b, 3));
        if (bd) geo.setAttribute('bdir', new THREE.BufferAttribute(bd, 3, true));
        geo.setAttribute('cut', new THREE.BufferAttribute(new Uint8Array(g.cut), 1));
      }
      geo.setIndex(new THREE.BufferAttribute(g.n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx), 1));
      geo.computeBoundingSphere();
      const me = new THREE.Mesh(geo, g.mat); me.castShadow = g.cast; me.receiveShadow = true; me.matrixAutoUpdate = false;
      parent.add(me); out.push(me);
    }
    for (const { name, list, cast } of this.inst.values()) {
      const im = new THREE.InstancedMesh(geometry(name), materialFor(name), list.length);
      list.forEach((o, i) => { im.setMatrixAt(i, xform(o, _m)); if (o.tint || list.some(l => l.tint)) im.setColorAt(i, new THREE.Color(o.tint || '#ffffff')); });
      im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere();
      parent.add(im); out.push(im);
    }
    this.groups.clear(); this.inst.clear();
    return out;
  }
}

export function surf(spec) {
  const [name, o = {}] = Array.isArray(spec) ? spec : [spec];
  return { key: JSON.stringify(spec), mat: surface(name, o), scale: o.scale ?? texScale(name) };
}
