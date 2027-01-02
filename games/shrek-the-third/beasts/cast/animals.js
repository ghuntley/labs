// Two-legged animals: Puss in Boots, the pigs, the wolf and the blind mice.
import * as K from '../build/kit.js';
import { snoutHead } from '../build/snout.js';
import { babyHead } from '../build/faces.js';
const { M, W, wear, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, tint, mat, wmix, spline, rot, frame, inF, PI, TAU, rng, ang, clamp, fbm, noise, Sculpt } = K;

// ------------------------------------------------------------------ Puss
function catHead(at, skin, o = {}) {
  const baby = o.baby, cream = col('#e2b27a'), dark = col('#7e3a10');
  const er = baby ? 0.28 : 0.225, ex = baby ? 0.41 : 0.39, ey = baby ? 0.02 : 0.1;
  const P = { ...K.HUMAN, ex, ey, er, esink: 0.55, ckw: 0.6, cky: -0.3, my: -0.5, mw: 0.27, chy: -0.72, jw: 0.5, ny: -0.2, nl: 0, ear: 0, blushK: 0, socketCol: '#6a3410', socketK: 0.35 };
  const s = new Sculpt();
  s.ell([0, 0.15, -0.1], [0.88, 0.78, 0.85], { k: 0.2 });
  s.ell([0, -0.2, 0.1], [0.86, 0.62, 0.72], { k: 0.3 });
  s.both([0.55, -0.3, 0.15], [0.42, 0.36, 0.45], { k: 0.3 });            // jowls
  s.both([0.16, -0.33, 0.8], [0.2, 0.15, 0.2], { k: 0.14 });            // whisker pads
  s.cap([0, 0.15, 0.68], [0, -0.17, 0.92], 0.13, 0.12, { k: 0.15 });     // bridge
  s.ell([0, -0.5, 0.68], [0.34, 0.2, 0.26], { k: 0.18 });
  s.ell([0, -0.68, 0.62], [0.2, 0.13, 0.18], { k: 0.12 });               // chin
  s.cap([0, -0.4, -0.15], [0, -1.8, -0.2], 0.5, 0.55, { k: 0.25 });
  s.both([ex, ey, 0.82], [er * 1.25, er * 1.1, 0.18], { k: 0.12, sub: true });
  const paint = (p, n, c) => {
    const ax = Math.abs(p[0]);
    let k = mix(c, cream, clamp(gauss(Math.hypot(ax * 0.8 - 0.08, p[1] + 0.45), 0.24) * ss(0.5, 0.75, p[2]) * 1.2 + ss(-0.6, -0.85, p[1]) * ss(0.0, 0.4, p[2]) * 0.7));
    k = mix(k, cream, gauss(Math.hypot(ax - ex, p[1] - ey), er * 1.4) * ss(0.3, 0.6, p[2]) * 0.3);
    // forehead M and cheek stripes
    const st = ss(0.3, 0.8, Math.sin(p[0] * 22)) * ss(0.35, 0.55, p[1]) * ss(0.5, 0.3, ax);
    const ck = ss(0.4, 0.9, Math.sin(p[1] * 20 + p[2] * 6)) * ss(0.55, 0.75, ax) * ss(0.6, 0.2, p[2]);
    k = mix(k, dark, Math.max(st, ck) * 0.6);
    return shade(k, 1 + fbm(p[0] * 4, p[1] * 4, p[2] * 4) * 0.12);
  };
  return { P, S: at.S, O: at.O, sculpt: s, skin, center: [0, -0.05, 0.05], paint, noEars: true,
    eye: { x: ex, y: ey, r: er, sink: 0.55, out: 0.12, aw: 1.05, au: baby ? 0.72 : 0.6, al: baby ? 0.5 : 0.42, tilt: baby ? 0.05 : 0.14, iris: baby ? '#4a7ab0' : '#4e8a2a', iris2: baby ? '#a0c8e8' : '#a8b040', lash: '#2a1408', lashK: 1, lashes: baby ? 0.4 : 0, padD: 0.95, padA: 1.3 },
    mouth: { y: -0.52, w: 0.28, z0: 0.2, lipU: 0.03, lipD: 0.04, full: 0.012, smile: 0.05, wave: x => 0.025 * gauss(x, 0.25), col: '#3a1c14', colK: 0.9, up: 0.12, dn: 0.25, fangs: 0.8, nTeeth: 8, teethH: 0.06, teethBack: 0.1, depth: 0.45, hgt: 0.18, open: 0.42, inner: '#6a2024' },
    jaw: [0, -0.25, 0.05], under: -0.9, nose: [0, -0.2, 0.95], noseTip: [0, -0.2, 1.0], noseR: 0.18, bMin: -1.25, neckCut: [-1.2, -0.18, 0.5],
    cheek: [0.5, -0.3, 0.6], cheekR: 0.3, browR: 1.1, thin: () => 0 };
}

