// Biped animator: motion capture, authored acting, conversation, gaze, faces and lip sync.
import * as THREE from '../vendor/three.module.min.js';
import { BONES as ALL, PARENT, FINGERS, REQUIRED } from '../engine/rig.js';
import { CLIPS } from '../engine/vocab.js';
import { random, hash, follow, angle } from '../engine/math.js';
import { BONES, B, UPPER, LEGS, KEEP, ARMS, ARM, LEG, Pose, Skeleton, decode, merge, meanOf, sample, euler } from './pose.js';
import { Poser, clamp, sm, mix } from './poser.js';
import { DEFS, ALIAS, SWAP, SPARE } from './clips.js';
import { PERFORMED } from './performed.js';
import { fitHands, ease as easeBend, REF } from './fit.js';
import { CLIP_INFO } from './info.js';
import { measureShape } from './shape.js';
import { PUPPETS, contact } from './contact.js';
import { warpBlow, coming, sense, give, BRAWL_FEEL } from './brawl.js';
import { ACTING, REST, MOOD, FACE_MOOD, MANNER, ONE_HAND, REACT, habitsOf, planBeats, stressAt } from './acting.js';
import { bear, handsTaken, planOf, borneDef, seat, borne, brace, freeHand, remember, swingUp, letGo, carryBeast } from './burden.js';
import { GAIT, gaitsFor, steer, travel, momentum } from './gait.js';
import { IDLE, FIDGET, FIDGETS as BUSINESS, restOver, changeRest, shiftWeight, breathe, lockFeet } from './idle.js';
import { GESTURES as beatDef, single, aloft, chooseTalk, seatedTalk, listenTo, talkGain, accent, wander, faceGain, backchannel, headLife, toward, turnLying, Over, HEARD_FACE } from './converse.js';

export { decode, merge };

export const FEEL = {
  fadeSec: 0.22, stanceFadeSec: 0.35, fightFadeSec: 0.06, speedRate: 12, moveRate: 10,
  leanRad: 0.1, bankRad: 0.16, landDip: 0.12, lookRate: 7, lookYawMax: 1.25, lookPitchMax: 0.6,
  talkInRate: 5, talkOutRate: 2.5, faceRate: 9, footIkM: 18, farM: 45,
  stockyWalk: 1.35, walkLookYawMax: 0.85,
  reachLeanRad: 0.5, reachDip: 0.3, reachStep: 0.2, reachGiveUp: 2.2,
  fitM: 22, gazeKeep: 0.6, legsIn: 0.8,
  kissRangeM: 2.4, kissRise: 0.07, kissShare: 0.62, kissGap: 0.14,
};

const info = n => CLIP_INFO[n] || CLIPS[n];
// Performed motion stands in for authored clips wherever it exists.
const LIVE = { ...DEFS }; for (const n in PERFORMED) LIVE[n] = { ...PERFORMED[n], was: DEFS[n], perf: true };
export const defOf = n => LIVE[n] || LIVE[ALIAS[n]] || DEFS[n] || null;

const BEAT_META = { dur: 1, hit: 0.3, loop: false }, BEAT_AT = { dur: 1, hit: 0.3, loop: false };
// Which hand stays free to gesture in stances that otherwise hold still, and stances that speak with the body.
const FREE = { carry_shoulder: 'L', ride: 'R', offer: 'L', kneel: 'R', lean: 'R', strut: 'B', sit_ground: 'B', sit_edge: 'B' };
const RECLINED = new Set(['stargaze', 'lie']);
// Light things in the hand go along with a gesture.
const LIGHT = new Set('deed page scroll card'.split(' '));
const TRUNK = BONES.map((b, i) => (i > 0 && i < 6 ? 1 : 0));
const ARMS_ONLY = BONES.map((b, i) => (i >= 6 && i < 14 ? 1 : 0));
const MASKS = { G: LEGS, T: TRUNK, H: BONES.map((b, i) => (i === 4 || i === 5 ? 1 : 0)),  R: ARMS.R, L: ARMS.L, B: ARMS_ONLY, A: BONES.map(() => 0), U: UPPER, u: BONES.map((b, i) => (i < 6 ? UPPER[i] : ARMS.R[i])) };

const GRIPS = {};
for (const [k, list] of Object.entries({
  upright: 'torch candle mug tankard milk_glass bouquet sunflower flower wand earwax_candle balloon_toad balloon_snake web_candy mirror_hand skewer',
  weapon: 'sword axe dagger rolling_pin stick branch spoon ladle', pole: 'pitchfork spear broom', bow: 'bow', gun: 'crossbow',
  hang: 'lantern sack_small helmet', two: 'chair accordion', shield: 'shield', read: 'book page scroll deed card',
})) for (const m of list.split(' ')) GRIPS[m] = k;
export const gripOf = (id, obj) => (id ? obj?.userData?.grip || GRIPS[id] || 'small' : null);

const VIS = { a: 'A', e: 'E', i: 'I', y: 'I', o: 'O', u: 'U', w: 'U', m: 'M', b: 'M', p: 'M', f: 'F', v: 'F', l: 'L', t: 'L', d: 'L', n: 'L' };

const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const v1 = V3(), v2 = V3(), v3 = V3(), q1 = Q(), q2 = Q(), q3 = Q(), inv = new THREE.Matrix4();
const HEADMASK = BONES.map(b => (b === 'neck' || b === 'head' ? 1 : b === 'chest2' ? 0.3 : 0));
const TALKWALK = BONES.map((b, i) => (UPPER[i] ? (i < 4 ? 0.4 : 1) : 0));

export const PACKS = ['assets/anim/clips.bin', 'assets/anim/acts.bin'];
export async function loadLibrary(assets) { return merge(...await Promise.all(PACKS.map(async (p, i) => { try { return await decode(await assets.bytes(p)); } catch (e) { if (!i) throw e; console.warn('anim', p, e); return null; } }))); }

export async function createAnimator(R, lib) {
  lib ||= await loadLibrary(R.assets).catch(e => { console.error('anim', e); return null; });
  return {
    lib, clips: Object.keys(DEFS),
    async preload() {},
    bind(fig, actor) {
      const own = () => { const c = carryBeast(fig); return { update: (dt, a, ctx) => c.update(dt, a, ctx), reset: () => c.reset(), dispose() {} }; };
      const ready = () => lib && fig.bones && REQUIRED.every(n => fig.bones[n]);
      if (fig.animate) return own();
      if (ready()) return new Puppet(lib, fig, actor, R);
      // Figures may fill in their skeleton after creation.
      let real = null;
      return {
        update(dt, a, ctx) {
          real ||= fig.animate ? own() : ready() ? new Puppet(lib, fig, actor, R) : null;
          if (real) return real.update(dt, a, ctx);
          fig.setFace?.({ [a.face]: a.faceW }); fig.setMouth?.(a.mouth, a.line?.viseme, a.line?.lips || null);
        },
        reset() { real?.reset(); }, dispose() { real?.dispose(); },
      };
    },
  };
}

// Bind positions in the space of the hips' parent.
function measure(fig) {
  const J = {}, rest = n => fig.rest?.[n] || fig.bones[n].position;
  for (const n of ALL) {
    const b = fig.bones[n]; if (!b) continue;
    const r = rest(n), v = new THREE.Vector3(r.x ?? r[0], r.y ?? r[1], r.z ?? r[2]);
    // Fold in any helper nodes between this bone and its rig parent.
    const p = PARENT[n];
    if (p) for (let o = b.parent; o && o !== fig.bones[p] && o !== fig.root; o = o.parent) v.applyQuaternion(o.quaternion).multiply(o.scale).add(o.position);
    J[n] = p && J[p] ? [J[p][0] + v.x, J[p][1] + v.y, J[p][2] + v.z] : [v.x, v.y, v.z];
  }
  for (const s of 'LR') if (!J['toe' + s]) { const f = J['foot' + s]; J['toe' + s] = [f[0], f[1] * 0.25, f[2] + f[1] * 1.4]; }
  return J;
}

class Puppet {
  constructor(lib, fig, a, R) {
    this.lib = lib; this.fig = fig; this.R = R; this.actor = a; PUPPETS.set(a, this);
    const I = a.info || fig.info || {};
    this.S = new Skeleton(measure(fig), { girth: fig.girth, body: fig.body, info: I });
    try { this.S.fit(measureShape(fig, this.S, fig.def?.model ? `${fig.def.model}|${fig.meshes?.length}` : null)); } catch (e) { console.warn('anim: shape', e); }
    this.bones = BONES.map(n => fig.bones[n] || null);
    this.fingers = ['L', 'R'].map(s => FINGERS.map(f => [1, 2, 3].map(i => fig.bones[f + i + s]).filter(Boolean)));
    this.style = fig.style || (I.build === 'ogre' || I.build === 'big' ? 'ogre' : I.build === 'f' ? 'f' : /short|round|tiny|child/.test(I.build) ? 'short' : 'm');
    this.rand = random(hash(String(a.id) + (a.seed ?? 0)));
    this.seed = this.rand();
    this.habits = habitsOf(a.who, this.style); this.acting = random(hash('act' + a.id) ^ (a.seed ?? 0));
    this.rest = { name: this.habits[Math.floor(this.acting() * this.habits.length) % this.habits.length], w: 0, left: mix(...ACTING.restSec, this.acting()), next: null, n: 0, was: null, x: 1 };
    this.mood = null; this.moodLeft = 0; this.bearing = [0, 0, 0, 0, 0]; this.tiltSide = this.acting() < 0.5 ? -1 : 1;
    this.beats = []; this.beatT = 0; this.beatW = 1; this.heard = null; this.react = null; this.lastBeat = null;
    this.base = new Pose(); this.cur = new Pose(); this.from = new Pose(); this.A = new Pose(); this.Bp = new Pose(); this.C = new Pose(); this.out = new Pose();
    this.poser = new Poser(this.S);
    this.c = { g: this.S.girth, fem: this.style === 'f', nimble: a.who === 'fiona' && this.style === 'f' || a.who === 'peterpan', style: this.style, who: a.who, seed: this.seed, skirt: this.S.skirt, heavy: this.S.girth > 0.6 || this.S.broad > 0.4, phase: 0, seat: 0, seatH: 0, h: 0.45, gaze: null, held: null, grip: null, moving: false, mounted: false, src: null };
    const pick = l => l[Math.floor(this.seed * l.length) % l.length];
    this.idle = this.style === 'f' ? pick(['idleF', 'idle2F']) : pick(['idle', 'idle2', 'idle3']);
    this.gaits = gaitsFor(this, a.who);
    this.face = {}; this.faceOut = {}; this.gazeV = V3();
    this.reset();
  }
  reset() {
    Object.assign(this, { fresh: true, t: this.seed * 20, speed: 0, move: 0, phase: this.seed, key: '', fade: 1, fadeT: 0.2, talkW: 0, talkClip: 'say', talkT: this.seed * 5, talkHold: 0,
      lookY: 0, lookP: 0, lookW: 0, lean: 0, bank: 0, dip: 0, dipV: 0, airW: 0, wasAir: false, fallV: 0, yaw: null, blinkT: 1 + this.seed * 3, mouth: 0, idleT: 0, fidget: null, fidgetAt: mix(...IDLE.fidgetSec, this.rand()),
      squash: 0, line: null, acc: 0, footY: [0, 0], strafe: 0, back: 1, reachW: { L: 0, R: 0 }, reachP: { L: V3(), R: V3() }, reachN: { L: V3(), R: V3() }, reachG: { L: null, R: null }, stoop: [0, 0, 0, 0], loadW: 0, load: null, gripW: { L: 0, R: 0 }, prev: null, stanceT: 0, stance: null, vis: 'A', visI: -1 });
    this.beats = []; this.react = null; this.over ||= new Over(); this.waved = { L: 0, R: 0 }; this.over.clear(); this.voice = null; this.away = null; this.seat = null; this.turns ||= 0; this.linger = 0; this.weight = null; this.locks = null; this.way = null; this.mom = null; this.fall = null; this.drift = 0; this.wasStill = false; this.moodWalkW = 0; this.breath = null; this.exert = 0; if (this.rest) { this.rest.was = null; this.rest.x = 1; } this.hearFace = null; this.hearW = 0;
  }
  dispose() { if (PUPPETS.get(this.actor) === this) PUPPETS.delete(this.actor); }

