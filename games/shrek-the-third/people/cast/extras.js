// The ship captain, palace staff, Gingy's memories, actors and the people of Far Far Away.
import * as K from '../../beasts/build/kit.js';
import { GOLD, WHITE, FEM, eyes, apron, shawl, headscarf, frock, gown, robe, hose, doublet, peasant, kirtle, faceStroke, freckles, bracers, maskFace, blobHead, vary, EYE_KEYS} from './common.js';
const { M, W, wear, lerp, ss, add, norm, col, shade, mat, rot, PI, pick} = K;

const SKIN = ['#dcae90', '#c48e6c', '#e4b89c', '#8a5a3e', '#d0a080', '#a87050'];
const HAIR = ['#5a3a20', '#2a1e18', '#a07a44', '#1e1814', '#8a4a24', '#3a2618'];
const folk = (c, salt = 0) => { const i = c.v + salt, skin = pick(SKIN, i), hairC = pick(HAIR, i); return { skin, hairC, brow: shade(hairC, 0.75), ey: eyes(pick(EYE_KEYS, i * 5 + 1)) }; };
const EARTH = ['#7a6448', '#5e6a48', '#6a4a3a', '#4e5a6a', '#8a6a3a', '#6e3e3a', '#5a5460'];
const JEWEL = ['#6a1e28', '#2e4a2e', '#3a3a6e', '#5a4a2a', '#4e2a52', '#24504e'];
const idle = { fight: 'sloppy', special: 'trip' };

// ------------------------------------------------------------------ hats
// Tall flared court hat.
const tallHat = (c, tr = GOLD, o = {}) => ({ k: 'custom', col: c, kindM: 'velvet', b: 0.55, pad: 0.14, tx: -0.1, ...o, fn(X) {
  const h = o.h ?? 1.3; X.lathe([[1.04, -0.08], [1.1, h * 0.4], [1.32, h], [1.25, h + 0.04], [0, h - 0.05]], { smooth: false });
  X.use(tr); X.lathe([[1.07, -0.06], [1.1, 0.2]]); X.lathe([[1.31, h - 0.12], [1.34, h]]);
} });
// Horned headdress (escoffion).
const hornHat = (c, tr = GOLD) => ({ k: 'custom', col: c, kindM: 'velvet', b: 0.5, pad: 0.14, tx: -0.15, bone: false, fn(X) {
  const { M: Mo, T, R } = X;
  X.lathe([[1.05, -0.15], [1.12, 0.3], [0.8, 0.7], [0, 0.8]], { smooth: true, nv: 6 });
  for (const q of [1, -1]) { X.use(X.m); Mo.with(T, () => Mo.tube([[q * 0.3, 0.3, 0], [q * 1.0, 0.9, 0], [q * 1.45, 1.7, 0.05], [q * 1.6, 2.3, 0.1]], t => lerp(0.6, 0.08, t ** 1.2), { nu: 10, nv: 8 }));
    X.use(tr); Mo.with(T, () => Mo.tube([[q * 0.35, 0.5, 0.55], [q * 0.95, 1.05, 0.42], [q * 1.4, 1.75, 0.25], [q * 1.6, 2.3, 0.12]], 0.05, { nu: 4, nv: 8 })); }
  X.use(tr); X.lathe([[1.08, -0.12], [1.12, 0.12]]);
  Mo.ball(T([0, 0.3, R * X.sz * 1.12]), 0.12 * X.S, { nu: 6, nv: 4 });
} });
// Soft round flat cap with a rolled brim.
const flatCap = (c, o = {}) => ({ k: 'custom', col: c, kindM: 'velvet', b: 0.5, pad: 0.14, tx: -0.12, tz: o.tz ?? 0.08, ...o, fn(X) {
  X.lathe([[1.04, -0.08], [1.1, 0.1], [1.5, 0.28], [1.55, 0.42], [1.2, 0.6], [0.5, 0.7], [0, 0.72]], { smooth: true, nv: 9 });
  if (o.band) { X.use(o.band); X.lathe([[1.08, -0.06], [1.13, 0.12]]); }
  if (o.plume) W.feather(X, [X.R * 1.1, 0.3, 0], norm([0.5, 0.6, -0.6]), 1.6, o.plume, { w: 0.22 });
} });
// Chaperon: padded roll with a hanging tail.
const chaperon = c => ({ k: 'custom', col: c, kindM: 'wool', b: 0.5, pad: 0.14, tx: -0.1, fn(X) {
  const { M: Mo, T, R } = X;
  X.lathe([[1.04, -0.1], [1.1, 0.4], [0.8, 0.8], [0, 0.85]], { smooth: true, nv: 6 });
  Mo.with(T, () => { Mo.torus([0, 0.1, 0], R * 1.12, 0.24, { sz: X.sz, nu: 18, nv: 6, c: (p, u) => shade(X.m.c, 0.85 + 0.15 * Math.sin(u * 60)) });
    Mo.tube([[R * 1.1, 0.1, -0.2], [R * 1.35, -0.8, -0.3], [R * 1.4, -1.8, -0.2]], t => [0.3 - t * 0.1, 0.06], { nu: 6, nv: 6, up: [1, 0, 0] }); });
} });
// Neckerchief knotted in front.
function kerchief(k, m, o = {}) {
  const { B, M: Mo, H } = k, mm = K.G(m); W.scarf(B, mm, { tail: false, r: o.r ?? 0.013 });
  const p = k.at(1.04, 0, 0.03); Mo.use(mm, 'chest'); Mo.ball(p, 0.013 * H, { nu: 8, nv: 6 });
  for (const q of [1, -1]) Mo.tube([p, k.at(0.95, q * 0.2, 0.022), k.at(0.84, q * 0.32, 0.018)], t => [(0.014 * (1 - t * 0.8)) * H, 0.004 * H], { nu: 6, nv: 4, up: [0, 0, 1] });
}

