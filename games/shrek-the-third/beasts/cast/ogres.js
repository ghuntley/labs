// Shrek, Fiona and the triplets.
import * as K from '../build/kit.js';
import { shrekHead, fionaHead, babyHead} from '../build/faces.js';
const { M, W, wear, lerp, ss, add, col, shade, mat, frame, PI, TAU, rng, clamp} = K;

// Towering powdered court wig: a broad cone split into twin peaks, ringed with curls and dotted with bows.
const courtWig = (tall, bowC, wide = 1) => ({ style: 'custom', col: '#d8d0c6', scale: 12, fn(X, L) {
  const { A, K: S, M: Mo, c, lc } = X;
  L.cap(A, { front: 0.5, side: -0.1, back: -0.7, vol: 0.14, clump: 0.1 });
  const y0 = -0.62, y1 = 1.0 + tall, zc = -0.25, rows = 8 + Math.round(tall * 3);
  // each half is a full, leaning cone; together one broad mass that parts into two peaks
  const cone = y => { const t = clamp((y - y0) / (y1 - y0)), f = (1 - t) ** 0.8 * (1 - 0.12 * ss(0.15, 0, t)); return { cx: wide * lerp(0.45, 0.34, t), rx: wide * (0.08 + 0.92 * f), rz: 0.08 + 0.95 * f }; };
  const at = (k, y, a, e = 0) => { const q = cone(y); return [k * q.cx + Math.sin(a) * (q.rx + e), y, zc + Math.cos(a) * (q.rz + e)]; };
  const det = clamp(Mo.detail, 0.5, 1);
  for (const k of [1, -1]) {
    Mo.grid(Math.round(30 * det), Math.round(rows * 3 * det), (u, v) => {
      const y = lerp(y0, y1, v), a = k * lerp(lerp(0.5, -1.5, ss(0.35, 0.62, y)), PI + 1.5, u);
      const row = v * rows, ri = Math.floor(row), fr = row - ri, curl = Math.sin(fr * PI) ** 0.7, bump = 0.5 + 0.5 * Math.cos(a * 9 + ri * 2.1);
      const side = ss(0.55, 0.9, y) * (1 - ss(0.3, 1.1, Math.abs(a))); // smoother swept front
      const e = (0.1 * curl * (0.6 + 0.4 * bump) - 0.04) * (1 - 0.7 * side) * lerp(0.3, 1, ss(0, 0.06, v)) * lerp(1, 0.4, ss(0.8, 1, v));
      const g = lerp(curl * (0.7 + 0.3 * bump), 0.8, side * 0.7);
      return { p: A.W(at(k, y, a, e)), c: shade(c, 0.8 + 0.2 * g), ao: 0.7 + 0.3 * g };
    }, { flip: k < 0, cap1: true });
    // locks swept up from the forehead toward each peak
    for (let i = 0; i < 4; i++) { const t = i / 3, a = k * lerp(-0.5, 0.9, t);
      L.lock(A, [S.at(k * lerp(0.02, 0.8, t), lerp(0.5, 0.25, t), 0.06), at(k, 0.85, a, 0.06), at(k, lerp(1.0, y1, 0.45), a, 0.05), at(k, y1 - 0.15, a, 0.0)], { w: 0.24, th: 0.1, ...lc(1.02), hold: 0.6, n: Mo.seg(10, 5), ctr: [k * 0.4, 0.6, zc] }); }
    // rolled curls beside the face
    for (let i = 0; i < 4; i++) { const y = 0.42 - i * 0.3, p = at(k, y, k * 0.5, 0.0);
      Mo.tube([A.W(add(p, [-k * 0.05, 0, 0.12])), A.W(at(k, y, k * 1.1, 0.04)), A.W(at(k, y, k * 1.8, 0.0))], t => 0.16 * A.S * lerp(1, 0.7, t), { nu: 8, nv: 6, round0: 0.6, ncap: 2, c: (t, a) => shade(c, 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(a))) }); }
  }
  const r = rng(8); Mo.use(M.satin(bowC), 'head');
  const bows = Mo.detail > 0.6 ? 10 : 6;
  for (let i = 0; i < bows; i++) { const k = i % 2 ? 1 : -1, y = lerp(1.0, y1 - 0.4, (i >> 1) / (bows / 2 - 1)), a = k * ((i >> 1) % 2 ? 0.7 : -0.15) + (r() - 0.5) * 0.2;
    const p = at(k, y, a, 0.16), F = frame([Math.sin(a), 0.3, Math.cos(a)]);
    for (const q of [1, -1]) Mo.ball(A.W(K.inF(F, p, [q * 0.07, 0, 0])), [0.075 * A.S, 0.05 * A.S, 0.035 * A.S], { F, nu: 6, nv: 4 }); }
} });