  // Where two people kissing meet, worked out alike by both from their rest poses.
  partner(a, space) {
    let o = null, best = FEEL.kissRangeM;
    for (const b of a.g.actors.values()) {
      if (b === a || !b.visible || b.act?.clip !== 'kiss' || !PUPPETS.has(b)) continue;
      const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], d = Math.hypot(dx, dz);
      if (d < best && d > 0.1 && (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d > 0.6) { best = d; o = b; }
    }
    if (!o) return null;
    const other = PUPPETS.get(o), os = other.bones[0].parent || other.fig.root;
    space.updateWorldMatrix(true, false); os.updateWorldMatrix(true, false);
    const rest = (S, m) => { const h = S.J[B.head]; return new THREE.Vector3(0, h.y + S.mouth.y, h.z + S.mouth.z).applyMatrix4(m); };
    const me = rest(this.S, space.matrixWorld), them = rest(other.S, os.matrixWorld);
    const k1 = space.matrixWorld.getMaxScaleOnAxis() || 1, k2 = os.matrixWorld.getMaxScaleOnAxis() || 1;
    // The taller one stoops most of the way; the other rises onto their toes.
    const tall = me.y >= them.y, [hi, lo, hs, ls] = tall ? [me, them, this.S.leg * k1, other.S.leg * k2] : [them, me, other.S.leg * k2, this.S.leg * k1];
    const diff = hi.y - lo.y, rise = Math.min(diff / 2, ls * FEEL.kissRise), y = lo.y + rise;
    const share = mix(0.5, FEEL.kissShare, clamp(diff / (hs * 0.3)));
    const meet = hi.clone().lerp(lo, share); meet.y = y;
    const tilt = Math.atan2(diff, Math.max(0.3, Math.hypot(hi.x - lo.x, hi.z - lo.z) + hs * 0.6)) * 0.8;
    inv.copy(space.matrixWorld).invert();
    const O = other.S, r = k2 / k1, put = (x, yy, z) => new THREE.Vector3(x, yy, z).applyMatrix4(os.matrixWorld).applyMatrix4(inv);
    const at = put(0, 0, 0), fwd = put(0, 0, 1).sub(at).normalize();
    return {
      meet: meet.applyMatrix4(inv), tall, tilt: tall ? tilt : -tilt, gap: this.S.headR * FEEL.kissGap, at, fwd,
      // A point on the partner's trunk: h from hips (0) to shoulders (1), a around from their front toward my left.
      on: (h, ang, side, pad = 0) => {
        const yy = mix(O.hipY, O.J[B.armL].y, h), [w, f, b] = O.row(yy), cz = (f + b) / 2 + O.J[0].z, rz = (f - b) / 2;
        return put(-side * Math.sin(ang) * (w + pad / r), yy, cz + Math.cos(ang) * (rz + pad / r));
      },
    };
  }

  clip(name) {
    const C = this.lib.clips, own = this.c.heavy ? 'H' : this.c.fem ? 'F' : '';
    if (own) { const m = /^(.*)_\d$/.exec(name), o = C[name + own] || (m && C[m[1] + own]); if (o) return o; }
    return C[name] || (name.endsWith('2') && this.c.fem && C[name.slice(0, -1) + 'F']) || null;
  }
  srcOf(d, n = 0) {
    let s = typeof d.src === 'function' ? d.src(this.c) : d.src;
    if (Array.isArray(s)) s = s[(n + Math.floor(this.seed * 7)) % s.length];
    return s ? this.clip(s) || this.lib.clips[s.replace(/2$/, '')] || null : null;
  }
  take(c, t, P, fit) {
    const S = this.S; S.adapt(sample(this.lib, c, t, P, S));
    if (fit) { if (fit.bend !== 0) easeBend(S, P); if (!this.far) fitHands(S, P, c, t, fit === true ? undefined : fit); }
    if (S.proud > 0) {
      // Big heads keep their faces up: soften the forward bow of captured motion.
      S.fk(P, 0, 6); v1.set(0, 0, 1).applyQuaternion(S.W[B.head]); const up = v2.set(0, 1, 0).applyQuaternion(S.W[0]).y;
      if (up > 0.7 && v1.y < -0.1) { const k = (Math.asin(Math.min(1, -v1.y)) - 0.1) * 0.7 * S.proud; P.add(B.neck, -k * 0.4); P.add(B.head, -k * 0.6); }
    }
    return P;
  }

  // Evaluate a definition into P. u: 0..1 for one-shots, t: seconds.
  evalDef(d, meta, P, t, u, n, under, loop) {
    const c = this.c; c.n = n; const src = this.srcOf(d, n);
    if (!src && d.was) return this.evalDef(d.alt || d.was, meta, P, t, u, n, under, loop);
    if (d.life) {
      // The authored pose, with the restlessness of a performed one.
      this.evalDef(d.was, meta, P, t, u, n, under, loop);
      const touched = this.poser.touched; this.enliven(P, src, t, d.life); c.src = src; this.poser.touched = touched;
      return P;
    }
    c.src = src; c.h = clamp(meta.hit / meta.dur, 0.1, 0.9);
    if (src) {
      let [t0, t1] = d.t || [0, src.d]; t1 = Math.min(t1, src.d); if (t0 >= t1) t0 = 0;
      let st;
      if (loop) st = src.l && !d.t ? t * (d.rate || 1) : t0 + ((t * (d.rate || 1)) % Math.max(0.01, t1 - t0));
      else if (src.h !== undefined || d.hit !== undefined) {
        const h = clamp(d.hit ?? src.h, t0 + 0.01, t1 - 0.01);
        st = u < c.h ? mix(t0, h, u / c.h) : mix(h, t1, (u - c.h) / (1 - c.h));
      } else st = mix(t0, t1, u);
      c.st = st; this.take(src, src.l && d.t ? Math.min(st, src.d - 1e-3) : st, P, d.perf ? d.fit ?? true : d.fit);
      if (d.aim) this.aim(P, d.aim, sm(0.1, c.h * 0.8, u) * (1 - sm(0.7, 0.95, u)));
      else if (this.swing) { toward(this, P, 'R', this.swing); if (d.lay === 'B') toward(this, P, 'L', this.swing); }
      if (d.face) { const F = typeof d.face === 'function' ? d.face(u, t, c) : d.face; if (F) { this.wantFace = F[0]; this.wantFaceW = F[1] ?? 1; this.wantMouth = Math.max(this.wantMouth, F[2] || 0); } }
      if (d.floor) this.onFloor(P, d.floor, u);
      else if (src.lie) this.settleOn(P, src.lie);
      else if (d.seat) {
        const k = d.seat === 'in' ? sm(0.2, 0.9, u) : d.seat === 'out' ? 1 - sm(0.1, 0.7, u) : 1;
        const natural = (src.l ? 0.65 : 0.59) * this.S.unit;
        P.h.y += (c.seatH + 0.1 * this.S.leg - natural) * k;
      }
      if (d.lie && this.S.girth > 0.3 && !this.S.shape) P.h.y += this.S.deep * 0.5 * this.S.girth;
    } else if (d.keep && under) P.copy(under);
    else { this.take(this.lib.clips[this.idle], this.t, P); if (!d.keep) { P.h.x = this.S.J[0].x; P.h.z = this.S.J[0].z; } }
    if (d.mix && src) {
      const keep = [this.wantFace, this.wantFaceW, this.wantMouth], D = this.D ||= new Pose();
      this.evalDef(d.was, meta, D, t, u, n, under, loop); c.src = src; [this.wantFace, this.wantFaceW, this.wantMouth] = keep;
      const m = typeof d.mix === 'function' ? d.mix(c, u) : d.mix; P.blend(D, m, d.mixMask ? MASKS[d.mixMask] : null);
    }
    if (d.fn) {
      const p = this.poser.begin(P, c);
      d.fn(p, loop ? (t / meta.dur) % 1 : u, t, c);
      this.note(p, 1);
    }
    return P;
  }
  // life: { k, arms, legs, hips } scales of the motion added to each part.
  enliven(P, src, t, L, w = 1) {
    const M = meanOf(src), D = sample(this.lib, src, t * (L.rate || 1), this.E ||= new Pose(), REF), k = L.k ?? 1;
    for (let i = 0; i < BONES.length; i++) {
      const s = (i === 0 ? L.hips ?? 0 : i >= 14 ? L.legs ?? 0 : i >= 6 ? L.arms ?? k * 0.6 : k) * w; if (!s) continue;
      q1.copy(M.q[i]).invert().premultiply(D.q[i]);
      q2.identity().slerp(q1, Math.min(1, s)); if (s > 1) q2.multiply(q3.identity().slerp(q1, Math.min(1, s - 1)));
      P.q[i].premultiply(q2);
    }
    if (L.hips) { v1.copy(D.h).sub(v2.set(0, REF.lift, 0).applyQuaternion(D.q[0])).divideScalar(REF.unit).sub(M.h); P.h.addScaledVector(v1, L.hips * this.S.unit); }
  }
  // Bodies sitting or lying on the floor, or on whatever `seat` raises them to.
  onFloor(P, how, u) {
    const S = this.S, c = this.c, k = how === 'in' ? sm(0.2, 0.8, u) : how === 'out' ? 1 - sm(0.2, 0.8, u) : 1;
    const want = how === 'lie' ? S.rest : how === 'front' ? S.front * (S.shape ? 0.85 : 1) : S.seatDrop + S.lift;
    const base = (how === 'lie' || how === 'front' ? 0.13 : 0.14) * S.unit + S.lift;
    P.h.y += (c.seat + Math.max(0, want - base)) * k;
  }
  // Bodies going down or getting up rest on their own bulk once low.
  settleOn(P, how) {
    const S = this.S, k = 1 - sm(0.2, 0.65, P.h.y / S.unit); if (k <= 0) return;
    const want = how === 'front' ? S.front * (S.shape ? 0.85 : 1) : S.rest;
    P.h.y += Math.max(0, want - (0.13 * S.unit + S.lift)) * k;
  }
  // Swing a pointing arm toward what the actor looks at.
  aim(P, s, w) {
    if (w <= 0.01) return;
    const S = this.S.fk(P, 0, 14), i = ARM[s][1];
    v1.subVectors(S.P[ARM[s][3]], S.P[i]).normalize();
    if (this.c.gaze) v2.subVectors(this.c.gaze, S.P[i]).normalize(); else { v2.set(s === 'L' ? 0.08 : -0.08, 0.02, 1).normalize(); w *= 0.7; }
    if (v2.z < 0.2) { v2.z = 0.2; v2.normalize(); }
    q1.setFromUnitVectors(v1, v2); q2.identity().slerp(q1, w * 0.85); S.spin(P, i, q2);
  }
  note(p, w) { if (p.face) { this.wantFace = p.face; this.wantFaceW = p.faceW * w; } if (p.mouth) this.wantMouth = Math.max(this.wantMouth, p.mouth * w); if (p.squash) this.wantSquash = p.squash * w; }

