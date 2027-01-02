// Keyframed choreography: sampling, mirroring and the measurements the
// combat core needs (contact spacing and the paths of paired moves).
import { Pose, TI } from './anim.js';
import { REF_RIG, LIMBS, mirror, otherSide, REF_H } from './rig.js';
import { qmul, qaxis, qrot, add, sub, mix3, len } from './math.js';
import { STANCES, STRIKES, REACTIONS, FALLS, MOTIONS, PAIRS } from './choreo.js';

const D2R = Math.PI / 180;
export const EASE = {
  lin: t => t, io: t => t * t * (3 - 2 * t), in: t => t * t, out: t => 1 - (1 - t) * (1 - t),
  snap: t => 1 - (1 - t) ** 3, whip: t => t * t * t, hold: () => 0,
};
// Where a blow lands on a 1.8 m body: [bone, offset in that bone's axes, depth].
export const AIM = {
  head: ['head', [0, 0.07, 0.04], 0.11], chest: ['upperChest', [0, 0.04, 0.04], 0.13], gut: ['spine', [0, 0.06, 0.04], 0.13],
  legs: ['shinL', [0, -0.05, 0], 0.08], neck: ['neck', [0, 0, 0], 0.07], hips: ['hips', [0, 0, 0], 0.12], back: ['upperChest', [0, 0.02, -0.1], 0.04],
};
const BONE = { elbowL: 'foreArmL', elbowR: 'foreArmR', kneeL: 'shinL', kneeR: 'shinR' };
export const boneOf = n => BONE[n] ?? n;
/** How far past the joint the striking surface lies. */
export const reachOf = n => (n.startsWith('hand') || n === 'both' ? 0.07 : n.startsWith('foot') ? 0.05 : 0.05);

const key = k => (Array.isArray(k) ? { t: k[0], p: k[1], ...(typeof k[2] === 'string' ? { e: k[2] } : k[2] ?? {}) } : k);
const isNum = Number.isFinite;

const vec = v => Array.isArray(v) && v.length >= 2 && v.length <= 3 && v.every(isNum);
/** Reject malformed pose descriptions written by hand. */
export function checkPose(p, what) {
  const no = k => { throw new Error(`${what}: "${k}" is malformed (see Choreography in the guide)`); };
  for (const k of ['at', 'body', 'bend', 'lean', 'look', 'neck', 'pL', 'pR']) if (p[k] !== undefined && !vec(p[k])) no(k);
  for (const k of ['wL', 'wR', 'fl', 'fr', 'yl', 'yr']) if (p[k] !== undefined && !isNum(p[k])) no(k);
  for (const k of ['eL', 'eR', 'kl', 'kr']) if (p[k] !== undefined && !vec(p[k]?.c ?? p[k])) no(k);
  for (const k of ['L', 'R', 'l', 'r']) {
    const s = p[k]; if (s === undefined || vec(s)) continue;
    const dirs = s?.d ?? s?.g;
    if (dirs ? !(Array.isArray(dirs) && dirs.length && dirs.every(vec)) : !vec(s?.c ?? s?.o ?? s?.m ?? s?.w)) no(k);
  }
  if (p.fist !== undefined && !isNum(p.fist) && !vec(p.fist)) no('fist');
  return p;
}

/** Normalise a list of keys. Rotation channels carry over until changed. */
export function track(keys, poses = {}, what = 'clip') {
  if (!Array.isArray(keys) || !keys.length) throw new Error(`${what} needs a list of keys`);
  let spin = 0, flip = 0, tilt = 0, last = -Infinity;
  return keys.map(key).map(k => {
    if (!k || !isNum(k.t)) throw new Error(`${what}: every key needs a time`);
    if (k.t < last) throw new Error(`${what}: keys must be in time order`);
    last = k.t;
    let p = typeof k.p === 'string' ? poses[k.p] : k.p;
    if (p && p.base) { const b = poses[p.base]; if (!b) throw new Error(`${what}: unknown pose "${p.base}"`); p = { ...b, ...p }; }
    if (!p || typeof p !== 'object') throw new Error(`${what}: unknown pose "${k.p}"`);
    checkPose(p, what);
    if (k.e !== undefined && !EASE[k.e]) throw new Error(`${what}: unknown easing "${k.e}" (try ${Object.keys(EASE).join(', ')})`);
    spin = k.spin ?? spin; flip = k.flip ?? flip; tilt = k.tilt ?? tilt;
    if (!isNum(spin) || !isNum(flip) || !isNum(tilt)) throw new Error(`${what}: spin, flip and tilt are degrees`);
    return { t: k.t, p, e: EASE[k.e] ?? EASE.io, spin, flip, tilt };
  });
}

