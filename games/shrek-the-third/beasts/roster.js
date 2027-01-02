import { shrekHead } from './build/faces.js';
import { mat } from './build/geo.js';

export const BEASTS = {};
const def = (id, fn, o = {}) => { BEASTS[id] = Object.assign(fn || (() => ({})), o); };

def('shrek', c => {
  const skin = mat('skin', '#8a9a2e', { scale: 9, bump: 0.3, rough: 0.55 });
  return {
    skinMat: skin, head: at => shrekHead(at),
    build: { heads: 4.3, leg: 0.36, sh: 0.2, hipW: 0.1, chestW: 0.2, chestD: 0.14, waistW: 0.215, waistD: 0.16, pelW: 0.19, pelD: 0.14, belly: 0.07, bellyY: 0.32, bellyS: 0.36,
      neck: 0.085, neckLen: -0.03, arm: 1.12, armR: 0.058, foreR: 0.05, wristR: 0.036, legR: 0.085, kneeR: 0.058, calfR: 0.055, ankR: 0.04, hand: 1.25, thick: 1.5, handW: 1.1, foot: 1.05, footW: 1.2, hunch: 0.03, headZ: 0.05, trap: 1, crown: 1.0, chinK: 1.0 },
    style: { stance: 'heavy', width: 0.06, sway: 1.6, bob: 1.2, arms: 0.9, fight: 'brute', stride: 1.15 },
    info: { sss: '#c8a030' },
    cover: { torso: [-1, 1.0], arms: 1.9, legs: 2, feet: true },
    dress({ B, W }) {
      const shirt = mat('linen', '#d8ccb0', { scale: 9 }), vest = mat('scales', '#5a3a26', { scale: 9, rough: 0.6 });
      W.top(B, shirt, { neck: 'scoop', depth: 0.12, u0: 0.1, sleeve: 1.9, sl: { loose: 0.12, baggy: 0.12 }, loose: 0.004 });
      W.skirt(B, shirt, { u0: 0.2, y1: B.H * 0.27, flare: 0.015, off: 0.008, folds: 8, foldA: 0.006, rag: 0.006 });
      W.pants(B, mat('plaid', '#5a4630', { c2: '#3a2c20', scale: 10 }), { len: 1.6, baggy: 0.1 });
      W.vest(B, vest, { u0: a => 0.5 + 0.1 * Math.max(0, Math.cos(a)), gap: 0.28, open: 0.35, vbot: 0.6, off: 0.014, arm: 0.72, thick: 0.008 });
      W.belt(B, '#4a3020', { u: 0.16, w: 0.06, off: 0.016, tilt: 0.08, buckle: false });
      W.boots(B, '#4a3222', { t0: 1.55, w: 0.46, cuff: '#4a3222', cuffL: 0.15, cuffF: 0.01 });
    },
  };
}, { q: 1.2 });
import * as Q from './build/beasts.js';
def('donkey', null, { make: Q.donkey, q: 1.1 });
def('horse', null, { make: Q.horse });
def('cat', null, { make: Q.cat, q: 0.8 });
def('critter', null, { make: Q.critter, q: 0.8 });
def('dragon', null, { make: Q.dragon });
def('dronkey', null, { make: Q.dronkey, q: 0.8 });
def('harold', null, { make: Q.frog });
def('frog', null, { make: Q.frog, q: 0.7 });
def('bird', null, { make: Q.bird, q: 0.8 });