  // ------------------------------------------------------------ locomotion
  loco(P, dt, a, d) {
    const S = this.S, c = this.c, v = this.speed / S.stride;   // hip heights per second
    const only = typeof d.gait === 'string' ? this.clip(d.gait) : null;
    // Short legs under a big body still walk at a walking pace.
    const pick = this.family === 'strut' ? v : v / mix(1, FEEL.stockyWalk, clamp((S.torso / S.unit - 0.65) / 0.3));
    let stride = 1, cyc = 1;
    if (this.move > 0.01) {
      if (this.wasStill && !only) this.phase = GAIT.startPhase;
      if (only) { this.take(only, this.phase * only.d, this.A, d.perf ? d.fit ?? true : undefined); stride = only.v * only.d; cyc = only.d; }
      else [stride, cyc] = travel(this, v, pick, this.A, dt, a.f?.def || a.data?.still ? null : (!a.line && FACE_MOOD[a.face]) || this.mood);
      const rate = Math.min(v / stride, (only ? 2.2 : GAIT.maxRate) / cyc);
      this.phase = (this.phase + dt * Math.max(rate, this.move > 0.05 ? 0.5 : 0) * (only ? this.back : 1) + 1) % 1;
    }
    this.wasStill = this.move <= 0.01; c.phase = this.phase;
    const idle = d.idle ? this.clip(d.idle) : this.lib.clips[a.data?.idle] || this.lib.clips[this.idle];
    this.take(idle, this.t, P);
    const acts = !d.idle && !d.fn && !d.perf && d !== BEARING && !a.data?.still;
    if (acts && this.move < 0.99) { restOver(this, P, 1); if (!this.far) shiftWeight(this, P, dt, 1 - this.move); }
    if (this.talkW > 0.01 && !d.idle && this.move < 0.99) this.talkLayer(P, 1, acts && this.rest.w > 0.01 && REST[this.rest.name].keep ? this.restMask() : null);
    if (this.move > 0.01) {
      if (this.talkW > 0.01 && !d.idle) { this.take(this.clip(this.talkClip) || this.lib.clips.say, this.talkT, this.Bp, TALK_FIT); this.A.blend(this.Bp, Math.min(1, this.talkW * ACTING.walking * this.talkAmp * talkGain(this.voice)), TALKWALK); }
      if (this.talkW > 0.01 && !d.idle && this.move >= 0.99 && !this.far) headLife(this.over, this.clip(this.talkClip) || this.lib.clips.say, this.talkT, this.talkW * ACTING.headLife * 0.6);
      if (only && Math.abs(this.strafe) > 0.01) { this.A.add(0, 0, this.strafe); this.A.add(B.spine, 0, -this.strafe * 0.4); this.A.add(B.chest, 0, -this.strafe * 0.4); }
      P.blend(this.A, this.move);
    }
    // Character in the carriage.
    const st = this.style, sw = Math.sin(this.phase * Math.PI * 2) * this.move;
    if (st === 'ogre') { const own = this.family === 'heavy' && !only && this.gaits[0].name === 'strollH' ? 0.4 : 1; P.add(B.spine, 0.06, 0, 0.05 * sw * own); P.add(B.chest, -0.04, 0.08 * sw * own, -0.04 * sw * own); P.add(B.neck, -0.05); P.h.y -= 0.025 * own * S.leg * (0.5 + 0.5 * Math.cos(this.phase * Math.PI * 4)) * this.move; }
    else if (st === 'short') { P.add(B.chest, -0.08); P.add(B.head, -0.06); P.add(0, 0, 0, 0.04 * sw); }
    else if (st === 'stiff') P.add(B.chest, 0, 0.1 * sw);
    if (S.legless) { P.add(0, 0, 0, 0.18 * sw); P.h.y += Math.abs(sw) * 0.12 * S.torso; }
    if (S.skirt && this.move > 0.01) this.tameLegs(P);
    if (acts) this.bear(P, 1 - this.move * 0.5);
  }

