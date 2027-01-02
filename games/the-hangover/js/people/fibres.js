// Real strand grooms. A file from tests/the-hangover/people/fibres.py holds guide strands; the rest are grown
// around them here and drawn as ribbons that face the camera, never thinner than a pixel.
import * as THREE from '../../vendor/three.js';
import { B, rng } from './rig.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Grows `share` (0..1) of the full count of strands. Strands come out shuffled, so a prefix of the index
// buffer draws an even, thinner sample.
export function growFibres(pk, share = 1) {
  const r = rng(11), gauss = () => (r() + r() + r() - 1.5) * 1.6;
  const sets = pk.sets.map(s => {
    const v = pk.v, k = s.k, G = s.g, K = s.seg, P = new Float32Array(G * K * 3), Q = v[k + '.p'];
    for (let i = 0; i < P.length; i++) { const c = i % 3; P[i] = s.lo[c] + (Q[i] / 8191) * s.sc[c]; }
    const A = v[k + '.a']; let tot = 0; for (let g = 0; g < G; g++) tot += A[g * 4 + 3] / 255;
    const want = Math.round(s.n * share), count = new Uint16Array(G); let n = 0, acc = r();
    for (let g = 0; g < G; g++) { acc += (want * A[g * 4 + 3]) / 255 / Math.max(tot, 1e-6); count[g] = Math.floor(acc); acc -= count[g]; n += count[g]; }
    return { s, G, K, P, A, N: v[k + '.n'], J: v[k + '.j'], R: v[k + '.r'], count, n };
  });
  let nv = 0, ni = 0, ng = 0;
  for (const S of sets) { nv += S.n * S.K * 2; ni += S.n * (S.K - 1) * 6; ng += S.G; }
  const pos = new Float32Array(nv * 3), tan = new Int8Array(nv * 4), nrm = new Int8Array(nv * 4), dat = new Uint8Array(nv * 4), ext = new Uint8Array(nv * 4);
  const ji = new Uint8Array(nv * 4), jw = new Uint8Array(nv * 4), gid = new Float32Array(nv);
  const index = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  const roots = new Float32Array(ng * 3), follow = new Uint8Array(ng);
  // every strand gets a place in one shuffled order
  const order = []; sets.forEach((S, si) => { for (let g = 0; g < S.G; g++) for (let c = 0; c < S.count[g]; c++) order.push(si, g); });
  const total = order.length / 2, perm = new Uint32Array(total);
  for (let i = 0; i < total; i++) perm[i] = i;
  for (let i = total - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  let g0 = 0;
  for (const S of sets) {
    S.g0 = g0; S.len = new Float32Array(S.G); S.T = new Float32Array(S.G * S.K * 3); S.U = new Float32Array(S.G * S.K * 3); S.Nn = new Float32Array(S.G * S.K * 3);
    const { P, K, T, U, Nn } = S;
    for (let g = 0; g < S.G; g++) {
      const o = g * K * 3;
      for (let c = 0; c < 3; c++) roots[(g0 + g) * 3 + c] = S.R ? S.s.lo[c] + (S.R[g * 3 + c] / 8191) * S.s.sc[c] : P[o + c];
      follow[g0 + g] = S.s.follow ? 1 : 0;
      let L = 0;
      for (let i = 0; i < K; i++) {
        const a = o + Math.max(i - 1, 0) * 3, b = o + Math.min(i + 1, K - 1) * 3, q = o + i * 3;
        if (i) L += Math.hypot(P[q] - P[q - 3], P[q + 1] - P[q - 2], P[q + 2] - P[q - 1]);
        let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        const u = (i / (K - 1)) * 2, m = Math.min(1, Math.floor(u)), f = u - m, no = g * 9 + m * 3;
        let nx = S.N[no] + (S.N[no + 3] - S.N[no]) * f, ny = S.N[no + 1] + (S.N[no + 4] - S.N[no + 1]) * f, nz = S.N[no + 2] + (S.N[no + 5] - S.N[no + 2]) * f;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        let ux = ty * nz - tz * ny, uy = tz * nx - tx * nz, uz = tx * ny - ty * nx; let ul = Math.hypot(ux, uy, uz);
        if (ul < 1e-3) { ux = 1; uy = 0; uz = 0; ul = 1; }
        T[q] = tx; T[q + 1] = ty; T[q + 2] = tz; Nn[q] = nx; Nn[q + 1] = ny; Nn[q + 2] = nz; U[q] = ux / ul; U[q + 1] = uy / ul; U[q + 2] = uz / ul;
      }
      S.len[g] = L;
    }
    g0 += S.G;
  }
  const maxW = Math.max(...sets.map(S => S.s.width)) * 1.5, pts = new Float32Array(64 * 3);
  let vi = 0, ii = 0;
  for (let e = 0; e < total; e++) {
    const S = sets[order[perm[e] * 2]], g = order[perm[e] * 2 + 1], s = S.s, K = S.K, o = g * K * 3, { P, T, U, Nn, A } = S;
    const depth = A[g * 4] / 255, tone = A[g * 4 + 1] / 255, spread = (A[g * 4 + 2] / 255) * s.smax;
    const ang = r() * 6.2832, rad = Math.sqrt(r()) * spread, ox = Math.cos(ang) * rad, oy = Math.sin(ang) * rad * (s.flat ?? 0.5);
    const clump = Math.min(1, (s.clump ?? 0.5) * (0.6 + 0.6 * r())), len = 1 - (s.vary ?? 0.2) * r() * r() * 1.6;
    const fr = (s.frizz ?? 0) * (0.3 + 1.4 * r() * r()), ph = r() * 6.28, ph2 = r() * 6.28, fq = 4 + r() * 6;
    const dx = gauss() * fr * 2, dy = gauss() * fr;
    for (let i = 0; i < K; i++) {
      const t = i / (K - 1), u = Math.max(0, t * len) * (K - 1), j = Math.min(K - 2, Math.floor(u)), f = u - j, a = o + j * 3, b = a + 3;
      const keep = 1 - clump * sm(0, 0.85, t), wob = fr * t;
      const x = ox * keep + dx * t + Math.sin(t * fq + ph) * wob, y = oy * keep + dy * t + Math.cos(t * fq * 0.8 + ph2) * wob * 0.6;
      const ux = U[a], uy = U[a + 1], uz = U[a + 2], tx = T[a], ty = T[a + 1], tz = T[a + 2];
      const wx = uy * tz - uz * ty, wy = uz * tx - ux * tz, wz = ux * ty - uy * tx;
      pts[i * 3] = P[a] + (P[b] - P[a]) * f + ux * x + wx * y;
      pts[i * 3 + 1] = P[a + 1] + (P[b + 1] - P[a + 1]) * f + uy * x + wy * y;
      pts[i * 3 + 2] = P[a + 2] + (P[b + 2] - P[a + 2]) * f + uz * x + wz * y;
    }
    const id = r(), tn = Math.min(1, Math.max(0, tone * 0.6 + r() * 0.4)), grey = r() < (s.grey || 0) ? 1 : 0;
    const w = (s.width * (0.75 + 0.5 * r())) / maxW, sw = (s.sway || 0) * Math.min(1, S.len[g] / 0.15);
    const j0 = S.J ? S.J[g * 3] : B.head, j1 = S.J ? S.J[g * 3 + 1] : 0, jv = S.J ? S.J[g * 3 + 2] : 0;
    const base = vi;
    for (let i = 0; i < K; i++) {
      const t = i / (K - 1), a = Math.max(i - 1, 0) * 3, b = Math.min(i + 1, K - 1) * 3, q = o + Math.min(K - 1, Math.round(i * len)) * 3;
      let tx = pts[b] - pts[a], ty = pts[b + 1] - pts[a + 1], tz = pts[b + 2] - pts[a + 2]; const tl = Math.hypot(tx, ty, tz) || 1;
      const dep = Math.min(1, depth * (0.55 + 0.45 * sm(0, 0.6, t))), taper = w * (1 - (s.taper ?? 0.6) * t * t);
      for (let side = 0; side < 2; side++, vi++) {
        const p3 = vi * 3, p4 = vi * 4;
        pos[p3] = pts[i * 3]; pos[p3 + 1] = pts[i * 3 + 1]; pos[p3 + 2] = pts[i * 3 + 2];
        tan[p4] = (tx / tl) * 127; tan[p4 + 1] = (ty / tl) * 127; tan[p4 + 2] = (tz / tl) * 127; tan[p4 + 3] = side ? 127 : -127;
        nrm[p4] = Nn[q] * 127; nrm[p4 + 1] = Nn[q + 1] * 127; nrm[p4 + 2] = Nn[q + 2] * 127; 
        dat[p4] = t * 255; dat[p4 + 1] = dep * 255; dat[p4 + 2] = tn * 255; dat[p4 + 3] = id * 255;
        ext[p4] = Math.min(255, taper * 255); ext[p4 + 1] = sw * t * 255; ext[p4 + 2] = (s.fade ?? 0) * 255; ext[p4 + 3] = s.slot * 16 + grey;
        if (s.hang === 2) {
          // long hair passes from the head to the chest between jaw and shoulders
          const k = Math.round(sm(s.hy0, s.hy1, pts[i * 3 + 1]) * 255); ji[p4] = B.head; ji[p4 + 1] = B.upperChest; jw[p4] = 255 - k; jw[p4 + 1] = k;
        } else if (s.hang && S.J) {
          // roots stay with the head; the tip takes the guide's weights
          const k = t * t, w0 = j0 === B.head ? 1 - (jv / 255) * k : 1 - k * (1 - jv / 255), other = j0 === B.head ? j1 : j0;
          ji[p4] = B.head; ji[p4 + 1] = other; jw[p4 + 1] = Math.round((1 - w0) * 255); jw[p4] = 255 - jw[p4 + 1];
        } else { ji[p4] = j0; ji[p4 + 1] = j1; jw[p4] = 255 - jv; jw[p4 + 1] = jv; }
        gid[vi] = S.g0 + g;
      }
      if (i < K - 1) { const c = base + i * 2; index[ii++] = c; index[ii++] = c + 1; index[ii++] = c + 3; index[ii++] = c; index[ii++] = c + 3; index[ii++] = c + 2; }
    }
  }
  const attrs = {
    position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 4, true), ppF: new THREE.BufferAttribute(tan, 4, true),
    ppX: new THREE.BufferAttribute(dat, 4, true), ppE: new THREE.BufferAttribute(ext, 4, true),
    skinIndex: new THREE.BufferAttribute(ji, 4), skinWeight: new THREE.BufferAttribute(jw, 4, true),
  };
  const moves = follow.some(Boolean);
  if (moves) attrs.ppG = new THREE.BufferAttribute(gid, 1);
  return { attrs, index: new THREE.BufferAttribute(index, 1), count: ni, strands: total, maxW, roots, follow, moves, guides: ng };
}

