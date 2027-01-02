// Gingerbread people, Pinocchio, the Cyclops family and the evil trees.
import * as K from '../build/kit.js';
import { Body} from '../build/body.js';
import { finishBiped} from '../build/figure.js';
import { sculptMesh} from '../build/skin.js';
const { M, W, wear, lerp, ss, add, sub, mul, madd, mix, norm, col, shade, mat, wmix, spline, PI, TAU, rng, fbm, noise, Sculpt, Model} = K;

// ------------------------------------------------------------------ gingerbread
function cookie(c, o = {}) {
  const H = c.H, Mo = new Model(c.q), u = H; // all sizes as fractions of height
  const B = new Body(Mo, { H, heads: 2.7, leg: 0.36, sh: 0.14, hipW: 0.1, chestW: 0.16, chestD: 0.05, waistW: 0.16, waistD: 0.05, pelW: 0.17, pelD: 0.05, neck: 0.08, neckLen: -0.04, ua: 0.1, fa: 0.09, hl: 0.06, armR: 0.08, foreR: 0.08, wristR: 0.075, legR: 0.09, kneeR: 0.09, calfR: 0.09, ankR: 0.085, ank: 0.08, aPose: 0.4, stance: 1.45, headZ: 0, butt: 0, shY: 0.03 });
  const T = 0.05 * u, flat = [1, 1, 0.62];
  const dough = mat('cookie', o.dough || '#b06a2a', { scale: 40, bump: 1.3, wear: 0.2, rough: 0.85 });
  const hc = [0, H - 0.185 * u, 0], hr = 0.185 * u, f_ = hr / (0.165 * u);
  const sc = new Sculpt(), k = 0.035 * u;
  sc.ell(hc, [hr * 1.05, hr, T * 1.05], { bone: 'head', k });
  sc.cap([0, B.y(0.15), 0], [0, B.y(0.8), 0], 0.165 * u, 0.16 * u, { flat: [1, 1, 0.33], bone: 'spine', k });
  sc.ell([0, B.y(0.85), 0], [0.165 * u, 0.09 * u, T], { bone: 'chest', k });
  sc.ell([0, B.y(0.1), 0], [0.175 * u, 0.1 * u, T], { bone: 'hips', k });
  sc.cap([0, B.y(0.9), 0], [0, hc[1] - hr * 0.5, 0], 0.1 * u, 0.1 * u, { flat: [1, 1, 0.5], bone: 'neck', k });
  const ends = {};
  B.both((s, q) => {
    const a = Mo.at('upperArm' + s), e = Mo.at('foreArm' + s), w = Mo.at('hand' + s), tip = B.handP(s, 0.3, 0, 0);
    sc.cap(a, e, 0.08 * u, 0.08 * u, { flat: [1, 1, 0.58], bone: 'upperArm' + s, k }); sc.cap(e, tip, 0.08 * u, 0.082 * u, { flat: [1, 1, 0.58], bone: 'foreArm' + s, k });
    const l0 = Mo.at('thigh' + s), l1 = Mo.at('shin' + s), l2 = Mo.at('foot' + s), f = [l2[0] + q * 0.005 * u, 0.09 * u, 0];
    sc.cap(l0, l1, 0.09 * u, 0.09 * u, { flat: [1, 1, 0.55], bone: 'thigh' + s, k }); sc.cap(l1, f, 0.09 * u, 0.092 * u, { flat: [1, 1, 0.55], bone: 'shin' + s, k });
    ends[s] = { tip, f, e, l1 };
  });
  const surf = (x, y, off = 0) => [x, y, sc.cast([x, y, 0], [0, 0, 1], 0.2 * u) + off];
  sculptMesh(Mo, sc, { cell: 0.014 * u, tris: 2600, mat: dough, soft: 0.04 * u, smooth: 3, ao: 0.5, uv: p => [p[0], p[1]],
    paint: (p, n, b) => shade(b, lerp(0.62, 1.05, ss(0.3, 0.95, Math.abs(n[2]))) * (1 + fbm(p[0] * 60, p[1] * 60, p[2] * 60) * 0.2)) });

  const icing = mat('gloss', '#f4f0ea', { rough: 0.45, bump: 0.3 }), ir = 0.011 * u;
  const pipe = (pts, w, r = ir, m = icing, nv = 12) => { Mo.use(m, w); Mo.tube(t => { const [x, y] = spline(pts, t); return surf(x, y, r * 0.3); }, t => r * (0.6 + 0.4 * ss(0, 0.1, t) * ss(1, 0.9, t)), { nu: 6, nv, w: typeof w === 'function' ? (t, a, p) => w(p, t) : undefined }); };
  // zigzag cuffs
  B.both((s, q) => {
    const zig = (c0, d, half, w) => { const n = [-d[1], d[0]], pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1, z = Math.sin(i / 8 * TAU * 2) * 0.012 * u; pts.push([c0[0] + n[0] * t * half + d[0] * z, c0[1] + n[1] * t * half + d[1] * z]); } pipe(pts, w, ir * 0.9, icing, 16); };
    const { tip, e, f, l1 } = ends[s];
    zig(mix(e, tip, 0.75), norm(sub(tip, e)), 0.062 * u, Mo.w('foreArm' + s));
    zig(mix(l1, f, 0.8), norm(sub(f, l1)), 0.07 * u, Mo.w('shin' + s));
  });
  // gumdrop buttons
  const gum = mat('gloss', o.gum || '#7a3aa0', { rough: 0.35, sss: 0.6, bump: 0.6, scale: 80 });
  for (const y of o.buttons ?? [0.75, 0.2]) { const p = surf(0, B.y(y)); Mo.use(gum, B.torsoW(p)); Mo.ball(p, [0.034 * u, 0.034 * u, 0.03 * u], { nu: 12, nv: 8 }); }

  // face
  const info = Mo.info.face = { S: hr, eyes: [], k: { jaw: 0, mouth: 1.1, brow: 1.2, big: 0.3 } };
  const v_ = u * f_, er = 0.032 * v_, ey = hc[1] + 0.02 * v_, ex = 0.062 * v_;
  for (const [s, q] of [['L', 1], ['R', -1]]) {
    const p = surf(q * ex, ey, -er * 0.25);
    K.addEye(Mo, info, { c: p, r: er, dir: [0, 0, 1], side: s, skin: dough, iris: '#3a2010', iris2: '#6a4020', au: 1.1, al: 1.0, squash: [1, 1, 0.6], lashK: 0.2, lashes: o.lashes ? 0.8 : 0, nl: 3 });
    const bi = surf(q * 0.03 * v_, ey + 0.055 * v_), bo = surf(q * 0.1 * v_, ey + 0.05 * v_);
    const bI = Mo.bone('browI' + s, 'head', bi), bO = Mo.bone('browO' + s, 'head', bo);
    pipe([[q * 0.025 * v_, ey + 0.05 * v_], [q * 0.062 * v_, ey + 0.068 * v_], [q * 0.1 * v_, ey + 0.05 * v_]], (pp, t) => wmix([bI, 1], [bO, 1], t), ir * 1.25, icing, 8);
    if (o.cheeks) { Mo.use(mat('gloss', '#e86a80', { rough: 0.5 }), 'head'); Mo.ball(surf(q * 0.1 * v_, hc[1] - 0.035 * v_), [0.022 * u, 0.018 * u, 0.006 * u], { nu: 10, nv: 6 }); }
  }
  // mouth: an icing ring around a dark opening. The lower half slides down on the jaw.
  const my = hc[1] - 0.072 * v_, mw = 0.06 * v_, mh = 0.012 * v_, mc = surf(0, my);
  const jb = Mo.bone('jaw', 'head', mc), mL = Mo.bone('mouthL', 'head', surf(mw, my)), mR = Mo.bone('mouthR', 'head', surf(-mw, my)), lU = Mo.bone('lipU', 'head', surf(0, my + mh)), lD = Mo.bone('lipD', 'jaw', surf(0, my - mh));
  info.jaw = mc; info.mouth = { c: mc, w: mw * 0.8, open: 0.3 };
  const ring = (a, g = 1) => { const x = Math.cos(a) * mw * g, y = Math.sin(a) * mh * g + 0.012 * u * (x / mw) ** 2; return [x, my + y]; };
  const mw8 = a => { const x = Math.cos(a), y = Math.sin(a); let w = y < 0 ? wmix([Mo.b('head'), 1], [jb, 1], ss(0.1, -0.5, y)) : [Mo.b('head'), 1]; w = wmix(w, [y < 0 ? lD : lU, 1], ss(0.6, 1, Math.abs(y)) * 0.6); return wmix(w, [x > 0 ? mL : mR, 1], ss(0.5, 1, Math.abs(x)) * 0.8); };
  const N = 24;
  Mo.use(mat('mouth', '#3a1410', { rough: 0.6 }));
  Mo.grid(N, 2, (uu, v) => { const a = uu * TAU, [x, y] = ring(a, v); return { p: [x, y, mc[2] + 0.002 * u + (1 - v) * 0.001 * u], w: v ? mw8(a) : wmix(Mo.w('head'), [jb, 1], 0.5), ao: 0.6 }; }, { wrap: true, flip: true });
  Mo.use(mat('gloss', o.lips || '#d8405a', { rough: 0.4 }));
  Mo.tube(t => { const [x, y] = ring(t * TAU); return [x, y, mc[2] + 0.003 * u]; }, ir * 0.95, { nu: 6, nv: N, w: t => mw8(t * TAU) });
  const drop = 0.045 * u;
  const extra = [(rig, S, P, fig) => { S.p[jb].y -= drop * (fig.face?.jawNow || 0); }];
  const A = K.fakeHead(Mo, hc, hr, [1.05, 1.0, 0.42]);
  const C = { M: Mo, B, A, D: { info: {} } };
  o.dress?.({ Mo, B, A, u, T, surf, pipe, icing, ir, hc, hr, dough });
  C.D.info = { style: { stance: 'cookie', gait: 'bouncy', armOut: 0.5, fight: 'kungfu', special: 'fury', gesture: 1.4, stride: 1.1, ...(o.style || {}) }, eye: [0.01, 0.5, 0, 0], heldK: 0.3, rest: o.rest || { sm: 0.3, jaw: 0.15, bi: 0.3 }, faceC: [0, hc[1], T], faceSize: hr * 1.2, girth: 0.17 * u, depth: T, backD: T, extra, fidgets: ['_look', '_shift', 'fist_pump'] };
  finishBiped(C);
  return Mo;
}

