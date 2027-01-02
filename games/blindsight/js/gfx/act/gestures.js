// The vocabulary of conversational gestures and the plan of when a speaker uses them.
// A gesture is a short phrase: the hand rises, makes its stroke on an accent and goes back to rest.
import * as THREE from '../three.js';
import { clamp, smooth, lerp } from '../../util.js';
import { K } from './skel.js';
import { place } from './hands.js';
import { A } from './tuning.js';

const LOOSE = [0.3, 0.3, 0.38, 0.45, 0.5], OPEN = [0.15, 0.12, 0.15, 0.2, 0.25], FLAT = [0.2, 0.06, 0.06, 0.08, 0.1];
const POINT = [0.6, 0.05, 0.85, 0.9, 0.9], PINCH = [0.55, 0.5, 0.55, 0.6, 0.65], FIST = [0.6, 0.85, 0.9, 0.9, 0.9], COUNT = [0.3, 0.05, 0.3, 0.7, 0.8];

// Written for the left hand in the chest's frame: x outward, y up from the chest, z forward of it, in metres.
// from/to: where the grip travels during the stroke. along/palm: finger and palm directions (along2/palm2 after the stroke).
export const MOVES = {
  tap: { from: [0.13, -0.22, 0.2], to: [0.13, -0.28, 0.22], along: [-0.3, 0.25, 1], along2: [-0.3, -0.1, 1], palm: [-0.8, -0.6, 0], curl: LOOSE, again: true },
  low: { from: [0.19, -0.36, 0.12], to: [0.2, -0.37, 0.17], along: [0, -0.5, 1], along2: [0.1, -0.3, 1], palm: [-1, -0.1, 0], palm2: [-0.8, 0.4, 0.3], curl: LOOSE },
  offer: { from: [0.1, -0.24, 0.16], to: [0.15, -0.25, 0.26], along: [-0.2, 0.2, 1], along2: [0.15, 0.05, 1], palm: [-0.9, 0.2, 0], palm2: [-0.35, 0.9, 0.1], curl: OPEN, spread: 0.2 },
  chop: { from: [0.1, -0.14, 0.2], to: [0.1, -0.26, 0.24], along: [-0.2, 0.6, 1], along2: [-0.2, 0.1, 1], palm: [-1, 0, -0.2], curl: FLAT, again: true },
  press: { from: [0.14, -0.2, 0.22], to: [0.15, -0.28, 0.23], along: [-0.35, 0.1, 1], along2: [-0.35, -0.05, 1], palm: [0, -1, 0], curl: OPEN, again: true },
  sweep: { from: [0.04, -0.24, 0.2], to: [0.24, -0.25, 0.2], along: [-0.6, 0, 1], along2: [0.4, 0, 1], palm: [0, -1, 0], curl: FLAT },
  aside: { from: [0.1, -0.24, 0.18], to: [0.27, -0.2, 0.18], along: [-0.1, 0.3, 1], along2: [0.7, 0.25, 0.8], palm: [-1, 0, 0], palm2: [-0.3, 0.5, 0.8], curl: OPEN, spread: 0.15 },
  self: { from: [0.1, -0.18, 0.14], to: [0.04, -0.1, 0.04], along: [-0.8, 0.4, -0.2], along2: [-0.9, 0.35, -0.15], palm: [0.1, 0, -1], curl: OPEN },
  point: { from: [0.12, -0.16, 0.18], to: [0.1, -0.17, 0.28], along: [-0.15, 0.3, 1], along2: [-0.15, 0.1, 1], palm: [-0.9, -0.4, 0], curl: POINT },
  raise: { from: [0.15, -0.14, 0.18], to: [0.14, -0.08, 0.2], along: [-0.1, 1, 0.4], along2: [-0.1, 1, 0.6], palm: [-0.9, 0, 0.4], curl: POINT, again: true },
  pinch: { from: [0.1, -0.14, 0.2], to: [0.09, -0.2, 0.23], along: [-0.3, 0.7, 0.8], along2: [-0.3, 0.4, 1], palm: [-0.9, -0.2, 0.2], curl: PINCH, again: true },
  count: { from: [0.12, -0.18, 0.2], to: [0.16, -0.2, 0.21], along: [0, 0.8, 0.7], along2: [0.3, 0.7, 0.7], palm: [-0.8, 0, -0.5], palm2: [-0.9, 0, 0.2], curl: COUNT, again: true },
  turn: { from: [0.14, -0.22, 0.2], to: [0.17, -0.2, 0.22], along: [-0.3, 0.2, 1], along2: [0.2, 0.3, 1], palm: [-0.5, -0.9, 0], palm2: [-0.8, 0.6, 0], curl: LOOSE },
  lift: { from: [0.13, -0.28, 0.2], to: [0.14, -0.16, 0.22], along: [-0.3, 0, 1], along2: [-0.2, 0.5, 1], palm: [-0.4, 0.9, 0], curl: LOOSE },
  halt: { from: [0.15, -0.14, 0.18], to: [0.15, -0.12, 0.25], along: [0, 1, 0.4], along2: [0, 1, 0.15], palm: [0, 0.2, 1], curl: OPEN, spread: 0.25 },
  dismiss: { from: [0.08, -0.14, 0.2], to: [0.2, -0.24, 0.24], along: [-0.5, 0.8, 0.4], along2: [0.5, -0.1, 1], palm: [0, -0.3, -1], palm2: [0.2, -1, 0], curl: LOOSE },
  fist: { from: [0.12, -0.18, 0.18], to: [0.11, -0.27, 0.21], along: [-0.3, 0.4, 1], along2: [-0.3, 0, 1], palm: [-1, 0, -0.2], curl: FIST, again: true },
  chin: { head: true, from: [0.04, -0.1, 0.06], to: [0.01, -0.07, 0.03], along: [-0.4, 0.9, -0.2], palm: [-0.3, 0, -1], curl: [0.3, 0.35, 0.6, 0.7, 0.75], slow: true },
  beckon: { from: [0.2, -0.18, 0.28], to: [0.3, -0.14, 0.12], along: [0.3, 0.2, 1], along2: [0.9, 0.4, 0.2], palm: [-0.6, 0.6, 0], palm2: [0, 0.6, -0.8], curl: OPEN },
  // the few that use both hands
  frame: { both: true, from: [0.08, -0.2, 0.22], to: [0.15, -0.2, 0.22], along: [-0.1, 0.3, 1], palm: [-1, 0, 0], curl: [0.25, 0.25, 0.3, 0.35, 0.4] },
  calm: { both: true, from: [0.14, -0.18, 0.22], to: [0.15, -0.27, 0.23], along: [-0.2, 0.1, 1], palm: [0, -1, 0], curl: OPEN, spread: 0.2 },
  gather: { both: true, from: [0.18, -0.24, 0.24], to: [0.08, -0.22, 0.18], along: [-0.3, 0.2, 1], along2: [-0.6, 0.3, 0.8], palm: [-0.7, 0.3, -0.6], curl: LOOSE },
  shrug: { both: true, from: [0.16, -0.32, 0.14], to: [0.22, -0.28, 0.2], along: [0.1, 0, 1], along2: [0.4, 0.1, 1], palm: [-0.9, 0.3, 0], palm2: [-0.3, 1, 0], curl: OPEN, spread: 0.2 },
};

