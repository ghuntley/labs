// Per-figure animator: turns actor state into bone rotations every frame.
import { CAST, WEAPONS, CLIPS } from '../core/vocab.js';
import { REST, REF_HIP_HEIGHT } from '../core/rig.js';
import { rng } from '../core/util.js';
import { clamp, lerp, damp, smooth, wrap, qmul, qinvmul, qrot, qirot, qaxis, qeuler } from './math.js';
import { BODY, NB, B, CH, HC, Pose, Skel, REF, SPINE, CHEST, UCHEST, NECK } from './skeleton.js';
import { Inertia, MASKS, layer, additive, flipMask } from './blend.js';
import { context, FIGHT, GUNBASE, AMBIENT, postureOf, isSeated, isLow } from './context.js';
import { HAND_POSES, FINGER_BONES } from './hands.js';
import { Face } from './face.js';
import { styleFor } from './style.js';
import { TUNE as T } from './tuning.js';
import { procedural } from './procedural.js';
import { props, faceMarks } from './props.js';
import { fight, SPENT } from './fight.js';
import { react } from './react.js';
import { strain } from './strain.js';
import { touch } from './touch.js';
import { acting } from './act.js';
import { gaiting } from './gait.js';
import { gazing } from './gaze.js';
import { expressing } from './express.js';
import { voiceLine, lineClock } from './lips.js';

const _q = new Float64Array(4);
const SPINES = [SPINE, CHEST, UCHEST];
// What a base clip's name says about how it moves, worked out once per name.
const traits = new Map();
function traitsOf(n) {
  let t = traits.get(n);
  if (!t) {
    const fight = FIGHT.test(n), gun = GUNBASE.test(n), carry = CARRY.test(n);
    traits.set(n, t = { fight, gun, carry, walks: STANDING.test(n) || fight || gun || /crouch/.test(n) || n === 'idle', armedRun: /pistol|rifle/.test(n),
      idles: /walk|jog|run|sprint|strafe|limp|fight/.test(n), guard: /^guard/.test(n),
      free: STANDING.test(n) && !/^(talk|phone_talk|hands_up|hands_head|bound|carry|offer|cry|smoke|search)/.test(n),
      busy: /type|eat|drive|bound|talk|offer|struggle|ride/.test(n), calls: /^(crouch|sneak|balance|strafe|walk|talk|listen)/.test(n) || n === 'sit_talk' || n === 'sit_talk_f' });
  }
  return t;
}

// Gait sets. Each direction lists clips from slow to fast.
const BACK = ['walk_back', 'run_back', 'run_back_fast'], LEFT = ['strafe_x_l', 'strafe_run_l'], RIGHT = ['strafe_x_r', 'strafe_run_r'];
const SETS = {
  m: { f: ['walk_slow', 'walk', 'walk_brisk', 'jog_slow', 'jog', 'run', 'sprint'], b: BACK, l: LEFT, r: RIGHT, plain: true },
  f: { f: ['walk_f_slow', 'walk_f', 'walk_f_brisk', 'jog_f_slow', 'jog_f', 'run_f', 'sprint'], b: BACK, l: LEFT, r: RIGHT, plain: true },
  fight: { f: ['fight_walk', 'jog', 'run', 'sprint'], b: ['fight_back', 'run_back'], l: ['fight_strafe_l', 'strafe_run_l'], r: ['fight_strafe_r', 'strafe_run_r'] },
  crouch: { f: ['crouch_walk', 'crouch_run'], b: ['crouch_walk'], l: ['crouch_walk'], r: ['crouch_walk'], omni: true },
  sneak: { f: ['sneak'], omni: true },
  limp: { f: ['limp', 'run_hurt'], omni: true },
};
const POSED = { walk: 1, jog: 1, run: 1, sprint: 1 };
const HELD = /^(attack|hurt|down|getup|broken|held|windup|recover|land|air|dodge|dive)$/;
const STANDING = /^(idle|talk|listen|arms_crossed|hands_hips|phone_talk|smoke|search|carry|hands_up|hands_head|bound|offer_hands|cry)/;

// Base clips whose upper body rides on locomotion when the actor moves.
const CARRY = /^(talk|listen|arms_crossed|hands_hips|phone_talk|smoke|carry|hands_up|hands_head|bound|search|cry|pistol_|rifle_|smg_|dual_|aim_hold|guard)/;

export const GUNS = {
  pistol: { kind: 'pistol', idle: 'pistol_idle', aim: 'pistol_aim', fire: 'pistol_fire' },
  deagle: { kind: 'pistol', idle: 'pistol_idle', aim: 'pistol_aim', fire: 'deagle_fire' },
  dual: { kind: 'dual', idle: 'dual_idle', aim: 'dual_aim', fire: 'dual_fire' },
  smg: { kind: 'smg', idle: 'smg_idle', aim: 'smg_aim', fire: 'smg_fire', grip: [0, 0, 0.125] },
  rifle: { kind: 'rifle', idle: 'rifle_idle', aim: 'rifle_aim', fire: 'rifle_fire', grip: [0, 0.05, 0.29] },
  shotgun: { kind: 'rifle', idle: 'rifle_idle', aim: 'rifle_aim', fire: 'shotgun_fire', grip: [0, 0.046, 0.32] },
  lightning_rifle: { kind: 'rifle', idle: 'rifle_idle', aim: 'rifle_aim', fire: 'shotgun_fire', grip: [0, 0, 0.3] },
  minigun: { kind: 'minigun', idle: 'minigun_idle', aim: 'minigun_fire', fire: 'minigun_fire', grip: [0.05, 0.16, 0.29] },
};
function gunOf(a) {
  const r = a.held?.handR, l = a.held?.handL;
  if (!r || WEAPONS[r]?.kind !== 'gun' && !GUNS[r]) return null;
  if (r.startsWith('dual_') || l && (WEAPONS[l]?.kind === 'gun' || GUNS[l])) return GUNS.dual;
  return GUNS[r] || (WEAPONS[r]?.hands === 2 ? GUNS.rifle : GUNS.pistol);
}
// Carry pose for hand props while otherwise idle or walking.
const PROP_CARRY = { briefcase: 'carry_side', duffel: 'carry_side', glass_drink: 'carry_front', mug: 'carry_front', bottle: 'carry_front', flashlight: 'carry_light', wand: 'carry_light',
  clipboard: 'carry_read', book: 'carry_read', remote: 'carry_read', tray: 'carry_tray', cigarette: 'smoke', battery: 'carry_show', syringe: 'carry_show', spoon: 'carry_show', cookie: 'carry_show', disk: 'carry_show', envelope: 'carry_show', glasses: 'carry_show' };

