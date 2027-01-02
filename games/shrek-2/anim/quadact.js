// A quadruped's performance: gestures of head, ears, hooves and tail timed to the stresses of each line,
// reactions while listening, and the small business of standing about.
import { clamp, lerp, damp, smooth, rng, hash } from '../core/math.js';
import { sin, cos, nz, ease, bump } from './pose.js';
import { QC as C, QL, Q0, QN, QSIZE } from './quadmoves.js';
import { clauseAt } from './speech.js';
import { moodOf } from './life.js';
import { Spring } from './steps.js';
import { ANIM as T } from './tuning.js';

// Bearing per mood family: [neck, nod, tilt, ears back, ears down, forward, drop, bounce, tail up, wag, density]
const BEAR = {
  calm: [0.02, 0, 0.08, 0, 0, 0, 0, 0, 0, 0.1, 0.75],
  warm: [0.08, 0.02, 0.16, 0, 0.15, 0.05, 0, 0, 0.1, 0.3, 0.8],
  bright: [-0.08, -0.06, 0.12, -0.15, -0.1, 0.05, 0, 1, 0.5, 1, 1.15],
  smug: [-0.1, -0.1, 0.16, 0.1, 0.1, -0.04, 0, 0, 0.3, 0.3, 0.85],
  grand: [-0.16, -0.1, 0.08, -0.1, 0, 0, 0, 0.4, 0.6, 0.4, 1.1],
  angry: [0.16, 0.06, 0.04, 0.6, 0, 0.12, 0.06, 0.3, 0.3, 0.6, 1.15],
  cross: [0.08, 0.05, 0.1, 0.4, 0.1, 0.04, 0.02, 0, 0.1, 0.4, 0.85],
  urgent: [0.12, -0.04, 0.05, -0.1, 0, 0.1, 0.05, 0.6, 0.3, 0.5, 1.1],
  fear: [-0.06, 0.06, 0.08, 0.5, 0.2, -0.12, 0.1, 0.5, -0.4, 0, 1.05],
  plead: [0.1, -0.14, 0.18, 0.1, 0.4, 0.08, 0.06, 0.2, -0.1, 0.4, 1],
  sad: [0.2, 0.12, 0.08, 0.1, 0.5, -0.03, 0.05, 0, -0.3, 0, 0.5],
  shock: [-0.16, -0.08, 0.06, -0.25, -0.15, -0.12, 0, 0.3, 0.6, 0, 0.95],
  doubt: [-0.04, 0, 0.22, 0, 0.1, -0.03, 0, 0, 0, 0.1, 0.85],
  flat: [0.08, 0.06, 0.1, 0.1, 0.3, 0, 0.03, 0, -0.1, 0, 0.45],
};
const HOSTILE = new Set(['angry', 'cross', 'urgent']);

// Bearing that goes with a held expression: [neck, nod, tilt, forward, drop, tail up, wag]
const FEEL = {
  smile: [-0.03, -0.02, 0.06, 0, 0, 0.1, 0.3], grin: [-0.08, -0.05, 0.08, 0.02, 0, 0.4, 0.8], laugh: [-0.14, -0.15, 0.05, 0, 0, 0.4, 0.8], smirk: [-0.08, -0.08, 0.12, -0.02, 0, 0.2, 0.2],
  angry: [0.14, 0.08, 0, 0.06, 0.05, 0.2, 0.4], rage: [0.2, 0.1, 0, 0.08, 0.1, 0.4, 0.6], fear: [-0.05, 0.05, 0, -0.1, 0.12, -0.4, 0], pain: [0.18, 0.15, 0.1, -0.03, 0.08, -0.3, 0],
  surprise: [-0.12, -0.08, 0, -0.06, 0, 0.5, 0], shock: [-0.18, -0.12, 0, -0.1, 0.03, 0.7, 0], sad: [0.2, 0.14, 0.05, -0.02, 0.05, -0.3, 0], grief: [0.28, 0.2, 0.05, -0.03, 0.08, -0.4, 0],
  cry: [0.22, 0.18, 0.08, -0.03, 0.07, -0.4, 0], disgust: [-0.12, -0.08, 0.1, -0.08, 0, 0, 0], focus: [0.08, 0.04, 0, 0.04, 0.03, 0.1, 0], awe: [-0.1, -0.16, 0.04, 0, 0, 0.3, 0.2],
  love: [0.04, 0, 0.16, 0.04, 0, 0.3, 0.8], sly: [0.1, 0.06, 0.1, 0.04, 0.05, 0.1, 0.3], bored: [0.14, 0.08, 0.1, 0, 0.04, -0.2, 0], confused: [0, 0, 0.25, 0, 0, 0, 0],
  pleading: [0.1, -0.14, 0.16, 0.05, 0.06, -0.1, 0.4], effort: [0.12, 0.05, 0, 0.04, 0.06, 0.2, 0],
};

// ---------------------------------------------------------------- gestures
// Each writes offsets into o. k rises to 1 on the stroke, u is seconds from it, s is the side (+ left).
const hoofUp = (o, s, out, up, fwd, fold, k) => { const g = Q0 + (s > 0 ? 0 : 1) * QN; o[g] += out * k; o[g + 1] += up * k; o[g + 2] += fwd * k; o[g + QL.fold] += fold * k; o[C.hx] -= s * 0.05 * k; o[C.roll] -= s * 0.03 * k; };
const ear = (o, s, x) => { o[s > 0 ? C.earL : C.earR] += x; };
const osc = (u, hz, n = 2) => (u < -0.1 ? 0 : sin((u + 0.1) * hz * 6.283) * (1 - smooth(((u + 0.1) * hz - n + 1) / 1.5)));