// ------------------------------------------------------------------ named supporting cast
export function captain(c) {
  const hairC = '#4a3020';
  return {
    skin: '#c08a6c',
    build: K.build('stout', { heads: 5.5, sh: 0.145, chestW: 0.13, chestD: 0.095, belly: 0.05, armR: 0.04, foreR: 0.034 }),
    head: K.face('stout', { ...eyes('blue'), np: 0.2, ntip: 0.15, ntw: 1.15, nw: 0.1, brow: 0.09, er: 0.135, au: 0.46, bags: 1, my: -0.58, mw: 0.25, noseRed: 1.4, brows: { col: hairC, th: 0.48, arch: 0.25, depth: 0.7 } }),
    hair: { style: 'mane', col: hairC, len: 0.5, vol: 0.08, swoop: 0, a0: 1.25, n: 6 },
    beard: { style: 'full', mass: 1, col: hairC, len: 0.7, thick: 0.13, width: 0.58, deep: 0.27, hold: 0.35, taper: 0.75, rest: 0.3, n: 9, stache: 1.5, droop: 0.22, cheekY: -0.22 },
    hat: { k: 'custom', b: 0.5, pad: 0.16, tx: -0.12, fn(X) { // horned sea helm
      X.use(M.metal('#7e828a', { rough: 0.45, wear: 0.7 })); X.lathe([[1.08, -0.1], [1.1, 0.3], [0.85, 0.75], [0.4, 0.98], [0, 1.02]], { smooth: true, nv: 8 });
      X.use(M.metal('#8a6a40', { rough: 0.45 })); X.lathe([[1.12, -0.12], [1.14, 0.14], [1.1, 0.16]]);
      X.M.with(X.T, () => X.M.tube([[0, 0.1, X.R * X.sz * 1.12], [0, 0.75, X.R * X.sz * 0.88], [0, 1.04, 0], [0, 0.75, -X.R * X.sz * 0.88], [0, 0.1, -X.R * X.sz * 1.12]], 0.06, { nu: 5, nv: 12 }));
      X.use(M.horn('#d8ccb0')); for (const q of [1, -1]) X.M.with(X.T, () => X.M.tube([[q * X.R * 0.95, 0.3, 0], [q * (X.R + 0.55), 0.4, 0], [q * (X.R + 0.85), 0.95, 0.1], [q * (X.R + 0.75), 1.45, 0.2]], t => 0.24 * (1 - t) + 0.01, { nu: 8, nv: 8 }));
    } },
    style: { stance: 'hips', gait: 'waddle', fight: 'brute', special: 'haymaker', gesture: 1.3 },
    info: { rest: { bi: 0.2, sm: 0.15, lid: 0.1 }, fidgets: ['_look', 'burp', 'scratch', 'cough', 'yawn'] },
    dress: wear(k => {
      const { B, H } = k, shirt = M.wool('#5e6a58', { wear: 0.7 }), jerkin = M.leather('#6a3a24', { wear: 0.8, rough: 0.7 });
      k.tunic(shirt, { neck: 'crew', depth: 0.1, sleeve: 1.9, sl: { loose: 0.15, baggy: 0.1 }, sk: { hem: 0.3 } });
      k.vest(jerkin, { u0: 0.05, gap: 0.04, open: 0.3, vbot: 0.55, off: 0.014, thick: 0.012, lace: '#2e2018', l0: 0.3, l1: 0.6 });
      k.belt(M.leather('#2e2018'), { u: 0.16, w: 0.1, off: 0.026, buckle: '#a08a50', bs: 1.2, tilt: 0.05 });
      bracers(k, '#3a2618', { off: 0.012 });
      k.pouch('#4a3020', -1.3, 0.08);
      k.pants(M.wool('#4a4036', { wear: 0.7 }), { baggy: 0.12 });
      k.boots(M.leather('#2e241e', { wear: 0.8 }), { t0: 1.3, cuff: '#3e2e24', w: 0.44 });
    }),
  };
}

export function raul(c) {
  const hairC = '#2a2424';
  return {
    skin: '#c89474',
    build: K.build('slim', { heads: 6.3, sh: 0.11, waistW: 0.064, neckLen: 0.045, neck: 0.027 }),
    head: K.face('gaunt', { ...eyes('brown'), jw: 0.38, jr: 0.18, chw: 0.16, chy: -0.92, chz: 0.64, ckw: 0.42, cky: -0.17, np: 0.23, ny: -0.33, ntip: 0.1, nhook: 0.04, nbridge: 0.075, er: 0.135, au: 0.42, my: -0.6, muy: -0.54, mw: 0.23, lipU: 0.04, lipD: 0.05, bags: 1, socketK: 0.3,
      brows: { col: hairC, th: 0.28, arch: 0.55, y: 1.5, slope: 0.3 } }),
    hair: { style: 'slick', col: hairC, quiff: 0.6, front: 0.64, temple: 0.2, side: 0.15 },
    beard: { style: 'stache', col: hairC, stache: 0.5, droop: 0.06, slen: 1.1 },
    pre({ A }) { // sideburns greying at the temples
      const S = K.skull(A); A.M.use(M.hair('#5a5656'), 'head');
      for (const q of [1, -1]) { K.lock(A, [S.at(q * 1.3, 0.45, 0.05), S.at(q * 1.35, 0.15, 0.08), S.at(q * 1.3, -0.25, 0.04)], { w: 0.1, th: 0.05, hold: 0.6 }); K.lock(A, [S.at(q * 1.15, 0.45, 0.04), S.at(q * 1.5, 0.35, 0.085), S.at(q * 2.0, 0.15, 0.07)], { w: 0.1, th: 0.03 }); }
    },
    style: { stance: 'preen', gait: 'preen', fight: 'sloppy', special: 'flourish', flourish: 1, gesture: 1.6 },
    info: { rest: { biL: 0.4, boL: 0.5, boR: 0.2, lid: 0.2, smL: 0.2, smR: -0.1 }, fidgets: ['_look', 'sigh', 'sniff', 'disgusted', 'think_tap'] },
    dress: wear(k => {
      const { B, H } = k, plum = M.damask('#4e2438', '#6e3a54', { scale: 10 }), gold = M.brocade('#7a3a24', '#c89a40', { scale: 12 }), tr = GOLD;
      k.top(gold, { neck: 'high', u0: 0.1, sleeve: 0 });
      frock(k, plum, { gap: 0.22, open: 0.18, vbot: 0.3, trim: tr, cuff: gold, cuffL: 0.25, cuffF: 0.008, hem: 0.3, spread: 0.25, sl: { puff: 0.018, pl: 0.8, gather: 0.004 } });
      W.collar(B, plum, { h: 0.035, flare: 0.01, gap: 0.6, off: 0.014 });
      k.belt(tr, { u: 0.24, w: 0.05, off: 0.022 });
      k.pants(M.velvet('#3a1a2c'), { len: 0.7, puff: 0.02, pl: 0.75, gather: 0.004 });
      hose(k, M.knit('#2e2428', { bump: 0.4 }), 0.6);
      k.shoes(M.leather('#2a1c1c'), { point: 0.5, len: 1.1, buckle: '#c8a040' });
      // a comb and brush tucked in the belt
      const { p } = k.on(0.26, 0.9, 0.03, M.wood('#c8b088')); k.M.box(add(p, [0, 0.02 * H, 0]), [0.006 * H, 0.035 * H, 0.012 * H]);
      k.on(0.26, 1.2, 0.03, M.wood('#5a3a24')); const q = k.at(0.26, 1.2, 0.03); k.M.tube([add(q, [0, -0.03 * H, 0]), add(q, [0, 0.05 * H, 0])], 0.005 * H, { nu: 5, nv: 1 });
      k.M.use(M.fur('#d8c8b0')); k.M.ball(add(q, [0, 0.065 * H, 0]), [0.014 * H, 0.02 * H, 0.014 * H], { nu: 8, nv: 6 });
    }),
  };
}

export function fiddlesworth(c) {
  const hairC = '#2a201c';
  return {
    skin: '#d0a084',
    build: K.build('slim', { heads: 6.1, neckLen: 0.04 }),
    head: { ...eyes('brown'), jw: 0.38, jr: 0.19, chw: 0.17, chy: -0.86, np: 0.2, ntip: 0.11, er: 0.145, au: 0.5, apple: 0.1, brows: { col: hairC, th: 0.3, arch: 0.35 } },
    hair: { style: 'bowl', col: hairC, low: -0.3, front: 0.3, vol: 0.1 },
    hat: flatCap('#5a3a78', { band: GOLD, b: 0.6, pad: 0.2 }),
    style: { stance: 'attendant', gait: 'stiff', ...idle, gesture: 0.9 },
    info: { rest: { bi: 0.35, sm: 0.05 }, fidgets: ['_look', 'cough', '_shift', 'nod'] },
    dress: wear(k => {
      const { B, H } = k, pur = M.damask('#5a3a78', '#7a5a98', { scale: 12 });
      k.tunic(pur, { neck: 'high', off: 0.007, sleeve: 1.95, sl: { off: 0.006, puff: 0.02, pl: 0.6, cuff: GOLD, cuffL: 0.18 }, trim: GOLD, hemTrim: GOLD, sk: { hem: 0.36, flare: 0.045, trimH: 0.08, folds: 10, foldA: 0.005 } });
      W.strip(B, GOLD, 0, { u0: 0.22, u1: 1.12, w: 0.05, off: 0.011 * H });
      W.collar(B, WHITE, { h: 0.025, flare: 0.003, gap: 0.15, off: 0.004 });
      k.belt(M.leather('#2a2030'), { u: 0.22, w: 0.06, off: 0.02 });
      k.hose(M.knit('#a8a4b0', { bump: 0.4 }));
      k.shoes(M.velvet('#4a2e64'), { point: 0.6, len: 1.1 });
    }),
  };
}

