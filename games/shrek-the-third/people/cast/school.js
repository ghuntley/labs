// Worcestershire Academy: students, the jousting team, mascots and staff.
import * as K from '../../beasts/build/kit.js';
import { GOLD, eyes, schoolTunic, schoolDress, hose, wings, frock, bracers, strap, maskFace, blobHead, backWings, freckles, vary, EYE_KEYS, FEM } from './common.js';
const { M, W, wear, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, mat, wmix, spline, rot, frame, inF, PI, TAU, rng, ang, clamp, pick } = K;

const PLAID = () => M.plaid('#3a3a54', '#6a3440', { scale: 24 });
const MAROON = '#7a2e34', MUSTARD = '#b08a34';
const teenBoy = o => K.build('teen', o);
const teenGirl = o => K.build('girl', { bust: 0.004, ...o });
const boyFace = o => K.face('teen', { au: 0.5, al: 0.35, ...o });
const girlFace = o => ({ au: 0.54, lipCol: '#b86a64', lipK: 0.6, lashes: 0.4, blushK: 0.2, chy: -0.8, apple: 0.16, ...o });
const uniform = (k, o = {}) => schoolTunic(k, { m: M.wool(MAROON, { wear: 0.3 }), sm: PLAID(), ...o });

// Jousting kit: mail shirt, padded shoulders, team crest.
function joustKit(k, o = {}) {
  const { B, H } = k, mail = M.mail('#9a9ea6'), blue = M.quilt('#2e3a5a', { scale: 14, vary: 0.3 }), gold = M.satin('#c0a040', { metal: 0.3 });
  k.top(mail, { neck: 'high', u0: 0.1, off: 0.008, sleeve: 0.75, sl: { off: 0.008, loose: 0.15, cuff: blue, cuffL: 0.1 } });
  k.skirt(mail, { u0: 0.22, hem: 0.36, flare: 0.04, off: 0.012, folds: 8, foldA: 0.005, trim: blue, trimH: 0.06 });
  B.shell(blue, { u0: a => lerp(0.78, 0.9, ss(0, 1.2, Math.min(ang(a), PI - ang(a)))), u1: 1.15, off: 0.016 * H, hem0: 0.01 * H, nv: 4 });
  W.trimLine(B, GOLD, a => lerp(0.78, 0.9, ss(0, 1.2, Math.min(ang(a), PI - ang(a)))), { off: 0.019 * H, w: 0.04, dir: 1 });
  W.pauldrons(B, o.pads || blue, { size: 1.05, layers: 2, trim: '#c0a040' });
  k.emblem(gold, o.crest || 'star', 0.55, 0, 0.035, { off: 0.012 });
  k.belt(M.leather('#3a2a20'), { u: 0.2, w: 0.07, off: 0.022, buckle: '#a0a0a8' });
  bracers(k, '#3a2a20', { t0: 1.6 });
  k.pants(M.wool('#c8c0b0', { wear: 0.4 }), { baggy: 0.08 });
  k.boots('#3a2a20', { t0: 1.2 });
}
// Team tunic for the big lads.
function teamTunic(k, o = {}) {
  const { B, H } = k, m = M.wool(o.col || '#6e3a2c', { wear: 0.4 }), tr = M.braid('#4a3a2a', '#a08a50');
  k.top(M.linen('#c8c0b0'), { neck: 'crew', depth: 0.12, u0: 0.6, sleeve: 0, off: 0.002 });
  k.tunic(m, { neck: 'v', depth: 0.35, off: 0.007, sleeve: o.sleeve ?? 1.8, sl: { loose: 0.15, cuff: tr, cuffL: 0.1 }, trim: tr, trimW: 0.06, sk: { hem: 0.36 } });
  k.belt(M.leather('#3a2a20'), { u: 0.2, w: 0.08, off: 0.02, buckle: '#a08a50' });
  if (o.num) K.letters(B, M.cloth(MUSTARD), o.num, 0.5, 0, 0.06, { off: 0.012, th: 0.12 });
  k.pants(M.wool('#4a4038'), { baggy: 0.08 }); k.boots('#3a2a20', { t0: 1.4 });
}

