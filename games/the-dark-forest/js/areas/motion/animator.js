// The animator of one body: chooses takes, blends them inertially, and lays acting, gaze and contact over them.
// Pure; gfx/motion.js copies the result onto bones.
import { Pose, TI, NT, UPPER, maskOf } from '../../anim.js';
import { qmul, qinv, qaxis, qrot, qslerp, add } from '../../math.js';
import { clamp, lerp, damp, smooth, rng, noise1, wrap } from '../../util.js';
import { Body, LEG, ARM } from './kin.js';
import { FEEL, FAMILY, familyOf, HEARD, NODDY, GESTURE, guessGesture, persona, pickTalk, shapeOf, curve } from './acting.js';
import { authored, driftPoses, STANCE, TOUCH, UPPER_ONLY, AIR, SEATED, POSE } from './poses.js';

let SHARED = null;
export const shared = () => SHARED ||= { poses: authored(), drift: driftPoses() };

const A = new Pose(), B = new Pose(), C = new Pose();
const SPINE = [TI.spine, TI.chest, TI.upperChest];
const TALK_UP = maskOf({ spine: 0.25, chest: 0.5, upperChest: 0.6, neck: 0.8, head: 0.8, shoulder: 1, upperArm: 1, foreArm: 1, hand: 1 });
const TALK_AIR = maskOf({ spine: 0.3, chest: 0.5, upperChest: 0.6, neck: 0.7, head: 0.7, shoulder: 0.8, upperArm: 0.75, foreArm: 0.85, hand: 0.9 });
const LIFE = maskOf({ spine: 1, chest: 1, upperChest: 1, neck: 0.8, head: 0.8, shoulder: 1, upperArm: 0.6, foreArm: 0.6, hand: 0.8 });
const HEADM = maskOf({ neck: 1, head: 1, upperChest: 0.5, chest: 0.3 });
const FIDGETS = ['fid_face', 'fid_head', 'fid_neck', 'fid_dust'];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a)); };
const pre = (P, b, x, y, z, a) => { if (a) P.pre(b, qaxis(x, y, z, a)); };
const between = (r, [a, b]) => a + (b - a) * r();

// Critically damped spring.
class Spring {
  constructor(v = 0) { this.x = v; this.v = 0; }
  to(t, w, dt) { if (dt <= 0) return this.x; const f = 1 + 2 * dt * w, oo = w * w, hoo = dt * oo, hhoo = dt * hoo, k = 1 / (f + hhoo); const x = (f * this.x + dt * this.v + hhoo * t) * k; this.v = (this.v + hoo * (t - this.x)) * k; return (this.x = x); }
  set(v) { this.x = v; this.v = 0; return v; }
}

// Inertial blending: on a change, remember the gap between what was shown and what comes next and let it die away.
class Inertia {
  constructor() { this.o = new Float32Array(NT * 3); this.v = new Float32Array(NT * 3); this.r = new Float32Array(6); this.h = new Float32Array(8); this.t = 1; this.T = 0; }
  start(from, prev, to, T, dt) {
    this.t = 0; this.T = T;
    for (let i = 0; i < NT; i++) {
      const d = logq(qmul(from.get(i), qinv(to.get(i))));
      const vel = prev && dt > 0 ? logq(qmul(from.get(i), qinv(prev.get(i)))) : [0, 0, 0];
      for (let k = 0; k < 3; k++) { this.o[i * 3 + k] = d[k]; this.v[i * 3 + k] = clamp(vel[k] / (dt || 1), -6, 6) * 0.5; }
    }
    for (let k = 0; k < 3; k++) { this.r[k] = from.root[k] - to.root[k]; this.r[k + 3] = prev && dt > 0 ? clamp((from.root[k] - prev.root[k]) / dt, -3, 3) * 0.5 : 0; }
    for (let k = 0; k < 8; k++) this.h[k] = from.h[k] - to.h[k];
  }
  apply(p, dt) {
    if (this.t >= this.T) return;
    this.t += dt; const u = Math.min(1, this.t / this.T);
    // quintic decay that carries the incoming velocity
    const a = 1 - u * u * u * (u * (u * 6 - 15) + 10), b = this.t * (1 - u) ** 3;
    for (let i = 0; i < NT; i++) {
      const x = this.o[i * 3] * a + this.v[i * 3] * b, y = this.o[i * 3 + 1] * a + this.v[i * 3 + 1] * b, z = this.o[i * 3 + 2] * a + this.v[i * 3 + 2] * b;
      const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-6) continue;
      const s = Math.sin(l / 2) / l; p.pre(i, [x * s, y * s, z * s, Math.cos(l / 2)]);
    }
    for (let k = 0; k < 3; k++) p.root[k] += this.r[k] * a + this.r[k + 3] * b;
    for (let k = 0; k < 8; k++) p.h[k] = clamp(p.h[k] + this.h[k] * a, 0, 1);
  }
}
function logq(q) { const s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]); if (l < 1e-7) return [0, 0, 0]; const k = 2 * Math.atan2(l, q[3] * s) / l * s; return [q[0] * k, q[1] * k, q[2] * k]; }

