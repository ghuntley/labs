// Turns packed heads and bodies into skinned meshes.
import * as THREE from '../../vendor/three.js';
import { B, NB, PAR } from './rig.js';

export function decodeMesh(pk, m) {
  const v = pk.v, k = m.k, n = m.n, P = v[k + '.p'], N = v[k + '.n'], UV = v[k + '.uv'], [pq, uq, nq] = m.q || [16383, 16383, 127];
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i++) { const c = i % 3; pos[i] = m.lo[c] + (P[i] / pq) * m.sc[c]; nrm[i] = N[i] / nq; }
  for (let i = 0; i < n * 2; i++) uv[i] = UV[i] / uq;
  let W = v[k + '.w'];
  if (W.length === n * 3) { const w4 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const a = W[i * 3], b = W[i * 3 + 1], c = W[i * 3 + 2]; w4[i * 4] = 255 - a - b - c; w4[i * 4 + 1] = a; w4[i * 4 + 2] = b; w4[i * 4 + 3] = c; } W = w4; }
  const out = {
    key: k, n, tris: m.tris, alpha: !!m.alpha, pos,
    attrs: {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), uv: new THREE.BufferAttribute(uv, 2),
      skinIndex: new THREE.BufferAttribute(v[k + '.j'], 4), skinWeight: new THREE.BufferAttribute(W, 4, true), ppM: new THREE.BufferAttribute(v[k + '.m'], 4, true),
    },
    shapes: null, near: v[k + '.i'].length, far: 0,
  };
  if (m.alpha) out.attrs.ppT = new THREE.BufferAttribute(strands(pos, uv, v[k + '.i']), 3);
  if (v[k + '.x']) out.attrs.ppX = new THREE.BufferAttribute(v[k + '.x'], 4, true);
  // Both levels of detail share one index buffer; swapping buffers on a live geometry is unreliable.
  const I = v[k + '.i'], Lo = v[k + '.l'], Mid = v[k + '.d'], Un = v[k + '.u'];
  out.mid = 0; out.under = 0;
  if (Lo && Mid) {
    const all = new I.constructor(I.length + Lo.length + Mid.length + (Un ? Un.length : 0)); all.set(I); all.set(Lo, I.length); all.set(Mid, I.length + Lo.length);
    if (Un) { all.set(Un, I.length + Lo.length + Mid.length); out.under = Un.length; }
    out.index = new THREE.BufferAttribute(all, 1); out.far = Lo.length; out.mid = Mid.length;
  } else if (Lo) { const both = new I.constructor(I.length + Lo.length); both.set(I); both.set(Lo, I.length); out.index = new THREE.BufferAttribute(both, 1); out.far = Lo.length; }
  else out.index = new THREE.BufferAttribute(I, 1);
  if (m.sn) out.shapes = runs(pos, m, v[k + '.sr'], v[k + '.sq']);
  else if (m.sh && v[k + '.si']) {
    const si = v[k + '.si'], sd = v[k + '.sd'], c = si.length, list = [];
    m.sh.forEach((name, s) => {
      const sc = m.sr[s] / 127, o = s * 3 * c; let cnt = 0;
      for (let i = 0; i < c; i++) if (sd[o + i] || sd[o + c + i] || sd[o + 2 * c + i]) cnt++;
      const idx = new Uint16Array(cnt), d = new Float32Array(cnt * 3); let j = 0;
      for (let i = 0; i < c; i++) {
        const x = sd[o + i], y = sd[o + c + i], z = sd[o + 2 * c + i];
        if (x || y || z) { idx[j] = i; d[j * 3] = x * sc; d[j * 3 + 1] = y * sc; d[j * 3 + 2] = z * sc; j++; }
      }
      list.push({ name, idx, d });
    });
    const base = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) for (let a = 0; a < 3; a++) base[i * 3 + a] = pos[si[i] * 3 + a];
    out.shapes = { si, base, list };
  }
  return out;
}