export function gingy(c) {
  return cookie(c, {
    dress({ Mo, B, A, u, T, surf, pipe, hc, hr }) {
      if (c.is('graduate')) W.hat(A, 'mortar', { col: '#22222a', tassel: '#e0b040', b: 0.85, s: 0.62, sz: 0.8, tz: 0.1 });
      if (c.is('groom')) {
        W.hat(A, 'top', { col: '#22222a', band: '#e8e8e8', b: 0.85, s: 0.6, sz: 0.8, h: 1.2 });
        const p = surf(0, B.y(1.0), 0.008 * u); W.bow(B, p, '#22222a', 1.6, { tails: false, w: Mo.w('chest') });
        for (const q of [1, -1]) pipe([[q * 0.11 * u, B.y(0.95)], [q * 0.08 * u, B.y(0.5)], [q * 0.07 * u, B.y(0.0)]], Mo.w('spine'), 0.009 * u, mat('gloss', '#2a2a30', { rough: 0.4 }));
      }
    },
  });
}
export function gingerbread(c) {
  if (c.is('kid')) {
    const v = c.v % 4;
    return cookie(c, { dough: K.pick(['#b06a2a', '#a06028', '#b8743a', '#a86a34'], v), gum: K.pick(['#3a8a50', '#c03030', '#3a60b0', '#d0a020'], v), lips: K.pick(['#d8405a', '#f0f0f0', '#e86a90', '#c83a3a'], v), lashes: v % 2 === 1, cheeks: v % 2 === 1,
      dress({ Mo, B, A, u, surf, pipe, hc, hr }) {
        if (v === 0) W.glasses(A2(A, Mo), { col: '#2a2a2a', r: 1.6, th: 3, fwd: 0.8 });
        if (v === 1) for (const q of [1, -1]) W.bow(B, [q * hr * 0.8, hc[1] + hr * 0.7, 0.03 * u], '#e85a90', 1.3, { w: Mo.w('head'), tails: false });
        if (v === 2) W.bow(B, surf(0, B.y(1.0), 0.008 * u), '#3a60b0', 1.5, { tails: false, w: Mo.w('chest') });
        if (v === 3) W.hat(A, 'cap', { col: '#c04040', b: 0.8, s: 0.75, sz: 0.7, pom: '#f0f0f0' });
      } });
  }
  return cookie(c, { dough: '#b8743a', lips: '#d83050', lashes: 1, cheeks: 1, buttons: [], style: {},
    dress({ Mo, B, A, u, T, surf, pipe, hc, hr, ir }) {
      const white = M.satin('#f4f0ec', { scale: 60, rough: 0.5 });
      // icing dress
      Mo.use(white);
      const y0 = B.y(0.95), y1 = B.y(-0.5);
      Mo.grid(Mo.seg(24, 12), 8, (uu, v) => { const a = uu * TAU, y = lerp(y1, y0, v), w = lerp(0.27, 0.175, v ** 0.8) * u, d = lerp(0.12, 0.066, v) * u;
        const p = [Math.sin(a) * w, y + (v < 0.05 ? 0.008 * u * Math.sin(a * 12) : 0), Math.cos(a) * d]; return { p, w: B.torsoW([p[0] * 0.5, Math.max(y, B.y(0.1)), p[2]], Math.max(0.15, B.u(y))), c: shade(white.c, 0.9 + 0.1 * Math.sin(a * 12)) }; }, { wrap: true });
      // veil
      Mo.use(M.linen('#f6f4f2', { scale: 60, wear: 0 }), 'head');
      for (const side of [0, 1]) Mo.grid(14, 8, (uu, v) => { const a = lerp(1.75, TAU - 1.75, uu), r = hr * (1.08 + v * 0.4); return { p: [Math.sin(a) * r, lerp(hc[1] + hr * 0.75, B.y(0.3), v), -0.04 * u + Math.cos(a) * r * 0.4 - 0.06 * u * v - side * 0.002 * u], c: shade(Mo.curC, side ? 0.8 : 1) }; }, { flip: !side });
      Mo.grid(16, 5, (uu, v) => { const a = uu * TAU, b = lerp(0.6, PI / 2, v); return [Math.sin(a) * Math.cos(b) * hr * 1.14, hc[1] + Math.sin(b) * hr * 1.08, Math.cos(a) * Math.cos(b) * hr * 0.5]; }, { wrap: true });
      for (let i = -2; i <= 2; i++) K.flower(Mo, [i * 0.04 * u, hc[1] + hr * 0.62 - Math.abs(i) * 0.006 * u, T * 0.95], [i * 0.3, 0.4, 1], 0.025 * u, i % 2 ? '#f0a0b8' : '#ffffff', Mo.w('head'));
      // red icing hair
      for (const q of [1, -1]) pipe([[q * 0.12 * u, hc[1] + 0.1 * u], [q * 0.155 * u, hc[1] + 0.05 * u], [q * 0.165 * u, hc[1] - 0.03 * u]], Mo.w('head'), ir * 1.5, mat('gloss', '#c03a30', { rough: 0.4 }));
    } });
}
function A2(A, Mo) { A.eyes = Mo.info.face.eyes.map(e => ({ c: A.L(e.c), r: e.r / A.S, F: [e.axis, e.up, e.fwd], k: e.k })); return A; }