export function lancelot(c) {
  const hairC = '#241a16', tun = c.is('tunic');
  return {
    skin: '#d0a080',
    build: K.build('hero', { heads: 6.2, sh: 0.14, chestW: 0.11, pec: 0.01 }),
    head: { ...eyes('blue'), jw: 0.45, jy: -0.6, jr: 0.21, chw: 0.23, chr: 0.18, chd: 0.19, chy: -0.9, chz: 0.65, cleft: 1, ckw: 0.42, cky: -0.17, apple: 0.06, np: 0.18, ny: -0.32, ntip: 0.1, brow: 0.08, er: 0.14, au: 0.46, my: -0.59, muy: -0.53, mw: 0.25, neck: 0.4, k: 0.22, smile: 0.03,
      brows: { col: hairC, th: 0.36, arch: 0.25 }, mouth: { toothCol: '#faf6ee' } },
    hair: c.is('helmet') ? { style: 'crop', col: hairC } : { style: 'mane', col: hairC, col2: '#3a2c26', len: 0.85, vol: 0.14, part: 0.15, swoop: 0.16, a0: 1.15, flick: 0.1, wave: 0.05 },
    hat: c.is('helmet') ? { k: 'custom', b: 0.45, pad: 0.14, bone: false, tx: -0.1, fn(X) { // open-faced helm with the visor raised
      const { M: Mo, T, lathe, R, sz } = X; X.use(M.metal('#8a8e96'));
      lathe([[1.12, -1.3], [1.15, -0.5], [1.15, 0.2], [0.95, 0.75], [0.45, 1.05], [0, 1.1]], { smooth: true, nv: 10, a0: 1.0 - PI, a1: TAU - 1.0 - PI });
      lathe([[1.15, 0.15], [0.95, 0.75], [0.45, 1.05], [0, 1.1]], { smooth: true, nv: 6 });
      X.under([[1.1, -1.3], [1.12, 0.2]], { a0: 1.0 - PI, a1: TAU - 1.0 - PI });
      X.use(M.metal('#7a7e86')); lathe([[1.22, 0.1], [1.3, 0.45], [1.05, 0.85]], { a0: -1.3 - PI, a1: 1.3 - PI, warp: (q, a) => [q[0], q[1], q[2] + 0.3 * Math.max(0, Math.cos(a))] });
      X.use(M.gold()); for (const q of [1, -1]) Mo.with(T, () => Mo.ball([q * R * 1.2, 0.3, 0], 0.1, { nu: 6, nv: 4 }));
    } } : null,
    style: { stance: 'preen', fight: 'sloppy', special: 'trip', gesture: 1.3 },
    info: { rest: { smL: 0.6, smR: 0.3, biL: 0.3, boL: 0.4 }, fidgets: ['hair_flip', 'fist_pump', '_look', 'laugh'] },
    dress: wear(k => (tun ? uniform(k) : joustKit(k, { crest: 'fleur' }))),
  };
}

export function bohort(c) {
  const hairC = '#2a201a';
  return {
    skin: '#d4a484',
    build: K.build('stout', { heads: 5.8, sh: 0.15, chestW: 0.135, armR: 0.04, foreR: 0.034 }),
    head: K.face('stout', { ...eyes('brown'), chin2: 0.12, jowl: 0.15, er: 0.14, au: 0.48, ntip: 0.13, noseRed: 0.6, brows: { col: hairC, th: 0.36 } }),
    hair: { style: 'bowl', col: hairC, low: -0.25, front: 0.3 },
    style: { stance: 'crossed', gait: 'heavy', fight: 'brute', special: 'haymaker' },
    info: { rest: { smL: 0.4, smR: 0.2, lid: 0.15 }, fidgets: ['_look', 'laugh', 'fist_pump', 'burp'] },
    dress: wear(k => (c.is('tunic') ? teamTunic(k) : joustKit(k, { crest: 'shield' }))),
  };
}