export function puss(c) {
  const frizz = c.is('frizz'), baby = c.is('babyface'), swap = c.is('swapped'), diap = c.is('diaper'), dt = c.is('donkeytail');
  const fur = mat('tabby', '#b8621e', { c2: '#8a4214', scale: 7, fur: 1, wear: 0, bump: 0.6 });
  const headFur = M.fur('#b8621e', { scale: 16, wear: 0, bump: 0.6 });
  const cream = col('#dcaa70'), g = frizz ? 1.35 : 1;
  const paint = (u, a, p) => mix(fur.c, cream, ss(0.8, 0.2, ang(a)) * ss(-0.1, 0.4, u) * 0.7);
  const D = {
    skinMat: fur, head: at => (baby ? babyHead(at, { skin: '#d8a080', skinMat: M.skin('#d8a080', { scale: 20, bump: 0.15 }), blush: '#d87060', iris: '#5a3a1a', iris2: '#a08050', lashes: 0, ogre: null, lipCol: '#b06858', socketCol: '#a07050', brows: { col: '#8a5a30', th: 0.2, y: 1.5, arch: 0.4 }, smile: -0.02 }) : catHead(at, headFur, {})),
    build: { heads: baby ? 2.9 : 3.3, leg: 0.36, sh: 0.12, hipW: 0.075, chestW: 0.108 * g, chestD: 0.1 * g, waistW: 0.12 * g, waistD: 0.11 * g, pelW: 0.135 * g, pelD: 0.12 * g, belly: 0.035, bellyY: 0.3,
      neck: 0.07, neckLen: -0.01, arm: 0.95, armR: 0.04 * g, foreR: 0.035 * g, wristR: 0.03 * g, legR: 0.075 * g, kneeR: 0.048 * g, calfR: 0.045 * g, ankR: 0.035, hand: 1.2, foot: 1.35, footW: 1.15, ank: 0.06, trap: 0.7, sq: 2.1 },
    paint, paintLimb: (t, a, p) => mix(fur.c, cream, ss(1.6, 2.0, t) * 0.5),
    ears: baby ? () => {} : K.ears({ at: [0.55, 0.62, -0.1], dir: [0.75, 0.75, 0], len: diap ? 0.75 : 0.6, w: 0.36, th: 0.07, inner: '#d8a088', shape: t => (1 - t) ** 0.75 + 0.03, cup: 0.7, mat: headFur }),
    brows: baby ? undefined : { col: '#8a4416', th: 0.2, y: 1.4, arch: 0.3, slope: 0.2, depth: 0.3 },
    hands: K.paws({ mat: headFur, c: '#c47a34', pad: '#b86a68', claws: 1, s: 1.0 }),
    feet: K.pawFeet({ mat: headFur, c: '#c47a34', r: 0.3 }),
    hat: diap ? null : { k: 'cavalier', col: '#2a2422', band: '#4a3424', plume: '#e8b030', pl: 2.3, brim: 1.9, b: 0.5, tz: 0.12, tx: -0.12, pin: 1.7, upturn: 0.8, s: 0.95 },
    style: swap ? { stance: 'toddler', gait: 'bouncy', armOut: 0.1, gesture: 1.5, fight: 'sloppy', special: 'trip', stride: 0.9, bob: 2.2 }
      : baby ? { stance: 'toddler', toddler: 1 } : { stance: 'swagger', fight: 'fence', special: 'eyes', stride: 1.2, flourish: 1, gesture: 1.2 },
    info: { eye: baby ? [0.62, 0.55, 0, 1] : [0.8, 0.5, 0.4, 1], furLen: frizz ? 0.03 : 0.009, frizzK: 0.06, rest: swap ? { sm: 0.6, sneer: 0.6, jaw: 0.15, bi: 0.5, mw: 0.4 } : baby ? { bi: 0.4, sm: -0.2 } : frizz ? { bi: -0.5, lid: 0.3, sm: -0.4 } : { smL: 0.4, smR: 0.1, lid: 0.15, biL: 0.3 },
      heldK: 0.6, tailK: swap ? 2.2 : 1.2, wag: swap ? 0.8 : 0.25, earK: 0.8, fidgets: swap ? ['_look', 'scratch', 'look_around', '_stretch'] : ['_look', '_shift', 'lick', 'hair_flip'] },
    faceK: { big: 0.45, jaw: 1 },
    pre(C) {
      const { A, M: Mo } = C;
      if (baby) return;
      // nose
      const n = A.front(0, -0.2, 0.2); Mo.use(M.gloss('#c87068', { rough: 0.4 }), 'nose');
      Mo.ball(A.W(add(n, [0, 0, -0.01])), [0.12 * A.S, 0.08 * A.S, 0.08 * A.S], { nu: 10, nv: 8, k: d => 1 - 0.35 * Math.max(0, -d[1]) });
      K.whiskers(A, [0.25, -0.3], { len: 1.0, n: 3 });
      if (frizz) K.headFluff(A, headFur, [[1, -0.35, 0.1], [0.9, -0.55, 0.0], [1, -0.15, -0.2], [0.8, 0.3, -0.5], [0.5, -0.3, -0.9], [0.6, -0.8, 0.3], [0.3, 0.2, -1]], { len: 0.6, w: 0.2, n: 3, out: [0, -0.3, -0.4] });
      else K.headFluff(A, headFur, [[1, -0.4, 0.0], [0.9, -0.6, -0.1]], { len: 0.2, w: 0.16, n: 3, out: [-0.3, -0.7, -0.8] });
    },
    dress: wear((k, C) => {
      const { B, H, M: Mo } = k; C.furFrom = Mo.nv;
      // chest ruff
      Mo.use(headFur);
      const r = rng(3); if (frizz) for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.2, p = B.torso(1.02, a, -0.015 * H); K.tuft(Mo, p, [Math.sin(a) * 0.4, -1, 0.5], 0.12 * H, 0.035 * H, { n: 2, c: mix(fur.c, cream, 0.7), w: B.torsoW(p), rnd: r }); }
      if (frizz) K.fluff(C, { mat: headFur, n: 110, len: 0.11, w: 0.04, dir: [0, -0.3, 0], arms: 0.3, legs: 0.12, legEnd: 0.8, c: p => (p[2] > 0.06 * H && Math.abs(p[0]) < 0.07 * H ? cream : headFur.c) });
      if (dt) { const T = K.bipedTail(C, [[0, 0, 0], [0, 0.0, -0.14], [0, -0.06, -0.26], [0, -0.14, -0.32]], [0.025, 0.016, 0.013], M.fur('#6f655c', { scale: 20 }), { n: 3 });
        Mo.use(M.hair('#2e2622', { scale: 20 }), 'tail3'); K.tuft(Mo, T.at(0.95), [0, -1, -0.5], 0.15 * H, 0.04 * H, { n: 10, spread: 0.35, grav: [0, -0.1, 0] }); }
      else K.bipedTail(C, [[0, 0, 0], [0, -0.08, -0.2], [0, -0.1, -0.42], [0, 0.05, -0.58], [0, 0.28, -0.6], [0, 0.36, -0.52]], [0.035, 0.033, 0.03, 0.026].map(x => x * (frizz ? 2.2 : 1)), headFur,
        { n: 5, nv: 28, nu: 10, c: t => mix(headFur.c, col('#8a4214'), ss(0.2, 0.7, Math.sin(t * 34)) * 0.8), shape: frizz ? (a, t) => 1 + 0.2 * Math.sin(a * 5 + t * 30) : undefined, k: 40, g: 0.1 });
      if (diap) { K.diaper(C, '#f2efe8', { puff: 0.03, u1: 0.25 }); return; }
      {
        k.belt(M.leather('#3e2a1c'), { u: 0.14, w: 0.11, off: 0.012, tilt: 0.06, side: 0.05, buckle: '#b8bcc4', bs: 0.8 });
        // cup hilt of the rapier at the hip
        const { p } = k.on(0.16, 0.7, 0.045, M.silver()); const w = Mo.w('hips'); Mo.use(M.silver(), w);
        const d = norm([0.55, -0.5, -0.65]), F = frame(norm([0.5, 0.3, 0.8]));
        Mo.ball(p, [0.06 * H, 0.06 * H, 0.035 * H], { F, v0: -1, v1: 1, nu: 14, nv: 8, shape: q => [q[0] * 0.06 * H, q[1] * 0.06 * H, (q[2] < 0 ? q[2] * 0.04 : q[2] * 0.008) * H] });
        Mo.ball(madd(p, F[2], 0.06 * H), 0.014 * H, { nu: 8, nv: 6 });
        Mo.use(M.leather('#2a1c14'), w); Mo.tube([p, madd(p, F[2], 0.055 * H)], 0.01 * H, { nu: 6, nv: 1 });
        Mo.tube([p, B.torso(0.02, 1.5, 0.03 * H), madd(B.torso(0.02, 1.5, 0.03 * H), d, 0.2 * H)], t => 0.014 * H * (1 - t * 0.5), { nu: 6, nv: 5, round1: 1 });
      }
      const boot = M.leather('#3a2c24', { scale: 14, rough: 0.45 });
      k.boots(boot, { t0: 0.85, w: 0.42, off: 0.014, cuff: M.leather('#4a382c', { scale: 14 }), cuffL: 0.4, cuffF: 0.035, flare: 0.01 });
      k.band('leg', M.leather('#6a2a20'), 1.3, { off: 0.03, w: 0.06 });
    }),
    post(C) { const { M: Mo, B } = C; K.aux(Mo, C.furFrom, p => (Mo.mats[0] && p[2] > 0.03 * B.H && Math.abs(p[0]) < 0.09 * B.H ? 0.1 : 0.5)); },
  };
  return D;
}

