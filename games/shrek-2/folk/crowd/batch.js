// Draws every member that uses one pack in a single call. The pack's vertices sit in a texture;
// each member owns a run of (vertex, row) pairs and is posed from a texture of bone matrices.
import * as THREE from '../../vendor/three.module.min.js';
import { crowdMaterials, ROW, DYE, FACE, GEO_W } from './shade.js';

const dataTex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

export class Batch {
  // caps: members drawn at each level at once.
  constructor(R, pack, map, mask, caps, casters = 400, fine = false) {
    this.casters = casters;
    this.R = R; this.pack = pack; this.caps = caps; this.name = pack.name; this.top = caps[0] ? 0 : 1;
    const { pos, nrm, uv, j, w, s, idx } = pack.data, n = pos.length / 4, q = pack.q;
    this.idx = idx; this.parts = pack.parts;
    const H = Math.ceil(n / GEO_W), G = new Float32Array(GEO_W * H * 12);
    for (let i = 0; i < n; i++) {
      const o = i * 12, k = i * 4;
      G[o] = q[0] + pos[k] * q[3]; G[o + 1] = q[1] + pos[k + 1] * q[3]; G[o + 2] = q[2] + pos[k + 2] * q[3];
      G[o + 3] = j[k] | (j[k + 1] << 5) | (j[k + 2] << 10) | (j[k + 3] << 15);
      G[o + 4] = nrm[k] / 127; G[o + 5] = nrm[k + 1] / 127; G[o + 6] = nrm[k + 2] / 127;
      G[o + 7] = w[k] | (w[k + 1] << 8) | (w[k + 2] << 16);
      G[o + 8] = uv[i * 2] / 65535; G[o + 9] = uv[i * 2 + 1] / 65535;
      G[o + 10] = s[k] | (s[k + 1] << 3) | (s[k + 2] << 6); G[o + 11] = w[k + 3] | ((s[k + 3] ? 1 : 0) << 8);
    }
    this.geoTex = dataTex(G, GEO_W * 3, H);
    for (const p of this.parts) p.vc ||= [p.v[1], p.v[1], p.v[1]];
    const { m, d, U } = crowdMaterials(R, map, mask, this.geoTex, fine);
    this.mat = m; this.depth = d; this.U = U; this.map = map; this.mask = mask;
    this.members = []; this.free = []; this.rows = 0; this.geo = null; this.mesh = null; this.sig = -1; this.tris = 0; this.drawn = 0; this.stale = true;
  }

  // ---------------------------------------------------------------- members
  add(M) {
    let r = this.free.pop();
    if (r === undefined) { r = this.members.length; this.members.push(null); }
    this.members[r] = M; M.row = r; M.batch = this; M.lvl = 3; M.near = null;
    M.ni = [0, 1, 2].map(l => M.parts.reduce((t, i) => t + this.parts[i].lod[l][1], 0));
    if (r >= this.rows) this.growRows(Math.max(64, this.rows * 2, r + 1));
    this.paint(M); this.stale = true;
    return M;
  }
  remove(M) {
    if (M.batch !== this) return;
    if (M.near) { M.near.who = null; M.near.used = 0; M.near = null; }
    this.members[M.row] = null; this.free.push(M.row); M.batch = null; this.sig = -1;
  }
  get count() { return this.members.length - this.free.length; }
  growRows(n) {
    n = Math.min(2048, Math.ceil(n / 32) * 32);
    const data = new Float32Array(n * ROW * 4); if (this.data) data.set(this.data.subarray(0, Math.min(this.data.length, data.length)));
    this.tex?.dispose(); this.tex = dataTex(data, ROW, n);
    this.data = data; this.rows = n; this.U.crRows.value = this.tex;
  }
  paint(M) {
    const o = (M.row * ROW + DYE) * 4, D = this.data;
    for (let i = 0; i < 6; i++) { const c = M.dyes[i] || [1, 1, 1]; D[o + i * 4] = c[0]; D[o + i * 4 + 1] = c[1]; D[o + i * 4 + 2] = c[2]; }
    D[o + 23] = M.crowdShade || 0;
    const h = M.head, f = (M.row * ROW + FACE) * 4;
    if (h?.mouth) D.set([h.mouth[1], h.mouth[2], h.mw || 0.03, h.eye[1], Math.abs(h.eye[0]), h.eye[2], h.eye[3] || 0.02, 0], f);
    else D.set([0, 0, 0.03, 0, 0.03, 0, 0.02, 0], f);
  }
  at(M) { return M.row * ROW * 4; }
  face(M, mouth, blink, ground) { const o = (M.row * ROW + DYE) * 4, D = this.data; D[o + 3] = mouth; D[o + 7] = blink; D[o + 15] = ground; }