function shackles(k) {
  const { B, M: Mo, H } = k, iron = M.metal('#5c5e64', { rough: 0.45, wear: 0.8 });
  B.both((s, q) => {
    W.shackle(B, 'arm', s, 1.85, { m: iron, off: 0.022 }); W.shackle(B, 'leg', s, 1.7, { m: iron, off: 0.03 });
    const a = B.arm(s, 1.85, -PI / 2, 0.03 * H);
    W.chainLoop(B, [a, add(a, [0.01 * q * H, -0.08 * H, 0.02 * H]), add(a, [0.0, -0.16 * H, 0.05 * H])], { m: iron, r: 0.011, w: () => Mo.w('foreArm' + s) });
    const f = B.leg(s, 1.7, PI / 2, 0.035 * H);
    W.chainLoop(B, [f, add(f, [0.05 * q * H, -0.06 * H, 0.03 * H]), [f[0] + 0.1 * q * H, 0.012 * H, f[2] + 0.08 * H]], { m: iron, r: 0.011, w: () => Mo.w('shin' + s) });
  });
  W.chainLoop(B, Array.from({ length: 13 }, (_, i) => B.torso(0.95 - 0.1 * Math.max(0, Math.cos(i / 12 * TAU)), i / 12 * TAU, 0.03 * H)), { m: iron, r: 0.012, w: p => B.torsoW(p) });
}