// Ties guides that grow from the face to the nearest moving vertex of the head, so beards and brows follow it.
export function bindFibres(F, mesh) {
  if (!F.moves || !mesh.shapes) return null;
  if (F.bind?.mesh === mesh) return F.bind;
  const { base } = mesh.shapes, n = base.length / 3, cell = 0.01, grid = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const M = mesh.attrs.ppM.array, si = mesh.shapes.si;
  for (let i = 0; i < n; i++) {
    if ((M[si[i] * 4] & 15) !== 1) continue;
    const k = key(Math.floor(base[i * 3] / cell), Math.floor(base[i * 3 + 1] / cell), Math.floor(base[i * 3 + 2] / cell));
    let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i);
  }
  const to = new Int32Array(F.guides).fill(-1);
  for (let g = 0; g < F.guides; g++) {
    if (!F.follow[g]) continue;
    const x = F.roots[g * 3], y = F.roots[g * 3 + 1], z = F.roots[g * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = 0.0004;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
      for (const i of l) { const d = (base[i * 3] - x) ** 2 + (base[i * 3 + 1] - y) ** 2 + (base[i * 3 + 2] - z) ** 2; if (d < best) { best = d; to[g] = i; } }
    }
  }
  return (F.bind = { mesh, to });
}

// Per figure: the offsets of the bound guides, read by the vertex shader.
export function follower(F, bind) {
  const W = 256, H = Math.ceil(F.guides / W), data = new Float32Array(W * H * 4), tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true; let seen = -1;
  return {
    tex,
    update(g) {
      const M = g.userData.morph; if (!M || M.attr.version === seen) return; seen = M.attr.version;
      const { acc } = M, base = M.shapes.base, to = bind.to;
      for (let i = 0; i < to.length; i++) { const j = to[i]; if (j < 0) continue; data[i * 4] = acc[j * 3] - base[j * 3]; data[i * 4 + 1] = acc[j * 3 + 1] - base[j * 3 + 1]; data[i * 4 + 2] = acc[j * 3 + 2] - base[j * 3 + 2]; }
      tex.needsUpdate = true;
    },
  };
}