export const QGEST = {
  nod: (o, k, u) => { const w = osc(u, 2.6, 1.5); o[C.nod] += (0.1 + w * 0.16) * k; o[C.npitch] += (0.05 + w * 0.06) * k; o[C.earBack] -= 0.1 * k; },
  shake: (o, k, u, s) => { const w = osc(u, 2.8, 2) * s; o[C.turn] += w * 0.3 * k; o[C.nyaw] += w * 0.12 * k; o[C.tilt] += w * 0.08 * k; o[C.nod] += 0.05 * k; },
  tilt: (o, k, u, s) => { o[C.tilt] += 0.3 * s * k; o[C.turn] += 0.08 * s * k; o[C.nod] -= 0.05 * k; ear(o, s, 0.35 * k); ear(o, -s, -0.15 * k); o[C.hz] += 0.03 * k; },
  toss: (o, k, u, s) => { o[C.npitch] -= 0.14 * k; o[C.nod] -= 0.2 * k; o[C.turn] += 0.22 * s * k; o[C.tilt] -= 0.15 * s * k; o[C.nyaw] += 0.1 * s * k; o[C.earBack] += 0.25 * k; o[C.tail] += 0.4 * s * k; },
  thrust: (o, k, u) => { o[C.npitch] += 0.16 * k; o[C.nod] -= 0.14 * k; o[C.hz] += 0.08 * k; o[C.earBack] -= 0.15 * k; o[C.pitch] += 0.03 * k; },
  recoil: (o, k, u, s) => { o[C.npitch] -= 0.18 * k; o[C.nod] += 0.12 * k; o[C.turn] += 0.1 * s * k; o[C.hz] -= 0.1 * k; o[C.pitch] -= 0.05 * k; o[C.earBack] += 0.3 * k; },
  lean: (o, k, u, s) => { o[C.npitch] += 0.12 * k; o[C.nyaw] += 0.14 * s * k; o[C.tilt] += 0.14 * s * k; o[C.nod] -= 0.1 * k; o[C.hz] += 0.06 * k; o[C.hy] -= 0.04 * k; ear(o, -s, 0.3 * k); },
  chin: (o, k, u, s) => { o[C.npitch] -= 0.14 * k; o[C.nod] -= 0.12 * k; o[C.turn] += 0.18 * s * k; o[C.tilt] += 0.1 * s * k; o[C.pitch] -= 0.04 * k; o[C.tailUp] += 0.3 * k; },
  droop: (o, k, u, s) => { o[C.npitch] += 0.2 * k; o[C.nod] += 0.14 * k; o[C.turn] += 0.12 * s * k; o[C.earDown] += 0.4 * k; o[C.hy] -= 0.05 * k; o[C.tailUp] -= 0.2 * k; },
  sigh: (o, k, u) => { const d = smooth((u + 0.1) / 0.6); o[C.npitch] += lerp(-0.1, 0.16, d) * k; o[C.nod] += lerp(-0.1, 0.12, d) * k; o[C.earDown] += 0.4 * d * k; o[C.hy] -= 0.06 * d * k; o[C.bend] -= 0.05 * (1 - d) * k; },
  look: (o, k, u, s) => { o[C.nyaw] += 0.3 * s * k; o[C.turn] += 0.25 * s * k; o[C.nod] -= 0.06 * k; o[C.twist] += 0.08 * s * k; o[C.earBack] -= 0.15 * k; },
  up: (o, k, u, s) => { o[C.npitch] -= 0.16 * k; o[C.nod] -= 0.25 * k; o[C.turn] += 0.1 * s * k; o[C.pitch] -= 0.05 * k; o[C.earBack] -= 0.1 * k; },
  down: (o, k, u, s) => { o[C.npitch] += 0.22 * k; o[C.nod] += 0.18 * k; o[C.turn] += 0.1 * s * k; o[C.earBack] -= 0.15 * k; },
  roll: (o, k, u, s) => { const a = clamp((u + 0.2) / 0.8) * 3.6; o[C.nod] -= 0.16 * k; o[C.turn] += cos(a) * 0.2 * s * k; o[C.tilt] += sin(a) * 0.14 * s * k; o[C.earDown] += 0.25 * k; },
  shrug: (o, k, u, s) => { o[C.pitch] -= 0.06 * k; o[C.hy] += 0.02 * k; o[C.tilt] += 0.22 * s * k; o[C.nod] -= 0.08 * k; o[C.earDown] += 0.45 * k; hoofUp(o, s, 0.15, 0.18, 0.1, 0.3, k); },
  sway: (o, k, u, s) => { const w = sin((u + 0.3) * 5) * s; o[C.hx] += w * 0.07 * k; o[C.roll] += w * 0.06 * k; o[C.tilt] -= w * 0.2 * k; o[C.nyaw] += w * 0.12 * k; o[C.tail] -= w * 0.5 * k; },
  shimmy: (o, k, u) => { const w = sin(u * 16); o[C.twist] += w * 0.12 * k; o[C.side] += w * 0.1 * k; o[C.tilt] += w * 0.1 * k; o[C.nod] -= 0.1 * k; o[C.tail] += w * 0.6 * k; o[C.hy] -= 0.04 * k; },
  laugh: (o, k, u) => { const w = Math.abs(sin(u * 12)); o[C.npitch] -= 0.14 * k; o[C.nod] += (-0.2 + w * 0.14) * k; o[C.hy] += (w - 0.5) * 0.05 * k; o[C.pitch] -= 0.04 * k; o[C.tail] += sin(u * 10) * 0.4 * k; },
  // with the hooves
  point: (o, k, u, s) => { hoofUp(o, s, 0.05, 0.42, 0.62, 0, k); o[C.pitch] -= 0.08 * k; o[C.npitch] += 0.06 * k; o[C.nod] -= 0.08 * k; o[C.earBack] -= 0.15 * k; },
  offer: (o, k, u, s) => { hoofUp(o, s, 0.3, 0.3, 0.3, 0.5, k); o[C.tilt] -= 0.12 * s * k; o[C.turn] += 0.1 * s * k; o[C.pitch] -= 0.05 * k; o[C.twist] += 0.06 * s * k; },
  beat: (o, k, u, s) => { const w = Math.max(0, osc(u, 2.4, 1.5)); hoofUp(o, s, 0.1, 0.32 - w * 0.14, 0.3, 0.7, k); o[C.nod] += w * 0.1 * k; o[C.pitch] -= 0.05 * k; },
  chest: (o, k, u, s) => { hoofUp(o, s, -0.12, 0.38, 0.05, 1.1, k); o[C.pitch] -= 0.08 * k; o[C.npitch] -= 0.08 * k; o[C.nod] += 0.08 * k; o[C.tilt] += 0.1 * s * k; },
  halt: (o, k, u, s) => { hoofUp(o, s, 0.05, 0.42, 0.45, -0.0, k); o[Q0 + (s > 0 ? 0 : 1) * QN + QL.toe] -= 0.6 * k; o[C.hz] -= 0.06 * k; o[C.pitch] -= 0.08 * k; o[C.npitch] -= 0.08 * k; },
  wave: (o, k, u, s) => { const w = sin(u * 11); hoofUp(o, s, 0.25 + w * 0.1, 0.5, 0.3, 0.4, k); o[C.pitch] -= 0.1 * k; o[C.tilt] += 0.12 * s * k; o[C.tail] += w * 0.4 * k; },
  stomp: (o, k, u, s) => { const l = u < 0 ? smooth(1 + u / 0.25) * (1 - smooth(1 + u / 0.08)) : 0; hoofUp(o, s, 0.05, 0.35, 0.12, 0.6, l * Math.min(1, k * 2)); const hit = u > 0 ? Math.exp(-u * 9) : 0; o[C.hy] -= hit * 0.07 * k; o[C.nod] += hit * 0.15 * k; o[C.npitch] += 0.08 * k; o[C.earBack] += 0.3 * k; },
  paw: (o, k, u, s) => { const w = sin(u * 13); hoofUp(o, s, 0.03, 0.12 + Math.max(0, cos(u * 13)) * 0.1, 0.1 + w * 0.18, 0.5, k); o[C.npitch] += 0.1 * k; o[C.earBack] += 0.3 * k; },
  prance: (o, k, u, s) => { const w = sin((u + 0.2) * 10) * s; hoofUp(o, 1, 0.05, 0.3, 0.12, 0.7, Math.max(0, w) * k); hoofUp(o, -1, 0.05, 0.3, 0.12, 0.7, Math.max(0, -w) * k); o[C.hy] += (Math.abs(w) - 0.6) * 0.06 * k; o[C.nod] -= 0.1 * k; o[C.tail] += w * 0.5 * k; },
  hop: (o, k, u) => { const pre = bump(u, -0.3, -0.12), h = bump(u, -0.14, 0.2), land = bump(u, 0.18, 0.4); o[C.hy] += (h * 0.16 - pre * 0.08 - land * 0.06) * Math.min(1, k * 1.5); o[C.pitch] -= h * 0.12; for (const s of [1, -1]) hoofUp(o, s, 0.05, 0.3, 0.1, 0.7, h * Math.min(1, k * 1.5)); o[C.nod] -= 0.15 * k; o[C.tailUp] += 0.4 * k; },
  rear: (o, k, u, s) => { const w = sin(u * 9) * s; o[C.pitch] -= 0.22 * k; o[C.hy] -= 0.03 * k; o[C.hz] -= 0.08 * k; hoofUp(o, 1, 0.15, 0.4 + w * 0.08, 0.3, 0.7, k); hoofUp(o, -1, 0.15, 0.4 - w * 0.08, 0.3, 0.7, k); o[C.nod] -= 0.1 * k; o[C.tailUp] += 0.4 * k; },
  cower: (o, k, u, s) => { o[C.hy] -= 0.14 * k; o[C.hz] -= 0.08 * k; o[C.npitch] += 0.1 * k; o[C.nod] -= 0.1 * k; o[C.turn] += 0.15 * s * k; o[C.earBack] += 0.5 * k; o[C.tailUp] -= 0.4 * k; o[C.hx] += sin(u * 40) * 0.008 * k; },
  fret: (o, k, u, s) => { const w = sin(u * 12) * s; hoofUp(o, 1, 0, 0.14, 0, 0.4, Math.max(0, w) * k); hoofUp(o, -1, 0, 0.14, 0, 0.4, Math.max(0, -w) * k); o[C.turn] += sin(u * 5) * 0.2 * k; o[C.earBack] += 0.4 * k; o[C.hy] -= 0.05 * k; },
  beg: (o, k, u, s) => { hoofUp(o, s, -0.05, 0.35 + Math.abs(sin(u * 8)) * 0.06, 0.3, 0.9, k); o[C.nod] -= 0.14 * k; o[C.tilt] += 0.18 * s * k; o[C.hy] -= 0.06 * k; o[C.earDown] += 0.3 * k; },
  kick: (o, k, u, s) => { const h = bump(u, -0.1, 0.3) * Math.min(1, k * 1.5), g = Q0 + (s > 0 ? 2 : 3) * QN; o[g + 1] += 0.35 * h; o[g + 2] -= 0.45 * h; o[g + QL.fold] += 0.3 * h; o[C.pitch] += 0.1 * h; o[C.nod] -= 0.12 * k; o[C.tailUp] += 0.5 * k; },
  think: (o, k, u, s) => { o[C.nod] -= 0.14 * k; o[C.turn] += 0.2 * s * k; o[C.tilt] -= 0.12 * s * k; ear(o, s, 0.4 * k); hoofUp(o, s, -0.05, 0.4, 0.3, 1, k * 0.8); },
};
// Gestures that need the hooves, and the big ones kept for strong delivery.
const FOOTED = new Set(['point', 'offer', 'beat', 'chest', 'halt', 'wave', 'stomp', 'paw', 'prance', 'hop', 'rear', 'fret', 'beg', 'kick', 'think']);
const LOUD = new Set(['hop', 'rear', 'kick', 'prance', 'shimmy', 'wave']);
const HEADONLY = { point: 'thrust', offer: 'tilt', beat: 'nod', chest: 'chin', halt: 'recoil', wave: 'toss', stomp: 'thrust', paw: 'thrust', prance: 'sway', hop: 'toss', rear: 'up', fret: 'shake', beg: 'tilt', kick: 'toss', think: 'up' };

