// Captured performances for the move library: reactions, dances, work, falls and get-ups.
// Each entry says which clips serve a move and how they meet its authored pose, which remains the fallback.
import { clamp, lerp, smooth } from '../core/math.js';
import { TEMPO } from '../core/extra.js';
import { C, ARM0, ARMN, LEG0, LEGN, SIZE, mix } from './body.js';
import { Pose, ease, seg, bump, sin, cos, TAU } from './pose.js';
import { at, fit, frameBuf, meanOf, mirrorF, family, clip, M, MA0, MAN, MG0, MGN } from './motion.js';
import { gripOf, holdProp } from './hold.js';
import { V } from './skel.js';
import { ANIM as T } from './tuning.js';

const buf = frameBuf(), buf2 = frameBuf(), ref = frameBuf(), under = new Float32Array(SIZE), tmpv = new Float32Array(SIZE);
let Q1 = null, Q2 = null;
const scratch = B => { if (!Q1) { Q1 = new Pose(B); Q2 = new Pose(B); } Q1.B = Q2.B = B; };
const hash = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const seedOf = c => Math.floor((c.seed || 0) * 97);

// ---------------------------------------------------------------- choosing
const lists = new Map();
// Clips for a spec: 'cheer' (cheer_m1.., cheer_f1..), or a list of names and family prefixes.
function pool(spec, fem) {
  if (typeof spec === 'string') return (fem && family(spec + '_f')) || family(spec + '_m') || family(spec);
  let l = lists.get(spec);
  if (!l) {
    if (!clip('fall_back1')) return null;
    l = []; for (const n of spec) { const f = family(n); if (f) l.push(...f); }
    if (!l.length) l = null; lists.set(spec, l);
  }
  return T.on.mocap ? l : null;
}
const specOf = (E, c) => (typeof E.clips === 'function' ? E.clips(c) : E.clips);

// ---------------------------------------------------------------- regions
// 0 hips and legs, 1 spine, 2 head, 3 left arm, 4 right arm, 5 untouched.
const REG = new Uint8Array(SIZE).fill(5);
for (const n of ['hx', 'hy', 'hz', 'pitch', 'yaw', 'roll', 'hipTwist', 'hipTilt', 'hipPitch', 'plant']) REG[C[n]] = 0;
for (const n of ['bend', 'twist', 'lean', 'shL', 'shR', 'fwdL', 'fwdR']) REG[C[n]] = 1;
for (const n of ['nod', 'turn', 'tilt', 'level']) REG[C[n]] = 2;
REG.fill(3, ARM0, ARM0 + ARMN); REG.fill(4, ARM0 + ARMN, LEG0); REG.fill(0, LEG0, SIZE);
const W5 = new Float32Array(6);
function lay(v, b, w) {
  // Orientation channels of an unoriented hand must come from the other side.
  mix(tmpv, v, b, 0.5);
  for (let i = 0; i < SIZE; i++) { const k = W5[REG[i]] * w; if (k > 0) v[i] += (b[i] - v[i]) * Math.min(1, k); }
}

// ---------------------------------------------------------------- fitting to a character
const FIT = { body: 1, neck: 1, travel: 1, wide: 0, out: 0, head: 0.8, upper: false, grip: undefined, aim: 1 };
// Read a frame, enlarging the arms' travel for cartoon appeal.
function grab(k, t, flip, c, E) {
  at(k, t, buf);
  const big = (E.big ?? 1) * T.showBig * lerp(1, clamp(c.st.energy, 0.7, 1.3), 0.4);
  if (!k.free && big !== 1) {
    const mu = meanOf(k);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const a = MA0 + i * MAN + j; buf[a] += clamp(buf[a] - mu[a], -0.6, 0.6) * (big - 1); }
  }
  if (flip) mirrorF(buf);
  return buf;
}
// Shape a captured frame for this body and write it into Q.
function shape(Q, k, m, c, E, upper) {
  const B = Q.B, st = c.st;
  if (!k.free) {
    // Round and big-headed bodies carry their arms wider and higher so the silhouette reads.
    const wide = B.stout * 0.1 + (E.out || 0), lift = (E.lift || 0) + B.stout * 0.06, skull = clamp((B.headR / B.arm - 0.25) * 2.5);
    for (let i = 0; i < 2; i++) {
      const a = MA0 + i * MAN, s = i ? -1 : 1, w = smooth((m[a + 1] + 0.85) / 0.5);
      m[a] += s * wide * w; m[a + 1] += lift * w;
      // Raised hands clear a big head.
      if (skull > 0) { const hi = smooth((m[a + 1] + 0.1) / 0.5) * skull; m[a] += s * hi * 0.35; m[a + 2] += hi * 0.1; }
    }
    // Long skirts and stubby legs take smaller steps.
    const st2 = (B.skirt ? T.showSkirt : 1) * (E.stride ?? 1);
    if (st2 !== 1) for (let i = 0; i < 2; i++) {
      const g = MG0 + i * MGN;
      m[g] = m[M.hx] + (m[g] - m[M.hx]) * st2; m[g + 2] = m[M.hz] + (m[g + 2] - m[M.hz]) * st2; m[g + 1] *= st2;
    }
    if (E.deep !== undefined) { const cap = E.deep; if (m[M.bend] > cap) m[M.bend] = cap + (m[M.bend] - cap) * 0.3; }
  } else {
    const odd = Math.max(B.stout, B.short);
    if (odd > 0) { m[M.bend] *= 1 - odd * 0.4; m[M.twist] *= 1 - odd * 0.4; m[M.yaw] *= 1 - odd * 0.5; }
    // Under a skirt the legs stay together and low.
    if (B.skirt) {
      const l = MG0, r = MG0 + MGN, y = (m[l + 1] + m[r + 1]) / 2, z = (m[l + 2] + m[r + 2]) / 2, lie = smooth(Math.abs(m[M.pitch]) / 1.2);
      for (let i = 0; i < 2; i++) {
        const g = MG0 + i * MGN;
        m[g] *= 0.3; m[g + 1] = lerp(m[g + 1], y, 0.7) * lerp(0.7, 0.25, lie); m[g + 2] = lerp(m[g + 2], z, 0.7) * lerp(0.6, 0.25, lie);
      }
    }
  }
  FIT.body = (E.amp ?? 1) * (1 - st.stiff * 0.3); FIT.neck = E.neck ?? 0.8; FIT.travel = E.travel ?? 1;
  FIT.wide = Math.max(0, st.wide) * 0.6; FIT.out = st.out * 0.5; FIT.upper = upper; FIT.grip = E.grip; FIT.head = (E.face ?? 0.8) * (1 - 0.6 * Math.max(B.short, B.stout * 0.5));
  fit(Q, k, m, FIT);
  const v = Q.v;
  if (!upper && !k.free) {
    // Hops scale with the whole body, so short legs still leave the ground.
    const air = Math.min(m[MG0 + 1], m[MG0 + MGN + 1]);
    if (air > 0.03 && B.short > 0) {
      const d = (air - 0.03) * Math.max(0, B.H * 0.42 - B.leg) * (E.hop ?? 1);
      v[C.hy] += d; v[LEG0 + 1] += d; v[LEG0 + LEGN + 1] += d;
    }
    v[C.bend] += st.stoop * 0.5;
  }
  return Q;
}

