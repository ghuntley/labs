// The regulars of the Poisoned Apple, pirates, knights and dwarfs.
import * as K from '../../beasts/build/kit.js';
import { GOLD, SILV, WHITE, eyes, gown, robe, hose, coif, tabard, frock, jabot, faceStroke, wart, freckles, limbDecal, dangle, bracers, strap, capelet, overskirt, dags, maskFace, blobHead, backWings, vary, EYE_KEYS } from './common.js';
const { M, W, wear, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, mat, wmix, spline, rot, frame, inF, PI, TAU, rng, ang, clamp, pick } = K;

const mean = { bi: -0.4, bo: 0.2, bz: 0.5, sm: -0.25, lid: 0.12 };
const sly = { smL: 0.55, smR: 0.05, biL: 0.3, boL: 0.4, biR: -0.3, lid: 0.15 };

// Hook (or baton) replacing a hand.
function hookHand(k, s, baton) {
  const { B, M: Mo } = k, P = (x, y, z) => B.handP(s, x, y, z), l = B.hl;
  k.cover['hand' + s] = true;
  Mo.use(M.gold({ rough: 0.35 }), 'hand' + s);
  Mo.tube([P(-0.15, 0, 0), P(0.15, 0, 0), P(0.4, 0, 0)], t => l * lerp(0.3, 0.14, t), { nu: 12, nv: 4, cap0: true, cap1: true });
  Mo.use(M.silver({ rough: 0.25 }), 'hand' + s);
  if (baton) { Mo.use(M.wood('#e8dcc0'), 'hand' + s); Mo.tube([P(0.35, 0, 0), P(2.2, 0, 0.5)], t => l * lerp(0.04, 0.015, t), { nu: 6, nv: 2 }); return; }
  const pts = [P(0.35, 0, 0), P(0.8, 0, 0), P(1.25, 0, 0.1), P(1.4, 0, 0.4), P(1.15, 0, 0.62), P(0.9, 0, 0.55)];
  Mo.tube(pts, t => l * lerp(0.06, 0.012, t ** 1.5), { nu: 8, nv: 16 });
}

export function hook(c) {
  const cond = c.is('conductor'), hairC = '#1e1614';
  return {
    skin: '#c89474',
    build: K.build('man', { heads: 6.0, sh: 0.125, chestW: 0.1, chestD: 0.072, waistW: 0.095, waistD: 0.078, pelW: 0.095, belly: 0.02, armR: 0.03, foreR: 0.025, neck: 0.034, neckLen: 0.03 }),
    head: { ...eyes('dark'), jw: 0.43, jr: 0.22, chw: 0.2, chr: 0.18, chy: -0.88, chz: 0.64, np: 0.24, ny: -0.33, ntip: 0.12, nhook: 0.06, nbridge: 0.08, nw: 0.085, brow: 0.09, er: 0.135, au: 0.44, my: -0.59, muy: -0.53, mw: 0.25, apple: 0.1, ckw: 0.41,
      brows: { col: hairC, th: 0.4, arch: 0.35, slope: 0.4 }, mouth: { toothCol: '#e0d0a0' } },
    hair: { style: 'mane', col: hairC, col2: '#30262a', len: 1.5, vol: 0.1, swoop: 0, a0: 1.15, wave: 0.1, ripple: 0.15, flare: 0.25, flick: 0.12, sideLen: 0.9 },
    beard: { style: 'goatee', col: hairC, len: 0.35, span: 0.3 },
    pre({ A }) { K.beard(A, { style: 'stache', col: hairC, stache: 0.9, curl: 1, slen: 1.4, droop: 0.04 }); },
    hat: { k: 'buccaneer', col: '#2a2226', brim: 2.1, up: 0.8, rotA: 0.6, trim: '#b89040', plume: cond ? '#e8e0d0' : '#c8c0b0', b: 0.5, pad: 0.16, tx: -0.15, tz: 0.08 },
    style: { stance: 'swagger', fight: 'fence', special: 'flourish', flourish: 1, gesture: 1.4 },
    info: { rest: sly, fidgets: ['_look', 'laugh', 'fist_pump', '_shift'] },
    dress: wear(k => {
      const { B, H } = k;
      if (cond) {
        const blk = M.wool('#1e1e24', { wear: 0.1 });
        k.top(WHITE, { neck: 'high', u0: 0.1, sleeve: 0 });
        jabot(k, WHITE, { off: 0.008 });
        W.bow(B, k.at(1.06, 0, 0.02), '#1a1a1e', 0.8, { tails: false });
        frock(k, blk, { gap: 0.25, open: 0.3, trim: M.satin('#2a2a30'), cuff: WHITE, cuffL: 0.08, cuffF: 0.004, hem: 0.22, spread: 0.9, buttons: '#c8a040', sk: { hemY: a => 0.2 * ss(1.8, 0.8, ang(a)) } });
        k.belt(M.satin('#6a1a4a'), { u: 0.25, w: 0.12, off: 0.01, buckle: false });
        k.pants(blk, { baggy: 0.06 }); k.shoes(M.gloss('#141416'));
      } else {
        const pur = M.damask('#5a2468', '#7a3a88', { scale: 10, wear: 0.3 });
        k.top(M.linen('#b8a888', { wear: 0.5 }), { neck: 'v', depth: 0.35, u0: 0.1, sleeve: 0 });
        frock(k, pur, { gap: 0.14, open: 0.28, trim: GOLD, cuff: M.velvet('#3a1848'), cuffL: 0.4, cuffF: 0.016, hem: 0.22, buttons: '#c8a040', collar: pur });
        k.belt(M.leather('#3a2618'), { u: 0.2, w: 0.1, off: 0.012, buckle: '#c8a040', bs: 1.3 });
        strap(k, '#3a2618', { off: 0.022, w: 0.05 });
        k.pants(M.wool('#3a2e2a'), { baggy: 0.1 });
        k.boots(M.leather('#2e2420'), { t0: 1.05, cuff: M.leather('#3a2c26'), cuffL: 0.3, cuffF: 0.022 });
        k.scabbard('#2a201c');
      }
      hookHand(k, 'L', cond);
    }),
  };
}

