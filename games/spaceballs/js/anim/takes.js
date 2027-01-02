// Performed motion: which captured or generated takes carry each loop and action, and how much of the authored
// pose stays on top. Takes are built by tests/spaceballs/anim/more.py. Without them the authored motion plays alone.
import { LIB, ARM, LEG, NAMES, newPose, copy, sample, blend, mirror, vadd, vsub, vlen, vscale, vmix, vdot, qrot, qinv, qfromto, qslerp, towardBone } from './rig.js';
import { about, add, graft, NECK } from './blend.js';
import { S, sat, win, ramp, K } from './puppet.js';
import { O, salute, toMouth, coverGroin } from './poses.js';
import { holdOf } from './holds.js';
import { aimGun } from './carry.js';
import { A } from './tune.js';

const T1 = newPose(), T2 = newPose();
const mask = f => Float32Array.from(NAMES, f);
const BODY = mask(b => (/^(clav|ua|fa|hand|fing)/.test(b) ? 0.8 : 1));
const pick = (l, n) => (Array.isArray(l) ? l[((Math.floor(n) % l.length) + l.length) % l.length] : l);

// Bodies whose proportions or nature the takes do not suit keep their authored motion.
export const performs = (style, def) => !!(LIB.clips.seatA && !style.blob && !style.vaude && !style.stiff && !style.roar && style.takes !== false && def.J[1] > 0.45);

// ------------------------------------------------------------------ conversation
// Further takes for each manner of speaking and listening.
const SAY = { say: ['say', 'say3', 'say5'], say2: ['say2', 'say4', 'say3'], sayCalm: ['sayCalm', 'sayCalm2', 'say3'], sayAngry: ['sayAngry', 'sayAngry2'], sayExcited: ['sayExcited', 'sayExcited2', 'say5'],
  sayProud: ['sayProud', 'sayProud2'], sayCool: ['sayCool', 'sayProud2'], sayNervous: ['sayNervous', 'say4'], saySad: ['saySad'] };
const BY_FAMILY = { pomp: ['sayShow', 'sayProud'], command: ['sayProud2', 'sayAngry2', 'sayShow'], triumph: ['sayExcited2', 'sayShow'], joke: ['say5', 'say2', 'sayExcited'], outrage: ['sayAngry2', 'sayAngry'],
  awe: ['sayCalm2', 'say3'], curious: ['say4', 'say'], resolve: ['sayProud', 'say5'], think: ['sayCalm2', 'sayCalm'], surprise: ['sayExcited', 'say5'] };
const HEAR = { listen: ['listen', 'hear2'], seethe: ['hearCross', 'seethe'], fret: ['hearNervy', 'fret'] };
const SEAT_SAY = { say: 'seatSay', say2: 'seatSay2', sayCalm: 'seatSay2', sayAngry: 'seatArgue', sayExcited: 'seatGlad' };

export function sayClip(an, M, n) {
  const g = M?.say || 'say', l = BY_FAMILY[M?.b.g] || SAY[g] || [g];
  if (an.def.female && (M?.emo === 'panic' || M?.emo === 'whine')) return an.clip('sayStressF');
  return an.clip(pick(l, n + an.seed * 7)) || an.clip(g) || an.clip('say');
}
export const hearClip = (an, M) => { const g = M?.hear || 'listen'; return an.clip(pick(HEAR[g] || g, an.seed * 5)) || an.clip(g) || an.clip('listen'); };

// How much of each authored gesture survives over a take. The broad comic ones keep more.
const GEST = { calm: 0.3, dry: 0.3, wry: 0.45, joke: 0.4, warm: 0.45, joy: 0.55, triumph: 0.7, smug: 0.45, sly: 0.6, pomp: 0.85, menace: 0.85, command: 0.8, resolve: 0.55, annoy: 0.5, anger: 0.5,
  outrage: 0.6, disgust: 0.65, whine: 0.5, panic: 0.6, fear: 0.6, nervous: 0.5, plead: 0.6, surprise: 0.55, confuse: 0.6, awe: 0.4, curious: 0.4, think: 0.8, relief: 0.6, sad: 0.4, weary: 0.5, pain: 0.7, flirt: 0.6, solemn: 0.4, manic: 0.6 };
export const gestK = fam => (GEST[fam] ?? 0.5) * A.gestOverK;