export function muffinman(c) {
  const hairC = '#5a3420';
  return {
    skin: '#d8a084',
    build: K.build('stout', { heads: 5.6, belly: 0.06, waistW: 0.145, waistD: 0.115, chestW: 0.125 }),
    head: K.face('stout', { ...eyes('brown'), jw: 0.45, apple: 0.2, np: 0.2, ntip: 0.13, er: 0.14, au: 0.52, my: -0.58, mw: 0.26, smile: 0.04, blushK: 0.3, brows: { col: hairC, th: 0.36, arch: 0.45 } }),
    hair: { style: 'short', col: hairC, vol: 0.08, fringe: false },
    beard: { style: 'goatee', col: hairC, len: 0.3, span: 0.28 },
    pre({ A }) { K.beard(A, { style: 'stache', col: hairC, stache: 0.9, droop: 0.14, slen: 1.2 }); },
    hat: { k: 'chef', col: '#e4ded2', kindM: 'linen', b: 0.55, pad: 0.14, tx: -0.1, tz: 0.06 },
    style: { gait: 'waddle', ...idle, gesture: 1.4, armOut: 0.1 },
    info: { rest: { sm: 0.7, bi: 0.4, bo: 0.3, jaw: 0.08 }, fidgets: ['_look', 'laugh', 'wave', 'thumbs_up'] },
    dress: wear(k => {
      const { B, H } = k, wh = M.linen('#dcd6c8', { wear: 0.3 }), red = M.cloth('#8a2424');
      k.tunic(wh, { neck: 'high', off: 0.006, sleeve: 1.8, sl: { off: 0.006, loose: 0.18, baggy: 0.1, cuff: wh, cuffL: 0.2, cuffF: 0.01 }, sk: { hem: 0.34, off: 0.01, flare: 0.02 } });
      kerchief(k, red, { r: 0.016 });
      k.emblem(red, 'disc', 0.72, 0.55, 0.03, { off: 0.01 });
      k.emblem(M.cloth('#d8c8a0'), 'star', 0.72, 0.55, 0.018, { off: 0.013 });
      W.buttons(B, M.cloth('#b8b0a0'), { as: [-0.3], u0: 0.4, u1: 0.75, n: 3, off: 0.01, r: 0.009 });
      apron(k, M.linen('#e8e2d6', { wear: 0.5 }), { u: 0.26, hem: 0.18, span: 1.25, off: 0.026, flare: 0.05 });
      k.pants(M.check('#5a5a60', '#8a8a90', { scale: 30 }), { baggy: 0.12 });
      k.shoes('#3a2a20', { w: 0.44 });
    }),
  };
}

export function farquaad(c) {
  const hairC = '#16141a';
  return {
    skin: '#d4a084',
    build: { heads: 3.3, leg: 0.24, sh: 0.16, hipW: 0.075, chestW: 0.14, chestD: 0.095, waistW: 0.115, waistD: 0.085, pelW: 0.12, pelD: 0.09, armR: 0.04, foreR: 0.034, wristR: 0.026, legR: 0.06, kneeR: 0.045, calfR: 0.045, ankR: 0.034, neck: 0.055, neckLen: 0.0, arm: 1.05, hand: 1.35, thick: 1.3, foot: 1.4, footW: 1.1, ank: 0.06, trap: 0.7 },
    head: { ...eyes('blue'), cw: 0.74, ch: 0.78, fw: 0.64, jw: 0.52, jy: -0.7, jr: 0.23, chw: 0.34, chr: 0.21, chd: 0.23, chy: -1.0, chz: 0.72, cleft: 1, ckw: 0.44, cky: -0.16, ckr: 0.22, apple: 0.04,
      np: 0.24, ny: -0.34, ntip: 0.11, nbridge: 0.085, nw: 0.085, brow: 0.1, er: 0.135, au: 0.42, al: 0.32, my: -0.62, muy: -0.56, mw: 0.28, lipU: 0.05, lipD: 0.07, neck: 0.5, k: 0.2, ear: 0,
      brows: { col: hairC, th: 0.42, arch: 0.3, slope: 0.5 }, mouth: { toothCol: '#faf6ee' } },
    hair: { style: 'bowl', col: hairC, mat: mat('hair', hairC, { scale: 9, wear: 0, fur: 0.3, rough: 0.3 }), low: -0.7, front: 0.3, vol: 0.14, a0: 0.82, bulge: 0.06, flare: 0.1 },
    style: { stance: 'preen', gait: 'waddle', fight: 'sloppy', special: 'fury', gesture: 1.4, chest: -0.12 },
    info: { rest: { smL: 0.6, smR: 0.2, biL: 0.4, boL: 0.5, biR: -0.3, lid: 0.2 }, heldK: 0.8, fidgets: ['_look', 'laugh', 'disgusted', '_shift'] },
    dress: wear(k => {
      const { B, H } = k, red = M.velvet('#8e1a1c'), blk = M.velvet('#1e1a1e');
      doublet(k, red, { hem: 0.17, flare: 0.05, ws: 1.5, wingM: red, centre: [-0.15, 0.15], sm: red, sl: { cuff: blk, cuffL: 0.3, cuffF: 0.012 }, collar: blk, belt: M.leather('#1e1a1a') });
      k.emblem(M.gold(), 'crown', 0.7, 0.6, 0.03, { off: 0.012 });
      k.gloves(M.leather('#1e1a1a'), { len: 0.2, flare: 0.008 });
      k.hose(M.knit('#8e1a1c', { bump: 0.4 }), { alt: M.knit('#1e1a1e', { bump: 0.4 }) });
      k.boots(M.leather('#1e1a1a'), { t0: 1.3 });
      k.cape(M.velvet('#7a1418'), { hem: 0.06, wide: 0.14, lining: '#1e1a1e', clasp: '#d8a840' });
    }),
  };
}

