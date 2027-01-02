// Shorthand for dressing characters: materials, body presets, outfits that track covered skin,
// emblems, trims and creature parts. Used by beasts/roster.js and people/roster.js.
import * as geo from './geo.js';
import { clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, cross, dot, len, dist, col, shade, tint, mat, wmix, wsum, curve, spline, rot, ap, frame, inF, PI, TAU, fbm, noise, rng } from './geo.js';
import * as W from './garb.js';
import { G, ang } from './garb.js';
import { skull, springChain, alongW, lock, cap, hairline, beard, LIB as HAIR } from './hair.js';
import { ear, tail, tuft } from './quad.js';
import { Sculpt } from './sdf.js';
import { HUMAN, humanHead, humanSculpt, nose, brows, ogreEars, humanEars } from './faces.js';
import { addEye } from './eyes.js';

export * from './geo.js';
export { W, G, ang, beard, skull, springChain, alongW, lock, cap, hairline, HAIR, ear, tail, tuft, Sculpt, HUMAN, humanHead, humanSculpt, nose, brows, ogreEars, humanEars, addEye };

// ------------------------------------------------------------------ materials
export const GOLD = '#d8a840', SILVER = '#b8bcc4', STEEL = '#9aa0aa', IRON = '#55585e', CREAM = '#e6dcc4', LEATHER = '#5a3a22', DARK = '#2e2420';
export const M = {
  cloth: (c, o) => mat('cloth', c, o), linen: (c, o) => mat('linen', c, o), wool: (c, o) => mat('wool', c, o), velvet: (c, o) => mat('velvet', c, { wear: 0.1, ...o }),
  satin: (c, o) => mat('satin', c, { wear: 0.05, ...o }), knit: (c, o) => mat('knit', c, o), quilt: (c, o) => mat('quilt', c, o), leather: (c, o) => mat('leather', c, o),
  metal: (c, o) => mat('metal', c, o), gold: (o) => mat('metal', GOLD, { rough: 0.3, wear: 0.2, ...o }), silver: (o) => mat('metal', SILVER, { rough: 0.28, wear: 0.2, ...o }),
  mail: (c = '#8a8e96', o) => mat('mail', c, o), brocade: (c, c2, o) => mat('brocade', c, { c2, wear: 0.1, ...o }), damask: (c, c2, o) => mat('brocade', c, { c2: c2 || shade(c, 1.3), metal: -1, rough: 0.6, wear: 0.1, vary: 0.6, bump: 0.5, ...o }),
  braid: (c, c2, o) => mat('trim', c, { c2: c2 || shade(c, 0.6), metal: -1, rough: 0.7, ...o }), trim: (c, c2, o) => mat('trim', c, { c2: c2 || shade(c, 0.55), ...o }),
  plaid: (c, c2, o) => mat('plaid', c, { c2, ...o }), stripes: (c, c2, o) => mat('stripes', c, { c2, ...o }), bands: (c, c2, o) => mat('stripes', c, { c2, pat: 9, ...o }),
  dots: (c, c2, o) => mat('cloth', c, { c2, pat: 7, scale: 14, ...o }), check: (c, c2, o) => mat('cloth', c, { c2, pat: 8, scale: 14, ...o }),
  fur: (c, o) => mat('fur', c, { fur: 1, wear: 0.1, ...o }), hair: (c, o) => mat('hair', c, { wear: 0, fur: 0.5, ...o }), gloss: (c, o) => mat('gloss', c, o), gem: (c, o) => mat('gem', c, o),
  wood: (c, o) => mat('wood', c, o), horn: (c, o) => mat('horn', c, o), feather: (c, o) => mat('feather', c, o), leaf: (c, c2, o) => mat('leaf', c, { c2, ...o }), glow: (c, k = 2) => mat('glow', c, { emit: k }),
  skin: (c, o) => mat('skin', c, { scale: 14, bump: 0.2, ...o }),
};