export class Animator {
  constructor(lib, def, o = {}) {
    this.lib = lib; this.def = def; this.o = o; this.scale = o.scale || 1;
    this.body = new Body(def); this.t = o.seed ?? 0;
    this.r = rng(Math.floor(this.t * 7919) + 13);
    this.setWho(o.id || o.body || def.name || '');
    this.cur = new Pose(); this.tgt = new Pose(); this.base = new Pose(); this.basePrev = new Pose();
    this.inert = new Inertia();
    this.init = false; this.key = ''; this.stateT = 0; this.lift = 0;
    this.sp = 0; this.move = 0; this.phase = this.t % 1; this.oneShot = null;
    this.talkW = 0; this.talking = false; this.quiet = 9; this.line = null; this.shape = null; this.talkClip = null; this.talkT = 0; this.gest = null; this.gname = '';
    this.heard = null; this.reactIn = -1; this.fam = 'tell'; this.carry = { lean: 0, chin: 0, shrug: 0, open: 0, round: 0, tilt: 0 };
    this.yaw = new Spring(); this.pitch = new Spring(); this.twist = new Spring(); this.beat = new Spring(); this.energy = 0; this.beatI = 0;
    this.glance = [0, 0]; this.glanceT = 0; this.nextGlance = between(this.r, FEEL.glanceEveryS) * 0.6;
    this.nextFid = between(this.r, FEEL.fidgetEveryS); this.shift = new Spring(); this.shiftTo = 0; this.nextShift = 2 + this.r() * 6;
    this.nodT = -1; this.nods = 0; this.stanceW = 0; this.flip = this.r() < 0.5 ? -1 : 1;
    this.driftI = Math.floor(this.r() * 10); this.driftJ = this.driftI; this.driftK = 1; this.nextDrift = 8 + this.r() * 10;
    this.idleClip = this.pick(this.who.idle); this.restClip = this.idleClip; this.restT = this.t * 3;
    this.sitClip = this.who.sit || this.pick(['sit', 'sit3', 'sit_wait']);
    this.feet = [0, 1].map(() => ({ lock: false, at: [0, 0, 0], off: [0, 0, 0], step: -1, from: [0, 0, 0] }));
    this.drop = 0; this.lean = new Spring(); this.bank = new Spring(); this.lastYaw = null; this.seed = Math.floor(this.r() * 1000);
  }
  setWho(id) {
    this.who = persona(id, this.def); this.id = id;
    if (this.o.idle === 'slump') Object.assign(this.who, { amp: 0.4, rate: 0.75, lean: 0.16, round: 0.1, chin: 0.14, shrug: -0.04, idle: ['listen_sad'], walk: 'walk_sad', stance: null });
    else if (this.o.idle && this.o.idle !== 'fold') this.who.idle = [this.o.idle];
    else if (this.o.idle === 'fold' && !this.who.idle.includes('fold')) this.who.idle = ['fold', ...this.who.idle];
    if (this.o.walk) this.who.walk = this.o.walk;
    if (this.r && this.idleClip) { this.idleClip = this.restClip = this.pick(this.who.idle); this.sitClip = this.who.sit || this.sitClip; }
    // some people keep a stance, others only now and then
    this.stance = this.who.stance && (this.who.stance !== 'behind' || ['beihai', 'chang', 'evans', 'emperor', 'dongfang'].includes(this.who.id) || this.r() < 0.5) ? this.who.stance : null;
    if (this.stance === 'hips' && this.r() < 0.4) this.stance = null;
  }
  n(c) { return this.who.f && this.lib.clips[c + '_f'] ? c + '_f' : c; }
  pick(list) { const ok = list.filter(c => this.lib.has(c)); return ok.length ? ok[Math.floor(this.r() * ok.length)] : 'idle'; }
  S(c, t, out) { return this.lib.sample(this.n(c), t, out); }
  act(clip) { if (this.lib.has(clip)) this.oneShot = { clip: this.n(clip), t: 0 }; }

  // ---------------------------------------------------------------- choosing
  perform(dt, s, kind) {
    const r = this.r, F = FEEL;
    const talk = !!s.talk;
    if (talk) {
      const fresh = s.line ? s.line !== this.line : !this.talking;
      if (fresh) {
        this.line = s.line || null; this.shape = shapeOf(s.track, s.line?.t || '', s.dur || 0); this.beatI = 0; this.lineT = 0;
        const fam = familyOf(s.mood), keep = this.talking && this.talkClip && fam === this.fam && r() < 0.6;
        this.fam = fam;
        if (!keep) { this.talkClip = pickTalk(this.lib, this.who, s.mood, r, this.talkClip, this.shape.level); const c = this.lib.clip(this.talkClip); this.talkT = c.at ? c.at[Math.floor(r() * c.at.length)] : r() * c.dur; }
        const g = this.gname = s.gesture || guessGesture(s.line);
        if (GESTURE[g] && (this.who.amp > 0.5 || g === 'nod' || g === 'shake' || g === 'laugh')) {
          const clip = kind === 'sit' && g === 'shrug' ? 'sit_shrug' : this.pick(GESTURE[g]);
          this.gest = { clip: this.n(clip), t: 0, head: g === 'nod' || g === 'shake' };
        } else if (g === 'sigh') this.sigh = 0;
        if (!['angry', 'cold', 'stern', 'urgent'].includes(fam) && r() < 0.35) this.lookAway(0.5 + r() * 0.6, 0.6);
      }
      this.quiet = 0; this.talking = true;
    } else {
      this.quiet += dt; if (this.quiet > F.holdTalkS || s.listen) { if (this.talking) this.gname = ''; this.talking = false; }
      if (!s.line) this.line = null;
    }
    this.lineT = (this.lineT || 0) + dt;
    const at = s.line && s.at !== undefined ? s.at : this.lineT;
    this.at = at;

    // listening
    if (s.listen && s.heard && s.heard !== this.heard) { this.heard = s.heard; this.reactIn = between(r, F.listenDelayS); }
    if (this.reactIn >= 0 && (this.reactIn -= dt) < 0 && s.listen) {
      const heard = familyOf(s.mood); this.fam = HEARD[heard] || heard;
      const list = FAMILY[this.fam].listen, c = this.who.amp < 0.6 && r() < 0.6 ? this.idleClip : this.pick(list);
      if (c !== this.restClip && (this.fam !== this.restFam || r() < 0.3)) { this.restClip = this.who.idle.includes('fold') && r() < 0.4 ? 'fold' : c; this.restFam = this.fam; }
      if (r() < (NODDY.has(heard) ? F.nodChance : 0.12) * (this.who.amp < 0.6 ? 0.5 : 1)) { this.nodT = 0; this.nods = 1 + (r() < 0.55 ? 1 : 0); }
      else if ((heard === 'angry' || heard === 'scorn') && r() < 0.25) this.gest = { clip: this.n('shake'), t: 0, head: true, w: 0.6 };
      else if (heard === 'merry' && r() < 0.3 && this.who.amp > 0.7) this.gest = { clip: this.n('laugh'), t: 0, w: 0.6 };
    }
    if (!s.listen && !this.talking && (this.alone = (this.alone || 0) + dt) > 4) { this.restClip = this.idleClip; this.restFam = null; }
    if (s.listen || this.talking) this.alone = 0;

    // speech energy
    let e = 0, slow = 0;
    if (talk && this.shape) {
      const t = (s.line ? at : at % this.shape.dur) + F.leadS;
      e = curve(this.shape, 'e', t); slow = curve(this.shape, 'slow', t);
      const bs = this.shape.beats; if (this.beatI > 0 && bs[this.beatI - 1] > t) this.beatI = 0;
      while (this.beatI < bs.length && bs[this.beatI] <= t) { if (t - bs[this.beatI] < 0.2) { this.beat.v += 2.2; this.beatSide = r() * 2 - 1; } this.beatI++; }
    }
    this.beat.to(0, 9, dt); this.energy = damp(this.energy, e, 10, dt);
    this.slow = damp(this.slow || 0, talk ? 0.45 + 0.55 * slow : 0, talk ? 5 : 2.5, dt);
    this.talkW = damp(this.talkW, this.talking ? 1 : 0, this.talking ? 5 : 2.2, dt);
    const fam = FAMILY[this.fam] || FAMILY.tell;
    this.talkT += dt * (fam.rate || 1) * this.who.rate * (0.75 + 0.4 * this.slow);

    // carriage of the mood
    const on = this.talking ? 1 : s.listen ? 0.45 : 0;
    for (const k in this.carry) this.carry[k] = damp(this.carry[k], (fam[k] || 0) * on * (k === 'tilt' ? this.flip : 1) + (k === 'lean' && this.gname === 'whisper' ? 0.08 : k === 'lean' && this.gname === 'shout' ? 0.06 : 0), 2.5, dt || 10);

    if (this.gest) { this.gest.t += dt; if (this.gest.t > this.lib.clip(this.gest.clip).dur) this.gest = null; }
    if (this.sigh !== undefined && (this.sigh += dt) > 2.6) this.sigh = undefined;
    if (this.nodT >= 0 && (this.nodT += dt) > this.nods * 0.5) this.nodT = -1;

    // glances away and shifts of weight
    if (this.glanceT > 0) { if ((this.glanceT -= dt) <= 0) this.glance = [0, 0]; }
    else if ((this.nextGlance -= dt) <= 0) { this.nextGlance = between(r, F.glanceEveryS); this.lookAway(between(r, F.glanceS), s.look !== undefined ? 0.7 : 1.3); }
    if ((this.nextShift -= dt) <= 0) { this.nextShift = between(r, F.shiftEveryS); this.shiftTo = (this.shiftTo > 0 ? -1 : 1) * (0.5 + r() * 0.5); }
    this.shift.to(this.shiftTo, 2.2, dt);
  }
  lookAway(t, k = 1) { this.glanceT = t; this.glance = [(this.r() < 0.5 ? -1 : 1) * (0.2 + this.r() * 0.3) * k, (this.r() - 0.6) * 0.2 * k]; }