// ------------------------------------------------------------------ actors
// A bored man in a cardboard ogre costume. The stand-in got the spare, half-painted one.
function boxOgre(c, spare) {
  const green = spare ? '#7e8e34' : '#8c9a2c', board = mat('linen', green, { scale: 10, bump: 0.6, wear: 0.8, rough: 0.85 }), raw = mat('linen', '#9a7a50', { scale: 10, bump: 0.6, wear: 0.8 });
  const tape = mat('cloth', '#b8a888', { rough: 0.6 });
  return {
    skin: '#c89474',
    customHead: (at, C) => {
      const Mo = C.M; Mo.X ||= [];
      const A = blobHead(C, { O: add(at.O, [0, at.S * 0.25, 0]), S: at.S }, [1.3, 1.3, 1.2], 1.25), S = A.S, W_ = A.W;
      const hx = 1.3, hy = 1.25, hz = 1.2, cut = -0.55;
      const dent = p => (spare ? [p[0] + (p[1] > 0 && p[0] > 0 ? -0.12 * S : 0), p[1] - (p[1] > 0 && p[0] > 0 ? 0.2 * S : 0), p[2]] : p);
      // upper box
      Mo.use(board, 'head');
      Mo.box(W_([0, (hy + cut) / 2, 0]), [hx * S, (hy - cut) / 2 * S, hz * S], { b: 0.06 * S, warp: dent, c: p => shade(board.c, 0.9 + 0.15 * K.noise(p[0] * 30, p[1] * 30, p[2] * 30)) });
      if (spare) { Mo.use(raw, 'head'); Mo.box(W_([-hx - 0.005, (hy + cut) / 2, 0]), [0.01 * S, (hy - cut) / 2 * S * 0.97, hz * S * 0.97], { b: 0.005 * S }); Mo.box(W_([0, (hy + cut) / 2, -hz - 0.005]), [hx * S * 0.97, (hy - cut) / 2 * S * 0.97, 0.01 * S], { b: 0.005 * S });
        Mo.use(tape, 'head'); Mo.box(W_([0.3, hy + 0.01, 0]), [0.18 * S, 0.015 * S, hz * 1.01 * S], { b: 0.005 * S }); Mo.box(W_([hx + 0.01, 0.2, 0.2]), [0.015 * S, 0.15 * S, 0.7 * S], { b: 0.005 * S, R: rot(0.6, 0, 0) }); }
      const surf = (x, y, off = 0) => add(A.O, [x, y, hz * S + off]);
      const hinge = W_([0, cut, -hz * 0.8]);
      const { jb } = maskFace(C, surf, { S, ex: 0.58 * S, ey: 0.5 * S, er: 0.3 * S, out: 0.05, skin: board, iris: '#4a3018', au: 0.95, al: 0.75, brow: '#3e4414', hinge, my: -0.6 * S, mw: 0.9 * S, open: 0.45 });
      // dark gap and a flapping lower jaw
      Mo.use(mat('mouth', '#2a0c0a', { rough: 0.8 }), 'head'); Mo.box(W_([0, cut - 0.25, -0.05]), [hx * 0.9 * S, 0.4 * S, hz * 0.9 * S], { b: 0.02 * S });
      Mo.use(board, [jb, 1]); Mo.box(W_([0, (cut - hy) / 2 - 0.04, 0]), [hx * 0.98 * S, (hy + cut) / 2 * S - 0.04 * S, hz * 0.98 * S], { b: 0.05 * S });
      // painted mouth across the seam
      Mo.use(mat('mouth', '#3a100c', { rough: 0.8 }), 'head'); Mo.box(W_([0, cut + 0.14, hz + 0.005]), [0.9 * S, 0.16 * S, 0.01 * S], { b: 0.005 * S });
      Mo.use(mat('mouth', '#3a100c', { rough: 0.8 }), [jb, 1]); Mo.box(W_([0, cut - 0.2, hz * 0.98 + 0.005]), [0.85 * S, 0.13 * S, 0.01 * S], { b: 0.005 * S });
      Mo.use(mat('gloss', '#c05a60', { rough: 0.6 }), [jb, 1]); Mo.ball(W_([0.1, cut - 0.28, hz * 0.98]), [0.4 * S, 0.12 * S, 0.04 * S], { nu: 8, nv: 4 });
      const tooth = (x, y, d, w, z) => { Mo.use(mat('gloss', '#e8e0c8', { rough: 0.6 }), w); Mo.slab([[-0.1 * S, 0], [0.1 * S, 0], [0, d * S]], 0.015 * S, { at: W_([x, y, z]) }); };
      for (let i = 0; i < 7; i++) tooth(lerp(-0.75, 0.75, i / 6), cut + 0.3, -0.2 - (i % 2) * 0.06, 'head', hz + 0.02);
      for (let i = 0; i < 6; i++) tooth(lerp(-0.65, 0.65, i / 5), cut - 0.33, 0.16, [jb, 1], hz * 0.98 + 0.02);
      // nose
      Mo.use(mat('linen', shade(green, 0.85), { scale: 10 }), 'head'); Mo.ball(W_([0, 0.05, hz]), [0.3 * S, 0.22 * S, 0.25 * S], { nu: 10, nv: 6 });
      A.H.skin = board;
      K.ogreEars(A, { at: [hx * 0.95, 0.85, 0], len: 0.8, r: 0.1, bell: 0.28, dir: [1, spare ? 0.1 : 0.6, 0], sag: spare ? 3 : 1, tipCol: green });
      A.spec = {}; return A;
    },
    build: K.build('slim', { heads: 6.0, leg: 0.44, sh: 0.14, hipW: 0.06, chestW: 0.145, chestD: 0.12, waistW: 0.16, waistD: 0.14, pelW: 0.15, pelD: 0.13, belly: 0.025, bellyY: 0.4, bellyS: 0.45, jiggle: 0.012, neckLen: 0.04, neck: 0.03, sq: 2.2, butt: 0, crotch: 0.2 }),
    neckMat: M.knit('#4a5a3a'),
    hands: K.paws({ mat: M.wool(green, { wear: 0.6 }), s: 1.7, n: 4 }),
    style: { gait: spare ? 'bouncy' : 'waddle', ...idle, armOut: 0.3, gesture: spare ? 1.2 : 0.7, lean: spare ? 0 : 0.06 },
    info: { rest: spare ? { bi: 0.8, jaw: 0.2 } : { lid: 0.35, jaw: 0.3, bi: -0.2 }, faceSize: 0.34, eye: [0.6, 0.5, 0, 1], fidgets: spare ? ['_look', 'shrug', 'startle'] : ['yawn', 'sigh', '_shift'] },
    dress: wear(k => {
      const { B, H, M: Mo } = k, sack = M.linen(spare ? '#b8a888' : '#c8bca0', { scale: 8, wear: 0.9 }), sleeve = M.knit(spare ? '#5a5a64' : '#4e5e48', { wear: 0.6 });
      k.top(sack, { neck: 'high', u0: B.u0, off: 0.01, sleeve: 1.95, sm: sleeve, sl: { loose: 0.05 }, folds: 1.5 });
      k.hide(-1, 2);
      Mo.use(sack, 'hips'); Mo.ball([0, B.y(B.u0) + 0.03 * H, 0], [0.13 * H, 0.06 * H, 0.11 * H], { nu: 14, nv: 6 });
      Mo.use(sleeve, 'neck'); Mo.tube([[0, B.y(1.0), 0], [0, B.headO[1] - B.S * 0.5, B.headO[2]]], B.nr * 1.1, { nu: 8, nv: 2 });
      k.vest(M.leather('#5a3a26', { wear: 0.9 }), { u0: a => 0.62 + 0.06 * Math.max(0, Math.cos(a)), gap: 0.16, open: 0.25, vbot: 0.65, vtop: 1.12, off: 0.018, thick: 0.01 });
      k.belt(M.leather('#4a3020'), { u: 0.2, w: 0.08, off: 0.018, tilt: 0.06, buckle: false });
      k.band('arm', M.wool(green), 1.95, { off: 0.015, w: 0.2 });
      if (spare) { // target painted on the belly
        k.emblem(M.cloth('#e0d8c8'), 'disc', 0.45, 0, 0.05, { off: 0.024 }); k.emblem(M.cloth('#a02424'), 'disc', 0.45, 0, 0.036, { off: 0.027 }); k.emblem(M.cloth('#e0d8c8'), 'disc', 0.45, 0, 0.022, { off: 0.03 }); k.emblem(M.cloth('#a02424'), 'disc', 0.45, 0, 0.01, { off: 0.033 });
      } else k.emblem(M.linen('#a89a78', { wear: 0.9 }), 'square', 0.45, -0.6, 0.025, { off: 0.024, rot: 0.3 });
      k.hose(M.knit(spare ? '#3e3a40' : '#4a5040', { bump: 0.4 }));
      k.shoes('#3a2a20');
    }),
  };
}