// ------------------------------------------------------------------ body presets
const fem = { fem: 1, heads: 6.2, sh: 0.098, hipW: 0.056, chestW: 0.078, chestD: 0.056, waistW: 0.062, waistD: 0.048, pelW: 0.092, pelD: 0.062, bust: 0.018, armR: 0.022, foreR: 0.018, wristR: 0.013, legR: 0.046, kneeR: 0.028, calfR: 0.029, ankR: 0.018, neck: 0.026, neckLen: 0.032, hand: 0.92, foot: 0.92, trap: 0.3 };
const teen = { heads: 5.9, sh: 0.108, chestW: 0.082, chestD: 0.057, waistW: 0.07, waistD: 0.052, pelW: 0.082, pelD: 0.058, armR: 0.025, foreR: 0.021, wristR: 0.016, legR: 0.044, neck: 0.028, hand: 1.05, foot: 1.08 };
export const BUILDS = {
  man: { heads: 6.2 },
  slim: { heads: 6.3, sh: 0.108, chestW: 0.08, chestD: 0.056, waistW: 0.068, waistD: 0.05, pelW: 0.082, armR: 0.024, foreR: 0.02, legR: 0.043 },
  hero: { heads: 6.4, leg: 0.51, sh: 0.135, chestW: 0.105, chestD: 0.07, waistW: 0.072, waistD: 0.055, pelW: 0.085, pec: 0.012, lats: 0.01, armR: 0.032, foreR: 0.026, wristR: 0.018, legR: 0.05, calfR: 0.034, neck: 0.034, trap: 0.7 },
  brute: { heads: 5.6, leg: 0.46, sh: 0.16, hipW: 0.07, chestW: 0.135, chestD: 0.09, waistW: 0.12, waistD: 0.09, pelW: 0.115, pelD: 0.085, belly: 0.02, pec: 0.015, armR: 0.045, foreR: 0.04, wristR: 0.028, legR: 0.065, kneeR: 0.042, calfR: 0.043, ankR: 0.03, neck: 0.048, neckLen: 0.02, hand: 1.2, thick: 1.3, trap: 1, foot: 1.1 },
  stout: { heads: 5.6, leg: 0.45, sh: 0.135, hipW: 0.07, chestW: 0.12, chestD: 0.09, waistW: 0.14, waistD: 0.11, pelW: 0.13, pelD: 0.1, belly: 0.045, armR: 0.036, foreR: 0.03, wristR: 0.021, legR: 0.064, kneeR: 0.04, calfR: 0.04, ankR: 0.026, neck: 0.042, neckLen: 0.02, hand: 1.1, thick: 1.25, trap: 0.8 },
  woman: fem,
  teen,
  girl: { ...fem, heads: 5.9, bust: 0.008, waistW: 0.068, pelW: 0.086, chestW: 0.078, butt: 0.08 },
  kid: { heads: 4.6, leg: 0.44, sh: 0.11, hipW: 0.058, chestW: 0.092, chestD: 0.068, waistW: 0.09, waistD: 0.07, pelW: 0.095, pelD: 0.07, armR: 0.03, foreR: 0.026, wristR: 0.02, legR: 0.052, kneeR: 0.036, calfR: 0.036, ankR: 0.026, neck: 0.034, neckLen: 0.025, arm: 0.95, hand: 1.15, thick: 1.2, foot: 1.2, footW: 1.1 },
  dwarf: { heads: 3.6, leg: 0.3, sh: 0.17, hipW: 0.085, chestW: 0.16, chestD: 0.12, waistW: 0.17, waistD: 0.14, pelW: 0.16, pelD: 0.13, belly: 0.04, armR: 0.05, foreR: 0.045, wristR: 0.034, legR: 0.08, kneeR: 0.058, calfR: 0.058, ankR: 0.045, neck: 0.06, neckLen: 0.0, arm: 0.95, hand: 1.5, thick: 1.4, foot: 1.5, footW: 1.15, ank: 0.06, trap: 0.8 },
  old: { heads: 6.0, hunch: 0.03, armR: 0.024, foreR: 0.02, belly: 0.012, neckLen: 0.035 },
};
export const build = (k, o = {}) => ({ ...BUILDS[k], ...o });

// face presets
export const FACES = {
  teen: { jw: 0.37, jr: 0.19, chw: 0.16, chr: 0.15, er: 0.155, np: 0.14, ntip: 0.1, brow: 0.05, apple: 0.14, blushK: 0.16 },
  kid: { cw: 0.8, ch: 0.84, fw: 0.64, jw: 0.36, jy: -0.5, jr: 0.2, chw: 0.15, chy: -0.78, chr: 0.14, ex: 0.31, ey: -0.1, er: 0.175, browY: 0.12, ny: -0.36, np: 0.1, ntip: 0.1, nup: 0.5, my: -0.58, mw: 0.2, apple: 0.18, cky: -0.3, au: 0.58, al: 0.4, brow: 0.03, blushK: 0.25, neck: 0.32, k: 0.3 },
  old: { bags: 1, jowl: 0.1, np: 0.2, ntip: 0.125, ear: 1.15, apple: 0.06, au: 0.4, lidK: 0.5, socketK: 0.35, smile: -0.01, ckr: 0.2 },
  brute: { jw: 0.5, jr: 0.25, chw: 0.26, chr: 0.19, brow: 0.1, er: 0.125, ntip: 0.13, nw: 0.1, ntw: 1.2, mw: 0.26, neck: 0.46, au: 0.42, k: 0.22 },
  stout: { jw: 0.46, jr: 0.25, jowl: 0.2, chin2: 0.2, apple: 0.2, fw: 0.66, ntip: 0.13, nw: 0.09, neck: 0.46, blushK: 0.22, noseRed: 1.3 },
  gaunt: { jw: 0.36, jr: 0.17, apple: 0, ckr: 0.2, cky: -0.16, fw: 0.57, chy: -0.9, chw: 0.15, np: 0.2, ntip: 0.09, socket: 0.6, socketK: 0.4, k: 0.22 },
};
export const face = (k, o = {}) => ({ ...FACES[k], ...o });
export const SKINS = ['#e8b898', '#dca684', '#c89070', '#a87050', '#7a4c34', '#f0c4a8'];
export const HAIRS = ['#3a2618', '#5a3a20', '#8a5a2a', '#c8a060', '#1e1814', '#8a3a1a'];

