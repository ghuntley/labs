// The controls a face is performed with, and how they reach whatever shapes a head carries.
// Controls are one-sided where a face can be. A head without a control's own shape gets the nearest it has, or nothing.
import { VISEMES } from './speech.js';
import { TUNE as T } from './tuning.js';

const PAIRED = ['blink', 'smile', 'frown', 'press', 'stretch', 'sneer', 'browDown', 'browIn', 'browUp', 'browOuter', 'wide', 'squint', 'cheek', 'puff', 'lipUp', 'lipDown', 'dimple', 'mouth', 'jawSide'];
const SINGLE = ['jaw', 'aa', 'oh', 'oo', 'ee', 'lookDown', 'lookUp', 'flare', 'pucker', 'funnel', 'rollUp', 'rollLow', 'chin', 'mouthClose', 'jawFwd', 'tongueUp', 'tongueOut', 'neckTense'];
export const CONTROLS = [...PAIRED.flatMap(n => [n + 'L', n + 'R']), ...SINGLE];
export const C = Object.fromEntries(CONTROLS.map((n, i) => [n, i]));
export const NCTL = CONTROLS.length;
export const isPaired = n => PAIRED.includes(n);

// Which controls belong to the mouth, and how each yields to speech.
const group = (...ns) => ns.flatMap(n => (isPaired(n) ? [C[n + 'L'], C[n + 'R']] : [C[n]]));
export const G = {
  open: group('jaw', 'aa', 'oh', 'oo', 'ee'),
  shut: group('press', 'rollUp', 'rollLow', 'chin', 'pucker', 'funnel', 'mouthClose', 'puff'),
  pull: group('frown', 'stretch', 'lipDown', 'mouth', 'jawSide'),
  smile: group('smile', 'dimple'),
  lift: group('sneer', 'lipUp'),
  upper: group('browDown', 'browIn', 'browUp', 'browOuter', 'wide', 'squint', 'blink'),
};

// Expands { smile: .3, browUpL: .2 } into a control vector.
export function controls(o, out = new Float32Array(NCTL), k = 1) {
  for (const n in o) {
    const v = o[n] * k;
    if (C[n] !== undefined) out[C[n]] += v;
    else if (C[n + 'L'] !== undefined) { out[C[n + 'L']] += v; out[C[n + 'R']] += v; }
  }
  return out;
}

// Stand-ins for controls an older head lacks.
const FALLBACK = {
  browOuter: { browUp: 0.8 }, cheek: { squint: 0.35, smile: 0.12 }, lipUp: { sneer: 0.5 }, lipDown: { stretch: 0.5 }, dimple: { smile: 0.3 },
  chin: { press: 0.5, frown: 0.2 }, rollLow: { press: 0.5 }, rollUp: { press: 0.4 }, pucker: { oo: 0.6 }, funnel: { oh: 0.6 },
};
// The fourteen visemes on a head that has only the older handful. Weights here are for a full, clear syllable.
const LEGACY = {
  PP: { press: 0.6 }, FF: { ff: 1 }, TH: { aa: 0.2, ee: 0.2 }, DD: { aa: 0.2, ee: 0.25 }, kk: { aa: 0.3 }, CH: { oo: 0.5, oh: 0.3, ee: 0.15 },
  SS: { ee: 0.6 }, nn: { aa: 0.24, ee: 0.15 }, RR: { oo: 0.45, oh: 0.22 }, aa: { aa: 0.8 }, E: { aa: 0.45, ee: 0.6 }, I: { ee: 0.9, aa: 0.18 },
  O: { oh: 0.9, aa: 0.1 }, U: { oo: 1, oh: 0.18 },
};

const rigs = new WeakMap();
export function rigOf(kit) {
  let r = rigs.get(kit); if (r) return r;
  const S = kit.S, has = n => S[n] !== undefined, map = [], half = []; // [control, shape, gain]
  const put = (c, n, g = 1) => { if (has(n)) map.push(c, S[n], g); };
  const name = n => n.replace('jawSide', 'jaw');
  const split = {};
  for (const n of PAIRED) {
    const L = C[n + 'L'], R = C[n + 'R'], both = has(n), l = has(name(n + 'L')), rr = has(name(n + 'R'));
    if (l && rr) { put(L, name(n + 'L')); put(R, name(n + 'R')); split[n] = true; }
    else if (both && l) { half.push(L, R, S[n], S[n + 'L']); split[n] = 'L'; } // sneer with sneerL
    else if (both) { put(L, n, 0.5); put(R, n, 0.5); }
    else if (FALLBACK[n]) for (const f in FALLBACK[n]) for (const [c, sd] of [[L, 'L'], [R, 'R']]) {
      if (!isPaired(f)) put(c, f, FALLBACK[n][f] * 0.5);
      else if (has(f + sd)) put(c, f + sd, FALLBACK[n][f]); else put(c, f, FALLBACK[n][f] * 0.5);
    }
  }
  for (const n of SINGLE) {
    if (has(n)) put(C[n], n);
    else if (FALLBACK[n]) for (const f in FALLBACK[n]) put(C[n], f, FALLBACK[n][f]);
  }
  const full = VISEMES.every(has), vis = [];
  VISEMES.forEach((v, i) => {
    if (has(v) && (full || v !== 'aa')) vis.push(i, S[v], v === 'PP' ? 1 : T.visemeGain); // a closure must be whole
    else for (const n in LEGACY[v]) if (has(n)) vis.push(i, S[n], LEGACY[v][n] * T.legacyGain);
  });
  r = { map: Float32Array.from(map), half, vis: Float32Array.from(vis), full, rich: has('cheekL'), n: kit.shapes.length, S };
  rigs.set(kit, r); return r;
}

export function lay(rig, ctl, O) {
  O.fill(0); const m = rig.map;
  for (let i = 0; i < m.length; i += 3) { const v = ctl[m[i]]; if (v) O[m[i + 1]] += v * m[i + 2]; }
  const h = rig.half;
  for (let i = 0; i < h.length; i += 4) { const l = ctl[h[i]], r = ctl[h[i + 1]], b = Math.min(l, r); O[h[i + 2]] += Math.max(b, r); O[h[i + 3]] += l - b; }
}
export function layVisemes(rig, vis, O, k = 1) {
  const m = rig.vis;
  for (let i = 0; i < m.length; i += 3) { const v = vis[m[i]]; if (v > 0.002) O[m[i + 1]] += v * m[i + 2] * k; }
}