export function actor(c) {
  if (c.is('ogre', 'standin')) return boxOgre(c, c.is('standin'));
  if (c.is('princess')) return {
    fem: 1, skin: '#dcae94', build: K.build('woman', { heads: 6.0 }),
    head: { ...eyes('green'), apple: 0.16, lipCol: '#b04a50', blushK: 0.35, blush: '#d86070', lidCol: '#6a7a5a', lidK: 0.5, brows: { col: '#8a6a3a', th: 0.2, arch: 0.5 } },
    hair: { style: 'bun', col: '#b09058', vol: 0.08, bunB: 0.0, bunR: 0.3 },
    hat: { k: 'hennin', col: '#6e8a2e', kindM: 'satin', h: 3.0, band: '#c8a040', b: 0.6, tx: -0.3, pad: 0.14 },
    style: { stance: 'prim', gait: 'lady', ...idle, gesture: 1.6, flourish: 1 },
    info: { rest: { sm: 0.4, bi: 0.5, bo: 0.4 }, fidgets: ['_look', 'gasp', 'sigh', '_shift'] },
    dress: wear(k => {
      const gr = M.damask('#6a842e', '#8aa048', { scale: 10, wear: 0.4 }), tr = M.braid('#b89a40', '#d8c070');
      gown(k, gr, { neck: 'square', depth: 0.28, trim: tr, panel: M.satin('#a8a050'), flare: 0.12, gem: false, buckle: false, sl: { bell: 0.04, b0: 1.0 } });
    }),
  };
  const f = folk(c, c.v ? 1 : 0);
  return {
    skin: f.skin, build: K.build(c.v ? 'man' : 'slim', { heads: 6.1 }),
    head: vary(c, { ...f.ey, brows: { col: f.brow, th: 0.3 }, stubble: c.v ? f.hairC : undefined }),
    hair: c.v ? { style: 'short', col: f.hairC } : { style: 'bowl', col: f.hairC, low: -0.4, front: 0.3 },
    hat: c.v ? { k: 'cap', col: '#3a3a40', b: 0.5 } : null,
    style: { ...idle, lean: 0.04 }, info: { rest: { lid: 0.15, sm: -0.05 }, fidgets: ['_look', 'yawn', '_stretch', 'scratch'] },
    dress: wear(k => {
      const { B, H, M: Mo } = k;
      peasant(k, { m: M.wool(c.v ? '#3a3a40' : '#4a5a64', { wear: 0.6 }), sleeve: 1.6, legs: M.wool('#3a3430'), vest: c.v ? M.leather('#3a2c24', { wear: 0.7 }) : null });
      k.gloves(M.leather('#b08a3a', { wear: 0.7 }), { len: 0.25, flare: 0.01 });
      k.pouch('#5a3a22', -1.3, 0.08);
      // coil of rope on the hip
      const p = k.at(0.05, 1.45, 0.035); Mo.use(M.wool('#a08860'), 'hips');
      for (let i = 0; i < 3; i++) Mo.torus(add(p, [i * 0.008 * H, -0.03 * H, 0]), 0.045 * H, 0.006 * H, { R: rot(0, 0, PI / 2), nu: 12, nv: 4 });
    }),
  };
}

// ------------------------------------------------------------------ townsfolk
// Flat painted letter on the belly.
const GLYPH = { S: [[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]], H: [[0, 1], [0, 0], null, [1, 1], [1, 0], null, [0, 0.5], [1, 0.5]], R: [[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5], [1, 0]], E: [[1, 1], [0, 1], [0, 0], [1, 0], null, [0, 0.5], [0.8, 0.5]], K: [[0, 1], [0, 0], null, [1, 1], [0, 0.5], [1, 0]] };
function paintLetter(k, ch, c, u, s) {
  const { B, M: Mo, H } = k, S = s * H, R = B.radii(u)[0], g = GLYPH[ch];
  Mo.use(mat('skin', c, { rough: 0.6, bump: 0.1, sss: 0.2 }));
  const at = (x, y) => B.torso(u + (y - 0.5) * S / B.T, (x - 0.5) * 0.75 * S / R, 0.0025 * H);
  for (let i = 0; i < g.length - 1; i++) { const p = g[i], q = g[i + 1]; if (!p || !q) continue;
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), w = 0.11, nx = -dy / l * w * 1.3, ny = dx / l * w, ex = dx / l * w * 0.8, ey = dy / l * w * 0.8;
    Mo.grid(1, 6, (a, v) => { const sd = a * 2 - 1, pt = at(lerp(p[0] - ex, q[0] + ex, v) + nx * sd, lerp(p[1] - ey, q[1] + ey, v) + ny * sd); return { p: pt, w: B.torsoW(pt) }; }, { flip: true }); }
}

