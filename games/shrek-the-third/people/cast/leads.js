// Artie and Prince Charming.
import * as K from '../../beasts/build/kit.js';
import { GOLD, SILV, ERMINE, eyes, scatter, skirtEmblem, wings, hose, doublet, schoolTunic } from './common.js';
const { M, W, wear, lerp, ss, gauss, add, mul, mix, col, shade, mat, PI, TAU, ang } = K;

export function artie(c) {
  const crowned = c.is('crowned'), arm = c.is('armour');
  return {
    skin: '#d09a7a',
    build: K.build('teen', { heads: 6.0, sh: 0.112, chestW: 0.086, waistW: 0.072, armR: 0.026, foreR: 0.022, neck: 0.029, neckLen: 0.04 }),
    head: K.face('teen', { ...eyes('hazel'), jw: 0.39, jr: 0.2, chw: 0.18, chr: 0.16, chy: -0.85, ckw: 0.4, ckr: 0.21, apple: 0.1, np: 0.16, ntip: 0.105, nw: 0.075, nbridge: 0.07, er: 0.15, au: 0.47, al: 0.33, mw: 0.235, lipU: 0.045, lipD: 0.06, brow: 0.06, blushK: 0.15,
      brows: { col: '#6a4424', th: 0.3, arch: 0.25, y: 1.4 } }),
    hair: { style: 'mane', col: '#6e4424', col2: '#8a5a30', len: 0.8, vol: 0.12, part: 0.1, swoop: 0.1, a0: 1.1, flick: 0.06, wave: 0.05, front: 0.55, side: -0.1, sideLen: 0.85, flare: 0.05,
      strands: [[[0.12, 0.75, 0.08], [0.0, 0.62, 0.16], [-0.15, 0.45, 0.1], [-0.22, 0.32, 0.06]], [[0.15, 0.75, 0.08], [0.35, 0.62, 0.16], [0.55, 0.42, 0.1], [0.65, 0.25, 0.08]]] },
    hat: crowned ? { k: 'crown', b: 0.85, s: 1.0, pad: 0.2, h: 0.35, spike: 0.45, n: 8, alt: 1, tx: -0.05 } : null,
    style: crowned ? { chest: -0.06, head: -0.04, fight: 'sloppy', special: 'flourish', stride: 1.05 } : { stance: 'slouch', fight: 'sloppy', special: 'trip', gesture: 1.2 },
    info: { rest: crowned ? { sm: 0.5, bi: 0.2 } : { bi: 0.25, sm: 0.05, lid: 0.08 }, fidgets: crowned ? ['_look', 'wave', '_shift'] : ['_look', 'scratch', 'shrug', '_shift', 'sigh'] },
    dress: wear(k => {
      const { B, H } = k;
      schoolTunic(k);
      if (arm) {
        const st = M.metal('#a4a8b0', { wear: 0.4 });
        W.breastplate(B, st, { trim: '#b89848', off: 0.022, u0: 0.3, faulds: 1 });
        W.pauldrons(B, st, { size: 0.95, trim: '#b89848' });
        W.limbPlates(B, st, { upper: false, thighs: false });
        k.emblem(M.gold(), 'crown', 0.65, 0, 0.03, { off: 0.04 });
      }
      if (crowned) {
        k.cape(M.velvet('#8a1e28'), { hem: 0.08, wide: 0.2, lining: '#c8a050', clasp: '#d8a840', mantle: ERMINE });
        W.necklace(B, '#d8a840', { low: 0.8, r: 0.006, off: 0.02, gem: '#c01830', gr: 0.016 });
      }
    }),
  };
}