export function evilqueen(c) {
  return {
    fem: 1, skin: '#dcb4a0',
    build: K.build('woman', { heads: 6.5, sh: 0.105, waistW: 0.056, neckLen: 0.04 }),
    head: { ...eyes('green'), jw: 0.35, jr: 0.17, chw: 0.13, chr: 0.14, chy: -0.87, ckw: 0.42, cky: -0.15, ckr: 0.2, apple: 0.06, fw: 0.59, np: 0.17, ntip: 0.08, nbridge: 0.06, nhook: 0.02, nup: 0, er: 0.15, au: 0.45, tilt: 0.16, socket: 0.4, socketK: 0.3, socketCol: '#6a4a6a',
      lipCol: '#8a1024', lipK: 1, lidCol: '#5a3a6a', lidK: 0.8, lashes: 0.6, blushK: 0.1, smile: 0, brows: { col: '#1a1214', th: 0.2, arch: 0.6, slope: 0.6 } },
    hair: { style: 'bun', col: '#1c1416', col2: '#2e2430', vol: 0.1, lift: 0.12, bunB: 0.9, bunR: 0.42, sy: 1.1, front: 0.55, peak: 0.12 },
    hat: { k: 'crown', b: 0.95, dy: 0.08, s: 0.95, h: 0.2, spike: 0.6, n: 6, alt: 1, orbs: false, col: '#b89848', gems: ['#801020'], tx: -0.1, bone: false },
    style: { stance: 'prim', gait: 'lady', chest: -0.1, head: -0.08, fight: 'magic', special: 'song' },
    info: { rest: { bi: -0.3, bo: 0.4, lid: 0.25, smL: 0.3, smR: -0.1 }, fidgets: ['_look', 'sigh', 'disgusted'] },
    dress: wear(k => {
      const { B, H } = k, wine = M.velvet('#4a1226'), blk = M.damask('#2a1a2a', '#4a2a44', { scale: 10 }), tr = M.trim('#8a6a30', '#c8a050');
      gown(k, wine, { neck: 'v', depth: 0.3, trim: tr, panel: blk, flare: 0.1, gem: '#a01030', sl: { bell: 0.04, b0: 1.1, puff: 0.012, pl: 0.6 }, sk: { train: 0.12, back: 0.3 } });
      W.collar(B, blk, { kind: 'high', h: 0.13, flare: 0.05, gap: 0.9, off: 0.014, inner: '#8a1428', peak: 0.3 });
      k.cape(blk, { hem: 0.03, wide: 0.26, lining: '#7a1428', clasp: '#c8a050', away: 0.18, wrap: 0.12 });
    }),
  };
}

export function rumple(c) {
  const hairC = '#3a2618';
  return {
    skin: '#c89474',
    build: { heads: 4.3, leg: 0.38, sh: 0.13, hipW: 0.065, chestW: 0.105, chestD: 0.075, waistW: 0.095, waistD: 0.072, pelW: 0.1, pelD: 0.075, armR: 0.032, foreR: 0.028, wristR: 0.021, legR: 0.052, kneeR: 0.036, calfR: 0.036, ankR: 0.026, neck: 0.036, neckLen: 0.02, hand: 1.25, thick: 1.2, foot: 1.3 },
    head: { ...eyes('brown'), jw: 0.4, jr: 0.2, chw: 0.17, chr: 0.17, chy: -0.9, chz: 0.68, np: 0.26, ny: -0.34, ntip: 0.13, nhook: 0.05, nw: 0.09, brow: 0.08, er: 0.14, au: 0.45, my: -0.6, muy: -0.54, mw: 0.25, apple: 0.12, ear: 1.15,
      brows: { col: hairC, th: 0.4, arch: 0.4, slope: 0.4 } },
    hair: { style: 'mane', col: hairC, len: 0.6, vol: 0.08, swoop: 0, a0: 1.2 },
    beard: { style: 'short', col: hairC, thick: 0.06, stache: 1, droop: 0.1, cheekY: -0.3 },
    hat: { k: 'buccaneer', col: '#5a4630', brim: 2.6, up: 0.15, band: '#3a2a1c', b: 0.5, pad: 0.14, tx: -0.12 },
    style: { stance: 'sneaky', gait: 'waddle', fight: 'sloppy', special: 'fury', gesture: 1.3 },
    info: { rest: sly, heldK: 0.8, fidgets: ['_look', 'shrug', 'think_tap', 'scratch'] },
    dress: wear(k => {
      const { B, H } = k, shirt = M.linen('#8a4a34', { wear: 0.6 }), vest = M.wool('#6a5a44', { wear: 0.6 });
      k.tunic(shirt, { neck: 'v', depth: 0.25, sleeve: 1.2, sl: { loose: 0.2, baggy: 0.15, cuff: shirt, cuffL: 0.15, cuffF: 0.01 }, sk: { hem: 0.28 } });
      k.vest(vest, { u0: 0.1, gap: 0.08, open: 0.3, off: 0.014, lace: '#2a1e14', trim: M.braid('#4a3c2c') });
      k.belt(M.leather('#3a2618'), { u: 0.2, w: 0.08, off: 0.022, buckle: '#a08a50' });
      k.pants(M.wool('#4a3a2c', { wear: 0.6 }), { len: 1.3, baggy: 0.12 });
      hose(k, '#8a7a60', 1.2);
      k.shoes('#3a2a1e', { point: 0.5, len: 1.1 });
      limbDecal(k, 'arm', 'L', 'heart', 1.6, 0.8, 0.014, M.cloth('#3a5a8a'));
      limbDecal(k, 'arm', 'L', 'disc', 1.6, 0.8, 0.006, M.cloth('#c8a040'), 0.0018);
    }),
  };
}