export function townsman(c) {
  const v = c.v;
  if (c.is('noble')) {
    const f = folk(c, 1), jc = pick(JEWEL, v + 1), stout = v === 2;
    return {
      skin: f.skin, build: stout ? K.build('stout', { heads: 5.9, belly: 0.03 }) : K.build(v === 1 ? 'slim' : 'man'),
      head: vary(c, K.face(stout ? 'stout' : v === 1 ? 'gaunt' : 'x', { ...f.ey, brows: { col: f.brow, th: 0.3 } })),
      hair: { style: v === 1 ? 'bowl' : 'mane', col: f.hairC, len: 0.6, low: -0.35, front: v === 1 ? 0.3 : 0.55, vol: 0.08, swoop: 0, n: 6 },
      beard: pick([{ style: 'goatee', col: f.hairC, len: 0.3 }, null, { style: 'short', col: f.hairC, stache: 1 }, { style: 'stache', col: f.hairC }], v),
      hat: pick([tallHat(jc), flatCap(jc, { band: GOLD, plume: '#d8d0c0' }), chaperon(jc), tallHat(jc, GOLD, { h: 0.9 })], v),
      style: { stance: pick(['attendant', undefined, 'hips', 'attendant'], v), gait: stout ? 'waddle' : 'preen', chest: -0.06, ...idle },
      info: { rest: { lid: 0.15, sm: 0.1, bo: 0.2 } },
      dress: wear(k => {
        const { B } = k, m = M.damask(jc, shade(jc, 1.6), { scale: 10 });
        if (v % 2) { robe(k, m, { trim: GOLD, neck: 'v', depth: 0.2, hem: 0.08, bell: 0.035, belt: GOLD, buckle: '#d8a840' }); W.collar(B, M.fur('#6a5040'), { kind: 'fur', drop: 0.14, gap: 0.3, off: 0.014 }); }
        else {
          k.tunic(m, { neck: 'v', depth: 0.22, off: 0.007, sleeve: 1.95, sl: { off: 0.006, loose: 0.15, puff: 0.012, pl: 0.7, cuff: GOLD, cuffL: 0.12 }, trim: GOLD, trimW: 0.05, sk: { hem: 0.3, flare: 0.05 } });
          k.belt(GOLD, { u: 0.2, w: 0.06, off: 0.02 });
          k.hose(M.knit(pick(['#3a3034', '#6a5a48', '#2e3440'], v), { bump: 0.4 })); k.boots('#2e221c', { t0: 1.5 });
        }
        W.necklace(B, '#c8a040', { low: 0.75, r: 0.006, off: 0.03, gem: '#a02030', gr: 0.014 });
      }),
    };
  }
  if (c.is('old')) {
    const hairC = pick(['#c8c4bc', '#9a968e'], v), f = folk(c, v * 2);
    return {
      skin: f.skin, build: K.build('old'),
      head: vary(c, K.face('old', { ...eyes(v ? 'brown' : 'grey'), brows: { col: hairC, th: 0.45, depth: 0.7 } })),
      hair: v ? { style: 'mane', col: hairC, len: 0.6, vol: 0.1, n: 6 } : { style: 'fringe', col: hairC, a0: 0.95, high: 0.45 },
      beard: v ? { style: 'stache', col: hairC, stache: 1.3, droop: 0.2 } : { style: 'full', mass: 1, col: hairC, len: 1.0, width: 0.48, deep: 0.22, hold: 0.3, rest: 0.5, n: 7, stache: 1.3, droop: 0.2 },
      glasses: v ? { col: '#6a5a40' } : null,
      style: { stance: v ? undefined : 'old', gait: 'old', lean: v ? 0.1 : 0, ...idle, gesture: 0.8 }, info: { rest: { sm: 0.1, bi: 0.2, lid: 0.15 }, fidgets: ['_look', 'cough', 'shake_head', 'think_tap'] },
      dress: wear(k => {
        if (v) robe(k, M.wool('#4a3e4a', { wear: 0.5 }), { trim: M.braid('#6a5a40'), hem: 0.06, bell: 0.03 });
        else { peasant(k, { m: M.wool('#6a5a44', { wear: 0.7 }), sleeve: 1.9, hem: 0.3, belt: M.wool('#a08a60'), buckle: false }); shawl(k, M.wool('#4e4a3a', { wear: 0.7 }), { drop: 0.25 }); }
      }),
    };
  }
  if (c.is('waiter')) {
    const f = folk(c, 4);
    return {
      skin: f.skin, build: K.build('slim', { heads: 6.2 }),
      head: vary(c, { ...f.ey, np: 0.19, brows: { col: f.brow, th: 0.28 } }),
      hair: { style: 'slick', col: f.hairC, quiff: 0.6 },
      beard: v ? null : { style: 'stache', col: f.hairC, stache: 0.6, curl: 0.6 },
      style: { stance: 'attendant', gait: 'stiff', ...idle }, info: { rest: { sm: 0.3, bi: 0.1 } },
      dress: wear(k => {
        const { B, H } = k, vest = M.velvet(v ? '#2a2a30' : '#5a1e24');
        k.top(WHITE, { neck: 'high', u0: 0.05, sleeve: 1.95, sl: { loose: 0.12, baggy: 0.1 } });
        k.vest(vest, { u0: 0.12, point: 0.08, gap: 0.02, open: 0.3, vbot: 0.55, off: 0.01, trim: GOLD });
        W.buttons(B, '#c8a040', { a: 0.1, u0: 0.25, u1: 0.5, n: 3, off: 0.014, r: 0.007 });
        W.bow(B, k.at(1.08, 0, 0.015), '#1e1a1e', 0.7, { tails: false });
        k.pants(M.wool('#2a282c'), { baggy: 0.05 });
        apron(k, M.linen('#e0dace', { wear: 0.3 }), { u: 0.22, hem: 0.18, span: 1.1, off: 0.018 });
        k.shoes('#1e1a1a');
      }),
    };
  }
  if (c.is('page')) {
    const f = folk(c, 2), jc = pick(['#3e5a2e', '#2e3e6a'], v);
    return {
      skin: f.skin, build: K.build('teen', { heads: 6.0 }),
      head: vary(c, K.face('teen', { ...f.ey, au: 0.52, brows: { col: f.brow } })),
      hair: { style: 'bowl', col: f.hairC, low: -0.3, front: 0.3 },
      hat: { k: 'toque', col: jc, h: 0.9, flop: 0.2, backz: 0.5, b: 0.6, pad: 0.2, plume: v ? '#d8c8a0' : undefined },
      style: { gait: 'bouncy', ...idle, gesture: 1.2 }, info: { rest: { bi: 0.3, sm: 0.15 } },
      dress: wear(k => {
        const m = M.wool(jc, { wear: 0.3 });
        k.tunic(m, { neck: 'v', depth: 0.2, sleeve: 1.95, sl: { puff: 0.012, pl: 0.6, cuff: GOLD, cuffL: 0.1 }, trim: M.linen('#d0c8b8'), hemTrim: GOLD, sk: { hem: 0.37, flare: 0.045 } });
        W.buttons(k.B, '#c8a040', { u0: 0.35, u1: 0.8, n: 4, off: 0.01 });
        k.belt(M.leather('#3a2a20'), { u: 0.2, off: 0.02 });
        k.hose(M.knit(jc, { bump: 0.4 })); k.shoes('#3a2a20', { point: 0.5 });
      }),
    };
  }
  if (c.is('herald')) {
    const f = folk(c, 0);
    return {
      skin: f.skin, build: K.build('man', { chestW: 0.095 }),
      head: { ...f.ey, jw: 0.42, chw: 0.21, np: 0.2, brows: { col: f.brow, th: 0.32, arch: 0.4 } },
      hair: { style: 'bowl', col: f.hairC, low: -0.3, front: 0.3 },
      beard: { style: 'stache', col: f.hairC, stache: 0.9, curl: 1 },
      hat: flatCap('#7a1a24', { band: GOLD, plume: '#e8e0d0', b: 0.6, pad: 0.2 }),
      style: { stance: 'guard', gait: 'stiff', chest: -0.1, ...idle, gesture: 1.3 }, info: { rest: { bo: 0.3, sm: 0.1 } },
      dress: wear(k => {
        const { B, H } = k, red = M.velvet('#7a1a24'), blue = M.velvet('#26386a');
        k.top(M.wool('#c8b890'), { neck: 'high', u0: 0.1, sleeve: 1.95, sm: blue, sl: { alt: red, puff: 0.015, pl: 0.7, cuff: GOLD, cuffL: 0.15 } });
        // quartered tabard
        for (const a of [0, PI]) for (const q of [1, -1]) k.panel(q > 0 ? red : blue, { a: a + q * 0.45, u0: 0.1, u1: 1.02, w: 0.45, off: 0.012, nu: 4 });
        k.emblem(M.satin('#c8a040', { metal: 0.4 }), 'fleur', 0.65, 0.45, 0.028, { off: 0.016 }); k.emblem(M.satin('#c8a040', { metal: 0.4 }), 'crown', 0.65, -0.45, 0.028, { off: 0.016 });
        const S = k.skirt(red, { u0: 0.22, hem: 0.3, flare: 0.04, off: 0.014, folds: 6, foldA: 0.004, trim: GOLD, trimH: 0.06 });
        for (const a of [-PI / 4 - 0.0, PI * 0.75]) k.skirtPanel(S, blue, { a, w: PI / 4 - 0.01, t1: 0.88 });
        k.belt(GOLD, { u: 0.22, off: 0.024 });
        k.hose(M.knit('#26386a', { bump: 0.4 }), { alt: M.knit('#7a1a24', { bump: 0.4 }) });
        k.boots('#2e221c', { t0: 1.5 });
      }),
    };
  }
  if (c.is('fan')) {
    const f = folk(c, 0), ch = 'SHREK'[v % 5], paint = '#5e8a24';
    return {
      skin: f.skin, build: K.build('stout', { heads: 5.8, belly: 0.05 + (v % 2) * 0.015, bellyY: 0.4, bellyS: 0.38, waistW: 0.135, chestW: 0.125, chestD: 0.095, pec: 0.008 }),
      head: vary(c, K.face('stout', { ...f.ey, brows: { col: f.brow, th: 0.34 } })),
      hair: { col: f.hairC, ...pick([{ style: 'short' }, { style: 'crop' }, { style: 'curly', puff: 0.14 }, { style: 'short', sweep: -0.4 }, { style: 'fringe' }], v) },
      beard: v === 1 ? { style: 'short', col: f.hairC } : v === 3 ? { style: 'goatee', col: f.hairC, len: 0.25 } : null,
      hat: { k: 'custom', b: 0.6, pad: 0.1, tx: -0.2, col: paint, kindM: 'cloth', bone: false, fn(X) { // foam ogre ears on a headband
        X.lathe([[1.0, -0.08], [1.05, -0.06], [1.05, 0.12], [1.0, 0.14]]);
        for (const q of [1, -1]) X.M.with(X.T, () => X.M.tube([[q * X.R * 0.9, 0.05, 0], [q * (X.R + 0.4), 0.35, 0], [q * (X.R + 0.7), 0.6, 0]], t => 0.08 + 0.16 * ss(0.5, 1, t), { nu: 8, nv: 6, cap1: true }));
      } },
      style: { gait: 'bouncy', ...idle, special: 'haymaker', gesture: 1.6, armOut: 0.12 },
      info: { rest: { sm: 0.9, jaw: 0.3, bi: 0.5, bo: 0.4 }, fidgets: ['cheer_once', 'fist_pump', 'wave', 'laugh'] },
      dress: wear(k => {
        paintLetter(k, ch, paint, 0.5, 0.15);
        for (const q of [1, -1]) faceStroke(k.A, paint, [[q * 0.2, -0.24], [q * 0.33, -0.25], [q * 0.46, -0.22]], 0.04);
        k.pants(M.wool(pick(EARTH, v + 2), { wear: 0.6 }), { u1: 0.1, baggy: 0.12 });
        k.belt(M.leather('#4a3020'), { u: 0.08, off: 0.012, tilt: 0.05 });
        k.boots('#3e2c20', { t0: 1.5 });
      }),
    };
  }
  // common
  const f = folk(c, 0), kind = pick(['man', 'stout', 'slim', 'brute', 'man'], v), mc = pick(EARTH, v * 2), vc = pick(EARTH, v * 2 + 3);
  const bld = kind === 'brute' ? K.build('brute', { heads: 6.0, sh: 0.135, chestW: 0.11, chestD: 0.075, waistW: 0.095, waistD: 0.07, pelW: 0.1, armR: 0.034, foreR: 0.03, neck: 0.036, legR: 0.054 }) : kind === 'stout' ? K.build('stout', { heads: 5.9, belly: 0.03, waistW: 0.12, waistD: 0.095 }) : K.build(kind, { heads: 6.1 });
  return {
    skin: f.skin, build: bld,
    head: vary(c, K.face({ stout: 'stout', slim: 'gaunt', brute: 'brute' }[kind] || 'x', { ...f.ey, ...(kind === 'brute' ? { jw: 0.46, neck: 0.42 } : {}), brows: { col: f.brow, th: 0.32 }, stubble: v % 2 ? f.hairC : undefined }), 0.12),
    hair: { col: f.hairC, ...pick([{ style: 'short' }, { style: 'bowl', low: -0.3, front: 0.3 }, { style: 'mane', len: 0.6, part: 0.2, n: 6 }, { style: 'crop' }, { style: 'curly', puff: 0.14 }], v) },
    beard: pick([null, { style: 'short', col: f.hairC }, { style: 'stache', col: f.hairC, droop: 0.15 }, { style: 'full', mass: 1, col: f.hairC, len: 0.4, width: 0.5, deep: 0.22, hold: 0.3, rest: 0, n: 6 }, { style: 'goatee', col: f.hairC, len: 0.25 }], v),
    hat: pick([null, { k: 'cap', col: vc, b: 0.6, pad: 0.2 }, { k: 'straw', col: '#b89a58', band: '#6a3a2a', b: 0.55, pad: 0.18 }, null, null], v),
    style: { stance: pick([undefined, 'hips', undefined, 'crossed', undefined], v), gait: kind === 'stout' ? 'waddle' : kind === 'brute' ? 'heavy' : undefined, ...idle },
    info: { rest: { sm: 0.1 * (v % 3), bi: 0.1 } },
    dress: wear(k => {
      peasant(k, { m: (v % 2 ? M.wool : M.linen)(mc, { wear: 0.7 }), vest: v % 2 === 0 ? M.wool(vc, { wear: 0.7 }) : null, sleeve: pick([1.7, 1.9, 1.3, 1.5, 1.9], v), legs: M.wool(pick(['#5a4c40', '#4a4038', '#6a5c48'], v), { wear: 0.7 }), pouch: v === 2, rag: v === 4 ? 0.01 : 0, hem: pick([0.37, 0.34, 0.38], v) });
      if (v === 3) apron(k, M.leather('#5a3c26', { wear: 0.9 }), { bib: 1, u: 0.24, hem: 0.25, off: 0.03, flare: 0.05 });
      if (v === 1) W.hood(k.B, k.A, M.wool(vc, { wear: 0.7 }));
    }),
  };
}

