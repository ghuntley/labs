// How a body carries itself and takes part in a conversation: each character's posture, where the hands rest,
// and small gestures that land on stressed words. Kept close to the body, as actors play for a camera.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, lerp, smooth, damp, rng, hash } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { familyOf } from './express.js';
import { handFrame } from './limbs.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const o3 = V(), p3 = V(), f3 = V(), n3 = V(), e3 = V(), t3 = V(), q3 = Q(), qf = Q(), qh = Q(), eu = new THREE.Euler();

// Finger shapes: [thumb, index, others, spread]
const FING = {
  soft: [0.2, 0.2, 0.32, 0.1], open: [0.1, 0.1, 0.16, 0.3], loose: [0.25, 0.3, 0.45, 0.05], flat: [0.15, 0.08, 0.1, 0.05],
  point: [0.7, 0.05, 0.95, 0], pinch: [0.6, 0.55, 0.6, 0], fist: [0.85, 0.95, 1, 0], cup: [0.3, 0.35, 0.45, 0.15], hold: [0.35, 0.4, 0.5, 0.05],
  claw: [0.3, 0.35, 0.45, 0.8],
};

// Gestures. Positions in metres from between the shoulders: x outward, y up, z forward, for a body 1.8 m tall.
// at: where the stroke lands. pre: offset it gathers from. post: offset it follows through to.
// fwd: the way the fingers run. palm: the way the palm faces. two: done with both hands.
const g = (at, pre, post, fwd, palm, fing, o = {}) => ({ at, pre, post, fwd, palm, fing, ...o });
export const GESTURES = {
  beat: g([0.15, -0.3, 0.3], [0, 0.07, -0.03], [0, -0.03, 0.01], [-0.35, 0.25, 1], [-1, 0.1, 0.1], 'soft'),
  chop: g([0.14, -0.3, 0.32], [0, 0.1, -0.02], [0, -0.05, 0.02], [-0.2, 0.1, 1], [-1, 0, 0], 'flat', { sharp: 1 }),
  offer: g([0.13, -0.31, 0.33], [0.02, -0.02, -0.08], [-0.01, -0.02, 0.04], [-0.25, 0.05, 1], [-0.35, 1, 0], 'open'),
  open: g([0.2, -0.33, 0.28], [-0.07, 0, -0.02], [0.05, -0.01, 0], [0.25, 0.05, 1], [-0.2, 1, 0.1], 'open'),
  lift: g([0.17, -0.38, 0.24], [0.03, -0.06, -0.05], [0, 0, 0.02], [-0.2, -0.1, 1], [-0.6, 0.8, 0], 'loose'),
  turn: g([0.17, -0.32, 0.28], [-0.03, 0.03, 0], [0.03, -0.02, 0.02], [-0.1, 0.1, 1], [-0.5, 0.9, 0], 'cup', { roll: 1 }),
  self: g([0.06, -0.13, 0.17], [0.05, -0.08, 0.1], [0, 0, -0.005], [-0.9, 0.35, -0.2], [0, 0, -1], 'soft', { near: 1, hold: 0.5 }),
  heart: g([0.04, -0.12, 0.16], [0.04, -0.1, 0.08], [0, 0, 0], [-0.95, 0.3, 0], [0, 0, -1], 'flat', { near: 1, hold: 0.8 }),
  point: g([0.13, -0.25, 0.36], [0.02, 0.03, -0.07], [-0.02, -0.02, 0.04], [-0.25, 0.15, 1], [-1, -0.3, 0], 'point', { sharp: 1 }),
  jab: g([0.12, -0.27, 0.36], [0.01, 0.05, -0.08], [-0.02, -0.04, 0.05], [-0.2, 0, 1], [-0.8, -0.6, 0], 'point', { sharp: 1.4 }),
  press: g([0.15, -0.33, 0.31], [0, 0.07, -0.02], [0, -0.04, 0.01], [-0.3, -0.05, 1], [0, -1, 0.1], 'flat'),
  sweep: g([0.2, -0.32, 0.3], [-0.1, 0.02, 0], [0.07, -0.01, -0.02], [0.1, 0, 1], [0, -1, 0], 'flat'),
  brush: g([0.22, -0.3, 0.26], [-0.08, 0.04, 0.02], [0.07, -0.05, -0.03], [0.3, 0.3, 1], [0.6, -0.5, 0.6], 'loose'),
  halt: g([0.15, -0.2, 0.32], [0.01, -0.05, -0.07], [0, 0, 0.03], [-0.1, 1, 0.25], [0, 0.1, 1], 'open', { hold: 0.5 }),
  pinch: g([0.12, -0.25, 0.3], [0.01, 0.05, -0.03], [-0.01, -0.03, 0.02], [-0.4, 0.5, 0.8], [-1, 0, 0.2], 'pinch'),
  count: g([0.13, -0.24, 0.3], [0.02, -0.03, -0.02], [0, 0.02, 0.01], [-0.15, 1, 0.4], [-0.8, 0, 0.5], 'point', { hold: 0.4 }),
  fist: g([0.13, -0.3, 0.28], [0.01, 0.08, -0.04], [0, -0.06, 0.03], [-0.4, 0.3, 1], [-1, 0, 0], 'fist', { sharp: 1.3 }),
  shrug: g([0.24, -0.4, 0.2], [-0.02, -0.05, -0.04], [0.02, 0.01, 0], [0.3, 0, 1], [-0.2, 1, 0.1], 'open', { shrug: 1, hold: 0.4 }),
  weigh: g([0.14, -0.3, 0.3], [0, -0.04, 0], [0, 0.03, 0], [-0.3, 0.1, 1], [-0.3, 1, 0], 'cup', { two: 1, alt: 1 }),
  frame: g([0.13, -0.29, 0.31], [-0.04, 0.02, -0.03], [0.04, -0.01, 0.01], [-0.1, 0.2, 1], [-1, 0, 0], 'cup', { two: 1 }),
  calm: g([0.15, -0.32, 0.32], [0, 0.06, -0.03], [0, -0.03, 0.01], [-0.25, 0, 1], [0, -1, 0.15], 'open', { two: 1 }),
  plead: g([0.13, -0.31, 0.33], [0.01, -0.03, -0.07], [0, -0.01, 0.03], [-0.2, 0.1, 1], [-0.4, 1, 0], 'open', { two: 1, hold: 0.6 }),
  gather: g([0.09, -0.3, 0.28], [0.07, 0, 0.03], [-0.02, 0, -0.02], [-0.5, 0.2, 1], [-1, 0.3, -0.2], 'cup', { two: 1 }),
  guard: g([0.1, -0.3, 0.2], [0.06, -0.08, 0.03], [-0.02, 0, 0], [-0.9, 0.1, 0.3], [-0.2, 0, -1], 'loose', { near: 1, hold: 0.9 }),
  collar: g([0.05, -0.06, 0.15], [0.06, -0.1, 0.08], [0, 0, 0], [-0.6, 0.8, -0.1], [-0.2, 0, -1], 'loose', { near: 1, hold: 0.9 }),
  beckon: g([0.15, -0.28, 0.32], [0, 0, 0.07], [0, 0.03, -0.06], [-0.2, 0.4, 1], [-0.3, 0.8, -0.5], 'cup'),
  drop: g([0.22, -0.44, 0.16], [0.02, 0.08, 0.06], [0, -0.04, -0.02], [0, -0.8, 0.6], [-0.8, 0.3, -0.3], 'loose'),
  // the rare, slow lift of a Stranger's hand
  still: g([0.14, -0.3, 0.3], [0.04, -0.1, -0.08], [0, 0.01, 0.01], [-0.3, 0.2, 1], [-0.4, 0.9, 0], 'claw', { slow: 2, hold: 1 }),
};

