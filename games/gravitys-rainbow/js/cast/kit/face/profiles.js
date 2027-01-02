// Reduced outputs for non-human mouths, and the mapping from them onto any rig.
import { C } from './channels.js';
import { A } from './speech.js';
import { clamp, damp } from '../core/util.js';

// gain: jaw travel. rate: how fast the jaw follows (1/s). flutter: extra oscillation while speaking. steps: quantisation.
export const PROFILES = {
  human: { gain: 2.2, rate: 0 },
  muzzle: { gain: 1.7, rate: 28, floor: 0.04 },
  jaw: { gain: 2.0, rate: 30 },
  beak: { gain: 1.5, rate: 45, floor: 0 },
  mandibles: { gain: 1.4, rate: 35, flutter: 0.35, hz: 11 },
  robot: { gain: 2.0, rate: 40, steps: 6 },
  pulse: { gain: 2.4, rate: 12 },
};
const PLAN = [[/octo|hex|insect|spider|arach|arthro|crab|bug/, 'mandibles'], [/bird|avian|raven|crow/, 'beak'], [/robot|mech|machine|drone|vehicle|construct/, 'robot'],
  [/serp|snake|worm|cephalo|tentacle|horror/, 'jaw'], [/./, 'muzzle']];

export function profileFor(p, beast) {
  if (p && typeof p === 'object') return { ...(PROFILES[p.base] || PROFILES.muzzle), ...p, name: p.base || 'custom', custom: !!p.map };
  if (!p && beast) { const k = `${beast.info?.plan || ''} ${beast.id || ''} ${(beast.info?.tags || []).join(' ')}`.toLowerCase(); p = PLAN.find(([r]) => r.test(k))[1]; }
  const name = PROFILES[p] ? p : 'human';
  return { ...PROFILES[name], name };
}

export function reduce(P, w, fr, open, dt) {
  const o = P.out, pr = P.profile, g = n => w[C[n]], two = n => (w[C[n + 'L']] + w[C[n + 'R']]) / 2;
  let v = clamp(open * pr.gain + (fr[A.lower] + fr[A.upper]) * 0.25 * (1 - fr[A.close]));
  if (pr.name !== 'human') {
    v = Math.max(v, (pr.floor || 0) * fr[A.act]) * (1 - fr[A.close]);
    if (pr.flutter) v = clamp(v * (1 - pr.flutter + pr.flutter * Math.sin(P.time * pr.hz * 6.283)) + pr.flutter * 0.3 * fr[A.loud]);
    if (pr.steps) v = Math.round(v * pr.steps) / pr.steps;
    o.open = damp(o.open, v, fr[A.close] > 0.9 ? 60 : pr.rate, dt);
  } else o.open = v;
  o.wide = clamp(fr[A.spread] + two('mouthStretch') * 0.6); o.round = clamp(fr[A.round]); o.close = fr[A.close];
  o.smile = clamp(two('mouthSmile') * 1.3); o.frown = clamp(two('mouthFrown') * 1.4);
  o.snarl = clamp(two('noseSneer') * 1.3 + (P.E.mood === 'angry' ? two('mouthUpperUp') : 0));
  o.browUp = clamp(two('browOuterUp') * 1.2 + g('browInnerUp') * 0.4); o.browDown = clamp(two('browDown') * 1.1); o.worry = clamp(g('browInnerUp') * 1.1);
  o.blink = clamp(two('eyeBlink')); o.squint = clamp(two('eyeSquint') * 1.3); o.wideEyes = clamp(two('eyeWide') * 1.2); o.energy = P.energy; o.pulse = P.pulse || 0;
  // ears: +1 pricked, -1 laid back
  const ears = clamp(o.wideEyes * 0.6 + o.browUp * 0.5 + (P.heard ? 0.3 : 0) - o.worry * 0.7 - o.snarl * 0.9 - o.frown * 0.4, -1, 1);
  o.ears = damp(o.ears, ears, 6, dt);
}

export function applyProfile(P) {
  const pr = P.profile, o = P.out, face = P.figure.face;
  if (pr.custom) for (const k in pr.map) {
    const m = pr.map[k]; let v = 0;
    if (typeof m === 'string') v = o[m] || 0; else for (const s in m) v += s === 'bias' ? m[s] : (o[s] || 0) * m[s];
    face[k] = clamp(v, pr.min ?? 0, pr.max ?? 1);
  } else if (pr.name !== 'human' && !P.beast) face.jawOpen = o.open;
  if (P.beast) { P.beast.set('mouth', o.open); P.beast.set('talk', P.line && !P.line.silent ? Math.max(o.energy, 0.05) : 0); }
}
