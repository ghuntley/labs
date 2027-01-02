// Assembles a biped from a description: build, head, hair, clothes.
import { Model, clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, tint, mat, wmix, cross, dot, len, PI, TAU, fbm, noise, rng } from './geo.js';
import { Body } from './body.js';
import { buildHead } from './head.js';
import { humanHead, humanEars, ogreEars, brows } from './faces.js';
import { hair, beard } from './hair.js';
import * as W from './garb.js';

// Quaternion [x,y,z,w] from basis columns.
export function quatFromBasis(x, y, z) {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
  return q;
}

export function biped(D, detail = 1) {
  const M = new Model(detail);
  const B = new Body(M, D.build || {});
  const skin = D.skinMat ? W.G(D.skinMat) : mat(D.skinKind || 'skin', D.skin || '#e0ac8a', { scale: 16 * 1.8 / Math.max(0.6, B.H) * 0.8, bump: 0.18, ...(D.skinO || {}) });
  const C = { M, B, D, skin, W, G: W.G, H: B.H };
  // head
  let A = null;
  if (D.customHead) { // heads built outside head.js (muzzles, cookies)
    A = C.A = D.customHead({ S: B.S * (D.headK || 1), O: add(B.headO, mul(D.headOff || [0, 0, 0], B.S)) }, C); C.spec = A.spec || {};
    if (D.ears) D.ears(A, C);
  } else if (D.head !== null) {
    const at = { S: B.S * (D.headK || 1), O: add(B.headO, mul(D.headOff || [0, 0, 0], B.S)) };
    const spec = typeof D.head === 'function' ? D.head(at, C) : humanHead({ skin: D.skin, skinMat: skin, ...femDefaults(D), ...(D.head || {}) }, at);
    if (D.headDet) spec.det = D.headDet;
    A = C.A = buildHead(M, spec); C.spec = spec;
    const P = spec.P || {};
    if (!D.noEars) { if (D.ears) D.ears(A, C); else if (P.ogre) ogreEars(A, P.ogre); else if (spec.P && !spec.noEars) humanEars(A, P); }
    const bc = D.brows || P.brows || {};
    if (D.brows !== false && !spec.noBrows) brows(A, { col: D.browCol || (D.hair && D.hair.col) || (D.beard && D.beard.col) || '#3a2618', ...(P.fem ? { th: 0.18, arch: 0.42, y: 1.48 } : {}), ...bc });
  }
  // neck joining head to torso
  if (A && D.neck !== false) neck(C);
  D.pre?.(C);
  // clothes decide what skin shows
  const cover = { torso: [9, -9], arms: 0, legs: 0, hands: false, feet: false, ...(D.cover || {}) };
  C.cover = cover;
  C.wear = [];
  if (D.dress) D.dress(C);
  // exposed skin
  if (!D.noBody) {
    const [c0, c1] = cover.torso;
    if (c0 > c1) B.shell(skin, { u0: B.u0, u1: B.u1, c: D.paint });
    else { if (c1 < B.u1) B.shell(skin, { u0: Math.max(B.u0, c1), u1: B.u1, c: D.paint }); if (c0 > B.u0) B.shell(skin, { u0: B.u0, u1: c0, c: D.paint }); }
    B.both(s => {
      const ca = cover['arm' + s] ?? cover.arms, cl = cover['leg' + s] ?? cover.legs;
      if (ca < 1.95) B.limb('arm', s, skin, { t0: ca <= 0 ? -0.3 : ca, t1: 2.02, cap0: ca <= 0, capK: 0.4, c: D.paintLimb });
      if (!cover.hands && !cover['hand' + s]) { if (D.hands) D.hands(C, s); else B.hand(s, D.handMat ? W.G(D.handMat) : skin, D.handO || {}); }
      if (cl < 2) B.limb('leg', s, skin, { t0: Math.max(-0.15, cl), t1: 2.08, c: D.paintLimb });
    });
    if (!cover.feet) { if (D.feet) D.feet(C); else W.bareFeet(B, skin, D.footO || {}); }
  }
  if (A) {
    if (D.beard) beard(A, { push: beardPush(C), ...D.beard });
    if (D.hair) hair(A, { push: hairPush(C), ...D.hair });
    for (const h of [].concat(D.hat || [])) W.hat(A, h.k || h[0], h.k ? h : h[1] || {});
    if (D.glasses) W.glasses(A, D.glasses);
    if (D.patch) W.eyepatch(A, D.patch);
  }
  D.post?.(C);
  finishBiped(C);
  return M;
}
function femDefaults(D) {
  const f = D.fem ?? D.build?.fem;
  const base = f ? { fem: 1, jw: 0.37, jy: -0.54, jr: 0.19, chw: 0.14, chr: 0.145, chd: 0.15, chy: -0.82, brow: 0.025, er: 0.162, ex: 0.3, esink: 0.61, socket: 0.25, socketK: 0.15, nw: 0.055, ntip: 0.085, np: 0.13, nbridge: 0.056, nup: 0.3, lipU: 0.06, lipD: 0.074, full: 0.038, neck: 0.3, au: 0.53, al: 0.36, aw: 1.08, lashes: 0.5, mw: 0.215, my: -0.56, muy: -0.51, smile: 0.025, ckw: 0.39, cky: -0.19, ckz: 0.52, ckr: 0.21, apple: 0.15, blushK: 0.2, fw: 0.61, muzzle: 0.3, muz: 0.6, tilt: 0.1, k: 0.3 } : {};
  return base;
}
function beardPush(C) { // keep long beards in front of the chest
  const { A, B } = C;
  return p => { const w = A.W(p), u = B.u(w[1]); if (u > 1.2) return p; const z = B.torso(clamp(u, 0.1, 1.05), 0, 0.04 * B.H)[2]; return A.L([w[0], w[1], Math.max(w[2], z)]); };
}
function hairPush(C) { // keep long hair outside the shoulders and back (head units)
  const { A, B } = C;
  return (q, t, a) => {
    // hair falls behind (or in front of) the shoulders instead of spreading sideways
    let p = A.W(q); const u = B.u(p[1]); if (u > 1.3) return q;
    const zc = B.spineZ(p[1]), uu = clamp(u, 0.3, 1.0), [w, f, b] = B.radii(uu);
    const k = ss(1.3, 1.0, u), front = Math.abs(a) < 1.15 && C.D.hair?.frontLocks;
    const x = clamp(Math.abs(p[0]) / (w * 1.1), 0, 0.95), depth = (front ? f : b) * Math.sqrt(1 - x * x) + 0.022 * B.H;
    const want = zc + (front ? 1 : -1) * depth;
    const z = front ? Math.max(p[2], want) : Math.min(p[2], want);
    return A.L([p[0], p[1], lerp(p[2], z, k)]);
  };
}
function neck(C) {
  const { M, B, A, spec, skin } = C, cut = spec.neckCut; if (!cut) return;
  const [ny, nz, nr, nd = nr] = cut, top = A.W([0, ny + 0.25, nz]), r = nr * A.S * 1.01, rd = nd * A.S * 1.01;
  const bot = [0, B.y(B.u1 - 0.12), (B.torso(B.u1, 0)[2] + B.torso(B.u1, PI)[2]) / 2];
  if (top[1] < bot[1] + 0.01) return;
  const rb = Math.max(B.nr, Math.min(r, B.nr * 1.3));
  M.use(C.D.neckMat ? W.G(C.D.neckMat) : skin);
  const mid = mix(bot, top, 0.5);
  M.grid(M.seg(16, 8), M.seg(5, 2), (u, v) => { const a = lerp(-PI, PI, u), c = v < 0.5 ? mix(bot, mid, v * 2) : mix(mid, top, v * 2 - 1);
    const rx = lerp(Math.max(rb, r) * 1.12, r, ss(0, 0.6, v)) * (v > 0.9 ? 0.97 : 1), rz = lerp(Math.max(rb, rd) * 1.1, rd, ss(0, 0.6, v)) * (v > 0.9 ? 0.97 : 1);
    const w = v < 0.5 ? wmix(M.w('chest'), M.w('neck'), ss(0, 0.5, v)) : wmix(M.w('neck'), M.w('head'), ss(0.5, 1.1, v) * 0.8);
    return { p: [c[0] + Math.sin(a) * rx, c[1], c[2] + Math.cos(a) * rz], w, ao: lerp(1, 0.7, v) * (Math.cos(a) > 0 ? 0.9 : 1) }; }, { wrap: true });
}