export function shrek(c) {
  const skin = M.skin('#8a9a30', { scale: 9, bump: 0.3, rough: 0.55 });
  const royal = c.is('royal'), night = c.is('nightshirt'), grad = c.is('graduate'), bare = night || grad;
  const D = {
    skinMat: skin, head: at => shrekHead(at, royal ? { lipCol: '#b03040', lipK: 0.95, lidCol: '#8a5a9a', lidK: 0.7, blush: '#c06060', blushK: 0.5, ogre: null } : {}),
    noEars: royal,
    build: { heads: 4.4, leg: 0.36, sh: 0.2, hipW: 0.1, chestW: 0.2, chestD: 0.145, waistW: 0.215, waistD: 0.165, pelW: 0.19, pelD: 0.145, belly: 0.075, bellyY: 0.34, bellyS: 0.36, pec: bare ? 0.012 : 0,
      neck: 0.085, neckLen: -0.06, arm: 1.12, armR: 0.06, foreR: 0.054, wristR: 0.04, legR: 0.085, kneeR: 0.06, calfR: 0.058, ankR: 0.042, hand: 1.3, thick: 1.55, handW: 1.12, foot: 1.08, footW: 1.2, hunch: 0.03, headZ: 0.05, trap: 1, armPull: 0.15, crown: 1.0, chinK: 1.0 },
    style: { stance: 'heavy', width: 0.06, sway: 1.6, bob: 1.2, arms: 0.9, fight: 'brute', stride: 1.15 },
    info: { sss: '#c8a030', rest: { bi: -0.1, sm: 0.1 }, fidgets: ['_look', 'scratch', '_stretch', 'burp', '_shift'] },
    footO: { w: 0.46, toes: 4 },
  };
  if (c.is('muddy')) D.info.fx = { mud: 0.8 };
  if (c.is('chained')) D.info.fx = { noChains: 1 };
  if (royal) D.hair = courtWig(1.1, '#c8503a', 1.0);
  if (grad) D.hat = { k: 'mortar', col: '#2a3a8a', tassel: '#e0b040', b: 0.6, s: 0.95 };
  D.dress = wear(k => {
    const { B, H, M: Mo } = k;
    if (royal) {
      const pur = M.brocade('#5a3a78', '#8a6aa4', { scale: 6, vary: 0.6 }), lil = M.satin('#6e4c92', { rough: 0.45 }), wht = M.linen('#e6e0d4'), gold = M.trim('#b89448', '#d8bc78');
      k.top(pur, { neck: 'high', u0: 0.15, off: 0.012, sleeve: 0, puff: 0.012, smooth: true });
      k.sleeves(lil, { len: 1.8, puff: 0.028, p0: -0.1, pl: 0.9, gather: 0.006, cuff: gold, cuffL: 0.3, cuffF: 0.03, off: 0.01, bell: 0.02, b0: 1.4 });
      k.band('arm', gold, 0.8, { off: 0.016, w: 0.1 });
      const S = k.skirt(pur, { u0: 0.3, hem: 0.27, flare: 0.08, off: 0.016, open: t => 0.04 + t * 0.12, folds: 10, foldA: 0.004, trim: gold, trimH: 0.07, facing: gold, facingW: 0.018 });
      for (const a of [-0.55, 0.55, -1.15, 1.15]) { W.strip(B, gold, a, { u0: 0.3, u1: 1.05, w: 0.045, off: (u) => (0.015 + 0.012 * Math.sin(clamp((u - 0.15) / 0.9) * PI)) * H }); k.skirtPanel(S, gold, { a, w: 0.04, t1: 0.9 }); }
      k.belt(gold, { u: 0.3, w: 0.07, off: 0.03, bs: 1.2 });
      W.collar(B, wht, { kind: 'ruff', r: 0.16, r0: 0.08, th: 0.02, n: 40, u: 1.01, tilt: 0.03, pleat: 0.3, sz: 0.9 });
      k.pants(M.satin('#5e4084'), { len: 0.95, puff: 0.045, pl: 0.95, gather: 0.008 });
      k.band('leg', gold, 0.95, { off: 0.014, w: 0.1 });
      B.both(s => B.limb('leg', s, M.knit('#d8d0dc', { bump: 0.4 }), { t0: 0.9, t1: 2.05, off: 0.003 * H })); k.cover.legs = 2;
      k.shoes(M.leather('#3a2448'), { w: 0.46, buckle: '#d8a840' });
      return;
    }
    if (bare) {
      if (grad) {
        k.pants(M.dots('#e8e4dc', '#c03040', { scale: 12 }), { len: 0.7, baggy: 0.15, u1: 0.12 });
        k.belt(M.cloth('#4060a0'), { u: 0.12, w: 0.05, off: 0.008, buckle: false });
        W.necklace(B, M.satin('#c03030'), { low: 0.72, r: 0.008, off: 0.006, gem: false });
        W.necklace(B, M.satin('#3050b0'), { low: 0.7, r: 0.006, off: 0.012, gem: false });
        const { p, F } = k.on(0.66, 0, 0.012, M.gold()); Mo.ball(p, [0.035 * H, 0.035 * H, 0.008 * H], { F });
        k.emblem(M.skin('#6a7424'), 'disc', 0.3, 0, 0.008, { off: 0.0005, th: 0.001 });
      } else {
        // loose nightshirt hanging open over the chest
        const ns = M.stripes('#d8ccb4', '#b8a890', { scale: 10 });
        k.top(ns, { neck: 'v', depth: 0.45, u0: 0.1, sleeve: 1.6, sl: { loose: 0.2, baggy: 0.15 }, loose: 0.01, folds: 1.6, trim: M.braid('#8a6a50') });
        k.skirt(ns, { u0: 0.25, hem: 0.17, flare: 0.05, off: 0.016, folds: 10, foldA: 0.012, trim: M.braid('#8a6a50'), trimH: 0.05 });
        W.laces(B, '#6a4a30', { u0: 0.7, u1: 0.85, w: 0.12, n: 2, off: 0.016 * H });
      }
      return;
    }
    const shirt = M.linen('#c4b696', { scale: 8, wear: 0.7 }), vest = mat('scales', '#5e3e28', { scale: 7, rough: 0.55, bump: 1.5 });
    k.top(shirt, { neck: 'crew', depth: 0.06, u0: 0.1, sleeve: 1.85, sl: { loose: 0.12, baggy: 0.14 }, loose: 0.006, folds: 1.5 });
    const S = k.skirt(shirt, { u0: 0.2, hem: 0.25, flare: 0.02, off: 0.008, folds: 9, foldA: 0.008, rag: 0.008 });
    k.pants(M.plaid('#5a4630', '#3a2c20', { scale: 10 }), { len: 1.6, baggy: 0.12 });
    W.vest(B, vest, { u0: a => 0.5 + 0.05 * Math.max(0, Math.cos(a)), gap: 0.14, open: 0.22, vbot: 0.6, vtop: 1.12, off: 0.016, arm: 0.74, strap: 1.15, thick: 0.01, lift: (u) => 0.006 * H * ss(0.9, 0.2, u) });
    // lace across the chest
    Mo.use(M.leather('#3a2618'), 'chest');
    const l = B.torso(0.62, 0.2, 0.024 * H), r = B.torso(0.62, -0.2, 0.024 * H), mid = B.torso(0.6, 0, 0.026 * H);
    Mo.tube([l, mid, r], 0.004 * H, { nu: 5, nv: 6 });
    for (const q of [1, -1]) Mo.tube([mid, add(mid, [q * 0.012 * H, -0.03 * H, 0.012 * H]), add(mid, [q * 0.018 * H, -0.06 * H, 0.02 * H])], 0.0035 * H, { nu: 4, nv: 4 });
    k.belt(M.leather('#4a3020'), { u: 0.13, w: 0.055, off: 0.008, tilt: 0.05, buckle: false, over: S });
    k.boots(M.leather('#4a3222'), { t0: 1.5, w: 0.48, cuff: M.leather('#553a28'), cuffL: 0.18, cuffF: 0.014, off: 0.012 });
    if (c.is('chained')) shackles(k);
  });
  return D;
}