// A muzzled head for a biped, wrapped so hats and accessories fit it.
function muzzle(C, at, D, o = {}) {
  const Mo = C.M, S = at.S * (o.k || 1), O = add(at.O, mul(o.off || [0, 0, 0], at.S));
  const h = snoutHead(Mo, { ...D, S, O, neckW: p => [Mo.w('neck'), ss(-0.2, -0.9, p[2]) * ss(0, -0.6, p[1]) * 0.6] });
  const c = o.c || [0, 0.05, -0.1], r = o.r || [0.7, 0.8, 0.8];
  const A = K.fakeHead(Mo, h.W(c), S * (o.hs || 1), r);
  A.eyes = h.eyes.map(e => ({ c: A.L(e.c), r: e.r / A.S, F: e.F, k: e.k }));
  A.h = h; A.top = h.W([0, c[1] + r[1] * (o.hs || 1), c[2]]); A.faceC = h.W(o.face || [0, -0.1, 0.5]);
  A.spec = { neckCut: null };
  return A;
}
function neckJoin(C, A, to, r, m, o = {}) {
  const { B, M: Mo } = C, bot = [0, B.y(B.u1 - 0.15), (B.torso(B.u1, 0)[2] + B.torso(B.u1, PI)[2]) / 2], top = A.h.W(to);
  Mo.use(m);
  Mo.tube([bot, mix(bot, top, 0.5), top], t => lerp(Math.max(B.nr, r), r, t), { nu: Mo.seg(14, 8), nv: 5, w: t => (t < 0.5 ? wmix(Mo.w('chest'), Mo.w('neck'), t * 2) : wmix(Mo.w('neck'), Mo.w('head'), (t - 0.5) * 1.6)), c: o.c });
}
function noseTip(h, p, r, c = '#2a2020') { h.M.use(M.gloss(c, { rough: 0.3 }), h.fb.nose !== undefined ? 'nose' : 'head'); h.M.ball(h.W(p), mul(r, h.S), { nu: 12, nv: 8, k: d => 1 - 0.2 * Math.max(0, -d[1]) }); }