export function gwen(c) {
  return {
    fem: 1, skin: '#e0b094', build: teenGirl(),
    head: girlFace({ ...eyes('green'), brows: { col: '#7a4a24', th: 0.18 } }),
    hair: { style: 'bun', col: '#8a5428', col2: '#a86a34', vol: 0.12, lift: 0.12, sides: 0.06, bunB: 0.7, bunR: 0.4 },
    style: { stance: 'lady', fight: 'sloppy', gesture: 1.2 },
    info: { rest: { sm: 0.3, bi: 0.15 }, fidgets: ['_look', '_shift', 'sigh', 'shrug'] },
    dress: wear(k => { schoolDress(k); freckles(k.A, '#b07a58', 10); }),
  };
}
export function tiffany(c) {
  return {
    fem: 1, skin: '#d8a88a', build: teenGirl({ heads: 5.8 }),
    head: girlFace({ ...eyes('brown'), chy: -0.79, jw: 0.38, brows: { col: '#2e1e16', th: 0.2 } }),
    hair: { style: 'mane', col: '#34221a', col2: '#4a3024', len: 1.7, vol: 0.13, part: 0.2, swoop: 0.1, wave: 0.07, ripple: 0.1, flare: 0.15 },
    style: { stance: 'hips', gait: 'lady', fight: 'sloppy', gesture: 1.2 },
    info: { rest: { smL: 0.35, smR: 0.15, lid: 0.12 }, fidgets: ['_look', 'hair_flip', 'sigh'] },
    dress: wear(k => schoolDress(k)),
  };
}
export function gary(c) {
  return {
    skin: '#d8a888', build: teenBoy({ heads: 5.8, sh: 0.104 }),
    head: boyFace({ ...eyes('brown'), np: 0.17, ntip: 0.11, ear: 1.1, earOut: 0.6, brows: { col: '#5a3a20', th: 0.28 } }),
    hair: { style: 'mane', col: '#6a4424', col2: '#80542e', len: 0.45, vol: 0.13, part: 0.3, swoop: 0.12, flick: 0.1, wave: 0.06, fr: { n: 6, low: 0.4, sweep: -0.5, jit: 0.08, hold: 0.6, w: 0.2 } },
    style: { stance: 'slouch', fight: 'sloppy', special: 'trip', gesture: 1.3 },
    info: { rest: { sm: 0.4, bi: 0.3 }, fidgets: ['_look', 'shrug', 'scratch', 'laugh'] },
    dress: wear(k => uniform(k)),
  };
}
export function xavier(c) {
  return {
    skin: '#dcae90', build: teenBoy({ heads: 5.6, sh: 0.12, chestW: 0.1, chestD: 0.075, waistW: 0.105, waistD: 0.085, pelW: 0.105, pelD: 0.08, belly: 0.025, armR: 0.031, foreR: 0.026, legR: 0.054, neck: 0.034, neckLen: 0.025 }),
    head: boyFace({ ...eyes('hazel'), jw: 0.44, jr: 0.24, fw: 0.66, apple: 0.2, jowl: 0.12, chin2: 0.1, ntip: 0.12, neck: 0.4, brows: { col: '#3a281c', th: 0.3 } }),
    hair: { style: 'bowl', col: '#3e2a1c', low: -0.3, front: 0.3 },
    style: { gait: 'waddle', fight: 'sloppy', special: 'trip', gesture: 1.2 },
    info: { rest: { sm: 0.3, bi: 0.2 }, fidgets: ['_look', 'laugh', 'yawn', '_shift'] },
    dress: wear(k => uniform(k)),
  };
}
export function principal(c) {
  const hairC = '#2e2622';
  return {
    skin: '#cc9a7c', build: K.build('stout', { heads: 5.8, belly: 0.05 }),
    head: K.face('stout', { ...eyes('brown'), brows: { col: hairC, th: 0.36, slope: 0.3 }, bags: 1, smile: -0.01 }),
    hair: { style: 'bowl', col: hairC, low: -0.35, front: 0.3 },
    style: { stance: 'attendant', gait: 'waddle', fight: 'sloppy', gesture: 1.2 },
    info: { rest: { bi: -0.2, sm: -0.15, lid: 0.15 }, fidgets: ['_look', 'cough', 'shake_head', 'think_tap'] },
    dress: wear(k => {
      const { B, H } = k, m = M.wool('#5e3428', { wear: 0.4 }), tr = M.braid('#3a2a24', '#8a7048');
      k.top(M.linen('#c8c0b0'), { neck: 'crew', depth: 0.12, u0: 0.6, sleeve: 0, off: 0.002 });
      k.top(m, { neck: 'v', depth: 0.4, u0: 0.1, off: 0.008, sleeve: 1.85, sl: { off: 0.008, loose: 0.2, bell: 0.03, cuff: tr, cuffL: 0.12 }, trim: tr, trimW: 0.07, folds: 1.2 });
      k.skirt(m, { u0: 0.25, hem: 0.22, flare: 0.06, off: 0.014, folds: 9, foldA: 0.01, trim: tr, trimH: 0.05 });
      k.belt(M.leather('#2e221a'), { u: 0.22, w: 0.08, off: 0.024, tilt: 0.06 });
      W.necklace(B, '#b89848', { low: 0.62, r: 0.006, off: 0.016, gem: M.gold(), gr: 0.02 });
      k.pants(M.wool('#3a3430')); k.boots('#2e221a', { t0: 1.5 });
    }),
  };
}
export function monitor(c) {
  const hairC = '#4a3020';
  return {
    skin: '#d8a888', build: teenBoy({ heads: 5.9 }),
    head: boyFace({ ...eyes('grey'), chy: -0.86, np: 0.17, smile: -0.01, brows: { col: hairC, th: 0.32, slope: 0.4 } }),
    hair: { style: 'short', col: hairC, vol: 0.1, sweep: 0.5 },
    style: { stance: 'hips', gait: 'stiff', fight: 'sloppy', chest: -0.08 },
    info: { rest: { bi: -0.35, bz: 0.4, sm: -0.3, lid: 0.15 }, fidgets: ['_look', 'point', 'shake_head'] },
    dress: wear(k => { uniform(k); W.sash(k.B, M.satin('#c8a040'), { off: 0.022, w: 0.09 }); k.emblem(M.gold(), 'star', 0.62, 0.17, 0.022, { off: 0.026 }); }),
  };
}