// ------------------------------------------------------------------ Pinocchio
// A scene that brings its own carrier prop replaces the pouch.
function hidePouch(rig, S, P, fig) { const pr = fig.lastCtx?.g?.props?.get('carrier'); if (pr && /carrier/.test(pr.kind || '')) S.scale(S.i('pouch'), 0.001); }
export function pinocchio(c) {
  const wood = mat('wood', '#b88248', { scale: 3, rough: 0.55, bump: 0.3, wear: 0.3, vary: 0.15 }), dark = mat('wood', '#5a3418', { scale: 8, rough: 0.5 });
  const glove = M.cloth('#ece8e0', { scale: 30, wear: 0.1 });
  return {
    skinMat: wood,
    head: at => K.humanHead({ skinMat: wood, blush: '#c85a48', blushK: 0.45, socketCol: '#6a4020', socketK: 0.5, ex: 0.36, ey: 0.08, er: 0.2, esink: 0.5, ckw: 0.5, cky: -0.15, my: -0.55, mw: 0.3, chy: -0.85, jw: 0.5, nl: 0, ny: -0.2, ear: 0,
      iris: '#3a6a9a', iris2: '#a0c0d8', au: 0.75, al: 0.6, aw: 1.1, tilt: 0, lashK: 0.9, lipU: 0.02, lipD: 0.02, full: 0.005, lipCol: '#3a2010', lipK: 1, smile: 0.0,
      sculpt: () => { const s = new Sculpt(); s.sup([0, 0.0, 0], [0.8, 0.95, 0.8], 2.8, { k: 0.2 }); s.ell([0, -0.35, 0.15], [0.72, 0.55, 0.68], { k: 0.3 }); s.both([0.36, 0.08, 0.85], [0.25, 0.25, 0.16], { k: 0.06, sub: true }); s.cap([0, -0.6, -0.05], [0, -1.8, -0.05], 0.3, 0.3, { k: 0.1 }); return s; },
      paint: (p, n, k) => (p[1] > 0.5 || (p[2] < 0.2 && p[1] > -0.5) ? col('#5a3418') : k),
      eye: { crease: 0, pu: 2, qu: 0.6, pd: 2, qd: 0.6, peak: 0, padD: 1.0 },
      mouth: { teeth: false, taper: 6, bow: 0, depth: 0.4, hgt: 0.2, open: 0.35, inner: '#2a1408', tongue: '#6a3020', up: 0.1 },
      jaw: [0, -0.4, 0.0], under: -1.0, neckCut: [-1.2, -0.05, 0.3], head: { nose: [0, -0.2, 0.75], noseK: 0, noseR: 0.01, cheekR: 0.01 } }, at),
    faceK: { mouth: 0.5, brow: 1.3 },
    brows: { col: '#3a2010', th: 0.25, y: 1.5, arch: 0.3 },
    build: { heads: 3.4, leg: 0.36, sh: 0.12, hipW: 0.065, chestW: 0.1, chestD: 0.08, waistW: 0.095, waistD: 0.078, pelW: 0.1, pelD: 0.08, neck: 0.04, neckLen: 0.02, arm: 1.05, armR: 0.028, foreR: 0.026, wristR: 0.024, legR: 0.034, kneeR: 0.03, calfR: 0.03, ankR: 0.027, hand: 1.5, thick: 1.5, handW: 1.2, foot: 1.4, footW: 1.2, ank: 0.06, butt: 0, delt: 1, delFlat: 0 },
    handMat: glove,
    hair: { style: 'bowl', col: '#5a3418', mat: dark, low: -0.5, front: 0.55 },
    hat: { k: 'custom', m: M.wool('#b88a24', { scale: 20 }), b: 0.75, tx: -0.1, fn: X => { X.lathe([[0.95, 0], [0.8, 0.35], [0.45, 0.75], [0.12, 1.1], [0, 1.15]], { smooth: true, nv: 10, warp: q => [q[0] + q[1] * q[1] * 0.08, q[1], q[2] - q[1] * q[1] * 0.12] }); X.brim(1.9, -0.12, { curve: 0.05 }); X.use(M.cloth('#7a2a20')); X.lathe([[0.97, 0.03], [0.9, 0.22]]); W.feather(X, [X.R * 0.8, 0.15, -0.1], norm([0.4, 0.8, -0.5]), 1.2, '#b83a2a', { w: 0.14, bend: [0, -0.2, -0.3] }); } },
    style: { stance: 'puppet', gait: 'stiff', lift: 1.5, bob: 1.4, fight: 'kungfu', special: 'fury', gesture: 1.3 },
    info: { noseGrows: 6, heldK: 0.7, ...(c.is('carrier') ? { extra: [hidePouch] } : {}), eye: [0.55, 0.5, 0, 1], rest: { bi: 0.4, lid: -0.2 }, fidgets: ['_look', '_shift', 'shrug'] },
    pre({ A, M: Mo }) {
      Mo.use(wood, 'nose'); const b = A.W([0, -0.2, 0.72]);
      Mo.tube([b, add(b, [0, 0, 0.95 * A.S])], t => lerp(0.14, 0.1, t) * A.S, { nu: 10, nv: 4, round1: 1, c: t => shade(wood.c, 1 - t * 0.25) });
      // carved fringe
      Mo.use(dark, 'head'); const S = K.skull(A);
      for (let i = -5; i <= 5; i++) { const a = i * 0.16; K.lock(A, [S.at(a, 0.95, 0.05), S.at(a, 0.7, 0.14), S.at(a * 1.05, 0.5 + (i % 2) * 0.04, 0.1)], { w: 0.11, th: 0.08, hold: 0.7, n: 4 }); }
    },
    dress: wear((k, C) => {
      const { B, H, M: Mo } = k, blue = M.cloth('#2e4a8a', { scale: 24 }), shirt = M.linen('#e4dcc8', { scale: 24 });
      k.top(shirt, { sleeve: 0.7, sl: { loose: 0.3 }, u0: 0.1 });
      k.pants(blue, { len: 0.75, baggy: 0.25, u1: 0.3 });
      for (const q of [1, -1]) { W.strip(B, blue, q * 0.45, { u0: 0.25, u1: 1.12, w: 0.1, off: 0.01 * H }); W.strip(B, blue, q * (PI - 0.45), { u0: 0.25, u1: 1.12, w: 0.1, off: 0.01 * H }); }
      W.buttons(B, '#d8b040', { n: 1, u0: 0.32, as: [0.45, -0.45], r: 0.014, off: 0.014 });
      W.bow(B, k.at(1.02, 0, 0.015), '#b02a2a', 1.4, { tails: false });
      k.band('arm', glove, 2.0, { off: 0.012, w: 0.15 });
      k.shoes(M.leather('#4a2c1c'), { w: 0.45, h: 1.1 });
      B.both(s => { // joints
        Mo.use(wood, 'foreArm' + s); Mo.ball(B.armC(s, 1), B.armR(1) * 1.25, { nu: 10, nv: 8 });
        Mo.use(wood, 'shin' + s); Mo.ball(B.legC(s, 1), B.legR(1) * 1.25, { nu: 10, nv: 8 });
        B.limb('leg', s, glove, { t0: 1.75, t1: 2.05, off: 0.004 * H, nv: 2 });
      });
      if (c.is('strings')) {
        const str = M.linen('#e8e4d8', { wear: 0 });
        const tie = (p, w) => { Mo.use(str, w); Mo.tube([p, [p[0] * 0.8, H * 2.6, p[2] * 0.5]], 0.0025 * H, { nu: 3, nv: 1 }); };
        B.both(s => { tie(Mo.at('hand' + s), Mo.w('hand' + s)); tie(B.leg(s, 1, 0), Mo.w('shin' + s)); tie(B.arm(s, 0, PI / 2), Mo.w('upperArm' + s)); });
        tie(C.A.W([0, 1, 0]), Mo.w('head'));
      }
      if (c.is('carrier')) {
        const pk = M.dots('#d88aa0', '#f0c0cc', { scale: 30 }), st = M.cloth('#b06a84', { scale: 24 });
        const p = k.at(0.5, 0, 0.07);
        Mo.bone('pouch', 'chest', p); Mo.use(pk, 'pouch'); Mo.ball(p, [0.11 * H, 0.12 * H, 0.07 * H], { v0: -1, v1: 0.6 });
        Mo.ball(p, [0.1 * H, 0.11 * H, 0.062 * H], { v0: -1, v1: 0.6, flip: true, c: shade(pk.c, 0.6) });
        for (const q of [1, -1]) k.line(st, [[0.7, q * 0.5], [1.0, q * 0.7], [1.12, q * 1.6], [1.0, q * 2.5], [0.5, q * 2.9]], 0.01, 0.015);
        k.belt(st, { u: 0.3, off: 0.018, w: 0.08 });
      }
    }),
    sockets: c.is('carrier') ? C => ({ carry: ['chest', C.B.torso(0.45, 0, 0.08 * C.H)] }) : undefined,
  };
}