// Add a clip's movement about `r` on top of P.
const ADD = [[M.bend, C.bend], [M.twist, C.twist], [M.lean, C.lean], [M.nod, C.nod], [M.turn, C.turn], [M.tilt, C.tilt], [M.shL, C.shL], [M.shR, C.shR], [M.fwdL, C.fwdL], [M.fwdR, C.fwdR]];
const soft = (x, cap) => cap * Math.tanh(x / cap);
function addTo(P, m, r, w, E, upper) {
  const v = P.v, B = P.B, cap = E.cap ?? 0.35, nk = E.neck ?? 0.7, tr = E.trunk ?? 1;
  for (let i = 0; i < ADD.length; i++) { const [a, b] = ADD[i]; v[b] += soft(m[a] - r[a], cap) * w * (i >= 3 && i < 6 ? nk : tr); }
  if (!upper) {
    const L = B.leg * w;
    v[C.hx] += soft(m[M.hx] - r[M.hx], 0.15) * L; v[C.hz] += soft(m[M.hz] - r[M.hz], 0.15) * L;
    const dy = m[M.hy] - r[M.hy]; v[C.hy] += soft(dy, dy < 0 ? 0.15 : 0.04) * L;
    v[C.hipTwist] += soft(m[M.hipTwist] - r[M.hipTwist] + m[M.yaw] - r[M.yaw], cap) * w * 0.6;
    v[C.hipTilt] += soft(m[M.hipTilt] - r[M.hipTilt], cap) * w;
  }
  const aw = (E.addArms || 0) * w * B.arm;
  if (aw > 0) for (let k = 0; k < 2; k++) {
    const a = MA0 + k * MAN, d = ARM0 + k * ARMN, lim = E.lim ?? 0.3;
    for (let i = 0; i < 3; i++) v[d + i] += soft(m[a + i] - r[a + i], lim) * aw * (i && E.flat ? 1 - E.flat : 1);
  }
}

// Hands holding something keep a sensible grip on it.
function carry(Q, c, E) {
  for (let k = 0; k < 2; k++) {
    const id = k ? c.prop : c.propL; if (!id) continue;
    const s = k ? -1 : 1, kind = gripOf(id), a = ARM0 + k * ARMN;
    if (kind === 'blade' || kind === 'club' || kind === 'pole' || kind === 'staff' || kind === 'wand') {
      const up = (Q.v[a + 1] - Q.B.sh.y) / Q.B.arm;
      Q.wield(s, 0.35, kind === 'pole' || kind === 'staff' ? 1 : 0.6 + up * 0.5, kind === 'pole' ? 0.15 : 0.5, 0, -0.2, 1);
    } else if (kind === 'cup') Q.blade(s, 0, 1, 0, -0.3, 0, 1);
    if ((kind === 'tray' || kind === 'dangle' || kind === 'read' || id === 'crossbow') && E.keepHeld !== false) holdProp(Q, s, id, c, 0);
  }
}

// ---------------------------------------------------------------- one-shots
// Where in the clip to be at progress u. Long clips play a window about their peak; the peak lands at E.at.
function clock(E, k, u, dur, held) {
  const peak = (E.peak ?? k.peak ?? 0.5) * k.dur, goal = E.at ?? clamp(k.peak ?? 0.5, 0.25, 0.6);
  const max = E.rate ?? T.showMaxRate, min = T.showMinRate;
  const pre = clamp(peak / (goal * dur), min, max), post = clamp((k.dur - peak) / ((1 - goal) * dur), min, max);
  if (held) {
    // Arrive, then linger about the moment.
    const stop = (E.stay ?? Math.min(0.85, (k.peak ?? 0.5) + 0.1)) * k.dur, r = clamp(stop / (dur * 0.6), min, max);
    return Math.min(stop, Math.max(0, stop - dur * 0.6 * r) + u * dur * r);
  }
  const t = u < goal ? peak - (goal - u) * dur * pre : peak + (u - goal) * dur * post;
  return clamp(t, 0, k.dur);
}

function pick(E, c, d) {
  const st = (c.show ||= { n: -1, d: null, k: null, flip: false });
  const n = c.n || 0;
  if (st.n === n && st.d === d) return st;
  st.n = n; st.d = d; st.k = null; st.held = undefined; st.t0 = undefined;
  if (E.ok && !E.ok(c)) return st;
  const forced = c.force && clip(c.force);
  const L = pool(specOf(E, c), c.st.fem); if (!L && !forced) return st;
  const h = seedOf(c) + d.name.length * 13 + d.name.charCodeAt(1);
  st.k = forced || L[(Math.floor(hash(h) * L.length) + n) % L.length];
  const side = E.side ? E.side(c) : E.one ? (c.prop && !c.propL ? 1 : -1) : 0;
  st.flip = side ? (side > 0) !== (st.k.hand === 1) : E.flip !== false && !forced && hash(h + n * 7 + 3) < 0.5;
  return st;
}

