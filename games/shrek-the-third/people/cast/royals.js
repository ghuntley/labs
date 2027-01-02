// Merlin, Queen Lillian, the princesses and the stepsisters.
import * as K from '../../beasts/build/kit.js';
import { GOLD, SILV, ERMINE, eyes, gown, robe, hose, skirtEmblem, faceStroke, limbDecal, tornSleeve, dangle, bracers, strap, capelet, overskirt, headBow } from './common.js';
const { M, W, wear, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, mat, wmix, spline, rot, frame, inF, PI, TAU, rng, ang, clamp } = K;

const princess = o => K.build('woman', { heads: 6.0, waistW: 0.058, waistD: 0.046, pelW: 0.09, neckLen: 0.028, ...o });
const pretty = o => ({ lipCol: '#b85a5a', neck: 0.32, au: 0.5, ...o });
const battle = (D, rest = { bi: -0.35, bz: 0.4, sm: 0.1, lid: 0.1 }) => { D.style = { ...D.style, stance: 'hips', gait: 'walk', stride: 1.05, arms: 1 }; D.info = { ...D.info, rest }; return D; };
const torn = (h = 0.03) => ({ rag: h });

// ------------------------------------------------------------------ Merlin
export function merlin(c) {
  const white = '#d6d2c8';
  return {
    skin: '#d4a084',
    build: { heads: 4.6, leg: 0.4, sh: 0.13, hipW: 0.065, chestW: 0.11, chestD: 0.08, waistW: 0.12, waistD: 0.095, pelW: 0.115, pelD: 0.09, belly: 0.03, hunch: 0.025, armR: 0.032, foreR: 0.027, wristR: 0.02, legR: 0.055, kneeR: 0.036, calfR: 0.036, ankR: 0.026, neck: 0.038, neckLen: 0.01, hand: 1.2, thick: 1.2, foot: 1.2 },
    head: K.face('old', { ...eyes('blue'), cw: 0.76, ch: 0.82, cy: 0.2, fw: 0.65, jw: 0.42, jr: 0.23, jowl: 0.16, apple: 0.17, ckw: 0.4, cky: -0.22, np: 0.2, ny: -0.32, ntip: 0.15, ntw: 1.15, nw: 0.1, nbridge: 0.08, er: 0.14, au: 0.5, al: 0.34, brow: 0.08, ear: 1.25, earOut: 0.6, blushK: 0.25, noseRed: 1.2, smile: 0.02,
      brows: { col: white, th: 0.6, arch: 0.3, y: 1.5, x1: 1.9, depth: 1.1, slope: -0.2 } }),
    glasses: { col: '#a89878', r: 1.3, fwd: 1.7, th: 0.9 },
    hair: { style: 'custom', col: white, fn(X, L) {
      const { A, K: S, R, lc } = X;
      L.cap(A, { a0: 1.3, a1: TAU - 1.3, line: a => lerp(-0.45, -0.8, ss(1.4, 2.6, ang(a))), bMax: a => lerp(0.25, 0.1, ss(1.5, 3, ang(a))), vol: (a, b, t) => 0.12 * Math.sin(t * PI) + 0.02, noTuck: true });
      for (const k of [1, -1]) { // wild tufts over the ears
        const m0 = S.at(k * 1.75, 0.05, 0.14); X.M.ball(A.W(m0), [0.24 * A.S, 0.3 * A.S, 0.42 * A.S], { nu: 10, nv: 8, k: d => 1 + 0.15 * Math.sin(d[1] * 9 + d[2] * 7), c: (p, d) => shade(X.c, 0.8 + 0.2 * d[1]) });
        for (let i = 0; i < 9; i++) { const a = k * (1.4 + (i % 5) * 0.16), b = 0.2 - (i % 3) * 0.14, p = S.at(a, b, 0.05), d = norm([k, 0.35 - (i % 3) * 0.4 + R() * 0.2, -0.3 - R() * 0.4]), L_ = 0.38 + R() * 0.18;
          L.lock(A, [p, madd(p, d, L_ * 0.55), add(madd(p, d, L_), [0, -0.15, -0.05])], { w: 0.18, th: 0.12, ...lc(0.9 + 0.2 * R()), soft: 0.5 }); }
      }
      for (let i = 0; i < 8; i++) { const a = PI + (i - 3.5) * 0.2, aa = a > PI ? a - TAU : a; L.lock(A, [S.at(aa, 0.1, 0.05), S.at(aa, -0.3, 0.16), add(S.at(aa, -0.7, 0.18), [0, -0.25, 0])], { w: 0.22, th: 0.1, ...lc(0.9 + 0.15 * R()) }); }
      const t = S.at(0, 1.45, -0.02); // the single sprout on top
      for (let i = 0; i < 4; i++) { const a = i * 1.6; L.lock(A, [t, add(t, [Math.sin(a) * 0.04, 0.18, Math.cos(a) * 0.04]), add(t, [Math.sin(a) * 0.14, 0.3, Math.cos(a) * 0.14 + 0.05])], { w: 0.06, th: 0.04, ...lc(1), soft: 0.3 }); }
    } },
    beard: { style: 'long', mass: 1, col: white, len: 4.0, width: 0.56, thick: 0.12, deep: 0.26, taper: 0.8, hold: 0.45, n: 14, rest: 0.85, stache: 1.7, droop: 0.3, slen: 1.3, cheekY: -0.1, wave: 0.1 },
    style: { gait: 'old', lean: 0.08, crouch: 0.02, fight: 'magic', special: 'song', gesture: 1.3, float: 1, stride: 0.9, armOut: 0.1 },
    info: { rest: { sm: 0.3, bi: 0.3 }, fidgets: ['_look', 'think_tap', 'scratch', 'yawn', 'shrug'] },
    dress: wear(k => {
      const rb = M.damask('#2c3648', '#46526a', { scale: 9, wear: 0.5, rough: 0.85, vary: 0.5 }), tr = M.braid('#5a4c3a', '#8a7654');
      robe(k, rb, { trim: tr, bell: 0.05, flare: 0.07, hem: 0.04, belt: M.wool('#7a6448'), front: false, shoes: '#4a3424' });
      dangle(k, M.wool('#7a6448'), 0.5, 0.18, { round: 1, w: 0.008, u: 0.3, off: 0.035, away: 0.06 });
      dangle(k, M.wool('#7a6448'), 0.65, 0.14, { round: 1, w: 0.008, u: 0.3, off: 0.035, away: 0.06 });
      W.hood(k.B, k.A, rb);
    }),
  };
}