export const QSETS = {
  calm: ['nod', 'tilt', 'offer', 'beat', 'lean', 'thrust', 'shrug'],
  warm: ['tilt', 'lean', 'nod', 'offer', 'chest', 'sway'],
  bright: ['toss', 'prance', 'hop', 'wave', 'offer', 'sway', 'shimmy', 'beat', 'kick', 'rear'],
  smug: ['chin', 'toss', 'roll', 'offer', 'lean', 'chest', 'sway'],
  grand: ['chin', 'rear', 'up', 'offer', 'point', 'toss', 'chest'],
  angry: ['stomp', 'thrust', 'paw', 'shake', 'point', 'beat'],
  cross: ['roll', 'shake', 'stomp', 'thrust', 'sigh', 'beat'],
  urgent: ['thrust', 'point', 'beat', 'stomp', 'prance', 'nod'],
  fear: ['cower', 'fret', 'recoil', 'shake', 'look', 'halt'],
  plead: ['beg', 'tilt', 'lean', 'chest', 'fret'],
  sad: ['droop', 'sigh', 'shake', 'down', 'tilt'],
  shock: ['recoil', 'hop', 'up', 'halt', 'look'],
  doubt: ['tilt', 'shrug', 'think', 'recoil', 'look'],
  flat: ['sigh', 'tilt', 'nod', 'roll', 'lean'],
};
// [friendly, hostile]
export const QCUES = {
  stop: [['halt', 'recoil'], ['halt', 'stomp']], no: [['shake'], ['shake', 'stomp']], yes: [['nod'], ['nod', 'thrust']],
  self: [['chest'], ['chest', 'stomp']], you: [['point', 'thrust'], ['point', 'thrust']], there: [['look', 'point', 'toss'], ['point', 'look']],
  here: [['offer', 'lean'], ['stomp', 'thrust']], up: [['up'], ['up']], down: [['down'], ['down', 'stomp']],
  big: [['rear', 'offer', 'up'], ['rear', 'thrust']], small: [['tilt', 'lean'], ['lean']], count: [['beat'], ['beat', 'stomp']],
  love: [['chest', 'tilt', 'sway'], ['chest', 'thrust']], ask: [['tilt', 'shrug'], ['shrug', 'thrust']], think: [['think', 'up'], ['think']],
  fight: [['paw', 'stomp', 'hop'], ['paw', 'stomp', 'thrust']], laugh: [['laugh'], ['laugh']], gasp: [['recoil', 'hop'], ['recoil']], gross: [['recoil', 'shake'], ['recoil', 'shake']],
};
const WEAK = new Set(['self', 'you', 'yes', 'here', 'there']);
const MOODY = new Set(['fear', 'sad', 'plead']), KEEP = new Set(['love', 'self', 'stop', 'no', 'laugh', 'gasp']);