// ------------------------------------------------------------------ the three little pigs
export function pig(c) {
  const who = c.costume, g = who === 'heimie' ? 1.08 : who === 'dieter' ? 0.95 : 1;
  const base = who === 'dieter' ? '#c88a78' : who === 'heimie' ? '#c4826e' : '#cc8c7a';
  const skin = M.skin(base, { scale: 16, bump: 0.25, rough: 0.55 }), pink = col('#b86860');
  const head = at => {
    const P = { ...K.HUMAN, ex: 0.33, ey: 0.22, er: 0.15, ckw: 0.55, cky: -0.2, my: -0.5, mw: 0.3, chy: -0.78, jw: 0.55, ny: -0.12, nl: 0, ear: 0 };
    const s = new Sculpt();
    s.ell([0, 0.2, -0.1], [0.78, 0.78, 0.82], { k: 0.2 });
    s.ell([0, -0.3, 0.1], [0.86, 0.66, 0.8], { k: 0.3 });
    s.both([0.5, -0.32, 0.35], [0.38, 0.36, 0.4], { k: 0.3 });
    s.cap([0, -0.02, 0.5], [0, -0.12, 1.1], 0.46, 0.34, { k: 0.25 });
    s.ell([0, -0.55, 0.7], [0.42, 0.24, 0.36], { k: 0.2 });
    s.ell([0, -0.78, 0.4], [0.5, 0.25, 0.45], { k: 0.25 });
    s.cap([0, -0.5, -0.1], [0, -1.8, -0.15], 0.72, 0.8, { k: 0.25 });
    s.both([0.33, 0.22, 0.85], [0.19, 0.17, 0.14], { k: 0.1, sub: true });
    s.bothCap([0.15, 0.42, 0.7], [0.48, 0.42, 0.55], 0.06, 0.05, { k: 0.1 });
    return { P, S: at.S, O: at.O, sculpt: s, skin, center: [0, -0.05, 0.15], noEars: true, reach: 3,
      paint: (p, n, k) => { let o = mix(k, pink, ss(0.7, 1.3, p[2]) * 0.6 + gauss(Math.hypot(Math.abs(p[0]) - 0.55, p[1] + 0.25), 0.25) * ss(0.2, 0.6, p[2]) * 0.5); return shade(o, 1 + fbm(p[0] * 3, p[1] * 3, p[2] * 3) * 0.1); },
      eye: { x: 0.33, y: 0.22, r: 0.15, sink: 0.6, out: 0.15, aw: 1.0, au: 0.55, al: 0.4, iris: '#4a3020', iris2: '#a08060', lashK: 0.7, lashes: 0.2 },
      mouth: { y: -0.58, w: 0.32, z0: 0.2, lipU: 0.035, lipD: 0.05, full: 0.02, smile: 0.05, col: '#a85a58', colK: 0.7, up: 0.1, dn: 0.25, nTeeth: 6, teethH: 0.06, depth: 0.5, hgt: 0.18, open: 0.4 },
      jaw: [0, -0.25, 0.1], under: -0.95, nose: [0, -0.1, 1.1], noseTip: [0, -0.1, 1.4], noseR: 0.35, bMin: -1.25, neckCut: [-1.2, -0.12, 0.72], cheek: [0.55, -0.25, 0.65], cheekR: 0.3 };
  };
  return {
    skinMat: skin, head, headOff: [0, 0, -0.05],
    build: { heads: 2.9, leg: 0.25, sh: 0.2, hipW: 0.12, chestW: 0.2 * g, chestD: 0.17 * g, waistW: 0.235 * g, waistD: 0.21 * g, pelW: 0.225 * g, pelD: 0.19 * g, belly: 0.04, bellyY: 0.35, bellyS: 0.4, butt: 0.3,
      neck: 0.13, neckLen: -0.09, arm: 1.0, armR: 0.068, foreR: 0.055, wristR: 0.038, legR: 0.11, kneeR: 0.075, calfR: 0.062, ankR: 0.04, hand: 1.0, foot: 1.0, ank: 0.06, trap: 1, sq: 2.1 },
    paint: (u, a) => mix(skin.c, col('#d8a090'), ss(1.2, 0.2, ang(a)) * 0.4),
    ears: K.ears({ at: [0.5, 0.7, -0.05], dir: [0.9, 0.6, 0.1], len: 0.8, w: 0.36, th: 0.05, inner: '#c07870', bend: [0.1, -0.5, 0.4], shape: t => Math.sin(clamp(t * 0.75 + 0.25) * PI) ** 0.9 + 0.03, cup: 0.5, face: [0.4, 0.3, 1] }),
    brows: { col: '#7a5040', th: 0.3, y: 1.45, arch: 0.3 },
    hands: K.hooves('#6a4a40'), feet: K.hoofFeet('#6a4a40', { r: 1.4 }),
    hat: who === 'dieter' ? { k: 'cap', col: '#b8902c', cuff: '#987420', b: 0.8, s: 0.8, tx: -0.2, tz: 0.12 } : who === 'heimie' ? { k: 'toque', col: '#6a5a48', h: 0.9, flop: 0.2, backz: 0.2, peak: 0.1, b: 0.65, s: 0.8, tz: -0.12 } : null,
    style: { gait: 'waddle', fight: 'kungfu', special: 'fury', gesture: 1.3 },
    info: { rest: who === 'horst' ? { sm: 0.4, bi: 0.3 } : who === 'dieter' ? { bi: 0.5, sm: 0.1 } : { sm: 0.2, lid: 0.15 }, heldK: 0.7, wag: 0.5, tailK: 1.2, fidgets: ['_look', '_shift', 'scratch', 'sniff'] },
    pre({ A, M: Mo }) {
      // snout disc with nostrils
      const tip = A.front(0, -0.12, 0.3), r = 0.34 * A.S;
      Mo.use(M.skin('#c47c72', { scale: 16, bump: 0.2 }), 'nose');
      const F = frame([0, 0.12, 1]), c0 = A.W(add(tip, [0, 0, -0.12]));
      Mo.lathe([[r * 0.95, -0.2 * A.S], [r * 1.05, 0.08 * A.S], [r * 1.08, 0.16 * A.S], [r * 0.95, 0.21 * A.S], [0, 0.22 * A.S]], { at: c0, F: [F[0], F[2], mul(F[1], -1)], sz: 0.78, nu: Mo.seg(18, 10) });
      Mo.use(M.gloss('#4a2424', { rough: 0.7 }), 'nose');
      for (const k of [1, -1]) Mo.ball(inF(F, c0, [k * r * 0.38, 0, 0.215 * A.S]), [r * 0.17, r * 0.24, r * 0.06], { F, nu: 8, nv: 6 });
    },
    dress: wear((k, C) => {
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * TAU * 2; pts.push([Math.sin(a) * 0.025 * ss(0, 0.2, t), 0.03 * t + Math.cos(a) * 0.025 * ss(0, 0.2, t) - 0.02, -0.12 * t]); }
      K.bipedTail(C, pts, [0.014, 0.011, 0.006], skin, { n: 2, nv: 28, nu: 6, u: 0.15 });
    }),
  };
}