// ------------------------------------------------------------------ sitting
const SEATS = ['seatA', 'seatB', 'seatC', 'seatD', 'seatC', 'seatA'];
const SEAT_OF = { starr: ['seatB', 'seatC'], skroob: ['seatC', 'seatB'], vespa: ['seatA', 'seatD', 'seatC'], sandurz: ['seatA', 'seatD'], helmet: ['seatA', 'seatC'], roland: ['seatC', 'seatA'],
  barf: ['seatC', 'seatB'], officer: ['seatA', 'seatD'], trooper: ['seatA', 'seatC', 'seatD'], anchor: ['seatA'], valium: ['seatC'] };
const TABLES = new Set(['diner']);
export function seatClip(an, g) {
  const set = (g?.setId || '').split(':')[0];
  if (TABLES.has(set)) return an.clip(pick(['seatTable', 'seatTable2'], an.seed * 9));
  // legs stay side by side under a long skirt
  if (an.p.shape.skirt) return an.clip(pick(['seatA', 'seatD'], an.seed * 13));
  return an.clip(pick(SEAT_OF[an.styleName] || SEATS, an.seed * 13));
}
// Seated listeners take on the seat of their mood.
export const seatMood = M => (M?.b.g === 'think' ? 'seatThink' : M?.b.g === 'nervous' || M?.b.g === 'fear' ? 'seatNervy' : null);

const ID = [0, 0, 0, 1];
// Where a seated take holds the body on this skeleton, on average.
export function seatOf(an, clip) {
  const m = (an.seats ||= new Map()); if (m.has(clip)) return m.get(clip);
  const k = an.k2; k.bind(copy(T2, about(clip).mean));
  const v = { h: about(clip).mean.h, low: Math.min(k.wp[20][1], k.wp[24][1]), up: vsub(k.wp[5], k.wp[0]), rest: vsub(k.rest[5], k.rest[0]) }; m.set(clip, v); return v;
}
// The turn that brings a trunk leaning along `up` toward upright, leaving `keep` of its lean.
const righting = (up, keep, to = [0, 0], z0 = 0) => { const l = vlen(up) || 1, x = up[0] / l * keep + to[0], z = z0 + (up[2] / l - z0) * keep + to[1]; return qfromto(vscale(up, 1 / l), [x, Math.sqrt(Math.max(0.1, 1 - x * x - z * z)), z]); };

// Set a seated take on a 0.45 m seat over the mark, feet on the floor.
// o.lean: share of the take's own lean that stays. o.back: lean added. o.square: the back straightens for work with the hands. o.z, o.fz, o.wide as in poses.seated.
export function sitOn(p, c, o = {}) {
  const k = p.k, sc = p.scale, tall = k.leg * sc, w = p.w, skirt = p.shape.skirt;
  const y = (0.45 + 0.11 * Math.min(1.3, tall / 0.9)) / sc, S_ = c.seated, mean = S_.h;
  const feet = ['L', 'R'].map(s => k.wp[LEG[s] + 2].slice());
  const d = [-mean[0] * k.leg, y - mean[1] * k.leg, (-0.02 + (o.z || 0)) / sc - mean[2] * k.leg - k.J[2]];
  k.moveHip(vscale(d, w));
  // the pelvis sits more squarely than performers hold it, so that what hangs from it and rests on it stays put
  const held = [1, 18, 22].map(i => k.wq[i].slice());
  k.setWorld(0, qslerp(k.wq[0], ID, (o.square ? 1 : skirt ? 0.8 : A.seatLevelK) * w));
  [1, 18, 22].forEach((i, j) => k.setWorld(i, held[j]));
  // cameras and furniture expect the head over the seat: most of the take's steady lean goes, its motion stays
  const z0 = S_.rest[2] / vlen(S_.rest) - 0.03;
  if (o.square) for (let i = 1; i < 6; i++) towardBone(p.P, i, ID, o.square * w);
  else {
    k.turnWorld(1, qslerp(ID, righting(S_.up, o.lean ?? A.seatLeanK, [0, -(o.back || 0)], z0), w));
    const up = vsub(k.wp[5], k.wp[0]), l = vlen(up) || 1, off = Math.hypot(up[0], up[2] - z0 * l) / l, most = A.seatLean + (o.back || 0);
    if (off > most * 0.5) k.turnWorld(1, qslerp(ID, righting(up, (most * 0.5 + most * 0.5 * Math.tanh((off - most * 0.5) / (most * 0.5))) / off, [0, 0], z0), w));
  }
  k.fk();
  if (skirt) { // legs side by side under a long skirt
    const Y = y * sc, thigh = k.len[19] * sc, shin = (k.len[20] + p.ankle) * sc, fz = thigh * 0.95 + (o.fz || 0), lift = Math.max(0, Y - 0.03 - shin);
    const wx = Math.max(0.11, p.hipW * sc * 1.15) + (o.wide || 0);
    p.foot('L', wx, lift, fz + 0.03, { real: true, k: [0.15, 0.6, 1], y: 0.15 }); p.foot('R', wx, lift, fz - 0.02, { real: true, k: [0.15, 0.6, 1], y: 0.15 });
    p.plant = 1; return;
  }
  // the lowest foot of the take rests on the floor; short legs dangle
  const drop = Math.max(p.ankle - (S_.low + d[1]), -A.seatDropM / sc, (y - 0.06 / sc) - (k.len[20] + S_.low + d[1])), reach = k.legL;
  ['L', 'R'].forEach((s, i) => {
    const L = p.legs[s], a = LEG[s], f = vadd(feet[i], d);
    f[1] += drop; f[2] += (o.fz || 0) / sc;
    if (o.wide) f[0] += (s === 'L' ? 1 : -1) * o.wide / sc;
    // never ask more than the leg has
    const v = vsub(f, k.wp[a]), l = vlen(v); if (l > reach * 0.98) { const q = vadd(k.wp[a], v, reach * 0.98 / l); f[0] = q[0]; f[1] = q[1]; f[2] = q[2]; }
    L.at = vmix(feet[i], f, w);
  });
  p.plant = 1; p.soft = true;
}