function shot(E, d, P, t, u, c, base) {
  const S = T.on.mocap && pick(E, c, d), k = S && S.k;
  if (!k) return base(d, P, t, u, c);
  scratch(P.B);
  const dur = c.dur || d.info.dur || 1, held = !!c.mv?.hold && !d.info.hold, looped = !!c.mv?.loop;
  const tin = Math.min(0.35, (E.in ?? T.showInSec) / dur), tout = Math.min(0.4, (E.out ?? T.showOutSec) / dur);
  // `once` moves are faded by the controller.
  const own = d.kind === 'keys';
  const w = own ? ease(u / tin) * (held || looped || d.info.hold ? 1 : 1 - ease((u - (1 - tout)) / tout)) : 1;
  const legs = E.legs ?? 1, upper = !!c.upper || !!c.aloft || !!k.upper;
  under.set(P.v);
  base(d, P, t, u, c);
  c.shown = k.name;
  let ct = clock(E, k, u, dur, held);
  if (held) ct = clamp(ct + sin((c.t || 0) * 1.3) * 0.12 * ease((u - 0.6) / 0.3), 0, k.dur);
  grab(k, ct, S.flip, c, E);
  const full = (E.body ?? 1) + (E.arms ?? 1) + legs > 0;
  if (full) {
    // Build on the pose underneath, so a full replacement owes nothing to the authored one.
    Q1.copy(E.over ? P.v : under);
    shape(Q1, k, buf, c, E, upper);
    E.fix?.(Q1, u, c, k, S);
    if ((E.arms ?? 1) > 0) carry(Q1, c, E);
    W5[0] = upper ? 0 : legs; W5[1] = E.body ?? 1; W5[2] = E.head ?? E.body ?? 1;
    let aL = E.arms ?? 1, aR = aL;
    if (E.one) { const left = (k.hand === 1) !== S.flip; if (left) aR = E.other ?? 0; else aL = E.other ?? 0; }
    W5[3] = aL; W5[4] = aR;
    lay(P.v, Q1.v, w);
    if (E.look !== undefined) P.v[C.look] = lerp(P.v[C.look], E.look, w);
  }
  if (E.add) {
    const r = E.zero ? at(k, 0, ref) : (ref.set(meanOf(k)), ref);
    if (S.flip) mirrorF(r);
    at(k, ct, buf2); if (S.flip) mirrorF(buf2);
    addTo(P, buf2, r, E.add * (own ? w : 1) * (c.upper ? 0.8 : 1), E, upper || !!E.still);
  }
  E.post?.(P, u, c, own ? w : 1, k, S);
  if (!upper && legs > 0 && full) c.legsW = Math.max(c.legsW || 0, legs * w * (E.feet ?? 1));
  return P;
}

// ---------------------------------------------------------------- loops
function cycle(E, d, P, t, u, c, base) {
  if (!T.on.mocap || (E.ok && !E.ok(c))) return base(d, P, t, u, c);
  const forced = c.force && clip(c.force), L = forced ? null : pool(specOf(E, c), c.st.fem);
  if (!L && !forced) return base(d, P, t, u, c);
  scratch(P.B);
  const upper = !!(c.aloft || E.upper) || (c.layer === 'move' && !!c.upper);
  base(d, P, t, u, c);
  const every = c.baked ? 0 : E.every || 0, sd = seedOf(c), rate = c.baked ? 1 : (E.rate || 1) * lerp(0.92, 1.08, hash(sd + 1));
  const one = (Q, i, time) => {
    const k = forced || L[(((Math.floor(hash(sd) * L.length) + i) % L.length) + L.length) % L.length];
    const flip = !forced && E.flip !== false && hash(sd + i * 31) < 0.5;
    const ct = time * rate + hash(sd + i) * k.dur;
    grab(k, ct, flip, c, E);
    const up = upper || !!k.upper;
    Q.copy(P);
    if ((E.body ?? 1) + (E.arms ?? 1) + (E.legs ?? 1) > 0) {
      shape(Q2.copy(P), k, buf, c, E, up);
      E.fix?.(Q2, time, c, k);
      if ((E.arms ?? 1) > 0) carry(Q2, c, E);
      W5[0] = up ? 0 : E.legs ?? 1; W5[1] = E.body ?? 1; W5[2] = E.head ?? E.body ?? 1; W5[3] = W5[4] = E.arms ?? 1;
      lay(Q.v, Q2.v, 1);
    }
    if (E.add) { at(k, ct, buf2); ref.set(meanOf(k)); if (flip) { mirrorF(buf2); mirrorF(ref); } addTo(Q, buf2, ref, E.add, E, up || !!E.still); }
    return k;
  };
  if (every && !forced && L.length > 1) {
    const x = t + hash(sd + 5) * every, i = Math.floor(x / every), f = (x - i * every) / T.showSwapSec;
    const k = one(Q1, i, t); c.shown = k.name;
    if (f < 1) { tmp2.set(Q1.v); one(Q1, i - 1, t); mix(P.v, Q1.v, tmp2, ease(f)); } else P.v.set(Q1.v);
  } else { c.shown = one(Q1, 0, t).name; P.v.set(Q1.v); }
  if (E.look !== undefined) P.v[C.look] = E.look;
  E.post?.(P, t, c);
  if (!upper && (E.legs ?? 1) > 0.5) c.feetFree = true;
  return P;
}
const tmp2 = new Float32Array(SIZE);