  // ---------------------------------------------------------------- storage
  build() {
    if (this.geo && !this.stale) return;
    this.free_(); this.stale = false;
    // Everyone keeps the vertices of the middle level; a few runs of full detail go to whoever is nearest.
    const live = this.members.filter(Boolean), keep = 1, size = (M, l) => M.parts.reduce((t, i) => t + this.parts[i].vc[l], 0);
    let nv = 0, big = 0, ni = 0, far = 0; const most = [0, 0];
    for (const M of live) { nv += size(M, keep); big = Math.max(big, size(M, 0)); ni += M.ni[2]; far = Math.max(far, M.ni[2]); most[0] = Math.max(most[0], M.ni[0]); most[1] = Math.max(most[1], M.ni[1]); }
    const N = live.length, c0 = Math.min(N, this.caps[0]), c1 = Math.min(N, this.caps[1]);
    const V = this.V = new Uint16Array(Math.max(nv + c0 * big, 1) * 2); let v = 0;
    for (const M of live) { M.vbase = []; M.near = null; v = this.put(M, keep, v, M.vbase); }
    this.pool = []; for (let i = 0; i < c0; i++) this.pool.push({ v: v + i * big, who: null, base: [], used: 0 });
    this.gI = new Uint32Array(ni + Math.min(N, this.casters) * far + c0 * (most[0] + most[1]) + c1 * most[1] + 3);
    const g = this.geo = new THREE.BufferGeometry(), a = this.va = new THREE.BufferAttribute(V, 2);
    g.setAttribute('position', a); g.setAttribute('crI', a);
    this.ii = new THREE.BufferAttribute(this.gI, 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ii);
    g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5));
    const mesh = this.mesh = new THREE.Mesh(g, this.mat); mesh.name = 'crowd_batch:' + this.name;
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = false;
    mesh.customDepthMaterial = this.depth; mesh.userData.gfx = 'crowd';
    mesh.raycast = () => {};
    mesh.onBeforeShadow = () => { g.drawRange.start = this.nI; g.drawRange.count = this.nS; };
    mesh.onAfterShadow = () => { g.drawRange.start = 0; g.drawRange.count = this.nI; };
    this.nI = this.nS = 0; this.sig = -1;
    this.R.scene?.add(mesh);
  }
  free_() {
    this.stale = true;
    if (!this.mesh) return;
    this.mesh.removeFromParent(); this.geo.dispose(); this.mesh = this.geo = null;
  }
  put(M, l, v, base) {
    const V = this.V; base.length = 0;
    for (const i of M.parts) { const p = this.parts[i], n = p.vc[l], s = p.v[0]; base.push(v); for (let k = 0; k < n; k++, v++) { V[v * 2] = s + k; V[v * 2 + 1] = M.row; } }
    return v;
  }
  emit(M, lod, at) {
    const I = this.gI, src = this.idx, B = lod === 0 ? M.near.base : M.vbase;
    for (let k = 0; k < M.parts.length; k++) {
      const L = this.parts[M.parts[k]].lod[lod], o = L[0], n = L[1], base = B[k];
      for (let i = 0; i < n; i++) I[at++] = src[o + i] + base;
    }
    return at;
  }

  // list: members to draw this frame, nearest first, each with .want (level), .vis and .cast.
  draw(list) {
    this.build();
    const left = this.caps.slice(), F = this.F = (this.F || 0) + 1; let sig = list.length;
    for (const M of list) {
      let l = Math.max(M.want, this.top); while (l < 3 && left[l] <= 0) l++;
      M.lvl = l; if (l > 2) continue; left[l]--;
      if (l === 0 && M.near) M.near.used = F;
      sig = (Math.imul(sig, 31) + M.row * 16 + l * 4 + (M.vis ? 1 : 0) + (M.cast ? 2 : 0)) | 0;
    }
    for (const M of list) if (M.lvl === 0 && !M.near) {
      let S = this.pool[0]; for (const s of this.pool) if (s.used < S.used) S = s;
      if (S.who) S.who.near = null;
      S.who = M; M.near = S; S.used = F; const end = this.put(M, 0, S.v, S.base);
      this.va.addUpdateRange(S.v * 2, (end - S.v) * 2); this.va.needsUpdate = true; this.sig = -1;
    }
    if (sig !== this.sig) {
      this.sig = sig; let at = 0, drawn = 0;
      for (const M of list) if (M.lvl < 3 && M.vis) { at = this.emit(M, M.lvl, at); drawn++; }
      this.nI = at; this.drawn = drawn; this.tris = at / 3;
      let nc = 0; for (const M of list) if (M.lvl < 3 && M.cast && nc++ < this.casters) at = this.emit(M, Math.min(2, M.lvl + 1), at);
      this.nS = at - this.nI;
      this.ii.clearUpdateRanges(); this.ii.addUpdateRange(0, Math.max(at, 3)); this.ii.needsUpdate = true;
      this.geo.setDrawRange(0, this.nI);
    }
    this.mesh.visible = this.nI + this.nS > 0; this.mesh.castShadow = this.nS > 0;
    this.tex.needsUpdate = true;
  }
  hide() { if (this.mesh) this.mesh.visible = false; this.drawn = this.tris = 0; }
  dispose() { this.free_(); this.tex?.dispose(); this.geoTex.dispose(); this.mat.dispose(); this.depth.dispose(); this.map?.dispose(); this.mask?.dispose(); }
}