const BY_MOOD = {
  neutral: ['tap', 'low', 'turn', 'offer', 'sweep', 'count', 'aside', 'lift', 'frame'],
  warm: ['low', 'turn', 'offer', 'lift', 'self', 'press', 'gather'],
  joy: ['lift', 'offer', 'aside', 'raise', 'turn', 'frame'],
  amused: ['turn', 'low', 'dismiss', 'aside', 'tap', 'count'],
  smug: ['dismiss', 'low', 'turn', 'raise', 'aside'],
  sly: ['pinch', 'low', 'count', 'turn', 'raise'],
  cold: ['low', 'tap', 'sweep', 'point'],
  stern: ['chop', 'press', 'tap', 'point', 'halt'],
  angry: ['chop', 'point', 'fist', 'sweep', 'halt', 'dismiss'],
  afraid: ['low', 'halt', 'tap', 'press', 'self'],
  surprised: ['halt', 'lift', 'turn', 'aside'],
  awe: ['lift', 'sweep', 'aside', 'frame', 'low'],
  sad: ['low', 'turn', 'self'],
  grief: ['low', 'self', 'turn'],
  pain: ['low', 'fist'],
  tired: ['low', 'dismiss', 'turn'],
  disgust: ['dismiss', 'halt', 'sweep', 'aside'],
  determined: ['chop', 'tap', 'press', 'point', 'pinch', 'calm'],
  urgent: ['point', 'chop', 'beckon', 'halt', 'press', 'calm'],
  thinking: ['pinch', 'count', 'turn', 'chin', 'tap', 'lift', 'frame'],
};
const BY_CUE = { self: ['self'], you: ['point', 'offer', 'tap'], no: ['sweep', 'halt', 'dismiss', 'press'], ask: ['offer', 'turn', 'lift'], think: ['chin', 'turn', 'pinch'], shrug: ['shrug', 'turn'], exclaim: ['chop', 'raise', 'halt'] };
const QUIET = { sad: 0.45, grief: 0.35, tired: 0.45, pain: 0.3, cold: 0.6, afraid: 0.7, joy: 1.2, angry: 1.2, urgent: 1.15, amused: 1.1 };