export function stromboli(c) {
  const hairC = '#2a1e18';
  return {
    skin: '#c08a6a',
    build: K.build('stout', { heads: 5.4, sh: 0.15, chestW: 0.135, chestD: 0.1, waistW: 0.15, waistD: 0.12, belly: 0.06, armR: 0.042, foreR: 0.036, wristR: 0.025, hand: 1.2, neck: 0.048 }),
    head: K.face('stout', { ...eyes('dark'), jw: 0.5, jr: 0.26, cw: 0.76, np: 0.2, ntip: 0.16, ntw: 1.2, nw: 0.11, brow: 0.1, er: 0.13, au: 0.42, mw: 0.27, my: -0.58, neck: 0.5, brows: { col: hairC, th: 0.5, arch: 0.2, slope: 0.5, depth: 0.7 } }),
    hair: { style: 'short', col: hairC, vol: 0.1, fringe: false, front: 0.6 },
    beard: { style: 'full', mass: 1, col: hairC, len: 0.4, thick: 0.12, width: 0.55, deep: 0.25, hold: 0.3, taper: 0.6, rest: 0, n: 8, stache: 1.4, droop: 0.2, cheekY: -0.25 },
    style: { stance: 'brute', gait: 'heavy', fight: 'brute', special: 'haymaker', gesture: 1.3 },
    info: { rest: mean, fidgets: ['_look', 'fist_pump', 'scratch', 'burp'] },
    dress: wear(k => {
      const { B, H } = k;
      k.top(M.linen('#6a5a4a', { wear: 0.7 }), { neck: 'crew', depth: 0.1, u0: 0.0, sleeve: 1.3, sl: { loose: 0.15, baggy: 0.1 } });
      k.vest(M.wool('#3e4a34', { wear: 0.6 }), { u0: 0.05, gap: 0.06, open: 0.35, vbot: 0.5, off: 0.012, trim: M.braid('#7a5a30', '#a88a50') });
      W.buttons(B, '#a88a50', { a: 0.14, u0: 0.25, u1: 0.55, n: 3, off: 0.016, r: 0.009 });
      k.pants(M.wool('#3e3228', { wear: 0.6 }), { baggy: 0.1 });
      k.belt(M.satin('#7a2a24', { rough: 0.7 }), { u: 0.1, w: 0.12, off: 0.02, buckle: false, tilt: 0.06 });
      dangle(k, M.satin('#7a2a24', { rough: 0.7 }), 1.1, 0.18, { u: 0.1, w: 0.02 });
      k.boots(M.leather('#2e221a'), { t0: 1.3, w: 0.44 });
      K.earrings(k.A, '#c8a040', 1.1);
    }),
  };
}

export function horseman(c) {
  return {
    head: null,
    build: K.build('hero', { heads: 6.2, sh: 0.14, chestW: 0.115, chestD: 0.08, waistW: 0.09, waistD: 0.07, armR: 0.034, foreR: 0.028, neck: 0.04, neckLen: 0.0 }),
    style: { stance: 'guard', gait: 'stiff', fight: 'fence', special: 'haymaker', gesture: 1.3 },
    info: { fidgets: ['_shift', 'shrug', '_stretch'] },
    dress: wear((k, C) => {
      const { B, H, M: Mo } = k, iron = M.metal('#3c3c42', { rough: 0.4, wear: 0.7 }), red = M.velvet('#7a1418');
      k.armour(iron, { under: M.mail('#4a4a50'), trim: '#8a6a40', pauldron: { size: 1.15, layers: 3, spike: 1 }, tabard: red, hem: 0.3, gorget: iron });
      k.hide(0, 2);
      // empty collar: a dark hollow where the neck would be
      const top = B.y(B.u1), zc = (B.torso(B.u1, 0)[2] + B.torso(B.u1, PI)[2]) / 2, r = B.nr * 1.5;
      Mo.use(iron, 'chest');
      const cw = (q, a) => [q[0], q[1] - 0.035 * H * Math.max(0, Math.cos(a)) * ss(0, 0.06 * H, q[1]), q[2]];
      Mo.lathe([[r * 2.0, -0.05 * H], [r * 1.5, -0.015 * H], [r * 1.35, 0.02 * H], [r * 1.6, 0.06 * H]], { at: [0, top, zc], nu: Mo.seg(20, 10), smooth: true, nv: 6, warp: cw });
      Mo.use(red, 'chest');
      Mo.lathe([[r * 1.56, 0.06 * H], [r * 1.3, 0.02 * H], [r * 0.9, -0.01 * H]], { at: [0, top, zc], nu: Mo.seg(20, 10), warp: cw });
      Mo.use(mat('gloss', '#050505', { rough: 1 }), 'chest'); Mo.lathe([[r * 0.95, -0.005 * H], [0, -0.005 * H]], { at: [0, top, zc], nu: 12 });
      // an ember in the hollow flickers when he speaks
      const jb = Mo.bone('jaw', 'chest', [0, top, zc]); Mo.info.face = { S: B.S, eyes: [], jaw: [0, top, zc], mouth: { c: [0, top + 0.03 * H, zc], w: r, open: 0.3 }, k: { jaw: 0 } };
      Mo.use(M.glow('#ff6a20', 1.5), [jb, 1]); Mo.ball([0, top + 0.005 * H, zc], [r * 0.5, r * 0.2, r * 0.5], { nu: 8, nv: 4 });
      C.D.info.extra = [(rig, S, P, fig) => { const j = fig.face?.jawNow || 0; S.scale(jb, 0.3 + j * 1.4); }];
      Object.assign(C.D.info, { eyeY: top + 0.08 * H, eyeZ: zc, faceC: [0, top + 0.02 * H, zc], faceSize: 0.16 * H });
      k.cape(M.wool('#1e1c22', { wear: 0.6 }), { hem: 0.1, wide: 0.22, lining: '#6a1018', clasp: '#8a6a40', hemY: s => 0.04 * Math.abs(Math.sin(s * 11)) });
    }),
  };
}