export function townswoman(c) {
  const v = c.v;
  if (c.is('noble')) {
    const f = folk(c, 2), jc = pick(JEWEL, v);
    return {
      fem: 1, skin: f.skin, build: K.build('woman', { heads: 6.1, ...(v === 2 ? { chestW: 0.086, waistW: 0.072, waistD: 0.058, pelW: 0.1 } : {}) }),
      head: vary(c, { ...FEM, ...f.ey, lipCol: '#a84a50', brows: { col: f.brow } }, 0.1),
      hair: { style: 'bun', col: f.hairC, vol: 0.1, bunB: 0.1, bunR: 0.34, n: 6 },
      hat: pick([hornHat(jc), { k: 'hennin', col: jc, kindM: 'velvet', h: 2.6, band: '#c8a040', b: 0.6, tx: -0.35, pad: 0.16 }, chaperon(jc), { k: 'circlet', b: 0.65, pad: 0.16, gem: '#a02030', tx: -0.15, bone: false }], v),
      style: { stance: pick(['prim', 'lady'], v), gait: 'lady', ...idle }, info: { rest: { sm: 0.15, lid: 0.12 } },
      dress: wear(k => {
        const m = v % 2 ? M.brocade(jc, '#a88440', { scale: 11, vary: 0.5 }) : M.damask(jc, shade(jc, 1.6), { scale: 10 });
        gown(k, m, { neck: pick(['square', 'v', 'scoop'], v), depth: 0.26, panel: v % 2 ? null : M.satin('#b8a888'), flare: 0.13, gem: pick(['#a02030', '#2a6a4a', '#2a4a9a'], v), sl: v % 2 ? { bell: 0.035, b0: 1.1 } : { puff: 0.012, pl: 0.6 } });
      }),
    };
  }
  if (c.is('old')) {
    const hairC = pick(['#c4c0b8', '#a8a49c'], v), f = folk(c, v * 2 + 2);
    return {
      fem: 1, skin: f.skin, build: K.build('woman', { heads: 5.9, hunch: 0.04, waistW: 0.078, waistD: 0.064, chestW: 0.084, pelW: 0.1, belly: 0.012, bust: 0.014 }),
      head: vary(c, { ...FEM, ...eyes('grey'), bags: 1, jowl: 0.1, jw: 0.39, jr: 0.2, np: 0.19, ntip: 0.11, nw: 0.07, er: 0.145, au: 0.42, apple: 0.1, lipU: 0.04, lipD: 0.05, lipCol: '#a06a64', lipK: 0.5, lashes: 0.25, nup: 0, socketK: 0.3, brows: { col: '#8a8680', th: 0.24 } }, 0.08),
      hair: v ? { style: 'crop', col: hairC } : { style: 'bun', col: hairC, vol: 0.12, lift: 0.08, sides: 0.06, bunB: 0.5, bunR: 0.36, front: 0.5 },
      glasses: v ? null : { col: '#8a7a58', r: 1.2 },
      style: { gait: 'old', lean: 0.12, ...idle, gesture: 0.9 }, info: { rest: { sm: 0.25, bi: 0.2 }, fidgets: ['_look', 'shake_head', 'nod', 'cough'] },
      dress: wear(k => {
        const m = M.wool(pick(['#4e4458', '#5a4a3a'], v), { wear: 0.6 });
        const S = k.gown(m, { neck: 'crew', depth: 0.1, sleeve: 1.9, folds: 1.2, sk: { hem: 0.03, flare: 0.1 } });
        k.skirtPanel(S, M.linen('#c8c0b0', { wear: 0.5 }), { w: 0.7, t1: 0.8, off: 0.008 });
        shawl(k, M.wool(pick(['#7a5a4a', '#5a6a5a'], v), { wear: 0.6 }), { drop: 0.4 });
        if (v) headscarf(k, '#cfc6b4');
        k.shoes('#3a2a20');
      }),
    };
  }
  if (c.is('mother')) return {
    fem: 1, skin: '#d8a88c', build: K.build('woman', { heads: 6.1 }),
    head: { ...eyes('brown'), jw: 0.38, apple: 0.15, lipCol: '#a85a58', lipK: 0.7, brows: { col: '#3a2418', th: 0.22 } },
    hair: { style: 'bun', col: '#3e261a', col2: '#5a3a28', vol: 0.13, lift: 0.1, sides: 0.08, bunB: 0.3, bunR: 0.4 },
    style: { stance: 'lady', ...idle, gesture: 1.3 }, info: { rest: { sm: 0.3, bi: 0.25 } },
    dress: wear(k => {
      const m = M.wool('#7a3e3a', { wear: 0.4 }), tr = M.braid('#5a2a28', '#b08a6a');
      k.gown(m, { neck: 'scoop', depth: 0.2, sleeve: 1.9, trim: tr, trimW: 0.04, folds: 1, sk: { hem: 0.03, flare: 0.1 } });
      k.belt(M.leather('#4a2e22'), { u: 0.3, w: 0.05, off: 0.018, buckle: '#a08a50' });
      k.shoes('#3a2a20');
    }),
  };
  const f = folk(c, v ? 1 : 0), mc = pick(['#5a6a7a', '#7a5a3a', '#5e6a48', '#7a4a4a', '#6a5a70'], v);
  return {
    fem: 1, skin: f.skin, build: K.build('woman', { heads: 6.0, waistW: 0.066, ...(v === 1 ? { chestW: 0.088, chestD: 0.064, waistW: 0.08, waistD: 0.066, pelW: 0.104, armR: 0.026 } : {}) }),
    head: vary(c, { ...FEM, ...f.ey, lipCol: '#a85c58', lipK: 0.6, lashes: 0.4, brows: { col: f.brow, th: 0.22 } }, 0.12),
    hair: { col: f.hairC, n: 6, front: 0.5, ...pick([{ style: 'bun', bunB: 0.0, bunR: 0.36, vol: 0.12, lift: 0.08, sides: 0.06 }, { style: 'crop' }, { style: 'mane', len: 1.6, part: 0.1, wave: 0.05 }, { style: 'crop' }], v) },
    style: { stance: pick([undefined, 'hips', 'lady', undefined], v), gait: 'lady', ...idle }, info: { rest: { sm: 0.2 } },
    dress: wear(k => {
      const m = M.wool(mc, { wear: 0.6 });
      if (v === 1) headscarf(k, '#cfc6b4'); if (v === 3) headscarf(k, '#4e6a5a');
      if (v === 2) { k.gown(m, { neck: 'scoop', depth: 0.18, sleeve: 1.8, folds: 1.2, sk: { hem: 0.04, flare: 0.1 } }); k.belt(M.leather('#4a3020'), { u: 0.3, w: 0.05, off: 0.018, buckle: false }); k.shoes('#3a2a20'); }
      else kirtle(k, { m, skirtM: v === 3 ? M.wool('#5a4a3a', { wear: 0.6 }) : m, apron: v === 3 ? false : undefined, sleeve: pick([1.3, 1.5, 1.8, 1.9], v) });
    }),
  };
}