// ------------------------------------------------------------------ dressing context
// Wraps the biped context with outfit calls that record which skin they hide.
export function kit(C) {
  const { B, M: Mo, cover } = C, H = B.H;
  const hide = (u0, u1) => { const [a, b] = cover.torso; cover.torso = a > b ? [u0, u1] : [Math.min(a, u0), Math.max(b, u1)]; };
  const low = (neck, depth) => { const f = typeof neck === 'function' ? neck : W.neckline(neck, depth); let m = 9; for (let i = 0; i < 24; i++) m = Math.min(m, f(i / 24 * TAU)); return m; };
  const K = {
    ...C, C, H, y: f => f * H,
    hide,
    top(m, o = {}) { const u0 = o.u0 ?? 0.05; hide(typeof u0 === 'number' ? u0 + 0.05 : 0.3, low(o.neck, o.depth) - 0.06); if (o.sleeves !== false && o.sleeve !== 0) cover.arms = Math.max(cover.arms, (o.sleeve ?? 2) - 0.08); return W.top(B, m, { u0, ...o }); },
    sleeves(m, o = {}) { if (o.t0 === undefined && !o.only) cover.arms = Math.max(cover.arms, (o.len ?? 1.95) - 0.08); W.sleeves(B, m, o); },
    pants(m, o = {}) { hide(-1, (o.u1 ?? 0.22) - 0.05); cover.legs = Math.max(cover.legs, (o.len ?? 1.95) - 0.06); return W.pants(B, m, o); },
    hose(m, o = {}) { return K.pants(m, { baggy: 0, off: 0.002, folds: 0.2, len: 2.05, ...o }); },
    boots(m = DARK, o = {}) { if (!o.only) cover.feet = true; W.boots(B, m, o); },
    shoes(m = DARK, o = {}) { cover.feet = true; W.shoes(B, m, o); },
    gloves(m, o = {}) { if (o.only) cover['hand' + o.only] = true; else cover.hands = true; W.gloves(B, m, o); },
    skirt(m, o = {}) { const s = W.skirt(B, m, { ...o, y1: (o.hem ?? 0.02) * H }); if (o.hideLegs ?? ((o.hem ?? 0.02) < 0.08 && !o.open && o.a0 === undefined)) { if (cover.legs < 1) cover.under = G(m); cover.legs = 2; } return s; },
    // shirt + hanging hem
    tunic(m, o = {}) { K.top(m, { u0: 0.1, ...o }); return K.skirt(o.skirtM || m, { u0: 0.22, hem: 0.36, flare: 0.035, off: 0.008, folds: 8, foldA: 0.007, trim: o.hemTrim ?? o.trim, trimH: 0.05, ...(o.sk || {}) }); },
    gown(m, o = {}) { K.top(m, { u0: 0.2, neck: 'scoop', folds: 0.4, ...o }); return K.skirt(o.skirtM || m, { u0: 0.3, hem: 0.015, flare: 0.13, folds: 10, foldA: 0.012, trim: o.hemTrim ?? o.trim, trimH: 0.05, ...(o.sk || {}) }); },
    coat(m, o = {}) { return W.coat(B, m, { ...o, y1: (o.hem ?? 0.25) * H }); },
    cape(m, o = {}) { return W.cape(B, m, { ...o, y1: (o.hem ?? 0.12) * H }); },
    belt(m = LEATHER, o) { W.belt(B, m, o); },
    vest(m, o) { return W.vest(B, m, o); },
    at(u, a = 0, off = 0.01) { return B.torso(u, a, off * H); },
    // attach something rigid to the torso
    on(u, a, off, m) { const p = B.torso(u, a, off * H); Mo.use(G(m), B.torsoW(p, u)); return { p, F: frame(B.torsoN(u, a)) }; },
    emblem(m, shape, u, a, s, o) { return emblem(B, m, shape, u, a, s, o); },
    panel(m, o) { return panel(B, m, o); },
    skirtPanel(S, m, o) { return skirtPanel(B, S, m, o); },
    line(m, pts, r = 0.004, off = 0.012) { Mo.use(G(m, 'trim')); Mo.tube(t => { const [u, a] = spline(pts, t); return B.torso(u, a, off * H); }, r * H, { nu: 5, nv: Math.max(4, pts.length * 4), w: (t, a, p) => B.torsoW(p) }); },
    band(kind, m, t, o = {}) { B.both(s => { if (o.only && o.only !== s) return; const w = o.w ?? 0.08; B.limb(kind, s, G(m, 'trim'), { t0: t - w / 2, t1: t + w / 2, off: (o.off ?? 0.012) * H, rk: o.rk ?? 1.08, hem0: 0.006 * H, hem1: 0.006 * H, nv: 1 }); }); },
    armour(m = STEEL, o = {}) {
      const under = o.under || M.mail();
      K.top(under, { u0: 0, neck: 'high', sleeve: 1.95, sl: { loose: 0.05 } }); K.pants(o.legs || under, { baggy: 0.03 });
      if (o.tabard) K.skirt(o.tabard, { u0: 0.2, hem: o.hem ?? 0.33, flare: 0.05, off: 0.02, trim: o.trim, trimH: 0.05, folds: 8, foldA: 0.006 });
      W.breastplate(B, m, { trim: o.trim, ...(o.plate || {}) });
      if (o.pauldrons !== false) W.pauldrons(B, o.pm || m, { trim: o.trim, ...(o.pauldron || {}) });
      if (o.limbs !== false) W.limbPlates(B, o.lm || m, o.limb || {});
      K.gloves(o.glove || m, { len: 0.25, flare: 0.012 });
      K.boots(o.boot || m, { t0: 1.8, w: 0.42 });
      if (o.belt !== false) W.belt(B, o.belt || LEATHER, { u: 0.12, off: 0.03, w: 0.07 });
      W.collar(B, o.gorget || m, { h: 0.035, flare: 0.005, gap: 0.001, off: 0.016 });
    },
    pouch(m = LEATHER, a = 1.2, u = 0.1, s = 1) { const { p, F } = K.on(u, a, 0.03, G(m, 'leather')); Mo.box(p, [0.03 * H * s, 0.035 * H * s, 0.016 * H * s], { F, b: 0.008 * H }); Mo.box(inF(F, p, [0, 0.02 * H * s, 0.006 * H * s]), [0.032 * H * s, 0.016 * H * s, 0.014 * H * s], { F, b: 0.006 * H }); },
    scabbard(m = DARK, o = {}) { // sheathed sword at the left hip
      const k = o.k ?? 1, p0 = B.torso(0.12, k * 1.35, 0.035 * H), d = norm([0.15 * k, -0.75, -0.65]), L = (o.len ?? 0.42) * H, p1 = madd(p0, d, L);
      Mo.use(G(m, 'leather'), 'hips'); Mo.tube([p0, p1], t => [0.016 * H * (1 - t * 0.4), 0.007 * H], { nu: 6, nv: 3, up: [1, 0, 0], round1: 0.5 });
      Mo.use(G(o.hilt || GOLD, 'metal'), 'hips'); Mo.tube([add(p0, [0, 0.03 * H, -0.035 * H]), add(p0, [0, -0.03 * H, 0.035 * H])], 0.006 * H, { nu: 5, nv: 1, round0: 1, round1: 1 });
      Mo.ball(madd(p0, d, -0.1 * H), 0.012 * H, { nu: 8, nv: 6 }); Mo.use(G(DARK, 'leather'), 'hips'); Mo.tube([p0, madd(p0, d, -0.09 * H)], 0.008 * H, { nu: 6, nv: 1 });
    },
  };
  return K;
}
// Convenience: wrap a dress function so it receives the kit.
export const wear = fn => C => {
  fn(kit(C), C);
  // stockings under long skirts, seen only when a kick or a fall lifts the hem
  const u = C.cover.under;
  if (u && !C.D.noBody && C.M.detail > 0.3) { const m = mat('cloth', shade(u.c, 0.45), { wear: 0 }); C.B.both(s => C.B.limb('leg', s, m, { t0: 0.3, t1: 2.05, rk: 0.85, nu: 7, nv: 7 })); }
};