// ------------------------------------------------------------------ Big Bad Wolf
export function wolf(c) {
  const gown = !c.is('plain');
  const grey = '#6e6054', pale = col('#b8aa98'), dark = col('#3e342c');
  const fur = M.fur(grey, { scale: 9, wear: 0.05, bump: 0.8 });
  return {
    skinMat: fur,
    customHead: (at, C) => {
      const prof = [[-0.85, 0.03, 0.1, -0.1], [-0.75, 0.4, 0.5, -0.5], [-0.45, 0.66, 0.75, -0.75], [-0.05, 0.74, 0.8, -0.8], [0.35, 0.68, 0.72, -0.75], [0.65, 0.48, 0.4, -0.65], [0.95, 0.36, 0.22, -0.58], [1.4, 0.3, 0.16, -0.52], [1.8, 0.26, 0.14, -0.46], [2.0, 0.2, 0.1, -0.38], [2.1, 0.08, 0.0, -0.25], [2.12, 0.01, -0.1, -0.15]];
      const A = muzzle(C, at, {
        profile: prof, skin: fur, sq: 2.2, nz: 32, na: 26, pitch: 0.08, faceK: 0.9,
        shape(z, a, x, y) { const ruff = gauss(z + 0.05, 0.4) * gauss(y + 0.35, 0.35); x *= 1 + ruff * 0.3; const brow = gauss(z - 0.4, 0.15) * gauss(Math.abs(x) - 0.3, 0.2); if (y > 0.2) y += brow * 0.08; return [x, y]; },
        mouth: { z: 0.6, y: -0.3, slope: 0.04, smile: -0.04, smileL: 0.6, open: 0.5, fangs: 1, nT: 12, th: 0.06, tw: 0.03, sizeAt: (f, up) => (f > 0.25 && f < 0.45 ? 1.5 : 0.8), lipCol: '#2a2220', lipK: 0.9, cr: 0.35, mw: 0.3, roof: 0.1, under: 0.12, tIn: 0.7, tBack: 0.1 },
        hinge: [0, -0.2, 0.0],
        eye: { x: 0.3, y: 0.25, z: 0.48, r: 0.17, out: 0.35, up: 0.05, iris: '#b08a30', iris2: '#f0d080', au: 0.4, al: 0.38, lidCol: '#7a6c60' },
        brows: { col: '#3a3028', th: 0.32, y: 1.3, arch: 0.2 },
        nose: [0, 0.05, 1.9], noseR: 0.3, cheek: [0.55, -0.2, 0.4],
        paint(p, n, b) { let k = mix(b, pale, Math.max(ss(-0.05, -0.3, p[1]) * ss(-0.6, 0.2, p[2]), ss(0.4, 0.8, Math.abs(p[0])) * ss(0.1, -0.3, p[1])) * 0.85); k = mix(k, dark, ss(0.3, 0.7, p[1]) * ss(0.4, 0.0, Math.abs(p[0])) * 0.6); k = mix(k, pale, gauss(Math.hypot(Math.abs(p[0]) - 0.32, p[1] - 0.48, p[2] - 0.5), 0.1) * 0.7); return shade(k, 1 + fbm(p[0] * 3, p[1] * 3, p[2] * 3) * 0.15); },
      }, { k: 1.15, off: [0, 0, -0.4], c: [0, 0.05, -0.1], r: [0.72, 0.78, 0.8], face: [0, -0.05, 0.8] });
      const h = A.h, Mo = C.M;
      noseTip(h, [0, 0.04, 2.02], [0.17, 0.13, 0.14], '#1e1a1a');
      for (const [s, k] of [['L', 1], ['R', -1]]) K.ear(Mo, s, h.W([0.45 * k, 0.58, -0.15]), [(gown ? 0.8 : 0.45) * k, 1, 0.0], { len: 0.85 * h.S, w: 0.32 * h.S, th: 0.07 * h.S, mat: fur, inner: '#a89080', face: [0.3 * k, 0, 1], shape: t => (1 - t) ** 0.8 + 0.03, cup: 0.7 });
      Mo.use(fur, 'head'); const r = rng(5);
      for (const k of [1, -1]) for (let i = 0; i < 4; i++) K.tuft(Mo, h.W([0.75 * k, -0.1 - i * 0.15, 0.0 - i * 0.1]), [k, -0.6 - i * 0.2, -0.4], 0.4 * h.S, 0.16 * h.S, { n: 3, rnd: r, c: mix(fur.c, pale, 0.3 + i * 0.2) });
      neckJoin(C, A, [0, -0.3, -0.3], 0.5 * h.S, fur, { c: (t, a) => mix(fur.c, pale, ss(0, 0.8, Math.sin(a)) * 0.8) });
      return A;
    },
    build: { heads: 5.2, leg: 0.46, sh: 0.125, hipW: 0.065, chestW: 0.11, chestD: 0.085, waistW: 0.09, waistD: 0.075, pelW: 0.1, pelD: 0.08, belly: 0.02, neck: 0.05, neckLen: 0.03, hunch: 0.03, headZ: 0.03,
      arm: 1.08, armR: 0.034, foreR: 0.029, wristR: 0.022, legR: 0.058, kneeR: 0.037, calfR: 0.035, ankR: 0.026, hand: 1.15, foot: 1.15, trap: 0.8 },
    paint: (u, a) => mix(fur.c, pale, ss(1.0, 0.3, ang(a)) * 0.8),
    hands: K.paws({ c: '#5e5248', pad: '#3a3030', s: 1.05 }), feet: K.pawFeet({ c: '#5e5248', r: 0.3, len: 0.95, toes: 4, claw: '#2a2420' }),
    hat: gown ? { k: 'custom', m: M.linen('#dcc4c4'), b: 0.75, tx: -0.35, dz: -0.1, s: 0.85, fn: X => { X.lathe([[0.95, -0.1], [1.12, 0.12], [1.05, 0.4], [0.6, 0.6], [0, 0.65]], { smooth: true, nv: 8, shape: (a, v) => 1 + 0.05 * Math.sin(a * 12) }); X.use(M.linen('#ece2e0')); X.lathe([[0.95, -0.1], [1.18, -0.14], [1.22, -0.04], [1.0, 0.06]], { shape: a => 1 + 0.07 * Math.sin(a * 16), nu: 48 }); } } : null,
    style: { stance: 'slouch', arms: 0.7, fight: 'brute', special: 'default', lean: 0.05 },
    info: { rest: { lid: 0.35, sm: -0.15, bi: -0.1 }, furLen: 0.012, eye: [0.66, 0.45, 0, 1], wag: 0.15, faceSize: 0.3, fidgets: ['_look', 'yawn', 'scratch', 'sniff', 'sigh'] },
    dress: wear((k, C) => {
      const { B, H, M: Mo } = k;
      if (gown) {
        const pk = M.dots('#c49aa0', '#b88a94', { scale: 18, wear: 0.3 }), lace = M.linen('#e4d8d4');
        k.gown(pk, { neck: 'crew', depth: 0.08, sleeve: 1.7, sl: { loose: 0.25, baggy: 0.2, cuff: lace, cuffF: 0.012 }, loose: 0.012, folds: 1.5, trim: lace, sk: { hem: 0.1, flare: 0.07, off: 0.02, hideLegs: false, foldA: 0.014 } });
        W.collar(B, lace, { kind: 'flat', drop: 0.14, gap: 0.05, scallop: 0.03, n: 14, off: 0.016 });
        W.bow(B, k.at(0.98, 0, 0.025), '#a86078', 0.8);
        W.buttons(B, '#f0e8e4', { n: 4, u0: 0.5, u1: 0.9, off: 0.016 });
      }
      K.bipedTail(C, gown ? [[0, -0.1, -0.06], [0, -0.14, -0.16], [0, -0.22, -0.24], [0, -0.32, -0.26]] : [[0, 0, 0], [0, -0.04, -0.12], [0, -0.16, -0.2], [0, -0.28, -0.22]], [0.025, 0.045, 0.05, 0.035, 0.01], fur, { n: 4, nv: 14, nu: 10, shape: (a, t) => 1 + 0.1 * Math.sin(a * 6 + t * 12), c: (t, a) => mix(mix(fur.c, dark, ss(0, 1, -Math.sin(a)) * 0.4), pale, ss(0.75, 0.95, t)) });
    }),
    post(C) { C.D.info.faceC = C.A.faceC; },
    sockets: C => ({ head: ['head', C.A.top] }),
  };
}