// What each family of feeling does with the body.
// rate: share of beats given a gesture. size: how large. lean, shrug, round: carriage while speaking (radians).
const STYLE = {
  plain: { rate: 0.5, size: 0.9, lean: 0.03, g: 'beat offer open lift turn frame pinch' },
  warm: { rate: 0.45, size: 0.85, lean: 0.05, g: 'offer open heart lift calm turn' },
  amused: { rate: 0.5, size: 0.95, lean: -0.01, g: 'open brush shrug turn lift offer' },
  sly: { rate: 0.35, size: 0.8, lean: -0.03, g: 'turn brush shrug lift pinch' },
  sad: { rate: 0.25, size: 0.7, lean: 0.03, round: 0.05, shrug: -0.03, g: 'lift drop heart guard offer' },
  tired: { rate: 0.25, size: 0.7, lean: 0.04, round: 0.06, shrug: -0.04, g: 'drop lift brush shrug' },
  shame: { rate: 0.2, size: 0.65, lean: 0.02, round: 0.06, shrug: 0.02, g: 'guard lift self drop' },
  stern: { rate: 0.45, size: 0.9, lean: 0.04, g: 'chop press point beat halt count' },
  cold: { rate: 0.15, size: 0.7, lean: 0, g: 'press turn lift' },
  angry: { rate: 0.75, size: 1.3, lean: 0.11, shrug: 0.03, g: 'jab chop fist sweep point press' },
  scorn: { rate: 0.4, size: 0.9, lean: -0.04, g: 'brush sweep turn drop' },
  worry: { rate: 0.4, size: 0.75, lean: 0.03, round: 0.03, shrug: 0.04, g: 'guard collar gather lift pinch self' },
  fear: { rate: 0.35, size: 0.85, lean: -0.05, shrug: 0.06, g: 'halt guard collar plead gather' },
  urgent: { rate: 0.65, size: 1.05, lean: 0.07, shrug: 0.02, g: 'beat offer chop point plead press' },
  shock: { rate: 0.3, size: 0.9, lean: -0.06, shrug: 0.05, g: 'heart collar halt open' },
  wonder: { rate: 0.3, size: 0.9, lean: -0.02, g: 'open lift offer frame' },
  think: { rate: 0.4, size: 0.8, lean: 0.02, g: 'turn weigh pinch shrug lift' },
  pain: { rate: 0.2, size: 0.7, lean: 0.06, round: 0.07, shrug: 0.05, g: 'guard fist drop' },
  odd: { rate: 0.15, size: 0.8, lean: 0.02, g: 'still turn' },
};
for (const k in STYLE) STYLE[k].g = STYLE[k].g.split(' ');

// Where hands rest while standing about. Per hand [at, fwd, palm, fing] or null to hang.
const R2 = (L, R = L, o = {}) => ({ L, R, ...o });
export const RESTS = {
  hang: R2(null),
  clasp: R2([[0.035, -0.43, 0.21], [-0.8, -0.5, 0.3], [-0.5, 0, -1], 'hold'], [[0.03, -0.45, 0.225], [-0.8, -0.5, 0.3], [-0.5, 0, -1], 'hold']),
  wring: R2([[0.04, -0.33, 0.24], [-0.9, 0.1, 0.4], [-0.7, 0, -0.7], 'hold'], [[0.035, -0.345, 0.255], [-0.9, 0.1, 0.4], [-0.7, 0, -0.7], 'hold'], { fidget: 1 }),
  behind: R2([[0.05, -0.45, -0.17], [-0.9, -0.3, -0.2], [-0.3, 0, 1], 'hold'], [[0.04, -0.46, -0.19], [-0.9, -0.3, -0.2], [-0.3, 0, 1], 'hold'], { back: 1 }),
  fold: R2([[-0.12, -0.24, 0.22], [-1, 0.15, -0.2], [0, 0.2, -1], 'hold'], [[-0.12, -0.2, 0.26], [-1, 0.2, -0.2], [0, 0.2, -1], 'hold'], { elbow: [0.5, -1, 0.3], fixed: 1 }),
  hug: R2([[-0.12, -0.3, 0.2], [-1, 0.05, -0.1], [0, 0, -1], 'hold'], [[-0.08, -0.27, 0.235], [-1, 0.3, -0.1], [0, 0, -1], 'hold'], { elbow: [0.4, -1, 0.2] }),
  hip: R2([[0.2, -0.36, 0.02], [-0.4, -0.6, 0.7], [-1, -0.2, 0], 'soft'], null, { elbow: [0.8, -0.3, -0.7] }),
  waist: R2(null, [[0.1, -0.36, 0.22], [-0.8, 0.1, 0.6], [-0.5, 0.3, -0.8], 'loose']),
  lapel: R2(null, [[0.09, -0.2, 0.18], [-0.5, 0.8, 0.2], [-0.3, 0, -1], 'hold']),
  ready: R2([[0.13, -0.38, 0.24], [-0.5, -0.1, 1], [-0.9, 0.3, 0], 'loose']),
};