// ------------------------------------------------------------------ Lillian
export function lillian(c) {
  const mourn = c.is('mourning'), war = c.is('battle');
  const D = {
    fem: 1, skin: '#d8a888',
    build: K.build('woman', { heads: 6.1, chestW: 0.084, chestD: 0.06, waistW: 0.068, waistD: 0.054, pelW: 0.098, armR: 0.024, bust: 0.02 }),
    head: { ...eyes('blue'), jw: 0.39, jr: 0.2, chw: 0.16, chr: 0.155, chy: -0.84, ckw: 0.41, cky: -0.17, apple: 0.12, np: 0.17, ntip: 0.095, nbridge: 0.065, nhook: 0.02, nup: 0, er: 0.15, au: 0.46, al: 0.33, mw: 0.225, lipU: 0.05, lipD: 0.062, lipCol: war ? '#b02a48' : '#a85a58', bags: 1, jowl: 0.06, socketK: 0.2, lashes: 0.4, lidCol: '#8a7080', lidK: 0.3,
      brows: { col: '#6e5234', th: 0.2, arch: 0.4 } },
    hair: { style: 'custom', col: '#9a7a50', col2: '#b89868', fn(X, L) {
      const { A, K: S, M: Mo, c: hc } = X;
      L.combed(X, { vol: 0.18, lift: 0.26, sides: 0.16, to: [PI, -0.25], front: 0.56, side: 0.1 });
      // netted chignon
      const at = S.at(PI, -0.35, 0.32), r = [0.62, 0.46, 0.4];
      Mo.ball(A.W(at), mul(r, A.S), { nu: Mo.seg(16, 8), nv: Mo.seg(10, 6), c: (p, d) => shade(hc, 0.8 + 0.25 * d[1]) });
      if (Mo.detail > 0.45) { Mo.use(mourn ? M.cloth('#1a1a1e') : M.gold({ rough: 0.5 }), 'head');
        for (let i = 0; i < 6; i++) for (const k of [1, -1]) Mo.tube(t => { const a = i / 6 * TAU + k * t * 2.2, b = lerp(-1.2, 1.2, t); return A.W(add(at, [Math.sin(a) * Math.cos(b) * r[0] * 1.03, Math.sin(b) * r[1] * 1.03, Math.cos(a) * Math.cos(b) * r[2] * 1.03])); }, 0.012 * A.S, { nu: 3, nv: 10 }); }
    } },
    hat: { k: 'crown', b: 1.0, dy: 0.1, s: 1.0, h: 0.14, spike: 0.3, n: 8, alt: 1, tx: -0.05, dz: 0.08, bone: false, col: mourn ? '#8a8c94' : '#d8b048', gems: mourn ? ['#202028'] : undefined },
    style: { stance: 'prim', gait: 'lady', fight: 'kungfu', special: 'haymaker', chest: -0.06 },
    info: { rest: mourn ? { bi: 0.6, bo: -0.4, sm: -0.4, lid: 0.2 } : { sm: 0.2, lid: 0.08 }, fidgets: ['_look', '_shift', 'nod'] },
    dress: wear(k => {
      const { B, H, A } = k;
      const m = mourn ? M.damask('#2a2c34', '#3e404a', { scale: 7 }) : M.brocade('#6e3018', '#b07a34', { scale: 12, vary: 0.6 });
      const tr = mourn ? M.braid('#1c1c22', '#4a4a54') : GOLD;
      const S = gown(k, m, { neck: 'v', depth: 0.28, trim: tr, flare: 0.11, gem: mourn ? '#303038' : '#2a8a5a', low: 0.92, tilt: 0.12, sk: war ? { hem: 0.07 } : {} });
      W.strip(B, tr, 0, { u0: 0.3, u1: 0.84, w: 0.05, off: 0.009 * H });
      W.buttons(B, mourn ? '#55555c' : '#d8a840', { u0: 0.4, u1: 0.78, n: 6, off: 0.013, r: 0.006 });
      k.skirtPanel(S, tr, { w: 0.05 });
      dangle(k, tr, 0, 0.2, { u: 0.2, off: 0.03, w: 0.01, end: mourn ? '#55555c' : '#d8a840' });
      if (mourn) { // dark veil falling behind
        const S2 = K.skull(A), Mo = k.M, v = M.cloth('#1e1e24', { sheen: 0.6 }); Mo.use(v, 'head');
        for (const s of [0, 1]) Mo.grid(Mo.seg(20, 8), Mo.seg(8, 4), (u, t) => { const a = lerp(1.7, TAU - 1.7, u), p0 = S2.at(a, lerp(1.1, 0.2, Math.min(1, t * 2.5)), 0.32 - s * 0.03), r = lerp(1.05, 1.35, t) - s * 0.03 + 0.06 * Math.sin(u * 30) * t; const p = t < 0.4 ? p0 : mix(p0, [Math.sin(a) * r, -1.9, -0.45 + Math.cos(a) * r * 1.1], (t - 0.4) / 0.6); p[2] -= 0.25 * Math.sin(t * PI); return { p: A.W(p), w: wmix(Mo.w('head'), Mo.w('chest'), ss(0.4, 1, t) * 0.7), c: s ? shade(v.c, 0.6) : v.c }; }, { flip: !s });
      }
      if (war) {
        for (const q of [1, -1]) faceStroke(A, '#9a2a40', [[q * 0.18, -0.21], [q * 0.3, -0.225], [q * 0.44, -0.2]], 0.035);
        hose(k, '#3a2a24', 0.8);
      }
    }),
  };
  return war ? battle(D) : D;
}

