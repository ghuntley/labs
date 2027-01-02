import { mat } from '../beasts/build/geo.js';
export const PEOPLE = {};
const def = (id, fn, o = {}) => { PEOPLE[id] = Object.assign(fn, o); };
def('townsman', c => ({
  build: { heads: 6.3 }, hair: { style: 'short', col: '#5a3a20' },
  cover: { torso: [-1, 1.0], arms: 1.9, legs: 2, feet: true },
  dress({ B, W }) { W.top(B, '#7a5a3a', { u0: 0.1 }); W.skirt(B, '#7a5a3a', { u0: 0.2, y1: B.H * 0.38, flare: 0.03 }); W.pants(B, '#4a4038'); W.belt(B, '#3a2618'); W.boots(B, '#3a2a1e'); },
}));
def('townswoman', c => ({
  fem: 1, build: { heads: 6.3, fem: 1, sh: 0.1, chestW: 0.078, waistW: 0.062, pelW: 0.092, bust: 0.02, armR: 0.023, neck: 0.026 }, hair: { style: 'long', col: '#7a4a20' },
  cover: { torso: [-1, 0.7], arms: 1.9, legs: 2, feet: true }, style: { stance: 'lady' },
  dress({ B, W }) { W.top(B, '#6a3a5a', { neck: 'scoop', u0: 0.2, trim: '#c8a860' }); W.skirt(B, '#6a3a5a', { u0: 0.3, y1: 0.03, flare: 0.14, trim: '#c8a860' }); W.shoes(B, '#3a2a1e'); },
}));