// ------------------------------------------------------------------ surface decorations
// Fitted patch on the torso. a(u) half width or [a0,a1].
export function panel(B, m, o = {}) {
  const u0 = o.u0 ?? 0.2, u1 = o.u1 ?? 0.9, c = o.a ?? 0, w = typeof o.w === 'function' ? o.w : () => o.w ?? 0.4, off = (o.off ?? 0.008) * B.H;
  const U1 = typeof u1 === 'function' ? u1 : () => u1, U0 = typeof u0 === 'function' ? u0 : () => u0;
  const uu = v => lerp(U0(c), U1(c), v);
  B.shell(G(m), { u0: U0, u1: U1, a0: v => c - w(uu(v)), a1: v => c + w(uu(v)), off, nu: o.nu || B.M.seg(8, 3), nv: o.nv || B.M.seg(10, 4), hemA: 0.004 * B.H, hem0: 0.004 * B.H, hem1: 0.004 * B.H, c: o.c });
  if (o.edge) for (const k of [1, -1]) { B.M.use(G(o.edge, 'trim')); B.M.tube(t => { const u = uu(t), a = c + k * w(u); return B.torso(lerp(U0(a), U1(a), t), a, off); }, (o.edgeR ?? 0.005) * B.H, { nu: 5, nv: 10, w: (t, a, p) => B.torsoW(p) }); }
}
// Panel lying on a skirt returned by W.skirt.
export function skirtPanel(B, S, m, o = {}) {
  const Mo = B.M, c = o.a ?? 0, w = typeof o.w === 'function' ? o.w : () => o.w ?? 0.4, t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, ex = -(o.off ?? 0.004) * B.H;
  Mo.use(G(m)); const T0 = Math.max(0.03, t0), nv = o.nv || Math.max(3, Math.round((S.nv || 12) * (t1 - T0)));
  let wm = 0; for (let i = 0; i <= 4; i++) wm = Math.max(wm, w(lerp(T0, t1, i / 4)));
  const nu = o.nu || Math.max(2, Math.ceil(wm * 2 / TAU * (S.nu || 36) * 1.5));
  const surf = S.S || S.P, wa = a => Math.atan2(Math.sin(a), Math.cos(a));
  const at = (s, t) => { const a = c + s * w(t); return { a, p: surf(t, a, ex) }; };
  Mo.grid(nu, nv, (u, v) => { const t = lerp(T0, t1, v), { a, p } = at(u * 2 - 1, t); return { p, w: S.wf(p, t, wa(a)), uv: [u * wm * 0.5, t * S.L], c: o.c ? o.c(t, a, p) : undefined }; }, { flip: true });
  if (o.edge) for (const k of [1, -1]) { Mo.use(G(o.edge, 'trim')); Mo.tube(t => at(k, lerp(T0, t1, t)).p, (o.edgeR ?? 0.005) * B.H, { nu: 4, nv, w: (t, _, p) => { const tt = lerp(T0, t1, t); return S.wf(p, tt, wa(c + k * w(tt))); } }); }
}