// Hands that hang in a standing take come to rest on the thighs of a seated body.
export function restHands(p, w = 1, talk = 1) {
  if (w <= 0.01) return;
  p.then(p => {
    const k = p.k;
    for (const s of ['L', 'R']) {
      const a = ARM[s], l = LEG[s], hip = k.wp[l], knee = k.wp[l + 1], g = s === 'L' ? 1 : -1;
      // gestures from a seat stay within the space in front of the body
      const c0 = k.wp[0], h0 = k.wp[a + 3], wide = (h0[0] - c0[0]) * g, room = p.sh + A.seatReachM * p.ua;
      if (wide > room && p.arms[s].w < 0.5) { const over = wide - room, cut = over - 0.08 * p.ua * Math.tanh(over / (0.08 * p.ua)); k.shift(a + 1, [h0[0] - g * cut * w, h0[1] - cut * 0.3 * w, h0[2] + cut * 0.5 * w], [g * 0.6, -1, -0.3]); }
      // a hand lying low in the lap lies on its own thigh
      const h1 = k.wp[a + 3], free = 1 - sat(p.arms[s].w * 2);
      if (free > 0 && h1[2] > hip[2]) {
        const u = sat((h1[2] - hip[2]) / (knee[2] - hip[2] || 1)), mx = (hip[0] + (knee[0] - hip[0]) * u - c0[0]) * g, my = hip[1] + (knee[1] - hip[1]) * u;
        const inward = mx - 0.03 * p.u - (h1[0] - c0[0]) * g, low = sat(1 - (h1[1] - my - p.shape.thigh) / (0.12 * p.u));
        if (inward > 0 && low > 0) k.shift(a + 1, [h1[0] + g * inward * low * free * w, h1[1], h1[2]], [g * 0.6, -0.5, -0.6]);
      }
      const hand = k.wp[a + 3];
      const ax = vsub(knee, hip), len = vlen(ax) || 1, u = vscale(ax, 1 / len);
      const t = Math.min(1.05, Math.max(0.15, vdot(vsub(hand, hip), u) / len));
      const on = vadd(hip, u, t * len), r = p.shape.thigh + 0.03 * p.ua;
      const dx = hand[0] - on[0], dy = hand[1] - on[1], near = sat(1 - (Math.abs(dx) - r) / (r * 1.5));
      if (near <= 0 || dy > r) continue;
      const lift = (r - dy) * near * w * Math.max(talk, free * 0.8);
      k.shift(a + 1, [hand[0], hand[1] + Math.min(lift, 0.3 * p.u), hand[2] + Math.min(lift, 0.3 * p.u) * 0.3], [s === 'L' ? 0.6 : -0.6, -0.5, -0.6]);
    }
  });
}