// ------------------------------------------------------------------ mascot costumes
function mascot(c, griffin) {
  const body = M.wool(MAROON, { wear: 0.4 }), fur = griffin ? M.feather('#b8862e', { scale: 14 }) : mat('scales', '#a8322a', { scale: 16, bump: 1, vary: 0.5 });
  return {
    customHead: (at, C) => {
      const Mo = C.M, r = griffin ? [1.35, 1.35, 1.4] : [1.5, 1.35, 1.5], A = blobHead(C, { O: add(at.O, [0, at.S * 0.3, 0]), S: at.S }, r, 1.3), S = A.S, W_ = A.W;
      Mo.use(fur, 'head'); Mo.ball(W_([0, 0.05, 0]), mul(r, S), { nu: Mo.seg(20, 10), nv: Mo.seg(14, 8) });
      if (griffin) {
        // beak with a hinged lower half
        const beak = M.gloss('#d8a020', { rough: 0.5 }), hinge = W_([0, -0.2, 0.6]);
        const { jb } = maskFace(C, A.probe, { S, ex: 0.62 * S, ey: 0.45 * S, er: 0.3 * S, out: 0.3, skin: fur, iris: '#c08020', au: 0.9, al: 0.7, brow: '#6a4418', hinge, my: -0.4 * S, open: 0.5 });
        Mo.use(beak, 'head'); Mo.tube([[0, 0.0, 1.0], [0, -0.05, 1.9], [0, -0.3, 2.5], [0, -0.8, 2.6]].map(W_), t => [lerp(0.7, 0.05, t) * S, lerp(0.45, 0.05, t) * S], { nu: 10, nv: 8, up: [0, 1, 0] });
        Mo.use(beak, [jb, 1]); Mo.tube([[0, -0.5, 1.0], [0, -0.55, 1.7], [0, -0.55, 2.2]].map(W_), t => [lerp(0.6, 0.06, t) * S, lerp(0.22, 0.05, t) * S], { nu: 8, nv: 5, up: [0, 1, 0] });
        Mo.use(mat('mouth', '#3a1410'), 'head'); Mo.ball(W_([0, -0.38, 1.4]), [0.5 * S, 0.15 * S, 0.6 * S], { nu: 8, nv: 4 });
        Mo.use(M.feather('#8a5a20'), 'head');
        for (const q of [1, -1]) Mo.tube([[q * 0.7, 0.9, -0.2], [q * 1.1, 1.6, -0.7], [q * 1.3, 2.0, -1.3]].map(W_), t => [0.35 * (1 - t) * S + 0.002, 0.1 * S], { nu: 6, nv: 5, up: [q, 0, 0] });
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, p = [Math.sin(a) * 1.05, -0.75, Math.cos(a) * 1.05]; Mo.tube([p, [p[0] * 1.35, -1.2, p[2] * 1.2], [p[0] * 1.5, -1.6 - (i % 2) * 0.2, p[2] * 1.25]].map(W_), t => [0.42 * (1 - t * t * 0.8) * S, 0.1 * S], { nu: 6, nv: 4, up: [Math.sin(a), 0.3, Math.cos(a)], w: t => wmix(Mo.w('head'), Mo.w('chest'), t * 0.8) }); }
      } else {
        const snout = [0, -0.3, 0.9];
        Mo.ball(W_(snout), [1.25 * S, 0.85 * S, 1.2 * S], { nu: Mo.seg(16, 8), nv: Mo.seg(10, 6) });
        A.sc.ell(snout, [1.25, 0.85, 1.2], { k: 0.01 });
        maskFace(C, A.probe, { S, ex: 0.62 * S, ey: 0.68 * S, er: 0.3 * S, out: 0.25, skin: fur, iris: '#c8a020', au: 0.85, al: 0.6, brow: '#5a1a16', my: -0.55 * S, mw: 1.0 * S, mh: 0.16 * S, smile: 0.2, teeth: 8, toothL: 0.22, drop: 0.3, lip: '#6a1a16', lipR: 0.06 });
        Mo.use(mat('gloss', '#2a0e0c'), 'head'); for (const q of [1, -1]) Mo.ball(A.probe(q * 0.35 * S, 0.15 * S, 0), 0.12 * S, { nu: 6, nv: 4 });
        Mo.use(M.horn('#d8c8a0'), 'head');
        for (const q of [1, -1]) Mo.tube([[q * 0.7, 1.0, -0.3], [q * 1.0, 1.6, -0.7], [q * 1.0, 2.0, -1.3]].map(W_), t => 0.25 * (1 - t) * S + 0.002, { nu: 8, nv: 6 });
        Mo.use(M.cloth('#d8a030'), 'head'); for (let i = 0; i < 4; i++) { const b = 1.3 + i * 0.5, p = [0, Math.sin(b) * 1.25, Math.cos(b) * 1.45]; Mo.tube([p, [0, p[1] * 1.35, p[2] * 1.35]].map(W_), t => 0.25 * (1 - t) * S + 0.002, { nu: 6, nv: 2 }); }
      }
      A.spec = {}; return A;
    },
    build: teenBoy({ sh: 0.12, chestW: 0.11, chestD: 0.085, waistW: 0.105, waistD: 0.085, pelW: 0.11, pelD: 0.08, armR: 0.032, foreR: 0.028, neck: 0.05, neckLen: 0.07 }),
    hands: K.paws({ mat: fur, s: 1.3, n: 3 }),
    style: { gait: 'bouncy', fight: 'sloppy', special: 'trip', gesture: 1.5, armOut: 0.15 },
    info: { rest: { sm: 0.5, jaw: 0.2 }, faceSize: 0.36, eye: [0.6, 0.5, 0, 1], fidgets: ['_look', 'wave', 'cheer_once', '_shift'] },
    dress: wear(k => {
      const { B, H } = k;
      k.tunic(body, { neck: 'high', sleeve: 1.95, sm: PLAID(), off: 0.01, sl: { off: 0.008, loose: 0.2 }, sk: { hem: 0.33, off: 0.014 } });
      k.panel(fur, { u0: 0.25, u1: 1.12, w: u => lerp(0.6, 1.2, ss(0.3, 1, u)), off: 0.016 });
      k.M.use(fur, 'neck'); k.M.tube([[0, B.y(1.0), 0], [0, B.headO[1] - B.S * 0.5, B.headO[2]]], B.nr * 1.3, { nu: 10, nv: 2 });
      k.belt(M.leather('#3a2a20'), { u: 0.22, off: 0.026 });
      k.hose(M.knit('#4a4448', { bump: 0.4 })); k.boots('#3a2c24', { t0: 1.6 });
      backWings(k, griffin ? M.feather('#a87a2a') : M.leather('#8a2a24'), { s: griffin ? 0.26 : 0.18, n: griffin ? 7 : 4 });
      K.bipedTail(k, [[0, 0, 0], [0, -0.12, -0.15], [0, -0.3, -0.28], [0.05, -0.42, -0.45]], griffin ? [0.02, 0.015, 0.012, 0.03] : [0.06, 0.045, 0.03, 0.008], fur);
    }),
  };
}