export function charming(c) {
  const cloak = c.is('cloak'), king = c.is('king'), stage = c.is('stage');
  return {
    skin: '#cc9474',
    build: K.build('hero', { heads: 6.3, sh: 0.14, chestW: 0.11, chestD: 0.075, waistW: 0.074, pec: 0.015, armR: 0.033, neck: 0.036, neckLen: 0.04 }),
    head: { ...eyes('blue'), cw: 0.72, fw: 0.6, jw: 0.46, jy: -0.62, jr: 0.2, chw: 0.24, chr: 0.18, chd: 0.2, chy: -0.92, chz: 0.66, cleft: 1, ckw: 0.42, cky: -0.16, ckr: 0.21, apple: 0.03,
      np: 0.2, ny: -0.33, ntip: 0.1, nw: 0.075, nbridge: 0.075, brow: 0.085, er: 0.14, au: 0.44, al: 0.32, my: -0.6, muy: -0.54, mw: 0.25, lipU: 0.05, lipD: 0.065, full: 0.032, neck: 0.4, k: 0.2, smile: 0.025,
      brows: { col: '#7a5a2a', th: 0.32, arch: 0.3, y: 1.4 }, mouth: { toothCol: '#fbf8f0' } },
    hair: { style: 'mane', col: '#8e6a34', col2: '#b08c4c', len: 0.95, vol: 0.14, part: 0.0, swoop: 0.2, a0: 1.25, flick: 0.12, wave: 0.06, ripple: 0.06, front: 0.58, side: 0.0, sideLen: 0.8, flare: 0.1, w: 0.28, n: 10 },
    hat: stage ? { k: 'crown', b: 0.95, s: 0.95, pad: 0.22, h: 0.3, spike: 0.6, n: 7, tx: -0.1 } : king ? { k: 'crown', b: 0.9, s: 1.05, pad: 0.22, h: 0.45, spike: 0.5, n: 8, alt: 1, velvet: '#7a1424' } : null,
    style: { stance: 'preen', fight: 'fence', special: 'flourish', flourish: 1, gesture: 1.3 },
    info: { rest: { smL: 0.5, smR: 0.15, biL: 0.35, boL: 0.4, lid: 0.1 }, fidgets: ['hair_flip', 'hair_flip', '_look', 'blow_kiss', '_shift'] },
    dress: wear(k => {
      const { B, H, M: Mo } = k;
      if (stage) {
        const red = M.brocade('#84161e', '#c89838', { scale: 5, vary: 0.7 });
        doublet(k, red, { hem: 0.36, flare: 0.06, ws: 1.3, centre: [-0.2, 0.2], sl: { puff: 0.01, pl: 0.7 } });
        k.emblem(M.gold(), 'fleur', 0.7, 0.55, 0.03, { off: 0.012 });
        k.line(M.gold(), [[0.95, 0.9], [0.7, 0.7], [0.5, 0.4], [0.35, 0.25]], 0.004, 0.011);
        k.line(M.gold(), [[0.95, -0.9], [0.7, -0.7], [0.5, -0.4], [0.35, -0.25]], 0.004, 0.011);
        k.hose(M.knit('#7a1820', { bump: 0.4 }));
        k.boots(M.leather('#7a1a20'), { t0: 1.2, cuff: GOLD, cuffL: 0.1, cuffF: 0.008 });
        return;
      }
      if (king) {
        const pur = M.brocade('#3e1e5a', '#b89038', { scale: 5, vary: 0.7 });
        doublet(k, pur, { hem: 0.3, flare: 0.07, ws: 1.2, sm: M.satin('#a88438'), sl: { puff: 0.02, pl: 0.9, gather: 0.004 } });
        k.emblem(M.gold(), 'crown', 0.7, 0, 0.035, { off: 0.014 });
        k.hose(M.knit('#c8c0b0', { bump: 0.4 }));
        k.boots(M.leather('#3a2030'), { t0: 1.15, cuff: GOLD, cuffL: 0.12, cuffF: 0.01 });
        k.cape(M.velvet('#7a1424'), { hem: 0.03, wide: 0.28, lining: '#d8c8a8', clasp: '#d8a840', mantle: ERMINE });
        W.necklace(B, '#d8a840', { low: 0.82, r: 0.007, off: 0.03, gem: '#1848c0', gr: 0.018 });
        return;
      }
      const blue = M.velvet('#26385e'), sl = M.bands('#7a8094', '#4e5670', { scale: 26 });
      const S = doublet(k, blue, { sm: sl, hem: 0.38, flare: 0.05, ws: 0.8 });
      const fl = M.satin('#b08c3c', { metal: 0.4 });
      scatter(k, fl, 'fleur', 0.017, [[0.85, 0.5], [0.85, -0.5], [0.62, 0.75], [0.62, -0.75], [0.6, 0.38], [0.6, -0.38], [0.4, 0.6], [0.4, -0.6], [0.7, 2.6], [0.7, -2.6], [0.45, PI]], { off: 0.009 });
      for (const a of [-1.1, -0.45, 0.45, 1.1, 2.4, -2.4]) skirtEmblem(k, S, fl, 'fleur', 0.5, a, 0.018);
      k.hose(M.knit('#6a6e7e', { bump: 0.4 }));
      k.boots(M.leather('#3a2e2a'), { t0: 1.15, cuff: M.leather('#4a3a32'), cuffL: 0.18, cuffF: 0.012 });
      if (cloak) {
        const cl = M.wool('#2a2c34', { wear: 0.4 });
        k.cape(cl, { hem: 0.1, wide: 0.22, wrap: 0.16, span: 1.9, neckSpan: 2.4, clasp: '#b8bcc4' });
        W.hood(B, k.A, cl, { up: true, vol: 0.42, open: 1.05, peak: 0.2, brow: 0.95 });
      }
    }),
  };
}