// How each character stands and moves.
// stoop: forward bend of the back. round: rounding of the upper back. slump: dropped shoulders. weight: load on the left (+) or right leg.
// chin: head carriage. gest: how often the hands speak. size: how large. lead: favoured hand. rests: favoured rests.
export const CARRY = {
  john: { stoop: 0.02, round: 0.03, gest: 0.8, size: 0.95, lead: 'R', rests: 'hang hang ready waist', stance: 'stand1 stand2 stand3' },
  john_boy: { gest: 1.1, size: 1, rests: 'hang' }, john_teen: { gest: 0.9, rests: 'hang' },
  schreber: { stoop: 0.1, round: 0.12, slump: -0.02, hunch: 0.08, weight: 0.8, chin: 0.02, tilt: 0.05, gest: 1, size: 0.85, lead: 'R', rests: 'wring clasp wring', fidget: 1, limp: 1, habit: 1 },
  emma: { stoop: 0, round: 0.01, weight: -0.4, gest: 0.8, size: 0.85, lead: 'R', rests: 'clasp hang waist hug', stance: 'stand1 stand2 stand3' },
  anna: { stoop: -0.02, weight: 0.4, gest: 0.7, size: 0.85, rests: 'clasp hang' },
  bumstead: { stoop: 0.05, round: 0.07, slump: -0.05, hunch: 0.05, weight: -0.7, chin: 0.05, gest: 0.6, size: 0.85, slow: 1.25, lead: 'R', rests: 'hang hang waist hip', heavy: 1 },
  walenski: { stoop: 0.06, round: 0.08, slump: 0.05, hunch: 0.06, gest: 1.3, size: 1.1, slow: 0.8, rests: 'wring hug ready', fidget: 1.5, habit: 1 },
  karl: { stoop: 0.03, round: 0.04, slump: -0.03, gest: 1.1, size: 1.05, rests: 'hang waist' },
  may: { round: 0.03, gest: 0.7, size: 0.8, rests: 'clasp hug' },
  kate: { stoop: 0.04, round: 0.05, slump: -0.03, gest: 0.5, rests: 'hug hang' },
  husselbeck: { stoop: -0.02, weight: 0.5, gest: 0.8, rests: 'hang hip behind' },
  chief: { stoop: -0.04, chin: -0.04, gest: 0.9, size: 1.1, rests: 'behind hip hang' },
  clerk: { round: 0.04, gest: 1.1, rests: 'clasp hang' },
  cop: { stoop: -0.02, gest: 0.6, rests: 'behind hang hip' }, cop2: { gest: 0.6, rests: 'hang behind' },
  hand: { stoop: 0.03, chin: 0.04, gest: 0.5, size: 0.9, slow: 1.6 },
  book: { gest: 0.2, slow: 1.6 },
  wall: { gest: 0 }, quick: { gest: 0.2 }, sleep: { gest: 0 },
};
const MOOD_REST = { worry: 'wring hug clasp', fear: 'hug wring', shame: 'clasp hug', sad: 'hang clasp hug', stern: 'hang fold behind', cold: 'behind hang fold', angry: 'hang ready hip', scorn: 'fold hang', think: 'hang waist clasp', tired: 'hang' };

export function carryOf(f) {
  const id = String(f.id), base = id.split('_')[0], c = { ...(CARRY[id] || CARRY[base] || {}) }, r = rng(hash(id) ^ 0x51ed);
  if (f.def.alien) return { gest: 0, size: 0.8, slow: 1.6, alien: 1, lead: 'R', rests: ['hang'], ...c, ...(c.rests ? { rests: c.rests.split(' ') } : {}) };
  const known = !!(CARRY[id] || CARRY[base]);
  return {
    stoop: known ? 0 : (r() - 0.3) * 0.05, round: known ? 0 : r() * 0.04, slump: 0, hunch: 0, weight: (r() - 0.5) * 1.2, chin: 0, tilt: 0,
    gest: 0.7 + r() * 0.4, size: 0.85 + r() * 0.2, slow: 1, lead: r() < 0.8 ? 'R' : 'L', fidget: 0, ...c,
    rests: (c.rests || (f.sex === 'f' ? 'hang clasp waist hang' : 'hang hang clasp behind waist')).split(' '),
    stance: c.stance ? c.stance.split(' ') : null,
  };
}