export function finishBiped(C) {
  const { M, B, A, D } = C, H = B.H;
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const F = B.armFrame(s);
    // grip: handle runs through the fist along the thumb direction, tilted toward the fingers
    const g = B.handP(s, 0.5, -0.16 * (B.B.thick ?? 1), 0.02);
    const z = norm(madd([0, 0, 1], F.d, 0.45)), y0 = mul(F.d, 1); // +Y (thumb side / edge) faces along the knuckles
    const x = norm(cross(y0, z)), y = cross(z, x);
    M.socket('hand' + s, 'hand' + s, g, quatFromBasis(x, y, z));
  }
  const topY = A ? A.W([0, 1, 0])[1] : H;
  const hp = M.at('head');
  M.socket('head', 'head', A ? A.W(A.on([0, 1, -0.05])) : [0, H, 0]);
  const mo = M.info.face?.mouth; M.socket('mouth', 'head', mo ? mo.c : add(hp, [0, 0, 0.1 * H]));
  M.socket('back', 'chest', B.torso(0.7, PI, 0.02 * H), quatFromBasis([-1, 0, 0], [0, 1, 0], [0, 0, -1]));
  M.socket('chest', 'chest', B.torso(0.68, 0, 0.01 * H));
  M.socket('seat', 'chest', [0, B.y(1.08), B.torso(1.0, PI)[2] + 0.01 * H]);
  const frontZ = Math.max(B.torso(0.4, 0)[2], B.torso(0.6, 0)[2]);
  M.socket('carry', 'chest', [0, Math.min(B.y(0.5), M.at('upperArmL')[1] - (B.ua + B.fa) * 0.5), frontZ + (B.ua + B.fa) * 0.4]);
  const eye = M.info.face?.eyes?.[0];
  Object.assign(M.info, {
    rig: 'biped', height: H, legLen: B.th + B.sn, hipY: B.hipY, ankY: B.ankY, armLen: B.ua + B.fa, shX: B.shX, shY: B.shY, hipX: B.hipX, footLen: B.fl, handLen: B.hl,
    girth: Math.max(B.radii(0.4)[0], B.radii(0.1)[0]), depth: frontZ, backD: -B.torso(0.6, PI)[2], headR: B.S, aPose: B.B.aPose,
    eyeY: eye ? eye.c[1] : H * 0.92, eyeZ: eye ? eye.c[2] : 0.05 * H, faceC: A ? A.W([0, -0.1, 0.3]) : [0, H * 0.9, 0],
    ...(D.info || {}),
  });
  if (D.faceK && M.info.face) M.info.face.k = { ...(M.info.face.k || {}), ...D.faceK };
  if (D.sockets) for (const [n, [b, p, q]] of Object.entries(D.sockets(C))) { M.socket(n, b, p, q); if (n === 'carry') M.info.fixedCarry = 1; }
}
