// Finds the partner in two-person moves and works out where the bodies meet.
import { clamp, angle } from '../core/math.js';
import { C, G, LEG0, LEGN } from './body.js';
import { V } from './skel.js';
import { ANIM as T } from './tuning.js';
import { styleOf } from './style.js';

const KIND = { hug: 'hug', kiss: 'kiss', dip_kiss: 'dip', dance_slow: 'slow', dance_ball: 'ball', hold_hands: 'hands', tug: 'tug', handshake: 'shake' };
const FITS = { hug: ['hug'], kiss: ['kiss', 'dip'], dip: ['kiss', 'dip', 'slow', 'ball'], slow: ['slow', 'ball', 'dip', 'kiss'], ball: ['slow', 'ball', 'dip', 'kiss'], hands: ['hands'], tug: ['tug'], shake: ['shake'] };
// One-sided moves the other person answers.
const ANSWER = { dip: 'dip_kiss', hug: 'hug', shake: 'handshake' };
const SEEK = new Set(['dip', 'kiss', 'hug', 'shake']);

const kindOf = a => KIND[a.move?.name] || KIND[a.pose] || (a.pose === 'hover' && a.char !== 'godmother' ? 'hands' : null);
const range = (a, kind) => Math.max(1.2, a.height * T.pairRangeBodies) * (kind === 'tug' ? 1.3 : 1);
const able = o => o.visible && !o.gone && o.rig === 'biped' && !o.mount && o.alive !== false;

function find(a, g, kind, any) {
  let best = null, bd = range(a, kind);
  for (const o of g.actors.values()) {
    if (o === a || !able(o)) continue;
    const dx = o.pos[0] - a.pos[0], dz = o.pos[2] - a.pos[2], d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(o.pos[1] - a.pos[1]) > a.height * 0.7) continue;
    if (Math.abs(angle(Math.atan2(dx, dz) - a.yaw)) > 1.2 && !(kind === 'hands' && beside(a, o))) continue;
    const k = kindOf(o);
    if (any ? o.height < a.height * 0.6 || o.height > a.height * 1.6 : !(k && FITS[kind].includes(k))) continue;
    if (a.pose === 'hover' && o.pose !== 'hover') continue;
    bd = d; best = o;
  }
  return best;
}
const beside = (a, o) => o.pose === 'hold_hands' && a.pose === 'hold_hands' && Math.abs(angle(o.yaw - a.yaw)) < 0.8;
const partner = (a, g, kind) => find(a, g, kind, false) || (SEEK.has(kind) ? find(a, g, kind, true) : null);

// Measurements of a partner, in this body's model units.
function other(me, o) {
  const e = me.reg.get(o), k = (o.size || 1) / (me.life.sc || 1), B = e?.B;
  if (B) return { front: B.front * k, sh: B.sh.y * k, shx: B.sh.x * k, mouth: B.mouth.y * k, mouthZ: B.mouth.z * k, hip: B.hip.y * k, arm: B.arm * k, wide: B.wide * k, H: B.H * k, leg: B.leg * k, up: (B.mouth.y - B.hip.y) * k, stout: B.stout };
  const H = o.height / (me.life.sc || 1);
  return { front: H * 0.08, sh: H * 0.8, shx: H * 0.11, mouth: H * 0.88, mouthZ: H * 0.06, hip: H * 0.53, arm: H * 0.3, wide: H * 0.1, H, leg: H * 0.47, up: H * 0.35, stout: 0 };
}
const leads = (a, o) => { const x = styleOf(a.char, a.look).lead, y = styleOf(o.char, o.look).lead; return x !== y ? x > y : a.height !== o.height ? a.height > o.height : a.uid < o.uid; };
const along = (O, k) => O.hip + (O.sh - O.hip) * k;
const GAP = { hug: 0.1, kiss: 0, dip: 0, slow: 0.2, ball: 0.4, hands: 0.75, shake: 0.8, tug: 1.3 };