// ------------------------------------------------------------------ the plan of a line
// Gestures and carriage for one spoken line. `S` is the plan from score.js.
export function bodyPlan(S, C, seed = 0) {
  if (S.body) return S.body;
  const t = S.t, r = rng((t.seed ^ hash(String(seed))) + 911), cues = t.cues, d = t.deliv;
  const styleAt = x => {
    let m = S.mood;
    if (t.first && t.second) m = x < S.turnAt ? t.first : t.second;
    return STYLE[familyOf(m)] || STYLE.plain;
  };
  const st = styleAt(t.start);
  let rate = st.rate * C.gest * T.gestRate * (0.7 + 0.6 * t.ar), size = st.size * C.size * (0.8 + 0.4 * t.ar);
  if (d.whisper) { rate *= 0.5; size *= 0.75; } if (d.soft) { rate *= 0.75; size *= 0.85; } if (d.shout) { rate *= 1.3; size *= 1.15; }
  if (cues.self || cues.read || cues.away) rate *= 0.4;
  if (cues.explain || cues.plead || cues.command) rate *= 1.4;
  if (cues.shrug) rate = Math.max(rate, 0.8);

  const G = []; let last = -9, prev = '', side = C.lead === 'L' ? 0 : 1;
  const beats = t.beats.length ? t.beats : S.P.filter(p => p.t1 - p.t0 > 0.5).map((p, i) => ({ t: p.t0 + Math.min(0.4, (p.t1 - p.t0) / 2), k: 0.5, tag: {}, i }));
  // the strongest beat of a line is the likeliest to be given a hand
  let top = null; for (const b of beats) if (!top || b.k > top.k) top = b;
  for (const b of beats) {
    if (b.t - last < T.gestGapSec * C.slow) continue;
    if (b.t < 0.3) continue; // no time to gather the hand
    const sty = styleAt(b.t);
    let ch = rate * (0.5 + 0.8 * b.k) * (b === top ? 1.6 : 1) * (b.tag.func ? 0.5 : 1);
    if (b === top && rate > 0.3 && t.dur > 1.5) ch = Math.max(ch, 0.85);
    if (C.alien) ch = C.gest * 0.25 * (G.length ? 0 : 1);
    if (r() > ch) continue;
    let name;
    if (C.alien) name = 'still';
    else if (cues.shrug && !G.length) name = 'shrug';
    else if (cues.back && !G.length) name = 'halt';
    else if (b.tag.self && r() < 0.7) name = sty === STYLE.warm || sty === STYLE.sad ? 'heart' : 'self';
    else if (b.tag.you && r() < 0.6) name = sty === STYLE.angry ? 'jab' : sty === STYLE.stern || cues.command ? 'point' : 'offer';
    else if (b.tag.neg && r() < 0.6) name = sty === STYLE.angry || sty === STYLE.stern ? 'sweep' : r() < 0.5 ? 'press' : 'halt';
    else if (b.tag.all && r() < 0.6) name = r() < 0.5 ? 'frame' : 'open';
    else if (b.tag.call && r() < 0.4) name = 'offer';
    else if (b.tag.wh && r() < 0.5) name = r() < 0.5 ? 'shrug' : 'open';
    else if (cues.plead && r() < 0.6) name = r() < 0.5 ? 'plead' : 'offer';
    else if (cues.command && r() < 0.5) name = r() < 0.5 ? 'point' : 'press';
    else if (cues.explain && r() < 0.6) name = r.pick(['frame', 'pinch', 'count', 'weigh', 'turn']);
    else { name = r.pick(sty.g); if (name === prev) name = r.pick(sty.g); }
    const D = GESTURES[name];
    // mostly the favoured hand, and the same one through a run
    if (b.t - last > 2.5) side = r() < 0.75 ? (C.lead === 'L' ? 0 : 1) : (C.lead === 'L' ? 1 : 0);
    const ph = S.P.find(p => b.t >= p.t0 - 0.2 && b.t <= p.t1 + 0.1);
    const sp = C.slow * (D.slow || 1) * (D.sharp ? 0.75 : 1);
    const hold = (D.hold ?? 0.25) + r() * 0.3;
    const end = Math.min(b.t + hold * sp + 0.2, ph ? Math.max(b.t + 0.3, ph.t1 + 0.1) : b.t + hold);
    G.push({ t: b.t - T.gestLeadSec, name, D, side, two: !!D.two, k: clamp(size * (0.75 + 0.4 * b.k), 0.4, 1.35), pre: Math.min(T.gestPreSec * sp, b.t - T.gestLeadSec), post: T.gestPostSec * sp, end,
      jx: (r() - 0.5) * 0.05, jy: (r() - 0.4) * 0.08, jz: (r() - 0.5) * 0.05 });
    last = b.t; prev = name;
  }
  // a hand that will speak again soon stays up between strokes
  for (let i = 0; i + 1 < G.length; i++) {
    const a = G[i], b = G[i + 1];
    if (b.t - a.end < 1.3 && (a.side === b.side || a.two || b.two)) { a.next = b; b.prev = a; a.end = Math.min(a.end, b.t - b.pre * 0.5); }
  }

  // carriage through each phrase
  const P = S.P.map((p, i) => {
    const sty = styleAt(p.t0 + 0.1), k = (0.6 + 0.8 * t.ar) * (C.alien ? 0.3 : 1);
    let lean = (sty.lean || 0) * k + (r() - 0.5) * 0.03;
    if (cues.lean || d.whisper || cues.plead) lean += 0.06;
    if (cues.back && i === 0) lean -= 0.08;
    if (cues.away || cues.self) lean -= 0.02;
    return { t: p.t0 - 0.2, lean, yaw: (r() - 0.5) * 0.14 * k * (cues.away ? 2 : 1), roll: (r() - 0.5) * 0.05 * k, round: (sty.round || 0), shrug: (sty.shrug || 0),
      weight: (r() - 0.5) * 1.2 * k };
  });
  const sigh = cues.sigh || t.event === 'sigh' ? (t.event === 'sigh' ? t.start : Math.max(0, t.start - 0.1)) : -1;
  return (S.body = { G, P, sigh, shake: cues.shake || d.stammer ? 1 : 0, laugh: d.laugh || t.event === 'laugh' ? 1 : 0, cry: d.cry ? 1 : 0 });
}

// What a listener's body does.
export function listenPlan(Rp, C, seed = 0) {
  if (Rp.body) return Rp.body;
  const t = Rp.t, r = rng((t.seed ^ hash(String(seed))) + 313), fam = familyOf(Rp.mood);
  let lean = 0.02, shrug = 0, round = 0;
  if (fam === 'angry' || fam === 'cold' || fam === 'odd') { lean = -0.04; shrug = 0.03; }
  else if (fam === 'sad' || fam === 'warm' || fam === 'pain') lean = 0.05;
  else if (fam === 'think' || fam === 'urgent') lean = 0.04;
  if (fam === 'sad' || fam === 'tired') round = 0.03;
  if (Rp.recoil) lean -= 0.05 * Rp.recoil;
  const G = [];
  // now and then a hand finds somewhere to be
  if (!C.alien && t.dur > 2.5 && r() < 0.3 * (0.6 + C.gest * 0.5 + C.fidget * 0.5)) {
    const name = fam === 'angry' || fam === 'fear' || fam === 'shock' ? r.pick(['collar', 'guard', 'heart']) : fam === 'sad' || fam === 'pain' ? r.pick(['heart', 'guard']) : fam === 'amused' ? 'shrug' : r.pick(['guard', 'lift', 'collar']);
    const at = Math.min(t.dur - 1, Rp.at + 0.5 + r() * 1.5);
    G.push({ t: at, name, D: GESTURES[name], side: r() < 0.5 ? 0 : 1, two: false, k: 0.7, pre: 0.7, post: 0.8, end: Math.min(t.dur + 0.5, at + 1.5 + r() * 1.5), jx: 0, jy: 0, jz: 0 });
  }
  return (Rp.body = { G, lean: lean * (0.6 + 0.8 * r()), yaw: (r() - 0.5) * 0.1, roll: (r() - 0.5) * 0.05, shrug, round, weight: (r() - 0.5) * 1.4, at: Rp.at });
}