export function child(c) {
  const v = c.v, girl = c.is('girl'), f = folk(c, girl ? 2 : 0);
  const hairC = !girl && !v ? '#4a2e1c' : f.hairC;
  const base = { skin: f.skin, build: K.build('kid', { heads: 4.6 + (v % 2) * 0.2 }), style: { gait: 'bouncy', ...idle, special: 'fury', gesture: 1.4 }, info: { rest: { sm: 0.5, bi: 0.3 }, heldK: 0.7, fidgets: ['_look', 'wave', 'laugh', '_shift'] } };
  if (girl) return {
    ...base, fem: 1,
    head: vary(c, K.face('kid', { ...f.ey, fem: 1, lashes: 0.4, lipCol: '#b86a64', lipK: 0.5, brows: { col: shade(hairC, 0.7), th: 0.2 } }), 0.08),
    hair: { col: hairC, ...pick([{ style: 'pigtails', braids: 1, len: 1.3, tie: '#a03a3a' }, { style: 'mane', len: 0.7, n: 6, fr: { n: 6, low: 0.36, hold: 0.6 } }, { style: 'pony', len: 1.4, tie: '#3a6a8a' }], v) },
    dress: wear(k => {
      const m = M.wool(pick(['#6a7a9a', '#9a6a5a', '#6a8a6a'], v), { wear: 0.4 });
      kirtle(k, { m, hem: 0.16, sleeve: 0.8, apron: v === 1 ? false : undefined });
      hose(k, '#d0c8b8', 0.5);
      if (!v) freckles(k.A, '#b07a58', 10);
    }),
  };
  return {
    ...base,
    head: vary(c, K.face('kid', { ...f.ey, brows: { col: shade(hairC, 0.7), th: 0.24 } }), 0.08),
    hair: { col: hairC, ...pick([{ style: 'short', vol: 0.11 }, { style: 'bowl', low: -0.2, front: 0.3 }, { style: 'curly', puff: 0.15 }], v) },
    dress: wear(k => {
      const m = M.linen(pick(['#6a7a8a', '#8a6a48', '#7a4a3a'], v), { wear: 0.6 });
      peasant(k, { m, hem: 0.32, sleeve: 1.6, vest: v === 1 ? M.wool('#5a4a34') : null, legs: M.wool('#5a4c40', { wear: 0.6 }), len: 1.8, t0: 1.6, buckle: false });
      if (v === 2) freckles(k.A, '#a86a48', 10);
    }),
  };
}