// ------------------------------------------------------------------ Cyclops
function cyclopsHead(at, skin, kid) {
  const er = kid ? 0.3 : 0.27, ey = kid ? 0.12 : 0.18;
  return K.humanHead({ skinMat: skin, one: 1, ex: 0, ey, er, esink: 0.55, eout: 0, nl: 0, ny: -0.2, my: kid ? -0.5 : -0.5, mw: kid ? 0.26 : 0.36, chy: -0.82, jw: 0.55, ckw: 0.5, cky: -0.2, ear: kid ? 0.9 : 1.1, earY: -0.1,
    blush: '#b06050', blushK: kid ? 0.3 : 0.15, socketCol: '#5a3a2a', socketK: 0.4, iris: kid ? '#4a6a3a' : '#5a4020', iris2: '#c0a060', au: kid ? 0.62 : 0.52, al: kid ? 0.45 : 0.4, aw: 1.15, tilt: 0, lashes: kid ? 0.5 : 0,
    lipU: 0.05, lipD: kid ? 0.06 : 0.09, full: 0.04, lipCol: '#8a5048', lipK: 0.6, smile: kid ? 0.04 : -0.03, stubble: kid ? null : '#3a2a22', stubbleK: 0.4,
    sculpt: () => {
      const s = new Sculpt();
      if (kid) { s.ell([0, 0.15, -0.08], [0.8, 0.85, 0.85], { k: 0.2 }); s.ell([0, -0.35, 0.12], [0.72, 0.6, 0.7], { k: 0.3 }); s.both([0.42, -0.35, 0.45], [0.28, 0.26, 0.28], { k: 0.25 }); s.ell([0, -0.5, 0.58], [0.34, 0.22, 0.28], { k: 0.2 }); s.ell([0, -0.78, 0.52], [0.25, 0.16, 0.2], { k: 0.2 }); s.cap([0, -0.5, -0.1], [0, -1.8, -0.12], 0.4, 0.42, { k: 0.2 }); s.ell([0, ey, 0.95], [0.38, 0.32, 0.2], { k: 0.12, sub: true }); s.ell([0, -0.27, 0.86], [0.1, 0.07, 0.08], { k: 0.08 }); return s; }
      s.ell([0, 0.22, -0.1], [0.76, 0.8, 0.85], { k: 0.2 });
      s.ell([0, -0.15, 0.1], [0.72, 0.7, 0.74], { k: 0.3 });
      s.ell([0, -0.5, 0.12], [0.74, 0.48, 0.72], { k: 0.3 });
      s.both([0.48, -0.55, 0.15], [0.28, 0.3, 0.36], { k: 0.25 });
      s.both([0.45, -0.15, 0.55], [0.22, 0.18, 0.2], { k: 0.2 });
      s.ell([0, -0.47, 0.58], [0.44, 0.26, 0.32], { k: 0.2 });
      s.ell([0, -0.82, 0.62], [0.34, 0.2, 0.24], { k: 0.18 });
      s.cap([0, -0.7, -0.12], [0, -1.8, -0.2], 0.6, 0.66, { k: 0.2 });
      s.bothCap([0.0, ey + 0.34, 0.8], [0.45, ey + 0.3, 0.62], 0.12, 0.1, { k: 0.12 });
      s.ell([0, ey, 0.95], [0.38, 0.3, 0.2], { k: 0.1, sub: true });
      s.ell([0, -0.22, 0.9], [0.15, 0.09, 0.12], { k: 0.08 });
      return s;
    },
    eye: { peak: 0, padD: 1.0, padA: 1.35 },
    mouth: kid ? { depth: 0.4, hgt: 0.16, nTeeth: 6, teethH: 0.06, up: 0.1 } : { depth: 0.5, hgt: 0.2, nTeeth: 7, teethH: 0.09, up: 0.1, dn: 0.3, toothCol: '#d8c898', fangs: 0.8 },
    jaw: [0, -0.15, 0.0], under: -0.98, center: [0, -0.05, 0.1], neckCut: [-1.2, -0.14, kid ? 0.4 : 0.62], head: { browK: 0.7 } }, at);
}
function uniBrow(A, c, th = 0.07) {
  const e = A.eyes[0], Mo = A.M; Mo.use(M.hair(c, { scale: 20 }), 'browIL');
  Mo.tube(t => { const x = lerp(-1.5, 1.5, t) * e.r, y = e.c[1] + e.r * (1.35 + 0.25 * Math.cos(x / e.r)); return A.W(add(A.front(x, y, 0), [0, 0, 0.02])); }, t => { const q = th * A.S * (1 - 0.6 * Math.abs(t * 2 - 1) ** 2); return [q, q * 0.7]; }, { nu: 6, nv: 12, up: [0, 0, 1] });
}
export function cyclops(c) {
  const skin = M.skin('#9c7054', { scale: 7, bump: 0.35, rough: 0.6 }), stage = c.is('stage');
  return {
    skinMat: skin, head: at => cyclopsHead(at, skin, false),
    build: { heads: 4.4, leg: 0.4, sh: 0.19, hipW: 0.09, chestW: 0.18, chestD: 0.13, waistW: 0.18, waistD: 0.14, pelW: 0.16, pelD: 0.12, belly: 0.05, bellyY: 0.35, pec: 0.015,
      neck: 0.072, neckLen: -0.02, arm: 1.15, armR: 0.058, foreR: 0.052, wristR: 0.038, legR: 0.08, kneeR: 0.055, calfR: 0.055, ankR: 0.04, hand: 1.35, thick: 1.5, handW: 1.1, foot: 1.1, footW: 1.2, trap: 1, hunch: 0.03, headZ: 0.03 },
    pre({ A }) { uniBrow(A, '#2e2018', 0.09); },
    hat: stage ? { k: 'helmet', style: 'cone', nasal: false, horns: '#d8ccb0', col: '#8a8c90', b: 0.62, s: 1.02 } : null,
    style: { stance: 'brute', gait: 'heavy', fight: 'brute', special: 'haymaker', stride: 1.1 },
    info: { rest: { bi: -0.2, sm: -0.2 }, eye: [0.55, 0.45, 0, 1], heldK: 1.4, fidgets: ['_look', 'scratch', '_stretch', 'fist_pump'] },
    dress: wear(k => {
      const { B, H, M: Mo } = k, tun = M.wool('#5a4636', { scale: 6, wear: 0.7 });
      k.tunic(tun, { neck: 'v', depth: 0.3, sleeve: 1.5, sl: { loose: 0.15, cut: a => 0.08 * Math.sin(a * 5) }, loose: 0.008, folds: 1.6, sk: { hem: 0.3, flare: 0.04, rag: 0.02, off: 0.012 } });
      k.pants(M.wool('#3e342c', { scale: 6, wear: 0.6 }), { len: 1.8, baggy: 0.12 });
      k.belt(M.leather('#3a2618'), { u: 0.18, w: 0.09, off: 0.024, tilt: 0.05, buckle: '#7a7a80' });
      k.boots(M.leather('#3a2a20', { wear: 0.8 }), { t0: 1.4, w: 0.46, off: 0.012 });
      k.band('arm', M.leather('#4a3020'), 1.8, { off: 0.008, w: 0.25 });
      if (stage) {
        const st = M.metal('#7c7e84', { wear: 0.7 });
        W.breastplate(B, st, { trim: '#a88a40', off: 0.022 });
        W.pauldrons(B, st, { size: 1.0, layers: 3, spike: 1, trim: '#a88a40' });
        k.cape(M.wool('#7a1e22', { scale: 6 }), { hem: 0.15, wide: 0.18, clasp: '#a88a40', hemY: s => 0.03 * Math.abs(Math.sin(s * 9)) });
      }
    }),
  };
}
export function cyclopskid(c) {
  const skin = M.skin('#b8866a', { scale: 16, bump: 0.2 });
  return {
    fem: 1, skinMat: skin, head: at => cyclopsHead(at, skin, true),
    build: K.build('kid', { heads: 4.2, chestW: 0.1, chestD: 0.075, waistW: 0.1, waistD: 0.08, pelW: 0.105, pelD: 0.08, sh: 0.115, armR: 0.034, foreR: 0.03, wristR: 0.022, neck: 0.04 }),
    pre({ A }) { uniBrow(A, '#3a2618', 0.05); },
    hair: { style: 'long', col: '#3e2a1c', len: 1.8, a0: 1.15, front: 0.62, fr: { n: 6, low: 0.55, sweep: 0.2, center: true } },
    style: { gait: 'bouncy', fight: 'sloppy', special: 'fury' },
    info: { rest: { sm: 0.5 }, eye: [0.6, 0.55, 0, 1], heldK: 0.8 },
    dress: wear(k => {
      const d = M.wool('#6a3a3a', { scale: 14, wear: 0.4 }), tr = M.braid('#a88a60');
      k.gown(d, { neck: 'crew', depth: 0.1, sleeve: 1.6, sl: { loose: 0.15, cuff: tr, cuffL: 0.1 }, trim: tr, folds: 1, sk: { hem: 0.14, flare: 0.08, hideLegs: false } });
      k.belt(M.leather('#4a3020'), { u: 0.3, off: 0.016, w: 0.06, buckle: false });
      k.boots('#3a2a1e', { t0: 1.5 });
    }),
  };
}