const bodyQ = (spin, flip, tilt) => qmul(qaxis(0, 1, 0, spin * D2R), qmul(qaxis(1, 0, 0, flip * D2R), qaxis(0, 0, 1, tilt * D2R)));
function turnBody(P, spin, flip, tilt) {
  if (!spin && !flip && !tilt) return P;
  const q = bodyQ(spin, flip, tilt);
  P.set(0, qmul(q, P.get(0)));
  if (spin) { const r = qrot(qaxis(0, 1, 0, spin * D2R), [P.root[0], 0, P.root[2]]); P.root[0] = r[0]; P.root[2] = r[2]; }
  return P;
}

/** Sample a track at time t into Pose `out`. Whole-body turns are folded into the hips. */
export function sample(tr, t, rig, out) {
  const n = tr.length;
  let i = 0; while (i < n - 1 && tr[i + 1].t <= t) i++;
  const a = tr[i], b = tr[Math.min(n - 1, i + 1)], A = rig.solve(a.p);
  out.copy(A);
  if (b === a || t <= a.t) return turnBody(out, a.spin, a.flip, a.tilt);
  const w = b.e(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))), B = rig.solve(b.p);
  out.blend(B, w);
  if (w > 0 && w < 1 && A.plant && B.plant) for (let s = 0; s < 2; s++) {
    const pa = A.plant[s], pb = B.plant[s];
    if (pa && pb) rig.reach(out, s ? 'footR' : 'footL', mix3(pa, pb, w), null, 1, true);
  }
  return turnBody(out, a.spin + (b.spin - a.spin) * w, a.flip + (b.flip - a.flip) * w, a.tilt + (b.tilt - a.tilt) * w);
}

/** A named point on a posed body, in rig space. */
export function pointOn(rig, P, name) {
  if (name === 'both') return mix3(rig.joint(P, 'handL'), rig.joint(P, 'handR'), 0.5);
  const A = AIM[name], i = TI[A ? A[0] : boneOf(name)];
  if (i === undefined) return rig.joint(P, 'chest');
  rig.fk(P, i + 1);
  return A ? add(rig.wp[i], qrot(rig.wq[i], A[1])) : rig.wp[i];
}

const mirrorTrack = tr => tr.map(k => ({ ...k, p: mirror(k.p), spin: -k.spin, tilt: -k.tilt }));
const LIMB_NAMES = ['handL', 'handR', 'footL', 'footR', 'elbowL', 'elbowR', 'kneeL', 'kneeR', 'both', 'head', 'chest'];
const checkLimb = (n, what) => { if (!LIMB_NAMES.includes(n)) throw new Error(`${what}: unknown limb "${n}" (try ${LIMB_NAMES.join(', ')})`); return n; };

/** Build a playable strike, reaction or motion clip. */
export function makeClip(name, d, poses) {
  const what = `animation "${name}"`, tr = track(d.keys, poses, what);
  const c = { name, keyed: true, limb: checkLimb(d.limb ?? 'handR', what), aim: d.aim ?? 'head', react: d.react, fall: d.fall, tr, start: tr[0].t, end: tr[tr.length - 1].t,
    air: !!d.air, loop: !!d.loop, alt: !!d.alt, hop: d.hop, hold: vec(d.hold) ? d.hold : null, toss: d.toss, tossAngle: d.tossAngle, lie: d.lie, def: d };
  if (!AIM[c.aim]) throw new Error(`${what}: unknown aim "${c.aim}" (try ${Object.keys(AIM).join(', ')})`);
  for (const k of ['contact', 'hop', 'toss', 'tossAngle']) if (d[k] !== undefined && !isNum(d[k])) throw new Error(`${what}: ${k} must be a number`);
  if (d.contact !== undefined || d.limb) {
    c.point = pointOn(REF_RIG, sample(tr, 0, REF_RIG, new Pose()), c.limb);
    // A little inside full extension, so the limb is still driving through at contact.
    c.contact = d.contact ?? +(Math.max(0.55, Math.min(1.4, c.point[2] + reachOf(c.limb) + AIM[c.aim][2] - 0.06))).toFixed(2);
  }
  return c;
}
export function mirrorClip(c, name = c.name + '~') {
  const m = { ...c, name, limb: otherSide(c.limb), tr: mirrorTrack(c.tr), react: c.react && flipName(c.react), fall: c.fall && flipName(c.fall), mirrored: !c.mirrored };
  if (c.point) m.point = [-c.point[0], c.point[1], c.point[2]];
  if (c.tossAngle) m.tossAngle = -c.tossAngle;
  return m;
}
export const flipName = n => (n.endsWith('~') ? n.slice(0, -1) : n + '~');