  // ------------------------------------------------------------ acting
  restMask() { const r = REST[this.rest.name].arms; return r === 3 ? TRUNK : r === 1 ? KEEP.L : KEEP.R; }
  // Long skirts hide long strides.
  tameLegs(P) { const k = 0.3 * this.move * sm(1.5, 4, this.speed / this.S.unit); if (k > 0.01) for (const i of [B.thighL, B.thighR, B.shinL, B.shinR]) P.q[i].slerp(q1.identity(), k); }
  bear(P, w) {
    const [lean, shrug, tilt, twist, head] = this.bearing, s = this.tiltSide;
    if (Math.abs(lean) + Math.abs(shrug) + Math.abs(tilt) + Math.abs(twist) + Math.abs(head) < 0.004) return;
    P.add(B.spine, lean * 0.3 * w, twist * s * 0.3 * w); P.add(B.chest, lean * 0.35 * w, twist * s * 0.35 * w); P.add(B.chest2, lean * 0.35 * w, twist * s * 0.35 * w);
    P.add(B.clavL, 0, 0, shrug * w); P.add(B.clavR, 0, 0, -shrug * w);
    P.add(B.head, (head - lean * 0.6) * w, -twist * s * 0.7 * w, tilt * s * w);
  }
  chooseRest(fam) {
    const r = this.acting, own = this.habits;
    if (own.length === 1) return own[0];
    let list = own;
    if (fam?.rest) { const both = fam.rest.filter(n => own.includes(n)); list = both.length ? both : fam.rest; if (this.c.fem) list = list.filter(n => n !== 'fists' && n !== 'behind'); if (!list.length) list = own; }
    else if (own.length > 1) list = own.filter(n => n !== this.rest.name);
    return list[Math.floor(r() * list.length) % list.length];
  }
  // Advance moods, resting hands and planned gestures.
  perform(dt, a, ctx, L, fresh, ease) {
    const R = this.rest, r = this.acting, held = a.held?.handR || a.held?.handL;
    if (fresh && L && !L.bark) {
      const fam = MOOD[L.mood] || MOOD.neutral;
      if (fam !== this.mood && r() < 0.7) { const n = this.chooseRest(fam); if (n !== R.name) R.next = n; }
      this.mood = fam; this.moodLeft = ACTING.moodLingerSec;
      // A scripted act speaks first; gestures take over once it is done.
      const A = a.act, after = !A ? (L.anim ? (L.t || 0) + 1.2 : 0) : A.hold || A.loop ? Infinity : (L.t || 0) + Math.max(0, A.dur - A.t) / (A.rate || 1) + ACTING.afterActSec;
      this.beats = after < Infinity ? planBeats(L, fam, r, this.lastBeat, this.S.chibi > 0.5, MANNER[a.who], after) : []; this.beatT = L.t || 0; this.beatW = 1;
      if (this.beats.length) this.lastBeat = this.beats[0].name;
    }
    if (L) { this.moodLeft = ACTING.moodLingerSec; if (Math.abs((L.t || 0) - this.beatT) > 0.3) this.beatT = L.t; }
    else if ((this.moodLeft -= dt) < 0 && this.mood) { this.mood = null; R.next = this.chooseRest(null); }
    this.beatT += dt;
    if (a.act && this.beats.length) {
      if (this.beats.some(b => b.t0 < this.beatT)) { if ((this.beatW -= dt * 5) <= 0) { this.beats = this.beats.filter(b => b.t0 > this.beatT); this.beatW = 1; } }
      else if (this.beats[0].t0 - this.beatT < 0.1) this.beats.shift();
    } else if (this.beatW < 1) this.beatW = Math.min(1, this.beatW + dt * 4);
    if (this.beats.length && this.beatT > this.beats.at(-1).t0 + this.beats.at(-1).dur) this.beats = [];
    if (!L && this.beats.length) this.beats = this.beats.filter(b => b.t0 < this.beatT);
    const fam = (!L && FACE_MOOD[a.face]) || this.mood;

    // listen
    const H = ctx.g?.line;
    if (H && H !== this.heard) {
      this.heard = H;
      if (H.by && H.by !== a && (a.gaze || a.glance) === H.by && !a.act && !this.react && r() < ACTING.listenChance) {
        const id = (MOOD[H.mood] || MOOD.neutral).id, l = REACT[id]; this.react = { name: l[Math.floor(r() * l.length) % l.length], t: -(stressAt(H) + 0.15), dur: 1.4, w: 0.6 + 0.4 * (H.power ?? 0.6), n: Math.floor(r() * 6) };
        if (HEARD_FACE[id]) { this.hearFace = HEARD_FACE[id]; this.hearLeft = stressAt(H) + 1.8; this.hearAt = stressAt(H) * 0.7; }
      }
    }
    if (this.react && (this.react.t += dt) > this.react.dur) this.react = null;
    if (this.hearFace) { this.hearLeft -= dt; this.hearAt -= dt; this.hearW = ease(this.hearW, this.hearAt < 0 && this.hearLeft > 0 && !L ? ACTING.heardFace : 0, 4); if (this.hearLeft < 0 && this.hearW < 0.02) this.hearFace = null; }

    const goal = fam ? fam.b : ZERO, k = L ? 0.6 + 0.6 * (L.power ?? 0.6) : 0.8;
    for (let i = 0; i < 5; i++) this.bearing[i] = ease(this.bearing[i], goal[i] * k, ACTING.bearingRate);

    if ((R.left -= dt) < 0 && !L) { R.left = mix(...ACTING.restSec, r()); const n = this.chooseRest(fam); if (n !== R.name || n === 'free') R.next = n; }
    const forced = a.data?.rest; if (forced && REST[forced]) R.next = forced !== R.name ? forced : null;
    if (R.next && (R.x >= 1 || this.fresh)) { changeRest(this, R.next); R.left = mix(...ACTING.restSec, r()); }
    if (R.x < 1 && (R.x += dt / ACTING.restFadeSec) >= 1) { R.x = 1; R.was = null; }
    const want = !held && this.move < 0.3 && (this.talkW < 0.5 || REST[R.name].keep) && !(a.act && !a.act.upper) ? 1 : 0;
    const step = dt / ACTING.restFadeSec * (want ? 1 : this.move > 0.3 || this.talkW > 0.3 ? 2.2 : 1.3);
    R.w = this.fresh ? want : clamp(R.w + (want ? step : -step));
  }
  // how: 'stand' may carry the legs, 'lie' speaks toward the sky. only: the one free hand.
  beatLayer(P, gR, gL, how, only) {
    const busyR = (gR && gR !== 'small') || only === 'L', busyL = (gL && gL !== 'small') || only === 'R';
    const R = this.rest, kept = how === 'stand' && R.w > 0.5 && REST[R.name].keep ? REST[R.name].arms : 0;
    for (const b of this.beats) {
      const u = (this.beatT - b.t0) / b.dur; if (u <= 0 || u >= 1) continue;
      let name = how === 'lie' ? aloft(b.name) : b.name;
      if (busyR !== busyL && !ONE_HAND.has(name)) name = single(name);
      const G = beatDef[name], h = b.h ?? 0.3, one = ONE_HAND.has(name);
      const w = sm(0, Math.min(0.22, h * 0.8), u) * (1 - sm(0.68, 1, u)) * (G.touch ? 1 : b.w) * (how === 'lie' ? ACTING.lying : 1) * Math.max(0, this.beatW);
      const m = how === 'stand' ? null : how === 'lie' ? ARMS_ONLY : UPPER;
      BEAT_AT.hit = h; this.gather = how === 'lie' ? 0 : w * ACTING.gestureHead; this.swing = how !== 'lie' && !G.touch && !G.aim ? ACTING.toward : 0;
      if (one) { if (!(busyR && busyL)) { const left = busyR || kept === 2 ? true : busyL || kept === 1 ? false : b.flip; this.layer(G, BEAT_AT, P, this.t, u, b.n || 0, w, m, false, left); this.waved[left ? 'L' : 'R'] = Math.max(this.waved[left ? 'L' : 'R'], w); } }
      else { this.layer(G, BEAT_AT, P, this.t, u, b.n || 0, w, busyR && busyL ? TRUNK : m); if (!busyR) this.waved.L = this.waved.R = Math.max(this.waved.R, w); }
      this.gather = 0; this.swing = 0;
    }
  }
  reactLayer(P, mask = TRUNK) { const R = this.react; if (R && R.t > 0) { this.gather = R.w; this.layer(beatDef[R.name], BEAT_META, P, this.t, R.t / R.dur, R.n || 0, R.w, mask); this.gather = 0; } }
  talkLayer(P, w, mask) {
    const c = this.clip(this.talkClip) || this.lib.clips.say, k = Math.min(1, this.talkW * w * this.talkAmp * talkGain(this.voice));
    P.blend(this.take(c, this.talkT, this.Bp, TALK_FIT), k, mask);
    if (!this.far) headLife(this.over, c, this.talkT, k * ACTING.headLife);
  }
  // Talk from a seat: the arms gesture and the trunk keeps its own posture, moving with the take.
  seatedLayer(P, c, t, w, mask) {
    const k = Math.min(1, this.talkW * w * talkGain(this.voice));
    this.enliven(P, c, t, SEAT_LIFE, k);
    P.blend(this.take(c, t, this.Bp, TALK_FIT), k, mask);
    if (!this.far) headLife(this.over, c, t, k * ACTING.headLife);
  }