export function fiona(c) {
  const skin = M.skin('#93a03a', { scale: 10, bump: 0.2, rough: 0.52 });
  const red = '#8a3418';
  const D = {
    fem: 1, skinMat: skin, head: at => fionaHead(at, c.is('royal') ? { lipCol: '#c02838', lipK: 1, lidCol: '#7a5aa0', lidK: 0.8, blush: '#d06060', blushK: 0.55 } : {}),
    build: { heads: 5.0, leg: 0.44, sh: 0.125, hipW: 0.075, chestW: 0.118, chestD: 0.085, waistW: 0.112, waistD: 0.088, pelW: 0.14, pelD: 0.105, belly: 0.022, bellyY: 0.25, bust: 0.022, butt: 0.25,
      neck: 0.05, neckLen: 0.0, arm: 1.0, armR: 0.037, foreR: 0.031, wristR: 0.022, legR: 0.068, kneeR: 0.042, calfR: 0.043, ankR: 0.028, hand: 1.05, thick: 1.3, foot: 1.0, trap: 0.5 },
    hair: { style: 'fiona', col: red, col2: '#a84a22' },
    hat: { k: 'tiara', b: 1.0, dy: 0.12, s: 0.65, h: 0.42, tx: 0.15, dz: 0.2, bone: false },
    style: { fight: 'kungfu', special: 'fury', sway: 1.2, noButt: 1, stride: 1.05 },
    info: { sss: '#c8a030', rest: { sm: 0.25 }, fidgets: ['_look', '_shift', 'hair_flip', '_stretch'] },
  };
  if (c.is('royal')) { D.hair = courtWig(1.3, '#c8503a', 0.95); D.hat = null; D.noEars = true; }
  if (c.is('nightgown')) D.hat = null;
  if (c.is('battle')) D.hat = { ...D.hat, col: '#c8ccd8' };
  if (c.is('flowers')) D.hat = { k: 'flowers', b: 0.6, pad: 0.26, n: 14, size: 0.27, cols: ['#d8304a', '#f080a0', '#f4ece4', '#c02848', '#f0a0b8'], bone: false };
  if (c.is('battle')) { D.info.rest = { bi: -0.25, sm: 0.15 }; D.style.stance = 'hips'; }
  D.dress = wear(k => {
    const { B, H } = k;
    if (c.is('royal')) {
      const rose = M.brocade('#9a4434', '#c48262', { scale: 6, vary: 0.6 }), pnk = M.satin('#c07a74', { rough: 0.45 }), gold = M.trim('#b89448', '#d8bc78'), wht = M.linen('#e6e0d4');
      k.top(rose, { neck: 'high', u0: 0.2, off: 0.01, sleeve: 1.85, sl: { puff: 0.028, pl: 0.9, gather: 0.005, cuff: wht, cuffF: 0.018, off: 0.008 } });
      for (const a of [-0.6, -0.2, 0.2, 0.6]) W.strip(B, pnk, a, { u0: 0.3, u1: 1.05, w: 0.07, off: 0.014 * H });
      const S = k.skirt(rose, { u0: 0.32, hem: 0.01, flare: 0.2, off: 0.014, shape: t => Math.sin(t * PI / 2) ** 0.6, sx: 1.25, sz: 0.9, folds: 12, foldA: 0.006, trim: gold, band: [[0.82, 0.03, gold]] });
      k.skirtPanel(S, pnk, { w: t => 0.28 + 0.1 * t, edge: gold });
      k.belt(gold, { u: 0.32, w: 0.06, off: 0.022 });
      W.collar(B, wht, { kind: 'ruff', r: 0.12, r0: 0.05, th: 0.02, n: 36, u: 1.07, tilt: 0.02, pleat: 0.3 });
      k.shoes('#6a3020'); return;
    }
    if (c.is('nightgown')) {
      const lace = M.damask('#e4dcd4', '#faf6f2', { scale: 10 });
      k.gown(lace, { neck: 'scoop', depth: 0.28, sleeve: 0.45, sl: { puff: 0.012, pl: 0.5, cuff: '#f8f4f0' }, trim: M.satin('#f4ece4'), sk: { flare: 0.07, hem: 0.06, foldA: 0.014 }, folds: 1.2 });
      W.bow(B, k.at(0.8, 0, 0.012), '#e0a0b0', 0.6);
      k.shoes(M.fur('#d8b0b8'), { w: 0.42 }); return;
    }
    if (c.is('battle', 'flowers')) {
      // periwinkle damask overdress wrapped in a deep V over a plainer kirtle
      const blue = M.damask('#5a6688', '#7a86a6', { scale: 4.5, vary: 0.7, rough: 0.65 }), under = M.cloth('#4a587e', { sheen: 0.6 }), edge = M.braid('#8e94a8', '#767c92', { vary: 0.5 });
      const fight = c.is('battle');
      k.top(under, { neck: 'square', depth: 0.34, u0: 0.2, sleeve: 1.92, sl: { loose: 0.05, off: 0.003 } });
      k.skirt(under, { u0: 0.3, hem: fight ? 0.06 : 0.015, flare: 0.08, sz: 0.85, back: -0.3, folds: 9, foldA: 0.01, hideLegs: !fight });
      if (fight) { B.both(s => B.limb('leg', s, M.cloth('#444c68'), { t0: 0.3, t1: 2.05, off: 0.003 * H })); k.cover.legs = 2; }
      W.vest(B, blue, { u0: 0.25, gap: 0.0, open: 0.5, straight: true, vbot: 0.45, vtop: 1.12, off: 0.011, band: edge, bandW: 0.022, arm: 0.72, strap: 1.2 });
      k.sleeves(blue, { len: 0.72, off: 0.009, loose: 0.12, cuff: edge, cuffL: 0.14, cuffF: 0.002 });
      k.skirt(blue, { u0: 0.36, hem: fight ? 0.1 : 0.03, flare: 0.105, sz: 0.85, back: -0.3, off: 0.014, open: t => 0.02 + ss(fight ? 0.15 : 0.4, 1, t) ** 1.5 * (fight ? 0.6 : 0.45), folds: 10, foldA: 0.01, facing: edge, facingW: 0.022, trim: edge, trimH: 0.025, follow: 'skirt', hideLegs: false });
      W.strip(B, edge, 0, { u0: 0.3, u1: 0.47, w: 0.16, off: 0.014 * H });
      W.necklace(B, '#b8bcc4', { low: 0.84, gem: '#2a6aa0', gr: 0.012 });
      k.shoes('#3a4060');
      return;
    }
    const green = M.velvet('#24482a'), sage = M.damask('#6e7a58', '#8e946e', { scale: 8 }), edge = M.trim('#8a7c60', '#b8a880');
    k.top(green, { neck: 'square', depth: 0.3, u0: 0.15, trim: edge, trimW: 0.05, sleeve: 1.92, sl: { puff: 0.013, pl: 0.85, gather: 0.003, cuff: edge, cuffL: 0.1 } });
    k.band('arm', edge, 0.75, { off: 0.011, w: 0.07 });
    k.panel(sage, { u0: 0.12, u1: 0.78, w: u => lerp(0.32, 0.52, ss(0.2, 0.78, u)), edge, off: 0.008 });
    const S = k.skirt(green, { u0: 0.24, hem: 0.02, flare: 0.1, sz: 0.88, back: -0.3, pow: 1.0, folds: 10, foldA: 0.011, trim: edge, trimH: 0.03 });
    k.skirtPanel(S, sage, { w: t => 0.32 + 0.12 * t, edge });
    k.belt(edge, { u: 0.24, w: 0.05, off: 0.022, tilt: 0.1, buckle: '#c8b080' });
    W.necklace(B, '#b8bcc4', { low: 0.84, gem: '#1a9a6a', gr: 0.012 });
    k.shoes('#3a2a1e');
  });
  return D;
}