// ---------------------------------------------------------------- listening
const HEAR = {
  calm: ['nod', 'tilt', 'nod'], warm: ['melt', 'nod', 'tilt'], bright: ['laugh', 'bounce', 'nod'], smug: ['roll', 'tilt', 'sigh'], grand: ['gawk', 'nod', 'roll'],
  angry: ['flinch', 'recoil', 'gulp'], cross: ['recoil', 'shrug', 'gulp', 'shake'], urgent: ['nod', 'lean', 'startle'], fear: ['lean', 'startle', 'gulp'],
  plead: ['tilt', 'melt', 'sigh'], sad: ['melt', 'droop', 'nod'], shock: ['startle', 'gawk', 'lean'], doubt: ['shrug', 'tilt', 'shake'], flat: ['nod', 'lean', 'sigh'],
};
const HEAR_MOOD = { joking: ['laugh', 'laugh', 'roll'], amused: ['laugh', 'nod'], menacing: ['flinch', 'gulp'], sarcastic: ['roll', 'sigh', 'shake'], whisper: ['lean'], disgusted: ['recoil'], flirty: ['melt', 'recoil'], commanding: ['nod', 'gulp'] };
const HEAR_FACE = { laugh: ['laugh', 0.6], roll: ['bored', 0.5], flinch: ['fear', 0.6], startle: ['surprise', 0.7], melt: ['love', 0.45], sigh: ['bored', 0.35], shrug: ['confused', 0.4], gulp: ['fear', 0.35], gawk: ['awe', 0.5], bounce: ['grin', 0.5], droop: ['sad', 0.4] };
// How a listener holds itself: [neck, ears back, ears down, forward, drop]
const HEAR_BEAR = { angry: [-0.06, 0.4, 0.1, -0.06, 0.05], cross: [-0.03, 0.2, 0.1, -0.03, 0.02], sad: [0.1, 0.1, 0.35, 0.03, 0.02], bright: [-0.05, -0.15, 0, 0.03, 0], fear: [0.05, 0.2, 0.1, 0.02, 0.04], shock: [-0.06, -0.2, 0, 0, 0] };
const REACT = {
  nod: [0.9, 'nod'], shake: [1, 'shake'], tilt: [1.4, 'tilt'], laugh: [1.4, 'laugh'], bounce: [0.9, 'prance'], roll: [1.3, 'roll'], sigh: [1.5, 'sigh'],
  flinch: [0.7, 'cower', 1], recoil: [1.1, 'recoil', 1], lean: [1.4, 'lean'], startle: [0.8, 'hop', 1], melt: [1.5, 'tilt'], shrug: [1.1, 'shrug'],
  gulp: [1.1, 'gulp'], gawk: [1.3, 'up'], droop: [1.5, 'droop'],
};
QGEST.gulp = (o, k, u, s) => { const g = bump(u, 0.1, 0.4); o[C.npitch] -= (0.1 + g * 0.08) * k; o[C.nod] += (0.14 - g * 0.2) * k; o[C.earBack] += 0.4 * k; o[C.hz] -= 0.05 * k; };