// ---------------------------------------------------------------- dancing
// What each character dances: [easy, party].
const REPERTOIRE = {
  ogre: ['bear_ twist_ silly_m3 cool_m4 lindy_1', 'bear_ silly_m1 silly_m4 hard_m1 twist_2 chick_2 cool_m2'],
  ogress: ['cool_f4 cool_f3 silly_f4 salsa2_1 flow_f2', 'silly_f4 silly_f2 hard_f3 cool_f1 lindyf_1 salsa_1 hard_f1'],
  lady: ['cool_f flow_f salsa2_', 'cool_f hard_f silly_f4 salsa_'],
  cat: ['salsa_ salsa2_ show_m1', 'salsa_ salsa2_ show_m1 show_m2 jive_1'],
  prince: ['show_m cool_m2', 'show_m jive_ salsa_2 cool_m4'],
  queen: ['flow_f easy_f1', 'flow_f silly_f3 easy_f2 cool_f4'],
  king: ['silly_m charl_1', 'silly_m chick_ charl_ twist_1'],
  cookie: ['toon_1 chick_ twist_1', 'toon_1 toon2_1 chick_ hop_1 charl_1 silly_m4'],
  puppet: ['toon2_ silly_m2 twist_', 'toon2_ toon_1 silly_m4 chick_2 lindy_1'],
  wolf: ['easy_m cool_m1', 'cool_m1 cool_m3 easy_m2 hard_m3'],
  pig: ['bear_ chick_ twist_2', 'bear_ chick_ silly_m3 silly_m2 twist_1'],
  mouse: ['toon_1 chick_2 hop_1', 'toon_1 toon2_ chick_ hop_1'],
  hero: ['cool_m hop2_', 'cool_m hop_ hard_m2 jive_2'],
  heavy: ['bear_ cool_m3 silly_m1', 'bear_ hard_m silly_m2 twist_1'],
  brute: ['bear_ hard_m3', 'hard_m bear_2'],
  guard: ['easy_m cool_m', 'cool_m hard_m1 twist_'],
  small: ['toon2_ silly_m', 'toon_1 toon2_ silly_m chick_1'],
  fairy: ['flow_f', 'flow_f cool_f'],
  showy: ['cool_f show_m2', 'cool_f hard_f2 silly_f'],
  man: ['cool_m easy_m twist_ salsa_', 'cool_m hard_m silly_m hop_ jive_ lindy_1'],
  woman: ['cool_f easy_f flow_f salsa2_', 'cool_f hard_f silly_f lindyf_1 salsa_'],
};
const reps = {};
function repertoire(c, party) {
  const n = REPERTOIRE[c.st.name] ? c.st.name : c.st.fem ? 'woman' : 'man', key = n + party;
  if (!reps[key]) {
    if (!clip('fall_back1')) return null;
    const l = []; for (const s of REPERTOIRE[n][party].split(' ')) { const f = family('dance_' + s); if (f) l.push(...f); }
    // Deal the styles out so neighbours differ.
    const order = l.map((k, i) => [hash(i * 17 + n.length), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    reps[key] = order.length ? order : null;
  }
  return reps[key];
}

// Beats per second for dancing: the rhythm game's, the music's, or two.
export function tempoOf(g) {
  const s = g?.ui?.game;
  let bps = s?.kind === 'rhythm' && s.beat > 0 ? 1 / s.beat : (TEMPO[g?.musicId] || T.danceBpm) / 60;
  while (bps > 2.7) bps /= 2; while (bps < 1.35) bps *= 2;
  return bps;
}
// Advance a dancer's beat count, falling in with a rhythm game when one runs.
export function beats(D, g, dt, fresh) {
  const bps = tempoOf(g), now = g?.time ?? D.life.t, s = g?.ui?.game;
  if (fresh || D.beat === undefined || Math.abs(now - D.beatAt) > 1) D.beat = now * bps;
  else D.beat += dt * bps;
  D.beatAt = now;
  if (s?.kind === 'rhythm' && s.beat > 0 && s.t !== undefined) {
    const want = (s.t / s.beat) * (bps * s.beat); let e = (want - D.beat) % 4; if (e > 2) e -= 4; if (e < -2) e += 4;
    D.beat += fresh ? e : e * Math.min(1, dt * 4);
  }
  return D.beat;
}

const DANCE = { neck: 0.7, travel: 0.8, face: 0.5 };
// How much a dance moves its feet and how high it carries its hands.
function grooveOf(k) {
  if (k.groove) return k.groove;
  let feet = 0, up = -9;
  for (let i = 0; i < 24; i++) { at(k, (k.dur * i) / 24, buf2); feet = Math.max(feet, buf2[MG0 + 1], buf2[MG0 + MGN + 1]); up = Math.max(up, buf2[MA0 + 1], buf2[MA0 + MAN + 1]); }
  return (k.groove = { still: 1 - smooth((feet - 0.08) / 0.15), low: 1 - smooth((up + 0.3) / 0.4) });
}
// Whole number of beats nearest the clip's own pace.
const spanOf = (k, bps) => { const span = k.dur * bps * T.dancePace; return span > 11 ? 12 : span > 9 ? 10 : span < 5 ? 4 : span < 7 ? 6 : 8; };
function dance(E, d, P, t, u, c, base) {
  const forced = c.force && clip(c.force), L = T.on.mocap && !forced ? repertoire(c, E.party) : null;
  if (!L && !forced) return base(d, P, t, u, c);
  scratch(P.B);
  const b = Math.max(0, c.beat || 0), bps = c.bps || 2, sd = seedOf(c), N = T.dancePhraseBeats;
  const upper = !!c.aloft || (c.layer === 'move' && !!c.upper);
  // Dancers change figure on different bars.
  const pin = c.baked || forced, x = b + (sd % 2) * 4, i = pin ? 0 : Math.floor(x / N), f = pin ? 1 : (x - i * N) / T.danceSwapBeats;
  const one = (Q, j) => {
    const k = forced || L[(sd + j) % L.length];
    const n = spanOf(k, bps);
    const B = P.B, odd = Math.max(B.stout, B.short), gr = grooveOf(k), flip = !forced && hash(sd * 3 + j) < 0.5;
    DANCE.big = E.party ? 1.3 : 1.1; DANCE.amp = (E.party ? 1.2 : 1) * (1 - odd * 0.3); DANCE.lift = (E.party ? 0.18 : 0.06) + gr.low * 0.25; DANCE.out = 0.08 + odd * 0.1;
    grab(k, ((x - j * N) / n) * k.dur, flip, c, DANCE);
    const sw = sin(b * Math.PI) * (flip ? -1 : 1), e = E.party ? 1 : 0.7;
    // Fill in what a take lacks: stepping feet, swinging arms.
    if (gr.still > 0) {
      const f = gr.still * e * T.danceFill;
      buf[M.hx] += sw * 0.09 * f; buf[M.hipTilt] -= sw * 0.06 * f; buf[M.lean] += sw * 0.06 * f;
      for (let q = 0; q < 2; q++) { const g = MG0 + q * MGN, l = Math.max(0, q ? sw : -sw) * f; buf[g + 1] += l * 0.18; buf[g + 2] += l * 0.12; buf[g + 6] += l * 0.4; }
    }
    if (gr.low > 0) for (let q = 0; q < 2; q++) { const a = MA0 + q * MAN, l = (q ? -sw : sw) * gr.low * e; buf[a + 1] += l * 0.2; buf[a + 2] += 0.15 * gr.low + l * 0.2; }
    Q.rest(); if (upper) { Q.copy(P); base(d, Q, t, u, c); }
    shape(Q, k, buf, c, DANCE, upper);
    carry(Q, c, DANCE);
    return k;
  };
  c.shown = one(Q1, i).name;
  if (f < 1 && !forced) { one(Q2, i - 1); mix(P.v, Q2.v, Q1.v, ease(f)); } else P.v.set(Q1.v);
  // A pulse on every beat ties the floor together.
  const pulse = Math.max(0, cos(b * TAU)) ** 2, amt = (E.party ? 1 : 0.6) * T.dancePulse;
  if (!upper) { P.v[C.hy] -= pulse * 0.06 * P.B.leg * amt; P.v[C.bend] += pulse * 0.04 * amt; }
  P.v[C.nod] += pulse * 0.06 * amt; P.v[C.shL] += pulse * 0.05 * amt; P.v[C.shR] += pulse * 0.05 * amt;
  P.v[C.look] = 0.35;
  if (!upper) c.feetFree = true;
  return P;
}

// ---------------------------------------------------------------- falling and rising
const e0 = V();
// Offset that lays this body's eyes where cameras look for them, and how high its hips rest.
function lieOf(B, k, flip, front, end) {
  const key = k.name + (flip ? '~' : ''), memo = (B.lies ||= {});
  if (memo[key]) return memo[key];
  scratch(B);
  const Q = new Pose(B).rest();
  at(k, end ? k.dur : 0, buf2); if (flip) mirrorF(buf2);
  fit(Q, k, buf2, LIE_FIT);
  settle(Q, buf2, front, 1);
  B.trunk(Q.v); B.skull(Q.v);
  e0.copy(B.eyes);
  const want = (front ? 0.4 : -0.4) * B.H;
  return (memo[key] = { x: clamp(-e0.x, -0.2 * B.H, 0.2 * B.H), z: clamp(want - e0.z, -0.3 * B.H, 0.3 * B.H) });
}
const LIE_FIT = { head: 0.3, neck: 0.8 };
// Bring a lying body to rest flat on the floor.
function settle(Q, m, front, w) {
  const B = Q.B, v = Q.v;
  const rest = front ? Math.max(B.front * 0.8, B.k * 0.08) : B.lieUp;
  v[C.hy] = lerp(v[C.hy], rest - B.hip.y, w);
  v[C.pitch] = lerp(v[C.pitch], front ? clamp(v[C.pitch], 1.35, 1.6) : clamp(v[C.pitch], -1.6, -1.35), w);
  v[C.yaw] *= 1 - w * 0.8; v[C.roll] *= 1 - w * 0.6;
  v[C.bend] = lerp(v[C.bend], clamp(v[C.bend], -0.1, 0.15), w);
  if (front) v[C.turn] = lerp(v[C.turn], (v[C.turn] < 0 ? -1 : 1) * 1.0, w);
  else v[C.nod] = lerp(v[C.nod], clamp(v[C.nod], 0, 0.2), w);
  if (w <= 0) return;
  // Limbs left in the air come down.
  const sg = front ? -1 : 1;
  for (let k = 0; k < 2; k++) {
    const g = LEG0 + k * LEGN, a = ARM0 + k * ARMN, s = k ? -1 : 1;
    const up = (v[g + 2] - B.ankle.z) * sg, maxL = B.leg * (front ? 0.1 : 0.22);
    if (up > maxL) {
      const nu = lerp(up, maxL + Math.min(up - maxL, B.leg * 0.5) * 0.15, w);
      v[g + 2] = B.ankle.z + nu * sg; v[g + 1] = lerp(v[g + 1], Math.min(v[g + 1], B.thigh.y - B.leg * 0.8), w);
    }
    v[g] = lerp(v[g], s * clamp(v[g] * s, B.ankle.x * 0.8, B.ankle.x + B.leg * 0.45), w);
    const au = (v[a + 2] - B.sh.z) * sg, maxA = B.arm * 0.15;
    if (au > maxA) v[a + 2] = B.sh.z + lerp(au, maxA, w) * sg;
  }
}
function liePose(Q, k, t, flip, front, w, c) {
  const L = lieOf(Q.B, k, flip, front, !k.name.startsWith('rise'));
  at(k, t, buf); if (flip) mirrorF(buf);
  Q.rest();
  shape(Q, k, buf, c, LIE_FIT, false);
  settle(Q, buf, front, w);
  Q.v[C.hx] += L.x * w; Q.v[C.hz] += L.z * w;
  Q.v[C.look] = 0; Q.v[C.level] = lerp(Q.v[C.level], 0, w);
  return Q;
}

function fall(E, d, P, t, u, c, base) {
  const S = T.on.mocap && pick(E, c, d), k = S && S.k;
  if (!k) return base(d, P, t, u, c);
  scratch(P.B);
  const front = !!d.front, B = P.B, dur = c.dur || d.info.dur;
  // Land when the fall is heard.
  const hitU = E.hit ?? 0.55, hit = (k.hit ?? 0.5) * k.dur, lead = E.lead || 0;
  const x = clamp((u - lead) / (1 - lead)), h = (hitU - lead) / (1 - lead);
  // Skip a long run-up rather than rush it.
  const t0 = Math.max(0, hit - h * (1 - lead) * dur * (E.rate ?? 2.6));
  // Already leaning over (dropped out of a dip): carry on down from there.
  if (S.t0 === undefined) {
    S.t0 = t0; S.dropped = !front && (c.tilt0 || 0) < -0.4;
    if (S.dropped) for (let i = 0; i <= 20; i++) { const q = lerp(t0, hit, i / 20); S.t0 = q; if (at(k, q, buf2)[M.pitch] < c.tilt0) break; }
  }
  let ct = x < h ? lerp(S.t0, hit, (x / h) ** (E.curve ?? 1)) : lerp(hit, k.dur, Math.min(1, ((x - h) / (1 - h)) * (E.tail ?? 1.2)));
  // A launched body stays aloft until it really comes down.
  if (E.air && c.life?.inAir && c.life.airT < 2.5 && ct > hit * 0.7) { ct = hit * 0.7; S.held = c.t; }
  else if (S.held !== undefined) ct = Math.min(ct, hit * 0.7 + (c.t - S.held) * 1.6);
  const down = ease(seg(ct, hit * 0.5, hit + (k.dur - hit) * 0.5));
  liePose(Q1, k, ct, S.flip, front, down, c);
  // Impact: a small rebound.
  const after = (ct - hit) / Math.max(0.2, k.dur - hit);
  if (after > 0) { const r = bump(after, 0, 0.45) * (E.bounce ?? 1); Q1.v[C.hy] += r * 0.07 * B.leg; }
  if (E.air && !c.lifted && x < h) Q1.v[C.hy] += bump(x, 0, h) * 0.9 * B.leg;
  // Struck bodies fling their arms up and throw the head back.
  if (E.fling && !S.dropped) {
    const f = ease(u / 0.1) * (1 - ease(seg(x, h * 0.5, h * 1.05))) * E.fling;
    if (f > 0) {
      const v = Q1.v;
      for (let i = 0; i < 2; i++) {
        const a = ARM0 + i * ARMN, s = i ? -1 : 1, L = B.arm;
        v[a] = lerp(v[a], s * (B.sh.x + 0.5 * L), f); v[a + 1] = lerp(v[a + 1], B.sh.y + (0.4 + i * 0.15) * L, f); v[a + 2] = lerp(v[a + 2], B.sh.z + 0.5 * L, f);
      }
      v[C.bend] -= 0.25 * f; v[C.nod] -= 0.3 * f;
    }
  }
  E.fix?.(Q1, u, c, k, S, down);
  if (E.keep) { // the authored opening leads in
    base(d, P, t, u, c);
    mix(P.v, P.v, Q1.v, ease(seg(u, lead * 0.5, lead + 0.15)));
  } else {
    under.set(P.v);
    mix(P.v, under, Q1.v, ease(u / Math.min(0.2, 0.1 / dur)));
  }
  if (u < hitU + 0.1) { c.over = E.early || 'pain'; c.overW = 1; } else c.over = null;
  c.shown = k.name; c.floorW = 1;
  const L = (c.lain ||= {}); L.k = k; L.flip = S.flip; L.front = front; L.E = E;
  return P;
}

function rise(E, d, P, t, u, c, base) {
  const S = T.on.mocap && pick(E, c, d), k = S && S.k;
  if (!k) return base(d, P, t, u, c);
  scratch(P.B);
  const front = !!c.front, lain = c.lain;
  // Quick get-ups in a fight skip the slow first moments.
  const dur = c.dur || d.info.dur, t0 = clamp(k.dur - dur * 3.2, 0, k.dur * 0.35);
  const ct = lerp(t0, k.dur, clamp(u / 0.92));
  liePose(Q1, k, ct, S.flip, front, 1 - ease(seg(ct / k.dur, 0.05, 0.4)), c);
  // Start from however the body lay.
  const from = 1 - ease(seg(u, 0, 0.3));
  if (from > 0) {
    if (lain && lain.front === front && lain.k) { liePose(Q2, lain.k, lain.k.dur, lain.flip, front, 1, c); lain.E?.fix?.(Q2, 1, c, lain.k, lain, 1); }
    else { Q2.copy(P); base(d, Q2, 0, 0, c); }
    mix(Q1.v, Q1.v, Q2.v, from);
  }
  mix(P.v, P.v, Q1.v, 1 - ease(seg(u, 0.8, 1)));
  c.shown = k.name; c.floorW = 1 - ease(seg(u, 0.7, 0.95));
  return P;
}

// Lying knocked out: as the body fell, or in one of the ways bodies fall.
function lain(E, d, P, t, u, c, base) {
  let L = c.lain && !c.lain.front ? c.lain : null;
  if (!L) { const l = pool(E.clips, false); if (!l) return base(d, P, t, u, c); L = c.lain = { k: l[seedOf(c) % l.length], flip: seedOf(c) % 2 === 0, front: false }; }
  if (!T.on.mocap || (c.seat || 0) > 0.01) return base(d, P, t, u, c);
  scratch(P.B);
  liePose(Q1, L.k, L.k.dur, L.flip, false, 1, c); L.E?.fix?.(Q1, 1, c, L.k, L, 1);
  P.v.set(Q1.v);
  P.v[C.bend] -= sin(t * 1.6) * T.breathRad;
  c.shown = L.k.name; c.floorW = 1;
  return P;
}

// ---------------------------------------------------------------- the table
const L_ = 1, R_ = -1;
const secs = (u, c) => (c.mv?.hold ? c.t : u * (c.dur || 1));
const quiet = c => !c.a?.line;
const giant = c => c.B.H > 8;
// In a fight bodies go down fast.
const fighting = c => !!c.a.f && (c.dur || 9) < 1.2;
// Captured life under an authored gesture.
const life = (clips, add = 1, o = {}) => ({ clips, body: 0, arms: 0, legs: 0, add, ...o });
// The same, with the captured weight shift through the legs.
const under_ = (clips, add = 1, o = {}) => ({ clips, body: 0, arms: 0, legs: 0.7, add, ...o });

const SHOWS = {
  // ---- joy
  cheer: { clips: 'cheer', at: 0.4, in: 0.1, out: 0.3, body: 1, arms: 0.85, legs: 1, lift: 0.1, big: 1.15,
    post: (P, u, c, w) => { if (quiet(c)) P.jaw(0.5 * w); } },
  celebrate: { clips: 'win', at: 0.4, arms: 0.9, lift: 0.1, big: 1.15, rate: 2.2,
    post: (P, u, c) => { P.jaw(0.6); if (!c.upper && !c.aloft) { const h = Math.max(0, sin(u * Math.PI * 3)) * (1 - seg(u, 0.6, 0.7)) * 0.18 * Math.max(P.B.leg, P.B.H * 0.4); P.v[C.hy] += h; P.v[LEG0 + 1] += h; P.v[LEG0 + LEGN + 1] += h; } } },
  cheer_loop: { clips: 'crowd', every: 7, arms: 0.9, lift: 0.12, big: 1.25,
    post: (P, t, c) => {
      if (quiet(c)) P.jaw(0.25 + 0.3 * Math.max(0, sin(t * 5 + c.seed)));
      const a = t * 5 + c.seed, h = Math.abs(sin(a));
      // A pump of the fists keeps even a held cheer alive.
      P.nudge(L_, 0, sin(a) * 0.1, 0).nudge(R_, 0, -sin(a) * 0.1, 0);
      if (!c.aloft && !c.upper) P.v[C.hy] -= (1 - h) * 0.08 * P.B.leg;
    } },
  clap: life('clap', 1.3, { cap: 0.25 }),
  laugh: { clips: 'laugh', at: 0.45, body: 0.7, head: 0.6, arms: 0.4, legs: 0.8, deep: 0.25, rate: 2, face: 0.3, over: true,
    post: (P, u, c, w) => { const k = Math.abs(sin(secs(u, c) * 13)) * w; P.bend(k * 0.05 - 0.1 * w); P.nod(k * 0.06 - 0.15 * w); P.v[C.shL] += k * 0.12; P.v[C.shR] += k * 0.12; P.jaw((0.3 + k * 0.4) * w); } },
  dance: { kind: dance, party: 0 }, dance_party: { kind: dance, party: 1 },
  // The turn itself and the legs stay authored.
  twirl: { clips: c => (c.st.fem ? 'twirl_f' : ['twirl_m1', 'twirl_f1']), at: 0.5, rate: 2.5, arms: 0.4, body: 0.6, legs: 0, over: true, look: 0 },

  // ---- gestures
  wave: { clips: 'wave', one: true, other: 0.5, at: 0.45, arms: 0.6, body: 0.8, head: 0.6, legs: 0.8, lift: 0.1, over: true },
  shrug: under_('shrug', 1.4, { cap: 0.2 }),
  point: under_(['point_m'], 0.8, { cap: 0.15, side: c => (c.prop && !c.propL ? L_ : R_), legs: 0.5 }),
  beckon: under_('beckon', 1, { cap: 0.15, side: c => (c.prop && !c.propL ? L_ : R_), legs: 0.5 }),
  present: { clips: 'present', one: true, other: 0.4, at: 0.45, arms: 0.55, body: 0.7, head: 0.5, legs: 0.7, over: true, ok: c => !c.prop && !c.propL, side: c => (c.flip ? L_ : R_) },
  flex: { clips: 'flex_m', at: 0.5, arms: 0.2, body: 0.7, head: 0.5, legs: 0.9, over: true, rate: 2.4, flip: false },
  stretch: { clips: 'stretch', at: 0.5, arms: 0.7, body: 1, head: 0.7, legs: 0.8, lift: 0.1, rate: 2.6 },
  hair_flip: under_('hair_m', 0.8, { cap: 0.15, flip: false }),
  blow_kiss: under_('present', 0.7, { cap: 0.12, legs: 0.5 }),
  thumbs_up: under_('shrug', 0.8, { cap: 0.12, legs: 0.5 }),
  wink: life('shrug', 0.6, { cap: 0.1 }),
  look_hands: under_('sigh', 0.8, { cap: 0.12, legs: 0.5, addArms: 0.3, lim: 0.1 }),
  sigh: life('sigh', 1, { cap: 0.12, addArms: 0.3, lim: 0.1 }),
  nod: life(['react_yes'], 0.5, { cap: 0.1, zero: true, neck: 0.3 }),
  shake_head: life(['react_no', 'react_no2'], 0.5, { cap: 0.1, zero: true, neck: 0.3 }),
  look_around: life('look', 0.8, { cap: 0.3, neck: 0.3, addArms: 0.4, lim: 0.15 }),
  cough: life('cough', 1.2, { cap: 0.25, side: c => (c.prop && !c.propL ? L_ : R_) }),
  gasp: under_(['startle_m2', 'recoil_m2'], 0.8, { cap: 0.15, legs: 0.6 }),
  facepalm: under_('sigh', 1, { cap: 0.15, legs: 0.5 }),
  yawn: under_('stretch', 0.6, { cap: 0.12, legs: 0.5 }),
  sneeze: under_('cough', 1, { cap: 0.2, legs: 0.5 }),
  toast: under_(['cheer_m3', 'cheer_f4'], 0.6, { cap: 0.12, legs: 0.5 }),
  plead: under_('sigh', 1, { cap: 0.12, legs: 0.4 }),
  huff: under_(['tantrum_m2'], 0.8, { cap: 0.15, legs: 0.5, ok: c => c.B.id !== 'wolf' }),

  // ---- reactions
  startle: { clips: 'startle_m', at: 0.3, in: 0.08, out: 0.3, body: 0.6, head: 0.4, arms: 0.4, legs: 0.7, over: true, rate: 2.4, deep: 0.3 },
  recoil: { clips: 'recoil_m', at: 0.35, in: 0.06, out: 0.3, body: 0.6, head: 0.5, arms: 0.45, legs: 0.8, over: true, rate: 2.4, deep: 0.3 },
  stumble: { clips: 'stumble_m', at: 0.4, in: 0.08, body: 0.8, arms: 0.8, legs: 1, deep: 0.6, rate: 2.6 },
  tantrum: { clips: 'tantrum', at: 0.5, body: 0.8, arms: 0.6, legs: 0.6, over: true, big: 1.3 },
  roar: { clips: 'roar_m', at: 0.5, in: 0.3, body: 0.25, head: 0.15, arms: 0.1, legs: 0.5, over: true, add: 0.8, cap: 0.2, addArms: 0.3, lim: 0.2, ok: c => !giant(c) },
  bow: { clips: c => (c.st.lead === 0 ? 'bow_f' : 'bow_m'), at: 0.5, body: 0.6, head: 0.5, arms: 0.2, legs: 0.4, over: true, rate: 2.2, flip: false, deep: 1,
    ok: c => c.st.name !== 'cat' && c.st.name !== 'prince' },
  curtsy: { clips: 'bow_f', at: 0.5, body: 0.6, head: 0.5, arms: 0.3, legs: 0.7, over: true, flip: false },
  pickup: under_('pick', 0.5, { cap: 0.2, legs: 0.5, at: 0.45, flip: false }),
  put_down: under_('pick', 0.5, { cap: 0.2, legs: 0.5, at: 0.55, flip: false }),
  lift: under_('pick', 0.5, { cap: 0.2, legs: 0.5, at: 0.35, flip: false }),

  // ---- held moods
  cry: life('cry_m', 1.2, { cap: 0.25, every: 9 }),
  cower: life('fear_m', 1.2, { cap: 0.25, addArms: 0.3, lim: 0.15 }),
  panic: { clips: 'panic_m', every: 5, body: 0.7, head: 0.7, arms: 0.55, legs: 0.8, deep: 0.3, lift: 0.2, rate: 1.2 },
  dizzy: { clips: 'dizzy_m', every: 10, body: 0.6, head: 0.5, arms: 0.7, legs: 0.7, look: 0 },
  struggle: life('struggle_m', 1, { cap: 0.3, every: 6, addArms: 0.3, lim: 0.2 }),
  trapped: life('struggle_m', 0.8, { cap: 0.25, addArms: 0.3, lim: 0.15 }),
  sing: { clips: c => (c.st.fem ? ['sing_f1', 'sing_m1', 'sing_f2'] : 'sing_m'), every: 8, body: 0.7, head: 0.5, arms: 0.6, legs: 0.8, deep: 0.15, lift: 0.1, big: 1.2,
    post: (P, t) => { P.v[C.bend] -= 0.06; P.v[C.nod] -= 0.08; } },

  // ---- work and music
  work: { clips: c => (c.st.fem ? ['work_f', 'work_m2', 'work_m5'] : 'work_m'), every: 11, body: 0.8, head: 0.6, arms: 0.8, legs: 0.8, big: 1.3, look: 0.3, deep: 0.3,
    fix: Q => { Q.aims(-0.3, -0.3, 1, -0.3, -1, 0); Q.elbows(0.7, -0.5, -0.4); },
    post: P => { P.v[C.bend] += 0.14; P.v[C.nod] += 0.12; } },
  stir: life('stir_m', 1.3, { cap: 0.2, every: 12, addArms: 0.5, lim: 0.15 }),
  play_piano: { clips: 'piano_m', every: 12, upper: true, body: 0.5, head: 0.5, arms: 0, legs: 0, add: 1, addArms: 1, lim: 0.25, cap: 0.25, flat: 0.7,
    post: (P, t, c) => { const b = c.beat || 0, p = Math.max(0, cos(b * TAU)) ** 2; P.v[C.nod] += p * 0.07; P.v[C.bend] += 0.04 + p * 0.04; P.v[C.lean] += sin(b * Math.PI * 0.25) * 0.07; } },
  play_drum: { clips: 'drum_m', every: 10, body: 0.8, head: 0.6, arms: 0.4, legs: 0.6, big: 1.3, flip: false,
    fix: (Q, t, c) => { for (const s of [L_, R_]) { const h = clamp((Q.v[ARM0 + (s > 0 ? 0 : ARMN) + 1] - Q.B.sh.y) / Q.B.arm + 0.6, 0, 0.6); Q.wield(s, -0.3, -0.2 + h * 1.5, 1, 0, -1, 0.2).fist(s); } } },
  play_trumpet: life(['dance_easy_m1', 'dance_cool_m3', 'dance_salsa_2'], 0.6, { cap: 0.15, neck: 0.3 }),
  sit_drive: life('drive_m', 1, { cap: 0.15, addArms: 0.4, lim: 0.15, upper: true }),
  pull: life('pull_m', 1, { cap: 0.2, every: 8, addArms: 0.3, lim: 0.12, ok: c => !giant(c) }),
  tug: life('pull_m', 0.6, { cap: 0.12, ok: c => !c.pair }),
  push: life('push_m', 0.8, { cap: 0.15 }),
  bang_door: life('bang_m', 1, { cap: 0.2, addArms: 0.4, lim: 0.2 }),
  search: { clips: 'search_m', body: 0.6, head: 0.6, arms: 0.4, legs: 0.8 },
  sweep_floor: life('stir_m', 0.6, { cap: 0.12 }),
  ride: life('drive_m', 0.5, { cap: 0.1, upper: true }),
  sit_floor: life(['listen_seat'], 0.8, { cap: 0.15, upper: true, trunk: 0 }),
  kneel: life(['listen_calm'], 0.6, { cap: 0.12, upper: true, trunk: 0.5 }),
  crouch: life('fear_m', 0.5, { cap: 0.12, still: true }),
  think: life(['listen_calm'], 0.7, { cap: 0.12, ok: c => !c.a.data?.shave }),
  beg: life('fear_m', 0.6, { cap: 0.12 }),
  read: life(['listen_calm'], 0.6, { cap: 0.1 }),
  hover: life(['listen_warm_f', 'listen_calm_f'], 0.6, { cap: 0.12, upper: true, addArms: 0.3, lim: 0.12, ok: c => !c.pair }),

  // ---- down and up
  knockdown: { kind: fall, clips: c => (fighting(c) ? ['fall_back3', 'fall_back1'] : ['fall_back1']), hit: 0.5, bounce: 1.2, fling: 0.7 },
  launched: { kind: fall, clips: c => (c.lifted || fighting(c) ? ['fall_back3'] : ['fall_back3', 'fall_back1']), hit: 0.62, air: true, bounce: 1.6, fling: 0.6 },
  ko: { kind: fall, clips: ['fall_back2', 'fall_back1'], hit: 0.55, early: 'dizzy' },
  collapse: { kind: fall, clips: ['fall_slow', 'fall_back2'], hit: 0.72, rate: 4, bounce: 0.6, curve: 1.1 },
  faint: { kind: fall, clips: ['fall_back1'], hit: 0.7, lead: 0.3, keep: true, early: 'dizzy', bounce: 0.6, flip: false,
    // The back of the hand stays at the brow.
    fix: (Q, u, c, k, S, down) => { Q.atMouth(R_, 0.3, 1.6, 0.4, -1, 0.2, 0, 0, 0, 1); Q.elbow(R_, 1, 0.1 * (1 - down), 0.2 * (1 - down)); } },
  ko_front: { kind: fall, clips: ['fall_front1', 'fall_front2'], hit: 0.6, lead: 0.12, keep: true, curve: 1.2, rate: 4.5 },
  trip: { kind: fall, clips: ['fall_front3'], hit: 0.6, early: 'shock', tail: 1 },
  get_up: { kind: rise, clips: c => (c.front ? 'rise_front' : (c.dur || 2) < 1 ? ['rise_back3'] : c.B.short > 0.4 ? ['rise_back1', 'rise_back3'] : ['rise_back1', 'rise_back2', 'rise_back3']) },
  knocked_out: { kind: lain, clips: ['fall_back1', 'fall_back2', 'fall_back3'] },
};
// Hammering keeps its authored stroke.
const HAMMER = life('hammer_m', 1.2, { cap: 0.2, flip: false });

export function attach(LIB) {
  for (const n in SHOWS) {
    const d = LIB[n], E = SHOWS[n]; if (!d) continue;
    const run = E.kind || (d.kind === 'loop' ? cycle : shot);
    d.show = E; d.perform = (P, t, u, c, base) => (T.on.perform ? run(E, d, P, t, u, c, base) : base(d, P, t, u, c));
    if (d.info.upper && (E.legs ?? 1) > 0 && !E.kind) d.grounded = true;
  }
  const w = LIB.work.perform;
  LIB.work.perform = (P, t, u, c, base) => (T.on.perform && c.prop ? cycle(HAMMER, LIB.work, P, t, u, c, base) : w(P, t, u, c, base));
  // A musician handed a trumpet plays it.
  LIB.play_drum.alt = c => (c.prop === 'trumpet' ? 'play_trumpet' : null);
}
export const PERFORMED = Object.keys(SHOWS);
export { REPERTOIRE };

// Seconds after which a performed loop comes round again, for baking. Pins the clip on c.
export function periodOf(d, c) {
  const E = d.show; if (!E || !T.on.perform || !T.on.mocap || (E.ok && !E.ok(c))) return 0;
  const sd = seedOf(c);
  if (E.kind === dance) { const L = repertoire(c, E.party); if (!L) return 0; const k = L[sd % L.length]; c.force = k.name; c.baked = true; return spanOf(k, c.bps || 2) / (c.bps || 2); }
  if (E.kind) return 0;
  const L = pool(specOf(E, c), c.st.fem); if (!L) return 0;
  const k = L[Math.floor(hash(sd) * L.length) % L.length]; c.force = k.name; c.baked = true;
  return k.dur;
}