// Hands of a take stay outside a head, or a helmet, broader than the performer's.
export function clearHead(p) {
  const H = p.shape.head;
  if (H.x < 0.11 && H.f < 0.14) return;
  p.then(p => {
    const k = p.k, c = k.point(5, H.c), iq = qinv(k.wq[5]);
    for (const s of ['L', 'R']) {
      const a = ARM[s], d = qrot(iq, vsub(p.gripAt(s), c)), pad = 0.03;
      const e = [d[0] / (H.x + pad), d[1] / (H.t + pad), d[2] / ((d[2] > 0 ? H.f : H.b) + pad)], l = vlen(e);
      if (l < 1 && l > 1e-3) k.shift(a + 1, vadd(k.wp[a + 3], qrot(k.wq[5], vscale(d, 1 / l - 1))), [s === 'L' ? 1 : -1, -1, 0]);
    }
  });
}
// Nothing of a body on the floor sinks into it, and a body lying down rests on it.
export function onFloor(p, rest = 0) {
  p.then(p => {
    const k = p.k, u = p.u, deep = p.deep;
    const low = Math.min(k.wp[0][1] - 0.11 * deep * u, k.wp[3][1] - 0.11 * deep * u, k.wp[5][1] - 0.1 * u);
    const d = low < 0 ? -low : -low * rest;
    if (Math.abs(d) > 1e-3) k.moveHip([0, d, 0]);
    for (const s of ['L', 'R']) for (const [a, r] of [[ARM[s] + 1, 0.04], [LEG[s], 0.07]]) {
      const e = k.wp[a + 2], m = k.wp[a + 1], up = Math.max(r * u - e[1], (r * u - m[1]) * 1.5);
      if (up > 0) k.shift(a, [e[0], e[1] + up, e[2]], [0, 1, 0]);
    }
  });
}
// Feet of a take do not sink below the floor.
export function aboveFloor(p) {
  for (const s of ['L', 'R']) { const L = p.legs[s], min = p.ankle * 0.8; if (L.at[1] < min) { L.at = [L.at[0], min, L.at[2]]; p.plant = 1; } }
}

