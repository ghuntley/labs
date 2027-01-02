// Per-figure animator: turns actor state into bone rotations every frame.
import { CAST, WEAPONS, CLIPS } from '../core/vocab.js';
import { REST, REF_HIP_HEIGHT } from '../core/rig.js';
import { rng } from '../core/util.js';
import { clamp, lerp, damp, smooth, wrap, qmul, qinvmul, qmulinv, qrot, qirot, qaxis, qeuler, qexp, qnlerp, qslerp, qfromto, qalign, qcopy, qid, spring, wobble, noise } from './math.js';
import { BODY, NB, B, CH, HC, Pose, Skel, REF, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { Inertia, MASKS, layer, additive } from './blend.js';
import { HAND_POSES, PROP_GRIP, FINGER_BONES, fingerPose } from './hands.js';
import { Face } from './face.js';
import { Ragdoll } from './ragdoll.js';
import { styleFor, EMO_TALK } from './style.js';
import { TUNE as T } from './tuning.js';
import { procedural } from './procedural.js';

const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _v = new Float64Array(3), _v2 = new Float64Array(3), _v3 = new Float64Array(3);
const SPINES = [SPINE, CHEST, UCHEST];

// Gait sets. Each direction lists clips from slow to fast.
const SETS = {
  m: { f: ['walk_slow', 'walk', 'jog_slow', 'jog', 'run', 'sprint'], b: ['walk_back', 'run_back'], l: ['strafe_l', 'strafe_run_l'], r: ['strafe_r', 'strafe_run_r'] },
  f: { f: ['walk_f_slow', 'walk_f', 'jog_f', 'run_f', 'sprint'], b: ['walk_back', 'run_back'], l: ['strafe_l', 'strafe_run_l'], r: ['strafe_r', 'strafe_run_r'] },
  fight: { f: ['fight_walk', 'jog', 'run', 'sprint'], b: ['fight_back', 'run_back'], l: ['fight_strafe_l', 'strafe_run_l'], r: ['fight_strafe_r', 'strafe_run_r'] },
  crouch: { f: ['crouch_walk'], b: ['crouch_walk'], l: ['crouch_walk'], r: ['crouch_walk'], omni: true },
  sneak: { f: ['sneak'], omni: true },
  limp: { f: ['limp', 'run_hurt'], omni: true },
};
const STANDING = /^(idle|talk|listen|arms_crossed|hands_hips|phone_talk|smoke|search|carry|hands_up|hands_head|bound|offer_hands|cry)/;
const FIGHT = /^(fight_|guard|stance_)/;
const GUNBASE = /^(pistol_|rifle_|smg_|dual_|aim_hold|cover_idle)/;
// Base clips whose upper body rides on locomotion when the actor moves.
const CARRY = /^(talk|listen|arms_crossed|hands_hips|phone_talk|smoke|carry|hands_up|hands_head|bound|search|cry|pistol_|rifle_|smg_|dual_|aim_hold|guard)/;

export const GUNS = {
  pistol: { idle: 'pistol_idle', aim: 'pistol_aim', fire: 'pistol_fire' },
  deagle: { idle: 'pistol_idle', aim: 'pistol_aim', fire: 'pistol_fire' },
  dual: { idle: 'dual_idle', aim: 'dual_aim', fire: 'dual_fire' },
  smg: { idle: 'smg_idle', aim: 'smg_aim', fire: 'smg_fire', grip: [0, 0.0, 0.2] },
  rifle: { idle: 'rifle_idle', aim: 'rifle_aim', fire: 'rifle_fire', grip: [0, 0.02, 0.3] },
  shotgun: { idle: 'rifle_idle', aim: 'rifle_aim', fire: 'rifle_fire', grip: [0, 0.02, 0.32] },
  lightning_rifle: { idle: 'rifle_idle', aim: 'rifle_aim', fire: 'rifle_fire', grip: [0, 0.02, 0.3] },
  minigun: { idle: 'minigun_idle', aim: 'minigun_fire', fire: 'minigun_fire', grip: [0.05, 0.12, 0.3] },
};
function gunOf(a) {
  const r = a.held?.handR, l = a.held?.handL;
  if (!r || WEAPONS[r]?.kind !== 'gun' && !GUNS[r]) return null;
  if (l && (WEAPONS[l]?.kind === 'gun' || GUNS[l])) return GUNS.dual;
  return GUNS[r] || (WEAPONS[r]?.hands === 2 ? GUNS.rifle : GUNS.pistol);
}
// Carry pose for hand props while otherwise idle or walking.
const PROP_CARRY = { briefcase: 'carry_side', duffel: 'carry_side', glass_drink: 'carry_front', mug: 'carry_front', bottle: 'carry_front', flashlight: 'carry_light', clipboard: 'carry_front', book: 'carry_front', tray: 'carry', cellphone: null };

export class Animator {
  constructor(lib, fig, actor) {
    this.lib = lib; this.fig = fig; this.actor = actor;
    const seed = (actor?.seed ?? 1) * 7919 + 13;
    this.rand = rng(seed); this.seed = seed % 97;
    // skeleton from the figure's rest offsets
    const off = new Float32Array(NB * 3);
    this.bones = BODY.map(n => fig.bones[n] || null);
    const hipH = fig.hipHeight || fig.rest?.hips?.y || REF_HIP_HEIGHT;
    this.k = hipH / REF_HIP_HEIGHT;
    for (let b = 0; b < NB; b++) {
      const r = fig.rest?.[BODY[b]] || this.bones[b]?.position;
      if (r && this.bones[b]) { off[b * 3] = r.x; off[b * 3 + 1] = r.y; off[b * 3 + 2] = r.z; }
      else for (let i = 0; i < 3; i++) off[b * 3 + i] = REF.off[b * 3 + i] * this.k;
    }
    this.sk = new Skel(off);
    // scale root motion by leg length so strides match
    this.k = this.sk.legLen / REF.legLen || this.k;
    // place this body's hip joints where the reference body's would be
    const tl = B.thighL * 3, fl = B.footL * 3;
    const ankle = off[1] + off[tl + 1] + off[B.shinL * 3 + 1] + off[fl + 1];
    this.hipOff = [0, (REST.thighL[1] - REST.footL[1]) * this.k + ankle - (REST.hips[1] * this.k + off[tl + 1]), REST.thighL[2] * this.k - off[tl + 2]];
    this.fingers = FINGER_BONES.map(l => l.map(n => fig.bones[n] || null));
    this.hasFingers = this.fingers.some(l => l.some(Boolean));
    this.fq = new Float32Array(60); this.hand = new Float32Array(HC * 2); this.hand.set(HAND_POSES.relaxed, 0); this.hand.set(HAND_POSES.relaxed, 7);
    const cast = actor?.cast || fig.id || 'civilian', build = CAST[cast]?.[2] || 'm';
    this.build = build; this.style = styleFor(cast, actor?.costume || fig.costume, build, actor?.seed);
    if (actor?.data?.style && typeof actor.data.style === 'object') this.style = { ...this.style, ...actor.data.style };
    this.face = new Face(this.rand, this.style.blink ?? 1);
    this.pose = new Pose(); this.out = new Pose(); this.tmp = new Pose(); this.tmp2 = new Pose(); this.tmp3 = new Pose(); this.ref = new Pose(); this.fin = new Pose(); this.rag = new Pose();
    this.inert = new Inertia(); this.inertU = new Inertia();
    this.ragdoll = null;
    this.xf = (x, y, z, o, i) => this.toWorld(x, y, z, o, i);
    this.ixf = (x, y, z, o, i) => this.toModel(x, y, z, o, i);
    this.rootQ = new Float64Array(4); this.rootInv = new Float64Array(4);
    this.onStep = null;
    this.reset();
  }

  reset() {
    this.fresh = true; this.time = this.rand() * 10; this.inert.on = false;
    this.baseKey = ''; this.baseT = this.rand() * 5; this.phase = this.rand(); this.moveW = 0; this.speed = 0; this.dir = 0; this.moving = false;
    this.actSeq = -1; this.act = null; this.actClip = null; this.actT = 0; this.actMode = '';
    this.auto = null; // self-driven one-shot (landing, fidget)
    this.upKey = ''; this.upW = 0; this.upClip = null; this.upT = 0; this.upPrev = null; this.upMix = 1;
    this.airT = 0; this.air = false; this.fallV = 0; this.aimHold = 0;
    this.sp = new Float32Array(40); // springs
    this.lookW = 0; this.glance = null; this.glanceT = 2 + this.rand() * 3;
    this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
    this.feet = [0, 1].map(() => ({ lock: false, w: 0, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, gy: 0, nx: 0, ny: 1, nz: 0, step: -1, fx: 0, fz: 0, fyaw: 0, yaw: 0, planted: false }));
    this.pelvis = 0; this.lag = 0; this.turning = false; this.lastYaw = null; this.lastPos = null; this.vel = [0, 0, 0]; this.acc = 0;
    this.ikW = [0, 0, 0, 0]; this.ikP = [0, 1, 2, 3].map(() => [0, 0, 0]);
    this.hp = this.actor?.hp; this.flinchSeq = undefined; this.flinchK = 0;
    this.ragdoll && (this.ragdoll.on = false); this.ragSrc = null; this.ragW = 0; this.deadT = -1;
    this.acc_dt = 0; this.skip = 0; this.face.reset(); this.talkHold = 0; this.stanceHold = 0; this.recoil = 0;
    this.groundY = null;
  }
  dispose() { this.disposed = true; this.lib.live.delete(this); }

  clip(n) { return n ? this.lib.get(n) : null; }
  pick(...names) { for (const n of names) { const c = n && this.lib.get(n); if (c) return c; } return null; }

  // ------------------------------------------------------------ spaces
  toWorld(x, y, z, o, i) { qrot(o, i, this.rootQ, 0, x, y, z); o[i] += this.rp[0]; o[i + 1] += this.rp[1]; o[i + 2] += this.rp[2]; return o; }
  toModel(x, y, z, o, i) { return qirot(o, i, this.rootQ, 0, x - this.rp[0], y - this.rp[1], z - this.rp[2]); }

  // ------------------------------------------------------------ main
  update(dt, a, ctx = {}) {
    if (this.disposed) return;
    a = a || this.actor || {}; this.actor = a;
    dt = dt > 0 ? Math.min(dt, 0.25) : 0;
    // crowd throttling
    const dist = ctx.dist ?? 0, hero = ctx.g && ctx.g.player === a;
    this.lod = ctx.lod ?? (hero || dist < T.lodNearM ? 0 : dist < T.lodMidM ? 1 : dist < T.lodFarM ? 2 : 3);
    if (this.lib.low && !hero && this.lod < 1 && dist > 6) this.lod = 1;
    if (T.throttle && this.lod >= 1 && !this.fresh && dt > 0) {
      const every = this.lod === 1 ? (this.lib.low ? 2 : 1) : this.lod === 2 ? 2 : 4;
      this.acc_dt += dt;
      const urgent = (a.act?.seq ?? -1) !== this.actSeq && this.lod < 3;
      if (++this.skip < every && !urgent) return;
      dt = Math.min(this.acc_dt, 0.25); this.acc_dt = 0; this.skip = 0;
    } else { this.acc_dt = 0; this.skip = this.seed % 2; }
    this.ctx = ctx;
    const root = this.fig.root;
    if (root) { this.rp = [root.position.x, root.position.y, root.position.z]; const q = root.quaternion; this.rootQ[0] = q.x; this.rootQ[1] = q.y; this.rootQ[2] = q.z; this.rootQ[3] = q.w; }
    else { this.rp = a.pos || [0, 0, 0]; qeuler(this.rootQ, 0, a.pitch || 0, a.yaw || 0, a.roll || 0); }
    this.rootInv[0] = -this.rootQ[0]; this.rootInv[1] = -this.rootQ[1]; this.rootInv[2] = -this.rootQ[2]; this.rootInv[3] = this.rootQ[3];
    this.time += dt;
    this.sense(dt, a);
    this.evaluate(dt, a);
    this.procedural(dt, a, ctx);
    this.physics(dt, a, ctx);
    this.write(dt, a);
    this.fresh = false;
  }

  // ------------------------------------------------------------ read motion
  sense(dt, a) {
    const p = this.rp, yaw = a.yaw || 0;
    if (!this.lastPos) { this.lastPos = [...p]; this.lastYaw = yaw; }
    let dyaw = wrap(yaw - this.lastYaw);
    if (dt > 0) {
      const vx = (p[0] - this.lastPos[0]) / dt, vy = (p[1] - this.lastPos[1]) / dt, vz = (p[2] - this.lastPos[2]) / dt;
      const jump = Math.hypot(vx, vy, vz) * dt;
      if (jump > 3) { this.fresh = true; this.vel = [0, 0, 0]; dyaw = 0; this.lag = 0; for (const f of this.feet) { f.lock = false; f.w = 0; f.step = -1; f.planted = false; } }
      else { const k = 1 - Math.exp(-15 * dt); this.vel[0] += (vx - this.vel[0]) * k; this.vel[1] += (vy - this.vel[1]) * k; this.vel[2] += (vz - this.vel[2]) * k; }
      this.yawRate = damp(this.yawRate || 0, clamp(dyaw / dt, -12, 12), 10, dt);
      this.lastPos[0] = p[0]; this.lastPos[1] = p[1]; this.lastPos[2] = p[2]; this.lastYaw = yaw;
      this.dyaw = dyaw;
    } else this.dyaw = 0;
    const sp = Math.max(0, a.speed || 0);
    const prev = this.speed;
    this.rawSpeed = sp;
    this.speed = this.fresh ? sp : damp(this.speed, sp, T.speedDampK, dt);
    if (dt > 0) this.acc = damp(this.acc, clamp((this.speed - prev) / dt, -30, 30), 8, dt);
    const was = this.moving;
    this.moving = was ? sp > T.moveStopMps : sp > T.moveStartMps;
    if (was && !this.moving) this.stopV = Math.max(this.peakV || 0, prev);
    this.peakV = this.moving ? Math.max(damp(this.peakV || 0, sp, 3, dt), sp) : 0;
    if (this.moving) {
      const md = a.moveDir; let d = 0;
      if (md && (md[0] || md[2])) d = wrap(Math.atan2(md[0], md[2]) - yaw);
      else if (Math.hypot(this.vel[0], this.vel[2]) > 0.3) d = wrap(Math.atan2(this.vel[0], this.vel[2]) - yaw);
      // small deviations while turning toward the path are not strafes
      if (!a.ctrl && Math.abs(d) < 1.2 && !a.strafe) d *= smooth((Math.abs(d) - 0.6) / 0.6) * 0.5;
      this.dir = !was || this.fresh ? d : this.dir + wrap(d - this.dir) * (1 - Math.exp(-T.dirDampK * dt));
      this.dir = wrap(this.dir);
    }
    // airborne
    const grounded = a.grounded !== false || a.mode !== 'ground' && a.mode !== undefined;
    if (!grounded) { this.airT += dt; this.fallV = Math.min(this.fallV, a.vel?.[1] || this.vel[1]); if (!this.air && (this.airT > T.airDelaySec || (a.vel?.[1] || 0) > 1)) this.air = true; }
    else {
      if (this.air && T.autoAir && !a.act && -this.fallV > T.landMinMps) this.play(-this.fallV > T.landHardMps ? 'land_hard' : 'land', 0.06);
      this.air = false; this.airT = 0; this.fallV = 0;
    }
  }
  play(name, fade = 0.1, o = {}) {
    const c = this.clip(name); if (!c) return false;
    this.auto = { clip: c, t: 0, fade, ...o }; this.cut = fade; return true;
  }

  // ------------------------------------------------------------ choose and blend clips
  resolveBase(a) {
    let base = a.base || 'idle';
    const g = this.ctx.g, gun = this.gun;
    if (a.mode === 'fly' && (base === 'idle' || base === 'fly' || base === 'fly_hover')) base = this.speed > 4 || Math.hypot(...this.vel) > 6 ? 'fly' : 'fly_hover';
    if (base === 'idle' || base === 'walk' || base === 'run' || base === 'jog' || base === 'sprint') {
      if (a.crouch) return 'crouch_idle';
      if (gun) return this.aiming ? gun.aim : gun.idle;
      if (T.autoStance && g && this.inFight(a, g)) return this.style.fight;
      return this.style.idle;
    }
    if (a.crouch && !/crouch|cover/.test(base) && (FIGHT.test(base) || GUNBASE.test(base))) return gun ? 'cover_idle' : 'crouch_idle';
    if (base === 'fight_idle') { if (gun) return this.aiming || a.team === 'foe' ? gun.aim : gun.idle; return this.style.fight; }
    if (gun && this.aiming && /_idle$/.test(base) && GUNBASE.test(base)) return gun.aim;
    if (this.build === 'f') { if (base === 'sit' && this.clip('sit_f')) return 'sit_f'; if (base === 'sit_talk' && this.clip('sit_talk_f')) return 'sit_talk_f'; if (base === 'listen') return 'listen_f'; if (base === 'talk') return 'talk_f'; }
    return base;
  }
  inFight(a, g) {
    if (a.data?.stance === false) return false;
    if (this.stanceHold > 0) return true;
    const c = g.combat;
    return !!(c && c.enc && a === g.player && !g.cine && g.can?.('melee') && a.alive !== false);
  }

  gaitSet(base) {
    const fem = this.build === 'f';
    if (/crouch|cover/.test(base)) return SETS.crouch;
    if (base === 'sneak') return SETS.sneak;
    if (base === 'limp') return SETS.limp;
    if (FIGHT.test(base)) return fem ? (SETS.fightF ||= { ...SETS.fight, f: ['fight_walk', 'jog_f', 'run_f', 'sprint'] }) : SETS.fight;
    const c = this.clip(base);
    if (c?.m.v && !/^(walk|jog|run|sprint)$/.test(base)) return (c.set ||= { f: [base], omni: true });
    if (this.style.walk && this.clip(this.style.walk)) return (this.styled ||= { ...(fem ? SETS.f : SETS.m), f: [this.style.walk, ...(fem ? SETS.f : SETS.m).f.slice(2)] });
    return fem ? SETS.f : SETS.m;
  }

  // Sample one direction of a gait set at the current speed. Returns ground speed of the result.
  gait(list, speed, out) {
    let lo = null, hi = null;
    for (let i = 0; i < list.length; i++) {
      const c = this.clip(list[i]); if (!c) continue;
      const v = (c.m.v || 1.5) * this.k;
      if (v <= speed) { if (!lo || v > lo.m.v * this.k) lo = c; } else if (!hi || v < hi.m.v * this.k) hi = c;
    }
    if (!lo && !hi) { lo = this.clip('walk'); if (!lo) { out.reset(); return 1.5; } }
    if (!lo || !hi) { const c = lo || hi; c.sample(this.phase * c.dur, out, this.lod < 2); return (c.m.v || 1.5) * this.k; }
    const v0 = lo.m.v * this.k, v1 = hi.m.v * this.k, w = (speed - v0) / (v1 - v0);
    lo.sample(this.phase * lo.dur, out, this.lod < 2);
    if (w > 0.01) { hi.sample(this.phase * hi.dur, this.tmp3, this.lod < 2); out.blend(this.tmp3, w); }
    this.gaitDur = lerp(lo.dur, hi.dur, w);
    return lerp(v0, v1, w);
  }
  gaitOne(list, speed, out) { this.gaitDur = 0; const v = this.gait(list, speed, out); if (!this.gaitDur) { let c = null, bd = 1e9; for (const n of list) { const k = this.clip(n); if (k && Math.abs(k.m.v * this.k - v) < bd) { bd = Math.abs(k.m.v * this.k - v); c = k; } } this.gaitDur = c ? c.dur : 1; } this.stride = v * this.gaitDur; return this.stride; }

  locomotion(dt, set, out) {
    const sp = Math.max(this.speed, 0.3), d = this.dir, ad = Math.abs(d);
    let stride, warp = 0;
    if (set.omni) { stride = this.gaitOne(set.f, sp, out); warp = clamp(d, -1.2, 1.2); if (ad > 2) { warp = wrap(d - Math.PI); this.reverse = true; } else this.reverse = false; }
    else {
      this.reverse = false;
      // choose the dominant pair; hips twist toward the true direction
      const side = d > 0 ? set.l : set.r, sideA = d > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (ad < 1.75) {
        const w = smooth((ad - 0.55) / 0.75);
        if (w < 1) { stride = this.gaitOne(set.f, sp, out); warp = clamp(d, -T.maxWarpRad, T.maxWarpRad) * (1 - w); }
        if (w > 0) { const s2 = this.gaitOne(side, sp, w < 1 ? this.tmp2 : out); if (w < 1) { out.blend(this.tmp2, w); stride = lerp(stride, s2, w); } else stride = s2; warp += clamp(wrap(d - sideA), -0.6, 0.6) * w; }
      } else {
        const w = smooth((ad - 1.75) / 0.6);
        if (w < 1) stride = this.gaitOne(side, sp, out);
        if (w > 0) { const s2 = this.gaitOne(set.b, sp, w < 1 ? this.tmp2 : out); if (w < 1) { out.blend(this.tmp2, w); stride = lerp(stride, s2, w); } else stride = s2; }
        warp = w < 0.5 ? clamp(wrap(d - sideA), -0.5, 0.5) : clamp(wrap(d - Math.PI), -T.maxWarpRad, T.maxWarpRad);
      }
    }
    this.warp = this.fresh ? warp : damp(this.warp || 0, warp, 10, dt);
    // advance by distance covered so planted feet stay put
    const adv = (this.rawSpeed * dt) / Math.max(0.2, stride);
    this.phase = (this.phase + (this.reverse ? -adv : adv) + 1) % 1;
    if (Math.abs(this.warp) > 0.01) {
      qaxis(_q, 0, 0, 1, 0, this.warp); qmul(out.q, 0, _q, 0, out.q, 0);
      qrot(out.p, 0, _q, 0, out.p[0], out.p[1], out.p[2]);
      qaxis(_q, 0, 0, 1, 0, -this.warp * 0.3);
      for (const b of SPINES) qmul(out.q, b * 4, _q, 0, out.q, b * 4);
    }
  }

  evaluate(dt, a) {
    const P = this.pose;
    this.gun = gunOf(a);
    const act = a.act && a.act.clip ? a.act : null;
    if (act && /_fire$|shoot/.test(act.clip)) this.aimHold = T.aimHoldSec; else this.aimHold -= dt;
    this.aiming = !!((a.aim && (a.aim.w ?? 1) > 0.05) || this.aimHold > 0);
    this.stanceHold -= dt;
    let fade = -1, sharp = false;
    if (this.cut !== undefined) { fade = this.cut; this.cut = undefined; }

    // ---- base
    const baseName = this.resolveBase(a);
    let base = this.clip(baseName) || this.clip(a.base) || this.clip('idle');
    const canMove = a.mode !== 'fly' && (STANDING.test(baseName) || FIGHT.test(baseName) || GUNBASE.test(baseName) || /crouch/.test(baseName) || !!base?.m.v || baseName === 'idle' || !this.clip(baseName));
    const key = base ? base.name : '';
    if (key !== this.baseKey) {
      if (!this.fresh && this.baseKey) fade = Math.max(fade, GUNBASE.test(key) && GUNBASE.test(this.baseKey) ? 0.15 : T.baseFadeSec);
      // continue seamlessly from a transition clip that ended in this pose
      if (this.lastEnd === key || this.lastEnd === baseName) { this.baseT = 0; fade = Math.min(fade, 0.12); }
      else if (base && !base.loop) this.baseT = 0;
      this.baseKey = key;
    }
    this.base = base; this.baseName = baseName;
    this.baseT += dt * (a.baseSpeed || 1);
    const wantMove = canMove && this.moving ? 1 : 0;
    const rate = dt / T.moveBlendSec;
    if (this.fresh) this.moveW = wantMove;
    else this.moveW = wantMove > this.moveW ? Math.min(1, this.moveW + rate * 1.3) : Math.max(0, this.moveW - rate);
    if (wantMove && this.moveW <= rate * 1.3 + 1e-6 && !this.fresh) this.phase = this.rand() < 0.5 ? 0.3 : 0.8; // start mid-stance

    const air = T.autoAir && this.air && canMove && this.clip('fall');
    if (!!air !== !!this.wasAir) { if (!this.fresh) fade = Math.max(fade, air ? 0.12 : 0.08); this.wasAir = !!air; }

    if (air) {
      const up = (a.vel?.[1] || 0) > 0.5 ? this.clip('jump_air') : null;
      (up || air).sample(this.airT, P);
      this.full = 'air';
    } else if (base) {
      const isGait = !!base.m.v;
      if (isGait && this.moveW <= 0) {
        // a gait used as a base while standing: idle in that style
        const idle = /fight/.test(baseName) ? this.clip(this.style.fight) : /crouch|sneak/.test(baseName) ? this.clip('crouch_idle') : /pistol/.test(baseName) ? this.clip('pistol_idle') : /rifle/.test(baseName) ? this.clip('rifle_idle') : null;
        if (idle || a.mode !== 'fixed' && /walk|jog|run|sprint|strafe|limp|fight/.test(baseName)) (idle || this.pick(this.style.idle, 'idle')).sample(this.baseT, P);
        else base.sample(this.baseT, P);
      } else if (this.moveW < 1) base.sample(this.baseT, P, this.lod < 2);
      if (this.moveW > 0) {
        const set = this.gaitSet(isGait && /pistol|rifle/.test(baseName) ? 'idle' : baseName);
        const tgt = this.moveW < 1 ? this.tmp : P;
        this.locomotion(dt, set, tgt);
        // carry the base's upper body over the gait
        const carry = CARRY.test(baseName) || (isGait && /pistol|rifle/.test(baseName)) || (FIGHT.test(baseName) && this.speed > 2.2 && !isGait);
        if (carry) {
          base.sample(isGait ? this.phase * base.dur : this.baseT, this.tmp2);
          const gunny = GUNBASE.test(baseName);
          const w = FIGHT.test(baseName) && !/^guard/.test(baseName) ? 0.75 * (1 - smooth((this.speed - 4.5) / 2)) : 1;
          layer(tgt, this.tmp2, w, gunny ? MASKS.upperFull : MASKS.upper, gunny ? 1 : 0.3);
        }
        if (this.moveW < 1) P.blend(tgt, smooth(this.moveW));
      }
      this.full = '';
    } else P.reset();

    // ---- upper layer: conversation gestures and carried props
    this.upperLayer(dt, a, P, baseName);

    // ---- self-driven one-shots
    if (this.auto) {
      const A = this.auto; A.t += dt;
      const cancel = act || (A.fidget && (this.moving || a.speaking || baseName !== A.base)) || (A.clip.name === 'land' && this.moving && A.t > 0.12);
      if (cancel || A.t >= A.clip.dur) { if (cancel || !A.fidget) fade = Math.max(fade, cancel ? 0.15 : 0.2); this.auto = null; if (cancel && A.fidget) fade = 0.25; }
      else if (A.fidget) { A.clip.sample(A.t, this.tmp); const w = smooth(A.t / 0.5) * smooth((A.clip.dur - A.t) / 0.6); layer(P, this.tmp, w * 0.9, MASKS.upper); }
      else A.clip.sample(A.t, P);
    }

    // ---- action
    const seq = act ? act.seq ?? 0 : -1;
    if (seq !== this.actSeq || (act && act !== this.act)) {
      const prev = this.actClip, prevMode = this.actMode;
      this.lastEnd = prev?.m.end;
      this.actSeq = seq; this.act = act; this.actClip = act ? this.resolveAct(act.clip, a) : null;
      if (this.actClip) {
        const c = this.actClip, m = c.m;
        const still = !this.moving && this.moveW < 0.3;
        const seated = !canMove;
        let mode = 'full';
        if (m.add === 2) mode = 'add';
        else if (act.upper) {
          if (m.add) mode = 'add';
          else if (m.mask) mode = m.mask;
          else mode = still && !seated && !this.gun && STANDING.test(baseName) && !CARRY.test(baseName) && !m.gun ? 'most' : 'upper';
        } else if (m.add && !still) mode = 'add';
        else if (seated && !m.seat && !m.noik && /^(sit|lie)/.test(baseName) && !m.hits && !m.start && !m.end && !CLIPS[c.name]?.root) mode = m.mask || 'upper';
        if (m.gun === 'fire' && (this.moving || act.upper)) mode = 'upper';
        this.actMode = mode;
        if (m.hits || /^(block|parry|dodge)/.test(c.name)) this.stanceHold = 4;
        if (m.gun === 'fire') this.recoil = 1;
        const userFade = act.fade !== undefined && act.fade !== 0.15 ? act.fade : null;
        const f = userFade ?? m.fade ?? (m.hits ? T.strikeFadeSec : T.fadeSec);
        sharp = !!(m.hits || m.add || f < 0.1);
        if (mode !== 'add' || prevMode === 'full') fade = f;
        if (m.gun === 'fire' && prev && prev.m.gun === 'fire') fade = -1;
        if (mode === 'add') c.frame(0, this.ref);
        this.auto = null;
      } else if (prev && prevMode !== 'add') {
        fade = prev.m.fadeOut ?? (prev.m.hits ? 0.18 : T.fadeOutSec);
        if (this.lastEnd && (this.lastEnd === key)) { this.baseT = 0; base.sample(0, P); fade = 0.1; }
      }
      if (!act) this.actMode = '';
    }
    this.actW = 0;
    if (this.actClip && act) {
      const c = this.actClip; let t = act.t || 0;
      const dur = act.dur || c.dur;
      if (Math.abs(dur - c.dur) > 1e-3 && dur > 0) t *= c.dur / dur;
      if (act.loop && !c.loop) t %= c.dur;
      this.actT = t;
      const S = this.tmp;
      if (c.loop || !act.loop) c.sample(t, S, this.lod < 2); else c.sample(t, S);
      if (act.mirror) S.mirror();
      const mode = this.actMode, w = act.w ?? 1;
      if (mode === 'full') { if (w >= 1) P.copy(S); else P.blend(S, w); this.actW = w; }
      else if (mode === 'add') {
        const e = c.m.add === 2 ? 1 : smooth((c.dur - t) / 0.15);
        additive(P, S, this.ref, w * e * (c.m.add === 2 ? 1 : 0.9), c.m.mask ? MASKS[c.m.mask] : MASKS.upper, false);
        if (c.m.mask !== 'head') for (let i = 0; i < 14; i++) P.c[i] += (S.c[i] - P.c[i]) * 0.5 * e * smooth(t / 0.1);
        P.c[CH.face] = Math.max(P.c[CH.face], S.c[CH.face]); P.c[CH.mouth] = Math.max(P.c[CH.mouth], S.c[CH.mouth]);
        if (c.m.look !== undefined || S.c[CH.look] < 1) P.c[CH.look] = Math.min(P.c[CH.look], S.c[CH.look]);
      } else if (mode === 'most') { layer(P, S, w, MASKS.upperFull, 0.5); }
      else layer(P, S, w, MASKS[mode] || MASKS.upper, c.m.gun || GUNBASE.test(c.name) ? 1 : 0.4);
    }

    // ---- transitions
    if (fade >= 0 && !this.fresh) this.inert.start(this.out, P, fade * (sharp ? 1.6 : 1.3), sharp);
    if (this.fresh) this.inert.on = false;
    this.inert.apply(P, dt);
    this.out.copy(P);

    // fidgets
    const calm = !this.moving && !act && !a.speaking && !this.gun && baseName === this.style.idle && this.lod < 2;
    this.idleT = calm ? this.idleT + dt : 0;
    if (T.fidgets && calm && !this.auto && this.style.fidget > 0 && this.idleT > this.fidgetAt / this.style.fidget) {
      const l = this.build === 'f' ? ['fid_hair', 'fid_look_f', 'fid_face'] : ['fid_look', 'fid_neck', 'fid_head', 'fid_face', 'fid_arms'];
      this.play(l[Math.floor(this.rand() * l.length)], 0, { fidget: true, base: baseName }); this.cut = undefined;
      this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
    }
  }

  resolveAct(name, a) {
    if (this.gun && /^(pistol|rifle|smg|dual)_fire$/.test(name) && this.gun.fire !== name && (this.gun === GUNS.dual || this.gun === GUNS.smg || this.gun === GUNS.minigun)) return this.pick(this.gun.fire, name);
    if (this.gun === GUNS.rifle || this.gun === GUNS.shotgun) { if (name === 'reload') return this.pick('rifle_reload', name); }
    return this.clip(name) || this.lib.fallback(name);
  }

  upperLayer(dt, a, P, baseName) {
    let want = null, w = 0, mask = MASKS.talk;
    const L = a.speaking;
    if (L && L !== this.line) { this.line = L; this.talkClip = this.talkFor(L, baseName); this.talkW = clamp((0.45 + 0.75 * (L.int ?? 0.6)) * this.style.gesture, 0, 1.2) * T.gestureWeight; }
    if (L) this.talkHold = 0.5; else this.talkHold -= dt;
    const free = STANDING.test(baseName) && !/^(talk|phone_talk|hands_up|hands_head|bound|carry|offer|cry|smoke|search)/.test(baseName);
    const seated = /^sit($|_|2)/.test(baseName) && !/type|eat|drive|bound|talk|floor/.test(baseName);
    if (T.autoGestures && this.talkHold > 0 && this.talkClip && (free || seated) && !this.gun && a.data?.gestures !== false) {
      want = this.talkClip; w = Math.min(1, this.talkW) * (this.moving ? 0.6 : 1);
      if (/arms_crossed|hands_hips/.test(baseName)) { mask = MASKS.head; w *= 0.8; }
      else if (this.style.keepArms && baseName === this.style.idle && !this.moving) { this.talkMask ||= new Float32Array(NB); for (let i = 0; i < NB; i++) this.talkMask[i] = MASKS.talk[i] * (i >= 6 ? 1 - this.style.keepArms * (this.talkW > 0.8 ? 0.5 : 1) : 1); mask = this.talkMask; }
    } else if (!this.gun && free && !CARRY.test(baseName)) {
      const r = a.held?.handR, l = a.held?.handL, cr = PROP_CARRY[r], cl = PROP_CARRY[l];
      if (cr && this.clip(cr)) { want = this.clip(cr); w = 1; mask = cr === 'carry' ? MASKS.arms : MASKS.armR; }
      else if (cl && this.clip(cl + '_l')) { want = this.clip(cl + '_l'); w = 1; mask = MASKS.armL; }
    }
    if (want && want !== this.upClip) {
      if (this.upClip && this.upW > 0.05) { this.upPrev = this.upClip; this.upPrevT = this.upT; this.upMix = 0; }
      this.upClip = want; this.upT = this.rand() * want.dur; this.upMask = mask;
    } else if (want) this.upMask = mask;
    const k = dt / T.layerFadeSec;
    this.upW = this.fresh ? w : this.upW + clamp(w - this.upW, -k, k);
    if (this.upW <= 0.001 || !this.upClip) { if (!want) this.upClip = null; return; }
    this.upT += dt; this.upClip.sample(this.upT, this.tmp2, false);
    if (this.upPrev && this.upMix < 1) { this.upMix = Math.min(1, this.upMix + k); this.upPrevT += dt; this.upPrev.sample(this.upPrevT, this.tmp3, false); this.tmp3.blend(this.tmp2, this.upMix); this.tmp2.copy(this.tmp3); }
    layer(P, this.tmp2, smooth(this.upW), this.upMask, 0);
  }
  talkFor(L, baseName) {
    if (/^sit/.test(baseName)) return this.pick(this.build === 'f' ? 'sit_talk_f' : 'sit_talk', 'sit_talk');
    let fam = EMO_TALK[L.emo] ?? '';
    if (!fam && this.style.talk) fam = this.style.talk;
    if (fam === 'calm' && this.style.talk === 'sure') fam = 'sure';
    if ((L.int ?? 0.6) < 0.35 && fam !== 'sad') fam = 'calm';
    const alt = { sure: 'calm', cool: '', nervous: 'intense', sad: 'calm' }[fam] ?? '';
    if (this.build === 'f') return this.pick(fam && 'talk_f_' + fam, fam && alt && 'talk_f_' + alt, fam === 'angry' || fam === 'intense' ? 'talk_' + fam : null, 'talk_f', 'talk');
    return this.pick(fam && 'talk_' + fam, fam && alt && 'talk_' + alt, this.rand() < 0.5 ? 'talk_2' : 'talk', 'talk');
  }
}
Object.assign(Animator.prototype, procedural);