export const SHAPES = {
  shield: [[-0.8, 0.9], [0.8, 0.9], [0.8, 0.1], [0.6, -0.45], [0, -1], [-0.6, -0.45], [-0.8, 0.1]],
  disc: Array.from({ length: 14 }, (_, i) => [Math.cos(i / 14 * TAU), Math.sin(i / 14 * TAU)]),
  diamond: [[0, 1], [0.7, 0], [0, -1], [-0.7, 0]],
  square: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.45 : 1, a = i / 10 * TAU + PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; }),
  cross: [[-0.25, 1], [0.25, 1], [0.25, 0.25], [1, 0.25], [1, -0.25], [0.25, -0.25], [0.25, -1], [-0.25, -1], [-0.25, -0.25], [-1, -0.25], [-1, 0.25], [-0.25, 0.25]],
  heart: Array.from({ length: 18 }, (_, i) => { const t = i / 18 * TAU; return [16 * Math.sin(t) ** 3 / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; }),
  fleur: [[0, 1], [0.22, 0.55], [0.12, 0.05], [0.45, 0.45], [0.8, 0.35], [0.75, -0.05], [0.55, 0.1], [0.2, -0.2], [0.45, -0.25], [0.45, -0.4], [0.15, -0.4], [0.3, -0.8], [0, -1], [-0.3, -0.8], [-0.15, -0.4], [-0.45, -0.4], [-0.45, -0.25], [-0.2, -0.2], [-0.55, 0.1], [-0.75, -0.05], [-0.8, 0.35], [-0.45, 0.45], [-0.12, 0.05], [-0.22, 0.55]],
  crown: [[-0.9, -0.6], [0.9, -0.6], [1, 0.6], [0.45, 0.05], [0, 0.8], [-0.45, 0.05], [-1, 0.6]],
  tri: [[0, 1], [0.9, -0.7], [-0.9, -0.7]],
  leaf: [[0, 1], [0.5, 0.3], [0.4, -0.4], [0, -1], [-0.4, -0.4], [-0.5, 0.3]],
  bolt: [[0.2, 1], [-0.5, -0.1], [0, -0.1], [-0.2, -1], [0.5, 0.15], [0, 0.15]],
};
// Flat emblem conformed to the torso. s = half size as a fraction of height.
export function emblem(B, m, shape, u, a, s, o = {}) {
  const Mo = B.M, O = Array.isArray(shape) ? shape : SHAPES[shape] || SHAPES.disc, S = s * B.H, off = (o.off ?? 0.012) * B.H, th = (o.th ?? 0.002) * B.H;
  const R = B.radii(u)[0] * 0.95, r = o.rot || 0, cr = Math.cos(r), sr = Math.sin(r);
  let area = 0; for (let i = 0; i < O.length; i++) { const p = O[i], q = O[(i + 1) % O.length]; area += p[0] * q[1] - q[0] * p[1]; }
  const P = area < 0 ? O.slice().reverse() : O;
  const map = (x, y, d) => { const X = (x * cr - y * sr) * S * (o.sx ?? 1), Y = (x * sr + y * cr) * S; return B.torso(u + Y / B.T, a + X / R, off + d); };
  Mo.use(G(m, 'cloth'));
  const tris = geo.triangulate(P), base = Mo.nv;
  for (const [x, y] of P) { const p = map(x, y, th); Mo.v(p, x * S, y * S, B.torsoW(p)); }
  // subdivide once so the patch follows the curve
  const mid = new Map(), pts = P.map(p => p);
  const mp = (i, j) => { const k = i < j ? i + '_' + j : j + '_' + i; if (mid.has(k)) return mid.get(k); const x = (pts[i][0] + pts[j][0]) / 2, y = (pts[i][1] + pts[j][1]) / 2, p = map(x, y, th); pts.push([x, y]); Mo.v(p, x * S, y * S, B.torsoW(p)); mid.set(k, pts.length - 1); return pts.length - 1; };
  for (let i = 0; i < tris.length; i += 3) { const [A, Bq, C] = [tris[i], tris[i + 1], tris[i + 2]], ab = mp(A, Bq), bc = mp(Bq, C), ca = mp(C, A); for (const t of [[A, ab, ca], [ab, Bq, bc], [ca, bc, C], [ab, bc, ca]]) Mo.tri(base + t[0], base + t[1], base + t[2]); }
  if (th > 0) for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, p = map(P[i][0], P[i][1], -th * 2), q = map(P[j][0], P[j][1], -th * 2); const i0 = Mo.v(p, 0, 0, B.torsoW(p), undefined, 0.7), j0 = Mo.v(q, 0, 0, B.torsoW(q), undefined, 0.7); Mo.quad(i0, j0, base + j, base + i); }
}