export function redhood(c) {
  return {
    fem: 1, skin: '#dcae94',
    build: K.build('kid', { heads: 4.8 }),
    head: K.face('kid', { ...eyes('grey'), fem: 1, lashes: 0.4, au: 0.5, al: 0.36, lipCol: '#b06060', lipK: 0.6, blushK: 0.2, smile: -0.01, brows: { col: '#4a2a1a', th: 0.22, arch: 0.3, slope: 0.4 } }),
    hair: { style: 'mane', col: '#4a2a1a', len: 0.9, vol: 0.08, swoop: 0, a0: 1.1, fr: { n: 6, low: 0.36, sweep: 0.3 } },
    style: { stance: 'crossed', gait: 'bouncy', fight: 'sloppy', special: 'fury' },
    info: { rest: { bi: -0.45, bz: 0.5, sm: -0.3, lid: 0.2 }, heldK: 0.8, fidgets: ['_look', 'sigh', '_shift'] },
    dress: wear(k => {
      const { B, A } = k, red = M.wool('#8a1a1c', { wear: 0.4 });
      k.gown(M.wool('#4a3a34', { wear: 0.5 }), { neck: 'crew', depth: 0.1, sm: M.linen('#b8ac98'), sleeve: 1.7, folds: 1, sk: { hem: 0.14, flare: 0.08 } });
      hose(k, '#c8c0b0', 0.5); k.boots('#2e221c', { t0: 1.6 });
      k.cape(red, { hem: 0.12, wide: 0.16, wrap: 0.16, span: 2.0, neckSpan: 2.5, clasp: '#3a2a20' });
      capelet(k, red, { drop: 0.16, gap: 0.12, frontK: 0.8 });
      W.hood(B, A, red, { up: true, vol: 0.3, open: 1.0, peak: 0.25, brow: 1.0 });
      freckles(A);
      k.pouch('#4a3020', 1.2, 0.15);
    }),
  };
}

// ------------------------------------------------------------------ witches
export function witch(c) {
  const v = c.v, singer = c.is('singer'), crone = c.is('crone');
  const skin = singer ? '#b8a890' : pick(['#a8a888', '#b0a080', '#9aa088'], v), hairC = singer ? '#6a2a1a' : crone ? '#a8a8a0' : pick(['#5a5048', '#3a3430', '#7a6a58'], v);
  const dressC = singer ? '#6a1a3a' : pick(['#2e2c34', '#34283a', '#2a3230'], v);
  return {
    fem: 1, skin,
    build: K.build('woman', { heads: 6.0, hunch: singer ? 0 : crone ? 0.06 : 0.03, waistW: 0.066, armR: 0.021, foreR: 0.018, hand: 1.1, flen: 1.2, ...(crone ? { chestW: 0.085, waistW: 0.08, waistD: 0.065, pelW: 0.1 } : {}) }),
    head: { iris: '#6a7a20', iris2: '#d0c060', jw: 0.35, jr: 0.17, chw: 0.14, chr: 0.17, chd: 0.2, chy: -0.9, chz: 0.68, ckw: 0.42, cky: -0.16, apple: 0.05, fw: 0.59, np: singer ? 0.22 : 0.28, ny: -0.36, ntip: 0.09, nhook: 0.08, nbridge: 0.07, nw: 0.07, nup: -0.4,
      er: 0.145, au: 0.48, socket: 0.5, socketK: 0.4, socketCol: '#4a3a4a', bags: singer ? 0 : 1, my: -0.62, muy: -0.56, mw: 0.25, lipU: 0.04, lipD: 0.05, lipCol: singer ? '#a01838' : '#5a3a40', blush: '#8a7a50', blushK: 0.2, lidCol: singer ? '#6a3a8a' : '#5a5a48', lidK: 0.6, lashes: singer ? 0.8 : 0.3,
      extra: (s, P) => { s.cap([0, P.chy, P.chz], [0, P.chy + 0.02, P.chz + 0.16], 0.11, 0.07, { k: 0.12 }); const t = P._tip; s.cap(t, [0, t[1] - 0.1, t[2] + 0.06], 0.07, 0.035, { k: 0.05 }); },
      brows: { col: shade(hairC, 0.6), th: 0.24, arch: 0.5, slope: 0.6 }, mouth: { toothCol: '#d8c890', buck: singer ? 0 : 0.4 } },
    hair: singer ? { style: 'updo', col: hairC, tall: 0.4 } : { style: 'mane', col: hairC, len: crone ? 1.6 : 1.3, vol: 0.1, swoop: 0, a0: 1.15, wave: 0.1, ripple: 0.2, flare: 0.3, flick: 0.15, n: 7 },
    hat: singer ? { k: 'witch', col: '#3a1a30', h: 1.6, band: '#a03060', s: 0.8, b: 0.8, dy: 0.2, tz: 0.25, tx: -0.1 } : { k: 'witch', col: dressC, h: 2.4 + v * 0.3, bend: 0.9 + v * 0.3, bx: 0.2 - v * 0.3, brim: 2.0, band: pick(['#4a2a5a', '#5a2a2a', '#3a4a2a'], v), b: 0.5, pad: 0.16, tx: -0.12 },
    handO: { nails: mat('gloss', singer ? '#a01838' : '#2a2a20') },
    style: singer ? { stance: 'swagger', gait: 'lady', fight: 'magic', special: 'song', gesture: 1.3 } : { stance: 'witch', gait: 'old', fight: 'magic', special: 'fury', gesture: 1.3 },
    info: { sss: '#c8c8a0', rest: singer ? sly : { sm: 0.5, bi: -0.4, bo: 0.4, jaw: 0.1, sneer: 0.3 }, fidgets: ['_look', 'laugh', 'sniff', 'beckon'] },
    dress: wear(k => {
      const { B, H, A } = k, m = singer ? M.satin(dressC, { rough: 0.4 }) : M.wool(dressC, { wear: 0.7 });
      if (singer) {
        gown(k, m, { neck: 'v', depth: 0.32, trim: GOLD, flare: 0.07, sleeve: 0, gem: '#30a060', sk: { pow: 1.6 } });
        k.gloves(M.satin('#1e1a22'), { len: 0.9, flare: 0 });
        K.earrings(A, '#d8a840', 1.3);
        return;
      }
      k.gown(m, { neck: 'high', sleeve: 1.8, sl: { loose: 0.2, bell: 0.035, b0: 1.0 }, folds: 1.4, sk: { hem: 0.06, flare: 0.1, rag: 0.04, foldA: 0.014 } });
      hose(k, M.bands('#3a2a40', '#6a6a50', { scale: 30 }), 0.8);
      k.boots(M.leather('#1e1a1a'), { t0: 1.6, point: 0.8, curl: 0.15, len: 1.15 });
      k.belt(M.leather('#3a2a20'), { u: 0.3, off: 0.016, buckle: '#8a8a80' });
      capelet(k, crone ? M.knit('#4a3e48', { wear: 0.7 }) : m, { drop: crone ? 0.2 : 0.13, gap: 0.25, scallop: 0.02 });
      if (crone) { k.pouch('#4a3a28', -1.2, 0.2); W.necklace(B, M.horn('#c8bca0'), { low: 0.8, r: 0.006, off: 0.03, gem: M.horn('#d8ccb0'), gr: 0.014 }); }
      wart(A, 0.08, -0.3, 0.045, shade(skin, 0.7));
    }),
  };
}