// ------------------------------------------------------------------ loops
// c: take(s). keep: share of the authored pose left on top. f: what is laid over instead. walk: the take's upper
// body carries on while moving. hands: the authored hands hold on in full. back: the body stands this far behind the mark. floor: ends on the floor, where long skirts keep the authored poses they were cut for.
const FEAR = { wide: 1, sad: 0.7, jaw: 0.3 }, JOY = { smile: 1, grin: 0.6, brow: 0.4 };
const br = (t, r = 1.6) => S(t * r);
export const LOOP_TAKES = {
  sit: { seat: 1, f(p, c) { sitOn(p, c); const w = p.w; p.w = w * (1 - 0.85 * (c.talkW || 0)); if (p.w > 0.01) c.style.sit?.(p, c); p.w = w; } },
  lounge: { c: 'seatEasy', seat: 1, f(p, c) { sitOn(p, c, { z: 0.05, fz: p.shape.skirt ? 0.15 : 0, lean: 0.6, back: 0.14 }); p.head(0.1); } },
  drive: { c: 'wheel', seat: 1, keep: 1, f(p, c) { sitOn(p, c, { fz: 0.12, square: 0.75 }); } },
  organ: { c: 'keys', seat: 1, keep: 1, f(p, c) { sitOn(p, c, { square: 0.7 }); } },
  type: { c: 'typing', seat: 1, keep: 1, when: c => !c.stand, f(p, c) { sitOn(p, c, { square: 0.75 }); } },
  eat: { c: 'seatTable', seat: 1, keep: 1, f(p, c) { sitOn(p, c, { square: 0.7 }); } },
  tied: { c: 'seatA', seat: 1, keep: 1, f(p, c) { sitOn(p, c, { square: 0.7, wide: -0.03 }); } },
  attention: { c: 'ready', keep: 0.6 },
  faint: { c: 'out', floor: 1, f(p, c) { p.free(); onFloor(p, 1); p.lean(br(c.t, 1.2) * 0.012); p.feel({ blink: 1, aa: 0.4 }); p.nolook(); } },
  lie: { c: 'prone', floor: 1, when: c => !c.style.supine, f(p, c) { p.free(); onFloor(p, 1); p.head(-0.25); p.lean(br(c.t, 1.2) * 0.012); p.feel({ blink: 1, aa: 0.3 }); p.nolook(); } },
  sleep: { c: 'asleep', floor: 1, f(p, c) { const b = br(c.t, 1.3); p.free(); onFloor(p, 1); p.lean(b * 0.03);
    p.hand('L', 0.05, -0.3 + b * 0.005, 0.17, { ...O.self, g: 'relax', e: [1, -0.3, -0.3], w: 0.9 }); p.hand('R', 0.08, -0.25, 0.19, { ...O.self, g: 'relax', e: [1, -0.3, -0.3], w: 0.9 });
    p.feel({ blink: 1, aa: 0.15 + 0.15 * b }); p.nolook(); } },
  aim: { c: 'aimLong', when: c => holdOf(c.held)?.kind === 'rifle', f(p, c) { aimGun(p, c, 1); p.feel({ frown: 0.5, squint: 0.4 }); } },
  cover: { c: 'modest', keep: 0.5, hands: 1 },
  cower: { c: ['cringe', 'cringe2'], keep: 0.25, back: 0.1, f(p) { p.feel(FEAR); p.set('ears', -1); } },
  push: { c: 'heave', keep: 0.7, hands: 1, back: 0.08, walk: 1 },
  look: { c: 'ticLook', keep: 0.6, hands: 1, walk: 1, ping: 1 },
  crossed: { c: 'folded', keep: 0.5, hands: 1, walk: 1 },
  behind: { c: 'atEase', keep: 0.6, hands: 1, walk: 1 },
  hips: { c: 'akimbo', keep: 0.5, hands: 1, walk: 1 },
  pockets: { c: 'inPockets', keep: 0.6, hands: 1, walk: 1 },
  handsUp: { c: 'yield', keep: 0.4, walk: 1, f(p) { p.feel({ wide: 0.7, sad: 0.5 }); } },
  panic: { c: ['frenzy', 'frenzy2'], keep: 0.45, walk: 1, f(p) { p.feel({ wide: 1, sad: 0.6, jaw: 0.6 }); } },
  clap: { c: 'applause', walk: 1, f(p) { p.feel({ smile: 0.8 }); meet(p); } },
  stagger: { c: 'reel', keep: 0.5, walk: 1, f(p) { p.feel({ blink: 0.45, sad: 0.4, aa: 0.3 }); p.nolook(0.3); } },
  cheer: { c: 'hurrah', f(p) { p.feel({ ...JOY, jaw: 0.4 }); p.set('wag', 1); } },
  dance: { c: c => ['dance', 'dance2', 'dance3'][Math.floor(c.seed * 3) % 3], f(p) { p.feel(JOY); p.set('wag', 1); } },
  crouch: { c: 'hunker' },
  laughLoop: { c: 'guffaw', walk: 1, keep: 0.25, f(p, c) { p.feel({ smile: 1, grin: 0.6, jaw: 0.35 + S(c.t * 16) * 0.2, squint: 0.8 }); } },
  fret: { c: 'nervy', keep: 0.6, walk: 1 },
  seethe: { c: 'angry', keep: 0.6, walk: 1 },
  think: { c: 'think', keep: 0.8, hands: 1, walk: 1 },
  mourn: { c: 'mourn', keep: 0.7, walk: 1 },
  work: { c: 'toil', keep: 0.7, hands: 1, when: c => c.held !== 'cane', walk: 1 },
};

// Palms of a clap meet however broad the body.
function meet(p) {
  p.then(p => {
    const k = p.k, a = k.wp[9], b = k.wp[15], d = vsub(a, b), l = vlen(d), want = 0.07 * p.ua;
    if (l < 1e-4) return;
    const gap = l - want, pull = gap < 0 ? gap : gap * 0.6 * sat(1 - gap / (0.25 * p.ua));
    const m = vscale(d, -pull / l / 2);
    k.shift(7, vadd(a, m), [1, -1, 0]); k.shift(13, vadd(b, m, -1), [-1, -1, 0]);
  });
}