// ------------------------------------------------------------------ Snow White
export function snow(c) {
  const war = c.is('battle');
  const D = {
    fem: 1, skin: '#ecc4ae',
    build: princess({ heads: 6.0 }),
    head: pretty({ ...eyes('dark'), jw: 0.37, jr: 0.2, chy: -0.8, apple: 0.16, lipCol: '#a81c2c', lipK: 1, lipU: 0.065, lipD: 0.08, blushK: 0.25, blush: '#e07080', lashes: 0.6, lidCol: '#8a6a8a', lidK: 0.35, brows: { col: '#1e1614', th: 0.2, arch: 0.5 } }),
    hair: { style: 'mane', col: '#1c1616', col2: '#2e2628', len: 0.7, vol: 0.17, part: 0.0, swoop: 0.1, a0: 1.05, flick: 0.14, tuck: 1, flare: 0.22, sideLen: 1, front: 0.55, w: 0.26 },
    style: { stance: 'prim', gait: 'lady', fight: 'sloppy', special: 'song', gesture: 1.3 },
    info: { rest: { sm: 0.35, bi: 0.15 }, fidgets: ['_look', 'hair_flip', 'sigh', '_shift'] },
    dress: wear(k => {
      const { B, H } = k, red = M.brocade('#7e1a1c', '#b06a34', { scale: 11, vary: 0.5 }), plum = M.damask('#4a2448', '#6a3a68', { scale: 8 }), cream = M.linen('#d8ccb0', { wear: 0.1 });
      k.top(cream, { neck: 'square', depth: 0.2, u0: 0.5, sleeve: 0, off: 0.002 });
      k.top(red, { neck: 'square', depth: 0.32, u0: 0.2, off: 0.006, trim: GOLD, trimW: 0.05, sleeve: 0, folds: 0.3 });
      for (const s of ['L', 'R']) {
        if (war && s === 'R') { tornSleeve(k, red, s, 0.25, { puff: 0.012, pl: 0.5 }); limbDecal(k, 'arm', s, 'heart', 0.62, 1.0, 0.014, M.cloth('#b02838')); limbDecal(k, 'arm', s, 'heart', 0.62, 1.0, 0.009, M.cloth('#d88a90'), 0.0016); continue; }
        W.sleeves(B, plum, { only: s, len: 1.95, cuff: GOLD, cuffL: 0.1 });
        W.sleeves(B, red, { only: s, len: 0.6, off: 0.008, puff: 0.022, pl: 0.65, gather: 0.004, cuff: GOLD, cuffL: 0.07 });
        k.cover['arm' + s] = 1.9;
      }
      k.panel(M.velvet('#6a1418'), { u0: 0.3, u1: 0.74, w: u => lerp(0.15, 0.3, ss(0.3, 0.74, u)), edge: GOLD, off: 0.01 });
      W.laces(B, '#c8a040', { u0: 0.38, u1: 0.7, w: 0.1, n: 5, off: 0.014 * H });
      k.skirt(plum, { u0: 0.32, hem: war ? 0.08 : 0.015, flare: 0.11, folds: 10, foldA: 0.011, trim: war ? undefined : GOLD, trimH: 0.03, ...(war ? torn(0.025) : {}) });
      overskirt(k, red, { hem: war ? 0.2 : 0.06, flare: 0.14, open: t => 0.08 + t * 0.6, edge: GOLD, trim: GOLD, trimH: 0.03 });
      k.belt(GOLD, { u: 0.32, w: 0.045, off: 0.022, tilt: 0.1 });
      W.necklace(B, '#c8a040', { low: 0.95, gem: '#b01830' });
      k.shoes('#3a1a24');
      headBow(k, [0.3, 1, 0.3], '#c8a040', 1.0, 0.2);
      if (war) { hose(k, '#d8d0c4', 0.6); bracers(k, '#3a2420', { only: 'R', t0: 1.6 }); }
    }),
  };
  return war ? battle(D) : D;
}