// How present a gesture is at `x`, and how far through its stroke.
function gestAt(G, x, out) {
  const a = G.t - G.pre, b = G.next ? G.next.t : G.end + G.post;
  if (x < a || x > b) return false;
  out.w = (G.prev ? 1 : smooth((x - a) / (G.pre * 0.85))) * (G.next ? 1 : 1 - smooth((x - G.end) / G.post));
  const s = G.D.sharp ? 0.12 : 0.18;
  out.u = smooth((x - (G.t - s)) / (s * 1.5)); // 0 gathered, 1 struck
  out.v = smooth((x - G.t) / 0.5);              // follow-through
  return true;
}

// ------------------------------------------------------------------ per figure
const STANDING = /^(|idle\d?|listen|nervous|sadIdle|proud|angryIdle|still|stoop|stand\d*|talk\w*)$/;
const SEATED = /^(sit|sit2|sit3|sit4|sitTalk|sitTable|sitWheelchair|sitGround|kneel|kneel2|crouch)$/;
const ONE_HAND = /^(holdPhone|holdUp|smoke|drink|elder)$/;
const TORSO_ONLY = /^(armsCrossed|handsHips|think|sitDrive|read|examine|write|float|hover|leanWall|leanRail|dazed|work|tread|sitBath|recline)$/;

function state(f) {
  const C = carryOf(f), r = rng(hash(String(f.o?.seed ?? f.id) + ':' + (f.o?.seed ?? f.cast?.count ?? 0)));
  return (f.bd = {
    C, r, k: f.hip / 0.974, girth: Math.max(0, f.def.girth || 0) * 0.06,
    lean: 0, yaw: 0, roll: 0, round: 0, shrug: 0, weight: C.weight || 0, on: 0, close: 0, carryK: 1,
    rest: 'hang', restW: 0, restNow: 'hang', restFor: null, restT: 0,
    H: [0, 1].map(() => ({ w: 0, p: V(), f: V(), n: V(), fing: [0.2, 0.2, 0.3, 0], fw: 0, el: V(), has: false })),
    fing: [[0, 0, 0, 0], [0, 0, 0, 0]], tmp: { w: 0, u: 0, v: 0 }, tmp2: { w: 0, u: 0, v: 0 },
    gp: V(), gf: V(), gn: V(), hp: V(), hf: V(), hn: V(),
  });
}

// Fills position, finger and palm directions of gesture G at its phase, in gesture space (x outward).
function shape(G, ph, seated, out, f, n, amp) {
  const D = G.D, k = G.k * amp, u = ph.u, v = ph.v;
  let x = D.at[0] + G.jx, y = D.at[1] + G.jy, z = D.at[2] + G.jz;
  if (!D.near) {
    // smaller gestures keep nearer the body and lower
    const s = clamp(k, 0.4, 1.3);
    x = lerp(0.17, x, 0.6 + 0.4 * s); y = lerp(-0.4, y, 0.6 + 0.45 * s); z = lerp(0.22, z, 0.6 + 0.4 * s);
    if (seated === 1) { y = -0.3 + (y + 0.4) * 0.8; z += 0.03; }
    else if (seated === 2) { y = -0.24 + (y + 0.4) * 0.6; z += 0.08; }
  }
  const m = clamp(k, 0.5, 1.4) * 1.25;
  out.set(x + (D.pre[0] * (1 - u) + D.post[0] * v) * m, y + (D.pre[1] * (1 - u) + D.post[1] * v) * m, z + (D.pre[2] * (1 - u) + D.post[2] * v) * m);
  f.set(D.fwd[0], D.fwd[1] + (D.near ? 0 : 0.35 * (1 - u) * m), D.fwd[2]).normalize();
  n.set(D.palm[0], D.palm[1], D.palm[2]);
  if (D.roll) n.lerp(t3.set(-0.6, -0.8, 0), (1 - u) * 0.8);
  n.normalize();
}

export class Body {
  // Chooses how this figure stands when nothing else is asked of it.
  stance() {
    const B = this.bd || state(this), C = B.C;
    if (B.stance !== undefined) return B.stance;
    B.stance = null;
    if (this.def.idle || this.def.alien || this.asset.shared) return null;
    const list = (C.stance || (C.heavy ? ['standHeavy'] : ['stand1', 'stand2', 'stand3', 'stand4', 'idle', 'idle2'])).filter(n => this.clip(n));
    if (list.length) B.stance = list[Math.floor(B.r() * list.length)];
    return B.stance;
  }