// ------------------------------------------------------------------ evil trees
export function tree(c) {
  const who = c.costume, r = rng(who === 'ed' ? 11 : who === 'steve' ? 23 : 31 + c.v * 7);
  const steve = who === 'steve', ed = who === 'ed';
  const bark = mat('bark', ed ? '#7a6c5a' : steve ? '#70665a' : K.pick(['#76685a', '#6a6054', '#80725e'], c.v), { scale: 1.2, bump: 1.8, wear: 0.4, vary: 0.6 });
  const moss = col('#4e5a2a'), g = steve ? 0.85 : ed ? 1.1 : 0.95 + (c.v % 3) * 0.08;
  const H = c.H;
  // The face sits at 0.6 of the height; the trunk carries on above it.
  const top = 0.74;
  const D = {
    skinMat: bark, noEars: true, brows: false, neck: false,
    build: { H: H * top, heads: 3.0, leg: 0.26, sh: 0.14 * g, hipW: 0.09, chestW: 0.17 * g, chestD: 0.16 * g, waistW: 0.17 * g, waistD: 0.16 * g, pelW: 0.19 * g, pelD: 0.18 * g, neck: 0.15 * g, neckLen: -0.06, crown: 1.0, headZ: 0, butt: 0, trap: 1,
      profile: [[-0.2, 0.1, 0.1, 0.1], [-0.1, 0.18, 0.17, 0.17], [0.1, 0.19, 0.18, 0.18], [0.5, 0.17, 0.165, 0.165], [0.9, 0.16, 0.158, 0.158], [1.16, 0.15, 0.15, 0.15]].map(([u, a, b, d]) => [u, a * g, b * g, d * g]),
      arm: 1.6, armR: 0.065, foreR: 0.048, wristR: 0.032, legR: 0.1, kneeR: 0.085, calfR: 0.085, ankR: 0.095, hand: 2.2, foot: 1.6, ank: 0.08, aPose: 0.5, stance: 1.5, sq: 2.0, shY: 0.0,
      shape: (u, a) => (0.012 * Math.sin(a * 7 + u * 2) + 0.01 * noise(a * 2, u * 3, 1)) * ss(1.1, 0.7, u) },
    paint: (u, a, p) => mix(bark.c, moss, ss(0.1, 0.5, fbm(p[0] * 1.5, p[1] * 1.5, p[2] * 1.5)) * 0.6),
    head: at => {
      const S = at.S;
      return K.humanHead({ skinMat: bark, blushK: 0, socketCol: '#1e1810', socketK: 0.8, ex: 0.37, ey: 0.15, er: 0.19, esink: 0.62, ckw: 0.5, cky: -0.15, my: -0.5, mw: 0.45, chy: -0.9, jw: 0.6, ear: 0,
        ny: -0.15, nw: 0.12, np: steve ? 0.25 : 0.16, ntip: steve ? 0.14 : 0.18, ntw: 1.1, nbridge: 0.12, nz: 0.72, nhook: steve ? 0.1 : 0.03,
        iris: '#6a5a28', iris2: '#a89850', au: 0.5, al: 0.36, tilt: 0.15, lashK: 0.6, lidCol: '#3a3024', lidK: 0.6,
        lipU: 0.07, lipD: 0.1, full: 0.05, lipCol: '#3e3428', lipK: 0.6, smile: -0.08,
        sculpt: P => { const s = new Sculpt();
          s.cap([0, -1.6, 0], [0, 1.4, -0.05], 0.95 * g, 0.85 * g, { k: 0.2 });
          s.bothCap([0.1, 0.42, 0.86 * g], [0.6, 0.58, 0.62 * g], 0.13, 0.12, { k: 0.15 });
          s.both([0.5, -0.15, 0.62 * g], [0.25, 0.2, 0.22], { k: 0.15 });
          s.ell([0, -0.85, 0.7 * g], [0.45, 0.25, 0.3], { k: 0.15 });
          s.both([0.37, 0.15, 0.95 * g], [0.27, 0.21, 0.2], { k: 0.1, sub: true });
          
          P.nz = 0.8 * g; K.nose(s, P); return s; },
        paint: (p, n, k) => mix(shade(k, 0.8 + 0.3 * Math.sin(Math.atan2(p[0], p[2]) * 14 + p[1])), moss, ss(0.15, 0.5, fbm(p[0] * 2, p[1] * 2, p[2] * 2)) * 0.5),
        mouth: { depth: 0.6, hgt: 0.25, nTeeth: 6, teethH: 0.12, toothCol: '#8a7a5a', sharp: 1, inner: '#140e08', tongue: '#2a1e14', open: 0.4, up: 0.12 },
        jaw: [0, -0.2, 0.1], under: -1.1, center: [0, -0.1, 0.1], neckCut: [-1.3, 0, 0.95 * g], bMin: -1.2, head: { cheek: [0.5, -0.15, 0.8], cheekR: 0.3, browR: 1.6, thin: () => 0 } }, at);
    },
    hands: (C, s) => {
      const { B, M: Mo } = C, l = B.hl;
      Mo.use(bark, 'hand' + s); Mo.ball(B.handP(s, 0.15, 0, 0), B.armR(2) * 1.3, { nu: 8, nv: 6 });
      for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.25, b = i === 0 ? 'thumb' + s : i === 1 ? 'index' + s : 'fingers' + s, L = 0.9 + r() * 0.5;
        const pts = [B.handP(s, 0.1, 0, z * 0.3), B.handP(s, L * 0.5, (r() - 0.5) * 0.2, z), B.handP(s, L, -0.15 + (r() - 0.5) * 0.3, z * 1.8)];
        Mo.use(bark, b); Mo.tube(pts, t => l * 0.07 * (1 - t * 0.85), { nu: 6, nv: 5, w: t => wmix(Mo.w('hand' + s), Mo.w(b), ss(0.1, 0.5, t)) });
        Mo.tube([pts[1], add(mix(pts[1], pts[2], 0.8), [0, l * 0.3, z * l])], t => l * 0.035 * (1 - t * 0.9), { nu: 4, nv: 2 }); }
    },
    feet: C => {
      const { B, M: Mo } = C;
      B.both((s, q) => { const A = Mo.at('foot' + s); Mo.use(bark, 'foot' + s);
        Mo.ball([A[0], A[1] * 0.7, A[2]], [B.legR(2) * 1.15, A[1] * 0.9, B.legR(2) * 1.15], { nu: 10, nv: 6 });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3 + (q < 0 ? 0.4 : 0), L = B.fl * (0.8 + r() * 0.5), d = [Math.sin(a), 0, Math.cos(a)];
          if (d[0] * q < -0.5) continue;
          Mo.tube([[A[0], A[1], A[2]], [A[0] + d[0] * L * 0.5, A[1] * 0.5, A[2] + d[2] * L * 0.5], [A[0] + d[0] * L, 0.02, A[2] + d[2] * L]], t => B.legR(2) * 0.55 * (1 - t * 0.85), { nu: 7, nv: 5 }); } });
    },
    style: { stance: 'brute', gait: 'heavy', stride: 0.9, armOut: 0.35, fight: 'brute', special: 'haymaker', sway: 2, roll: 2, gesture: 0.7, arms: 0.6 },
    info: { height: H, extent: H * 1.05, rest: steve ? { bi: -0.2, lid: 0.3, smL: 0.3 } : { bi: -0.6, bo: 0.3, sm: -0.4 }, eye: [0.75, 0.55, 0, 1], heldK: 2, breath: 0.6, fidgets: ['_look', '_stretch'] },
    dress: wear((k, C) => {
      const { B, A, M: Mo } = k;
      const branch = (p, d, L, R, depth, w) => {
        const bend = [(r() - 0.5) * 0.6, 0.2 + r() * 0.3, (r() - 0.5) * 0.6];
        const p1 = madd(p, d, L * 0.5), p2 = add(madd(p, d, L), mul(bend, L * 0.5));
        Mo.use(bark, w); Mo.tube([p, p1, p2], t => R * (1 - t * 0.7), { nu: depth > 1 ? 8 : 5, nv: depth > 1 ? 5 : 3, round1: depth > 1 ? 0.5 : 0, ncap: 1 });
        if (depth > 0) for (let i = 0; i < 2 + (depth > 1 ? 1 : 0); i++) { const t = 0.45 + i * 0.25, q = spline([p, p1, p2], Math.min(1, t)); branch(q, norm(add(d, [(r() - 0.5) * 1.6, r() * 0.8, (r() - 0.5) * 1.6])), L * 0.55, R * 0.5, depth - 1, w); }
        else if (leafy && r() < 0.7) { Mo.use(leafy, w); Mo.ball(p2, 0.35 + r() * 0.25, { nu: 8, nv: 6, k: dd => 1 + 0.25 * noise(dd[0] * 3 + p2[0], dd[1] * 3, dd[2] * 3), c: (pp, dd) => shade(leafy.c, 0.7 + 0.4 * (dd[1] * 0.5 + 0.5)) }); }
      };
      const leafy = !ed && !steve && c.v % 2 === 1 ? mat('leaf', '#5a6a2a', { c2: '#3a4a1a', scale: 2 }) : null;
      // upper trunk
      const b0 = A.W([0, 0.6, -0.05]), R0 = 0.87 * g * A.S, L = Math.max(0.5, H - b0[1] - 0.9), lean = [(r() - 0.5) * 0.5, 0, -0.15];
      const trunk = [b0, add(b0, [lean[0] * 0.3, L * 0.5, lean[2] * 0.3]), add(b0, [lean[0], L, lean[2]])];
      Mo.use(bark, 'head');
      Mo.tube(trunk, t => R0 * lerp(1, 0.55, t), { nu: Mo.seg(18, 10), nv: 8, round1: 0.4, shape: (a, t) => 1 + 0.06 * Math.sin(a * 7 + t * 3) });
      const dep = Mo.detail < 0.5 ? 1 : 2;
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r() * 0.8, t = 0.35 + (i / 5) * 0.65, p = spline(trunk, t), d = norm([Math.sin(a), 0.5 + r() * 0.6, Math.cos(a) * 0.8 - 0.2]); branch(p, d, 0.7 + r() * 0.4, R0 * 0.4, dep, 'head'); }
      // twigs off the arms and knots on the trunk
      B.both((s, q) => { for (let i = 0; i < 2; i++) { const t = 0.6 + i * 0.8; branch(B.armC(s, t), norm([q * 0.5, 1, (r() - 0.5)]), 0.5, 0.05, 1, B.armW(s, t)); } });
      for (let i = 0; i < 3; i++) { const u = 0.2 + r() * 0.6, a = (r() - 0.5) * 5 + 1.5, { p, F } = k.on(u, a, 0.0, bark); Mo.torus(p, 0.07, 0.035, { F: [F[0], F[2], mul(F[1], -1)], nu: 10, nv: 5 }); }
      if (ed) { // mossy beard
        Mo.use(mat('fur', '#4a4c2c', { scale: 4, wear: 0.2 }), 'jaw');
        for (let i = -2; i <= 2; i++) K.tuft(Mo, A.W(A.front(i * 0.18, -0.98, 0)), [i * 0.15, -1, 0.25], (0.5 - Math.abs(i) * 0.1) * A.S, 0.14 * A.S, { n: 2, rnd: r, grav: [0, -0.2, 0] });
      }
    }),
    sockets: C => ({ head: ['head', [0, H, 0]] }),
  };
  return D;
}