export function loopTake(an, name, c) {
  const E = LOOP_TAKES[name]; if (!E || (E.floor && c.p.shape.skirt) || (E.when && !E.when(c))) return null;
  const n = typeof E.c === 'function' ? E.c(c) : pick(E.c, c.seed * 11);
  const clip = name === 'sit' ? an.seat : an.clip(n);
  return clip ? { E, clip } : null;
}
export function loopTime(E, clip, t) {
  if (!E.ping) return t;
  const u = (t / clip.d) % 2; return (u < 1 ? u : 2 - u) * clip.d * 0.999;
}

// Hands an authored layer placed go all the way, however little of the rest of it is kept.
function firm(p, w, keep) { for (const s of ['L', 'R']) { const a = p.arms[s]; if (a.w > 0) a.w = Math.min(w, a.w / keep); } }
// The authored pose of a loop over its take.
export function overLoop(p, c, L, E, bw) {
  c.over = true;
  if (!E.seat && !L.low && c.mv < 0.5) aboveFloor(p);
  if (E.back) p.move(0, 0, -E.back * (1 - c.mv));
  if (E.f) { p.w = bw; E.f(p, c); }
  if (E.keep && L.f) { p.w = bw * E.keep; L.f(p, c); if (E.hands) firm(p, bw, E.keep); }
  c.over = false; p.w = bw;
}

// Speaking from a seat: the speaker's trunk and arms over the seated legs.
export function seatTalk(an, P, gc, t, w, M, n) {
  const own = n % 3 === 2 && SEAT_SAY[M?.say || 'say'] ? an.clip(SEAT_SAY[M.say || 'say']) : null;
  const src = own || gc;
  sample(src, t, T1);
  graft(P, T1, w, { keep: own ? 0.6 : 0.85, mean: about(src).mean, arms: 0.9, chest: true });
}