  // Before the head is aimed: posture and the carriage of the trunk.
  bear(dt, s, fresh) {
    if (this.asset.shared || this.R.noBody) return;
    const F = this.pf, say = F?.say, hear = F?.hear;
    // the cheapest tier moves only the speaker's trunk
    const cheap = this.cheapBody ??= (this.R.q?.level ?? 2) === 0 && !this.R.speech;
    if (cheap && !say && !this.bd) return;
    const B = this.bd || state(this), C = B.C, c = this.cur, name = this.curName;
    const moving = !c && this.moveW > 0.3;
    const standing = STANDING.test(name) && !c?.seat, seated = SEATED.test(name), one = ONE_HAND.test(name) || (this.overW > 0.5 && ONE_HAND.test(this.overName || ''));
    const kind = s.asleep || c?.shut || c?.lie ? 0 : standing ? 1 : seated ? 2 : one ? 3 : TORSO_ONLY.test(name) ? 4 : 0;
    B.kind = kind; B.moving = moving;
    const act = this.acting, actK = act && act.mask !== 'head' && !act.add ? 1 - act.w : 1;
    B.actK = actK;

    // how tightly this figure is framed
    const close = s.frame != null ? s.frame : s.subject ? 0.8 : s.cine ? 0.5 : 0;
    B.close = fresh ? close : damp(B.close, close, 3, dt);

    let lean = 0, yaw = 0, roll = 0, round = 0, shrug = 0, weight = C.weight || 0, plan = null, time = 0, pk = 0;
    if (kind && say && !say.inner && (say.on || say.gone < 1.5) && !(hear?.on && !say.on)) {
      plan = bodyPlan(say.S, C, this.id); time = say.t; pk = say.on ? 1 : 1 - smooth(say.gone / 1.2);
      const P = plan.P; let q = P[0];
      lean = q.lean; yaw = q.yaw; roll = q.roll; round = q.round; shrug = q.shrug; weight += q.weight;
      for (let i = 1; i < P.length; i++) {
        const w = smooth((time - P[i].t) / 0.8); if (w <= 0) break; q = P[i];
        lean = lerp(lean, q.lean, w); yaw = lerp(yaw, q.yaw, w); roll = lerp(roll, q.roll, w); round = lerp(round, q.round, w); shrug = lerp(shrug, q.shrug, w); weight = lerp(weight, (C.weight || 0) + q.weight, w);
      }
      // the trunk joins each stroke a little
      for (const G of plan.G) {
        const d = time - G.t; if (d < -0.4) break; if (d > 0.8) continue;
        const e = (d < 0 ? smooth(1 + d / 0.4) : 1 - smooth(d / 0.8)) * G.k;
        lean += 0.035 * e; yaw += (G.two ? 0 : G.side ? 0.07 : -0.07) * e; shrug += 0.02 * e; if (G.D.shrug) shrug += 0.1 * e;
      }
      if (plan.sigh >= 0) { const d = time - plan.sigh; if (d > -0.2 && d < 2) { const e = Math.sin(clamp((d + 0.2) / 1.6, 0, 1) * Math.PI); shrug += 0.08 * e; lean -= 0.03 * e; } }
      if (plan.laugh && say.on) { const e = Math.max(0, Math.sin(time * 28)) * F.energy; shrug += 0.04 * e; lean += 0.01 * e; }
      if (plan.cry && say.on) { const e = Math.max(0, Math.sin(time * 9) * Math.sin(time * 2.3)); shrug += 0.04 * e; }
      lean *= pk; yaw *= pk; roll *= pk; round *= pk; shrug *= pk;
    } else if (kind && hear) {
      plan = listenPlan(hear.R, C, this.id); time = hear.t;
      pk = hear.k * smooth((time - plan.at) / 1.2) * (hear.on ? 1 : 1 - smooth(hear.gone / 2.5)) * (C.alien ? 0.2 : 1);
      lean = plan.lean * pk; yaw = plan.yaw * pk; roll = plan.roll * pk; round = plan.round * pk; shrug = plan.shrug * pk; weight += plan.weight * pk;
    } else if (kind === 1 && !C.alien) {
      // standing about, weight wanders from leg to leg
      weight += Math.sin(this.time * 0.23 + F.drift) * 0.5 * Math.sin(this.time * 0.11);
    }
    if (s.gest && GESTURES[s.gest]) { // one gesture held up for inspection
      if (B.show?.G[0].name !== s.gest) B.show = { G: [{ t: 0, name: s.gest, D: GESTURES[s.gest], side: 1, two: !!GESTURES[s.gest].two, k: 1, pre: 0.4, post: 0.5, end: 1e9, jx: 0, jy: 0, jz: 0 }] };
      plan = B.show; time = 1; pk = 1;
    }
    B.plan = plan; B.time = time; B.pk = pk;
    const gain = T.bodyGain * (kind === 4 ? 0.5 : 1) * (moving ? 0.4 : 1) * (1 - 0.3 * B.close) * (this.ride ? 0.5 : 1);
    const r = fresh ? 1 : 1 - Math.exp(-T.bodyPerSec * dt);
    B.lean += (lean * gain - B.lean) * r; B.yaw += (yaw * gain - B.yaw) * r; B.roll += (roll * gain - B.roll) * r;
    B.round += (round * gain - B.round) * r; B.shrug += (shrug * gain - B.shrug) * r;
    B.weight += (clamp(weight, -1.2, 1.2) - B.weight) * (fresh ? 1 : 1 - Math.exp(-1.8 * dt));

    // posture of the character
    const ck = kind === 0 ? 0 : kind === 4 ? 0.4 : kind === 2 ? (c?.seat ? 0.6 : 0.25) : 1;
    B.carryK = fresh ? ck * actK : damp(B.carryK, ck * (0.4 + 0.6 * actK), 5, dt);
    const K = B.carryK * T.carryGain, Bn = this.B;
    const own = c?.posed ? 0.3 : 1; // a clip that already carries the posture needs less
    const stoop = (C.stoop || 0) * K * own, rnd = (C.round || 0) * K * own + B.round;
    // weight over one leg
    const wk = kind === 1 && !moving && !C.alien ? (1 - (c ? 0 : this.moveW)) * actK * smooth(this.fade) : 0;
    B.wk = fresh ? wk : damp(B.wk || 0, wk, 6, dt);
    if (B.wk > 0.01 && Math.abs(B.weight) > 0.02 && this.dist < T.bodyM && !cheap) {
      const w = B.weight * B.wk, h = this.bones[0].position;
      this.feetKeep();
      h.x += w * T.weightShiftM * B.k; h.y -= Math.abs(w) * 0.008 * B.k;
      this.rot(0, 0, 0, w * 0.045);
      this.feetBack();
      this.bend(0, 0, -w * 0.07);
    }
    // each character's way of walking
    const mw = !c ? this.moveW : 0;
    if (mw > 0.01 && (C.limp || C.heavy || C.alien)) {
      const ph = this.phase * Math.PI * 2, run = clamp((this.speed - 2.5) / 1.5, 0, 1), q = mw * (1 - run * 0.7);
      if (C.limp) {
        // the bad right leg takes the weight briefly and the trunk dips over it
        const dip = Math.max(0, Math.sin(ph + 2.2)) ** 2 * q;
        this.bones[0].position.y -= 0.022 * dip * B.k; this.rot(0, 0, 0, 0.05 * dip); this.bend(0.04 * dip, 0, -0.02 * dip + 0.03 * q * Math.sin(ph));
      } else if (C.heavy) {
        // a heavy, rolling tread with little swing in the arms
        const sw = Math.sin(ph) * q;
        this.rot(0, 0, 0, 0.035 * sw); this.bend(0.03 * q, 0, -0.05 * sw);
        this.rot(Bn.upperArmL, 0, 0, 0.06 * q); this.rot(Bn.upperArmR, 0, 0, -0.06 * q);
      } else if (this.gaitNow === 'glide' || this.def.gait === 'glide') {
        // Strangers lean into their glide and their arms trail
        const v = clamp(this.speed / 3, 0, 1.3) * mw;
        this.bend(0.06 * v, 0, 0); this.rot(Bn.upperArmL, 0, 0.12 * v, 0); this.rot(Bn.upperArmR, 0, -0.12 * v, 0);
      }
    }
    const L = stoop + B.lean;
    if (Math.abs(L) + Math.abs(B.yaw) + Math.abs(B.roll) > 1e-4) this.bend(L, B.yaw, B.roll);
    if (rnd > 1e-4) { this.rot(Bn.chest, rnd * 0.4, 0, 0); this.rot(Bn.upperChest, rnd * 0.6, 0, 0); }
    // the head comes back up out of a stoop
    const back = (stoop + rnd) * 0.75 + B.lean * 0.4;
    if (Math.abs(back) > 1e-4 || C.chin || C.tilt) { this.rot(Bn.neck, -back * 0.4, 0, 0); this.rot(Bn.head, -back * 0.6 + (C.chin || 0) * K, 0, (C.tilt || 0) * K); }
    const sh = (C.slump || 0) * K + B.shrug, hu = (C.hunch || 0) * K + rnd * 0.6;
    if (Math.abs(sh) + Math.abs(hu) > 1e-4) {
      this.shrug('L', sh, hu); this.shrug('R', sh, hu);
      // arms hang plumb whatever the shoulders do
      this.rot(Bn.upperArmL, 0, 0, -sh * 0.8); this.rot(Bn.upperArmR, 0, 0, sh * 0.8);
    }
  }