// ---------------------------------------------------------------- idling
const FIDGETS = {
  paw: [1.8, (o, k, t, s) => QGEST.paw(o, k * 0.8, t, s)],
  shake: [1.1, (o, k, t) => { const w = sin(t * 20); o[C.tilt] += w * 0.3 * k; o[C.turn] += w * 0.2 * k; o[C.nyaw] += sin(t * 20 - 1) * 0.1 * k; o[C.earDown] += 0.3 * k; o[C.side] += w * 0.05 * k; }],
  swish: [1.6, (o, k, t, s) => { o[C.tail] += sin(t * 11) * 0.7 * k; o[C.tailUp] += 0.3 * k; o[C.nyaw] += 0.25 * s * k; o[C.turn] += 0.2 * s * k; }],
  rest: [4, (o, k, t, s) => { const g = Q0 + (s > 0 ? 2 : 3) * QN; o[g + 1] += 0.07 * k; o[g + 2] += 0.1 * k; o[g + QL.fold] += 0.6 * k; o[C.hx] -= s * 0.05 * k; o[C.roll] += s * 0.04 * k; }],
  gaze: [3, (o, k, t, s) => { const w = sin((t / 3) * 6.283) * s; o[C.nyaw] += w * 0.4 * k; o[C.turn] += w * 0.25 * k; o[C.earBack] -= 0.15 * k; }],
  sniff: [2.2, (o, k, t, s) => { o[C.npitch] += 0.45 * k; o[C.nod] += (0.1 + sin(t * 15) * 0.04) * k; o[C.nyaw] += 0.15 * s * k; o[C.pitch] += 0.05 * k; }],
  toss: [1.2, (o, k, t, s) => QGEST.toss(o, k, t, s)],
  stretch: [2.4, (o, k, t) => { o[C.pitch] += 0.12 * k; o[C.hy] -= 0.08 * k; o[C.bend] -= 0.12 * k; o[C.npitch] -= 0.15 * k; o[C.nod] -= 0.2 * k; o[C.jaw] += 0.6 * bump(t, 0.5, 1.9); for (let i = 0; i < 2; i++) o[Q0 + i * QN + 2] += 0.2 * k; }],
  shuffle: [1.4, (o, k, t, s) => QGEST.prance(o, k * 0.6, t * 0.8, s)],
  ears: [1.5, (o, k, t, s) => { ear(o, s, 0.6 * k * (0.6 + 0.4 * sin(t * 9))); ear(o, -s, -0.2 * k); o[C.tilt] += 0.1 * s * k; }],
  chew: [2, (o, k, t) => { o[C.jaw] += Math.abs(sin(t * 8)) * 0.25 * k; o[C.turn] += sin(t * 8) * 0.03 * k; }],
};
const FIDGET_SETS = { donkey: ['paw', 'shake', 'swish', 'gaze', 'toss', 'stretch', 'shuffle', 'ears', 'chew', 'sniff'], horse: ['paw', 'shake', 'swish', 'rest', 'rest', 'gaze', 'sniff', 'toss', 'chew'], puppy: ['sniff', 'shake', 'stretch', 'shuffle', 'gaze', 'swish'] };

const UPPER = ['npitch', 'nyaw', 'nod', 'turn', 'tilt', 'earBack', 'earDown', 'earL', 'earR', 'jaw'].map(n => C[n]);
const TRUNK = ['pitch', 'yaw', 'roll', 'bend', 'twist', 'side'].map(n => C[n]);
const MOVE = [C.hx, C.hy, C.hz];

export class QuadActing {
  constructor(D) {
    this.D = D; this.F = D.F; this.kind = D.kind;
    this.o = new Float32Array(QSIZE); this.o2 = new Float32Array(QSIZE); this.cur = new Float32Array(QSIZE);
    this.nod = new Spring(); this.push = new Spring(); this.sway = new Spring(); this.bob = new Spring(); this.flick = [new Spring(), new Spring()];
    this.recent = [];
    this.fidgets = FIDGET_SETS[D.fig.id] || FIDGET_SETS.horse;
    // Figures whose ears answer the face need less help from here.
    this.earK = D.fig.def?.ears ? 0.6 : 1;
    this.reset();
  }
  reset() {
    Object.assign(this, { line: null, plan: null, t: 0, w: 0, bi: -1, cl: -1, tiltG: 0, tiltS: 0, turnG: 0, turnS: 0, heard: null, re: null, reT: 0, reCool: 0, fid: null, fidT: 0, fidW: 0, next: this.D.life.rand.range(...T.fidgetAfterSec) * 0.7, wagPh: 0, earT: 1 + this.D.life.rand() * 3, swing: [0, 0], swingG: [0, 0] });
    this.bear = new Array(10).fill(0); this.feel = new Array(7).fill(0); this.lb = new Array(5).fill(0);
    for (const s of [this.nod, this.push, this.sway, this.bob, ...this.flick]) s.reset();
  }