// ------------------------------------------------------------------ actions
// c: take(s). s: takes when seated. mode: 'over' replaces, 'add' adds the motion. keep: authored share left.
// m: mask. k: strength. hands: as for loops. f: laid over. alt: mirrored every other time. legs: how far legs straighten under a skirt.
// settle: the authored action plays and then gives way to the take.
const PAIN = { frown: 0.8, sad: 0.6, squint: 0.8, grin: 0.6 }, ANGER = { frown: 1, sneer: 0.5, grin: 0.5 };
const free = c => !c.held && !c.heldL;
export const ACT_TAKES = {
  nod: { c: 'nodA', mode: 'add', m: NECK, k: 1.3, f(p) { p.feel({ brow: 0.3, smile: 0.2 }); } },
  shake: { c: 'shakeA', mode: 'add', m: NECK, k: 1.2, f(p) { p.feel({ frown: 0.3, blink: 0.3 }); p.nolook(0.3); } },
  shrug: { c: 'shrugA', s: 'shrugS', mode: 'add', m: BODY, k: 1.3, keep: 0.5, f(p, u) { p.feel({ brow: 0.9, sad: 0.3, pout: 0.2 }, win(u, 0.1, 0.3, 0.7, 1)); } },
  wave: { c: 'waveA', f(p) { p.feel({ smile: 0.8, brow: 0.4 }); p.set('wag', 1); } },
  scratch: { c: ['scratchA', 'scratchB'], s: 'scratchS', when: c => !c.style.dog, f(p, u, c) {
    p.feel({ frown: 0.3, smirk: 0.3 });
    const r = Math.max(p.def.meta?.faceK || 1, p.shape.head.x / (0.1 * p.hs));
    // over a helmet the hand finds its outside
    if (r > 1.15) p.hand('R', 0.08 * r, 0.1 * r + S(c.s * 30) * 0.012, -0.06 * r, { at: 'head', f: [-0.7, 0.7, 0], n: [-0.7, -0.7, 0], g: 'claw', e: [1, 0, 0.4], w: win(u, 0.1, c.h, 0.75, 0.95) });
    else clearHead(p);
  } },
  wipe: { c: 'wipeA', keep: 0.8, hands: 1 },
  yawn: { c: 'yawnA', keep: 0.5, f(p, u) { p.feel({ jaw: 1, aa: 0.6, squint: 1, sad: 0.4 }, win(u, 0.05, 0.35, 0.65, 0.95)); p.nolook(); } },
  laugh: { c: ['laughA', 'laughB'], mode: 'add', m: BODY, k: 1.3, keep: 0.6, f(p, u, c) { p.feel({ smile: 1, grin: 0.7, jaw: 0.4 + S(c.s * 18) * 0.25, squint: 0.9 }); } },
  cheerOnce: { c: ['cheerA', 'cheerC', 'cheerB'], when: free, f(p, u) { p.feel({ ...JOY, jaw: 0.5 }, ramp(u, 0, 0.2)); p.set('wag', 1); } },
  saluteOnce: { c: 'saluteA', f(p, u, c) { const k = K(u, [0, 0, c.h * 0.6, 0, c.h, 1, 0.7, 1, 0.9, 0]); if (k > 0.01) salute(p, 0.7 * k); } },
  point: { c: 'pointA', when: c => c.held !== 'remote' && c.held !== 'cane', f(p, u, c) { const k = ramp(u, c.h * 0.4, c.h); p.grip('R', 'point'); p.nudge('R', [0, 0, 0.06 * p.ua], k); p.feel({ brow: 0.5 }); } },
  press: { c: 'pressA', when: c => !['glove', 'keycard', 'remote'].includes(c.held), keep: 0.85, hands: 1 },
  gasp: { c: ['gaspA', 'gaspB'], keep: 0.5, f(p, u, c) { toMouth(p, 'R', 0.7 * ramp(u, 0, c.h * 1.5), 0.07); p.feel({ wide: 1, brow: 0.8, oo: 0.6, jaw: 0.4 }); } },
  facepalm: { c: 'palmA', keep: 0.6, hands: 1 },
  hit: { c: ['hitA', 'hitB', 'hitC'], mode: 'add', m: BODY, k: 1.5, keep: 0.65, f(p, u, c) { p.feel(PAIN, K(u, [0, 0.3, c.h, 1, 'o', 1, 0])); } },
  bump: { c: 'bumpA', mode: 'add', m: BODY, k: 1.2, keep: 0.65, f(p, u, c) { p.feel({ wide: 0.8, oo: 0.6, frown: 0.3 }, K(u, [0, 0.2, c.h, 1, 'o', 1, 0])); } },
  recoil: { c: 'recoilA', mode: 'add', m: BODY, k: 1.1, keep: 0.7, f(p, u, c) { p.feel({ wide: 0.8, frown: 0.5, grin: 0.5 }, K(u, [0, 0, c.h, 1, 'o', 0.5, 0.8, 1, 0])); } },
  startle: { c: 'startleA', mode: 'add', m: BODY, k: 1.2, keep: 0.75, f(p, u, c) { p.feel({ wide: 1, brow: 0.8, jaw: 0.6 }, K(u, [0, 0, c.h, 1, 'o', 0.6, 0.8, 1, 0])); p.set('ears', 1); } },
  bow: { c: 'bowA', f(p, u, c) { p.nolook(1 - win(u, 0, c.h, 0.65, 1)); } },
  shove: { c: 'shoveA', keep: 0.3, f(p) { p.feel(ANGER, 0.7); } },
  punch: { c: 'punchA', alt: 1, keep: 0.5, hands: 1, f(p) { p.feel(ANGER, 0.8); } },
  slap: { c: 'slapA', keep: 0.5, hands: 1, f(p) { p.feel(ANGER, 0.7); } },
  throw: { c: 'throwA', f(p, u, c) { p.grip('R', u < c.h ? 'hold' : 'open'); p.feel({ frown: 0.6 }); } },
  pickup: { c: 'pickA', when: c => !c.seat, f(p, u, c) { p.grip('R', u < c.h ? 'open' : 'hold'); } },
  groin: { c: 'hurtA', f(p, u, c) { coverGroin(p, ramp(u, 0, c.h) * (1 - ramp(u, 0.85, 1))); p.feel(u < 0.3 ? { wide: 1, oo: 1, brow: 1 } : { squint: 1, sad: 1, oo: 0.8, frown: 0.3 }); } },
  jump: { c: ['jumpA', 'jumpB'], air: 1, legs: 0.6, f(p, u) { p.free(); p.feel({ brow: 0.6, oo: 0.3 }, win(u, 0.2, 0.4, 0.7, 0.85)); } },
  // over like a felled tree, as staged, and then slack
  fall: { c: 'out', floor: 1, settle: 1, f(p, u, c) { p.free(); onFloor(p, ramp(u, c.h, 0.95)); p.feel(u < c.h ? { wide: 1, brow: 0.8, jaw: 0.6 } : { blink: 1, aa: 0.4 }); p.nolook(); } },
  knock: { c: 'floored', floor: 1, f(p, u, c) { p.free(); onFloor(p, ramp(u, c.h, 0.95)); p.feel(u < c.h ? { wide: 1, brow: 0.8, jaw: 0.6 } : { blink: 1, aa: 0.4 }); p.nolook(); } },
  trip: { c: 'stumble', floor: 1, when: c => !c.style.supine, f(p, u, c) { p.free(); const r = ramp(u, c.h, 0.95); onFloor(p, r); p.head(-0.25 * r); p.feel(u < c.h ? { wide: 1, brow: 0.8, jaw: 0.6 } : { blink: 1, aa: 0.3 }); p.nolook(); } },
  getup: { floor: 1, c: c => (c.was === 'lie' && !c.style.supine ? 'getUpF2' : 'getUp'), f(p, u, c) { p.free(); const r = 1 - ramp(u, 0, 0.3); onFloor(p, r); if (c.was === 'lie' && !c.style.supine) p.head(-0.25 * r); p.nolook(); } },
};

