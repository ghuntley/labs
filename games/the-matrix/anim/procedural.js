// Procedural layers mixed into Animator: lean, breathing, flinches, look, aim, IK, physics and output.
import { clamp, lerp, damp, smooth, wrap, qmul, qinvmul, qmulinv, qrot, qirot, qaxis, qeuler, qexp, qnlerp, qfromto, qalign, qcopy, qscale, spring, wobble, noise, frames } from './math.js';
import { NB, B, CH, HC, Skel, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { HAND_POSES, PROP_GRIP, fingerPose } from './hands.js';
import { Ragdoll } from './ragdoll.js';
import { TUNE as T } from './tuning.js';
import { isLow } from './context.js';
import { REF_MOUTH, REF_EAR } from './props.js';

const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _v = new Float64Array(3), _v2 = new Float64Array(3), _v3 = new Float64Array(3), _w = new Float64Array(3);
const _feet = [new Float64Array(7), new Float64Array(7)], _pin = [new Float64Array(8), new Float64Array(8)];
// spring slots
const LEAN_X = 0, LEAN_Z = 2, DIP = 4, FL_X = 6, FL_Y = 8, FL_Z = 10, HD_X = 12, HD_Y = 14, LOOK_Y = 16, LOOK_P = 18, EYE_Y = 20, EYE_P = 22, AIM_Y = 24, AIM_P = 26, REC = 28, NOD = 30;
const MOOD_P = 32, MOOD_S = 34, MOOD_H = 36, ATTN = 38;
const IKN = ['handL', 'handR', 'footL', 'footR'];
// How a feeling sits in the body: [lean forward, shoulders up, chin down].
const MOOD = { sad: [1, -0.6, 1.2], grief: [1.5, -0.8, 1.8], fear: [-0.8, 1.5, 0.3], angry: [0.8, 0.6, 0.8], rage: [1.2, 1, 1], surprise: [-1, 0.8, -0.8], awe: [-0.6, 0, -1],
  disgust: [-0.8, 0.3, -0.3], pain: [1, 1, 0.8], smirk: [-0.5, 0, -0.5], smile: [-0.2, 0, -0.2], focus: [0.4, 0, 0.3] };
const WARM = /^(warm|tender|amused|joking|calm|neutral|reverent|awed|determined)$/;
const REF_SK = new Skel();

// Rotate bone b by a model-space rotation vector, then refresh its descendants.
function turn(sk, P, b, x, y, z, to = 14) { qexp(_q, 0, x, y, z); sk.addWorld(P, b, _q); sk.fk(P, b, Math.max(to, b + 1)); }
function twist(sk, P, b, yaw, pitch, roll, to = 14) { qeuler(_q, 0, pitch, yaw, roll); sk.addWorld(P, b, _q); sk.fk(P, b, Math.max(to, b + 1)); }

export const procedural = {
  ground(x, y, z) {
    const c = this.ctx;
    if (c.world?.ground) { const g = c.world.ground(x, y, z, T.stepMaxM, 0.02); this.gcol = g?.col || null; return g ? g.y : y; }
    this.gcol = null;
    return c.ground ? c.ground(x, y, z) : y;
  },

  flinch(dir, k = 1) {
    // dir: world direction the blow travels
    this.toModel(this.rp[0] + dir[0], this.rp[1] + dir[1], this.rp[2] + dir[2], _v, 0);
    const l = Math.hypot(_v[0], _v[2]) || 1, x = _v[0] / l, z = _v[2] / l, s = T.flinchRad * k * T.flinchFreq * 1.6;
    // rotation axis = up x dir
    this.sp[FL_X + 1] += z * s; this.sp[FL_Z + 1] += -x * s; this.sp[FL_Y + 1] += (this.rand() - 0.5) * s;
    this.sp[HD_X + 1] += z * s * 1.3; this.sp[HD_Y + 1] += (x + (this.rand() - 0.5)) * s;
    this.sp[DIP + 1] -= 0.4 * k;
    this.painT = 0.35;
  },

  procedural(dt, a, ctx) {
    const P = this.fin.copy(this.pose), sk = this.sk, k = this.k, sp = this.sp;
    const c = this.strainOn ? this.strainClip : this.actW > 0.5 ? this.actClip : this.base, m = c?.m || {};
    this.cur = c;
    this.place(dt, a, P, c, m);
    // into figure units
    let y = P.p[1] * k;
    const seat = m.seat;
    if (seat !== undefined) {
      // furniture has a fixed height whatever the body's size
      const want = a.data?.seat ?? seat, off = P.p[1] - seat;
      const w = c.loop || (m.start && m.end) || /^(spasm|wake)/.test(c.name) ? 1 : clamp((0.95 - P.p[1]) / Math.max(0.1, 0.95 - (seat + 0.15)), 0, 1);
      y = lerp(y, want + off * k, w);
    } else if (m.abs) y = P.p[1] - (k - 1) * m.abs; // keep a grip point at a fixed height
    const blow = this.aimStrike(a, dt);
    P.p[0] = P.p[0] * k + this.hipOff[0] + this.shift[0] + blow.b[0]; P.p[1] = y + this.hipOff[1] - this.liftOff + this.shift[1]; P.p[2] = P.p[2] * k + this.hipOff[2] + this.shift[2] + blow.b[2];
    if (Math.abs(this.shiftYaw) > 1e-3) { qaxis(_q, 0, 0, 1, 0, this.shiftYaw); qmul(P.q, 0, _q, 0, P.q, 0); }

    const onFoot = a.mode !== 'fly' && a.mode !== 'fixed' && !this.full && !m.noik && !m.air && seat === undefined && !this.shifted;
    const standing = onFoot && !this.moving && this.moveW < 0.5 && this.actW === 0 && !this.auto && !this.tr;
    this.standing = standing;

    // ---- turning in place: the body trails the actor's yaw, then steps round
    if (a.f && this.easeTurn(a, dt)) { /* eased */ }
    else if (Math.abs(this.dyaw) > Math.min(2.4, T.turnSnapRad + T.turnFastRadPerSec * (frames(dt) - 1) / 60)) {
      // an instant about-face is a cut: take the feet along
      this.lag = 0; this.turning = false; for (const f of this.feet) { f.planted = false; f.lock = false; f.w = 0; f.step = -1; }
    } else if (T.turnSteps && standing && this.lod < 2) {
      this.lag = clamp(this.lag - this.dyaw, -T.turnMaxLagRad, T.turnMaxLagRad);
      if (Math.abs(this.lag) > T.turnStartRad) this.turning = true;
      if (this.turning) { this.lag = damp(this.lag, 0, 9, dt); if (Math.abs(this.lag) < 0.03) this.turning = false; }
      else this.lag = damp(this.lag, 0, Math.abs(this.yawRate || 0) < 0.2 ? 1.5 : 0, dt);
    } else { this.lag = this.fresh ? 0 : damp(this.lag, 0, 14, dt); this.turning = false; }
    const turnBy = this.lag + (this.whirl || this.whirlTo || m.whirl ? this.whirlNow(a, dt) : 0);
    if (Math.abs(turnBy) > 1e-3) { qaxis(_q, 0, 0, 1, 0, turnBy); qmul(P.q, 0, _q, 0, P.q, 0); qrot(P.p, 0, _q, 0, P.p[0], P.p[1], P.p[2]); }

    // ---- lean into acceleration and turns
    if (T.lean && this.lod < 2) {
      const mv = onFoot ? this.moveW : 0;
      const fwd = clamp(this.acc * T.leanPerAccel, -T.leanMaxRad, T.leanMaxRad) * (onFoot ? 1 : 0);
      const side = clamp(-(this.yawRate || 0) * T.turnLeanPerRad * Math.min(1.5, this.speed / 4), -T.leanMaxRad, T.leanMaxRad) * mv;
      const climb = clamp(this.grade * T.slopeLean, -0.06, 0.16) * mv;
      spring(sp, LEAN_X, (fwd + climb) * Math.cos(this.dir), T.leanHalflifeSec, dt);
      spring(sp, LEAN_Z, side - (fwd + climb) * Math.sin(this.dir), T.leanHalflifeSec, dt);
      if (this.stopV) { if (this.stopV > 3 && onFoot) sp[DIP + 1] -= T.stopDipM * 14 * Math.min(1.5, this.stopV / 6); this.stopV = 0; }
    }
    wobble(sp, DIP, 0, 14, 0.7, dt);
    if (onFoot) P.p[1] += clamp(sp[DIP], -0.12, 0.05) * k;

    sk.fk(P);
    // remember animated feet before the body is disturbed
    for (let i = 0; i < 2; i++) { const e = sk.limbs[2 + i].e, f = _feet[i]; f[0] = sk.wp[e * 3]; f[1] = sk.wp[e * 3 + 1]; f[2] = sk.wp[e * 3 + 2]; qcopy(f, 3, sk.wq, e * 4); }
    if (Math.abs(this.strideK * this.slowK - 1) > 0.001 && this.moveW > 0 && this.actW === 0 && !this.tr) {
      // shorter steps when creeping, and on slopes and stairs
      const mx = Math.sin(this.dir), mz = Math.cos(this.dir), s = (1 - this.strideK * this.slowK) * this.moveW;
      for (let i = 0; i < 2; i++) { const f = _feet[i], d = ((f[0] - P.p[0]) * mx + (f[2] - P.p[2]) * mz) * s; f[0] -= mx * d; f[2] -= mz * d; }
    }
    let disturbed = false;
    const lx = sp[LEAN_X], lz = sp[LEAN_Z];
    if (Math.abs(lx) + Math.abs(lz) > 1e-3) { turn(sk, P, HIPS, lx * 0.4, 0, lz * 0.6, NB); turn(sk, P, SPINE, lx * 0.35, 0, lz * 0.2); turn(sk, P, CHEST, lx * 0.25, 0, lz * 0.2); disturbed = true; }

    const dead = a.alive === false || /^dead/.test(c?.name || '') || (this.act?.ended && m.phys);
    this.dead = !!dead;

    // ---- breathing
    if (T.breathing && !dead && this.lod < 2) {
      const ex = this.exertion = damp(this.exertion || 0, clamp(this.speed / 7, 0, 1) + (this.stanceHold > 0 ? 0.4 : 0), this.speed > 3 ? 0.5 : 0.08, dt);
      this.breathPh = (this.breathPh || this.seed) + dt * T.breathHz * (1 + ex * 1.8) * 6.2832;
      const b = Math.sin(this.breathPh) * T.breathRad * this.style.breath * (1 + ex * 1.5);
      qaxis(_q, 0, 1, 0, 0, -b); qmul(P.q, CHEST * 4, P.q, CHEST * 4, _q, 0); qmul(P.q, UCHEST * 4, P.q, UCHEST * 4, _q, 0);
      qaxis(_q, 0, 1, 0, 0, b * 1.6); qmul(P.q, NECK * 4, P.q, NECK * 4, _q, 0);
      qaxis(_q, 0, 0, 0, 1, b * 0.8); qmul(P.q, B.shoulderL * 4, _q, 0, P.q, B.shoulderL * 4);
      qaxis(_q, 0, 0, 0, 1, -b * 0.8); qmul(P.q, B.shoulderR * 4, _q, 0, P.q, B.shoulderR * 4);
      sk.fk(P, CHEST, 14);
    }

    // ---- flinch
    if (T.flinch) {
      const F = a.flinch;
      if (F && F.seq !== this.flinchSeq) { if (this.flinchSeq !== undefined || !this.fresh) this.flinch(F.dir || [-Math.sin(a.yaw), 0, -Math.cos(a.yaw)], F.k ?? 1); this.flinchSeq = F.seq; }
      else if (a.hp < this.hp - 0.01 && !this.fresh && !(this.actClip && this.actT < 0.1 + Math.max(0, dt - 1 / 60) * (this.act?.speed || 1) && /hit|stagger|knock|launch|death|thrown|slam/.test(this.actClip.name))) {
        const src = this.lib.lastHit?.get(a);
        const d = src || [-Math.sin(a.yaw || 0), 0, -Math.cos(a.yaw || 0)];
        this.flinch(d, clamp(0.4 + (this.hp - a.hp) / 30, 0.4, 1.2));
      }
      if (F === undefined && this.flinchSeq === undefined) this.flinchSeq = null;
      this.hp = a.hp;
      for (let s = FL_X; s <= HD_Y; s += 2) wobble(sp, s, 0, T.flinchFreq, T.flinchZeta, dt);
      const fx = clamp(sp[FL_X], -0.6, 0.6), fy = clamp(sp[FL_Y], -0.6, 0.6), fz = clamp(sp[FL_Z], -0.6, 0.6);
      if (Math.abs(fx) + Math.abs(fy) + Math.abs(fz) > 2e-3) {
        turn(sk, P, SPINE, fx * 0.3, fy * 0.3, fz * 0.3); turn(sk, P, CHEST, fx * 0.35, fy * 0.35, fz * 0.35); turn(sk, P, UCHEST, fx * 0.35, fy * 0.35, fz * 0.35);
        turn(sk, P, HEAD, clamp(sp[HD_X], -0.5, 0.5) * 0.6, clamp(sp[HD_Y], -0.6, 0.6) * 0.6, fz * 0.3, 6);
      }
    }
    this.painT = (this.painT || 0) - dt;

    // ---- speech nods
    if (a.speaking || Math.abs(sp[NOD]) > 1e-3) {
      // with the melody of a recording to follow, less of the raw loudness reaches the head
      const tgt = a.speaking ? (a.talk || 0) * (this.face.track?.voiced ? 0.025 : 0.05) * (0.5 + (a.speaking.int ?? 0.6)) * Math.max(0.4, this.style.gesture) : 0;
      spring(sp, NOD, tgt, 0.08, dt);
      if (this.lod < 2) { qeuler(_q, 0, sp[NOD], noise(this.time * 0.9, this.seed) * sp[NOD] * 1.5, noise(this.time * 0.7, this.seed + 3) * sp[NOD]); qmul(P.q, HEAD * 4, P.q, HEAD * 4, _q, 0); sk.fk(P, HEAD, 6); }
    }

    if (T.bearing && this.lod < 2) { this.bearing(dt, a, P, dead); this.perform(dt, a, P, dead); if (this.weightShift(dt, a, P)) disturbed = true; }
    if (this.strainW > 0) this.tremble(dt, a, P);

    if (this.refit && this.lod < 2 && !this.gun) this.fitHands(P);

    // ---- aim or look
    const pin = this.nearHead(P);
    const held = this.holdHead(dt, a, P);
    const aiming = this.aim(dt, a, P);
    this.look(dt, a, P, aiming);
    if (pin && (this.lookW > 0.01 || held)) this.pinHead(P, pin);
    if (this.actClip && this.layerW > 0.01 && !this.swaps(a)) this.reachOut(a, P);
    this.fitProps(dt, a, P);
    if (this.glassW > 0 || this.actClip?.name === 'glasses_on' || this.actClip?.name === 'glasses_off') this.fitGlasses(dt, a, P);

    // ---- feet
    if (T.footIK && onFoot && this.lod < 2 && (ctx.ground || ctx.world)) this.footIK(dt, a, P, standing);
    else {
      for (const f of this.feet) { f.lock = false; f.planted = false; f.w = 0; f.step = -1; f.gy = 0; f.gw = null; }
      this.pelvis = 0; this.stepOff = 0; this.grade = 0; this.strideK = 1; this.slowK = 1; this.lastBase = null;
      if (disturbed && onFoot) for (let i = 0; i < 2; i++) { const f = _feet[i]; sk.setWorld(P, sk.limbs[2 + i].e, f, 3); sk.ikSwing(P, 2 + i, f[0], f[1], f[2]); }
      if (seat !== undefined && m.kind === 'sit' && (c.loop || P.p[1] < 0.8)) this.seatFeet(P);
    }
    this.landStrike(P);
    if (this.stepIn) this.stepFeet(P, this.stepIn);
    if (T.touch || this.touchS?.w > 0) this.touch(dt, a, P);
    if (this.holdW > 0) this.fitHold(P);
    if (T.handIK) this.handIK(dt, a, P, ctx);
  },

  // Feeling carried in the posture, and the small answers of someone listening.
  bearing(dt, a, P, dead) {
    const sk = this.sk, sp = this.sp, g = this.ctx.g;
    const open = !dead && !this.gun && this.actW < 0.5 && !this.strainOn && !this.auto?.shift && (this.posture === 'stand' || this.posture === 'sit') && !/type|operate|drive|bound|carry|slump|search|cry/.test(this.baseName || '');
    const M = open && MOOD[a.face], w = M ? (a.faceW ?? 1) * T.moodRad * clamp(this.style.gesture + 0.3, 0.4, 1.1) : 0;
    const L = g?.line, who = L?.actorRef;
    const hears = open && who && who !== a && !a.speaking && who.pos && a.pos && (a.lookAt === who || this.glance === who) && Math.hypot(who.pos[0] - a.pos[0], who.pos[2] - a.pos[2]) < T.glanceRangeM;
    const k = Math.max(0.3, this.style.gesture);
    if (this.fresh) { sp[MOOD_P] = M ? M[0] * w : 0; sp[MOOD_S] = M ? M[1] * w : 0; sp[MOOD_H] = M ? M[2] * w : 0; }
    spring(sp, MOOD_P, M ? M[0] * w : 0, 0.4, dt); spring(sp, MOOD_S, M ? M[1] * w : 0, 0.3, dt); spring(sp, MOOD_H, M ? M[2] * w : 0, 0.4, dt);
    spring(sp, ATTN, hears ? 1 : 0, 0.6, dt);
    // an occasional nod of assent
    if (hears) {
      this.nodIn = (this.nodIn ?? 1 + this.rand() * T.listenEverySec) - dt;
      if (this.nodIn <= 0) { this.nodIn = T.listenEverySec * (0.6 + this.rand()); if (!this.reply && WARM.test(L.emo || 'neutral') && this.rand() < 0.4 + k * 0.5) this.nodT = 0; }
    }
    let nod = 0;
    if (this.nodT >= 0 && this.nodT !== undefined) { this.nodT += dt; const u = this.nodT / 0.9; if (u >= 1) this.nodT = -1; else nod = Math.sin(u * Math.PI * 2) ** 2 * (1 - u * 0.5) * T.listenNodRad * k * (open ? 1 : 0); }
    this.nodNow = nod;
    const att = sp[ATTN] * k, lean = sp[MOOD_P] + att * 0.03, sh = sp[MOOD_S] * 1.5, chin = sp[MOOD_H] + nod;
    if (Math.abs(lean) + Math.abs(sh) + Math.abs(chin) + att < 1e-3) return;
    qaxis(_q, 0, 1, 0, 0, lean * 0.5); qmul(P.q, CHEST * 4, P.q, CHEST * 4, _q, 0); qmul(P.q, UCHEST * 4, P.q, UCHEST * 4, _q, 0);
    qaxis(_q, 0, 0, 0, 1, sh); qmul(P.q, B.shoulderL * 4, _q, 0, P.q, B.shoulderL * 4);
    qaxis(_q, 0, 0, 0, 1, -sh); qmul(P.q, B.shoulderR * 4, _q, 0, P.q, B.shoulderR * 4);
    qeuler(_q, 0, chin, 0, att * 0.05 * (this.seed & 1 ? 1 : -1)); qmul(P.q, HEAD * 4, P.q, HEAD * 4, _q, 0);
    sk.fk(P, CHEST, 14);
  },

  // Whole-body offsets: lift given back to a carrier, flight attitude, closing the gap to a partner.
  place(dt, a, P, c, m) {
    // baked height yields to height a script supplies; combat adds only a little of its own on top
    let lift = 0;
    const mv = a.f?.mv, own = mv && this.act?.seq === a.f.seq && this.ctx.g?.combat?.tune?.melee?.bakedLiftMul < 1 && !mv.o?.hover && !mv.o?.path;
    if (this.carry && c === this.actClip && T.liftComp) {
      // height the script gives a hurled body stands in for the height baked into the fall
      const C = this.carry;
      if (C.on || C.done) {
        C.give = Math.max(C.give, Math.min(1, (C.top - C.y) / 0.6));
        lift = Math.max(0, P.p[1] - 0.95) * C.give * 0.8 * this.k;
      }
    }
    else if (T.liftComp && m.lift && c === this.actClip && !own) {
      const g = this.ctx.world?.ground?.(this.rp[0], this.rp[1], this.rp[2], 0.1);
      const up = Math.max(0, g ? this.rp[1] - g.y : this.rp[1] - this.y0);
      const baked = Math.max(0, P.p[1] - 0.9);
      lift = Math.min(up, baked, m.lift[2] * 1.2) * this.k;
    }
    this.liftOff = this.fresh || lift > this.liftOff ? lift : damp(this.liftOff, lift, 20, dt);

    // flight follows the velocity
    const flying = c && c.name === 'fly' && !a.pitch;
    let fp = 0, fb = 0;
    if (flying) {
      const v = a.vel && (a.vel[0] || a.vel[1] || a.vel[2]) ? a.vel : this.vel, h = Math.hypot(v[0], v[2]);
      if (Math.hypot(h, v[1]) > 2) fp = clamp(Math.atan2(v[1], h), -T.flyPitchMaxRad, T.flyPitchMaxRad * 1.2);
      if (!a.roll) fb = clamp(-(this.yawRate || 0) * T.flyBankPerRad, -0.6, 0.6);
    }
    this.flyPitch = this.fresh ? fp : damp(this.flyPitch, fp, 5, dt); this.flyBank = this.fresh ? fb : damp(this.flyBank, fb, 4, dt);
    if (Math.abs(this.flyPitch) + Math.abs(this.flyBank) > 1e-3) { qeuler(_q, 0, -this.flyPitch, 0, this.flyBank); qmul(P.q, 0, _q, 0, P.q, 0); }

    // close the gap to a partner
    let sx = 0, sz = 0, syaw = 0; this.meetW = 0; this.stepIn = null;
    const ac = this.actClip, o = this.partner, V = this.vic, H3 = this.held3;
    // staged pairs keep their offset in the world so it survives a snap of the actor's yaw
    if ((V?.link || this.link) && this.placeLink(a, dt, H3)) {
      this.staged = true; this.stagedYaw = (a.yaw || 0) + H3[3];
      qrot(this.stagedAt ||= [0, 0, 0], 0, this.rootQ, 0, H3[0], H3[1], H3[2]);
    } else if (this.staged) {
      const W3 = this.stagedAt, k = Math.exp(-T.pairReleaseK * dt);
      W3[0] *= k; W3[1] *= k; W3[2] *= k;
      const dy = wrap(this.stagedYaw - (a.yaw || 0)) * Math.exp(-T.pairReleaseK * 0.8 * dt); this.stagedYaw = (a.yaw || 0) + dy;
      qirot(H3, 0, this.rootQ, 0, W3[0], W3[1], W3[2]); H3[3] = dy;
      if (Math.abs(dy) + Math.abs(W3[0]) + Math.abs(W3[1]) + Math.abs(W3[2]) < 0.005) { this.staged = false; H3.fill(0); }
    }
    if (this.staged) {
      qaxis(_q, 0, 0, 1, 0, H3[3]); qrot(P.p, 0, _q, 0, P.p[0], P.p[1], P.p[2]);
      sx = H3[0]; sz = H3[2]; syaw = H3[3];
    } else if (!V && (this.holder || this.holdW > 0 || this.holdMove > 0) && this.placeHold(a, dt, this.hold3 ||= [0, 0, 0])) {
      sx = this.hold3[0]; sz = this.hold3[1]; syaw = this.hold3[2];
    } else if (V && V.w > 0 && V.by?.pos) {
      const by = V.by, d = V.clip.m.pd || 1, w = smooth(V.w);
      this.toModel(by.pos[0] + Math.sin(by.yaw) * d, this.rp[1], by.pos[2] + Math.cos(by.yaw) * d, _w, 0);
      const l = Math.hypot(_w[0], _w[2]), s = (l > T.pairShiftMaxM ? T.pairShiftMaxM / l : 1) * w;
      sx = _w[0] * s; sz = _w[2] * s; syaw = wrap(by.yaw + Math.PI - (a.yaw || 0)) * w;
    } else if (T.meet && ac?.m.meet && o && !o.removed) {
      const M = ac.m.meet, t = this.actT, w = smooth((t - M[1]) / (M[2] - M[1])) * (1 - smooth((t - M[3]) / (M[4] - M[3])));
      this.meetW = w;
      const over = ac.name === 'kiss_over', other = this.lib.live.get(o);
      const at = over ? other?.eyeW || o.eye : o.pos;
      this.toModel(at[0], this.rp[1], at[2], _w, 0);
      const d = Math.hypot(_w[0], _w[2]) || 1, both = !over && o.act && this.clip(o.act.clip)?.m.meet;
      const want = M[0] * (over ? this.k : (this.k + (other?.k || 1)) / 2);
      let gap = (d - want) * (both ? 0.5 : 1);
      if (M[5]) gap = Math.sign(gap) * Math.max(0, Math.abs(gap) - 0.08); // hands cover small gaps
      gap = isLow(this.posture) ? 0 : clamp(gap, -T.meetShiftMaxM, T.meetShiftMaxM);
      // someone seated cannot come halfway, so whoever stands steps in further
      if (T.touch && M[5] && both && other && isLow(other.posture) && !isLow(this.posture) && d - want > 0.1 && this.lod < 2) {
        gap = Math.min(T.swapStepM, Math.max(gap, (d - want) * 0.8));
        const I = (this.stepS ||= { x: 0, z: 0, u: 0, back: false });
        I.back = t > M[3];
        I.u = I.back ? clamp((t - M[3] + 0.05) / (ac.dur - M[3]), 0, 1) : clamp(t / (M[2] + 0.05), 0, 1);
        I.x = (_w[0] / d) * gap; I.z = (_w[2] / d) * gap;
        const e = I.back ? 1 - smooth(I.u) : smooth(I.u);
        sx = I.x * e; sz = I.z * e; this.stepIn = I;
      }
      if (!this.stepIn) { sx = (_w[0] / d) * gap * w; sz = (_w[2] / d) * gap * w; }
      if (!isLow(this.posture)) syaw = clamp(Math.atan2(_w[0], _w[2]), -1.2, 1.2) * (this.stepIn ? (this.stepIn.back ? 1 - smooth(this.stepIn.u) : smooth(this.stepIn.u)) : w);
      (this.meetAt ||= [0, 0, 0]); this.meetAt[0] = _w[0] / 2; this.meetAt[2] = _w[2] / 2;
      this.meetAt[1] = M[5] ? (isLow(this.posture) ? P.p[1] * this.k + 0.45 : M[5] * (this.k + (other?.k || 1)) / 2) : 0;
    }
    const S = this.shift;
    S[1] = this.staged ? H3[1] : 0;
    if (this.meetW > 0 || this.stepIn || V || this.staged || this.holdMove > 0) { S[0] = sx; S[2] = sz; this.shiftYaw = syaw; }
    else { S[0] = damp(S[0], 0, 12, dt); S[2] = damp(S[2], 0, 12, dt); this.shiftYaw = damp(this.shiftYaw, 0, 12, dt); }
    this.shifted = Math.abs(S[0]) + Math.abs(S[1]) + Math.abs(S[2]) + Math.abs(this.shiftYaw) > 0.01;
  },

  // Steer a gesturing hand: to the meeting point with a partner, or toward what is pointed at.
  reachOut(a, P) {
    const c = this.actClip, m = c.m, sk = this.sk, i = this.actFlip ? 0 : 1, L = sk.limbs[i], e = L.e * 3, u = L.u * 3;
    if (m.meet && m.meet[5] && this.meetW > 0.01) {
      if (this.touchS?.act === this.act && (this.touchS.pair || this.touchS.solo)) return;
      const w = this.meetW * this.layerW;
      qrot(_v2, 0, sk.wq, L.e * 4, 0.08 * L.s * this.k, -0.03 * this.k, 0);
      let dx = this.meetAt[0] - _v2[0] - sk.wp[e], dy = this.meetAt[1] - _v2[1] - sk.wp[e + 1], dz = this.meetAt[2] - _v2[2] - sk.wp[e + 2];
      const l = Math.hypot(dx, dy, dz), k = (l > 0.35 ? 0.35 / l : 1) * w;
      sk.ikSwing(P, i, sk.wp[e] + dx * k, sk.wp[e + 1] + dy * k, sk.wp[e + 2] + dz * k);
    } else if (m.aimArm && a.lookAt) {
      const t = Array.isArray(a.lookAt) ? a.lookAt : a.lookAt.chest || a.lookAt.pos; if (!t) return;
      this.toModel(t[0], t[1], t[2], _v, 0);
      let dx = _v[0] - sk.wp[u], dy = _v[1] - sk.wp[u + 1], dz = _v[2] - sk.wp[u + 2]; const l = Math.hypot(dx, dy, dz);
      if (l < 0.5) return;
      // how far ahead the target lies, judged on the ground so that one rising overhead stays in reach
      const hl = Math.hypot(dx, dz), ahead = hl / l < 0.5 && dy > 0 ? lerp(dz / (hl || 1), 1, smooth(1 - hl / l / 0.5)) : dz / l;
      const cx = sk.wp[e] - sk.wp[u], cy = sk.wp[e + 1] - sk.wp[u + 1], cz = sk.wp[e + 2] - sk.wp[u + 2], cl = Math.hypot(cx, cy, cz) || 1;
      const at = this.actT, c1 = c.dur - at;
      // the arm is steered over the whole reach out and back
      const w = this.layerW * smooth(at / 0.3) * (this.act?.hold || c.loop ? 1 : smooth(c1 / 0.35)) * smooth((cz / cl + 0.3) / 0.9)
        * smooth((ahead - 0.05) / 0.3) * smooth((l - 0.6) / 0.3);
      if (w <= 0.01) return;
      qfromto(_q3, 0, cx / cl, cy / cl, cz / cl, dx / l, dy / l, dz / l); qscale(_q3, 0, _q3, 0, w * 0.85);
      sk.addWorld(P, L.u, _q3); sk.fkLimb(P, L);
    }
  },

  // Keep seated feet on the floor for bodies of any size.
  seatFeet(P) {
    const sk = this.sk;
    for (let i = 0; i < 2; i++) {
      const f = _feet[i], w = P.c[CH.plantL + i]; if (w < 0.1) continue;
      const want = (f[1] - this.hipOff[1] - (P.p[1] - this.hipOff[1])) + this.pose.p[1] * this.k; // ankle height the clip intended
      const dy = clamp(want - f[1], -0.25, 0.25) * w;
      if (Math.abs(dy) > 0.004) sk.ikSwing(P, 2 + i, f[0], f[1] + dy, f[2]);
    }
  },

  // ------------------------------------------------------------ aim
  aim(dt, a, P) {
    const A = a.aim, sk = this.sk, sp = this.sp;
    const cm = this.cur?.m, am = this.actClip?.m;
    const low = isLow(this.posture) && this.actW < 0.5, lying = low && (this.posture === 'lie' || this.posture === 'down' || this.posture === 'chair');
    const handgun = low && !!this.gun && !this.gun.grip;
    const gunPose = (this.gun && (cm?.gun === 'aim' || cm?.gun === 'fire' || am?.gun === 'fire' || am?.gun === 'aim' || this.base?.m.gun === 'aim' || low)) || (!this.gun && cm?.gun === 'aim');
    let w = A ? A.w ?? 1 : 0;
    if (!A && handgun && this.aimHold > 0) w = 1;
    if (this.actW > 0 && (am.noik || am.gun === 'melee' || am.gun === 'reload' || am.hits)) w = 0;
    if (handgun && am && am.gun !== 'fire' && this.layerW > 0.3) w = 0;
    if (lying && !handgun) w = 0;
    // recoil
    if (this.recoil) { sp[REC + 1] += 9 * this.recoil; this.recoil = 0; }
    wobble(sp, REC, 0, 30, 0.6, dt);
    const rec = clamp(sp[REC], -0.5, 1.5);
    if (rec > 0.01 && gunPose && !lying) turn(sk, P, UCHEST, -rec * 0.04, 0, 0);
    this.aimW = this.fresh ? w : damp(this.aimW || 0, w, T.aimDampK * (handgun ? 0.5 : 0.7), dt);
    if (w > 0) {
      let yaw, pitch;
      const to = A ? A.to || A.target?.chest || (Array.isArray(A) ? A : null) : null;
      if (to) {
        this.toModel(to[0], to[1], to[2], _v, 0);
        const o = this.aimAt ||= [0, 0, 0]; o[0] = _v[0]; o[1] = _v[1]; o[2] = _v[2];
        const c = UCHEST * 3, dx = _v[0] - (low ? sk.wp[c] : 0), dy = _v[1] - (sk.wp[c + 1] + 0.08 * this.k), dz = _v[2] - (low ? sk.wp[c + 2] : 0);
        yaw = Math.atan2(dx, dz); pitch = Math.atan2(dy, Math.hypot(dx, dz));
      } else {
        yaw = !A ? 0 : A.rel ? A.yaw || 0 : wrap((A.yaw ?? a.yaw ?? 0) - (a.yaw || 0)); pitch = A ? A.pitch || 0 : 0;
        if (handgun) { const o = this.aimAt ||= [0, 0, 0], c = UCHEST * 3; o[0] = sk.wp[c] + Math.sin(yaw) * 10; o[1] = sk.wp[c + 1] + Math.tan(clamp(pitch, -1.2, 1.2)) * 10; o[2] = sk.wp[c + 2] + Math.cos(yaw) * 10; }
      }
      const lim = handgun ? T.aimSeatedYawMaxRad : T.aimYawMaxRad;
      yaw = clamp(yaw - this.lag, -lim, lim); pitch = clamp(pitch, -T.aimPitchMaxRad, T.aimPitchMaxRad);
      if (this.fresh || this.aimW < 0.02) { sp[AIM_Y] = yaw; sp[AIM_P] = pitch; }
      else { sp[AIM_Y] = damp(sp[AIM_Y], yaw, T.aimDampK, dt); sp[AIM_P] = damp(sp[AIM_P], pitch, T.aimDampK, dt); }
    }
    if (this.aimW < 0.01) return false;
    const yaw = sp[AIM_Y] * this.aimW, pitch = sp[AIM_P] * this.aimW;
    if (handgun && this.aimAt) {
      // seated, kneeling or lying: twist what the torso allows and point the arms
      const W = smooth(this.aimW), ty = lying ? 0 : clamp(yaw, -1.2, 1.2) * 0.6;
      if (ty) for (let i = 0; i < 3; i++) twist(sk, P, SPINE + i, ty / 3, 0, 0);
      const dual = this.gun.kind === 'dual';
      for (let i = dual ? 0 : 1; i < 2; i++) this.pointArm(P, i, W, lying, dual && (i === 0) !== !!this.dualSide ? 0.3 * rec : rec);
      if (!lying) twist(sk, P, HEAD, clamp(yaw - ty, -1.1, 1.1) * 0.85, -pitch * 0.6, 0, 6);
      return !lying;
    }
    const share = gunPose ? 1 : 0.6;
    // distribute over the spine; pitch about the axis perpendicular to the aim
    const cy = Math.cos(yaw + this.lag), sy = Math.sin(yaw + this.lag);
    for (let i = 0; i < 3; i++) {
      const b = SPINE + i, f = (i === 0 ? 0.3 : 0.35) * share;
      twist(sk, P, b, yaw * f, 0, 0);
      turn(sk, P, b, -pitch * f * cy, 0, pitch * f * sy);
    }
    if (!gunPose) { twist(sk, P, HEAD, yaw * 0.4, 0, 0, 6); turn(sk, P, HEAD, -pitch * 0.4 * cy, 0, pitch * 0.4 * sy, 6); }
    return true;
  },

  // Extend an arm toward aimAt with the barrel on target and the thumb side up.
  pointArm(P, i, w, lying, rec) {
    const sk = this.sk, L = sk.limbs[i], u = L.u * 3, e = L.e * 3, o = this.aimAt, k = this.k;
    let dx = o[0] - sk.wp[u], dy = o[1] - sk.wp[u + 1], dz = o[2] - sk.wp[u + 2];
    if (lying) dy = Math.max(dy, 0.08 * Math.hypot(dx, dz));
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    // close targets are covered with a bent arm
    const r = sk.armLen * lerp(0.62, 0.95, smooth((l - 0.6 * k) / (0.8 * k))) - rec * T.recoilM * k;
    const tx = sk.wp[u] + dx * r, ty = sk.wp[u + 1] + dy * r - 0.04 * k + rec * 0.03 * k, tz = sk.wp[u + 2] + dz * r;
    qrot(_v2, 0, sk.wq, UCHEST * 4, 0.7 * L.s, lying ? -0.3 : -1, lying ? -0.3 : 0);
    const mx = sk.wp[L.l * 3] - sk.wp[u], my = sk.wp[L.l * 3 + 1] - sk.wp[u + 1], mz = sk.wp[L.l * 3 + 2] - sk.wp[u + 2];
    sk.ik(P, i, lerp(sk.wp[e], tx, w), lerp(sk.wp[e + 1], ty, w), lerp(sk.wp[e + 2], tz, w), mx * 3 * (1 - w) + _v2[0] * (0.2 + w), my * 3 * (1 - w) + _v2[1] * (0.2 + w), mz * 3 * (1 - w) + _v2[2] * (0.2 + w), true, 1, 0.03);
    let by = dy + rec * T.recoilRad; const bl = Math.hypot(dx, by, dz);
    qalign(_q3, 0, L.s, 0, 0, 0, 0, 1, dx / bl, by / bl, dz / bl, 0, 1, 0);
    qnlerp(_q2, 0, sk.wq, L.e * 4, _q3, 0, w); sk.setWorld(P, L.e, _q2); sk.fkLimb(P, L);
  },

  // Hands authored against the reference head land on the same spot of this figure's head.
  fitHands(P) {
    const sk = this.sk, k = this.k, F = this.faceFit, h = HEAD * 3, M = this.marks.mouth, E = this.marks.ear;
    const wide = E[0] - REF_EAR[0] * k, deep = M[2] - REF_MOUTH[2] * k;
    let ready = false;
    for (let i = 0; i < 2; i++) {
      const e = sk.limbs[i].e * 3;
      if (Math.abs(sk.wp[e + 1] - sk.wp[h + 1]) > 0.45 * k || Math.abs(sk.wp[e] - sk.wp[h]) > 0.45 * k || Math.abs(sk.wp[e + 2] - sk.wp[h + 2]) > 0.45 * k) continue;
      if (!ready) { REF_SK.fk(this.pose, 0, 14); ready = true; }
      const R = REF_SK.wp;
      qirot(_v, 0, REF_SK.wq, HEAD * 4, R[e] - R[h], R[e + 1] - R[h + 1], R[e + 2] - R[h + 2]);
      const w = 1 - smooth((Math.hypot(_v[0], _v[1] - 0.06, _v[2] - 0.04) - 0.24) / 0.14); if (w <= 0) continue;
      sk.point(_v2, 0, HEAD, _v[0] * k + Math.sign(_v[0]) * wide * smooth(Math.abs(_v[0]) / REF_EAR[0]), _v[1] * k + F[0], _v[2] * k + deep * smooth((_v[2] + 0.02) / 0.1));
      sk.ikSwing(P, i, lerp(sk.wp[e], _v2[0], w), lerp(sk.wp[e + 1], _v2[1], w), lerp(sk.wp[e + 2], _v2[2], w));
    }
  },

  // Hands held at the head (phone, glasses, earpiece) should travel with it when the gaze turns.
  nearHead(P) {
    if (this.lod > 1 || this.gun || !(this.layerW > 0.01 || this.upW > 0.01 || /phone|smoke|cry|hands_head/.test(this.baseName) || this.seatOver || (this.lisFull && this.lisW > 0.01))) return 0;
    const sk = this.sk, k = this.k; let bits = 0;
    sk.point(_v, 0, HEAD, 0, 0.07 * k, 0.03 * k);
    for (let i = 0; i < 2; i++) {
      const e = sk.limbs[i].e, dx = sk.wp[e * 3] - _v[0], dy = sk.wp[e * 3 + 1] - _v[1], dz = sk.wp[e * 3 + 2] - _v[2];
      const w = 1 - smooth((Math.hypot(dx, dy, dz) / k - 0.2) / 0.12); if (w <= 0) continue;
      const o = _pin[i]; qirot(o, 0, sk.wq, HEAD * 4, sk.wp[e * 3] - sk.wp[HEAD * 3], sk.wp[e * 3 + 1] - sk.wp[HEAD * 3 + 1], sk.wp[e * 3 + 2] - sk.wp[HEAD * 3 + 2]);
      qinvmul(o, 3, sk.wq, HEAD * 4, sk.wq, e * 4); o[7] = w; bits |= 1 << i;
    }
    return bits;
  },
  pinHead(P, bits) {
    const sk = this.sk;
    for (let i = 0; i < 2; i++) {
      if (!(bits & (1 << i))) continue;
      const o = _pin[i], e = sk.limbs[i].e, w = o[7];
      sk.point(_v, 0, HEAD, o[0], o[1], o[2]);
      qmul(_q3, 0, sk.wq, HEAD * 4, o, 3); qnlerp(_q2, 0, sk.wq, e * 4, _q3, 0, w); sk.setWorld(P, e, _q2);
      sk.ikSwing(P, i, lerp(sk.wp[e * 3], _v[0], w), lerp(sk.wp[e * 3 + 1], _v[1], w), lerp(sk.wp[e * 3 + 2], _v[2], w));
    }
  },

  // ------------------------------------------------------------ look
  lookTarget(dt, a) {
    let t = a.lookAt;
    if (t) {
      if (Array.isArray(t)) return t;
      const other = this.lib.live.get(t);
      if (other?.eyeW && !other.fresh) return other.eyeW;
      return t.eye || t.pos || null;
    }
    // idle glances at whoever is near
    const g = this.ctx.g;
    if (!g || this.lod > 1 || this.dead || a === g.player || a.data?.glance === false || this.gun || this.stanceHold > 0 || /fight|guard/.test(this.baseName)) return null;
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      this.glanceT = T.glanceEverySec * (0.5 + this.rand());
      this.glance = null;
      const L = g.line?.actorRef;
      if (L && L !== a && Math.hypot(L.pos[0] - a.pos[0], L.pos[2] - a.pos[2]) < T.glanceRangeM) this.glance = L;
      else if (this.rand() < 0.45) { const p = g.player; if (p && p !== a && p.visible !== false && Math.hypot(p.pos[0] - a.pos[0], p.pos[2] - a.pos[2]) < T.glanceRangeM * 0.7) this.glance = p; }
    }
    const o = this.glance; if (!o || o.removed) return null;
    return this.lib.live.get(o)?.eyeW || o.eye;
  },
  look(dt, a, P, aiming) {
    const sk = this.sk, sp = this.sp;
    let tgt = T.lookAt && !aiming && !this.dead && this.lod < 3 ? this.lookTarget(dt, a) : null;
    let w = tgt ? P.c[CH.look] * (a.lookW ?? 1) : 0, yaw = 0, pitch = 0;
    const who = tgt ? (a.lookAt ? (Array.isArray(a.lookAt) ? null : a.lookAt) : this.glance) : null;
    if (tgt && w > 0) {
      this.toModel(tgt[0], tgt[1], tgt[2], _v, 0);
      sk.point(_v2, 0, HEAD, 0, 0.08 * this.k, 0.05 * this.k);
      let dx = _v[0] - _v2[0], dy = _v[1] - _v2[1], dz = _v[2] - _v2[2];
      // express in the chest's frame so lying and leaning bodies look sensibly
      qirot(_v3, 0, sk.wq, UCHEST * 4, dx, dy, dz);
      const l = Math.hypot(_v3[0], _v3[1], _v3[2]) || 1;
      yaw = Math.atan2(_v3[0], _v3[2]); pitch = Math.asin(clamp(_v3[1] / l, -1, 1));
      if (Math.abs(yaw) > 2.3) w *= a.lookAt ? 0.5 : 0; // behind: don't wrench the neck
      if (!a.lookAt && Math.abs(yaw) > 1.6) w = 0;
      // current head direction in chest frame
      if (this.addOn) {
        // gaze is measured without the additive nod riding on it
        qmulinv(_q, 0, P.q, NECK * 4, this.addHead, 0); qmulinv(_q2, 0, P.q, HEAD * 4, this.addHead, 4); qmul(_q, 0, _q, 0, _q2, 0);
        qrot(_v, 0, _q, 0, 0, 0, 1);
      } else { qrot(_v, 0, sk.wq, HEAD * 4, 0, 0, 1); qirot(_v, 0, sk.wq, UCHEST * 4, _v[0], _v[1], _v[2]); }
      const hy = Math.atan2(_v[0], _v[2]), hp = Math.asin(clamp(_v[1], -1, 1));
      yaw = clamp(yaw, -T.lookYawMaxRad, T.lookYawMaxRad); pitch = clamp(pitch, -T.lookPitchMaxRad, T.lookPitchMaxRad);
      const eyes = T.gaze && this.lod < 2 && !!(this.fig.bones.eyeL || this.fig.bones.eyeR);
      const H = this.steadyHead(dt, hy, hp);
      sp[LOOK_Y] += H[8]; sp[LOOK_P] += H[9]; sp[EYE_Y] += H[8]; sp[EYE_P] += H[9];
      const by = H[0] + H[6] * H[5], bp = H[1] + H[7] * H[5];
      // a glance of one's own stays modest in a framed shot; the eyes make up the rest
      if (!a.lookAt && this.inShot(a)) { yaw = this.shotTurn(yaw, by); pitch = bp + clamp(pitch - bp, -T.shotGlanceRad * 0.6, T.shotGlanceRad * 0.6); }
      // the head stops a little short and leaves the rest to the eyes
      if (eyes) {
        const R = this.face.rig?.range, sh = T.gazeEyeShare * (who ? 1 : 0.6);
        yaw -= clamp(yaw * sh, -T.gazeEyeShareMaxRad, T.gazeEyeShareMaxRad);
        pitch -= clamp(pitch * T.gazeEyePitchShare, -(R ? R.down : 0.2) * 0.7, (R ? R.up : 0.1) * 0.7);
      }
      yaw -= H[0]; pitch -= H[1];
      // listening nods and a lowered chin ride on the gaze
      if (T.bearing && !this.addOn && this.lod < 2) {
        pitch -= (this.nodNow || 0) + sp[MOOD_H] * 0.5;
        if (this.pf) { const f = eyes ? T.avertHead : 1; pitch += this.pf.ap * f - this.pf.nod; yaw += this.pf.ay * f + (this.pf.turn || 0); }
      }
      // the head sets off a moment after the eyes
      if (eyes && !this.fresh) {
        const G = this.gz, key = who || 'point';
        if (G && (key !== G.key || Math.abs(yaw - G.ly) + Math.abs(pitch - G.lp) > 0.25)) { if (G.key && this.lookW > 0.5 && Math.abs(yaw - sp[LOOK_Y]) + Math.abs(pitch - sp[LOOK_P]) > 0.15) { G.wait = T.headLagSec; G.wy = sp[LOOK_Y]; G.wp = sp[LOOK_P]; } G.key = key; }
        if (G) { G.ly = yaw; G.lp = pitch; }
        if (G && G.wait > 0) { G.wait -= dt; yaw = G.wy; pitch = G.wp; }
      }
      if (this.fresh) { sp[LOOK_Y] = yaw; sp[LOOK_P] = pitch; sp[EYE_Y] = yaw; sp[EYE_P] = pitch; }
      if (!eyes && Math.abs(yaw - sp[EYE_Y]) > 0.5) this.face.blink();
    }
    this.gazeOn(tgt, w, who);
    const r = dt / T.lookFadeSec;
    this.lookW = this.fresh ? w : this.lookW + clamp(w - this.lookW, -r, r);
    if (!tgt || w <= 0) { yaw = sp[LOOK_Y]; pitch = sp[LOOK_P]; if (this.steady) { const H = this.steady; if (this.lookW <= 0) { sp[LOOK_Y] += H[2]; sp[LOOK_P] += H[3]; sp[EYE_Y] += H[2]; sp[EYE_P] += H[3]; yaw = sp[LOOK_Y]; pitch = sp[LOOK_P]; H[2] = H[3] = H[4] = 0; } } if (this.gz) this.gz.key = null; }
    spring(sp, LOOK_Y, yaw, T.lookHalflifeSec, dt); spring(sp, LOOK_P, pitch, T.lookHalflifeSec, dt);
    spring(sp, EYE_Y, yaw, T.eyeHalflifeSec, dt); spring(sp, EYE_P, pitch, T.eyeHalflifeSec, dt);
    const W = smooth(this.lookW);
    // trailing body: the head leads into turns
    const lead = clamp(-this.lag * 0.7, -0.8, 0.8) * (1 - W);
    if (Math.abs(lead) > 1e-3) { twist(sk, P, UCHEST, lead * 0.3, 0, 0); twist(sk, P, HEAD, lead * 0.7, 0, 0, 6); }
    if (W > 0.001) {
      const H = this.steady;
      const y = (sp[LOOK_Y] + (H ? H[2] : 0)) * W, p = (sp[LOOK_P] + (H ? H[3] : 0)) * W;
      const upright = !this.cur?.m.noik && !/^lie/.test(this.baseName);
      const busy = /type|operate|eat|drive|bound|carry|phone|offer|hands_head/.test(this.cur?.name || '') || (this.layerW > 0.3 && this.actMode !== 'full');
      const s = upright ? T.lookSpine * (this.gun && this.aiming ? 0 : busy ? 0.3 : 1) : 0, n = T.lookNeck, h = 1 - s - n;
      qcopy(_q3, 0, sk.wq, UCHEST * 4);
      const part = (b, f, to) => {
        // rotation in the original chest frame -> model space
        qeuler(_q2, 0, -p * f, y * f, 0);
        qmul(_q, 0, _q3, 0, _q2, 0); qmulinv(_q, 0, _q, 0, _q3, 0);
        sk.addWorld(P, b, _q); sk.fk(P, b, to);
      };
      if (s > 0) { part(CHEST, s * 0.5, 14); part(UCHEST, s * 0.5, 14); }
      part(NECK, n, 6); part(HEAD, h, 6);
    }
    if (T.gaze) return;
    // eyes lead the head, plus small saccades
    this.sacT = (this.sacT || 0) - dt;
    if (this.sacT <= 0) { this.sacT = 0.4 + this.rand() * 2.2; const r2 = W > 0.5 ? 0.04 : 0.18; this.sacY = (this.rand() - 0.5) * 2 * r2; this.sacP = (this.rand() - 0.5) * r2; }
    this.eyeY = damp(this.eyeY || 0, clamp((sp[EYE_Y] - sp[LOOK_Y] * 0.85) * W + this.sacY, -T.eyeMaxRad, T.eyeMaxRad), 30, dt || 1);
    this.eyeP = damp(this.eyeP || 0, clamp((sp[EYE_P] - sp[LOOK_P] * 0.85) * W + this.sacP, -T.eyeMaxRad * 0.7, T.eyeMaxRad * 0.7), 30, dt || 1);
  },

  // ------------------------------------------------------------ feet
  footIK(dt, a, P, standing) {
    const sk = this.sk, k = this.k, base = this.rp[1];
    let drop = 0;
    const lockOn = T.footLock && this.lod === 0;
    // absorb sudden steps of the root so the body glides up stairs
    const jump = this.lastBase === null || this.fresh ? 0 : base - this.lastBase; this.lastBase = base;
    const run = Math.hypot(this.vel[0], this.vel[2]) * dt;
    if (Math.abs(jump) > 0.03 && Math.abs(jump) < T.stepMaxM + 0.05) {
      // over a long frame, judge the rise against one 60 Hz step of travel, unless the ground slopes
      let over = run;
      if (dt > 0.02 && Math.abs(jump) <= run * 1.2 && this.ctx.world?.ground) {
        const g = this.ctx.world.ground(this.rp[0], base, this.rp[2], 0.05);
        if (g && Math.abs(g.y - base) < 0.02 && g.col?.type !== 'ramp') over = run / frames(dt);
      }
      if (Math.abs(jump) > over * 1.2) this.stepOff = clamp(this.stepOff - jump, -T.stepMaxM, T.stepMaxM);
    }
    this.stepOff = damp(this.stepOff, 0, T.stepGlideK, dt);
    // grade of the ground along the path
    let grade = 0; const hv = Math.hypot(this.vel[0], this.vel[2]), vx = hv > 0.2 ? this.vel[0] / hv : 0, vz = hv > 0.2 ? this.vel[2] / hv : 0;
    if (this.moving && hv > 0.2 && this.actW === 0) {
      const r = 0.6 * k, g0 = this.ground(this.rp[0] - vx * r, base, this.rp[2] - vz * r), g1 = this.ground(this.rp[0] + vx * r, base, this.rp[2] + vz * r);
      grade = clamp((g1 - g0) / (2 * r), -0.8, 0.8);
    }
    this.grade = this.fresh ? grade : damp(this.grade, grade, 6, dt);
    this.strideK = 1 - T.slopeStrideCut * smooth(Math.abs(this.grade) / 0.5);
    if (lockOn && standing) {
      // settle into the stance with whichever foot is furthest out of place
      let best = -1, be = 0, busy = false;
      for (let i = 0; i < 2; i++) {
        const F = this.feet[i], f = _feet[i];
        qrot(_v2, 0, f, 3, 0, -0.07 * k, 0.13 * k); this.toWorld(f[0] + _v2[0], 0, f[2] + _v2[2], _w, 0);
        qrot(_v, 0, f, 3, 0, 0, 1); const fyaw = Math.atan2(_v[0], _v[2]) + (a.yaw || 0);
        if (!F.planted) { F.planted = true; F.x = F.lock ? F.x : _w[0] + F.ox * F.w; F.z = F.lock ? F.z : _w[2] + F.oz * F.w; F.yaw = fyaw; F.step = -1; F.lock = false; F.w = 1; }
        const err = Math.hypot(_w[0] - F.x, _w[2] - F.z), yerr = Math.abs(wrap(fyaw - F.yaw));
        if (err > 0.8 * k) { F.x = _w[0]; F.z = _w[2]; F.yaw = fyaw; F.step = -1; continue; }
        if (F.step >= 0) busy = true;
        else if ((err > 0.09 * k || yerr > 0.45) && err + yerr * 0.2 > be) { be = err + yerr * 0.2; best = i; }
      }
      if (!busy && best >= 0) { const F = this.feet[best]; F.step = 0; F.fx = F.x; F.fz = F.z; F.fyaw = F.yaw; F.dur = T.turnStepSec * (be > 0.3 ? 0.85 : 1); }
    }
    for (let i = 0; i < 2; i++) {
      const F = this.feet[i], f = _feet[i], plant = P.c[CH.plantL + i];
      // lock on the ball of the foot, which stays put while the heel rolls
      qrot(_v2, 0, f, 3, 0, -0.07 * k, 0.13 * k);
      this.toWorld(f[0] + _v2[0], 0, f[2] + _v2[2], _w, 0);
      let wx = _w[0], wz = _w[2];
      // heading of the animated foot
      qrot(_v, 0, f, 3, 0, 0, 1); const fyaw = Math.atan2(_v[0], _v[2]) + (a.yaw || 0);
      let lift = 0, yawFix = 0;
      if (lockOn) {
        if (standing) {
          if (F.step >= 0) {
            F.step += dt / F.dur;
            const u = smooth(F.step);
            F.x = lerp(F.fx, wx, u); F.z = lerp(F.fz, wz, u); F.yaw = F.fyaw + wrap(fyaw - F.fyaw) * u;
            lift = Math.sin(Math.PI * Math.min(1, F.step)) * T.stepLiftM * k;
            if (F.step >= 1) { F.step = -1; this.stepped(i, 0.3); }
          }
          F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; yawFix = clamp(wrap(F.yaw - fyaw), -1.2, 1.2);
        } else {
          if (F.planted) { F.planted = false; F.step = -1; F.lock = plant > 0.5; }
          if (F.lock) {
            const err = Math.hypot(wx - F.x, wz - F.z);
            // coming to a stop, a trailing foot is gathered in rather than left behind
            if (plant < 0.4 || err > T.lockReleaseM * k || (!this.moving && this.moveW > 0 && this.actW === 0 && !this.tr && err > 0.12 * k) || (this.pivot && err > 0.08 * k)) F.lock = false;
            else { F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; }
          } else if (plant > 0.6 && (!this.inert.on || this.tr || this.handT > 0) && !this.pivot && (this.moving || this.moveW === 0 || this.actW > 0 || this.tr)) {
            F.x = wx + F.ox * F.w; F.z = wz + F.oz * F.w; F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; F.lock = true;
            if (this.moveW > 0.5) this.stepped(i, this.speed);
          }
          if (!F.lock && F.w > 0) F.w = Math.max(0, F.w - dt / T.lockBlendSec);
        }
        wx += F.ox * F.w; wz += F.oz * F.w;
      } else { F.w = 0; F.planted = F.lock = false; }
      // terrain, tracked in world space so planted feet ignore steps of the root
      let gw = this.ground(wx, base, wz); const col = this.gcol;
      if (Math.abs(gw - base) > T.stepMaxM) gw = base;
      if (plant < 0.5 && !standing && hv > 0.2 && Math.abs(this.grade) > 0.05 && col?.type !== 'ramp') {
        // a swinging foot clears the next step early
        const ahead = this.ground(wx + vx * 0.22 * k, base, wz + vz * 0.22 * k);
        if (ahead > gw && ahead - base <= T.stepMaxM) gw = lerp(gw, ahead, 0.8);
      }
      F.gw = this.fresh || F.gw === null || F.gw === undefined || (F.lock && col?.type !== 'ramp' && Math.abs(gw - F.gw) < 0.01) ? gw : damp(F.gw, gw, gw > F.gw ? T.footDampK * 1.6 : T.footDampK, dt);
      F.gy = F.gw - base;
      let nx = 0, ny = 1, nz = 0;
      if (col && col.type === 'ramp') { const s = Math.min(Math.tan(T.slopeMaxRad), (col.y1 - col.y0) / (2 * col.hz)), l = Math.hypot(s, 1); nx = (-s * col.sin) / l; nz = (-s * col.cos) / l; ny = 1 / l; }
      F.nx = damp(F.nx, nx, 12, dt); F.ny = damp(F.ny, ny, 12, dt); F.nz = damp(F.nz, nz, 12, dt);
      if (yawFix) { qaxis(_q, 0, 0, 1, 0, yawFix); qmul(f, 3, _q, 0, f, 3); qrot(_v2, 0, f, 3, 0, -0.07 * k, 0.13 * k); }
      this.toModel(wx, base, wz, _v, 0);
      f[0] = _v[0] - _v2[0]; f[2] = _v[2] - _v2[2]; f[1] += F.gy + lift;
      if (F.gy < 0 && (standing || plant > 0.5)) drop = Math.min(drop, F.gy * (standing ? 1 : 0.6));
    }
    // lower the pelvis so the lower foot can reach
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[2 + i], f = _feet[i];
      if (P.c[CH.plantL + i] < 0.5 && !standing) continue;
      const dx = f[0] - sk.wp[L.u * 3], dz = f[2] - sk.wp[L.u * 3 + 2], dy = sk.wp[L.u * 3 + 1] + this.stepOff - f[1], max = (L.la + L.lb) * 0.995, h2 = dx * dx + dz * dz;
      if (h2 < max * max) { const over = dy - Math.sqrt(max * max - h2); if (over > 0 && (this.feet[i].gy !== 0 || this.feet[i].w > 0)) drop = Math.min(drop, -Math.min(over, 0.12 * k + Math.min(0.15 * k, Math.max(0, -this.feet[i].gy)))); }
    }
    this.pelvis = this.fresh ? drop : damp(this.pelvis, drop, T.pelvisDampK, dt);
    const off = this.pelvis + this.stepOff;
    if (Math.abs(off) > 1e-4) { P.p[1] += off; sk.fk(P); }
    for (let i = 0; i < 2; i++) {
      const F = this.feet[i], f = _feet[i], L = sk.limbs[2 + i];
      if (F.ny < 0.999) {
        qirot(_v, 0, this.rootQ, 0, F.nx, F.ny, F.nz);
        qfromto(_q, 0, 0, 1, 0, _v[0], _v[1], _v[2]); qscale(_q, 0, _q, 0, 0.4 + 0.6 * P.c[CH.plantL + i]); qmul(f, 3, _q, 0, f, 3);
      }
      const e = L.e * 3, d = Math.abs(f[0] - sk.wp[e]) + Math.abs(f[1] - sk.wp[e + 1]) + Math.abs(f[2] - sk.wp[e + 2]);
      sk.setWorld(P, L.e, f, 3);
      if (d > 1e-4) sk.ikSwing(P, 2 + i, f[0], f[1], f[2]); else sk.fkLimb(P, L);
    }
  },
  stepped(i, v) {
    const cb = this.onStep || this.lib.onStep; if (!cb) return;
    const F = this.feet[i]; cb(this.actor, i ? 'R' : 'L', [F.x, this.rp[1] + F.gy, F.z], v);
  },

  // ------------------------------------------------------------ hands
  handIK(dt, a, P, ctx) {
    const sk = this.sk, k = this.k;
    // support hand on a two-handed weapon
    const gw = P.c[CH.grip];
    if (gw > 0.01 && this.gun?.grip && this.lod < 2) {
      let g = this.gun.grip; const obj = ctx.held?.handR?.obj, u = obj?.userData?.gripL || obj?.userData?.foregrip || obj?.userData?.grip2;
      if (u) g = Array.isArray(u) ? u : u.position ? [u.position.x, u.position.y, u.position.z] : u.isVector3 ? [u.x, u.y, u.z] : g;
      // weapon frame in the right hand: +Z = -X, +Y = +Z, +X = -Y
      const G0 = this.gripL, G1 = this.gripR;
      sk.point(_v, 0, B.handR, G1[0] - g[2], G1[1] - g[0], G1[2] + g[1]);
      qrot(_v2, 0, sk.wq, B.handL * 4, G0[0], G0[1], G0[2]);
      const e = B.handL * 3;
      const tx = lerp(sk.wp[e], _v[0] - _v2[0], gw), ty = lerp(sk.wp[e + 1], _v[1] - _v2[1], gw), tz = lerp(sk.wp[e + 2], _v[2] - _v2[2], gw);
      sk.ikSwing(P, 0, tx, ty, tz);
    }
    const ik = a.ik;
    this.ikAge = this.fresh ? 0 : (this.ikAge || 0) + dt;
    for (let i = 0; i < 4; i++) {
      let t = ik ? ik[IKN[i]] : null, w = 1;
      if (t && !Array.isArray(t)) { w = t.w ?? 1; t = t.pos || t.at || (t.isVector3 ? [t.x, t.y, t.z] : null); }
      // hands a script flings wide on a body cracking apart: the held pose already has them there
      if (t && i < 2 && this.strainOn) { this.toModel(t[0], t[1], t[2], _v, 0); if (_v[0] * sk.limbs[i].s > T.strainWideM * k) t = null; }
      const cur = this.ikW[i];
      if (!t && cur <= 0) continue;
      const O = (this.ikOff ||= [0, 1, 2, 3].map(() => [0, 0, 0]))[i];
      if (t) {
        const p = this.ikP[i];
        // a target that jumps is glided to, except just after a teleport, when scripts are catching up
        this.toModel(t[0], t[1], t[2], _v, 0);
        const M = (this.ikM ||= [0, 1, 2, 3].map(() => [0, 0, 0]))[i];
        if (cur > 0 && this.ikAge > 0.1 && Math.hypot(_v[0] - M[0], _v[1] - M[1], _v[2] - M[2]) > T.ikJumpM * k * frames(dt)) for (let d = 0; d < 3; d++) O[d] += M[d] - _v[d];
        else if (cur <= 0 || this.ikAge <= 0.1) O[0] = O[1] = O[2] = 0;
        M[0] = _v[0]; M[1] = _v[1]; M[2] = _v[2];
        p[0] = t[0]; p[1] = t[1]; p[2] = t[2];
      }
      for (let d = 0; d < 3; d++) O[d] = damp(O[d], 0, T.ikGlideK, dt);
      const goal = t ? w : 0, r = dt / 0.2;
      this.ikW[i] = this.fresh ? goal : cur + clamp(goal - cur, -r, r);
      const W = smooth(this.ikW[i]); if (W <= 0) continue;
      const p = this.ikP[i]; this.toModel(p[0], p[1], p[2], _v, 0);
      _v[0] += O[0]; _v[1] += O[1]; _v[2] += O[2];
      const L = sk.limbs[i], e = L.e * 3;
      if (i < 2) {
        // reach a little with the chest when the target is far
        const far = Math.hypot(_v[0] - sk.wp[L.u * 3], _v[1] - sk.wp[L.u * 3 + 1], _v[2] - sk.wp[L.u * 3 + 2]) - sk.armLen;
        if (far > 0 && !this.dead && !this.cur?.m.air && !this.cur?.m.noik) {
          // bend toward the target about the horizontal axis across it
          const bend = Math.min(0.4, far * 1.2) * W, hx = _v[0] - sk.wp[CHEST * 3], hz = _v[2] - sk.wp[CHEST * 3 + 2], hl = Math.hypot(hx, hz) || 1;
          turn(sk, P, CHEST, (hz / hl) * bend * 0.5, 0, (-hx / hl) * bend * 0.5); turn(sk, P, UCHEST, (hz / hl) * bend * 0.5, 0, (-hx / hl) * bend * 0.5);
        }
        // bring the palm, not the wrist, to the target
        let dx = _v[0] - sk.wp[L.u * 3], dy = _v[1] - sk.wp[L.u * 3 + 1], dz = _v[2] - sk.wp[L.u * 3 + 2]; const l = Math.hypot(dx, dy, dz) || 1, back = 0.07 * k / l;
        _v[0] -= dx * back; _v[1] -= dy * back; _v[2] -= dz * back;
      }
      const tx = lerp(sk.wp[e], _v[0], W), ty = lerp(sk.wp[e + 1], _v[1], W), tz = lerp(sk.wp[e + 2], _v[2], W);
      if (i < 2) {
        // blend the current elbow direction with a natural one
        qrot(_v2, 0, sk.wq, UCHEST * 4, (this.cur?.m.air ? 1.2 : 0.6) * L.s, -1, -0.3);
        const mx = sk.wp[L.l * 3] - sk.wp[L.u * 3], my = sk.wp[L.l * 3 + 1] - sk.wp[L.u * 3 + 1], mz = sk.wp[L.l * 3 + 2] - sk.wp[L.u * 3 + 2];
        sk.ik(P, i, tx, ty, tz, mx * 2 * (1 - W) + _v2[0] * (0.3 + W), my * 2 * (1 - W) + _v2[1] * (0.3 + W), mz * 2 * (1 - W) + _v2[2] * (0.3 + W), false, 1, 0.03);
      } else sk.ikSwing(P, i, tx, ty, tz);
    }
  },

  // ------------------------------------------------------------ ragdoll
  physics(dt, a, ctx) {
    const R = a.ragdoll, P = this.fin;
    let want = T.ragdoll && !!R;
    // deaths hand over to a powered ragdoll near the end so bodies settle on stairs and slopes
    let auto = false;
    if (!want && T.ragdoll && T.deathPhysics && this.actClip?.m.phys && this.lod < 2 && a.mode !== 'fixed' && a.data?.ragdoll !== false) {
      const u = this.actT / this.actClip.dur;
      if (u > 0.55 && (this.ragAuto === this.act || this.uneven(ctx) || a.ragdollOnDeath)) { auto = true; this.ragAuto = this.act; }
    }
    if (!auto) this.ragAuto = null;
    const src = want ? R : auto ? this.act : null;
    const gnd = this._gnd ||= (x, y, z) => { const c = this.ctx; if (c.world?.ground) { const g = c.world.ground(x, y, z, 0.35, 0); return g ? g.y : -1e4; } return c.ground ? c.ground(x, y, z) : this.rp[1]; };
    if (src && src !== this.ragSrc) {
      this.ragdoll ||= new Ragdoll(this.sk, this.k);
      const imp = want ? R.impulse || R.vel || [0, 0, 0] : [0, 0, 0];
      const from = this.ragW > 0.5 && this.ragdoll.on ? this.rag : P;
      this.ragdoll.start(from, this.xf, this.rootQ, want ? [this.vel[0] * 0.8, this.vel[1] * 0.5, this.vel[2] * 0.8] : this.vel, imp, want ? R.point : null);
      this.ragdoll.free = !!(want && R.free);
      this.ragSrc = src; this.ragW = want ? Math.max(this.ragW, R.blend ? 0 : 1) : this.ragW; this.rag.copy(P);
      if (want && this.fresh && (R.t || 0) > 0.5) for (let i = 0; i < 90; i++) this.ragdoll.step(1 / 30, ctx.world, gnd, 0);
    }
    if (!this.ragdoll || (!src && this.ragW <= 0)) { this.ragSrc = null; return; }
    const rd = this.ragdoll;
    if (src) {
      let power = 0;
      if (want) power = R.power ?? 0; else power = clamp(1 - rd.t / T.deathPowerSec, 0, 1) * 0.8;
      if (power > 0) { this.sk.fk(P); rd.read(rd.ref, this.xf); }
      rd.step(dt, ctx.world, gnd, power);
      rd.write(this.rag, this.ixf, this.rootInv);
      this.ragW = Math.min(1, this.ragW + dt / (want ? R.blend || 0.08 : 0.25));
      if (want && R.w !== undefined) this.ragW = Math.min(this.ragW, R.w);
    } else { this.ragSrc = null; this.ragW = Math.max(0, this.ragW - dt / 0.4); if (this.ragW <= 0) rd.on = false; }
    if (this.ragW > 0) { P.blend(this.rag, this.ragW >= 1 ? 1 : smooth(this.ragW)); for (let i = 0; i < 14; i++) P.c[i] = lerp(P.c[i], HAND_POSES.relaxed[i % 7], this.ragW); this.sk.fk(P); }
  },
  uneven(ctx) {
    if (!ctx.world?.ground) return false;
    if (this.unevenFor === this.act) return this.isUneven;
    this.unevenFor = this.act; this.isUneven = false;
    for (const [x, z] of [[0, 0.8], [0, -0.8], [0.6, 0], [-0.6, 0]]) {
      this.toWorld(x, 0, z, _w, 0); const g = ctx.world.ground(_w[0], this.rp[1], _w[2], 0.5, 0);
      if (!g || Math.abs(g.y - this.rp[1]) > 0.06) { this.isUneven = true; break; }
    }
    return this.isUneven;
  },

  // ------------------------------------------------------------ output
  write(dt, a) {
    const P = this.fin, bones = this.bones;
    for (let b = 0; b < NB; b++) { const o = bones[b]; if (o) o.quaternion.set(P.q[b * 4], P.q[b * 4 + 1], P.q[b * 4 + 2], P.q[b * 4 + 3]); }
    if (bones[0]) bones[0].position.set(P.p[0], P.p[1], P.p[2]);
    this.seatProps();
    const fb = this.fig.bones;
    if (!this.gaze(dt, a) && (fb.eyeL || fb.eyeR)) { qeuler(_q, 0, -this.eyeP, this.eyeY, 0); fb.eyeL?.quaternion.set(_q[0], _q[1], _q[2], _q[3]); fb.eyeR?.quaternion.set(_q[0], _q[1], _q[2], _q[3]); }
    // world-space eye point for others to look at
    this.sk.point(_v, 0, HEAD, 0, this.eyeAt[0], this.eyeAt[1]);
    this.toWorld(_v[0], _v[1], _v[2], (this.eyeW ||= [0, 0, 0]), 0);

    if (this.hasFingers && (this.lod < 2 || this.fresh)) {
      for (let s = 0; s < 2; s++) {
        const held = a.held ? a.held[s ? 'handR' : 'handL'] : null;
        let over = a.hands ? a.hands[s ? 'R' : 'L'] : null;
        if (!over && held && !this.cur?.m.keepHands && !(this.actClip?.m.keepHands && this.layerW > 0.3)) over = PROP_GRIP[held] || 'grip';
        if (!over && !s && this.gun?.grip && P.c[CH.grip] > 0.5) over = 'grip';
        const src = over ? HAND_POSES[over] || HAND_POSES.relaxed : P.c, o = over ? 0 : s * HC;
        const kk = this.fresh ? 1 : 1 - Math.exp(-(this.actClip ? 30 : 14) * dt);
        let ch = this.fresh;
        for (let i = 0; i < HC; i++) { const j = s * HC + i, d = src[o + i] - this.hand[j]; if (Math.abs(d) > 1e-3) { this.hand[j] += d * kk; ch = true; } }
        if (ch) { fingerPose(this.fq, this.hand, s * HC, s); const fl = this.fingers[s]; for (let i = 0; i < 15; i++) fl[i]?.quaternion.set(this.fq[i * 4], this.fq[i * 4 + 1], this.fq[i * 4 + 2], this.fq[i * 4 + 3]); }
      }
    }
    if (this.lod < 2 || this.fresh) {
      let ex = null, ew = 0;
      const c = this.strainOn ? this.cur : this.actClip || this.cur;
      if (c?.m.face) { ex = c.m.face; ew = P.c[CH.face] > 0 || c.m.add === 2 ? P.c[CH.face] : this.actClip ? 0.7 * smooth(this.actT / 0.08 + 0.3) * (this.act?.hold || this.act?.loop ? 1 : smooth((c.dur - this.actT) / 0.2)) : 0.6; if (this.act?.ended && c.m.phys) { ex = 'sleep'; ew = 1; } }
      if (this.painT > 0 && !ex) { ex = 'pain'; ew = 0.7; }
      if (a.alive === false && (!this.actClip || this.act?.ended)) { ex = 'sleep'; ew = 1; }
      // nor does a line carry on from a body that has hit the floor
      if (T.bearing) this.faceLife(dt, a);
      this.face.hush = a.alive === false && (this.actClip ? !!this.actClip.m.thud && this.actT > this.actClip.m.thud : this.posture === 'down');
      if (P.c[CH.mouth] > 0.01 && !a.speaking) { const t = a.talk; this.mouthProxy ||= {}; this.face.update(dt, Object.assign(this.mouthProxy, { face: a.face, faceW: a.faceW, alive: a.alive, talk: Math.max(t || 0, P.c[CH.mouth]), speaking: null, fx: a.fx, clipMouth: true }), this.fig, ex, ew, this.fresh); }
      else this.face.update(dt, a, this.fig, ex, ew, this.fresh);
    }
  },
};