// Shapes stored as runs of the vertices each one moves.
function runs(pos, m, R, Q) {
  const n = pos.length / 3, slot = new Int32Array(n).fill(-1), raw = []; let r = 0, q = 0;
  m.sh.forEach((name, s) => {
    let at = 0, cnt = 0; const spans = [];
    for (let i = 0; i < m.sn[s]; i++) { at += R[r++]; const len = R[r++]; spans.push(at, len); for (let j = 0; j < len; j++) slot[at + j] = 0; at += len; cnt += len; }
    raw.push({ name, spans, cnt, q, sc: m.sr[s] / 127 }); q += cnt * 3;
  });
  let c = 0; for (let i = 0; i < n; i++) if (slot[i] === 0) slot[i] = c++;
  const si = new Uint32Array(c), base = new Float32Array(c * 3);
  for (let i = 0; i < n; i++) if (slot[i] >= 0) { const o = slot[i]; si[o] = i; base[o * 3] = pos[i * 3]; base[o * 3 + 1] = pos[i * 3 + 1]; base[o * 3 + 2] = pos[i * 3 + 2]; }
  const list = raw.map(({ name, spans, cnt, q, sc }) => {
    const idx = new Uint16Array(cnt), d = new Float32Array(cnt * 3); let j = 0;
    for (let s = 0; s < spans.length; s += 2) for (let i = 0; i < spans[s + 1]; i++, j++) { idx[j] = slot[spans[s] + i]; for (let a = 0; a < 3; a++) d[j * 3 + a] = Q[q + j * 3 + a] * sc; }
    return { name, idx, d };
  });
  return { si, base, list };
}

// Direction in which v grows over each vertex: the way strands run along a hair card.
function strands(P, UV, I) {
  const T = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2];
    const e1x = P[b * 3] - P[a * 3], e1y = P[b * 3 + 1] - P[a * 3 + 1], e1z = P[b * 3 + 2] - P[a * 3 + 2];
    const e2x = P[c * 3] - P[a * 3], e2y = P[c * 3 + 1] - P[a * 3 + 1], e2z = P[c * 3 + 2] - P[a * 3 + 2];
    const u1 = UV[b * 2] - UV[a * 2], v1 = UV[b * 2 + 1] - UV[a * 2 + 1], u2 = UV[c * 2] - UV[a * 2], v2 = UV[c * 2 + 1] - UV[a * 2 + 1];
    const det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-12) continue;
    const s = det > 0 ? 1 : -1;
    let x = (e2x * u1 - e1x * u2) * s, y = (e2y * u1 - e1y * u2) * s, z = (e2z * u1 - e1z * u2) * s; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    for (let j = 0; j < 3; j++) { const o = I[i + j] * 3; T[o] += x; T[o + 1] += y; T[o + 2] += z; }
  }
  for (let o = 0; o < T.length; o += 3) { const l = Math.hypot(T[o], T[o + 1], T[o + 2]); if (l > 1e-6) { T[o] /= l; T[o + 1] /= l; T[o + 2] /= l; } else T[o + 1] = -1; }
  return T;
}