  // ------------------------------------------------------------ planning
  make(L, S, footed = true) {
    const D = this.D, c = D.c, mood = L.mood || 'neutral', fam = moodOf(mood).f, B = BEAR[fam] || BEAR.calm, d = S.dir;
    const r = rng(hash(String(L.id || '') + (L.text || '')) + Math.floor(c.seed * 100)), power = L.power ?? 0.6;
    let e = moodOf(mood).e * (0.55 + power * 0.75) * this.kind.talk * T.talkAmp;
    if (d.hush) e *= 0.7; if (d.loud) e *= 1.15; if (d.dry || d.icy) e *= 0.75; if (d.bounce) e *= 1.15;
    const hostile = HOSTILE.has(fam) ? 1 : 0, rate = (d.fast ? 1.15 : d.slow ? 0.85 : 1) * (e > 1 ? 1.1 : 1);
    const density = B[10] * (0.6 + power * 0.6) * this.kind.talk * (d.dry || d.icy || d.hush ? 0.6 : 1);
    const gap = lerp(T.gestureGapSec[1], T.gestureGapSec[0], clamp(density - 0.3)) * T.quadGestureGap;
    const worth = b => b[1] + (b[2]?.cue ? 0.15 : 0) + (b === S.peak ? 0.2 : 0);
    const chosen = [], beats = S.beats.filter(b => b[0] <= S.dur);
    let from = -1;
    while (beats.length) {
      const win = beats.filter(b => b[0] >= from && b[0] < Math.max(from, 0) + (chosen.length || from > 0 ? gap * 1.1 : 1.1));
      if (!win.length) { const nx = beats.find(b => b[0] >= from); if (!nx) break; from = nx[0]; continue; }
      const b = win.reduce((x, y) => (worth(y) > worth(x) ? y : x));
      if (b === S.peak || r() < density + (chosen.length ? 0.1 : 0.35)) { chosen.push(b); from = b[0] + gap; } else from = b[0] + gap * 0.6;
    }
    const set = d.proud ? QSETS.grand : d.doubt ? QSETS.doubt : QSETS[fam] || QSETS.calm;
    const pick = (list, big) => {
      let l = list.filter(n => big || !LOUD.has(n)); if (!l.length) l = list.map(n => (LOUD.has(n) ? HEADONLY[n] || 'toss' : n));
      const ok = l.filter(n => !this.recent.includes(n)), n = r.pick(ok.length ? ok : l);
      this.recent.push(n); if (this.recent.length > 3) this.recent.shift();
      return n;
    };
    let side = r() < 0.5 ? 1 : -1;
    const items = chosen.map((b, i) => {
      const [t, s, w] = b; let cue = w?.cue;
      if (!cue && w) for (const j of [w.i - 1, w.i + 1]) { const o = S.words[j]; if (o?.cue && o.cl === w.cl && !WEAK.has(o.cue)) { cue = o.cue; break; } }
      if (r() < 0.4) side = -side;
      const big = (e > 0.95 && (b === S.peak || s > 0.75)) || (fam === 'bright' && e > 0.8 && (b === S.peak || s > 0.65 || i % 2 === 0));
      let name;
      if (i === 0 && d.hush) name = 'lean';
      else if (i === 0 && d.gasp) name = 'recoil';
      else if (i === 0 && d.sigh) name = 'sigh';
      else if (S.laugh && (cue === 'laugh' || (i === 0 && d.laugh))) name = 'laugh';
      else if (cue && QCUES[cue] && r() < (WEAK.has(cue) ? 0.3 : 0.7) * (MOODY.has(fam) ? 0.6 : 1)) name = pick((MOODY.has(fam) && !KEEP.has(cue)) || (fam === 'bright' && (cue === 'gasp' || cue === 'big' || cue === 'here')) ? set : QCUES[cue][hostile], big);
      else if (w && S.clauses[w.cl]?.q && w.top && !MOODY.has(fam) && r() < 0.5) name = pick(QCUES.ask[hostile], big);
      else name = pick(set, big);
      if (!footed && FOOTED.has(name)) name = HEADONLY[name];
      const hit = Math.max(0.15, t - T.gestureLeadSec);
      return { t: hit, s, side, name, rate, amp: clamp(0.6 + e * 0.45 + (s - 0.6) * 0.4, 0.55, 1.25), pre: 0.32 / rate, post: (0.6 + r() * 0.4) / rate + (name === 'hop' || name === 'stomp' ? 0 : 0.15) };
    });
    for (let i = 0; i < items.length; i++) {
      const a = items[i], n = items[i + 1];
      a.t0 = Math.max(i ? items[i - 1].t + 0.2 : -0.1, a.t - a.pre);
      a.t1 = Math.min(a.t + a.post, Math.max(a.t + 0.45, S.end + 0.25));
      if (n) a.t1 = Math.min(a.t1, Math.max(a.t + 0.3, n.t - n.pre + 0.25));
    }
    const bear = B.slice(0, 10);
    if (d.lean) { bear[0] += 0.1; bear[5] += 0.06; } if (d.back) { bear[0] -= 0.1; bear[5] -= 0.08; }
    if (d.proud) { bear[0] -= 0.08; bear[1] -= 0.06; bear[8] += 0.3; } if (d.shy) { bear[4] += 0.3; bear[1] += 0.08; bear[6] += 0.03; }
    if (d.hush) { bear[0] += 0.1; bear[6] += 0.04; } if (d.sigh || d.tears) { bear[1] += 0.08; bear[4] += 0.3; } if (d.bounce) { bear[7] = 1; bear[9] = 1; }
    if (d.icy) bear[7] = bear[9] = 0;
    return { S, L, items, e, fam, bear, tilt: r() < 0.5 ? 1 : -1, seed: r() * 50 };
  }

  // ------------------------------------------------------------ laying offsets over the pose
  // head, trunk and feet each take their own share.
  lay(v, o, head, trunk, feet, legs = feet) {
    for (const i of UPPER) v[i] += o[i] * head;
    v[C.tail] += o[C.tail] * Math.max(trunk, head * 0.6); v[C.tailUp] += o[C.tailUp] * Math.max(trunk, head * 0.6);
    for (const i of TRUNK) v[i] += o[i] * trunk;
    for (const i of MOVE) v[i] += o[i] * feet;
    // Rock about the hooves that stay down.
    v[C.hy] += Math.abs(o[C.pitch]) * 0.4 * Math.min(trunk, feet);
    if (legs > 0.01) for (let i = Q0; i < QSIZE; i++) v[i] += o[i] * legs;
  }

  stroke(o, it, t) {
    const u = (t - it.t) * it.rate, x = clamp(1 + (t - it.t) / it.pre);
    // A quick stroke that overshoots, then settles.
    const k = x < 1 ? x * x * (3 - 2 * x) : 1 + 0.2 * Math.exp(-u * 7) * sin(Math.min(Math.PI, u * 13));
    const out = 1 - ease((t - it.t1 + 0.3) / 0.4);
    QGEST[it.name](o, k * out * it.amp * T.quadTalkAmt, u, it.side);
    return out;
  }