  // ------------------------------------------------------------ frame
  update(dt, a, ctx = {}) {
    const S = this.S, c = this.c, fig = this.fig, root = fig.root;
    const slung = planOf(a); if (slung) seat(this, a, slung);
    if (this.squashed && root.scale.x !== root.scale.y) root.scale.setScalar(this.squashed);
    const space = this.bones[0].parent || root;
    let scale = root.scale.x || 1; if (space !== root) { space.updateWorldMatrix(true, false); scale = space.matrixWorld.getMaxScaleOnAxis() || 1; }
    const far = (ctx.dist || 0) / Math.max(0.3, (fig.height || 1.8) * scale / 1.8);
    if (far > FEEL.farM && !this.fresh && !this.R?.capture) { this.acc += dt; if (this.acc < 0.1) return; dt = this.acc; }
    this.acc = 0; dt = Math.min(dt, 0.25); this.far = far > FEEL.fitM && !this.R?.capture;
    const snap = this.fresh; this.t += dt;
    const ease = (x, y, r) => (snap ? y : follow(x, y, r, dt));

    // --- read the actor
    const held = a.held || {}; c.held = held.handR || held.handL || null;
    const gR = gripOf(held.handR, ctx.held?.handR?.obj), gL = gripOf(held.handL, ctx.held?.handL?.obj); c.grip = gR || gL;
    c.mounted = !!a.mount; c.broad = (a.mount?.on?.h || 0) > 4; c.seat = (a.data?.seat ?? 0) / scale;
    c.seatH = a.data?.seat !== undefined ? a.data.seat / scale : c.mounted ? 0 : 0.55 * S.leg;
    let stance = a.stance || 'idle'; if (a.sneaking && (stance === 'idle' || stance === 'walk')) stance = 'sneak';
    if (a.mount && stance === 'idle') stance = a.mount.socket === 'shoulder' || a.mount.socket === 'back' ? 'carried' : a.mount.socket === 'mouth' || a.mount.socket?.startsWith('hand') ? 'dangle' : a.mount.on?.info?.rig === 'own' ? 'ride' : 'carried';
    let d = defOf(stance) || DEFS.idle, meta = info(stance) || CLIPS.idle;
    const taken = a.borne?.length ? handsTaken(a) : 0;
    if (slung) { stance = slung.kind === 'over' ? 'carried' : 'hoisted'; d = borneDef(slung); meta = CLIPS.carried; }
    else if (taken && /^(carry|carry_walk|carry_shoulder|hold_up)$/.test(stance)) { stance = 'idle'; d = BEARING; meta = CLIPS.idle; }
    if (d.perf && d.gait && !this.clip(d.gait)) d = d.was;
    if (stance !== this.stance) { this.stance = stance; this.stanceT = 0; } this.stanceT += dt;

    // speed, measured when a script moves the actor without saying so
    let sp = a.speed || 0; const pos = root.position; let mx = 0, mz = 0, m = 0;
    if (!snap && dt > 0 && !a.mount) { mx = pos.x - this.prev.x; mz = pos.z - this.prev.z; m = Math.hypot(mx, mz) / dt; if (!sp && a.mode === 'fixed' && d.gait && m < 30) sp = m; }
    (this.prev ||= V3()).copy(pos);
    if (!sp && d.pace && /^(march|tiptoe|stomp)$/.test(stance)) sp = d.pace * S.unit * scale * 0.6;
    sp /= scale;
    const before = this.speed; this.speed = ease(this.speed, sp, FEEL.speedRate);
    // strafing and backpedalling
    // Foes circle and back off. Anyone else is merely turning, unless a script walks them off their facing;
    // scripts seldom keep a.dir current, so theirs is measured.
    let rel = 0, strafes = false;
    if (a.dir && sp > 0.1 && a.speed && (a.data?.strafe || a.f?.def && a.mode !== 'fixed')) { rel = angle(Math.atan2(a.dir[0], a.dir[2]) - a.yaw); strafes = true; }
    else if (a.mode === 'fixed' && sp > 0.1) {
      if (dt <= 0 || m < 0.2) rel = this.drift || 0;
      else if (m / scale / S.stride < GAIT.driftMax) rel = angle(Math.atan2(mx, mz) - a.yaw);
      this.drift = rel; strafes = true;
    } else this.drift = 0;
    steer(this, rel, dt, strafes);
    const back = Math.abs(rel) > 1.9; if (back) rel = angle(rel - Math.PI);
    this.back = back ? -1 : 1; this.strafe = ease(this.strafe, clamp(rel, -1.1, 1.1) * (Math.abs(rel) > 0.3 ? 1 : 0), 8);
    const yawRate = this.yaw === null || dt <= 0 ? 0 : angle(a.yaw - this.yaw) / dt; this.yaw = a.yaw;

    // gaze in model space
    const gp = a.gazePoint; c.gaze = null;
    if (gp) { space.updateWorldMatrix(true, false); inv.copy(space.matrixWorld).invert(); c.gaze = this.gazeV.set(gp[0], gp[1], gp[2]).applyMatrix4(inv); }
    c.pal = a.act?.clip === 'kiss' && a.g?.actors ? this.partner(a, space) : null;

    // --- conversation
    const L = a.line;
    if (L && L !== this.line) {
      if (!L.speech && a.g?.mouthOf && !L.bark) a.g.mouthOf(L);
      const [k, t] = chooseTalk(this, L, MOOD[L.mood] || MOOD.neutral); this.turns++;
      if (this.talkW < 0.6 || k.replace(/_\d$/, '') !== this.talkClip.replace(/_\d$/, '')) { if (this.talkW > 0.05) this.refade = true; this.talkClip = k; this.talkT = t; }
      this.talkAmp = (0.55 + 0.45 * (L.power ?? 0.6)) * (MANNER[a.who]?.size ?? 1); if (L.mood === 'whisper' || L.mood === 'deadpan') this.talkAmp *= 0.6;
    }
    this.line = L; this.talkHold = L && !L.bark ? 0.5 : this.talkHold - dt; this.talkAmp ??= 0.8;
    const talking = this.talkHold > 0 && !a.data?.still;
    this.talkW = ease(this.talkW, talking ? 1 : 0, talking ? FEEL.talkInRate : FEEL.talkOutRate); this.talkT += dt;
    if (L || this.talkW > 0.01) listenTo(this, L, dt); else if (this.voice) this.voice.fresh = false;
    this.over.clear(); this.waved.L = this.waved.R = 0;
    this.move = ease(this.move, sm(0.08, 0.6, this.speed / S.stride), FEEL.moveRate); c.moving = this.move > 0.5;
    if (!a.data?.still && far < FEEL.farM) this.perform(dt, a, ctx, L, L !== this.wasLine, ease);
    this.wasLine = L;

    this.wantFace = null; this.wantFaceW = 0; this.wantMouth = 0; this.wantSquash = 0;
    const P = this.base; let key = stance, fadeT = FEEL.stanceFadeSec, grounded = true, nolook = !!d.nolook, lying = !!d.lie, arms = 0;

    // --- base layer
    const airborne = a.mode === 'walk' && a.grounded === false && !a.mount;
    if (slung) { borne(this, P, a, slung); key = 'borne'; }
    else if (d.gait) {
      this.loco(P, dt, a, d);
      if (d.fn) { const p = this.poser.begin(P, c); c.src = null; d.fn(p, this.phase, this.t, c); this.note(p, 1); arms = p.touched; }
      else if (d.perf) {
        // Standing, a special walk keeps its authored bearing.
        if (d.was?.fn && this.move < 0.99 && d.rest !== false) { this.C.copy(P); const p = this.poser.begin(this.C, c); c.src = null; d.was.fn(p, this.phase, this.t, c); this.note(p, 1); arms = p.touched; P.blend(this.C, 1 - this.move); }
        if (d.face) { this.wantFace = d.face[0]; this.wantFaceW = d.face[1] ?? 1; }
      }
      key = 'loco:' + (d.gait === true && !d.fn ? '' : stance);
    } else if (!meta.loop && !meta.hold) { this.loco(P, dt, a, DEFS.idle); key = 'loco:'; d = DEFS.idle; }
    else {
      const tt = meta.loop ? this.t : Math.min(this.stanceT, meta.dur);
      if (d.over && (this.move > 0.01 || airborne)) {
        this.loco(P, dt, a, DEFS.idle);
        this.evalDef(d, meta, this.C, tt, 1, 0, P, meta.loop);
        P.blend(this.C, 1 - this.move, LEGS); P.blend(this.C, d.over === 'legs' ? 1 - this.move * 0.6 : 1, UPPER);
      } else this.evalDef(d, meta, P, tt, clamp(tt / meta.dur), 0, null, meta.loop);
      if (d.fn) arms = this.poser.touched;
      if (d.talk && this.talkW > 0.01 && d.talk !== 'still') {
        if (d.talk === true) { if (stance !== 'talk' && stance !== 'talk_big') this.talkLayer(P, 1); }
        else {
          const tc = seatedTalk(this, d.talk), tt = this.talkT + (this.seat?.c === tc ? this.seat.off : 0);
          if (tc && d.seat) this.seatedLayer(P, tc, tt, ACTING.seated * (d.talk === 'tableSay' ? 0.7 : 1), ARMS_ONLY);
          else if (tc) P.blend(this.take(tc, tt, this.Bp, TALK_FIT), Math.min(1, this.talkW * 0.85 * talkGain(this.voice)), UPPER);
        }
      } else if (d.talk === 'still' && d.seat === 0 && stance !== 'bathe' && this.talkW > 0.01) this.seatedLayer(P, this.clip(this.talkClip) || this.lib.clips.say, this.talkT, ACTING.seated * 0.8, ARMS_ONLY);
      else if (this.talkW > 0.01 && !d.nolook && !d.lie && !d.air && !a.data?.still && !this.far && (d.talk || FREE[stance])) this.enliven(P, this.clip(this.talkClip) || this.lib.clips.say, this.talkT, SEAT_LIFE, this.talkW * 0.7);
      if (d.seat !== undefined || d.lie || d.air) grounded = false;
      if (d.seat && d.src && !d.floor && !d.life) this.seatFeet(P);
    }
    // gestures that ride on speech
    const free = slung ? (slung.kind === 'over' && slung.fight < 0.5 ? freeHand(slung) : null) : taken ? (taken === 1 ? 'R' : taken === 2 ? 'L' : null) : FREE[stance];
    if (!a.data?.still && !lying && (!d.air || slung && free) && taken !== 3 && (d.gait && !d.fn && !d.perf || d.talk || free)) {
      if (!d.gait) this.bear(P, 0.6);
      if (this.beats.length && ((d.talk !== 'still' && (!d.gait || !(d.fn || d.perf))) || free)) this.beatLayer(P, LIGHT.has(held.handR) ? 'small' : gR, LIGHT.has(held.handL) ? 'small' : gL, d.gait && this.move < 0.1 && !airborne ? 'stand' : '', free === 'B' ? null : free);
      if (!L) this.reactLayer(P);
    } else if (!a.data?.still && lying && RECLINED.has(stance)) {
      if (this.beats.length) this.beatLayer(P, gR, gL, 'lie', stance === 'stargaze' && this.poser.deep > 0.5 ? 'L' : 'R');
      if (!L) this.reactLayer(P, HEADMASK);
    }
    // in the air
    this.airW = ease(this.airW, airborne ? 1 : 0, airborne ? 14 : 20);
    if (airborne) this.fallV = Math.min(this.fallV, a.vel?.[1] || 0);
    else if (this.wasAir && !snap) { this.dipV -= clamp(-this.fallV / 12, 0.2, 1.5) * 2.2; this.fallV = 0; }
    this.wasAir = airborne;
    if (this.airW > 0.01 && (d.gait || d.over)) { const ac = this.lib.clips[c.nimble ? 'airNinja' : 'air']; P.blend(this.take(ac, this.t, this.A), this.airW, d.over && d.over !== 'legs' ? LEGS : null); }

    // weight: lean into starts, bank into turns, absorb landings
    const live = grounded && (d.gait || d.over);
    this.lean = ease(this.lean, live ? clamp((sp - before) / S.unit * 0.08, -1, 1) * FEEL.leanRad * 0.4 + clamp(this.speed / S.unit / 7) * 0.06 : 0, 8);
    this.bank = ease(this.bank, live ? clamp(-yawRate * this.speed / S.unit * 0.012, -FEEL.bankRad, FEEL.bankRad) : 0, 6);
    if (dt > 0) { const n = Math.ceil(dt / 0.017), h = dt / n; for (let i = 0; i < n; i++) { this.dipV += (-this.dip * 180 - this.dipV * 16) * h; this.dip += this.dipV * h; } }
    momentum(this, P, snap ? 0 : dt, sp, yawRate, live && !(a.act && !a.act.upper));
    if (live) {
      P.add(B.spine, this.lean * 0.6 - this.dip * 1.5, 0, this.bank * 0.5); P.add(0, 0, 0, this.bank * 0.5);
      if (Math.abs(this.dip) > 0.002) this.crouchBy(P, this.dip * FEEL.landDip * 8 * S.leg);
    }

    // --- idle business
    const seatedNow = stance === 'sit' || stance === 'sit_table';
    const calm = (stance === 'idle' || seatedNow) && !a.act && !L && this.move < 0.05 && !a.mount && !a.data?.still && !a.data?.calm && !c.held && !(ctx.g?.cine && a.gaze);
    this.idleT = calm ? this.idleT + dt : 0;
    if (this.fidget && !calm) this.fidget.out = true;
    else if (calm && !this.fidget && this.idleT > this.fidgetAt && far < FEEL.farM) {
      const busy = !seatedNow && REST[this.rest.name].arms && this.rest.w > 0.3;
      let list = seatedNow ? (stance === 'sit' ? BUSINESS.seat : SEAT_STILL) : BUSINESS[this.style] || BUSINESS.m;
      if (busy) list = list.filter(n => FIDGET[n] && !FIDGET[n].arms);
      if (S.chibi > 0.5) list = list.filter(n => !/hair|scratch|stretch/.test(n));
      const f = this.rand.pick(list), F = FIDGET[f], n = Math.floor(this.rand() * 4), src = F && this.srcOf(F, n);
      if (!F || src) this.fidget = { clip: f, n, t: 0, k: 1, dur: F ? src.d : info(f).dur * 1.3, meta: F ? { dur: src.d, hit: src.d * 0.45, loop: false } : info(f), seat: seatedNow };
    }
    if (this.fidget) {
      const f = this.fidget; f.t += dt; if (f.out) f.k -= dt * 4;
      if (f.t >= f.dur || f.k <= 0) { this.fidget = null; this.idleT = 0; this.fidgetAt = mix(...(seatedNow ? IDLE.seatFidgetSec : IDLE.fidgetSec), this.rand()); }
      else {
        const F = FIDGET[f.clip], fd = F || LIVE[f.clip], u = f.t / f.dur, w = sm(0, 0.2, u) * (1 - sm(0.75, 1, u)) * f.k;
        this.layer(fd, f.meta, P, f.t, u, f.n, w * (F ? IDLE.fidgetW : 0.8), F && !f.seat && !S.skirt ? null : UPPER);
      }
    }

    // --- carried props
    for (const [s, g] of [['R', gR], ['L', gL]]) {
      const bit = s === 'L' ? 1 : 2, on = g && !(arms & bit) && !lying && !(d.src && !d.gait && (d.own || /sword|chop|torch|lantern/.test(String(c.src?.name))));
      this.gripW[s] = ease(this.gripW[s], on ? 1 : 0, 8);
      if (g && this.gripW[s] > 0.01) {
        const wv = this.waved[s];
        if (wv > 0.01) { this.carry(P, s, g, this.gripW[s] * (1 - wv * 0.7), false); this.poser.grip(s, 0.8); }
        else this.carry(P, s, g, this.gripW[s], stance === 'brawl_idle');
      }
    }

    // --- action layer
    let act = a.act, full = false, keepGaze = 0; c.next = coming(a);
    // A held pose gives way once the script moves on to another stance or walks off.
    if (act !== this.act) {
      this.act = act; this.actStance = null; this.dropped = false;
      if (act) {
        const nd = defOf(act.clip);
        // Which way up the body lay, so it gets up from there.
        S.fk(this.cur, 0, 6); c.down = this.cur.h.y < S.J[0].y * 0.6 + c.seat && v1.set(0, 0, 1).applyQuaternion(S.W[B.chest2]).y < -0.3 ? 'front' : 'back';
        c.borne = a.mode === 'fixed';
        if (nd?.hurt || nd?.falls) sense(this, a);
      }
    }
    if (act?.ended) {
      this.actStance ??= stance;
      if (stance !== this.actStance || (a.speed > 0.3 && a.up !== false && !a.mount)) this.dropped = true;
      if (this.dropped) act = null;
    }
    if (taken && act?.clip === 'lift') act = null;
    if (slung && act && (slung.kind !== 'over' || /struggle|held_back|tantrum/.test(act.clip))) act = null;
    if (act) {
      const ad = defOf(act.clip), am = info(act.clip);
      if (ad && am) {
        const u = clamp(act.t / act.dur), loop = !!am.loop;
        const seatedNow = d.seat !== undefined || lying || d.air || a.mount;
        const upper = (act.upper && !(ad.air || ad.lie)) || (seatedNow && !ad.seat && !ad.lie && !ad.air && ad !== LIVE.get_up && ad !== LIVE.wake) || (this.move > 0.3 && !act.hold && !ad.fight && !ad.air && !ad.hurt && ad !== LIVE.roll && ad !== LIVE.land);
        const fi = ad.in ?? (ad.fight || ad.hurt ? 0.04 : 0.15), fo = ad.out ?? (ad.fight ? 0.25 : 0.2);
        let w = act.hold || act.loop ? 1 : 1 - sm(1 - fo, 1, u);
        if (ad.raw) w = act.hold ? 1 : Math.max(w, 1 - sm(0.92, 1, u));
        const mask = upper ? (lying ? HEADMASK : UPPER) : null;
        if (ad.gait) { /* locomotion clips as one-shots change nothing */ }
        else if (!mask && !ad.keep && !ad.lay && (ad.src || ad.fight || ad.hurt || ad.raw || act.hold || ad.seat || ad.lie)) {
          // Whole-body actions replace the base and cross-fade through the state key.
          const saved = [this.wantFace, this.wantFaceW];
          this.evalDef(ad, am, this.C, act.t, u, act.n, P, loop);
          if (ad.fight && c.src?.k && !this.far && !ad.nowarp) warpBlow(this, this.C, a, act, c.src, u, space, PUPPETS);
          if (gR || gL) { for (const [s, g] of [['R', gR], ['L', gL]]) if (g) this.poser.begin(this.C, c).grip(s, 0.85); }
          if (w <= 0.001) [this.wantFace, this.wantFaceW] = saved;
          P.blend(this.C, w); full = w > 0.5;
          key = 'act' + act.n; fadeT = Math.min(act.fade ?? 0.15, ad.fight || ad.hurt ? FEEL.fightFadeSec : 1);
          if (ad.falls) fadeT = Math.min(fadeT, FEEL.fightFadeSec); else if (ad.rises) fadeT = BRAWL_FEEL.riseSec;
          if (ad.air || ad.lie || ad.seat || c.src?.lie || /knock|fall|getup|roll/.test(c.src?.name || '') || !ad.src) grounded = false;
          if (ad.nolook || ad.fight || ad.hurt) nolook = true; if (ad.lie) lying = true; if (ad.perf) keepGaze = w;
        } else {
          if (!act.hold && !act.loop) w *= sm(0, fi, u); else if (act.hold || act.loop) w *= sm(0, 0.15, act.t / (act.rate || 1));
          const name = ALIAS[act.clip] || act.clip, busy = gR && gR !== 'small' && !gL;
          // Standing still, a performed gesture may carry the whole body.
          const m2 = ad.lay && mask && !seatedNow && this.move < 0.1 && d.gait && !d.fn && !airborne ? null : mask;
          if (busy && SWAP.has(name)) this.layer(ad, am, P, act.t, u, act.n, w, m2, loop, true);
          else this.layer(ad, am, P, act.t, u, act.n, w, SPARE.has(name) && (gR || gL) && gR !== 'small' ? KEEP[gR ? 'R' : 'L'] : m2, loop);
          if (ad.perf) keepGaze = w;
          if (ad.hurt) { give(this, P, u, w); nolook = true; }
          if (ad.nolook && w > 0.3) nolook = true;
        }
      }
    }

    // --- cross-fade between states
    if (this.refade) { this.refade = false; if (key === this.key && !snap) { this.from.copy(this.cur); this.fade = 0; this.fadeT = 0.35; } }
    if (key !== this.key) {
      if (!snap && key !== 'borne' && this.key !== 'borne') { this.from.copy(this.cur); this.fade = 0; this.fadeT = key.startsWith('act') ? fadeT : this.key.startsWith('act') ? FEEL.fadeSec : fadeT; }
      this.key = key;
    }
    this.cur.copy(P);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / Math.max(0.01, this.fadeT)); this.cur.blend(this.from, 1 - sm(0, 1, this.fade)); }
    const O = this.out.copy(this.cur);

    // --- life on top
    breathe(this, O, dt);
    this.mouth = follow(this.mouth, a.mouth || 0, 25, dt);
    // Listeners give a small nod after some of the speaker's stresses.
    const H = ctx.g?.line; let heard = 0;
    if (H && H.by && H.by !== a && H.by === (a.gaze || a.glance) && !nolook && !a.data?.still && !(this.react?.t > 0)) heard = backchannel(this, H);

    S.fk(O);
    // Bulky bodies rest on the floor, not in it.
    if (S.shape && !d.air && !a.mount && a.mode !== 'fly' && stance !== 'sit_edge' && O.h.y < S.J[0].y * 0.8 + c.seat) {
      const sink = (lying ? c.seat : 0) - S.arm * 0.04 - S.lowest();
      if (sink > 0) { O.h.y += sink; S.fk(O); }
    }
    // gaze
    let ly = 0, lp = 0, lw = 0, eyes = gp;
    if (c.gaze && !nolook && !lying) {
      v1.subVectors(c.gaze, S.P[B.head]);
      v2.set(0, 0, 1).applyQuaternion(S.W[B.chest2]); const cy = Math.atan2(v2.x, v2.z);
      const yaw = angle(Math.atan2(v1.x, v1.z) - cy);
      if (Math.abs(yaw) < 2.4) {
        const ym = mix(FEEL.lookYawMax, FEEL.walkLookYawMax, this.move); ly = clamp(yaw, -ym, ym); lp = clamp(-Math.atan2(v1.y, Math.hypot(v1.x, v1.z)), -FEEL.lookPitchMax, FEEL.lookPitchMax); lw = 1;
        if (!a.data?.still && (a.gaze || a.glance)?.pos && this.move < 0.3 && !full) {
          const W = wander(this, L, dt), k = W.k * (L ? 1 : 0.6); ly += W.y * k; lp += W.p * k;
          if (W.go && this.blinkT > 0.3 && this.rand() < 0.6) this.blinkT = 0;
          // The eyes go first.
          if (W.left > 0) { const far_ = v1.length(), yy = cy + ly + W.y * (1.3 - k); v3.set(Math.sin(yy), -Math.tan(lp + W.p), Math.cos(yy)).multiplyScalar(far_).add(S.P[B.head]).applyMatrix4(space.matrixWorld); eyes = v3.toArray(this.eyesAt ||= [0, 0, 0]); }
        }
      }
    }
    this.lookY = ease(this.lookY, ly, FEEL.lookRate); this.lookP = ease(this.lookP, lp, FEEL.lookRate); this.lookW = ease(this.lookW, lw, 5);
    if (this.lookW > 0.01) {
      const w = this.lookW * (full ? 0.5 : 1);
      v2.set(0, 0, 1).applyQuaternion(S.W[B.chest2]); const cy = Math.atan2(v2.x, v2.z);
      v3.set(0, 0, 1).applyQuaternion(S.W[B.head]);
      let dy = angle(cy + this.lookY - Math.atan2(v3.x, v3.z)) * w, dp = (this.lookP + Math.asin(clamp(v3.y, -1, 1))) * w;
      // Performed motion keeps some of its own nods and tilts while looking at someone.
      if (keepGaze > 0) { const k = keepGaze * FEEL.gazeKeep; dy = mix(dy, this.lookY * w, k); dp = mix(dp, this.lookP * w, k); }
      const side = v1.set(Math.cos(cy + this.lookY), 0, -Math.sin(cy + this.lookY));
      for (const [i, k] of [[B.chest2, 0.15], [B.neck, 0.4], [B.head, 0.45]]) {
        q1.setFromAxisAngle(UP, dy * k); q2.setFromAxisAngle(side, dp * k); q1.multiply(q2);
        S.spin(O, i, q1); S.fk(O, i, i === B.chest2 ? 14 : 6);
      }
    }
    // Accents and the head's own motion ride on top of the gaze.
    if (this.lookW > 0.01 && !full) {
      if (this.over.on) this.over.put(O, this.lookW * (1 - 0.4 * S.chibi));
      const bow = this.bearing[4] * (d.gait ? 1 : 0.6) * this.lookW * 0.7; if (Math.abs(bow) > 0.003) O.add(B.neck, bow * 0.4).add(B.head, bow * 0.6);
      S.fk(O, 4, 6);
    }
    if (lying && RECLINED.has(stance) && !full) turnLying(this, O, dt, !a.data?.still && !!(a.gaze || a.glance)?.pos); else this.lieY = 0;
    if (this.talkW > 0.01 && (!lying || RECLINED.has(stance))) { accent(this, O, this.talkW * this.talkAmp * (full ? 0.4 : 1), lying); S.fk(O, 1); }
    else if (heard > 0.01) { O.add(B.neck, ACTING.nodHeardRad * 0.35 * heard).add(B.head, ACTING.nodHeardRad * 0.65 * heard); S.fk(O, 4, 6); }

    // keep hands out of broad bodies
    if (S.girth > 0.3 && !lying) for (const s of 'LR') {
      const h = ARM[s][3]; v1.copy(S.P[h]);
      if (S.clear(v1, S.arm * 0.06)) { S.bend(v2, 'arm' + s); v2.x += (s === 'L' ? 0.5 : -0.5); S.reach(O, 'arm' + s, v1, v2, 1, true, true); }
    }
    // broad bodies stand wider
    if (S.girth > 0.4 && grounded && d.gait && !full) for (const s of 'LR') {
      v1.copy(S.P[LEG[s][2]]); v1.x += (s === 'L' ? 1 : -1) * 0.06 * S.leg * S.girth; S.bend(v2, 'leg' + s); v2.z += 0.3; S.reach(O, 'leg' + s, v1, v2, 1, true, true);
    }

    if (slung) { brace(this, O, slung, this.waved); swingUp(this, O, slung); remember(this, O); this.wasSlung = true; }
    else { if (this.wasSlung || this.fall) letGo(this, a, O, dt); if (!this.far) remember(this, O); }
    if (taken) bear(this, O, a, dt, ctx, scale, snap);

    // things carried in the hands
    const load = a.carried?.find(p => p.visible && /both|over|hand/.test(p.carrier.how));
    if (load) this.load = load;
    this.loadW = ease(this.loadW, load ? 1 : 0, 8);
    if (this.load && this.loadW > 0.01 && !lying) this.bearLoad(O, this.load, this.loadW, scale);
    else if (!load) this.load = null;

    // reach goals from scripts
    const goals = {};
    for (const s of 'LR') {
      let r = a.reach?.['hand' + s], on = 0; if (r?.held && planOf(r.on)) r = null;
      if (r) {
        space.updateWorldMatrix(true, false);
        if (contact(this, a, s, r, ctx, tmpV, tmpV2)) {
          inv.copy(space.matrixWorld).invert(); this.reachP[s].copy(tmpV).applyMatrix4(inv);
          if (tmpV2.lengthSq() > 0) this.reachN[s].copy(tmpV2).transformDirection(inv); else this.reachN[s].set(0, 0, 0);
          this.reachG[s] = Array.isArray(r) ? null : r; on = Array.isArray(r) ? 1 : clamp(r.w ?? 1);
          if (on > 0) goals[s] = this.reachG[s] || true;
        }
      }
      this.reachW[s] = ease(this.reachW[s], on, 10);
    }
    this.stoopTo(O, goals, grounded && !airborne && !lying && !a.mount && this.move < 0.3, ease);
    for (const s of 'LR') {
      const w = this.reachW[s]; if (w <= 0.01) continue;
      const p = this.poser.begin(O, c); p.dirty = false;
      const n = this.reachN[s], G = this.reachG[s];
      if (!G || n.lengthSq() < 0.5) { p.to(s, this.reachP[s], { w }); continue; }
      // Palm flat on the surface, fingers onward from the shoulder.
      const d = s === 'L' ? 1 : -1, f = v1.subVectors(this.reachP[s], S.P[ARM[s][1]]).normalize();
      f.y += G.part === 'clasp' ? 0 : 0.6; f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 1e-4) f.set(0, 1, 0); f.normalize();
      p.to(s, v2.copy(this.reachP[s]).addScaledVector(n, S.palm * 0.35), { w, f: [f.x * d, f.y, f.z], n: [-n.x * d, -n.y, -n.z], g: G.grip ?? 0.25, e: [0.7, -1, -0.3] });
    }

    // feet stay put while standing
    if (!this.far && a.mode === 'walk' && !a.mount) lockFeet(this, O, a, scale, dt, grounded && !airborne && !!d.gait && !d.fn && this.move < 0.05 && !full && !act && !this.fidget?.clip?.startsWith('shift') && !a.data?.still && !S.skirt);
    // feet meet the ground
    if (grounded && !airborne && a.mode === 'walk' && ctx.world && far < FEEL.footIkM && !a.pitch && !a.roll) this.plantFeet(O, a, ctx, scale, ease);

    // --- write out
    for (let i = 0; i < BONES.length; i++) this.bones[i]?.quaternion.copy(O.q[i]);
    this.bones[0].position.copy(O.h);
    this.squash = ease(this.squash, this.wantSquash, 25);
    const rs = root.scale.x;
    if (this.squash > 0.005) { const k = this.squash; root.scale.set(rs * (1 + k * 0.35), rs * (1 - k), rs * (1 + k * 0.35)); this.squashed = rs; }
    else this.squashed = 0;
    if (far < 25) this.hands(O);
    const st = (fig.motion ||= {}); st.speed = this.speed; st.phase = this.phase; st.air = airborne; st.clip = act?.clip || stance; st.talk = this.talkW; st.lean = this.lean; st.bank = this.bank;
    this.express(dt, a, eyes, snap);
    this.fresh = false;
  }

  // Lean, twist and bend the knees to bring a far goal within reach.
  stoopTo(O, goals, free, ease) {
    const S = this.S, want = [0, 0, 0, 0]; let n = 0;
    if (free) for (const s in goals) {
      const G = goals[s]; if (G === true || G.lean === false || G.part === 'clasp') continue;
      const sh = S.P[ARM[s][1]], T = this.reachP[s], over = T.distanceTo(sh) - S.arm * 0.92;
      if (over <= 0 || over > S.arm * FEEL.reachGiveUp) continue;
      const w = this.reachW[s], dx = T.x - sh.x, dz = T.z - sh.z, dy = T.y - sh.y, hz = Math.hypot(dx, dz) || 1e-3;
      const low = clamp(-dy / S.arm - 0.6, 0, 1.5);
      want[0] += clamp(over / S.torso * 0.9 + low * 0.2, 0, FEEL.reachLeanRad) * w;
      want[1] += clamp(Math.atan2(dx, dz), -0.5, 0.5) * 0.6 * w;
      want[2] += clamp(low * 0.3, 0, FEEL.reachDip) * w;
      want[3] += clamp((over - S.torso * 0.3) / S.leg, 0, FEEL.reachStep) * (dz / hz) * w; n++;
    }
    const k = this.stoop; for (let i = 0; i < 4; i++) k[i] = ease(k[i], n ? want[i] / n : 0, 6);
    if (k[0] < 0.005 && Math.abs(k[1]) < 0.005 && k[2] < 0.005) return;
    const l = v3.copy(S.P[B.footL]), r = tmpV.copy(S.P[B.footR]);
    O.h.y -= k[2] * S.leg; O.h.z += k[3] * S.leg;
    O.add(B.spine, k[0] * 0.4, k[1] * 0.3).add(B.chest, k[0] * 0.35, k[1] * 0.35).add(B.chest2, k[0] * 0.25, k[1] * 0.35).add(B.head, -k[0] * 0.4);
    S.fk(O);
    if (k[2] > 0.005 || Math.abs(k[3]) > 0.005) { S.reach(O, 'legL', l, FWD, 1, true, true); S.reach(O, 'legR', r, FWD, 1, true, true); }
  }
  // Arms round a carried prop. The view then sets the prop between the hands.
  bearLoad(O, p, w, scale) {
    const S = this.S, P = this.poser.begin(O, this.c), how = p.carrier?.how || this.loadHow || 'both'; this.loadHow = how;
    const [W, H, D] = p.size.map(v => v * p.scale / scale), half = clamp(W / 2, S.arm * 0.15, S.shoulder + S.arm * 0.35);
    const sh = S.P[B.armL], cx = (S.P[B.armL].x + S.P[B.armR].x) / 2, cz = (S.P[B.armL].z + S.P[B.armR].z) / 2;
    const front = Math.max(S.front * 0.8, 0) + cz;
    if (how === 'over') {
      const y = S.P[B.head].y + S.headR * 1.9;
      for (const s of 'LR') P.to(s, v1.set(cx + (s === 'L' ? 1 : -1) * half * 0.8, y, cz + S.arm * 0.1), { w, f: [0, 0.2, 1], n: [0, 1, 0], g: 0.4, e: [1, 0, 0] });
    } else if (how === 'both') {
      const y = sh.y - S.arm * 0.55, z = front + Math.min(D * 0.4, S.arm * 0.45) + S.arm * 0.12;
      for (const s of 'LR') P.to(s, v1.set(cx + (s === 'L' ? 1 : -1) * half, y, z), { w, f: [0, 0, 1], n: H < W * 0.4 ? [-0.4, 1, 0] : [-1, 0.2, 0], g: 0.35, e: [0.6, -1, -0.3] });
    } else {
      const s = how[4], d = s === 'L' ? 1 : -1;
      P.to(s, v1.set(cx + d * S.shoulder * 0.8, sh.y - S.arm * 0.5, front + S.arm * 0.4), { w, f: [-0.2, 0, 1], n: [0, 1, 0], g: 0.3, e: [0.6, -1, -0.3] });
    }
  }

  layer(d, meta, P, t, u, n, w, mask, loop = false, flip = false) {
    if (w <= 0.001) return;
    const saved = [this.wantFace, this.wantFaceW, this.wantMouth, this.wantSquash];
    this.wantFace = null; this.wantMouth = 0; this.wantSquash = 0;
    if (flip) { P.mirror(); if (this.c.gaze) this.c.gaze.x *= -1; }
    this.flipped = flip;
    this.evalDef(d, meta, this.C, t, u, n, P, loop);
    if (d.lay && this.c.src) this.layOver(d, P, mask);
    if (flip) { P.mirror(); this.C.mirror(); if (this.c.gaze) this.c.gaze.x *= -1; }
    const mine = [this.wantFace, this.wantFaceW * w, this.wantMouth * w, this.wantSquash * w];
    [this.wantFace, this.wantFaceW, this.wantMouth, this.wantSquash] = saved;
    if (mine[0] && mine[1] > 0.05) { this.wantFace = mine[0]; this.wantFaceW = mine[1]; }
    this.wantMouth = Math.max(this.wantMouth, mine[2]); this.wantSquash = Math.max(this.wantSquash, mine[3]);
    P.blend(this.C, w, mask);
  }
  // Turn a performed gesture in this.C into one laid over P: the working arms replace P's, the rest adds its change.
  layOver(d, P, mask) {
    const C = this.C, R = this.ref ||= new Pose(), own = MASKS[d.lay], src = this.c.src, k = d.amp ?? 1;
    this.S.adapt(sample(this.lib, src, src.r ?? 0, R, this.S)); if (d.fit !== false) easeBend(this.S, R);
    const legs = !mask && d.legs !== false ? (d.legs ?? FEEL.legsIn) : 0;
    for (let i = 0; i < BONES.length; i++) {
      const o = own[i] || (i >= 6 && i < 14 ? d.other ?? 0 : 0);
      if (o >= 1) continue;
      q1.copy(R.q[i]).invert().premultiply(C.q[i]);           // change since the reference, in the parent's frame
      const s = i === 0 || i >= 14 ? legs : k;
      q2.identity().slerp(q1, Math.min(1, s));
      if (s > 1) q2.multiply(q3.identity().slerp(q1, s - 1));
      if (this.gather && (i === B.neck || i === B.head)) this.over.add(i - B.neck, q2, this.gather, this.flipped);
      q2.multiply(P.q[i]);
      if (o > 0) C.q[i].slerp(q2, 1 - o); else C.q[i].copy(q2);
    }
    C.h.sub(R.h).multiplyScalar(legs).add(P.h);
    for (let i = 0; i < 4; i++) if (!own[i < 2 ? B.handL : B.handR]) C.g[i] = P.g[i];
  }
  crouchBy(P, dy) {
    const S = this.S.fk(P), l = v3.copy(S.P[B.footL]), r = tmpV.copy(S.P[B.footR]);
    P.h.y += dy; S.fk(P);
    S.reach(P, 'legL', l, FWD, 1, true, true); S.reach(P, 'legR', r, FWD, 1, true, true);
  }
  seatFeet(P) {
    // On a seat of another height, keep the feet on the floor when they can reach it.
    const S = this.S.fk(P);
    for (const s of 'LR') {
      const f = S.P[LEG[s][2]], gap = f.y - S.ankle;
      if (Math.abs(gap) < 0.01 * S.leg || gap > 0.3 * S.leg) continue;
      v1.copy(f); v1.y = S.ankle; if (gap < 0) v1.z -= gap * 0.8;
      S.reach(P, 'leg' + s, v1, v2.set(s === 'L' ? 0.2 : -0.2, 0.6, 1), 1, true, true);
    }
  }
  plantFeet(O, a, ctx, scale, ease) {
    const S = this.S, cs = Math.cos(a.yaw), sn = Math.sin(a.yaw), lim = 0.35 * S.leg; let low = 0;
    ['L', 'R'].forEach((s, i) => {
      const f = S.P[LEG[s][2]], x = a.pos[0] + (f.x * cs + f.z * sn) * scale, z = a.pos[2] + (-f.x * sn + f.z * cs) * scale;
      const hit = ctx.world.ground(x, a.pos[1], z, lim * scale); let g = hit ? (hit.y - a.pos[1]) / scale : 0; if (!(Math.abs(g) < lim * 1.5)) g = 0;
      this.footY[i] = ease(this.footY[i], clamp(g, -lim, lim), 15); low = Math.min(low, this.footY[i]);
    });
    if (Math.abs(this.footY[0]) + Math.abs(this.footY[1]) < 0.005 * S.leg) return;
    const l = tmpV.copy(S.P[B.footL]), r = tmpV2.copy(S.P[B.footR]); l.y += this.footY[0]; r.y += this.footY[1];
    O.h.y += low; S.fk(O);
    S.reach(O, 'legL', l, S.bend(v2, 'legL').add(FWD), 1, true, true); S.reach(O, 'legR', r, S.bend(v2, 'legR').add(FWD), 1, true, true);
  }

  carry(P, s, g, w, fight) {
    const p = this.poser.begin(P, this.c), other = s === 'L' ? 'R' : 'L', bob = 0.02 * Math.sin(this.phase * Math.PI * 4) * this.move;
    const hold = (f, n, x) => ({ f, n, g: 0.85, w, ...x });
    switch (g) {
      case 'upright': p.arm(s, 0.2, -0.5 + bob, 0.5, { b: [0.05, 1, 0.1], k: [-0.2, 0, 1], g: 0.85, w }); break;
      case 'weapon': if (fight) p.grip(s, 0.9); else p.arm(s, 0.25 + p.g * 0.15, -0.8 + bob, 0.3, { b: [0.15, -0.2, 1], k: [0, -1, 0], g: 0.9, w }); break;
      case 'pole': if (fight) p.grip(s, 0.9); else p.arm(s, 0.3, -0.5, 0.35, { b: [0.03, 1, 0.08], k: [0, 0, 1], g: 0.9, w }); break;
      case 'bow': if (fight) p.grip(s, 0.9); else p.arm(s, 0.3, -0.7, 0.35, { b: [0, 0.8, 0.6], k: [0, -0.6, 0.8], g: 0.9, w }); break;
      case 'gun': p.mid(s, 0.5, -0.45, 0.3, { b: [-0.3, 0, 1], k: [0, -1, 0], g: 0.9, w }); p.mid(other, -0.1, -0.45, 0.65, hold([-0.5, 0, 1], [0, 1, 0])); break;
      case 'two': if (this.c.held === 'chair') p.pair(-0.35, -0.8 + bob, 0.9 + p.deep * 0.25, 0.3, { w }); else for (const k of 'LR') p.mid(k, 0.9, -0.45, 0.45, hold([0, 0, 1], [-1, 0, 0])); break;
      case 'read': p.mid(s, 0.4, -0.35, 0.5, hold([-0.3, 0.5, 1], [-0.5, 0.5, -0.5], { g: 0.5 })); break;
      case 'shield': p.arm(s, 0.15, -0.5, 0.45, hold([-0.7, 0, 1], [-0.7, 0, -0.7])); break;
      default: p.grip(s, 0.75, 0.7, w);
    }
  }

  hands(O) {
    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1, F = this.fingers[i];
      for (let f = 0; f < 5; f++) {
        const ch = F[f]; if (!ch.length) continue;
        const g = f < 2 ? O.g[i * 2] : Math.min(1, O.g[i * 2 + 1] + (f - 2) * 0.05);
        if (f === 0) { const k = Math.max(g, O.g[i * 2 + 1] * 0.8); ch[0].quaternion.copy(euler(q1, 0.3 * k, d * 0.5 * k, -d * 0.5 * k)); for (let j = 1; j < ch.length; j++) euler(ch[j].quaternion, 0, d * 0.6 * k, -d * 0.3 * k); }
        else for (let j = 0; j < ch.length; j++) ch[j].quaternion.set(0, 0, Math.sin(-d * g * CURL[j] / 2), Math.cos(g * CURL[j] / 2));
      }
    }
  }

  express(dt, a, gp, snap) {
    const fig = this.fig; let face = a.face || 'neutral', w = Math.min(1, (a.faceW ?? 1) * faceGain(this, a));
    if (a.line && !a.line.bark && face !== 'neutral') { this.lingered = face; this.linger = ACTING.faceLingerSec; this.lingerW = w; }
    else if (this.linger > 0) this.linger -= dt;
    if (this.wantFace && (face === 'neutral' || (!a.line && this.wantFaceW > 0.5 && a.act))) { face = this.wantFace; w = this.wantFaceW; }
    else if (face === 'neutral' && !a.line) {
      if (this.linger > 0) { face = this.lingered; w = this.lingerW * 0.75 * sm(0, ACTING.faceLingerSec, this.linger); }
      else if (this.hearFace && this.hearW > 0.02) { face = this.hearFace; w = this.hearW; }
    }
    const F = this.face, out = this.faceOut;
    if (face !== 'neutral' && F[face] === undefined) F[face] = 0;
    for (const k in out) delete out[k];
    for (const k in F) {
      const goal = k === face ? w : 0; F[k] = snap ? goal : follow(F[k], goal, FEEL.faceRate, dt);
      if (F[k] < 0.01 && !goal) delete F[k]; else out[k] = F[k];
    }
    this.blinkT -= dt; if (this.blinkT < -0.15) this.blinkT = this.rand() < 0.15 ? 0.12 : 1.8 + this.rand() * 3.5;
    out.blink = face === 'sleep' ? 1 : this.c.pal && a.act?.t > a.act.dur * 0.3 ? 1 : this.blinkT < 0 ? Math.sin(clamp(-this.blinkT / 0.15) * Math.PI) : 0;
    fig.setFace?.(out);
    let open = this.mouth, vis = a.line?.viseme;
    if (a.line && !vis) {
      const txt = a.line.text || '', i = Math.floor(clamp(a.line.t / Math.max(0.1, a.line.dur - 0.2)) * txt.length);
      if (i !== this.visI) { this.visI = i; const ch = (txt[i] || ' ').toLowerCase(); this.vis = VIS[ch] || (/[a-z]/.test(ch) ? (this.vis === 'rest' ? 'E' : this.vis) : 'rest'); }
      vis = this.vis; if (vis === 'M') open *= 0.2; else if (vis === 'rest') open *= 0.4;
    }
    if (!a.line && this.wantMouth > open) { open = this.wantMouth; vis = 'A'; }
    fig.setMouth?.(open, open > 0.03 || a.line ? vis || 'A' : 'rest', a.line?.lips || null);
    fig.setGaze?.(gp || null);
  }
}
const BEARING = { gait: true };
const SEAT_STILL = ['sglance'], TALK_FIT = { head: 0.4 }, SEAT_LIFE = { k: 1, arms: 0 };
const ZERO = [0, 0, 0, 0, 0], UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), tmpV = V3(), tmpV2 = V3(), CURL = [1.35, 1.6, 1.1];