export function baby(c) {
  const girl = c.is('felicia'), farkle = c.is('farkle');
  const skin = M.skin(girl ? '#9aa83e' : farkle ? '#8e9c34' : '#94a43a', { scale: 30, bump: 0.15 });
  return {
    skinMat: skin,
    head: at => babyHead(at, { skinMat: skin, ...(girl ? { iris: '#3a6a9a', iris2: '#90b8d0', lashes: 0.45, brows: { col: '#8a3a1a', th: 0.18, y: 1.5, arch: 0.45 }, lipCol: '#b86a58' } : farkle ? { er: 0.18, mw: 0.27, ntip: 0.155, brows: { col: '#4a3a1c', th: 0.28, y: 1.45 } } : {}) }),
    build: { heads: 2.5, leg: 0.27, sh: 0.17, hipW: 0.1, chestW: 0.17, chestD: 0.14, waistW: 0.2, waistD: 0.17, pelW: 0.19, pelD: 0.16, belly: 0.05, bellyY: 0.4, neck: 0.09, neckLen: -0.04,
      arm: 0.85, armR: 0.06, foreR: 0.055, wristR: 0.045, legR: 0.1, kneeR: 0.085, calfR: 0.085, ankR: 0.07, hand: 1.4, thick: 1.6, fingers: 4, flen: 0.7, foot: 1.3, footW: 1.3, ank: 0.08, trap: 0.6, jiggle: 0.02 },
    hair: girl ? { style: 'tuft', col: '#b04a1c', n: 5 } : farkle ? null : null,
    handO: { flen: 0.45 }, feet: K.pawFeet({ r: 0.42, len: 0.9, toes: 4 }),
    style: { stance: 'toddler', toddler: 1, width: 0.1, sway: 2.5, roll: 2, stride: 0.9, fight: 'sloppy', special: 'fury' },
    info: { sss: '#c8a030', rest: { sm: 0.5, bi: 0.2 }, eye: [0.62, 0.55, 0, 1], heldK: 0.5, fidgets: ['_look', '_shift'] },
    dress: wear((k, C) => {
      K.diaper(C, '#f2efe8', { puff: 0.03 });
      if (girl) { const p = k.A.W([0.25, 0.98, 0.2]); W.bow(k.B, p, '#e05a8a', 2.2, { w: k.M.w('head'), n: [0.3, 0.6, 1], tl: 1.2 }); }
      if (farkle) k.panel(M.cloth('#d8a840'), { u0: 0.55, u1: 1.1, w: u => 0.25 + 0.5 * Math.sin(clamp((u - 0.5) / 0.7) * PI * 0.8), off: 0.012 });
    }),
  };
}