  // ------------------------------------------------------------ per frame
  // D0: the stance. stand: on all fours and free to move them.
  apply(dt, v, a, D0, fresh) {
    const D = this.D, L = D.life, K = this.kind;
    const down = !!D0.down, lock = !!D0.lock || !!a.mount || D.c.chained;
    const still = 1 - clamp(D.moving * 1.5), free = clamp(v[C.gait]);
    const head = down ? 0.35 : 1 - D.moving * 0.3, trunk = down ? 0 : lock ? 0.35 : (D0.talk ?? 1) * (0.4 + 0.6 * still);
    const feet = lock || down ? 0 : still * free * (D0.talk ?? 1);
    const legs = feet * (this.kind.talk > 0.8 ? 1 : 0.6);
    const line = L.line && T.on.talk ? L.line : null;

    // ---- held feeling
    const fl = !down && FEEL[a.face], fw = fl ? (a.faceW ?? 1) * (line ? 0.4 : 1) * clamp(K.lively, 0.6, 1.2) : 0;
    for (let i = 0; i < 7; i++) { const g = fl ? fl[i] * fw : 0; this.feel[i] = fresh ? g : damp(this.feel[i], g, 4, dt); }
    const F = this.feel, fk = D0.free ? 1 : 0.5;
    v[C.npitch] += F[0] * fk; v[C.nod] += F[1] * fk; v[C.tilt] += F[2] * fk * (D.c.v % 2 ? 1 : -1);
    v[C.hz] += F[3] * feet; v[C.hy] -= F[4] * feet; v[C.tailUp] += F[5] * fk;

    // ---- speaking
    if (line && (line !== this.line || (this.plan && this.plan.S !== L.score && (line.t || 0) < 0.4))) {
      this.line = line; this.plan = this.make(line, L.score, !lock && !down && D.moving < 0.5 && free > 0.5);
      this.t = line.t || 0; this.bi = -1; this.cl = -1; this.fadeIn = this.w > 0.05 ? 0 : 1;
      if (this.plan.fam === 'shock') this.push.kick(-1.2, 2.5);
    }
    if (line) this.t = line.t || 0; else this.t += dt;
    const pl = this.plan, on = line && pl ? 1 : 0, e = pl ? Math.min(1.5, pl.e) : 0, ek = clamp(0.4 + e * 0.6, 0.4, 1.25) * T.quadTalkAmt;
    for (let i = 0; i < 10; i++) { const g = on ? pl.bear[i] * ek : 0; this.bear[i] = fresh ? g : damp(this.bear[i], g, on ? 6 : 2.5, dt); }
    const br = this.bear;
    if (pl && line && L.bi !== this.bi && L.bi >= 0 && pl.S.beats[L.bi]) {
      this.bi = L.bi; const s = pl.S.beats[L.bi][1] * e, sd = (this.bi % 2 ? 1 : -1) * pl.tilt;
      this.nod.kick(s * (pl.fam === 'grand' || pl.fam === 'shock' || pl.fam === 'bright' && this.bi % 2 ? -0.8 : 1), 3.4);
      this.push.kick(s * (br[0] < -0.05 ? -0.6 : 0.8), 2.6); this.sway.kick(sd * s, 2);
      if (br[7] > 0.05) this.bob.kick(s, 3.2);
      this.flick[this.bi % 2].kick(0.5 * s, 4); if (s > 0.9) this.flick[1 - (this.bi % 2)].kick(0.35 * s, 4);
      this.turnG = sd * 0.1 * s;
    }
    if (pl && line) { const cl = clauseAt(pl.S, this.t); if (cl && cl.i !== this.cl) { this.cl = cl.i; this.tiltG = (cl.i % 2 ? -1 : 1) * pl.tilt; } }
    this.nod.step(0, 3.4, 0.42, dt); this.push.step(0, 2.6, 0.5, dt); this.sway.step(0, 2, 0.55, dt); this.bob.step(0, 3.2, 0.45, dt);
    for (const f of this.flick) f.step(0, 4, 0.35, dt);
    this.tiltS = damp(this.tiltS, on ? this.tiltG : 0, 5, dt); this.turnS = damp(this.turnS, on ? this.turnG : 0, 6, dt);

    const n = clamp(this.nod.x, -1.5, 1.5), p = clamp(this.push.x, -1.5, 1.5), sw = clamp(this.sway.x, -1.5, 1.5), bb = clamp(this.bob.x, -1, 1.5);
    const w = L.talk, t = L.t, A = T.quadTalkAmt;
    v[C.npitch] += (br[0] + p * 0.06 * A) * head; v[C.nod] += (br[1] + n * T.quadTalkNodRad * A) * head;
    v[C.earBack] += br[3] * this.earK; v[C.earDown] += br[4] * this.earK;
    v[C.earL] += clamp(this.flick[0].x, -0.6, 0.8) * 0.55; v[C.earR] += clamp(this.flick[1].x, -0.6, 0.8) * 0.55;
    v[C.tilt] += (this.tiltS * br[2] + sw * 0.06) * head; v[C.turn] += this.turnS * head;
    v[C.twist] += sw * 0.06 * trunk; v[C.roll] += this.tiltS * 0.02 * trunk * w; v[C.pitch] += p * 0.02 * trunk;
    v[C.hz] += (br[5] + p * 0.02) * feet; v[C.hx] += (sw * 0.025 + this.tiltS * 0.02 * w) * feet;
    v[C.hy] -= (br[6] + Math.abs(bb) * br[7] * 0.06) * feet;
    v[C.tailUp] += br[8] * (down ? 0 : 1);
    const wag = Math.max(br[9], F[6] * fk, K.wag ? 0.6 : 0) * (down ? 0 : 1);
    this.wagPh += dt * (K.wag ? 15 : 6 + wag * 5);
    if (wag > 0.01) v[C.tail] += sin(this.wagPh) * 0.35 * wag;

    if (pl && w > 0.01) {
      const S = pl.S, sd = pl.seed;
      v[C.turn] += (nz(t * 0.9, sd) * 0.08 * e + L.mug.ax * 0.5) * w * head; v[C.nod] += (nz(t * 1.5, sd + 2) * 0.04 - L.mug.ay * 0.6) * w * head;
      const cl = clauseAt(S, this.t);
      if (cl?.q) { const q = smooth((this.t - cl.end + 0.5) / 0.4) * (1 - smooth((this.t - cl.end - 0.2) / 0.5)) * w; v[C.nod] -= q * 0.08 * head; v[C.tilt] += q * 0.14 * pl.tilt * head; v[C.earBack] -= q * 0.15; }
      if (S.laugh) { const l = Math.abs(sin(this.t * 11)) * w; v[C.hy] -= l * 0.03 * feet; v[C.nod] += (l * 0.08 - 0.08) * head; v[C.bend] += l * 0.04 * trunk; }
      if (S.dir.tears || (pl.L.mood === 'grieving')) v[C.hy] += Math.max(0, sin(this.t * 9)) * 0.02 * w * feet;
      if (pl.fam === 'fear' && e > 0.9) v[C.hx] += sin(t * 37) * 0.006 * w * feet;
    }

    // gestures
    const o = this.o; o.fill(0); let any = 0;
    if (pl && line) for (const it of pl.items) if (this.t >= it.t0 && this.t < it.t1 + 0.1) { this.stroke(o, it, this.t); any = 1; }
    if (any) {
      this.fadeIn = Math.min(1, (this.fadeIn ?? 1) + dt / 0.25);
      if (this.fadeIn < 1) for (let i = 0; i < QSIZE; i++) this.cur[i] = lerp(this.cur[i], o[i], this.fadeIn); else this.cur.set(o);
      this.w = 1;
    } else this.w = fresh ? 0 : Math.max(0, this.w - dt / 0.3);
    if (this.w > 0) { const k = ease(this.w); this.lay(v, this.cur, k * head, k * trunk, k * feet, k * legs); }

    this.listen(dt, v, head, trunk, feet, legs);
    this.idle(dt, v, D0, feet, fresh);
  }