// ------------------------------------------------------------------ pirates
export function pirate(c) {
  const v = c.v, peg = c.is('pegleg'), burly = c.is('burly');
  const skin = pick(['#c08a68', '#a87050', '#d0a080', '#7a4c34'], v + (peg ? 1 : burly ? 2 : 0)), hairC = pick(['#2e2018', '#5a3a20', '#1e1814', '#7a4a2a'], v + (peg ? 2 : 0));
  const bald = burly && v % 2 === 0;
  return {
    skin,
    build: burly ? K.build('brute', { belly: 0.03, waistW: 0.13, waistD: 0.1 }) : K.build(peg ? 'man' : 'slim', { heads: 6.0, belly: peg ? 0.015 : 0 }),
    head: vary(c, K.face(burly ? 'brute' : 'gaunt', { ...eyes(pick(EYE_KEYS, v)), ...(peg ? { apple: 0.12, jw: 0.42, jr: 0.22, ntip: 0.13 } : {}), stubble: hairC, stubbleK: 0.4, brows: { col: hairC, th: 0.38, slope: 0.4 }, mouth: { toothCol: '#d8c890' } }), 0.12),
    hair: bald ? null : { style: 'mane', col: hairC, len: 0.8 + v * 0.3, vol: 0.08, swoop: 0, a0: 1.2, wave: 0.08, n: 6 },
    beard: burly ? { style: 'full', mass: 1, col: hairC, len: 0.5, width: 0.52, deep: 0.24, hold: 0.3, rest: 0, n: 7, stache: 1.3, droop: 0.2 } : peg ? { style: 'short', col: hairC, stache: 1.2 } : v % 2 ? { style: 'goatee', col: hairC } : { style: 'stache', col: hairC, droop: 0.2 },
    hat: bald ? null : peg ? { k: 'buccaneer', col: '#3a2e28', brim: 1.9, up: 0.7, b: 0.5, pad: 0.14, tx: -0.12 } : { k: 'bandana', col: pick(['#8a2a24', '#3a4a6a', '#6a5a2a'], v), b: 0.45, pad: 0.12 },
    patch: peg || v === 1 ? { side: v % 2 ? 'L' : 'R', pad: 0.1 } : null,
    style: burly ? { stance: 'brute', gait: 'heavy', fight: 'brute', special: 'haymaker' } : { stance: 'swagger', gait: peg ? 'waddle' : 'swagger', fight: 'fence', special: 'flourish' },
    info: { rest: v % 2 ? mean : sly, fidgets: ['_look', 'scratch', 'laugh', 'burp'] },
    dress: wear(k => {
      const { B, H, M: Mo } = k, shirt = v % 2 ? M.bands('#c8bca4', '#6a3a34', { scale: 22, wear: 0.6 }) : M.linen('#b0a48c', { wear: 0.8 });
      const sashC = pick(['#8a2a24', '#a06a2a', '#3a5a4a'], v + (burly ? 1 : 0));
      if (burly && v % 2 === 0) { k.vest(M.leather('#4a3424', { wear: 0.8 }), { u0: 0.1, gap: 0.3, open: 0.2, off: 0.008, thick: 0.01 }); limbDecal(k, 'arm', 'L', 'cross', 0.6, 1.2, 0.016, M.cloth('#2e3e5a')); }
      else {
        k.tunic(shirt, { neck: 'v', depth: 0.35, sleeve: burly ? 0.6 : 1.5, sl: { loose: 0.2, baggy: 0.2 }, loose: 0.008, folds: 1.5, sk: { hem: 0.4, rag: 0.01 } });
        if (!burly) k.vest(M.wool(pick(['#4a3a2c', '#3a3e4a', '#5a2e2a'], v), { wear: 0.7 }), { u0: 0.12, gap: 0.15, open: 0.25, off: 0.018, lift: u => 0.008 * H * ss(0.9, 0.2, u) });
      }
      k.belt(M.cloth(sashC, { wear: 0.6 }), { u: 0.18, w: 0.13, off: 0.026, buckle: false, side: 0.03 });
      k.belt(M.leather('#2e2018'), { u: 0.18, w: 0.06, off: 0.03, buckle: '#b09050', bs: 1.4, side: -0.04 });
      dangle(k, M.cloth(sashC), 1.2, 0.16, { u: 0.18, w: 0.018, off: 0.03 });
      const legs = M.wool(pick(['#4a4038', '#5a4c3c', '#3a3a40'], v), { wear: 0.8 });
      if (peg) {
        B.shell(legs, { u0: B.u0, u1: 0.22, off: 0.004 * H }); k.hide(-1, 0.17); k.cover.legs = 2;
        B.limb('leg', 'L', legs, { t0: -0.15, t1: 1.6, off: 0.004 * H, rk: 1.12, hem1: 0.006 * H });
        B.limb('leg', 'R', legs, { t0: -0.15, t1: 1.05, off: 0.004 * H, rk: 1.12, cap1: true });
        k.boots(M.leather('#2e241e'), { only: 'L', t0: 1.3, cuff: '#3a2c24' }); k.cover.feet = true;
        const kn = B.legC('R', 1.05), r = B.legR(1.05);
        Mo.use(M.wood('#6a4a2e', { wear: 0.6 }), 'shinR');
        Mo.lathe([[r * 0.3, 0], [r * 0.32, kn[1] * 0.1], [r * 0.4, kn[1] * 0.6], [r * 0.95, kn[1] * 0.9], [r * 1.05, kn[1] * 1.02], [0, kn[1] * 1.02]], { at: [kn[0], 0, kn[2]], nu: 10, cap0: true });
        Mo.use(M.metal('#6a6a70'), 'shinR'); Mo.torus([kn[0], kn[1] * 0.08, kn[2]], r * 0.33, r * 0.08, { nu: 10, nv: 4 }); Mo.torus([kn[0], kn[1] * 0.92, kn[2]], r * 0.98, r * 0.08, { nu: 12, nv: 4 });
      } else {
        k.pants(legs, { len: burly ? 1.5 : 1.8, baggy: 0.15 });
        if (!(burly && v % 2)) k.boots(M.leather('#2e241e', { wear: 0.8 }), { t0: 1.35, cuff: '#3a2c24', cuffL: 0.22 });
      }
      if (burly) { strap(k, '#2e2018', { off: 0.024, w: 0.06 }); bracers(k, '#2e2018'); }
      else k.scabbard('#2a201c', { len: 0.32, hilt: '#a08a50' });
      K.earrings(k.A, '#c8a040', 1);
    }),
  };
}