  // ---------------------------------------------------------------- one frame
  update(dt, s) {
    const lib = this.lib, P = this.tgt, who = this.who, L = this.body.hip;
    this.t += dt;
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 10, dt) : sp;
    const mv = clamp((sp - 0.08) / 0.45, 0, 1);
    this.move = this.init ? damp(this.move, mv, mv > this.move ? 10 : 7, dt) : mv;

    let name = s.pose || 'idle'; const alias = POSE[name];
    let pose = alias ? (lib.has(alias.clip) || shared().poses[alias.clip] ? alias.clip : alias.or || 'idle') : name;
    if (this.move > 0.5 && !AIR.has(pose)) pose = 'idle';
    const kind = pose === 'float' ? 'air' : SEATED(pose) ? 'sit' : pose === 'idle' || pose === 'talk' ? 'stand' : 'other';
    if (alias?.chat && !s.talk) s = { ...s, talk: true };
    this.perform(dt, s, kind);
    const fam = FAMILY[this.fam] || FAMILY.tell, amp = clamp(fam.amp * who.amp * (this.gname === 'whisper' ? 0.5 : this.gname === 'shout' ? 1.2 : 1), 0.2, 1.15);

    let key = pose, fade = FEEL.blendS, lift = 0, stance = null, grounded = true, gaze = 1;
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > lib.clip(this.oneShot.clip).dur || (this.move > 0.6 && this.oneShot.clip !== 'hit')) this.oneShot = null; }
    const layer = this.gest && this.gest.clip;

    if (this.oneShot) {
      const c = lib.clip(this.oneShot.clip); key = '!' + c.name; fade = 0.15;
      lib.sample(c, c.name === 'bench' ? 1 + this.oneShot.t : this.oneShot.t, P);
      if (c.name === 'bench' && this.oneShot.t > 1.1) this.oneShot = null;
      gaze = 0.3;
    } else if (kind === 'stand') {
      let rest = alias?.stance ? pose : this.restClip;
      if (pose === 'talk') rest = this.idleClip;
      stance = alias?.stance ? (alias.stance === 'none' ? null : alias.stance) : this.stance;
      if (stance && !alias && rest === 'fold') rest = 'idle';
      if (rest === 'fold' && stance) stance = null;
      // idle business when nobody is talking
      if (!this.talking && !s.listen && !alias && !stance && !this.gest && this.move < 0.1 && (this.nextFid -= dt) <= 0) {
        this.nextFid = between(this.r, FEEL.fidgetEveryS);
        if (who.amp > 0.6 && lib.has('fid_face') && rest !== 'fold') this.gest = { clip: this.n(this.pick(FIDGETS)), t: 0, fid: true };
      }
      if (this.gest?.fid && (this.talking || s.listen || this.move > 0.2)) this.gest = null;
      this.restT += dt * who.rate;
      const speaking = this.talking && this.talkClip && !(rest === 'fold' && amp < 0.6);
      if (speaking) {
        key = 'T' + this.talkClip; fade = FEEL.talkInS;
        this.S(rest === 'fold' ? 'idle' : rest, this.restT, P); lib.sample(this.talkClip, this.talkT, A);
        P.blend(A, clamp(amp * (0.7 + 0.3 * this.slow), 0, 1));
      } else { key = 'S' + rest; fade = this.key[0] === 'T' ? FEEL.talkOutS : 0.8; this.S(rest, this.restT, P); }
      if (layer && this.gest && !this.gest.head) { key = 'G' + layer; fade = FEEL.gestureS; lib.sample(layer, this.gest.t, A); P.blend(A, this.gest.w ?? 1); }
      if (this.move > 0.01) { this.gait(dt, s, B); P.blend(B, smooth(this.move)); }
    } else if (kind === 'sit') {
      let c = pose === 'sit' || pose === 'sittalk' ? (s.table ? 'sit_table' : this.sitClip) : pose;
      if (!s.table && c === 'sit' && this.fam === 'fear' && this.who.f) c = 'sit_nervous';
      key = 'C' + c; this.restT += dt * who.rate; this.S(c, this.restT, P);
      if (this.talkW > 0.01 && this.talkClip) {
        lib.sample(this.talkClip, this.talkT, A);
        const w = this.talkW * clamp(amp * (0.65 + 0.35 * this.slow), 0, 1) * 0.9;
        // arms come off the lap to speak; the trunk takes only the movement
        P.add(A, lib.mean(this.talkClip), w, HEADM); P.blend(A, w, SIT_ARMS);
      }
      if (this.gest && !this.gest.head && !this.gest.fid) { const g = this.gest, d = lib.clip(g.clip).dur, w = smooth(g.t / 0.3) * smooth((d - g.t) / 0.4) * (g.w ?? 1); lib.sample(g.clip, g.t, A); if (g.clip.startsWith('sit')) P.blend(A, w); else P.blend(A, w * 0.8, TALK_UP); }
      lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (kind === 'air') {
      key = 'air'; fade = 0.6; grounded = false; this.drift(dt, s, P, amp);
    } else {
      const K = shared().poses, t = this.t;
      if (this.key !== pose) this.stateT = 0;
      if (pose === 'crouch_point') {
        this.S('crouch', t, P); P.blend(K.point, 1, RIGHT_ARM);
        P.setWorld(TI.upperArmR, qmul(qaxis(1, 0, 0, -clamp(s.lookUp || 0, -0.5, 0.6)), K.point.world(TI.upperArmR)));
      } else if (lib.clips[pose] && pose !== 'kneel') {
        const c = lib.clip(this.n(pose));
        let tt = c.loop ? t : this.stateT;
        if (pose === 'call') tt = (t % (c.dur + 2));
        if (pose === 'cheer' && (this.seed & 1)) { lib.sample(this.n('cheer2'), t, P); }
        else if (pose === 'crouch' && this.talkW > 0.01) { lib.sample(c, tt, P); P.blend(this.S('crouch_talk', this.talkT, A), this.talkW); }
        else lib.sample(c, tt, P);
        if (pose === 'lie') { lift = (s.seat || 0) / this.scale; grounded = false; gaze = 0; this.lying(P); }
        if (c.kind === 'loco') { grounded = false; }
        if (['work', 'bench', 'pickup', 'inspect', 'dig', 'write', 'read', 'notes', 'texting', 'getup', 'fall', 'bow'].includes(pose)) gaze = 0.25;
      } else if (K[pose]) {
        P.copy(K[pose]); this.authoredLife(pose, P, s);
        if (UPPER_ONLY.has(pose)) { this.S('idle', t, A); A.blend(P, 1, UPPER); P.copy(A); P.add(this.S('listen', t * 0.8, B), lib.mean(this.n('listen')), 0.8, HEADM); }
        if (AIR.has(pose) || pose === 'lotus' || pose === 'lie') grounded = false;
        if (pose === 'kneel') { grounded = false; gaze = 0.6; }
        if (pose === 'kneel' || pose === 'kneel2' || pose === 'pray') { grounded = false; P.add(this.S('listen', t * 0.7, B), lib.mean(this.n('listen')), 1.2, LIFE); }
        if (pose === 'lie') lift = (s.seat || 0) / this.scale;
        if (['lie', 'stiff', 'dive', 'pray'].includes(pose)) gaze = 0;
        if (AIR.has(pose)) fade = 0.25;
      } else { this.S('idle', t, P); }
    }
    this.stateT += dt;

    // ---- blend
    if (key !== this.key) {
      this.wasInit = this.init;
      if (this.init) this.inert.start(this.base, this.basePrev, P, this.move > 0.3 ? FEEL.moveBlendS : fade, this.lastDt || dt);
      else this.inert.T = 0;
      this.key = key;
    }
    this.basePrev.copy(this.base); this.inert.apply(P, dt); this.base.copy(P); this.lastDt = dt || this.lastDt;
    this.lift = this.init && dt ? damp(this.lift, lift, 10, dt) : lift;
    const body = this.body; body.lift = this.lift;

    // ---- layers
    const still = pose === 'stiff' || pose === 'lie';
    const cheap = s.cheap;
    if (!still) this.carriage(P, dt, s, kind, amp);
    if (this.gest?.head) { const g = this.gest, d = lib.clip(g.clip).dur, w = smooth(g.t / 0.25) * smooth((d - g.t) / 0.4); lib.sample(g.clip, g.t, A); P.add(A, lib.mean(g.clip), w * 1.3 * (g.w ?? 1), HEADM); }
    this.look(P, dt, s, kind, gaze);

    // ---- contact
    const wantStance = stance && kind === 'stand' && !this.oneShot ? (this.talking ? (who.amp < 0.6 ? 0.7 : stance === 'hips' ? 0.5 : 0) : this.gest && !this.gest.head ? 0 : 1) * (1 - this.move) : 0;
    this.stanceW = this.init ? damp(this.stanceW, wantStance, 3.5, dt) : wantStance;
    if (stance) this.lastStance = stance;
    if (!cheap || kind === 'sit') {
      body.fk(P);
      if (grounded && kind !== 'air') this.plant(P, dt, s, kind);
      if (this.stanceW > 0.01 && STANCE[this.lastStance]) this.hold(P, STANCE[this.lastStance], smooth(this.stanceW), this.lastStance);
      if (kind === 'sit' && s.table) this.onTable(P, s);
      if (TOUCH[pose] && !this.oneShot) this.touch(P, TOUCH[pose], smooth(this.stateT / 0.4 + (this.wasInit ? 0 : 1)));
      if (s.reach) for (let k = 0; k < 2; k++) if (s.reach[k]) body.reach(P, 2 + k, s.reach[k], null, s.reachW ?? 1);
    }
    this.cur.copy(P); this.kind = kind; this.init = true;
    return this.cur;
  }

  // ---------------------------------------------------------------- layers
  gait(dt, s, out) {
    const lib = this.lib, v = this.sp / (this.body.hip * this.scale), w = this.who.walk;
    let set;
    if (w === 'sneak') set = v < 3.5 ? ['sneak'] : ['jog', 'run'];
    else set = [w === 'walk_slow' || w === 'walk_sad' || w === 'walk_old' ? w : 'walk_slow', w === 'walk_slow' ? 'walk' : w === 'walk_sad' || w === 'walk_old' ? 'walk' : w, 'walk_fast', 'jog', 'run', 'sprint'];
    const cs = set.map(c => lib.clip(this.n(c))).filter((c, i, a) => c.v && a.indexOf(c) === i).sort((a, b) => a.v - b.v);
    if (!cs.length) { lib.sample('walk', this.phase, out); this.phase += dt; return; }
    let i = 0; while (i < cs.length - 2 && v > cs[i + 1].v) i++;
    const a = cs[i], b = cs[Math.min(i + 1, cs.length - 1)];
    // between a walk and a run the change is quick
    let k = b === a ? 0 : clamp((v - a.v) / (b.v - a.v), 0, 1);
    if (a.v < 2 && b.v > 2.2) k = smooth((k - 0.3) / 0.4);
    const stride = lerp(a.v * a.dur, b.v * b.dur, k);
    this.phase = (this.phase + dt * clamp(v, 0.35, 9) / stride) % 1;
    lib.sample(a, this.phase * a.dur, out);
    if (k > 0.01) out.blend(lib.sample(b, this.phase * b.dur, C), k);
  }

  drift(dt, s, P, amp) {
    const D_ = shared().drift, t = this.t, sd = this.seed, lib = this.lib, suit = this.who.suit;
    if (suit) { this.driftI = this.driftJ = 10 + (sd & 1); }
    if ((this.nextDrift -= dt) <= 0 && !suit) { this.nextDrift = 10 + this.r() * 14; this.driftI = this.driftJ; this.driftJ = Math.floor(this.r() * 10); this.driftK = 0; }
    this.driftK = Math.min(1, this.driftK + dt / 4);
    P.copy(D_[this.driftI]); if (this.driftI !== this.driftJ) P.blend(D_[this.driftJ], smooth(this.driftK));
    const n = (f, k) => noise1(t * f + k * 7.3, sd + k);
    // the whole body wanders slowly about its place
    const m = suit ? 0.6 : 1;
    P.root[0] += n(0.11, 1) * 0.07 * m; P.root[1] += n(0.13, 2) * 0.06 * m; P.root[2] += n(0.09, 3) * 0.06 * m;
    pre(P, 0, 1, 0, 0, n(0.1, 4) * 0.07 * m); pre(P, 0, 0, 0, 1, n(0.08, 5) * 0.06 * m); pre(P, 0, 0, 1, 0, n(0.07, 6) * 0.1 * m);
    // limbs lag and float on their own
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, [a, b, c] = ARM[k], [th, sh, ft] = LEG[k];
      pre(P, a, 0, 0, 1, n(0.21, 10 + k) * 0.09 * g); pre(P, a, 1, 0, 0, n(0.17, 12 + k) * 0.12);
      rot(P, b, 0, 1, 0, -g * n(0.23, 14 + k) * 0.14); rot(P, c, 0, 0, 1, n(0.3, 16 + k) * 0.12);
      rot(P, th, 1, 0, 0, n(0.15, 18 + k) * 0.12); rot(P, th, 0, 0, 1, n(0.12, 20 + k) * 0.05); rot(P, sh, 1, 0, 0, n(0.19, 22 + k) * 0.14); rot(P, ft, 1, 0, 0, n(0.25, 24 + k) * 0.1);
      P.h[k * 3] += n(0.3, 26 + k) * 0.08; P.h[k * 3 + 1] += n(0.27, 28 + k) * 0.08;
    }
    // small corrections: now and then a hand sculls to hold station
    const cyc = (t + sd) % 13, sc = cyc < 2.4 ? Math.sin(cyc / 2.4 * Math.PI) : 0;
    if (sc > 0) { const k = (Math.floor((t + sd) / 13) + sd) & 1, [a, b, c] = ARM[k], g = k ? -1 : 1, ph = Math.sin(cyc * 4.5); pre(P, a, 0, 0, 1, g * sc * 0.12); rot(P, c, 0, 0, 1, ph * 0.3 * sc); rot(P, b, 0, 1, 0, -g * ph * 0.1 * sc); P.h[k * 3] -= 0.25 * sc; P.h[k * 3 + 1] -= 0.25 * sc; }
    // captured life in the trunk and head
    const life = this.n(this.talking ? 'listen' : this.restClip === 'fold' ? 'listen' : this.restClip);
    P.add(lib.sample(life, t * 0.7, A), lib.mean(life), 1.3 * m, LIFE);
    if (this.talkW > 0.01 && this.talkClip) {
      lib.sample(this.talkClip, this.talkT * 0.9, A);
      const w = this.talkW * clamp(amp * (0.5 + 0.5 * this.slow), 0, 1) * (suit ? 0.7 : 1);
      P.add(A, lib.mean(this.talkClip), w, HEADM); P.blend(A, w, AIR_ARMS);
      // a gesture pushes back on a body with nothing to brace against
      pre(P, 0, 1, 0, 0, -0.03 * this.slow * w); rot(P, LEG[0][0], 1, 0, 0, 0.05 * this.slow);
    }
    if (this.gest && !this.gest.head && !this.gest.fid) { const g = this.gest, d = lib.clip(g.clip).dur, w = smooth(g.t / 0.35) * smooth((d - g.t) / 0.5) * (g.w ?? 1); lib.sample(g.clip, g.t, A); P.blend(A, w * 0.85, TALK_AIR); }
  }

  authoredLife(pose, P, s) {
    const t = this.t, br = Math.sin(t * 1.6);
    if (pose === 'haul') {
      const k = Math.sin(t * 3.2), k2 = Math.sin(t * 3.2 + 2.2), eff = 0.6 + 0.4 * noise1(t * 0.8, 3);
      rot(P, 'spine', 1, 0, 0, k * 0.05 * eff); rot(P, 'chest', 0, 1, 0, k2 * 0.08 * eff); rot(P, 'chest', 0, 0, 1, k * 0.04);
      pre(P, 'upperArmL', 1, 0, 0, k * 0.12 * eff); pre(P, 'upperArmR', 1, 0, 0, -k * 0.12 * eff);
      rot(P, 'foreArmL', 0, 1, 0, -0.25 - k * 0.2); rot(P, 'foreArmR', 0, 1, 0, 0.25 - k * 0.2);
      rot(P, 'thighL', 1, 0, 0, Math.sin(t * 5) * 0.25); rot(P, 'thighR', 1, 0, 0, -Math.sin(t * 5) * 0.25); rot(P, 'shinL', 1, 0, 0, 0.2 + Math.sin(t * 5 + 1) * 0.2); rot(P, 'shinR', 1, 0, 0, 0.2 - Math.sin(t * 5 + 1) * 0.2);
      rot(P, 'head', 0, 1, 0, noise1(t * 1.3, 5) * 0.25); P.root[1] += k * 0.03 * eff;
      // shivering
      rot(P, 'upperChest', 0, 0, 1, Math.sin(t * 38) * 0.006);
    }
    if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(t * 8) * 0.15); }
    if (pose === 'aim') { rot(P, 'thighL', 1, 0, 0, br * 0.08); rot(P, 'thighR', 1, 0, 0, -br * 0.08); rot(P, 'upperArmR', 0, 0, 1, (s.kick || 0) * Math.sin(t * 40) * 0.03); }
    if (pose === 'dive') { rot(P, 'thighL', 1, 0, 0, br * 0.06); rot(P, 'thighR', 1, 0, 0, -br * 0.06); }
    if (pose === 'guard') { rot(P, 'chest', 0, 1, 0, Math.sin(t * 5) * 0.06); rot(P, 'spine', 1, 0, 0, Math.sin(t * 6) * 0.03); }
    if (pose === 'pull') { const k = Math.sin(t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
    if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(t * 9) * 0.03);
    if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(t * 4) * 0.15);
    if (pose === 'point') { const up = clamp(s.lookUp || 0, -0.5, 0.6); pre(P, 'upperArmR', 1, 0, 0, -up + noise1(t * 1.5, 2) * 0.03); pre(P, 'upperArmR', 0, 1, 0, clamp(s.look || 0, -0.6, 0.6) * 0.6); }
  }

  lying(P) {
    // propped a little on a pillow; the head turns toward company
    rot(P, 'upperChest', 1, 0, 0, 0.06); rot(P, 'neck', 1, 0, 0, 0.2);
    const y = clamp(this.lieYaw || 0, -0.9, 0.9); rot(P, 'neck', 0, 1, 0, y * 0.4); rot(P, 'head', 0, 1, 0, y * 0.6);
    rot(P, 'head', 1, 0, 0, this.beat.x * 0.3);
  }

  carriage(P, dt, s, kind, amp) {
    const w = this.who, c = this.carry, t = this.t, k = kind === 'other' ? 0.4 : 1, mv = 1 - this.move * 0.5;
    let lean = (w.lean + c.lean) * k, chin = (w.chin + c.chin) * k, shrug = (w.shrug + c.shrug) * k, open = (w.open + c.open) * k * mv, round = (w.round + c.round) * k, tilt = (w.tilt + c.tilt) * k;
    if (kind === 'air') { lean *= 0.5; round *= 0.5; }
    // breath, and the long breath of a sigh
    const br = Math.sin(t * FEEL.breathHz * 6.283 * (this.fam === 'fear' || this.fam === 'urgent' ? 1.5 : 1));
    let sg = 0; if (this.sigh !== undefined) sg = this.sigh < 1 ? smooth(this.sigh) : (1 - 1.3 * smooth((this.sigh - 1) / 1.2)) * (1 - smooth((this.sigh - 2.2) / 0.4));
    shrug += br * 0.008 + sg * 0.07; lean += -br * 0.008 - sg * 0.05; if (this.sigh > 1) chin += 0.06 * Math.sin((this.sigh - 1) / 1.6 * Math.PI);
    // beats of speech
    const bt = this.beat.x * FEEL.beatRad * 4 * amp, side = this.beatSide || 0;
    let nod = bt * 0.5;
    if (this.nodT >= 0) nod += 0.1 * (0.5 - 0.5 * Math.cos(this.nodT / 0.5 * Math.PI * 2)) * (1 - 0.4 * this.nodT / (this.nods * 0.5));
    lean += bt * 0.25;
    // moving: lean into starts and turns
    if (kind === 'stand') {
      const acc = clamp(((s.speed || 0) - this.sp) * 0.06, -0.1, 0.14); lean += this.lean.to(acc, 8, dt);
      if (s.yaw !== undefined && dt > 0) { const dy = this.lastYaw === null ? 0 : wrap(s.yaw - this.lastYaw) / dt; this.lastYaw = s.yaw; const bank = this.bank.to(clamp(-dy * this.sp * 0.012, -0.15, 0.15), 6, dt); pre(P, 0, 0, 0, 1, bank); }
    }
    rot(P, SPINE[0], 1, 0, 0, lean * 0.4); rot(P, SPINE[1], 1, 0, 0, lean * 0.35 + round * 0.5); rot(P, SPINE[2], 1, 0, 0, lean * 0.25 + round * 0.5);
    const back = -(lean + round) * 0.75 + chin + nod;
    rot(P, TI.neck, 1, 0, 0, back * 0.45); rot(P, TI.head, 1, 0, 0, back * 0.55);
    rot(P, TI.head, 0, 0, 1, tilt); rot(P, TI.head, 0, 1, 0, side * bt * 0.4);
    for (let i = 0; i < 2; i++) {
      const g = i ? -1 : 1, sh = TI.shoulderL + i * 4;
      pre(P, sh, 0, 0, 1, g * shrug); pre(P, sh, 0, 1, 0, -g * round * 0.8);
      pre(P, sh + 1, 0, 0, 1, g * (open - shrug * 0.7));
      if (this.talkW > 0.05 && (side > 0) === !i) rot(P, sh + 2, 0, 1, 0, g * bt * 1.2);
    }
    if (kind === 'stand' && this.move < 0.5) {
      const x = this.shift.x * FEEL.shiftM * w.sway * (1 - this.move);
      P.root[0] += x; pre(P, 0, 0, 0, 1, x * 1.2); rot(P, SPINE[1], 0, 0, 1, -x * 1.4);
    }
  }

  look(P, dt, s, kind, gaze) {
    const F = FEEL, has = s.look !== undefined && s.look !== null;
    if (s.pose === 'lie') { this.lieYaw = damp(this.lieYaw || 0, has ? clamp(s.look, -1, 1) * 0.8 : 0, 2, dt || 10); return; }
    let ty = has ? s.look : 0, tp = s.lookUp || 0;
    if (Math.abs(ty) > 2.2) ty = 0; // behind: let it go
    const free = this.move > 0.5 ? 0.5 : 1;
    ty = (ty + this.glance[0] * (s.steady ? 0.3 : 1)) * gaze; tp = (tp + this.glance[1] * (s.steady ? 0.3 : 1)) * gaze;
    ty = clamp(ty, -F.headMaxRad * free - (kind === 'stand' ? 0.3 : 0), F.headMaxRad * free + (kind === 'stand' ? 0.3 : 0)); tp = clamp(tp, -F.pitchMaxRad, F.pitchMaxRad);
    const share = kind === 'sit' ? 0.45 : kind === 'air' ? 0.5 : kind === 'stand' ? F.torsoShare * (1 - this.move) : 0.15;
    const tw = clamp(ty * share * smooth(Math.abs(ty) / 0.5), -F.torsoMaxRad, F.torsoMaxRad);
    if (!this.init) { this.yaw.set(ty); this.pitch.set(tp); this.twist.set(tw); }
    // the head leads and the trunk follows
    const y = this.yaw.to(ty, F.headPerS * (0.7 + 0.3 * this.who.rate), dt), p = this.pitch.to(tp, F.headPerS * 0.8, dt), t = this.twist.to(tw, F.torsoPerS, dt);
    this.lookA = y; this.lookP = p;
    this.aimW = this.init ? damp(this.aimW || 0, has ? gaze : 0, 4, dt) : has ? gaze : 0;
    if (Math.abs(y) + Math.abs(p) + Math.abs(t) < 1e-3 && this.aimW < 0.01) return;
    if (kind === 'air') pre(P, 0, 0, 1, 0, t * 0.5);
    const st = kind === 'air' ? t * 0.5 : t;
    for (const b of SPINE) rot(P, b, 0, 1, 0, st / 3);
    // aim in body space so that a leaning trunk does not skew the turn
    // take out most of where the take itself was looking, keeping its quick movement
    const fw = qrot(P.world(TI.head), [0, 0, 1]), cy = wrap(Math.atan2(fw[0], fw[2]) - t), cp = Math.asin(clamp(fw[1], -1, 1));
    if (!this.init || this.ownY === undefined) { this.ownY = cy; this.ownP = cp; }
    this.ownY = damp(this.ownY, cy, 3, dt); this.ownP = damp(this.ownP, cp, 3, dt);
    const fix = this.aimW * 0.8;
    const h = clamp(y - t - this.ownY * fix, -F.headMaxRad, F.headMaxRad), pp = clamp(p - (this.ownP + (this.who.chin + this.carry.chin) * -0.6) * fix, -0.7, 0.7);
    const cw = P.world(TI.upperChest), ci = qinv(cw);
    const q = qmul(qaxis(0, 1, 0, h), qaxis(1, 0, 0, -pp));
    const part = k => qmul(qmul(ci, qslerp([0, 0, 0, 1], q, k)), cw);
    P.pre(TI.neck, part(0.4));
    const nw = qmul(cw, P.get(TI.neck));
    P.pre(TI.head, qmul(qmul(qinv(nw), qslerp([0, 0, 0, 1], q, 0.6)), nw));
  }

  // Feet stay where they were set down, follow the ground, and step when the body turns away from them.
  plant(P, dt, s, kind) {
    const b = this.body, F = this.feet, sc = this.scale;
    const W = s.world, cs = W ? Math.cos(W.yaw) : 1, sn = W ? Math.sin(W.yaw) : 0;
    const toW = p => (W ? [W.x + (p[0] * cs + p[2] * sn) * sc, W.y + p[1] * sc, W.z + (-p[0] * sn + p[2] * cs) * sc] : p.slice());
    const toL = p => { if (!W) return p.slice(); const x = (p[0] - W.x) / sc, z = (p[2] - W.z) / sc; return [x * cs - z * sn, (p[1] - W.y) / sc, x * sn + z * cs]; };
    const tgt = [0, 1].map(k => b.P[LEG[k][2]].slice()), g = [0, 0];
    const moving = this.move > 0.3;
    if (kind === 'sit') {
      // on a high seat the feet hang; on a low one the knees rise
      for (let k = 0; k < 2; k++) { const y = tgt[k][1] - this.lift; tgt[k][1] = Math.max(b.ankle * 0.9, y + Math.max(0, this.lift - 0.06)); if (this.lift < 0) tgt[k][2] -= this.lift * 0.8; }
    }
    if (s.ground && W && kind !== 'sit') for (let k = 0; k < 2; k++) { const w = toW(tgt[k]); g[k] = clamp((s.ground(w[0], w[2]) - W.y) / sc, -0.35, 0.35); }
    for (let k = 0; k < 2; k++) {
      const f = F[k], c = P.h[6 + k], T = tgt[k];
      if (kind === 'sit' || !W) { f.lock = false; continue; }
      const here = toW(T);
      if (!this.init || (f.last && Math.hypot(here[0] - f.last[0], here[2] - f.last[2]) > 1.5)) { f.lock = false; f.off = [0, 0, 0]; f.step = -1; }
      f.last = here;
      if (f.step >= 0) {
        f.step += dt / 0.32; const u = smooth(f.step), a = toL(f.from);
        const lift = Math.sin(Math.min(1, f.step) * Math.PI) * 0.06;
        if (f.step >= 1 || moving) { f.step = -1; f.lock = !moving; f.at = here; f.off = [0, 0, 0]; }
        else { T[0] = lerp(a[0], T[0], u); T[2] = lerp(a[2], T[2], u); T[1] += lift; continue; }
      }
      if (f.lock) {
        const a = toL(f.at), d = Math.hypot(a[0] - T[0], a[2] - T[2]);
        if (c < 0.4 || d > (moving ? 0.25 : 0.6)) { f.lock = false; f.off = [a[0] - T[0], 0, a[2] - T[2]]; }
        else if (!moving && d > 0.09 && F[1 - k].step < 0) {
          const o = F[1 - k], oa = o.lock ? toL(o.at) : tgt[1 - k], od = Math.hypot(oa[0] - tgt[1 - k][0], oa[2] - tgt[1 - k][2]);
          if (d >= od || !o.lock) { f.step = 0; f.from = f.at.slice(); f.lock = false; T[0] = a[0]; T[2] = a[2]; continue; }
          T[0] = a[0]; T[2] = a[2]; continue;
        } else { T[0] = a[0]; T[2] = a[2]; continue; }
      } else if (c > 0.7 && (moving ? this.move > 0.8 : true)) {
        f.lock = true; T[0] += f.off[0]; T[2] += f.off[2]; f.at = toW(T); f.off = [0, 0, 0]; continue;
      }
      const e = Math.exp(-dt * (moving ? 14 : 8)); f.off[0] *= e; f.off[2] *= e; T[0] += f.off[0]; T[2] += f.off[2];
    }
    // lower the hips so the lower foot can reach
    const drop = Math.min(0, g[0], g[1]);
    this.drop = this.init ? damp(this.drop, drop, 12, dt) : drop;
    if (Math.abs(this.drop) > 1e-4) { P.root[1] += this.drop / b.hip; b.fk(P); }
    for (let k = 0; k < 2; k++) {
      const T = tgt[k]; T[1] += g[k];
      if (T[1] < b.ankle * 0.8 + g[k]) T[1] = b.ankle * 0.8 + g[k];
      const cur = b.P[LEG[k][2]];
      if (Math.abs(T[0] - cur[0]) + Math.abs(T[1] - cur[1]) + Math.abs(T[2] - cur[2]) > 1e-4) b.reach(P, k, T);
    }
  }

  hold(P, S, w, name) {
    const b = this.body, L = b.hip, hip = b.P[0], hw = b.W[0], f = qrot(hw, [0, 0, 1]), yaw = qaxis(0, 1, 0, Math.atan2(f[0], f[2]));
    const wide = b.J[TI.thighL][0] / (0.117 * L);
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, ww = name === 'hips' && k === (this.seed & 1) ? w * (this.talking ? 0 : 1) : w;
      if (ww < 0.01) continue;
      const m = v => qrot(yaw, [v[0] * g, v[1], v[2]]);
      const at = add(hip, m([S.at[0] * L * (name === 'hips' || name === 'pockets' ? wide : 1), S.at[1] * L + (k ? 0.015 : 0), (S.at[2] + (k ? S.dz : 0) * (name === 'behind' ? -1 : 1)) * L]));
      b.reach(P, 2 + k, at, m(S.pole), ww, false);
      b.hand(P, k, m(S.dir), m(S.palm), ww);
      for (let i = 0; i < 3; i++) P.h[k * 3 + i] = lerp(P.h[k * 3 + i], S.curl * (i === 1 ? 0.85 : 1), ww);
    }
  }

  touch(P, list, w) {
    const b = this.body, k0 = b.hip / 0.946;
    for (const T of list) {
      const g = T.k ? -1 : 1, i = TI[T.on === 'thigh' ? (T.k ? 'thighR' : 'thighL') : T.on], m = v => qrot(b.W[i], [v[0] * g, v[1], v[2]]);
      b.reach(P, 2 + T.k, add(b.P[i], m(T.at.map(x => x * k0))), m(T.pole), w, false);
      b.hand(P, T.k, m(T.dir), m(T.palm), w);
      for (let j = 0; j < 3; j++) P.h[T.k * 3 + j] = lerp(P.h[T.k * 3 + j], T.curl, w);
    }
  }

  // Forearms come to rest on the table in front.
  onTable(P, s) {
    const b = this.body, y = s.table.y / this.scale + 0.035, z = Math.max(s.table.z / this.scale + 0.12, 0.3);
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, cur = b.P[ARM[k][2]], busy = k === (this.seed & 1) ? this.talkW * 0.8 : this.talkW * 0.3;
      const T = [clamp(cur[0] * g, 0.1, 0.26) * g, y, clamp(Math.max(cur[2], z), z, 0.5)];
      b.reach(P, 2 + k, T, [g * 0.7, -1, -0.2], 1 - busy);
      b.hand(P, k, [-g * 0.5, -0.05, 1], [0, -1, 0], (1 - busy) * 0.8);
    }
  }
}
const RIGHT_ARM = maskOf({ shoulderR: 1, upperArmR: 1, foreArmR: 1, handR: 1 });
const SIT_ARMS = maskOf({ shoulder: 0.7, upperArm: 0.85, foreArm: 1, hand: 1 });
const AIR_ARMS = maskOf({ shoulder: 0.6, upperArm: 0.7, foreArm: 0.9, hand: 1 });