// How readily a speaker gestures on this line, 0..1.
export function readiness(P, L) {
  const q = (QUIET[L.mood] ?? 1) * (L.flags.whisper ? 0.4 : 1) * (L.flags.tears ? 0.4 : 1);
  return clamp(A.gestureChance * P.gesture * (0.55 + L.e * 0.9) * q, 0, 0.95);
}

function choose(list, r, recent, both) {
  let ok = list.filter(n => !recent.includes(n) && (both || !MOVES[n].both));
  if (!ok.length) ok = list.filter(n => !MOVES[n].both);
  if (!ok.length) ok = ['tap', 'low', 'turn'].filter(n => !recent.includes(n));
  return ok[Math.floor(r() * ok.length)];
}

// Plans the gestures of one line. mem: { recent: [], hand, restUntil } carried between lines.
// o: { hand: forced hand or null, capture: (mood, e) => captured stroke or null, since: seconds the hands have rested }
export function plan(L, P, r, mem, t0, o = {}) {
  const out = [];
  if (P.gesture < 0.1 || L.end - Math.max(t0, L.onset) < 0.7) return out;
  const ready = readiness(P, L);
  const gap = () => lerp(A.gestureRestMaxS, A.gestureRestMinS, clamp(P.gesture * 0.8, 0, 1)) * (0.7 + r() * 0.6);
  let free = Math.max(t0, L.onset - 0.15) + Math.max(0, A.gestureRestMinS * 0.6 - (o.since ?? 9));
  // anchors: accents, with meaningful words pulling them
  const anchors = L.cues.filter(c => c.k === 'beat' || c.k === 'shrug' || c.k === 'exclaim').map(c => ({ t: c.t, s: c.k === 'beat' ? c.s : 0.9 }));
  if (!anchors.length) anchors.push({ t: L.onset + 0.5, s: 0.5 });
  let tries = 0;
  while (free < L.end - 0.5) {
    const win = anchors.filter(c => c.t > free + 0.2 && c.t < free + 1.8 && c.t < L.end - 0.2);
    if (!win.length) { free += 0.8; continue; }
    const b = win.reduce((x, y) => (y.s > x.s ? y : x));
    const cue = L.cues.filter(c => BY_CUE[c.k] && Math.abs(c.t - b.t) < 0.6).sort((x, y) => y.s - x.s)[0];
    if (r() > ready * (cue ? 1.25 : 1) * (tries ? 0.85 : 1)) { tries++; free = b.t + 0.8 + r() * 1.2; continue; }
    tries++;
    const mood = L.moodAt(b.t).mood;
    const both = o.hand == null && r() < A.gestureBothChance * (0.4 + L.e) * (P.gesture > 0.6 ? 1 : 0.4);
    let hand = o.hand ?? (mem.hand == null ? (r() < 0.65 ? 1 : 0) : r() < 0.35 ? 1 - mem.hand : mem.hand);
    const lead = A.gestureLeadS;
    const G = { t0: Math.max(free, b.t - lead), at: b.t, hand, both: false, amp: clamp(A.gestureAmp * (0.6 + 0.5 * L.e) * (0.75 + 0.35 * P.gesture), 0.4, 1.3), jx: (r() - 0.5) * 0.04, jy: (r() - 0.5) * 0.04 };
    let n = null;
    if (cue && (cue.k === 'shrug' || r() < 0.6)) n = choose(BY_CUE[cue.k], r, mem.recent, o.hand == null && (both || cue.k === 'shrug'));
    if (!n && o.capture && r() < A.gestureCaptureShare) {
      const C = o.capture(mood, L.e, both);
      if (C) { Object.assign(G, { cap: C, n: C.n, hand: C.hand, both: C.both }); n = C.n; }
    }
    if (!n) {
      const list = [...(BY_MOOD[mood] || BY_MOOD.neutral), ...(P.moves || [])];
      const pair = both && list.filter(m => MOVES[m].both && !mem.recent.includes(m));
      n = pair?.length ? pair[Math.floor(r() * pair.length)] : choose(list, r, mem.recent, false);
    }
    if (n === 'chin' && o.suit) n = 'pinch';
    G.n = n;
    const M = MOVES[n];
    if (M) { G.move = M; G.both = !!M.both; }
    // a second stroke when another accent follows closely
    const next = anchors.find(c => c.t > b.t + 0.4 && c.t < b.t + 1.1 && c.t < L.end - 0.3);
    G.at2 = next && (M?.again || G.cap) && r() < 0.7 ? next.t : 0;
    G.t1 = Math.min(L.end + 0.2, (G.at2 || b.t) + (M?.slow ? 1.3 : G.cap ? 0.9 : A.gestureStayS) * (0.8 + r() * 0.4));
    G.t1 = Math.max(G.t1, b.t + 0.35);
    mem.recent.push(n); if (mem.recent.length > 4) mem.recent.shift();
    mem.hand = G.hand;
    out.push(G);
    free = G.t1 + A.gestureOutS + gap();
  }
  return out;
}