export function fibreGeometry(F) {
  const g = new THREE.BufferGeometry();
  for (const k in F.attrs) g.setAttribute(k, F.attrs[k]);
  g.setIndex(F.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  return g;
}

// Draws the first `share` of the strands, widened to keep the same cover.
export function thinFibres(mesh, F, share) {
  const n = Math.floor((F.count * share) / 6) * 6; mesh.userData.n = n; mesh.geometry.setDrawRange(0, n);
  mesh.userData.U.ppFib.value.z = Math.min(3, 1 / Math.sqrt(Math.max(share, 0.05)));
}

export const VPARS = `
attribute vec4 ppF, ppX, ppE; uniform vec4 ppFib, ppSway; varying vec4 vPpX; varying vec3 vPpT; varying vec4 vPpF;
#ifdef PP_FOLLOW
attribute float ppG; uniform highp sampler2D ppMove;
#endif
`;
export const VMOVE = `
#ifdef PP_FOLLOW
{ int gi = int(ppG + 0.5); transformed += texelFetch(ppMove, ivec2(gi % 256, gi / 256), 0).xyz; }
#endif
if (ppE.y > 0.0) transformed += ppSway.xyz * ppE.y + vec3(sin(ppSway.w * 3.1 + position.x * 30.0 + position.y * 20.0), 0.0, cos(ppSway.w * 2.3 + position.z * 25.0)) * ppE.y * 0.0025;
`;
// ppFib: x widest strand in metres, y size of a pixel per metre of distance, z widening, w least width in pixels
export const VPROJ = `
{
  #ifdef USE_SKINNING
  vec3 T = normalize(mat3(modelViewMatrix) * mat3(skinMatrix) * ppF.xyz);
  #else
  vec3 T = normalize(mat3(modelViewMatrix) * ppF.xyz);
  #endif
  vec3 V = normalize(-mvPosition.xyz);
  vec3 S = cross(T, V); float sl = length(S); S = sl > 1e-4 ? S / sl : vec3(1.0, 0.0, 0.0);
  float w = ppE.x * ppFib.x * ppFib.z, px = -mvPosition.z * ppFib.y * ppFib.w;
  float hw = max(w, px);
  mvPosition.xyz += S * ppF.w * hw * 0.5;
  gl_Position = projectionMatrix * mvPosition;
  float code = floor(ppE.w * 255.0 + 0.5);
  vPpX = ppX; vPpT = T; vPpF = vec4(saturate(w / hw) * (1.0 - ppE.z), floor(code / 16.0), mod(code, 16.0), ppF.w);
}
`;
export const FPARS = `
varying vec4 vPpX; varying vec3 vPpT; varying vec4 vPpF; uniform vec4 ppMark; uniform vec3 ppHair, ppBeard;
float ppId = 0.5; float ppDepth = 1.0; float ppAlong = 0.5; float ppCover = 1.0; float ppSpecK = 1.0; float ppAO = 1.0; float ppDirect = 1.0; vec3 ppTan = vec3(0.0, 1.0, 0.0);
`;
export const SURFACE = `
ppAlong = vPpX.x; ppDepth = vPpX.y; ppId = vPpX.w;
float ppSlot = floor(vPpF.y + 0.5);
bool ppIsBeard = ppSlot > 1.5 && ppSlot < 2.5, ppBrow = ppSlot > 3.5;
{
  vec3 tint = ppSlot > 1.5 ? ppBeard : ppHair;
  vec3 col = tint * mix(0.9, 1.15, smoothstep(0.0, 0.7, ppAlong)) * (0.78 + 0.44 * vPpX.z) * (0.85 + 0.3 * ppId);
  col = mix(col, col * vec3(1.12, 1.0, 0.88), smoothstep(0.5, 1.0, ppAlong) * 0.5);
  col = mix(col, mix(col, vec3(0.2, 0.19, 0.18), 0.6) * (0.7 + 0.5 * ppId), vPpF.z);
  diffuseColor.rgb = col;
  ppSpecK = ppIsBeard ? 0.45 : ppBrow ? 0.2 : 1.0;
  ppAO = mix(0.55, 1.0, ppDepth);
  ppCover = vPpF.x * (1.0 - smoothstep(0.75, 1.0, ppAlong) * 0.7);
  if (ppMark.x > 0.0) { diffuseColor.rgb *= 1.0 - 0.25 * ppMark.x; ppSpecK *= 1.0 + ppMark.x; }
  if (ppMark.y > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.11), ppMark.y * 0.3);
  #if defined(PP_SOFT)
  diffuseColor.a = saturate(ppCover * 1.2); if (diffuseColor.a < 0.04) discard;
  #elif defined(PP_TAA)
  diffuseColor.a = 1.0;
  #elif defined(PP_A2C)
  diffuseColor.a = saturate(ppCover * 1.6 + 0.1); if (diffuseColor.a < 0.15) discard;
  #else
  if (ppCover < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.8) discard; diffuseColor.a = 1.0;
  #endif
}
`;
export const NORMAL = `
normal = normalize(vNormal); nonPerturbedNormal = normal; ppTan = normalize(vPpT);
`;
export const OCCL = `
reflectedLight.indirectDiffuse *= ppAO * (ppIsBeard ? 2.0 : 1.6); reflectedLight.indirectSpecular *= 0.3 * ppAO;
`;