// Simple stroke letters for sashes, jerseys and painted bellies.
const FONT = { S: [[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]], H: [[0, 1], [0, 0], null, [1, 1], [1, 0], null, [0, 0.5], [1, 0.5]], R: [[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5], [1, 0]], E: [[1, 1], [0, 1], [0, 0], [1, 0], null, [0, 0.5], [0.8, 0.5]], K: [[0, 1], [0, 0], null, [1, 1], [0, 0.5], [1, 0]],
  W: [[0, 1], [0.25, 0], [0.5, 0.6], [0.75, 0], [1, 1]], O: [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]], 1: [[0.2, 0.8], [0.5, 1], [0.5, 0]], 7: [[0, 1], [1, 1], [0.4, 0]], 3: [[0, 1], [1, 1], [0.4, 0.5], [1, 0.3], [1, 0], [0, 0]], 8: [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0], null, [0, 0.5], [1, 0.5]], 4: [[1, 0], [1, 1], [0, 0.4], [1, 0.4]], L: [[0, 1], [0, 0], [1, 0]], A: [[0, 0], [0.5, 1], [1, 0], null, [0.25, 0.45], [0.75, 0.45]], C: [[1, 1], [0, 1], [0, 0], [1, 0]], F: [[0, 0], [0, 1], [1, 1], null, [0, 0.5], [0.8, 0.5]], P: [[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]],
  T: [[0, 1], [1, 1], null, [0.5, 1], [0.5, 0]], I: [[0.5, 1], [0.5, 0]], N: [[0, 0], [0, 1], [1, 0], [1, 1]], M: [[0, 0], [0, 1], [0.5, 0.4], [1, 1], [1, 0]], G: [[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.45], [0.5, 0.45]], U: [[0, 1], [0, 0], [1, 0], [1, 1]],
  D: [[0, 0], [0, 1], [0.7, 1], [1, 0.7], [1, 0.3], [0.7, 0], [0, 0]], V: [[0, 1], [0.5, 0], [1, 1]], Y: [[0, 1], [0.5, 0.5], [1, 1], null, [0.5, 0.5], [0.5, 0]], 0: [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]], 2: [[0, 1], [1, 1], [1, 0.5], [0, 0.5], [0, 0], [1, 0]], 5: [[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]], 9: [[1, 0.5], [0, 0.5], [0, 1], [1, 1], [1, 0], [0, 0]] };
export function letters(B, m, text, u, a, s, o = {}) {
  const Mo = B.M, S = s * B.H, R = B.radii(u)[0], off = (o.off ?? 0.006) * B.H, n = text.length; Mo.use(G(m));
  [...text].forEach((ch, i) => { const g = FONT[ch]; if (!g) return; const x0 = (i - n / 2) * 0.9 + 0.1; let run = [];
    const flush = () => { for (let j = 0; j < run.length - 1; j++) { const p = run[j], q = run[j + 1]; Mo.curW = B.torsoW(p); Mo.tube([p, q], S * (o.th ?? 0.09), { nu: 4, nv: 2, round0: 1, round1: 1, ncap: 1 }); } run = []; };
    for (const pt of [...g, null]) { if (!pt) { flush(); continue; } run.push(B.torso(u + (pt[1] - 0.5) * S / B.T, a + (x0 + pt[0] * 0.7) * S / R, off)); } });
}

// ------------------------------------------------------------------ head helpers
export function headBall(A, m, p, r, o = {}) { A.M.use(G(m), o.bone || 'head'); A.M.ball(A.W(p), typeof r === 'number' ? r * A.S : mul(r, A.S), o); }
export function headTube(A, m, pts, r, o = {}) { A.M.use(G(m), o.bone || 'head'); A.M.tube(pts.map(A.W), typeof r === 'function' ? t => { const q = r(t); return typeof q === 'number' ? q * A.S : [q[0] * A.S, q[1] * A.S]; } : r * A.S, o); }
export function earrings(A, c = GOLD, s = 1) { for (const k of [1, -1]) { const p = A.on([k, -0.25, -0.1], 0.05); A.M.use(G(c, 'metal'), 'head'); A.M.torus(A.W(add(p, [k * 0.03, -0.12, 0])), 0.08 * s * A.S, 0.018 * s * A.S, { R: rot(0, 0, PI / 2), nu: 10, nv: 4 }); } }
export function flower(Mo, p, n, s, c, w) {
  const F = frame(n); Mo.use(mat('satin', c, { rough: 0.6, wear: 0 }), w);
  Mo.grid(10, 2, (u, v) => { const q = u * TAU, rr = s * v * (0.6 + 0.4 * Math.cos(q * 5)); return { p: inF(F, p, [Math.cos(q) * rr, Math.sin(q) * rr, s * 0.35 * (1 - v) + s * 0.1]), c: shade(Mo.curC, 0.7 + 0.4 * v) }; }, { wrap: true, flip: true });
  Mo.use(mat('gloss', '#e8a020', { rough: 0.6 }), w); Mo.ball(inF(F, p, [0, 0, s * 0.4]), s * 0.28, { nu: 6, nv: 4 });
}
// A stand-in head handle for hats on heads not built by head.js.
export function fakeHead(Mo, O, S, r = [0.8, 0.95, 0.9]) { const sc = new Sculpt().ell([0, 0.05, 0], r); return { M: Mo, S, O, sc, H: { hairC: [0, 0.05, 0] }, eyes: [], base: 0, count: 0, W: p => add(O, mul(p, S)), L: p => mul(sub(p, O), 1 / S), on(d, off = 0) { d = norm(d); return madd([0, 0.05, 0], d, sc.cast([0, 0.05, 0], d, 3) + off); }, nrm: p => sc.n(...p, 0.01), faceW: () => Mo.w('head') }; }

// ------------------------------------------------------------------ creature parts
// Ears for a biped head. o in head units.
export const ears = o => (A, C) => { for (const [s, k] of [['L', 1], ['R', -1]]) { const at = o.at ? [o.at[0] * k, o.at[1], o.at[2]] : A.on([k * 0.7, 0.7, -0.1], -0.08);
  ear(A.M, s, A.W(at), [o.dir[0] * k, o.dir[1], o.dir[2]], { ...o, len: o.len * A.S, w: o.w * A.S, th: (o.th ?? 0.06) * A.S, mat: o.mat || C.skin, face: [(o.face?.[0] ?? 0.3) * k, o.face?.[1] ?? 0, o.face?.[2] ?? 1], bend: o.bend ? [o.bend[0] * k, o.bend[1], o.bend[2]] : undefined }); } };