// Envelope of a gesture at time t.
export const weight = (G, t) => smooth((t - G.t0) / Math.max(0.2, Math.min(A.gestureLeadS, G.at - G.t0))) * (1 - smooth((t - G.t1) / A.gestureOutS));

const V = () => new THREE.Vector3(), at = V(), al = V(), pm = V(), po = V();
const mix3 = (a, b, u, g, o) => o.set(lerp(a[0], b[0], u) * g, lerp(a[1], b[1], u), lerp(a[2], b[2], u));

// Poses the hands of gesture G. env: { sit, air, table, curl, spread }
export function perform(S, M, G, t, w, env) {
  const D = G.move, k = S.k, s = A.gestureStrokeS;
  let u = smooth((t - (G.at - s * 0.7)) / s);
  if (G.at2) u -= 0.6 * Math.sin(clamp((t - (G.at2 - 0.4)) / 0.45, 0, 1) * Math.PI);
  for (const [sd, g, i] of [['L', 1, 0], ['R', -1, 1]]) {
    if (i !== G.hand && !G.both) continue;
    // the supporting hand is a little later and smaller
    const sup = G.both && i !== G.hand, uu = sup ? u * 0.85 : u, ww = sup ? w * 0.9 : w;
    mix3(D.from, D.to, 0.5 + (uu - 0.5) * G.amp, g, at);
    mix3(D.along, D.along2 || D.along, uu, g, al); mix3(D.palm, D.palm2 || D.palm, uu, g, pm);
    const bone = D.head ? K.head : K.chest2;
    if (D.head) S.at(K.head, M.chin.x + at.x * k, M.chin.y + at.y * k, M.chin.z + at.z * k, at);
    else {
      const lift = env.sit ? 0.1 : env.air ? 0.08 : D === MOVES.self ? 0 : 0.05, out = env.suit ? 0.04 : 0;
      S.at(K.chest2, (at.x + g * (G.jx + out)) * k, M.chestY + (at.y + G.jy + lift) * k, M.front + (at.z + out) * k, at);
      if (env.sit && env.table) at.y = Math.max(at.y, env.table.y + 0.08 + (1 - uu) * 0.04);
    }
    al.applyQuaternion(S.wq[bone]).normalize(); pm.applyQuaternion(S.wq[bone]).normalize();
    S.dir(K.chest2, g * 0.35, -1, -0.35, po);
    place(S, M, sd, at, al, pm, po, ww);
    for (let j = 0; j < 5; j++) env.curl[i][j] = lerp(env.curl[i][j], D.curl[j], ww);
    env.spread[i] = Math.max(env.spread[i], (D.spread || 0) * ww);
  }
}