  listen(dt, v, head, trunk, feet, legs) {
    const D = this.D, L = D.life, H = L.hearing ? L.heardLine : null;
    if (!H && L.listen < 0.01 && !this.re) return;
    if (H && H !== this.heard) {
      this.heard = H; const fam = (this.hfam = moodOf(H.mood).f);
      this.rr = rng(hash(String(H.id || '') + (H.text || '')) + Math.floor(D.c.seed * 77));
      this.res = HEAR_MOOD[H.mood] || HEAR[fam] || HEAR.calm; this.reCool = Math.min(this.reCool, 0.2); this.reN = 0;
    }
    const w = L.listen * T.listenAmt * (1 - L.talk) * clamp(this.kind.lively, 0.6, 1.3), B = HEAR_BEAR[this.hfam];
    for (let i = 0; i < 5; i++) this.lb[i] = damp(this.lb[i], (B ? B[i] : i === 1 ? -0.15 : i === 0 ? 0.03 : 0) * w, 3, dt);
    const b = this.lb;
    v[C.npitch] += b[0] * head; v[C.earBack] += b[1]; v[C.earDown] += b[2] * this.earK; v[C.hz] += b[3] * feet; v[C.hy] -= b[4] * feet;
    v[C.tilt] += 0.08 * w * head * ((L.heardN || 0) % 2 ? 1 : -1);
    this.reCool -= dt;
    if (H && L.heardHit && !this.re && this.reCool <= 0 && this.reN < 3) {
      const big = L.heardHit === L.heardScore.peak;
      if (this.rr() < (big || !this.reN ? 0.9 : 0.5) * (L.addressed ? 1 : 0.6)) {
        this.re = this.reN === 0 || this.rr() < 0.6 || HOSTILE.has(this.hfam) ? this.rr.pick(this.res) : 'nod';
        this.reT = 0; this.reA = clamp(0.8 + L.react * 0.6, 0.8, 1.4) * (L.addressed ? 1 : 0.7) * clamp(this.kind.lively, 0.6, 1.3); this.reS = this.rr() < 0.5 ? 1 : -1; this.reN++;
        if (HEAR_FACE[this.re]) L.heardFace = HEAR_FACE[this.re];
      } else this.reCool = 0.4;
    }
    if (!this.re) return;
    const [dur, g, fast] = REACT[this.re]; this.reT += dt; const u = this.reT / dur;
    if (u >= 1) { this.re = null; this.reCool = 0.5 + (this.rr ? this.rr() : 0.5); return; }
    const a = this.reA * T.listenAmt * (1 - L.talk * 0.8) * 0.8;
    const k = (fast ? (u < 0.15 ? ease(u / 0.15) : 1 - ease((u - 0.15) / 0.85)) : ease(u / 0.25) * (1 - ease((u - 0.6) / 0.4))) * a;
    const o = this.o2; o.fill(0);
    const name = legs < 0.5 && FOOTED.has(g) ? HEADONLY[g] : g;
    QGEST[name](o, k, this.reT - (fast ? 0.12 : 0.25), this.reS);
    if (this.re === 'melt') { o[C.earDown] += 0.3 * k; o[C.tail] += sin(this.reT * 8) * 0.3 * k; }
    this.lay(v, o, head, trunk, feet, legs);
  }

  // ------------------------------------------------------------ standing about
  idle(dt, v, D0, feet, fresh) {
    const D = this.D, L = D.life, a = D.a, o = this.o2;
    // Ears swivel toward whatever has the attention, and now and then one turns aside.
    this.earT -= dt;
    if (this.earT <= 0) {
      this.earT = 1.5 + L.rand() * 4; const i = L.rand() < 0.5 ? 0 : 1;
      this.swingG[i] = this.swingG[i] ? 0 : 0.3 + L.rand() * 0.4; this.swingG[1 - i] = 0;
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, lead = clamp(-(L.goalYaw - L.lookYaw) * s * 1.5, -0.5, 0.8);
      const g = D0.down ? 0 : (L.talk > 0.3 || L.listen > 0.3 ? 0 : this.swingG[i]) + lead;
      this.swing[i] = fresh ? g : damp(this.swing[i], g, 9, dt); this.F.earSwing[i] = this.swing[i];
    }
    const ok = T.on.fidget && D0.free && feet > 0.9 && !a.line && !a.move && !(L.hearing && L.addressed) && L.lod === 0 && !a.f?.kind;
    if (!this.fid) {
      if (!ok) { this.fidT = 0; return; }
      this.fidT += dt;
      if (this.fidT < this.next) return;
      this.fid = this.force || L.rand.pick(this.fidgets.filter(n => n !== this.lastFid)); this.lastFid = this.fid;
      this.fu = 0; this.fidW = 1; this.fidT = 0; this.fs = L.rand() < 0.5 ? 1 : -1; this.next = L.rand.range(...T.fidgetAfterSec) / clamp(this.kind.lively, 0.7, 1.4);
    }
    const [dur, fn] = FIDGETS[this.fid];
    this.fu += dt; if (!ok) this.fidW = Math.max(0, this.fidW - dt * 5);
    if (this.fu >= dur || this.fidW <= 0) { this.fid = null; return; }
    const k = ease(this.fu / Math.min(0.5, dur * 0.25)) * (1 - ease((this.fu - dur + Math.min(0.6, dur * 0.3)) / Math.min(0.6, dur * 0.3))) * this.fidW;
    o.fill(0); fn(o, k, this.fu, this.fs);
    this.lay(v, o, 1, 1, 1, 1);
    if (this.fid === 'gaze' || this.fid === 'sniff' || this.fid === 'swish') v[C.look] *= 1 - k * 0.8;
  }
}
export const QFIDGETS = Object.keys(FIDGETS);