export class Animator {
  constructor(lib, fig, actor) {
    this.lib = lib; this.fig = fig; this.actor = actor;
    const seed = (actor?.seed ?? 1) * 7919 + 13;
    this.rand = rng(seed); this.seed = seed % 97;
    this.pace = 1 + (((seed * 2654435761) >>> 8) % 1000 / 500 - 1) * T.paceJitter;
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
    // grip points and eyes of this body
    const sock = (n, s) => { const o = fig.socket?.(n)?.position; return o && o.x ? [o.x, o.y, o.z] : [0.08 * s * this.k, -0.03 * this.k, 0]; };
    this.gripL = sock('handL', 1); this.gripR = sock('handR', -1);
    const eye = fig.rest?.eyeL, ey = REST.eyeL[1] - REST.head[1], ez = REST.eyeL[2] - REST.head[2];
    this.eyeAt = eye && eye.z > 0 ? [eye.y, eye.z] : [ey * this.k, ez * this.k];
    this.faceFit = [this.eyeAt[0] - ey * this.k, this.eyeAt[1] - ez * this.k];
    this.refit = Math.abs(this.faceFit[0]) + Math.abs(this.faceFit[1]) > 0.004;
    for (let i = 3; i < 14 * 3 && !this.refit; i++) if (Math.abs(off[i] - REF.off[i] * this.k) > 0.004) this.refit = true;
    this.marks = faceMarks(fig, this.k, this.faceFit);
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
    // posture memory survives a short hop so `place(); pose(null); anim('stand_up')` still knows where it came from
    const end = this.actClip?.m.end;
    if (end) { this.lastLow = postureOf(this.clip(end)); this.lastLowC = end; this.lastLowT = 0; this.lastLowAt = this.rp ? [this.rp[0], this.rp[2]] : [0, 0]; if (!isLow(this.lastLow)) this.lastLow = null; }
    this.vic = null; this.partner = null; this.seatOver = null; this.seatWas = ''; this.baseFlip = this.actFlip = false; this.upFlip = false;
    this.phoneT = this.phoneT || 0; this.addOn = false; this.liftOff = 0; this.shift = [0, 0, 0]; this.shiftYaw = 0; this.held3 = [0, 0, 0, 0]; this.staged = false; this.link = null; this.spent = null; this.flyPitch = 0; this.flyBank = 0; this.juggle = 0;
    this.fresh = true; this.time = this.rand() * 10; this.inert.on = false;
    this.baseKey = ''; this.baseT = this.rand() * 12; this.phase = this.rand(); this.moveW = 0; this.speed = 0; this.dir = 0; this.moving = false;
    this.actSeq = -1; this.act = null; this.actClip = null; this.actT = 0; this.actMode = '';
    this.auto = null; // self-driven one-shot (landing, fidget)
    this.upW = 0; this.upClip = null; this.upT = 0; this.upPrev = null; this.upMix = 1;
    this.airT = 0; this.air = false; this.fallV = 0; this.aimHold = 0;
    this.sp = new Float32Array(40); // springs
    this.lookW = 0; this.glance = null; this.glanceT = 2 + this.rand() * 3;
    this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
    this.feet = [0, 1].map(() => ({ lock: false, w: 0, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, gy: 0, nx: 0, ny: 1, nz: 0, step: -1, fx: 0, fz: 0, fyaw: 0, yaw: 0, planted: false }));
    this.pelvis = 0; this.stepOff = 0; this.grade = 0; this.strideK = 1; this.slowK = 1; this.lastBase = null; this.lag = 0; this.turning = false; this.lastYaw = null; this.lastPos = null; this.vel = [0, 0, 0]; this.acc = 0;
    this.ikW = [0, 0, 0, 0]; this.ikP = [0, 1, 2, 3].map(() => [0, 0, 0]);
    this.hp = this.actor?.hp; this.flinchSeq = undefined; this.flinchK = 0;
    if (this.ragdoll) this.ragdoll.on = false; this.ragSrc = null; this.ragW = 0;
    this.acc_dt = 0; this.due = (this.seed % 4) / 4; this.face.reset(); this.talkHold = 0; this.stanceHold = 0; this.recoil = 0;
    this.whirl = this.whirl0 = this.whirlTo = 0; this.snapT = 0; this.lead = this.leadTo = this.sync = 0; this.carry = null; this.fallFrom = 0; this.prevClip = null; this.rawV = this.rawH = 0; this.overT = 0; this.halt = 0; this.paced = this.posed = false; this.paceV = 0; this.rdt = 0; this.clock = undefined; this.strainW = 0; this.strainOn = false; this.glassW = 0;
    this.pf = null; this.heard = this.hearClip = this.lisClip = this.reply = this.line = null; this.lisW = this.hearHold = 0; this.upRate = 1;
    this.gz = null; this.heldW = this.levelW = 0; this.steady = null; this.tr = null; this.handT = 0; this.sector = 0; this.began = this.ended = false; this.haltV0 = 0;
  }
  dispose() {
    this.disposed = true; if (this.lib.live.get(this.actor) === this) this.lib.live.delete(this.actor);
    this.face.rig?.release(); this.face.rig = null;
    this.unseatProps(); this.ragdoll = this.vic = this.link = this.partner = this.holder = this.holdP = this.glance = this.blow = this.ctx = this.touchS = this.heard = this.reply = this.pf = this.tr = null;
  }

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
    // crowd throttling, paced in seconds so distant figures move alike at any frame rate
    const dist = ctx.dist ?? 0, hero = ctx.g && ctx.g.player === a;
    this.lod = ctx.lod ?? (hero || dist < T.lodNearM ? 0 : dist < T.lodMidM ? 1 : dist < T.lodFarM ? 2 : 3);
    if (T.throttle && this.lod >= 2 && !this.fresh && dt > 0) {
      const every = this.lod === 2 ? T.lodMidSec : T.lodFarSec;
      this.acc_dt += dt; this.due -= dt / every;
      const urgent = (a.act?.seq ?? -1) !== this.actSeq && this.lod < 3;
      if (this.due > 0.05 && !urgent) return;
      dt = Math.min(this.acc_dt, 0.25); this.acc_dt = 0; this.due = this.due < -1 || urgent ? 1 : this.due + 1;
    } else if (this.acc_dt > 0) { dt = Math.min(dt + this.acc_dt, 0.25); this.acc_dt = 0; this.due = (this.seed % 4) / 4; }
    this.ctx = ctx;
    // game time covered by this frame, whatever this actor's own time scale
    const now = ctx.g?.time;
    let fdt = now !== undefined && this.clock !== undefined ? now - this.clock : 0;
    this.clock = now;
    if (!(fdt > 0) || fdt > 0.25) fdt = dt > 0 ? (ctx.g?.dt || dt) : 0;
    // unscaled time, for the little that still moves through hit stop
    this.rdt = a.f?.stop > 0 ? Math.min(0.1, Math.max(dt, fdt)) : dt;
    const root = this.fig.root;
    if (root) { const o = this.rp ||= [0, 0, 0], rp = root.position; o[0] = rp.x; o[1] = rp.y; o[2] = rp.z; const q = root.quaternion; this.rootQ[0] = q.x; this.rootQ[1] = q.y; this.rootQ[2] = q.z; this.rootQ[3] = q.w; }
    else { this.rp = a.pos || [0, 0, 0]; qeuler(this.rootQ, 0, a.pitch || 0, a.yaw || 0, a.roll || 0); }
    this.rootInv[0] = -this.rootQ[0]; this.rootInv[1] = -this.rootQ[1]; this.rootInv[2] = -this.rootQ[2]; this.rootInv[3] = this.rootQ[3];
    this.time += dt;
    if (a.speaking && voiceLine(this.lib, a.speaking, ctx.g)) lineClock(a.speaking, dt);
    else if (ctx.g?.line && this.lod === 0) voiceLine(this.lib, ctx.g.line, ctx.g);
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
      this.rawV = jump / dt; this.rawH = jump > 3 ? 0 : Math.hypot(vx, vz);
      if (jump > 3) { this.fresh = true; this.vel = [0, 0, 0]; dyaw = 0; this.lag = 0; for (const f of this.feet) { f.lock = false; f.w = 0; f.step = -1; f.planted = false; } }
      else { const k = 1 - Math.exp(-15 * dt); this.vel[0] += (vx - this.vel[0]) * k; this.vel[1] += (vy - this.vel[1]) * k; this.vel[2] += (vz - this.vel[2]) * k; }
      this.yawRate = damp(this.yawRate || 0, clamp(dyaw / dt, -12, 12), 10, dt);
      this.lastPos[0] = p[0]; this.lastPos[1] = p[1]; this.lastPos[2] = p[2]; this.lastYaw = yaw;
      this.dyaw = dyaw;
    } else this.dyaw = 0;
    let sp = Math.max(0, a.speed || 0);
    // Navigation halts a body dead on arrival while `speed` runs down; legs that kept pace with it would run on the spot.
    if (a.goal) this.halt = sp > T.haltMps ? 1 : 0;
    else if (this.halt && dt > 0) {
      if (sp <= 0 || a.ctrl || (this.halt > 1 && this.rawH > 0.3) || (this.halt > 1 && sp > this.haltV)) this.halt = 0;
      else if (T.trueSpeed) { this.halt = 2; this.haltV = sp; sp = 0; }
    }
    // A script that moves a body itself and eases `speed` toward its pace loses ground to the
    // simulation's own braking every step. Follow the ground actually covered instead.
    if (T.trueSpeed && sp > 0 && !a.goal && (!a.ctrl || a.mode === 'fixed') && a.mode !== 'fly') {
      const h = this.rawH || 0;
      if (dt > 0) {
        const over = h > sp * 1.2 + 0.25 && h < T.trueSpeedMaxMps;
        this.overT = over ? Math.min(0.5, (this.overT || 0) + dt) : Math.max(0, (this.overT || 0) - dt * (h < sp ? 3 : 0.5));
        if (this.overT > T.trueSpeedAfterSec) this.paced = true; else if (this.overT <= 0) this.paced = false;
        this.paceV = over || this.paced ? (this.paceV ? damp(this.paceV, Math.min(h, T.trueSpeedMaxMps), 12, dt) : h) : 0;
      }
      if (this.paced && this.paceV > sp) sp = this.paceV;
    } else if (dt > 0) { this.overT = 0; this.paced = false; this.paceV = 0; }
    // someone fixed in place and posed mid-stride, as in a frozen crowd
    const wasPosed = this.posed; this.posed = false;
    if (a.mode === 'fixed' && !a.goal && !a.ctrl && POSED[a.base] && (this.rawH || 0) < 0.2) {
      const c = this.clip(a.base);
      if (c?.m.v) {
        sp = c.m.v * this.k; this.posed = true;
        // where the stride is open
        if (!wasPosed) { const u = (this.seed * 0.618) % 1; this.phase = ((u < 0.5 ? 0 : 0.5) + 0.92 + (u % 0.5) * 0.5) % 1; }
      }
    }
    // combat carries fighters through strikes and halts them when struck; that travel is not footwork
    const fs = a.f?.state;
    if (fs && fs !== 'idle' && HELD.test(fs) && a.act && a.act.seq === a.f.seq && !a.act.upper) sp = 0;
    const prev = this.speed;
    this.rawSpeed = sp;
    this.speed = this.fresh ? sp : damp(this.speed, sp, T.speedDampK, dt);
    if (dt > 0) this.acc = damp(this.acc, clamp((this.speed - prev) / dt, -30, 30), 8, dt);
    const was = this.moving;
    this.moving = was ? sp > T.moveStopMps : sp > T.moveStartMps;
    this.began = !was && this.moving; this.ended = was && !this.moving;
    if (was && !this.moving) this.stopV = this.haltV0 = Math.max(this.peakV || 0, prev);
    this.peakV = this.moving ? Math.max(damp(this.peakV || 0, sp, 3, dt), sp) : 0;
    if (this.moving) {
      const md = a.moveDir; let d = 0;
      if (md && (md[0] || md[2])) d = wrap(Math.atan2(md[0], md[2]) - yaw);
      else if (Math.hypot(this.vel[0], this.vel[2]) > 0.3) d = wrap(Math.atan2(this.vel[0], this.vel[2]) - yaw);
      // a player who is not aiming, guarding or locked on always turns to run the way they go
      const f = a.f, roams = T.transitions && !!f && !!a.ctrl && !f.arch && !a.goal && !a.strafe && !a.aim && !f.aiming && !f.blocking && !f.lock && !(f.aimHold > 0) && a.mode === 'ground';
      // small deviations while turning toward the path are not strafes
      if (!a.ctrl && Math.abs(d) < 1.2 && !a.strafe) d *= smooth((Math.abs(d) - 0.6) / 0.6) * 0.5;
      // whoever walks a path always turns to face along it, so setting off the other way is a turn, not a backpedal
      else if ((a.goal || roams) && !a.strafe) d = clamp(d * 0.5, -T.setOffWarpRad, T.setOffWarpRad);
      this.pivot = (!!a.goal || roams) && !a.strafe && Math.abs(this.yawRate || 0) > T.pivotRadPerSec;
      this.dir = !was || this.fresh ? d : this.dir + wrap(d - this.dir) * (1 - Math.exp(-T.dirDampK * dt));
      this.dir = wrap(this.dir);
    } else this.pivot = false;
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
    if (a.mode === 'fly' && (base === 'idle' || base === 'fly' || base === 'fly_hover') && !(a.f && base === 'idle' && g?.combat?.can && !g.combat.can(a, 'fly'))) {
      const v = Math.max(this.speed, Math.hypot(this.vel[0], this.vel[1], this.vel[2]));
      base = base === 'fly' && !a.f ? 'fly' : v > (this.baseKey === 'fly' ? T.flyMps * 0.7 : T.flyMps) ? 'fly' : 'fly_hover';
    }
    if (base === 'idle' || base === 'walk' || base === 'run' || base === 'jog' || base === 'sprint') {
      if (a.crouch) return 'crouch_idle';
      if (gun) return this.aiming ? gun.aim : gun.idle;
      if (T.autoStance && g && this.inFight(a, g)) return this.style.fight;
      return this.style.idle;
    }
    if (a.crouch && !/crouch|cover/.test(base) && (FIGHT.test(base) || GUNBASE.test(base))) return gun ? 'cover_idle' : 'crouch_idle';
    if (base === 'fight_idle') { if (gun) return this.aiming || a.team === 'foe' ? gun.aim : gun.idle; return this.style.fight; }
    if (gun && this.aiming && /_idle$/.test(base) && GUNBASE.test(base)) return gun.aim;
    if (base === 'sit' && this.style.sit && this.clip(this.style.sit)) return this.style.sit;
    if (this.build === 'f') { if (base === 'sit' && this.clip('sit_f')) return 'sit_f'; if (base === 'sit_talk' && this.clip('sit_talk_f')) return 'sit_talk_f'; if (base === 'listen') return 'listen_f'; if (base === 'talk') return 'talk_f'; }
    return base;
  }
  inFight(a, g) {
    if (a.data?.stance === false) return false;
    if (this.stanceHold > 0) return true;
    const c = g.combat;
    if (a.f) return false; // combat chooses its own stances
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
    if ((this.style.walk && this.clip(this.style.walk)) || (this.style.jog && this.clip(this.style.jog))) {
      if (!this.styled) {
        // a slow signature walk hands over to the plain walk before breaking into a jog
        const S = fem ? SETS.f : SETS.m, walk = this.clip(this.style.walk) ? this.style.walk : null, plain = this.clip(S.f[1]);
        const v = walk ? this.clip(walk).m.v : 0, slow = walk && plain && plain.m.v > v * 1.25;
        // a signature walk near the usual pace is kept up to a brisk one
        const rest = S.f.slice(2).filter(n => !walk || slow || !/brisk/.test(n)).map(n => (this.style.jog && /^jog(_f)?$/.test(n) && this.clip(this.style.jog) ? this.style.jog : n));
        this.styled = { ...S, f: [...(walk ? [walk, ...(slow ? [S.f[1]] : [])] : S.f.slice(0, 2)), ...rest] };
      }
      return this.styled;
    }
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
    const v0 = lo.m.v * this.k, v1 = hi.m.v * this.k; let w = (speed - v0) / (v1 - v0);
    // half a walk and half a run is neither: cross between them briskly
    if (T.sectors && v1 > v0 * 1.5 && lo.m.dir) w = smooth((w - 0.3) / 0.4);
    lo.sample(this.phase * lo.dur, out, this.lod < 2);
    if (w > 0.99) hi.sample(this.phase * hi.dur, out, this.lod < 2);
    else if (w > 0.01) { hi.sample(this.phase * hi.dur, this.tmp3, this.lod < 2); out.blend(this.tmp3, w); }
    this.gaitDur = lerp(lo.dur, hi.dur, w);
    return lerp(v0, v1, w);
  }
  gaitOne(list, speed, out) { this.gaitDur = 0; const v = this.gait(list, speed, out); if (!this.gaitDur) { let c = null, bd = 1e9; for (const n of list) { const k = this.clip(n); if (k && Math.abs(k.m.v * this.k - v) < bd) { bd = Math.abs(k.m.v * this.k - v); c = k; } } this.gaitDur = c ? c.dur : 1; } this.stride = v * this.gaitDur; return this.stride; }

  locomotion(dt, set, out) {
    const sp = Math.max(this.speed, 0.3), d = this.dir, ad = Math.abs(d);
    let stride, warp = 0;
    if (set.omni) {
      const back = set === SETS.crouch && ad > 2 && this.clip('crouch_back');
      stride = this.gaitOne(back ? (SETS.crouchBack ||= ['crouch_back']) : set.f, sp, out); warp = clamp(d, -1.2, 1.2);
      if (ad > 2) { warp = wrap(d - Math.PI); this.reverse = !back; } else this.reverse = false;
    } else if (T.sectors) {
      // One direction at a time, with the hips turned onto the true path: blending two directions slides the feet.
      this.reverse = false;
      const h = T.sectorHoldRad, was = this.sector || 0;
      let sec = was;
      if (was === 0) { if (ad > 0.95 + h) sec = ad > 2.2 ? 2 : 1; }
      else if (was === 1) { if (ad < 0.95 - h) sec = 0; else if (ad > 2.2 + h) sec = 2; }
      else if (ad < 2.2 - h) sec = ad < 0.95 ? 0 : 1;
      if (this.fresh || this.moveW < 0.2) sec = ad < 0.95 ? 0 : ad < 2.2 ? 1 : 2;
      const sgn = d > 0 ? 1 : -1;
      if ((sec !== was || (sec === 1 && sgn !== this.sectorSgn)) && this.moveW > 0.2 && !this.fresh) this.cut = Math.max(this.cut ?? 0, 0.18);
      const jumped = sec !== was || (sec === 1 && sgn !== this.sectorSgn);
      this.sector = sec; this.sectorSgn = sgn;
      const list = sec === 0 ? set.f : sec === 2 ? set.b : sgn > 0 ? set.l : set.r, ax = sec === 0 ? 0 : sec === 2 ? Math.PI : sgn * Math.PI / 2;
      stride = this.gaitOne(list, sp, out);
      warp = clamp(wrap(d - ax), -T.sectorWarpRad, T.sectorWarpRad);
      if (jumped) this.warp = warp;
    } else {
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
        warp = lerp(clamp(wrap(d - sideA), -0.5, 0.5), clamp(wrap(d - Math.PI), -T.maxWarpRad, T.maxWarpRad), w);
      }
    }
    this.warp = this.fresh ? warp : damp(this.warp || 0, warp, 10, dt);
    // below the slowest gait, shorten the steps as well as slowing them
    const nat = stride / (this.gaitDur || 1);
    // and above the fastest, lengthen them a little
    const slow = clamp(Math.sqrt(Math.max(this.speed, 0.05) / Math.max(0.3, nat)), T.strideMin, T.sectors && !set.omni ? T.strideMax : 1);
    this.slowK = this.fresh || this.moveW < 0.2 ? slow : damp(this.slowK, slow, 6, dt);
    // advance by distance covered so planted feet stay put
    const adv = this.posed ? 0 : (this.rawSpeed * dt) / Math.max(0.2, stride * this.strideK * this.slowK);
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
    const pa = this.pairedAct(a, dt), act = pa === SPENT ? null : pa || (a.act && a.act.clip ? a.act : null);
    if (this.lastLow) this.lastLowT += dt;
    if (act && /_fire$|shoot/.test(act.clip)) this.aimHold = T.aimHoldSec; else this.aimHold -= dt;
    this.aiming = !!((a.aim && (a.aim.w ?? 1) > 0.05) || this.aimHold > 0);
    this.stanceHold -= dt;
    let fade = -1, sharp = false;
    if (this.cut !== undefined) { fade = Math.max(fade, this.cut); this.cut = undefined; }

    // ---- base
    let baseName = this.holdBase(a, this.adaptBase(a, this.resolveBase(a)));
    let base = this.clip(baseName) || this.clip(a.base) || this.clip('idle');
    if (base && base.name !== baseName && !this.clip(baseName)) baseName = base.name;
    this.rememberBase(a, base);
    const posture = this.posture = postureOf(base);
    const free = a.mode === 'fly' && base && !base.m.air;
    const tr = traitsOf(baseName);
    const canMove = (a.mode !== 'fly' || free) && !this.seatOver && (tr.walks || !!base?.m.v || !this.clip(baseName));
    const key = base ? base.name : '';
    const cuts = this.ctx.g?.cam?.cuts;
    if (cuts !== this.cuts) { this.cutT = this.cuts === undefined ? 9 : 0; this.cuts = cuts; } else this.cutT += dt;
    this.wasBase = this.seatWas || this.baseKey;
    const over = this.seatOver?.name || '';
    if (over !== (this.seatWas || '') && key === this.baseKey && !this.fresh) fade = Math.max(fade, T.baseFadeSec);
    this.seatWas = over;
    if (key !== this.baseKey) {
      if (!this.fresh && this.baseKey) fade = Math.max(fade, GUNBASE.test(key) && GUNBASE.test(this.baseKey) ? 0.15 : T.baseFadeSec);
      if (this.auto?.shift) this.auto = null;
      if (!this.fresh && this.baseKey && this.autoShift(a, this.base, base, act)) { fade = this.cut; this.cut = undefined; if (this.auto.clip.m.end === key) this.baseT = -this.auto.clip.dur / this.auto.rate; }
      // continue seamlessly from a transition clip that ended in this pose
      if (this.lastEnd === key || this.lastEnd === baseName) { this.baseT = 0; fade = Math.min(fade, 0.12); }
      else if (base && !base.loop) this.baseT = 0;
      this.baseKey = key; this.ambient = AMBIENT.test(key);
    }
    this.base = base; this.baseName = baseName;
    let rateB = a.baseSpeed || (this.ambient ? this.pace : 1);
    if (baseName === 'climb' || baseName === 'shimmy') {
      // pace the climb to how fast the body actually travels
      const v = baseName === 'climb' ? this.vel[1] : this.vel[0] * Math.cos(a.yaw || 0) - this.vel[2] * Math.sin(a.yaw || 0);
      if (Math.abs(v) > 0.08) { this.climbed = true; rateB *= clamp(v / T.climbMps, -2.5, 2.5); } else if (this.climbed) rateB *= 0.15;
    } else this.climbed = false;
    this.baseT += dt * rateB;
    const wantMove = canMove && this.moving ? 1 : 0;
    const rate = dt / T.moveBlendSec;
    this.handT = (this.handT || 0) - dt;
    if (this.tr || this.began || this.ended || (wantMove && a.goal)) {
      const set = canMove && base ? this.gaitSet(baseName) : null;
      this.transit(dt, a, set, !!set?.plain && !act && !this.gun && !this.air && !tr.carry && a.mode !== 'fly' && a.mode !== 'fixed' && posture === 'stand', this.began && !!wantMove, this.ended);
    }
    if (this.fresh || (this.posed && wantMove)) this.moveW = wantMove;
    else this.moveW = wantMove ? Math.min(1, this.moveW + rate * 1.3) : Math.max(0, this.moveW - rate);
    if (wantMove && this.moveW <= rate * 1.3 + 1e-6 && !this.fresh) {
      // start mid-stance, on whichever foot suits where the feet are
      this.phase = this.rand() < 0.5 ? 0.3 : 0.8;
      if (T.matchSteps && this.lod < 2 && base) {
        const c = this.gaitClip(this.gaitSet(baseName).f, Math.max(this.rawSpeed, 1.2));
        if (c && Math.abs(this.dir) < 0.8) this.phase = this.matchPhase(c);
      }
    }

    const air = T.autoAir && this.air && canMove && this.clip('fall');
    if (!!air !== !!this.wasAir) { if (!this.fresh) fade = Math.max(fade, air ? 0.12 : 0.08); this.wasAir = !!air; }

    if (air) {
      const up = (a.vel?.[1] || 0) > 0.5 ? this.clip('jump_air') : null;
      (up || air).sample(this.airT, P);
      this.full = 'air';
    } else if (base) {
      const isGait = !!base.m.v;
      if (isGait && this.moveW < 1) {
        // a gait used as a base while standing: idle in that style
        const idle = /fight/.test(baseName) ? this.clip(this.style.fight) : /crouch|sneak/.test(baseName) ? this.clip('crouch_idle') : /pistol/.test(baseName) ? this.clip('pistol_idle') : /rifle/.test(baseName) ? this.clip('rifle_idle') : null;
        if (idle || a.mode !== 'fixed' && tr.idles) (idle || this.pick(this.style.idle, 'idle')).sample(this.baseT, P);
        else base.sample(this.baseT, P);
      } else if (this.moveW < 1) { base.sample(this.baseT, P, this.lod < 2); if (this.baseFlip && !this.seatOver) P.mirror(); }
      if (this.moveW > 0) {
        const armedRun = isGait && tr.armedRun;
        const set = this.gaitSet(armedRun ? 'idle' : baseName);
        const tgt = this.moveW < 1 ? this.tmp : P;
        this.locomotion(dt, set, tgt);
        // carry the base's upper body over the gait
        const guard = tr.fight && !isGait ? smooth((this.speed - 1.8) / 0.8) : 0;
        const carry = tr.carry || tr.gun || guard > 0;
        if (carry) {
          let src = base;
          if (armedRun && this.gun && this.gun.kind !== 'pistol' && /pistol/.test(baseName)) src = this.clip(this.gun.idle) || base;
          else if (armedRun && this.gun?.kind === 'minigun') src = this.clip('minigun_idle') || base;
          src.sample(src.m.v ? this.phase * src.dur : this.baseT, this.tmp2);
          if (this.baseFlip) this.tmp2.mirror();
          const gunny = tr.gun;
          const w = (tr.fight && !tr.guard ? 0.75 * (1 - smooth((this.speed - 4.5) / 2)) : 1) * (tr.carry || tr.gun ? 1 : guard);
          layer(tgt, this.tmp2, w, gunny ? MASKS.upperFull : MASKS.upper, gunny ? 1 : 0.3);
        }
        if (this.moveW < 1) P.blend(tgt, smooth(this.moveW));
      }
      if (this.tr) this.showTransit(dt, P, base);
      if (this.seatOver) { this.seatOver.sample(this.baseT, this.tmp2); if (this.baseFlip) this.tmp2.mirror(); layer(P, this.tmp2, 1, MASKS.upper, 0.6); }
      this.full = '';
    } else P.reset();

    // ---- upper layer: conversation gestures and carried props
    if (base && !this.full) this.mixListen(dt, a, P, this.listenFor(dt, a, baseName, tr.free, isSeated(posture) && !this.seatOver && !/drive|ride|struggle|offer|slump|type/.test(baseName)), isSeated(posture), baseName);
    this.upperLayer(dt, a, P, baseName, posture, tr);

    // ---- self-driven one-shots
    if (this.auto) {
      const A = this.auto; A.t += dt * (A.rate || 1);
      const cancel = act || (A.fidget && (this.moving || a.speaking || baseName !== A.base)) || (A.shift && this.moving && A.t > 0.2) || (A.clip.name === 'land' && this.moving && A.t > 0.12);
      if (cancel || A.t >= A.clip.dur) {
        if (cancel || !A.fidget) fade = Math.max(fade, cancel ? 0.15 : 0.2); this.auto = null; if (cancel && A.fidget) fade = 0.25;
        if (!cancel && A.shift) fade = -1;
      }
      else if (A.fidget) { A.clip.sample(A.t, this.tmp); const w = smooth(A.t / 0.5) * smooth((A.clip.dur - A.t) / 0.6); layer(P, this.tmp, w * 0.9, MASKS.upper); }
      else if (A.shift) {
        // settle into the pose actually asked for over the last stretch
        A.clip.sample(A.t, this.tmp); P.blend(this.tmp, 1 - smooth(1 - (A.clip.dur - A.t) / 0.35));
      } else A.clip.sample(A.t, P);
    }

    // ---- action
    const seq = act ? act.seq ?? 0 : -1;
    if (seq !== this.actSeq || (act && act !== this.act)) {
      const prev = this.actClip, prevMode = this.actMode;
      this.prevClip = prev; this.prevFlip = this.actFlip;
      this.lastEnd = prev?.m.end;
      if (prev && prevMode === 'full' && prev.m.end) { const e = postureOf(this.clip(prev.m.end)); if (isLow(e)) { this.lastLow = e; this.lastLowC = prev.m.end; this.lastLowT = 0; this.lastLowAt = [this.rp[0], this.rp[2]]; } }
      this.actSeq = seq; this.act = act; this.actClip = act ? this.resolveAct(act.clip, a) : null;
      // repeated bursts of the same struggle run on as one
      this.runOn = this.actClip && this.actClip === prev && /^struggle/.test(this.actClip.name) ? this.actT : 0;
      // hanging up starts with the hand already at the ear
      this.joined = this.actClip?.name === 'phone_hangup' && !this.fresh && (/phone/.test(this.wasBase || '') || (this.upClip?.name === 'carry_phone' && this.upW > 0.5));
      this.juggle = 0; this.airFor = act?.t || 0; this.holdT = 0; this.y0 = this.rp[1];
      if (!act) this.partner = null;
      this.startReact(a, act, this.actClip);
      if (this.actClip) {
        const c = this.actClip, m = c.m;
        const still = !this.moving && this.moveW < 0.3;
        const seated = !canMove, low = isLow(posture), lying = posture === 'lie' || posture === 'chair' || posture === 'down';
        const mask = m.mask ? (this.actFlip ? flipMask(m.mask) : m.mask) : null;
        let mode = 'full';
        if (m.add === 2) mode = 'add';
        else if (m.full || m.start || m.end && !m.gun && !mask) mode = 'full';
        else if (m.gun === 'fire') mode = low && this.gun && !this.gun.grip ? 'kick' : this.moving || act.upper || low ? 'upper' : 'full';
        else if (act.upper) {
          if (m.add) mode = 'add';
          else if (mask) mode = mask;
          else mode = still && !seated && !this.gun && STANDING.test(baseName) && !CARRY.test(baseName) && !m.gun ? 'most' : 'upper';
        } else if (m.add && ((!still && !(a.f?.state === 'hurt' && act.seq === a.f.seq)) || low || this.gun)) mode = 'add';
        // stumbling while sent running off: the legs keep running under it
        else if (c.name === 'stumble' && a.goal?.speed > T.runStumbleMps && canMove) mode = 'upper';
        else if (low && !m.noik && !m.air && !m.hits && !CLIPS[c.name]?.root) mode = mask || 'upper';
        else if (low && m.gun && m.gun !== 'melee') mode = 'upper';
        if (lying && mode !== 'full' && mode !== 'add' && !m.gun) mode = 'loose';
        if (mode === 'full' && low && m.hits && !m.air && !m.noik && !this.vic && (isSeated(posture) || lying)) mode = 'upper';
        this.actMode = mode; this.actMask = mask;
        if ((m.hits && !/^(throw|kick_door)$/.test(c.name)) || /^(block|parry|dodge)/.test(c.name)) this.stanceHold = 4;
        if (m.gun === 'fire') this.recoil = 1;
        const userFade = act.fade !== undefined && act.fade !== 0.15 ? act.fade : null;
        let f = userFade ?? m.fade ?? (m.hits ? T.strikeFadeSec : m.add === 1 ? T.hitFadeSec : T.fadeSec);
        if (userFade !== null && m.fade !== undefined && act.root === false) f = Math.min(userFade, m.fade);
        sharp = !!(m.hits || m.add || f < 0.1);
        if (((mode !== 'add' && mode !== 'kick') || prevMode === 'full') && !this.runOn) fade = f;
        if (m.gun === 'fire' && prev && prev.m.gun === 'fire') fade = -1;
        if (mode === 'add') c.frame(0, this.ref);
        if (mode === 'full' && a.f && act.seq === a.f.seq && HELD.test(a.f.state)) { this.moveW = 0; this.speed = 0; this.acc = 0; this.moving = false; this.stopV = 0; this.peakV = 0; }
        this.auto = null;
      } else if (prev && prevMode === 'full' && prev.m.thud && this.actT < prev.m.thud + 0.05 && this.actT > 0.1 && posture === 'down' && !/front/.test(key)) {
        // cut short in mid-air onto the floor: finish the fall
        this.play(prev.name, 0.05, { t: Math.max(this.actT, prev.m.thud * 0.8), rate: 1.8, shift: true, base: key });
        prev.sample(this.auto.t, P); fade = 0.05; this.cut = undefined;
      } else if (prev && prevMode !== 'add' && prevMode !== 'kick') {
        fade = prev.m.fadeOut ?? (prev.m.hits ? 0.18 : T.fadeOutSec);
        if (this.lastEnd && this.seatOver?.name === this.lastEnd) fade = 0.15; // the seated body keeps what was laid over it
        else if (this.lastEnd && (this.lastEnd === key || this.lastEnd === a.base)) { this.baseT = 0; base.sample(0, P); if (this.baseFlip) P.mirror(); fade = 0.1; }
        else if (prev.name === 'phone_answer') {
          // the hand stays at the ear when a call carries on, and otherwise comes down unhurried
          if (this.upClip?.name === 'carry_phone' && this.onCall(a, 0) >= 0) { this.upW = 1; this.upMix = 1; this.upPrev = null; this.mixUpper(0, P, 0); fade = 0.15; }
          else fade = T.lowerHandSec;
        }
      }
      if (!act) this.actMode = '';
    }
    if (this.diveWait && act && this.actClip) {
      const d = this.diveFor(a, [(this.rp[0] - this.diveFrom[0]) * 10, 0, (this.rp[2] - this.diveFrom[1]) * 10]);
      if (d) { this.actClip = d; this.diveWait = false; fade = Math.max(fade, 0.08); } else if (act.t > 0.3 + Math.max(0, dt - 1 / 60)) this.diveWait = false;
    }
    this.actW = 0; this.addOn = false; this.layerW = 0;
    if (this.actClip && act) {
      const c = this.actClip, m = c.m; let t = act.t || 0;
      const dur = act.dur || c.dur;
      if (Math.abs(dur - c.dur) > 1e-3 && dur > 0) t *= c.dur / dur;
      if (act.loop && !c.loop) t %= c.dur;
      // hold:true on a clip that normally recovers freezes it at its telling moment
      let holding = false;
      if (act.hold && !m.h && !c.loop && !act.loop && act.speed > 0.01) {
        const at = m.holdAt ?? (m.hits && !m.end && act.root !== false ? m.hits[m.hits.length - 1] + T.holdAfterHitSec : undefined);
        if (at !== undefined) { holding = true; if (t > at) t = at; }
      }
      // a body juggled by combat stays airborne until it lands
      const f = a.f;
      if (c.name === 'launched' && f && act.root === false) {
        // combat may hold the clip early in its rise, so time the flight here too
        if (f.state === 'air') { this.airFor = (this.airFor || 0) + dt * (act.speed || 1); if (this.airFor > 0.4) t = Math.max(t, 0.41); }
        if (f.state === 'air' && t > 0.4) { this.juggle = 1; t = 0.4; }
        else if (this.juggle === 1) { this.juggle = 2; this.landT = 0.72; this.cut = 0.06; }
        if (this.juggle === 2) { this.landT += dt * 1.3; t = Math.min(c.dur, this.landT); }
      }
      if (this.runOn && c.loop) t += this.runOn;
      if (this.sync || this.leadTo || this.carry || this.jolt) t = this.reactTime(a, act, c, t, dt);
      this.actT = t;
      const S = this.tmp;
      c.sample(t, S, this.lod < 2);
      // a held grab keeps squeezing
      if (c.name === 'grab' && act.hold && t >= c.dur - 1e-3) { const l = this.clip(m.end); if (l) { this.holdT = (this.holdT || 0) + dt; l.sample(this.holdT, this.tmp3); S.blend(this.tmp3, smooth(this.holdT / 0.3)); } }
      if (this.juggle === 1) { const j = this.clip('launched_air'); if (j) { this.jugT = (this.jugT || 0) + dt; j.sample(this.jugT, this.tmp3); S.blend(this.tmp3, smooth(this.jugT / 0.25)); } } else this.jugT = 0;
      if (this.actFlip) S.mirror();
      const mode = this.actMode; let w = act.w ?? 1;
      if (mode === 'full') { if (w >= 1) P.copy(S); else P.blend(S, w); this.actW = w; this.layerW = w; }
      else if (mode === 'add') {
        const e = m.add === 2 ? 1 : smooth((c.dur - t) / 0.15);
        const mk = MASKS[this.actMask] || (this.gun ? MASKS.torso : MASKS.upper);
        additive(P, S, this.ref, w * e * (m.add === 2 ? 1 : 0.9), mk, false);
        if (m.add === 2) {
          // remember the head's share so look-at does not cancel it
          this.addHead ||= new Float32Array(8);
          for (let i = 0; i < 2; i++) { const b = (NECK + i) * 4; qinvmul(this.addHead, i * 4, this.ref.q, b, S.q, b); }
          this.addOn = true;
        } else if (this.actMask !== 'head' && !this.gun) for (let i = 0; i < 14; i++) P.c[i] += (S.c[i] - P.c[i]) * 0.5 * e * smooth(t / 0.1);
        P.c[CH.face] = Math.max(P.c[CH.face], S.c[CH.face]); P.c[CH.mouth] = Math.max(P.c[CH.mouth], S.c[CH.mouth]);
        if (S.c[CH.look] < 1) P.c[CH.look] = Math.min(P.c[CH.look], S.c[CH.look]);
      } else if (mode !== 'kick') { // 'kick': recoil goes straight to the procedurally aimed arms
        // gestures ease in from and back to whatever the body was doing
        if (!m.gun && !m.hits && !c.loop && !act.loop) {
          if (!this.joined) w *= smooth(t / T.gestureInSec + 0.15);
          if (!holding && !m.end) w *= smooth((c.dur - t) / Math.min(T.gestureOutSec, c.dur * 0.3));
        }
        this.layerW = w;
        if (mode === 'most') layer(P, S, w, MASKS.upperFull, 0.5);
        else layer(P, S, w, MASKS[mode] || MASKS.upper, mode === 'loose' ? 0 : m.gun || GUNBASE.test(c.name) ? 1 : isLow(posture) ? 0.6 : 0.4);
      }
    }
    if (this.cut !== undefined) { fade = Math.max(fade, this.cut); this.cut = undefined; }
    // a body cracking apart is drawn into its own pose, which eases itself in and out
    if (this.strainOver(dt, a, act, P)) { this.actW = 0; this.layerW = 0; this.addOn = false; if (fade >= 0 && this.strainW >= 1) fade = -1; }

    // ---- transitions
    if (fade >= 0 && !this.fresh) this.inert.start(this.out, P, fade * (sharp ? 1.6 : 1.3), sharp);
    if (this.fresh) this.inert.on = false;
    this.inert.apply(P, this.leadTo ? this.rdt : dt);
    this.out.copy(P);

    // fidgets
    const calm = !this.moving && !act && !this.strainOn && !a.speaking && !(this.lisFull && this.lisW > 0.1) && !this.gun && this.lod < 2 && this.style.fidget > 0 && !this.seatOver && a.data?.fidget !== false;
    const l = calm && this.fidgetsFor(a, baseName);
    this.idleT = l ? this.idleT + dt : 0;
    if (T.fidgets && l && !this.auto && this.idleT > this.fidgetAt / this.style.fidget) {
      this.play(this.vary('fid', l), 0, { fidget: true, base: baseName }); this.cut = undefined;
      this.idleT = 0; this.fidgetAt = T.fidgetAfterSec + this.rand() * T.fidgetJitterSec;
    }
  }

  upperLayer(dt, a, P, baseName, posture, tr) {
    let want = null, w = 0, mask = MASKS.talk, flip = false, comp = 0;
    const L = a.speaking;
    if (L && L !== this.line) { this.line = L; this.talkClip = this.talkFor(L, baseName); this.talkW = clamp((0.45 + 0.75 * (L.int ?? 0.6)) * this.style.gesture, 0, 1.2) * T.gestureWeight; }
    if (L) this.talkHold = 0.5; else this.talkHold -= dt;
    const free = tr.free;
    const seated = isSeated(posture) && !this.seatOver && !tr.busy;
    const call = this.onCall(a, dt);
    const r = a.held?.handR, l = a.held?.handL, cr = PROP_CARRY[r], cl = PROP_CARRY[l];
    if (this.gun && this.aiming && this.gun.grip && (isSeated(posture) || posture === 'floor' || posture === 'kneel')) {
      // aiming a long gun from a seat; handguns are posed directly in aim()
      want = this.clip(this.gun.aim); w = 1; mask = MASKS.upperFull; comp = 1;
    } else if (this.gun && this.aiming && isLow(posture)) want = null;
    else if (call >= 0 && !this.gun && !this.seatOver && (free || seated || tr.calls)) {
      want = this.clip('carry_phone'); w = 1; flip = call === 0; mask = flip ? MASKS.armL : MASKS.armR;
    } else if (T.autoGestures && this.talkHold > 0 && this.talkClip && (free || seated) && !this.gun && a.data?.gestures !== false) {
      want = this.talkClip; w = Math.min(1, this.talkW) * (this.moving ? 0.6 : 1);
      if (/arms_crossed|hands_hips/.test(baseName) || cr === 'carry_tray') { mask = MASKS.head; w *= 0.8; }
      else if (this.style.keepArms && baseName === this.style.idle && !this.moving) { this.talkMask ||= new Float32Array(NB); for (let i = 0; i < NB; i++) this.talkMask[i] = MASKS.talk[i] * (i >= 6 ? 1 - this.style.keepArms * (this.talkW > 0.8 ? 0.5 : 1) : 1); mask = this.talkMask; }
    }
    // a carried prop owns its arm; conversation moves to the other one
    const pc = !this.gun && (free || seated || (isSeated(posture) && !this.seatOver && /^sit_talk/.test(baseName))) && call < 0 && (cr || cl) && !((cr || cl) === 'carry_tray' && !free) ? this.clip(cr || cl) : null;
    if (pc) { this.propClip = pc; this.propSide = cr === 'carry_tray' ? 2 : cr ? 1 : 0; }
    if (want && (want !== this.upClip || flip !== this.upFlip)) {
      if (this.upClip && this.upW > 0.05) { this.upPrev = this.upClip; this.upPrevT = this.upT; this.upPrevFlip = this.upFlip; this.upMix = 0; if (this.upMask !== mask) this.cut = Math.max(this.cut ?? 0, 0.25); }
      this.upClip = want; this.upT = L && want === this.talkClip ? this.alignTalk(want, L) : this.rand() * want.dur; this.upMask = mask; this.upFlip = flip; this.upComp = comp;
    } else if (want) { this.upMask = mask; this.upComp = comp; }
    const k = dt / T.layerFadeSec;
    this.upW = this.fresh ? w : this.upW + clamp(w - this.upW, -k, k);
    this.propW = this.fresh ? (pc ? 1 : 0) : clamp((this.propW || 0) + (pc ? k : -k), 0, 1);
    if (this.upW <= 0.001 || !this.upClip) { if (!want) this.upClip = null; }
    else this.mixUpper(dt * (this.upClip === this.talkClip ? this.talkRate(L, dt) : 1), P, k);
    if (this.propW > 0.001 && this.propClip) {
      const s = this.propSide; this.propClip.sample(this.time, this.tmp3, false); if (s === 0) this.tmp3.mirror();
      layer(P, this.tmp3, smooth(this.propW), s === 2 ? MASKS.arms : s ? MASKS.armR : MASKS.armL, 0);
    }
  }
  mixUpper(dt, P, k) {
    this.upT += dt; this.upClip.sample(this.upT, this.tmp2, false); if (this.upFlip) this.tmp2.mirror();
    if (this.upPrev && this.upMix < 1) { this.upMix = Math.min(1, this.upMix + k); this.upPrevT += dt; this.upPrev.sample(this.upPrevT, this.tmp3, false); if (this.upPrevFlip) this.tmp3.mirror(); this.tmp3.blend(this.tmp2, this.upMix); this.tmp2.copy(this.tmp3); }
    layer(P, this.tmp2, smooth(this.upW), this.upMask, this.upComp || 0);
  }

  talkFor(L, baseName) { return this.chooseTalk(L, baseName); }
}
Object.assign(Animator.prototype, procedural, context, props, fight, react, strain, touch, acting, gaiting, gazing, expressing);