// ------------------------------------------------------------------ knights
// Closed helm with a visor that lifts when the wearer speaks.
export function helm(C, at, o = {}) {
  const Mo = C.M, r = o.r || [0.95, 1.15, 1.1], A = blobHead(C, at, r, o.k || 1.05), S = A.S, st = K.G(o.m || '#9aa0aa', 'metal'), tr = K.G(o.trim || '#b89848', 'metal');
  const W_ = A.W, snout = o.snout ?? 0.35;
  const P = (a, y, e = 0) => { // y -1.2 .. 1.2
    const t = clamp((y + 1.2) / 2.4), dome = y > 0.2 ? Math.sqrt(Math.max(0, 1 - ((y - 0.2) / 1.05) ** 2)) : 1 - 0.12 * ss(-0.6, -1.2, y) + (o.flare ?? 0.1) * ss(-1.0, -1.25, y);
    const f = Math.max(0, Math.cos(a)), sn = snout * f ** 3 * gauss(y + 0.35, 0.6);
    return [Math.sin(a) * (r[0] * dome + e), y + (o.peak || 0) * ss(0.5, 1.25, y), Math.cos(a) * (r[2] * dome + e) + sn];
  };
  const hinge = W_([0, 0.1, 0]), mc = W_(P(0, -0.5));
  const { jb } = maskFace(C, (x, y) => add(mc, [x, y, 0]), { S, eyes: false, hinge, my: 0, mw: 0.4 * S, open: -0.3 });
  const shell = (a0, a1, y0, y1, e, w, m, nu, nv, full) => { Mo.use(m, w); Mo.grid(nu, nv, (u, v) => { const a = lerp(a0, a1, u), y = lerp(y0, typeof y1 === 'function' ? y1(a) : y1, v); return { p: W_(P(a, y, e)), uv: [a * S, y * S] }; }, { wrap: !!full }); };
  const nu = Mo.seg(24, 12);
  shell(-PI, PI, 0.14, 1.25, 0, 'head', st, nu, Mo.seg(8, 4), true);                 // skull
  shell(1.15, TAU - 1.15, -1.25, 0.25, 0, 'head', st, Mo.seg(14, 8), 5);             // back and cheeks
  shell(-1.2, 1.2, -1.25, 0.25, -0.08, 'head', mat('gloss', '#0a0a0c', { rough: 1 }), 8, 3); // dark inside
  shell(-1.25, 1.25, -1.2, 0.0, 0.05, [jb, 1], st, Mo.seg(14, 8), 6);              // visor
  shell(-1.25, 1.25, -0.05, 0.0, 0.06, [jb, 1], tr, Mo.seg(14, 8), 1);
  shell(-PI, PI, 0.13, 0.22, 0.04, 'head', tr, nu, 1, true);
  if (o.eyes) { Mo.use(M.glow(o.eyes, 2), 'head'); for (const q of [1, -1]) Mo.ball(W_(P(q * 0.4, 0.07, -0.05)), [0.12 * S, 0.05 * S, 0.05 * S], { nu: 6, nv: 4 }); }
  if (Mo.detail > 0.4) { Mo.use(mat('gloss', '#0a0a0c', { rough: 1 }), [jb, 1]); for (let i = 0; i < 3; i++) for (const q of [1, -1]) Mo.ball(W_(P(q * (0.3 + i * 0.22), -0.5, 0.05)), [0.04 * S, 0.16 * S, 0.04 * S], { nu: 5, nv: 3 }); }
  Mo.use(tr, 'head'); for (const q of [1, -1]) Mo.ball(W_(P(q * 1.25, 0.1, 0.06)), 0.1 * S, { nu: 6, nv: 4 });
  Mo.tube([0.25, 0.5, 0.9, 1.22].map(y => W_(P(0, y, 0.03))).concat([0.9, 0.5, 0.0, -0.8].map(y => W_(P(PI, y, 0.03)))), 0.05 * S, { nu: 5, nv: 14 });
  if (o.horns) for (const q of [1, -1]) { Mo.use(K.G(o.horns, 'horn'), 'head'); Mo.tube([[q * 0.8, 0.4, 0], [q * 1.5, 0.5, 0.1], [q * 1.8, 1.1, 0.3], [q * 1.6, 1.7, 0.5]].map(W_), t => (0.24 * (1 - t) + 0.01) * S, { nu: 8, nv: 8 }); }
  if (o.plume) { const X = { A, M: Mo, S, T: W_, use: m => Mo.use(m, 'head') }; for (let i = 0; i < 3; i++) W.feather(X, [0, 1.15, 0], norm([(i - 1) * 0.3, 1, -0.4]), 1.8, o.plume, { bend: [0, -0.6, -0.6], w: 0.3, spring: i === 0 }); }
  A.spec = {}; A.H.P = {};
  return A;
}