export function student(c) {
  const v = c.v;
  if (c.is('mascot', 'mascot2')) return mascot(c, c.is('mascot2'));
  const skin = pick(['#dcae90', '#c08a68', '#e4b89c', '#8a5a3e', '#d0a080'], v + (c.is('girl') ? 1 : c.is('cheer') ? 2 : c.is('jock') ? 3 : 0));
  const hairC = skin === '#8a5a3e' ? '#1e1814' : pick(['#5a3a20', '#b08a50', '#2a1e18', '#8a4a24', '#7a5a34'], v + c.costume.length);
  const ey = eyes(pick(EYE_KEYS, v + c.costume.length));
  const info = { rest: { sm: 0.2 + 0.1 * (v % 3), bi: 0.1 } };
  if (c.is('girl', 'cheer')) {
    const cheer = c.is('cheer');
    const hairs = [{ style: 'mane', len: 1.8, part: 0.1 }, { style: 'pony', len: 1.8, tie: MAROON, pb: 0.6 }, { style: 'braid', len: 2.6, tie: MAROON }, { style: 'mane', len: 0.8, fr: { n: 6, low: 0.36 } }];
    return {
      fem: 1, skin, build: teenGirl({ heads: 5.8 + (v % 2) * 0.15 }), head: vary(c, girlFace({ ...FEM, ...ey, brows: { col: shade(hairC, 0.7) } }), 0.08),
      hair: { col: hairC, n: 7, ...(cheer ? { style: 'mane', len: 1.4, vol: 0.08, swoop: 0 } : pick(hairs, v)) },
      hat: cheer ? { k: 'hennin', col: MAROON, h: 2.6, band: MUSTARD, b: 0.6, tx: -0.3, pad: 0.14 } : null,
      style: cheer ? { gait: 'bouncy', gesture: 1.4, fight: 'sloppy' } : { stance: pick(['lady', 'hips', undefined, 'crossed'], v), gait: 'lady', fight: 'sloppy' },
      info: cheer ? { rest: { sm: 0.8, jaw: 0.15, bi: 0.3 }, fidgets: ['cheer_once', 'wave', '_shift'] } : info,
      dress: wear(k => {
        if (!cheer) return schoolDress(k, v % 2 ? { m: M.wool('#46507a') } : {});
        const { B } = k, red = M.wool('#8a2a34'), grey = M.wool('#6a6a74');
        k.top(grey, { neck: 'crew', depth: 0.1, u0: 0.1, sleeve: 1.95 });
        for (const a of [0, PI]) k.panel(red, { a, u0: q => 0.1 + 0.12 * ang(q - a), u1: 1.0, w: u => lerp(1.0, 0.7, ss(0.6, 1, u)), off: 0.012, edge: GOLD });
        K.letters(B, M.satin(MUSTARD), 'W', 0.6, 0, 0.07, { off: 0.018, th: 0.12 });
        k.skirt(grey, { u0: 0.28, hem: 0.12, flare: 0.1, off: 0.01, folds: 12, foldA: 0.012, pleat: 1, trim: red, trimH: 0.06 });
        hose(k, '#c8c0b0', 0.8); k.shoes('#3a2a24');
      }),
    };
  }
  const hairs = [{ style: 'short' }, { style: 'bowl', low: -0.25, front: 0.3 }, { style: 'mane', len: 0.7, part: 0.2, n: 6 }, { style: 'mane', len: 0.4, part: -0.3, swoop: 0.12, flick: 0.1, n: 6, fr: { n: 5, low: 0.4, sweep: 0.5, jit: 0.08, hold: 0.6, w: 0.2 } }, { style: 'curly', puff: 0.14 }];
  if (c.is('jock')) return {
    skin, build: K.build('hero', { heads: 6.0, sh: 0.14, chestW: 0.115, waistW: 0.09, waistD: 0.07, armR: 0.035 }),
    head: vary(c, boyFace({ ...ey, jw: 0.44, jr: 0.22, chw: 0.22, brow: 0.08, neck: 0.4, brows: { col: hairC, th: 0.36 } })),
    hair: { col: hairC, ...pick([{ style: 'short' }, { style: 'bowl', low: -0.25, front: 0.3 }, { style: 'crop' }], v) },
    style: { stance: pick(['crossed', 'hips', 'swagger'], v), gait: 'swagger', fight: 'brute', special: 'haymaker' },
    info: { rest: { smL: 0.5, smR: 0.2, bi: -0.2 } },
    dress: wear(k => (v === 1 ? joustKit(k, { crest: 'shield' }) : teamTunic(k, { num: pick(['7', '3', '8'], v), col: pick(['#6e3a2c', '#7a2e34', '#5a3a44'], v) }))),
  };
  if (c.is('band')) return {
    skin, build: teenBoy(), head: vary(c, boyFace({ ...ey, brows: { col: hairC } })), hair: { style: 'crop', col: hairC },
    hat: { k: 'custom', b: 0.5, pad: 0.12, col: MAROON, fn(X) { X.lathe([[1.04, -0.05], [1.15, 1.3], [1.1, 1.35], [0, 1.35]]); X.use(GOLD); X.lathe([[1.06, 0], [1.08, 0.2]]); X.lathe([[1.16, 1.15], [1.17, 1.3]]); X.use(M.leather('#1e1a18')); X.brim(1.5, -0.15, { a0: PI - 1.1, a1: PI + 1.1 }); W.feather(X, [0, 1.2, X.R * X.sz], [0, 1, 0.1], 1.4, '#e0d8c8', { bend: [0, 0, -0.2], w: 0.25 }); } },
    style: { stance: 'guard', gait: 'stiff', fight: 'sloppy' }, info,
    dress: wear(k => {
      const { B } = k, red = M.wool('#7a2a30');
      k.tunic(red, { neck: 'high', sleeve: 1.95, sl: { cuff: GOLD, cuffL: 0.2 }, sk: { hem: 0.4 } });
      for (let i = 0; i < 5; i++) { const u = 0.35 + i * 0.14; k.line(M.satin(MUSTARD), [[u, -0.45], [u, 0], [u, 0.45]], 0.005, 0.01); }
      wings(k, M.satin(MUSTARD), { s: 0.8 }); k.belt(M.leather('#d8d0c0'), { u: 0.22, off: 0.018 });
      k.pants(M.wool('#3a3a4a')); k.boots('#2a2220', { t0: 1.5 });
    }),
  };
  return {
    skin, build: teenBoy({ heads: 5.8 + (v % 3) * 0.1, ...(v === 2 ? { waistW: 0.085, waistD: 0.068, chestW: 0.092, belly: 0.012 } : {}) }),
    head: vary(c, boyFace({ ...ey, brows: { col: shade(hairC, 0.7) } })), hair: { col: hairC, ...pick(hairs, v) },
    glasses: v === 3 ? { col: '#3a3030' } : null,
    style: { stance: pick([undefined, 'slouch', undefined, 'crossed'], v), fight: 'sloppy', special: 'trip' }, info,
    dress: wear(k => uniform(k, { hemShields: false, shields: [[0.82, 0.55, pick(['#2e3a54', '#8a7434'], v)]] })),
  };
}