// Paw hand.
export const paws = (o = {}) => (C, s) => {
  const { B, M: Mo } = C, m = o.mat ? G(o.mat) : C.skin, l = B.hl, F = B.armFrame(s), P = (x, y, z) => B.handP(s, x, y, z), c = o.c ? col(o.c) : m.c, sz = o.s ?? 1;
  const Fr = [F.d, F.up, cross(F.d, F.up)];
  Mo.use(m, 'hand' + s);
  Mo.ball(P(0.3, 0, 0), [0.36 * l * sz, 0.2 * l * sz, 0.3 * l * sz], { F: Fr, nu: Mo.seg(10, 6), nv: Mo.seg(8, 5), c, w: (p, d) => wmix(Mo.w('hand' + s), Mo.w('fingers' + s), ss(0.2, 1, d[0]) * 0.6) });
  const n = o.n ?? 4;
  for (let i = 0; i < n; i++) { const z = lerp(0.2, -0.2, i / (n - 1)) * sz, b = i ? 'fingers' + s : 'index' + s; Mo.use(m, b);
    Mo.tube([P(0.45, 0, z), P(0.68 * sz + 0.05, -0.03, z * 1.15), P(0.85 * sz + 0.05, -0.08, z * 1.25)], t => 0.1 * l * sz * (1 - t * 0.15), { nu: 6, nv: 3, round1: 1, ncap: 2, c, w: t => wmix(Mo.w('hand' + s), Mo.w(b), ss(0, 0.4, t)) }); }
  Mo.use(m, 'thumb' + s); Mo.tube([P(0.15, -0.03, 0.2 * sz), P(0.4, -0.1, 0.4 * sz)], 0.1 * l * sz, { nu: 6, nv: 2, round1: 1, ncap: 2, c });
  if (o.pad) { Mo.use(mat('skin', o.pad), 'hand' + s); Mo.ball(P(0.32, -0.17 * sz, 0), [0.18 * l * sz, 0.06 * l, 0.17 * l * sz], { F: Fr, nu: 8, nv: 5 }); }
  if (o.claws) { const cb = Mo.bone('claw' + s, 'fingers' + s, P(0.75, -0.05, 0)); Mo.use(mat('horn', '#f0e8d8'), [cb, 1]);
    for (let i = 0; i < n; i++) { const z = lerp(0.2, -0.2, i / (n - 1)) * sz * 1.25; Mo.tube([P(0.85 * sz, -0.06, z), P(1.15 * sz, -0.08, z), P(1.35 * sz, -0.25, z)], t => 0.045 * l * (1 - t) + 0.002 * l, { nu: 5, nv: 4 }); } }
};
export const hooves = (c = '#4a3a34') => (C, s) => {
  const { B, M: Mo } = C, l = B.hl, F = B.armFrame(s); Mo.use(mat('horn', c), 'hand' + s);
  for (const k of [1, -1]) Mo.tube([B.handP(s, 0, 0, k * 0.1), B.handP(s, 0.7, -0.03, k * 0.13)], t => [0.13 * l * (1 - t * 0.3), 0.2 * l * (1 - t * 0.3)], { nu: 8, nv: 3, up: F.up, round1: 0.4 });
};
export const pawFeet = (o = {}) => C => {
  const { B, M: Mo, skin } = C, m = o.mat ? G(o.mat) : skin, c = o.c ? col(o.c) : m.c;
  B.both(s => { const A = Mo.at('foot' + s), r = (o.r ?? 0.3) * B.fl, L = B.fl * (o.len ?? 0.8);
    Mo.use(m, 'foot' + s); Mo.ball([A[0], Math.max(r * 0.6, B.ankY * 0.6), A[2] + L * 0.25], [r, Math.max(r * 0.62, B.ankY * 0.62), L * 0.55], { c });
    Mo.ball([A[0], B.ankY, A[2]], Math.max(B.legR(2) * 1.15, r * 0.6), { c, nu: 8, nv: 6, w: wmix(Mo.w('foot' + s), Mo.w('shin' + s), 0.4) });
    const n = o.toes ?? 3; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) / n * 2, p = [A[0] + Math.sin(a) * r * 0.85, r * 0.4, A[2] + L * 0.25 + Math.cos(a) * L * 0.48];
      Mo.use(m, 'toe' + s); Mo.ball(p, [r * 0.4, r * 0.4, r * 0.5], { nu: 8, nv: 6, c });
      if (o.claw) { Mo.use(mat('horn', o.claw), 'toe' + s); Mo.tube([add(p, [0, r * 0.1, r * 0.3]), add(p, [0, -r * 0.3, r * 0.9])], t => r * 0.16 * (1 - t) + 1e-4, { nu: 5, nv: 2 }); } } });
};
export const hoofFeet = (c = '#4a3a34', o = {}) => C => {
  const { B, M: Mo } = C; B.both(s => { const A = Mo.at('foot' + s), r = (o.r ?? 1.5) * B.legR(2); Mo.use(mat('horn', c), 'foot' + s);
    for (const k of [1, -1]) Mo.lathe([[r * 0.62, 0], [r * 0.6, B.ankY * 0.3], [r * 0.45, B.ankY * 1.05], [0, B.ankY * 1.1]], { at: [A[0] + k * r * 0.48, 0, A[2] + r * 0.3], sz: 1.7, nu: 10 }); });
};
// Tail from the lower back; pts in fractions of H relative to the root.
export function bipedTail(C, pts, r, m, o = {}) {
  const { B, M: Mo } = C, root = B.torso(o.u ?? 0.02, PI, -0.01 * B.H);
  return tail(Mo, pts.map(p => add(root, mul(p, B.H))), r.map(x => x * B.H), m ? G(m, 'fur') : C.skin, o);
}
// Scatter fur tufts over the torso and limbs.
export function fluff(C, o = {}) {
  const { B, M: Mo } = C, r = rng(o.seed || 11), n = Math.round((o.n ?? 60) * clamp(Mo.detail, 0.4, 1.2)), L = (o.len ?? 0.06) * B.H, w = (o.w ?? 0.025) * B.H;
  Mo.use(o.mat ? G(o.mat) : C.skin);
  const one = (p, nn, wt, k = 1) => { const c = o.c ? o.c(p, nn) : Mo.curC; tuft(Mo, p, add(nn, o.dir || [0, -0.8, 0]), L * k, w * k, { n: 1, spread: 0.3, rnd: r, w: wt, c, grav: [0, -0.2, 0], nu: 4, nv: 3 }); };
  for (let i = 0; i < n; i++) { const u = lerp(o.u0 ?? 0, o.u1 ?? 1.05, r()), a = r() * TAU; if (o.skip?.(u, ang(a))) continue; one(B.torso(u, a, -0.004 * B.H), B.torsoN(u, a), B.torsoW(B.torso(u, a), u)); }
  B.both((s, k) => { for (let i = 0; i < n * (o.arms ?? 0.3); i++) { const t = r() * 1.9, a = r() * TAU, p = B.arm(s, t, a, -0.003 * B.H); one(p, norm(sub(p, B.armC(s, t))), B.armW(s, t), 0.8); }
    for (let i = 0; i < n * (o.legs ?? 0.2); i++) { const t = lerp(0.2, o.legEnd ?? 1.8, r()), a = r() * TAU, p = B.leg(s, t, a, -0.003 * B.H); one(p, norm(sub(p, B.legC(s, t))), B.legW(s, t), 0.8); } });
}
// Tufts on a head in given directions.
export function headFluff(A, m, dirs, o = {}) {
  const Mo = A.M, r = rng(o.seed || 4); Mo.use(G(m, 'fur'), 'head');
  for (const d of dirs) for (const k of d[0] ? [1, -1] : [1]) { const dd = norm([d[0] * k, d[1], d[2]]), p = A.on(dd, -0.05), out = o.out ? [o.out[0] * k, o.out[1], o.out[2]] : [0, -0.3, -0.3];
    tuft(Mo, A.W(p), add(dd, out), (o.len ?? 0.35) * A.S, (o.w ?? 0.14) * A.S, { n: o.n ?? 3, spread: o.spread ?? 0.35, rnd: r, w: A.faceW(p), c: o.c ? col(o.c) : undefined, grav: o.grav || [0, -0.15, 0] }); }
}
export function whiskers(A, at, o = {}) {
  const Mo = A.M; if (Mo.detail < 0.4) return; Mo.use(mat('gloss', o.col || '#f4f0e8', { rough: 0.5 }), 'head');
  for (const k of [1, -1]) for (let i = 0; i < (o.n ?? 3); i++) { const p = A.front(at[0] * k, at[1] - i * 0.04, 0), L = o.len ?? 0.9;
    Mo.tube([A.W(p), A.W(add(p, [k * L * 0.5, 0.06 - i * 0.06, 0.05])), A.W(add(p, [k * L, 0.05 - i * 0.16, -0.08]))], t => (o.r ?? 0.012) * A.S * (1 - t * 0.8), { nu: 3, nv: 4 }); }
}
// Set the aux channel (tabby / spot mask, skin thinness) on vertices emitted since `from`.
export function aux(Mo, from, f, to = Mo.nv) { Mo.X ||= []; for (let i = from; i < to; i++) Mo.X[i] = typeof f === 'number' ? f : f(Mo.pos(i), i); }

// Diaper / briefs.
export function diaper(C, c = '#f2efe8', o = {}) {
  const { B, M: Mo } = C, m = G(c, 'linen'), H = B.H, p = (o.puff ?? 0.025) * H;
  B.shell(m, { u0: B.u0, u1: a => (o.u1 ?? 0.22) - 0.04 * Math.cos(a), off: (u, a, v) => 0.006 * H + p * (1 - v * 0.8), hem1: 0.01 * H });
  Mo.use(m, 'hips'); Mo.ball([0, B.y(B.u0) + 0.02 * H, 0], [B.hipX * 1.1, 0.06 * H, B.radii(0.05)[1] * 0.9 + p]);
  B.both(s => B.limb('leg', s, m, { t0: -0.15, t1: a => 0.3 - 0.12 * Math.sin(a), off: (t, a, v) => 0.008 * H + p * 0.6 * (1 - v), hem1: 0.01 * H, nv: 3 }));
  if (o.pin !== false) { const q = B.torso(0.12, 0.5, p * 0.5 + 0.012 * H); Mo.use(M.silver(), B.torsoW(q)); Mo.box(q, [0.03 * H, 0.008 * H, 0.006 * H], { F: frame(B.torsoN(0.12, 0.5)) }); }
}

export const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