export function actTake(an, name, c, n) {
  const E = ACT_TAKES[name]; if (!E || (E.floor && c.p.shape.skirt) || (E.when && !E.when(c))) return null;
  const l = c.seat && E.s ? E.s : E.c;
  const clip = an.clip(typeof l === 'function' ? l(c) : pick(l, n + Math.floor(c.seed * 10)));
  return clip ? { E, clip } : null;
}

// Lay an action's take into the base pose.
export function playAct(P, { E, clip }, u, w, upper, flip, c, stay) {
  if (E.settle) { sample(clip, 0, T1); blend(P, T1, 1); return; }
  sample(clip, u * clip.d, T1);
  let S_ = T1, R = about(clip).first;
  if (flip) { S_ = mirror(T2, T1); const ab = about(clip); R = ab.firstM ||= mirror(newPose(), ab.first); }
  const k = E.k ?? 1;
  if (E.mode === 'add') { add(P, S_, R, w * k, E.m); return; }
  if (E.air && c.airborne) S_.h[1] = Math.min(S_.h[1], R.h[1]);
  if (upper) {
    const busyR = c.held && !flip && holdOf(c.held).kind !== 'ring', busyL = c.heldL && flip;
    graft(P, S_, w * k, { keep: c.seat ? 0.8 : 0.5, mean: R, R: busyR ? 0 : 1, L: busyL ? 0 : 1 });
  } else blend(P, S_, stay ? 1 : w * k);
}

// Under a long skirt the legs keep together and bend less.
function modest(p, k) {
  for (let i = 18; i < 26; i++) towardBone(p.P, i, [0, 0, 0, 1], k * p.w);
  p.k.sub(18); p.k.sub(22);
}
export function overAct(p, u, c, D, E, w) {
  if (E.legs && p.shape.skirt && p.lower) modest(p, E.legs);
  if (E.settle) { const k = 1 - ramp(u, c.h + 0.05, Math.min(0.97, c.h + 0.4)); if (k > 0.01) { p.w = w * k; D.f(p, u, c); } }
  if (E.keep) { p.w = w * E.keep; D.f(p, u, c); if (E.hands) firm(p, w, E.keep); }
  if (E.f) { p.w = w; E.f(p, u, c); }
  p.w = w;
}

// ------------------------------------------------------------------ idle business
export const TIC_TAKES = { look: 'ticLook', hair: 'ticHair', brush: 'ticBrush', scratch: 'ticScratch', shrug: 'ticShrug', wipe: 'ticFace', yawn: 'ticYawn', nails: 'ticFace', tilt: 'ticNeck' };
export const HEAD_TICS = new Set(['hair', 'scratch', 'wipe', 'yawn', 'nails', 'sitTicA', 'sitTicB', 'sitTicC']);
export const SEAT_TICS = ['sitTicA', 'sitTicB', 'sitTicC', 'sitTicD'];
export function playTic(P, clip, t, w, seat) {
  sample(clip, t, T1);
  const R = about(clip).first;
  if (seat) graft(P, T1, w, { keep: 1, mean: R });
  else blend(P, T1, w);
}