// ------------------------------------------------------------------ blind mouse
export function mouse(c) {
  const fur = M.fur(K.pick(['#8a8078', '#9a8c80', '#7c726c'], c.v), { scale: 40, wear: 0, bump: 0.6 }), pale = col('#c8bcb0'), pinkM = M.skin('#d8a0a0', { scale: 40 });
  return {
    skinMat: fur,
    customHead: (at, C) => {
      const prof = [[-0.9, 0.03, 0.1, -0.1], [-0.8, 0.45, 0.5, -0.45], [-0.4, 0.78, 0.8, -0.7], [0.1, 0.82, 0.8, -0.72], [0.6, 0.62, 0.55, -0.6], [1.1, 0.36, 0.25, -0.42], [1.5, 0.18, 0.08, -0.28], [1.65, 0.08, -0.02, -0.18], [1.68, 0.01, -0.08, -0.12]];
      const A = muzzle(C, at, {
        profile: prof, skin: fur, sq: 2.1, nz: 22, na: 20, nj: 8, pitch: 0.05,
        mouth: { z: 0.75, y: -0.3, slope: 0.15, smile: 0.1, smileL: 0.4, open: 0.5, teeth: false, lipCol: '#5a4040', cr: 0.35, mw: 0.3, under: 0.15 },
        hinge: [0, -0.2, 0.2],
        eye: { x: 0.36, y: 0.22, z: 0.62, r: 0.17, out: 0.45, iris: '#201810', au: 0.7, al: 0.6 },
        nose: [0, -0.05, 1.6], noseR: 0.3,
        paint: (p, n, b) => mix(b, pale, ss(-0.1, -0.4, p[1]) * 0.8),
      }, { k: 1.0, off: [0, 0, -0.3], c: [0, 0.05, -0.05], r: [0.8, 0.8, 0.85], face: [0, 0, 0.6] });
      const h = A.h, Mo = C.M;
      noseTip(h, [0, -0.06, 1.66], [0.13, 0.11, 0.12], '#c87078');
      Mo.use(M.gloss('#f4f0e0'), 'head'); for (const k of [1, -1]) Mo.box(h.W([0.05 * k, -0.27, 1.42]), [0.045 * h.S, 0.08 * h.S, 0.02 * h.S], { n: 1 });
      for (const [s, k] of [['L', 1], ['R', -1]]) {
        K.ear(Mo, s, h.W([0.5 * k, 0.55, -0.3]), [0.8 * k, 0.8, -0.1], { len: 1.1 * h.S, w: 0.55 * h.S, th: 0.06 * h.S, mat: fur, inner: '#d8a0a0', innerK: 1, face: [0.4 * k, 0, 1], shape: t => Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) * 0.9 + 0.1, cup: 0.6 });
        Mo.use(M.gloss('#e8e0d8', { rough: 0.5 }), 'head');
        for (let i = 0; i < 3; i++) Mo.tube([h.W([0.2 * k, -0.1, 1.3]), h.W([0.7 * k, -0.05 - i * 0.1, 1.4]), h.W([1.2 * k, -0.1 - i * 0.2, 1.3])], t => 0.015 * h.S * (1 - t * 0.8), { nu: 3, nv: 3 });
      }
      neckJoin(C, A, [0, -0.3, -0.2], 0.5 * h.S, fur);
      return A;
    },
    glasses: { dark: true, r: 1.6, col: '#18181c', th: 2, fwd: 1.2 },
    build: { heads: 3.0, leg: 0.3, sh: 0.12, hipW: 0.08, chestW: 0.13, chestD: 0.12, waistW: 0.16, waistD: 0.15, pelW: 0.18, pelD: 0.16, belly: 0.03, neck: 0.08, neckLen: -0.05,
      arm: 0.9, armR: 0.042, foreR: 0.035, wristR: 0.028, legR: 0.08, kneeR: 0.05, calfR: 0.04, ankR: 0.03, hand: 1.1, foot: 1.6, ank: 0.05, trap: 0.8, sq: 2 },
    paint: (u, a) => mix(fur.c, pale, ss(1.0, 0.3, ang(a)) * 0.8),
    hands: K.paws({ mat: pinkM, s: 1 }), feet: K.pawFeet({ mat: pinkM, r: 0.22, len: 1.0 }),
    style: { gait: 'bouncy', fight: 'sloppy', special: 'trip', stride: 1.2, armFwd: 0.3 },
    info: { rest: { sm: 0.4, bi: 0.3 }, heldK: 0.25, furLen: 0.004, faceSize: 0.07, extent: 0.32, wag: 0.3, tailK: 1.3, fidgets: ['_look', 'sniff', '_shift'] },
    dress: wear((k, C) => { K.bipedTail(C, [[0, 0, 0], [0, -0.18, -0.2], [0.05, -0.26, -0.5], [0.15, -0.26, -0.8], [0.3, -0.22, -0.95]], [0.022, 0.016, 0.01, 0.004], pinkM, { n: 5, nv: 16, nu: 6, k: 30 }); }),
    post(C) { C.D.info.faceC = C.A.faceC; },
    sockets: C => ({ head: ['head', C.A.top] }),
  };
}