export function knight(c) {
  const v = c.v, evil = c.is('evil'), squire = c.is('squire');
  if (squire) {
    const hairC = pick(['#2a1e18', '#6a4424', '#8a6a3a'], v);
    return {
      skin: pick(['#c89474', '#d8a888', '#a87050'], v), build: K.build('man', { heads: 6.1 }),
      head: vary(c, { ...eyes(pick(EYE_KEYS, v)), brows: { col: hairC, th: 0.3 } }),
      hair: { style: 'mane', col: hairC, len: 0.6, part: 0.2, swoop: 0.08, n: 7 },
      beard: v === 0 ? { style: 'goatee', col: hairC, len: 0.25 } : null,
      pre: v === 0 ? ({ A }) => K.beard(A, { style: 'stache', col: hairC, stache: 0.8, droop: 0.15 }) : null,
      style: { stance: 'guard', gait: 'stiff', fight: 'sloppy' }, info: { rest: { bi: 0.3, sm: 0.1 } },
      dress: wear(k => {
        const { B } = k, q = M.quilt(pick(['#6a6450', '#5a4a40', '#4a5060'], v), { scale: 12 });
        k.tunic(q, { neck: 'high', sleeve: 1.95, off: 0.008, sl: { off: 0.008, loose: 0.15 }, sk: { hem: 0.34, off: 0.012 } });
        W.pauldrons(B, M.metal('#9aa0aa'), { size: 0.9 }); W.limbPlates(B, M.metal('#9aa0aa'), { upper: false, thighs: false });
        k.belt(M.leather('#3a2a20'), { u: 0.2, off: 0.022 }); k.pants(M.wool('#4a4038')); k.boots('#3a2a20', { t0: 1.5 });
        k.gloves('#4a3424');
      }),
    };
  }
  const st = evil ? M.metal('#44444c', { rough: 0.42, wear: 0.8 }) : M.metal('#a0a4ac', { rough: 0.35, wear: 0.4 }), tr = evil ? '#6a5a48' : '#c0a050';
  const cloth = evil ? M.wool(pick(['#5a1a1c', '#2a2630'], v), { wear: 0.7 }) : M.wool(pick(['#2a3a6a', '#2e4478', '#34406a'], v), { wear: 0.4 });
  return {
    customHead: (at, C) => helm(C, at, evil ? { m: st, trim: tr, snout: 0.5, peak: 0.3, eyes: '#ff5020', horns: v % 2 ? null : '#b8ac94' } : { m: st, trim: tr, plume: v === 1 ? '#c8c8d0' : null }),
    build: K.build('hero', { heads: 6.2, sh: 0.135, waistW: 0.085, waistD: 0.065, chestW: 0.11, chestD: 0.078 }),
    style: evil ? { stance: 'brute', gait: 'heavy', fight: 'brute', special: 'haymaker' } : { stance: 'guard', gait: 'stiff', fight: 'fence', special: 'flourish' },
    info: { fidgets: ['_look', '_shift', 'nod'] },
    dress: wear(k => {
      const { B, H } = k;
      k.armour(st, { under: M.mail(evil ? '#55555c' : '#8a8e96'), trim: evil ? undefined : tr, pauldron: evil ? { size: 1.15, layers: 3, spike: 1 } : { size: 1.05 }, belt: false, plate: { faulds: 0 } });
      // mail at the neck so no gap shows under the helm
      k.M.use(M.mail(evil ? '#55555c' : '#8a8e96'), wmix(k.M.w('neck'), k.M.w('head'), 0.5)); k.M.tube([[0, B.y(1.05), 0], [0, B.headO[1] - B.S * 0.6, B.headO[2]]], B.nr * 1.5, { nu: 10, nv: 2 });
      tabard(k, cloth, { trim: evil ? undefined : GOLD, hem: 0.3, off: 0.036 });
      if (evil) k.emblem(M.cloth('#a89a80'), 'diamond', 0.65, 0, 0.03, { off: 0.04 });
      else { k.emblem(M.satin('#c8a040', { metal: 0.4 }), 'disc', 0.65, 0, 0.036, { off: 0.039 }); k.emblem(cloth, 'disc', 0.65, 0.08, 0.028, { off: 0.042 }); }
      if (evil && v % 2) k.cape(M.wool('#24222a', { wear: 0.7 }), { hem: 0.15, hemY: s => 0.04 * Math.abs(Math.sin(s * 10)) });
    }),
  };
}