// ------------------------------------------------------------------ Cinderella
export function cinderella(c) {
  const war = c.is('battle');
  const D = {
    fem: 1, skin: '#e4b49a',
    build: princess(),
    head: pretty({ ...eyes('blue'), chy: -0.83, chw: 0.135, ckw: 0.4, apple: 0.14, np: 0.14, lipCol: '#c06068', lidCol: '#7a88a8', lidK: 0.35, brows: { col: '#8a6a40', th: 0.18, arch: 0.45 } }),
    hair: { style: 'custom', col: '#a88450', col2: '#c8a870', fn(X, L) {
      const { A, K: S, R, lc } = X;
      L.combed(X, { vol: 0.1, lift: 0.08, sides: 0.05, to: [PI, 0.75], front: 0.56 });
      const at = S.at(PI, 0.75, 0.25); L.bun(X, at, 0.42, { sy: 0.95 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; L.lock(A, [0, 1, 2, 3].map(j => add(at, [Math.cos(a + j * 0.7) * 0.4, 0.3 - j * 0.2, Math.sin(a + j * 0.7) * 0.4])), { w: 0.16, th: 0.08, ctr: at, ...lc(0.95 + 0.1 * R()), hold: 0.7 }); }
      for (const k of [1, -1]) L.lock(A, [S.at(k * 1.2, 0.2, 0.05), S.at(k * 1.22, -0.1, 0.08), add(S.at(k * 1.2, -0.3, 0.1), [k * 0.03, -0.2, 0.05])], { w: 0.06, th: 0.04, ...lc(1) });
    } },
    hat: { k: 'tiara', col: '#c8ccd8', gem: '#5a90d8', b: 0.95, dy: 0.1, s: 0.85, h: 0.4, tx: 0.05, dz: 0.12, bone: false },
    style: { stance: 'lady', fight: 'kungfu', special: 'flourish', gesture: 1.2 },
    info: { rest: { sm: 0.4, bi: 0.25 }, fidgets: ['_look', '_shift', 'gasp', 'nod'] },
    dress: wear(k => {
      const { B, H } = k, ice = M.damask('#8494ac', '#aab8cc', { scale: 10, rough: 0.45 }), pale = M.satin('#a4b0c2'), tr = M.trim('#a8b0c0', '#e4e8f0', { metal: 0.4 });
      const S = gown(k, ice, { neck: 'square', depth: 0.28, trim: tr, panel: pale, flare: 0.13, gem: '#6a90c8', chain: '#c0c4cc', buckle: '#c8ccd4', shoes: mat('gem', '#b8d4ec', { rough: 0.08, metal: 0.5, emit: 0.15 }), sk: war ? { hem: 0.1, ...torn(0.03), trim: undefined } : {} });
            for (let i = 0; i < 5; i++) { const u = 0.4 + i * 0.08; k.line(tr, [[u, -0.18], [u, 0], [u, 0.18]], 0.003, 0.013); }
      if (war) { hose(k, '#dcdce0', 0.5); strap(k, M.satin('#6a80a8'), { off: 0.02, w: 0.05 }); }
    }),
  };
  return war ? battle(D) : D;
}

// ------------------------------------------------------------------ Sleeping Beauty
export function beauty(c) {
  const war = c.is('battle');
  const D = {
    fem: 1, skin: '#dcae92',
    build: princess(),
    head: pretty({ ...eyes('brown'), chy: -0.84, jw: 0.36, apple: 0.13, np: 0.14, au: 0.46, lipCol: '#b06060', lidCol: '#7a7a6a', lidK: 0.3, brows: { col: '#4a2e1c', th: 0.2, arch: 0.35 } }),
    hair: { style: 'mane', col: '#4a2e1e', col2: '#64402a', len: 3.0, vol: 0.12, part: 0, swoop: 0.06, a0: 1.1, sideLen: 0.85, wave: 0.04, flare: 0.12, flick: 0.03 },
    hat: { k: 'circlet', b: 0.62, pad: 0.24, th: 0.035, gem: '#3a8a5a', tx: -0.15, bone: false },
    style: { stance: 'lady', fight: 'sloppy', special: 'nap', gesture: 0.7, arms: 0.5 },
    info: { rest: { lid: 0.3, sm: 0.15 }, fidgets: ['yawn', 'yawn', 'sigh', '_shift'], breath: 0.8 },
    dress: wear(k => {
      const { B, H } = k, green = M.damask('#4a6a3e', '#6e8a58', { scale: 7 }), cream = M.satin('#b8b098', { rough: 0.5 }), tr = M.braid('#b8b098', '#d8d0b8');
      k.top(cream, { neck: 'square', depth: 0.22, u0: 0.5, sleeve: 0, off: 0.002 });
      k.top(green, { neck: 'square', depth: 0.3, u0: 0.3, off: 0.006, sm: cream, sleeve: 1.8, sl: { loose: 0.15, bell: 0.025, b0: 1.1 }, trim: tr, trimW: 0.04, cord: 1 });
      const S = k.skirt(green, { u0: 0.5, hem: war ? 0.2 : 0.015, flare: war ? 0.1 : 0.11, off: 0.012, folds: 10, foldA: 0.012, ...(war ? { ...torn(0.04), hemY: a => 0.06 * Math.max(0, Math.sin(a)) } : { trim: tr, trimH: 0.03 }) });
      W.strip(B, tr, 0, { u0: 0.5, u1: 0.78, w: 0.04, off: 0.01 * H });
      k.skirtPanel(S, tr, { w: 0.04 });
      k.belt(tr, { u: 0.5, w: 0.04, off: 0.02, buckle: false });
      W.necklace(B, '#b8bcc4', { low: 0.92, gem: '#3a8a5a' });
      k.shoes('#4a3a28');
      if (war) { hose(k, '#c8c0a8', 0.2); W.hat(k.A, 'headband', { col: '#4a6a3e', b: 0.6, pad: 0.2, h: 0.7, tails: 1, bone: false, tx: -0.15 }); }
    }),
  };
  if (war) D.hat = null;
  return war ? battle(D, { bi: -0.2, lid: 0.2, sm: 0.1 }) : D;
}

// ------------------------------------------------------------------ Rapunzel
export function rapunzel(c) {
  const queen = c.is('queen'), bald = c.is('bald');
  const D = {
    fem: 1, skin: '#dcae90',
    build: princess({ heads: 6.3 }),
    head: pretty({ ...eyes('green'), jw: 0.35, jr: 0.18, chy: -0.85, chw: 0.13, ckw: 0.41, cky: -0.17, apple: 0.11, np: 0.15, ntip: 0.08, tilt: 0.14, lipCol: '#b04a50', lidCol: '#8a6a50', lidK: 0.4, ear: bald ? 1 : 0, brows: { col: '#7a5a30', th: 0.18, arch: 0.55, slope: 0.3 } }),
    hair: bald ? { style: 'custom', col: '#6e5a48', fn(X, L) { // mousy hair crammed under a net
      const { A, K: S, M: Mo } = X; L.cap(A, { front: 0.62, side: 0.2, back: -0.5, vol: 0.05, clump: 0.4 });
      L.bun(X, S.at(PI, 0.1, 0.08), 0.2);
      Mo.use(M.cloth('#3a2e26'), 'head'); const ln = L.hairline({ front: 0.62, side: 0.2, back: -0.5 });
      for (let i = 0; i < 12; i++) for (const k of [1, -1]) Mo.tube(t => { const a = i / 12 * TAU + k * t * 1.6, aa = Math.atan2(Math.sin(a), Math.cos(a)); return A.W(S.at(aa, lerp(ln(aa), 1.5, t), 0.075)); }, 0.01 * A.S, { nu: 3, nv: 10 });
      Mo.tube(t => { const a = lerp(-PI, PI, t); return A.W(S.at(a, ln(a) + 0.03, 0.05)); }, 0.02 * A.S, { nu: 4, nv: 24 });
    } } : { style: 'custom', col: '#b08c50', col2: '#d0b070', fn(X, L) {
      const { A, K: S, M: Mo, c: hc, R, lc } = X;
      L.combed(X, { vol: 0.12, lift: 0.1, sides: 0.06, to: [PI, 1.1], front: 0.56 });
      // coiled tower of braid
      const base = [0, 0.75, -0.15], tall = 1.35, rad = t => 0.66 * (1 - t ** 1.6) * 0.85 + 0.1 * (1 - t) + 0.02;
      const coil = (a, t) => { const ph = (t * 5 - a / TAU) % 1, f = (ph + 1) % 1; return Math.sin(f * PI) ** 0.6; };
      Mo.grid(Mo.seg(28, 14), Mo.seg(30, 15), (u, v) => { const a = u * TAU, k = coil(a, v), pl = 0.5 + 0.5 * Math.sin(a * 14 + v * 60), r = rad(v) * (0.9 + 0.14 * k) ;
        return { p: A.W(add(base, [Math.sin(a) * r, v * tall, Math.cos(a) * r - 0.12 * v])), c: shade(hc, 0.65 + 0.4 * k + 0.1 * pl), ao: 0.65 + 0.35 * k, uv: [v * 0.5, a * 0.2] }; }, { wrap: true });
      // the famous length down her back
      const b0 = S.at(PI, -0.2, 0.15), pts = [b0, add(b0, [0, -0.8, -0.45]), add(b0, [0, -2.2, -0.75]), add(b0, [0, -4, -1.0]), add(b0, [0, -6, -1.6]), add(b0, [0.2, -8, -2.3]), add(b0, [0.5, -9.6, -3.0])];
      L.braid(X, pts, { r: 0.28, tie: '#8a2a2a', k: 30, end: 0.5, n: 34 });
    } },
    hat: bald ? null : queen ? { k: 'crown', b: 0.8, dy: 0.12, s: 1.0, pad: 0.2, h: 0.25, spike: 0.45, n: 10, alt: 1, tx: 0.1, bone: false } : { k: 'tiara', col: '#c8ccd4', gem: '#a03050', b: 0.85, dy: 0.12, s: 0.95, h: 0.45, tx: 0.1, dz: 0.1, bone: false },
    style: { stance: queen ? 'preen' : 'lady', gait: 'lady', fight: 'sloppy', special: 'song', gesture: 1.2, flourish: 1 },
    info: { rest: bald ? { bi: 1, lid: -0.5, jaw: 0.3, sm: -0.6 } : { smL: 0.4, smR: 0.2, lid: 0.15, bo: 0.2 }, fidgets: bald ? ['gasp', 'facepalm'] : ['_look', 'sigh', 'blow_kiss', '_shift'] },
    dress: wear(k => {
      const { B, H } = k, gold = M.brocade('#94702e', '#c8a858', { scale: 11, vary: 0.55 }), rust = M.velvet('#6e2620'), tr = M.trim('#8a5a2a', '#d8b060');
      const S = gown(k, gold, { neck: 'square', depth: 0.3, trim: tr, panel: rust, flare: 0.12, gem: '#a02040', sl: { puff: 0.01, pl: 0.7 }, sk: queen || bald ? { train: 0.15, back: 0.4 } : {} });
      for (const a of [-1.3, 1.3]) k.skirtPanel(S, rust, { a, w: t => 0.06 + 0.08 * t });
      if (queen) { k.cape(M.velvet('#7a1424'), { hem: 0.04, wide: 0.3, lining: '#d8c090', clasp: '#d8a840', away: 0.2, wrap: 0.14 }); W.collar(B, ERMINE, { kind: 'fur', drop: 0.16, gap: 0.5, off: 0.016 }); }
    }),
  };
  return D;
}

// ------------------------------------------------------------------ the stepsisters
const sisterBuild = o => ({ fem: 1, heads: 5.7, leg: 0.47, sh: 0.145, hipW: 0.07, chestW: 0.125, chestD: 0.085, waistW: 0.115, waistD: 0.09, pelW: 0.135, pelD: 0.1, belly: 0.02, bust: 0.03, butt: 0.25, armR: 0.04, foreR: 0.034, wristR: 0.024, legR: 0.065, kneeR: 0.042, calfR: 0.042, ankR: 0.028, neck: 0.042, neckLen: 0.025, hand: 1.15, thick: 1.3, foot: 1.1, trap: 0.8, ...o });
const sisterFace = o => ({ fem: 1, cw: 0.76, fw: 0.68, jw: 0.5, jy: -0.6, jr: 0.26, jowl: 0.16, chin2: 0.16, chw: 0.26, chr: 0.2, chd: 0.2, chy: -0.88, chz: 0.64, ckw: 0.44, cky: -0.2, ckr: 0.23, apple: 0.16, brow: 0.08, er: 0.135, au: 0.46, al: 0.32, socket: 0.4, socketK: 0.25,
  np: 0.2, ny: -0.34, ntip: 0.14, nw: 0.11, ntw: 1.2, nbridge: 0.095, nhook: 0.04, nup: 0, my: -0.61, muy: -0.55, muzzle: 0.33, mw: 0.25, lipU: 0.06, lipD: 0.075, full: 0.035, neck: 0.5, lashes: 0.7, blushK: 0.3, blush: '#d05a70', k: 0.24, tilt: 0.03, ...o });

export function doris(c) {
  const war = c.is('battle');
  const D = {
    fem: 1, skin: '#c89070', build: sisterBuild(),
    head: sisterFace({ ...eyes('brown'), lipCol: '#a83048', lidCol: '#4a6ab0', lidK: 0.85, stubble: '#5a4a48', stubbleK: 0.15, brows: { col: '#3a2418', th: 0.32, arch: 0.5 } }),
    hair: { style: 'curly', col: '#4e2e1c', puff: 0.2, r: 0.2, front: 0.55, side: 0.0, back: -0.7, top: 0.3 },
    style: { stance: 'hips', gait: 'heavy', fight: 'brute', special: 'haymaker', gesture: 1.3 },
    info: { rest: { smL: 0.4, smR: 0.2, lid: 0.12 }, fidgets: ['_look', 'shrug', '_stretch', 'blow_kiss'] },
    dress: wear(k => {
      const { B, H } = k, pur = M.damask('#4a2854', '#6a4276', { scale: 9 }), tr = M.braid('#3a1e44', '#8a6a9a');
      gown(k, pur, { neck: 'scoop', depth: 0.3, trim: tr, flare: 0.09, gem: false, belt: war ? M.leather('#3a2a20') : false, buckle: '#a0a0a8', tilt: 0, sl: { loose: 0.05 }, sk: war ? { hem: 0.1, ...torn(0.03), trim: undefined } : {} });
      K.earrings(k.A, '#d8a840', 1.3);
      if (war) { hose(k, '#2e2430', 0.6); bracers(k, '#2a2020', { off: 0.01 }); strap(k, '#3a2a20', { off: 0.02, w: 0.06 }); for (const q of [1, -1]) faceStroke(k.A, '#2a2030', [[q * 0.2, -0.22], [q * 0.33, -0.23], [q * 0.46, -0.21]], 0.035); }
    }),
  };
  return war ? battle(D) : D;
}

export function mabel(c) {
  return {
    fem: 1, skin: '#c48c6c', build: sisterBuild({ sh: 0.15, waistW: 0.12 }),
    head: sisterFace({ ...eyes('green'), jw: 0.49, chw: 0.26, ntip: 0.14, lipCol: '#8a2a3a', lidCol: '#6a4a8a', lidK: 0.8, stubble: '#5a4a48', stubbleK: 0.2, smile: -0.02, brows: { col: '#2e1e16', th: 0.38, arch: 0.3, slope: 0.4 } }),
    hair: { style: 'curly', col: '#3e281c', puff: 0.24, r: 0.22, front: 0.55, side: -0.05, back: -0.7, len: 0.45 },
    style: { stance: 'crossed', gait: 'heavy', fight: 'brute', special: 'haymaker' },
    info: { rest: { bi: -0.4, bz: 0.5, sm: -0.35, lid: 0.15 }, fidgets: ['_look', 'sigh', 'shake_head'] },
    dress: wear(k => {
      const { B, H } = k, teal = M.damask('#24504e', '#3a6e68', { scale: 9, wear: 0.4 }), tr = M.braid('#1a3a38', '#8a7a50');
      const S = gown(k, teal, { neck: 'scoop', depth: 0.3, trim: tr, flare: 0.09, gem: false, belt: false, sleeve: 1.5, sl: { cuff: M.linen('#c8c0b0'), cuffL: 0.15 } });
      k.skirtPanel(S, M.linen('#b8ae98', { wear: 0.8 }), { w: t => 0.7 - 0.05 * t, t1: 0.75, off: 0.007 });
      k.belt(M.linen('#b8ae98'), { u: 0.32, w: 0.05, off: 0.02, buckle: false });
      K.earrings(k.A, '#c8a040', 1.2);
    }),
  };
}