// ---------- paired clips ----------
const rotY = (v, deg) => { const a = deg * D2R, s = Math.sin(a), c = Math.cos(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
export function pathAt(path, u) {
  let a = path[0];
  if (u <= a.u) return a;
  for (let i = 1; i < path.length; i++) {
    const b = path[i];
    if (u <= b.u) { const w = EASE.io(Math.min(1, Math.max(0, (u - a.u) / Math.max(1e-4, b.u - a.u)))), o = { u }; for (const k of ['x', 'y', 'z', 'yaw', 'ax', 'ay', 'az', 'ayaw']) o[k] = a[k] + (b[k] - a[k]) * w; return o; }
    a = b;
  }
  return a;
}
/** Where one member of a pair stands in the pair frame. */
export const frameOf = (k, who) => (who === 'a' ? { o: [k.ax, k.ay, k.az], yaw: k.ayaw } : { o: [k.x, k.y, k.z], yaw: k.yaw });
export const toPair = (F, p) => add(F.o, rotY(p, F.yaw));
export const fromPair = (F, p) => rotY(sub(p, F.o), -F.yaw);

/**
 * Build a paired clip. Times are seconds from the moment the two meet.
 * path: [t, x, y, z, yaw, { a: [x, y, z, yaw], hit }] places the victim (and attacker).
 * grips: [who, limb, point, from, to] pin a limb of 'a' or 'v' to the other body.
 */
export function makePair(name, d, poses) {
  const what = `animation "${name}"`;
  if (!Array.isArray(d.path) || d.path.length < 2) throw new Error(`${what}: path needs at least two keys`);
  if (d.path.length > 64) throw new Error(`${what}: at most 64 path keys`);
  if (d.path.some(k => !k || typeof k !== 'object')) throw new Error(`${what}: path keys are [t, x, y, z, yaw]`);
  const raw = d.path.map(k => (Array.isArray(k) ? { t: k[0], x: k[1], y: k[2], z: k[3], yaw: k[4] ?? 180, ...(k[5] ?? {}) } : { x: 0, y: 0, z: 0.8, yaw: 180, ...k }));
  const dur = d.dur ?? raw[raw.length - 1].t;
  if (!(dur >= 0.1 && dur <= 10)) throw new Error(`${what}: dur must be 0.1..10 seconds`);
  let A = [0, 0, 0, 0], last = -1;
  const path = raw.map(o => {
    if (o.a) A = [o.a[0] ?? 0, o.a[1] ?? 0, o.a[2] ?? 0, o.a[3] ?? 0];
    if (![o.t, o.x, o.y, o.z, o.yaw, ...A].every(isNum)) throw new Error(`${what}: path keys are [t, x, y, z, yaw]`);
    if (o.t < last) throw new Error(`${what}: path keys must be in time order`);
    last = o.t;
    const lim = v => Math.max(-20, Math.min(20, v));
    return { u: Math.max(0, Math.min(1, o.t / dur)), x: lim(o.x), y: Math.max(0, lim(o.y)), z: lim(o.z), yaw: o.yaw, ax: lim(A[0]), ay: Math.max(0, lim(A[1])), az: lim(A[2]), ayaw: A[3], hit: o.hit ? 1 : 0 };
  });
  // Targets written in the shared frame become targets in each body's own.
  const local = (tr, who) => tr.map(k => {
    let p = k.p;
    for (const s of ['L', 'R', 'l', 'r']) if (p[s]?.w) {
      if (p === k.p) p = { ...p };
      p[s] = fromPair(frameOf(pathAt(path, k.t / dur), who), k.p[s].w);
    }
    return p === k.p ? k : { ...k, p };
  });
  const a = local(track(d.a, poses, what + '.a'), 'a'), v = local(track(d.v, poses, what + '.v'), 'v');
  if (d.grips !== undefined && !(Array.isArray(d.grips) && d.grips.every(Array.isArray))) throw new Error(`${what}: grips is a list of ["a"|"v", limb, point, from, to]`);
  const grips = (d.grips ?? []).map(g => {
    const [who, limb, on, from = 0, to = dur, other = 0] = g;
    if ((who !== 'a' && who !== 'v') || !LIMBS[limb] || !(AIM[on] || TI[boneOf(on)] !== undefined) || !isNum(from) || !isNum(to)) throw new Error(`${what}: grips are ["a"|"v", limb, point, from, to]`);
    return { who, limb, on, from, to, other };
  });
  const release = d.release ?? 'toss';
  if (!['toss', 'down', 'stand'].includes(release)) throw new Error(`${what}: release is toss, down or stand`);
  const hits = path.filter(k => k.hit).map(k => k.u * dur);
  return { name, pair: true, keyed: true, dur, recover: d.recover ?? Math.max(0.2, a[a.length - 1].t - dur), release, toss: d.toss ?? 2, tossAngle: d.tossAngle ?? 0, count: d.count ?? 1,
    react: d.react, fall: d.fall, lie: d.lie, path, a, v, grips, hits, start: a[0].t, limb: checkLimb(d.limb ?? 'handR', what), air: !!d.air, cam: d.cam, def: d,
    contact: len([path[0].x - path[0].ax, 0, path[0].z - path[0].az]) };
}
export function mirrorPair(c) {
  return { ...c, mirrored: true, limb: otherSide(c.limb), a: mirrorTrack(c.a), v: mirrorTrack(c.v), grips: c.grips.map(g => ({ ...g, limb: otherSide(g.limb), on: otherSide(g.on) })) };
}
export { REF_H };

// ---------- the library ----------
const BUILTIN = { ...STRIKES, ...REACTIONS, ...FALLS, ...MOTIONS, ...PAIRS };
export const isKeyed = d => !!d && typeof d === 'object' && !Array.isArray(d) && (Array.isArray(d.keys) || Array.isArray(d.path));
export const isStance = d => !!d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.at) && !d.keys && !d.path;
// Clips the animator relies on. They can be replaced by another keyed clip only.
const REQUIRED = new Set([...Object.keys(REACTIONS), ...Object.keys(FALLS), ...Object.keys(MOTIONS)]);
export const CHOREO_NAMES = { strikes: Object.keys(STRIKES), reactions: Object.keys(REACTIONS), falls: Object.keys(FALLS), motions: Object.keys(MOTIONS), pairs: Object.keys(PAIRS) };

/** Resolves names to keyed clips. `custom` is a pack's "anims" section. */
export class Choreo {
  constructor(custom = {}) {
    this.defs = { ...BUILTIN }; this.poses = { ...STANCES }; this.built = new Map(); this.custom = new Set();
    for (const [k, v] of Object.entries(custom || {})) {
      if (isKeyed(v)) { this.defs[k] = v; this.custom.add(k); }
      else if (isStance(v)) {
        if (v.base !== undefined && !Object.hasOwn(this.poses, v.base)) throw new Error(`stance "${k}": unknown pose "${v.base}"`);
        this.poses[k] = checkPose(v.base ? { ...this.poses[v.base], ...v } : v, `stance "${k}"`); this.custom.add(k);
      }
      else if (!REQUIRED.has(k)) delete this.defs[k]; // replaced by an older-style entry
    }
    for (const k of this.custom) if (this.defs[k]) this.get(k); // surface mistakes at load
  }
  has(n) { return typeof n === 'string' && Object.hasOwn(this.defs, n.endsWith('~') ? n.slice(0, -1) : n); }
  get(n) {
    if (!this.has(n)) return null;
    let c = this.built.get(n);
    if (c) return c;
    if (n.endsWith('~')) { const b = this.get(n.slice(0, -1)); c = b.pair ? mirrorPair(b) : mirrorClip(b, n); }
    else { const d = this.defs[n]; c = d.path ? makePair(n, d, this.poses) : makeClip(n, d, this.poses); }
    this.built.set(n, c);
    return c;
  }
  stance(n) { return this.poses[n] ?? STANCES.guard; }
}
let shared;
export const choreoFor = custom => (custom && Object.keys(custom).length ? new Choreo(custom) : (shared ??= new Choreo()));