// Fills c.pair and c.carrying. Returns a stand-in move when this body should answer someone else's.
export function pairUp(me, a, mv, g) {
  const c = me.c, B = me.B;
  c.pair = null; c.carrying = 0; c.load = null; c.loadOf = null; c.follow = false;
  if (!g?.actors || a.mount) return null;

  let kind = KIND[mv?.name] || kindOf(a), o = kind ? partner(a, g, kind) : null, answer = null;
  const open = !mv || KIND[mv.name] === 'kiss' || mv.name === 'struggle';
  for (const q of g.actors.values()) {
    // Someone in my arms?
    const s = q.mount?.on === a && q.mount.seat;
    if (s && (s === 'carry' || (Array.isArray(s) && s[2] > a.height * 0.15 && q.char === 'frog'))) {
      c.loadOf = q;
      c.carrying = Math.max(0.04 * B.H, (q.height * (q.height < a.height * 0.55 ? 0.25 : 0.2)) / (me.life.sc || 1));
      if (Array.isArray(s)) { const k = 1 / (me.life.sc || 1); c.load = [-s[0] * k, s[1] * k, s[2] * k]; }
    }
    // Answer a one-sided move aimed at me.
    const k = open && !answer && q.move && KIND[q.move.name];
    if (!k || !ANSWER[k] || q === a || !able(q) || (mv?.name === 'struggle' && k !== 'dip')) continue;
    if (Math.hypot(q.pos[0] - a.pos[0], q.pos[2] - a.pos[2]) > range(q, k) || partner(q, g, k) !== a) continue;
    const m = q.move;
    answer = Object.assign((me.answer ||= {}), { name: ANSWER[k], t: m.t, dur: m.dur, speed: m.speed, hold: m.hold, loop: m.loop, upper: false, fade: 0.25, seq: 1e6 + m.seq, ended: m.ended });
    kind = k; o = q;
  }
  if (!o) return null;

  const O = other(me, o), l = me.life.local(o.pos, [0, 0, 0]), d = Math.max(0.05, Math.hypot(l[0], l[2]));
  const p = (me.pairBuf ||= { hands: [[0, 0, 0], [0, 0, 0]] });
  const ok = kindOf(o), mutual = !!answer || (!!ok && FITS[kind].includes(ok)) || (!!ANSWER[kind] && !o.move);
  let lead = leads(a, o);
  if (kind === 'dip') { lead = !answer && (o.move?.name !== 'dip_kiss' || lead); c.follow = !lead; }
  const ux = l[0] / d, uz = l[2] / d, sx = uz, sz = -ux;
  const want = (B.front + O.front) + GAP[kind] * (B.arm + O.arm) * 0.5;
  const share = mutual ? 0.5 : 1, max = B.H * T.pairMaxShiftFrac * (mutual ? 0.6 : 1);
  const close = kind === 'tug' ? clamp((d - want) * share, 0, d > Math.max(B.H, O.H) ? 0 : max) : clamp((d - want) * share, -B.H * 0.08, max);
  const far = d - (mutual ? close : 0), mid = (close + far) / 2;
  const at = (i, f, y, s) => { const h = p.hands[i]; h[0] = ux * f + sx * s; h[1] = y; h[2] = uz * f + sz * s; };
  const shY = (B.sh.y + O.sh + l[1]) / 2, arm = (B.arm + O.arm) / 2;
  const side2 = kind === 'hands' && Math.abs(Math.atan2(ux, uz)) > 1.0 && beside(a, o);
  Object.assign(p, { kind, o, O, d, ux, uz, close: side2 ? 0 : close, far, mid, lead, mutual, share, max, y: l[1], yaw: Math.atan2(ux, uz), beside: side2, live: T.on.contact && !!me.reg.get(o)?.B });
  switch (kind) {
    case 'hands': case 'tug': {
      const y = kind === 'tug' ? shY - arm * 0.4 : Math.min(B.sh.y, O.sh + l[1]) - arm * 0.5, w = kind === 'tug' ? arm * 0.08 : Math.min(B.sh.x, O.shx) * 0.9;
      at(0, mid, y, w); at(1, mid, y, -w); break;
    }
    case 'shake': at(1, mid, shY - arm * 0.5, 0); at(0, mid, shY - arm * 0.5, 0); break;
    case 'ball': {
      const out = lead ? 1 : -1, w = Math.max(B.sh.x, O.shx) + arm * 0.55;
      at(out > 0 ? 0 : 1, mid, shY + arm * 0.05, out * w);
      if (lead) at(1, far - O.front * 0.1, along(O, 0.6) + l[1], -(O.wide + B.armR)); else at(0, far - O.front * 0.4, O.sh + l[1] + B.armR, O.shx * 0.9);
      break;
    }
    case 'slow': for (const s of [1, -1]) lead ? at(s > 0 ? 0 : 1, far - O.front * 0.2, along(O, 0.4) + l[1], s * (O.wide + B.armR)) : at(s > 0 ? 0 : 1, far - O.front * 0.5, O.sh + l[1] + B.armR, s * O.shx * 0.85); break;
    default: for (const s of [1, -1]) at(s > 0 ? 0 : 1, far + O.front * 0.2, along(O, kind === 'hug' ? 0.7 : 0.55) + l[1], s * (O.wide + B.armR * 0.8));
  }
  c.pair = p;
  return answer;
}

const tmp = V();
// Where this pose puts the mouth.
export function mouthOf(P) { const B = P.B; B.trunk(P.v); B.skull(P.v); return B.onHead(tmp, B.mouth.x, B.mouth.y, B.mouth.z); }
// Slide the posed body along the line to the partner so the mouth reaches `f` metres out.
export function meet(P, p, f, lim = p.max) {
  const m = mouthOf(P), k = clamp(f - (m.x * p.ux + m.z * p.uz), -P.B.H * 0.2, lim);
  slide(P, p.ux * k, p.uz * k); return k;
}
export function slide(P, x, z) {
  const v = P.v; v[C.hx] += x; v[C.hz] += z;
  for (let i = 0; i < 2; i++) { const g = LEG0 + i * LEGN; if (v[g + G.free] < 0.5) { v[g] += x; v[g + 2] += z; } }
}
// Reach for the shared hand points.
export function grasp(P, p, s = 0, w = 1) {
  if (p.live) w *= 0.5;
  for (const k of s ? [s] : [1, -1]) { const q = p.hands[k > 0 ? 0 : 1]; P.reach(k, q[0], q[1], q[2], w); }
}
// A point `f` along the line to the partner, `y` up and `s` to the left.
export const spot = (p, f, y, s = 0) => [p.ux * f + p.uz * s, y, p.uz * f - p.ux * s];