export function geometry(mesh, own) {
  const g = new THREE.BufferGeometry();
  for (const k in mesh.attrs) g.setAttribute(k, mesh.attrs[k]);
  if (own && mesh.shapes) {
    const a = new THREE.BufferAttribute(mesh.pos.slice(), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', a);
    g.userData.morph = { attr: a, acc: new Float32Array(mesh.shapes.base.length), last: new Float32Array(mesh.shapes.list.length), shapes: mesh.shapes };
  }
  g.setIndex(mesh.index); g.setDrawRange(0, mesh.near);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  return g;
}

// level 0 full, 1 far, 2 the middle level where a mesh has one, 3 what stays beneath real strands.
export function setLevel(g, mesh, far) {
  if (!mesh.far) return;
  if (far === 3 && mesh.under) g.setDrawRange(mesh.near + mesh.far + mesh.mid, mesh.under);
  else if (far === 2 && mesh.mid) g.setDrawRange(mesh.near + mesh.far, mesh.mid); else if (far === 1) g.setDrawRange(mesh.near, mesh.far); else g.setDrawRange(0, mesh.near);
}

// Shadows are cast by the cheaper level of detail. A mesh kept only for its shadow draws nothing to the camera.
// `main` is the camera that looks at the scene; any other (a mirror) sees a cheaper level, or nothing where `u.skip`.
export function cheapShadow(m, mesh, main = null) {
  let s = 0, c = 0, swapped = false; const g = m.geometry, u = m.userData;
  if (mesh.far) {
    m.onBeforeShadow = (r, o, cam, sc) => {
      s = g.drawRange.start; c = g.drawRange.count;
      // only a close shadow map resolves the middle level of a head
      if (u.fine === 2 && mesh.mid && sc?.isOrthographicCamera && sc.right - sc.left < 24) g.setDrawRange(mesh.near + mesh.far, mesh.mid);
      else if (u.fine !== true) g.setDrawRange(mesh.near, mesh.far);
    };
    m.onAfterShadow = () => g.setDrawRange(s, c);
  }
  m.onBeforeRender = (r, sc, cam) => {
    const other = main && cam !== main;
    swapped = !!u.unseen || (other && (u.skip || u.cheap || (mesh.mid && g.drawRange.start === 0)));
    if (!swapped) return;
    s = g.drawRange.start; c = g.drawRange.count;
    if (u.unseen || u.skip) g.setDrawRange(0, 0);
    else if (u.cheap && mesh.far) g.setDrawRange(mesh.near, mesh.far);
    else g.setDrawRange(mesh.near + mesh.far, mesh.mid);
  };
  m.onAfterRender = () => { if (swapped) { g.setDrawRange(s, c); swapped = false; } };
}

// Mixes facial shapes on the CPU; only the vertices that move are touched.
export function morph(g, weights, map) {
  const M = g.userData.morph; if (!M) return;
  const { si, base, list } = M.shapes; let dirty = false;
  for (let s = 0; s < list.length; s++) if (Math.abs(weights[map[s]] - M.last[s]) > 0.004) { dirty = true; break; }
  if (!dirty) return;
  const acc = M.acc; acc.set(base);
  for (let s = 0; s < list.length; s++) {
    const w = (M.last[s] = weights[map[s]]); if (w < 0.004) continue;
    const { idx, d } = list[s];
    for (let i = 0, n = idx.length; i < n; i++) { const o = idx[i] * 3, e = i * 3; acc[o] += d[e] * w; acc[o + 1] += d[e + 1] * w; acc[o + 2] += d[e + 2] * w; }
  }
  const p = M.attr.array;
  for (let i = 0; i < si.length; i++) { const o = si[i] * 3, e = i * 3; p[o] = acc[e]; p[o + 1] = acc[e + 1]; p[o + 2] = acc[e + 2]; }
  M.attr.needsUpdate = true;
}

export function skeleton(J, names) {
  const bones = [], inv = [];
  for (let i = 0; i < NB; i++) {
    const b = new THREE.Bone(); b.name = names[i];
    const p = PAR[i];
    if (p < 0) b.position.set(J[0], J[1], J[2]);
    else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); bones[p].add(b); }
    bones.push(b); inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]));
  }
  return { bones, skel: new THREE.Skeleton(bones, inv) };
}

const I = new THREE.Matrix4();
export function skinned(g, mat, skel) {
  const m = new THREE.SkinnedMesh(g, mat);
  m.bind(skel, I); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  return m;
}

// Smaller copies of textures for phones.
export function shrink(tex, max) {
  const im = tex.image; if (!im || !max || Math.max(im.width, im.height) <= max) return tex;
  const k = max / Math.max(im.width, im.height), c = document.createElement('canvas');
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; t.anisotropy = tex.anisotropy;
  return t;
}

// How thick the thigh is in front of the bone, for resting hands on the lap.
export function lapDepth(mesh, F) {
  if (mesh.lap) return mesh.lap;
  const J = F.J, a = B.thighL * 3, b = B.shinL * 3, u = 0.7, k = F.k, P = mesh.pos, I = mesh.attrs.skinIndex.array;
  const x = J[a] + (J[b] - J[a]) * u, y = J[a + 1] + (J[b + 1] - J[a + 1]) * u, z = J[a + 2] + (J[b + 2] - J[a + 2]) * u;
  let d = 0;
  for (let i = 0; i < mesh.n; i++) if (Math.abs(P[i * 3 + 1] - y) < 0.04 * k && Math.abs(P[i * 3] - x) < 0.04 * k && (I[i * 4] === B.thighL || I[i * 4] === B.shinL)) d = Math.max(d, P[i * 3 + 2] - z);
  return (mesh.lap = d > 0.04 * k ? Math.min(Math.max(d, 0.08 * k), 0.15 * k) : 0.1 * k);
}