// ------------------------------------------------------------------ dwarfs
export function dwarf(c) {
  const v = c.v, nanny = c.is('nanny'), cherub = c.is('cherub');
  const hairC = nanny ? '#7a6a5a' : pick(['#3a2618', '#6a3a1c', '#2a2220'], v);
  return {
    skin: nanny ? '#c89478' : pick(['#c08a6c', '#cc9a7c', '#b07a5c'], v),
    build: K.build('dwarf'),
    head: { ...eyes(nanny ? 'blue' : 'brown'), cw: 0.78, fw: 0.68, jw: 0.46, jr: 0.25, chw: 0.22, chr: 0.19, apple: 0.2, ckw: 0.42, np: 0.2, ny: -0.32, ntip: 0.17, ntw: 1.15, nw: 0.11, nbridge: 0.09, brow: 0.09, er: 0.14, ex: 0.31, au: nanny ? 0.55 : 0.44, my: -0.6, muy: -0.54, mw: 0.26, neck: 0.46, blushK: 0.25, noseRed: 1.2, bags: nanny ? 1 : 0, ear: 1.15,
      brows: { col: hairC, th: 0.5, arch: nanny ? 0.4 : 0.2, slope: nanny ? -0.2 : 0.6, depth: 0.8 } },
    hair: cherub ? { style: 'curly', col: '#c8a050', puff: 0.16, r: 0.2 } : nanny ? { style: 'crop', col: hairC } : { style: 'short', col: hairC, vol: 0.1 },
    beard: { style: 'full', mass: 1, col: hairC, len: nanny ? 0.5 : 0.8, thick: 0.13, width: 0.58, deep: 0.26, hold: 0.3, taper: 0.8, rest: 0.3, n: 8, stache: 1.4, droop: 0.2, cheekY: -0.25 },
    hat: nanny ? { k: 'bonnet', col: '#c8a0b0', kindM: 'linen', puff: 0.22 } : cherub ? { k: 'circlet', b: 1.4, dy: 0.6, s: 2.2, th: 0.06, col: '#e8c050', tx: 0.1, bone: false } : v === 1 ? { k: 'cap', col: '#3e4a34', b: 0.5 } : v === 2 ? { k: 'helmet', style: 'kettle', col: '#6a6a70', b: 0.55 } : { k: 'cap', col: '#2e3a2a', b: 0.5, slouch: 0.2 },
    style: nanny ? { gait: 'waddle', gesture: 1.3, fight: 'sloppy', special: 'fury' } : cherub ? { stance: 'floaty', gait: 'waddle', special: 'fury' } : { stance: 'brute', gait: 'waddle', fight: 'brute', special: 'fury', armOut: 0.15 },
    info: { rest: nanny ? { sm: 0.6, bi: 0.5, bo: 0.3 } : cherub ? { sm: -0.3, lid: 0.3 } : mean, heldK: 0.75, fidgets: nanny ? ['wave', '_look', 'nod'] : ['_look', 'fist_pump', 'scratch'] },
    dress: wear((k, C) => {
      const { B, H } = k;
      if (cherub) {
        const wh = M.linen('#e4ded4', { wear: 0.1 });
        k.tunic(wh, { neck: a => 0.85 + 0.22 * Math.sin(a), sleeve: 0, loose: 0.01, folds: 1.5, sk: { hem: 0.2, flare: 0.05 } });
        k.belt(GOLD, { u: 0.22, off: 0.024, buckle: false });
        backWings(k, '#ece8e0', { s: 0.36, n: 7 });
        return;
      }
      const shirt = M.linen(nanny ? '#b8ac90' : '#8a7c68', { wear: 0.6 }), vest = M.wool(nanny ? '#6a2e34' : pick(['#5a2a2a', '#3e3a44', '#4a3a28'], v), { wear: 0.6 });
      k.top(shirt, { neck: 'crew', depth: 0.1, u0: 0.05, sleeve: 1.7, sl: { loose: 0.15, baggy: 0.1 } });
      k.vest(vest, { u0: 0.05, gap: 0.05, open: 0.3, off: 0.014, thick: 0.01 });
      k.pants(M.wool('#4a3a2c', { wear: 0.6 }), { baggy: 0.12 });
      k.belt(M.leather('#2e2018'), { u: 0.12, w: 0.1, off: 0.024, buckle: '#a08a50' });
      k.boots(M.leather('#3a2a1e'), { t0: 1.4, w: 0.46 });
      if (!nanny) { bracers(k, '#2e2018', { off: 0.012 }); if (v !== 1) strap(k, '#2e2018', { off: 0.026, w: 0.06 }); }
    }),
  };
}