  // After the head is aimed: where the hands rest and what they say.
  gesture(dt, s, fresh) {
    const B = this.bd; if (!B || this.asset.shared || this.R.noBody) return;
    B.fing[0].on = B.fing[1].on = false;
    const C = B.C, F = this.pf, kind = B.kind, name = this.curName;
    const far = this.cheapBody || (this.dist > T.bodyM && !s.subject);
    const can = (kind === 1 || kind === 2 || kind === 3) && !B.moving && !far && !this.captive;
    // which hands are free
    let freeL = can, freeR = can;
    for (const k in this.slots) { const sl = this.slots[k]; if (!sl.base) continue; if (sl.mode === 'chest' || sl.mode === 'staff') freeL = freeR = false; else if (sl.bone === 'handL') freeL = false; else if (sl.bone === 'handR') freeR = false; }
    if (this.overW > 0.05) { if (ONE_HAND.test(this.overName || '')) freeR = false; else freeL = freeR = false; }
    if (ONE_HAND.test(name)) freeR = false;
    const fit = this.fit; if (fit) { if (fit.hw[0] > 0.01) freeL = false; if (fit.hw[1] > 0.01) freeR = false; }
    if (name === 'kneel') { if (this.cur?.name === 'kneel_1') freeR = false; else freeL = false; }
    const laid = s.actor?.hands; if (laid) { if (laid.L && !laid.L.off) freeL = false; if (laid.R && !laid.R.off) freeR = false; } // hands the staging has placed itself

    // a resting place for the hands, chosen when a conversation begins and kept through it
    const talk = s.talking ?? !!(F.say || F.hear);
    const engaged = kind === 1 && !B.moving && !C.alien && (talk || s.rest || (C.habit && this.directed)) && freeL && freeR;
    if (s.rest !== undefined && s.rest !== null) B.rest = s.rest;
    else if (engaged) {
      B.restT -= dt;
      const key = s.scene ?? (F.say || F.hear)?.key ?? 1;
      let again = B.restFor == null;
      if (!again && B.restT < 0 && key !== B.restFor) { again = B.r() < 0.4; B.restFor = key; B.restT = 5; }
      if (again) {
        const mood = F.say?.mood || s.mood || 'calm', mr = MOOD_REST[familyOf(mood)];
        let list = C.rests;
        if (mr && !C.habit && B.r() < (CARRY[this.id] ? 0.3 : 0.55)) list = mr.split(' ').filter(n => RESTS[n]);
        B.rest = list[Math.floor(B.r() * list.length)] || 'hang'; B.restFor = key ?? 1; B.restT = 8 + B.r() * 8;
      }
    } else if (!talk && (B.restT -= dt) < -3) { B.rest = 'hang'; B.restFor = null; }
    const wantRest = engaged ? B.rest : 'hang';
    B.age = fresh ? 0 : (B.age || 0) + dt;
    if (fresh || (B.age < 0.5 && B.restW === 0)) { B.restNow = wantRest; B.restW = wantRest === 'hang' ? 0 : 1; }
    else if (wantRest !== B.restNow) { B.restW = Math.max(0, B.restW - dt / T.restSec); if (B.restW <= 0) B.restNow = wantRest; }
    else if (wantRest !== 'hang') B.restW = Math.min(1, B.restW + dt / T.restSec);
    const rest = RESTS[B.restNow] || RESTS.hang, rw = smooth(B.restW) * B.actK;

    const plan = can ? B.plan : null, time = B.time;
    if (!plan && rw <= 0.001 && B.H[0].w <= 0.001 && B.H[1].w <= 0.001) return;

    // the frame gestures are made in: between the shoulders, turned with the chest but kept nearly level
    const Bn = this.B;
    this.chain(Bn.upperChest, q3, o3);
    this.joint('upperArmL', p3); this.joint('upperArmR', t3); o3.lerpVectors(p3, t3, 0.5);
    f3.set(0, 0, 1).applyQuaternion(q3);
    const cy = Math.atan2(f3.x, f3.z), cp = Math.asin(clamp(-f3.y, -1, 1));
    qf.setFromEuler(eu.set(cp * 0.5, cy, 0, 'YXZ'));
    const top = this.seatfit?.plan?.top, seated = kind === 2 ? (name === 'sitTable' || (top && top.edge < 0.5) ? 2 : 1) : 0;
    const amp = T.gestSize * lerp(1, T.gestCloseK, B.close) * (seated ? 0.85 : 1) * (this.ride ? 0.7 : 1);
    const k = B.k, depth = B.girth;

    for (let i = 0; i < 2; i++) {
      const H = B.H[i], sd = i ? 'R' : 'L', sg = i ? -1 : 1, free = i ? freeR : freeL;
      let w = 0, fing = null;
      // the gesture this hand is making
      if (plan && free) {
        for (const G of plan.G) {
          if (G.t - G.pre > time) break;
          let mine = G.two || G.side === i;
          if (!G.two && !mine && !(G.side ? freeR : freeL)) mine = true; // the other hand is taken
          if (!mine || !gestAt(G, time, B.tmp)) continue;
          if (G.next && time > G.next.t - G.next.pre) {
            // travel from this stroke into the next
            const N = G.next, m = smooth((time - (N.t - N.pre)) / (N.pre * 0.8));
            if (m >= 1) continue;
            shape(G, B.tmp, seated, B.gp, B.gf, B.gn, amp);
            gestAt(N, time, B.tmp2); shape(N, B.tmp2, seated, B.hp, B.hf, B.hn, amp);
            const nm = N.two || N.side === i || !(N.side ? freeR : freeL);
            if (nm) { B.gp.lerp(B.hp, m); B.gf.lerp(B.hf, m).normalize(); B.gn.lerp(B.hn, m).normalize(); w = 1; fing = FING[(m < 0.5 ? G : N).D.fing]; }
            else { w = 1 - m; fing = FING[G.D.fing]; }
            break;
          }
          if (G.prev && time < G.t - G.pre * 0.2) {
            const P = G.prev, pm = P.two || P.side === i || !(P.side ? freeR : freeL);
            if (!pm) B.tmp.w = smooth((time - (G.t - G.pre)) / (G.pre * 0.8));
          }
          shape(G, B.tmp, seated, B.gp, B.gf, B.gn, amp);
          if (G.D.alt && i) B.gp.y += (0.5 - B.tmp.v) * 0.08 - 0.02;
          w = B.tmp.w; fing = FING[G.D.fing];
          if (G.D.near && seated === 2) w *= 0.8;
          break;
        }
        w *= B.pk * (rest.fixed ? 1 - rw : 1);
      }
      const R = rw > 0.001 && free ? rest[sd] : null;
      // target in gesture space
      let tw = 0;
      if (R) {
        B.hp.set(R[0][0], R[0][1], R[0][2]); B.hf.set(...R[1]).normalize(); B.hn.set(...R[2]).normalize();
        if (rest.fidget) { const q = this.time * 2.2 + i * 2; B.hp.x += Math.sin(q) * 0.008 * (C.fidget || 0.5); B.hp.y += Math.sin(q * 1.3) * 0.008 * (C.fidget || 0.5); }
        if (w > 0) { B.gp.lerpVectors(B.hp, B.gp, w); B.gf.lerpVectors(B.hf, B.gf, w).normalize(); B.gn.lerpVectors(B.hn, B.gn, w).normalize(); if (w < 0.5) fing = FING[R[3]]; tw = Math.max(rw, w); }
        else { B.gp.copy(B.hp); B.gf.copy(B.hf); B.gn.copy(B.hn); fing = FING[R[3]]; tw = rw; }
      } else tw = w;
      tw *= B.actK;
      // ease over any break in the plan
      const rate = fresh ? 1 : 1 - Math.exp(-(tw > H.w ? 14 : 7) * dt);
      if (tw > 0.001) {
        const z = B.gp.z + (B.gp.z > 0 ? depth * (B.gp.y < -0.2 ? 1.3 : 0.7) : -depth);
        p3.set(B.gp.x * sg * k * (this.sex === 'f' ? 0.95 : 1), B.gp.y * k, z * k).applyQuaternion(qf).add(o3);
        if (top && kind === 2 && p3.z * this.scale > top.edge - 0.05) p3.y = Math.max(p3.y, (top.h + 0.06) / this.scale);
        f3.set(B.gf.x * sg, B.gf.y, B.gf.z).applyQuaternion(qf); n3.set(B.gn.x * sg, B.gn.y, B.gn.z).applyQuaternion(qf);
        const el = R && w < 0.5 && rest.elbow ? rest.elbow : R && w < 0.5 && rest.back ? BACK : ELBOW;
        e3.set(el[0] * sg, el[1], el[2]).applyQuaternion(qf);
        if (!H.has || fresh || H.w < 0.02) { H.p.copy(p3); H.f.copy(f3); H.n.copy(n3); H.el.copy(e3); H.has = true; }
        else { const m = 1 - Math.exp(-T.handPerSec * dt); H.p.lerp(p3, m); H.f.lerp(f3, m * 0.8).normalize(); H.n.lerp(n3, m * 0.7).normalize(); H.el.lerp(e3, m * 0.5); }
        if (fing) for (let j = 0; j < 4; j++) B.fing[i][j] = fing[j];
      }
      H.w += (tw - H.w) * rate;
      if (!free && !fresh) H.w *= Math.exp(-10 * dt);
      if (H.w < 0.005) { H.w = tw > 0 ? H.w : 0; if (H.w < 0.005) continue; }
      this.armTo(sd, H.p, Math.min(1, H.w), handFrame(sd, H.f, H.n, qh), H.el);
      B.fing[i].on = H.w > 0.35;
    }
  }
}
const ELBOW = [0.35, -1, -0.35], BACK = [0.6, -0.3, -1];
