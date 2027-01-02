// Procedural animation for four-legged creatures, driven entirely by actor state.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, mix, follow, angle, random, hash } from '../engine/math.js';
import { CLIPS } from '../engine/vocab.js';
import { CLIP_INFO } from '../anim/info.js';
import { CreatureRig, newPose, blendPose, copyPose, addPose, CHANNELS, KEYS } from './rig.js';
import { MOVES, moveFor } from './moves.js';
import { BEAST, GAITS } from './tune.js';
import { guessViseme } from '../heroes/shared/face.js';

const TAU = Math.PI * 2, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), inv = new THREE.Matrix4();
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LOW = /sit|lie|sleep|lounge|knock|faint|flat|launch|stargaze|beg|cower_low|ride|bathe|clap|conduct|perch/;
const POSTURE = /stand_up|get_up|wake|sit_down|lie_down|knock|faint|launch|flat|propose|takeoff|touchdown/;
const FIGHT = /headbutt|buck|kick|swipe|slam|charge|bite|tail|hit|dodge|roll|spin|tumble|jump|leap|hop|land|skid|trip|rear|gust|startle/;
const UPPER = ['np', 'ny', 'nr', 'reach', 'hp', 'hy', 'hr', 'tp', 'ty', 'tw', 'ears', 'earL', 'earR', 'jaw', 'lick', 'glow', 'puff', 'squash', 'arch', 'bend', 'wing', 'flap', 'wingUp', 'wingSweep', 'hx', 'hy2', 'hz', 'aim', 'snap', 'flutter'];
const FRONT = ['fLx', 'fLy', 'fLz', 'fLc', 'fRx', 'fRy', 'fRz', 'fRc'];
const SPINS = ['yaw', 'pitch', 'roll'];
const info = c => CLIPS[c] || CLIP_INFO[c];

export class BeastAnimator {
  // style: { moves, map, amp, gaits, speeds: [trot, gallop] in leg lengths/s, fidgets, pivot }
  constructor(fig, style = {}) {
    this.fig = fig; this.rig = new CreatureRig(fig); this.style = style;
    this.moves = { ...MOVES, ...style.moves }; this.map = style.map || {}; this.gaits = { ...GAITS, ...style.gaits };
    this.rand = random(hash(fig.id + fig.seed));
    this.base = newPose(); this.from = newPose(); this.cur = newPose(); this.act = newPose(); this.out = newPose(); this.tmp = newPose(); this.last = newPose();
    this.feet = this.rig.legs.map(g => ({ p: g.foot.clone(), curl: 0, world: new THREE.Vector3(), locked: false, step: -1, fromW: new THREE.Vector3(), gy: 0 }));
    this.ctx = { hit: 0.45, loop: false, n: 0, k: style, turn: style.buckTurn ?? 1 };
    this.faceOut = {}; this.reset();
  }
  reset() {
    Object.assign(this, { fresh: true, t: this.rand() * 10, speed: 0, moveW: 0, phase: 0, gait: 'walk', gaitMix: 0, key: '', fade: 1, fadeT: 0.3, actN: -1, actW: 0, actMove: null,
      lookY: 0, lookP: 0, yawPrev: null, turn: 0, prev: null, vel: 0, acc: 0, dip: 0, wasAir: false, talkW: 0, fidget: null, fidgetT: 0, fidgetAt: this.rand.range(...BEAST.fidgetEverySec), idleT: 0, owed: 0, slope: 0, vis: 'A', stanceT: 0, lastW: 0, dropped: false, actStance: null, jaw: 0, power: 0.5, dir: 1 });
    for (const f of this.feet) { f.locked = false; f.step = -1; }
  }
  moveOf(clip) { const n = this.map[clip] || moveFor(clip); return n && this.moves[n] ? n : null; }

  evalMove(name, out, u, t, meta, n = 0) {
    copyPose(out, CHANNELS); const m = this.moves[name]; if (!m) return out;
    const c = this.ctx; c.hit = meta ? clamp(meta.hit / meta.dur, 0.1, 0.9) : 0.45; c.loop = !!m.loop || !!meta?.loop; c.n = n; c.a = this.actor;
    m.f(out, u, t, c);
    const amp = this.style.amp; if (amp && amp !== 1) for (const k of ['np', 'ny', 'nr', 'hp', 'hy', 'hr', 'roll', 'bend', 'twist', 'arch']) out[k] *= amp;
    return out;
  }

  update(dt, a, ctx = {}) {
    const fig = this.fig, R = this.rig, L = R.L, st = this.style;
    this.actor = a;
    const far = (ctx.dist || 0) / Math.max(1, fig.height);
    if (far > BEAST.farHeights && !this.fresh && !fig.R?.capture) { this.owed += dt; if (this.owed < BEAST.farStepSec) return; dt = this.owed; }
    this.owed = 0; dt = Math.min(dt, 0.25);
    const snap = this.fresh; this.t += dt;
    const ease = (x, y, r) => (snap ? y : follow(x, y, r, dt));
    const scale = fig.root.scale.x || 1;

    // ---- motion of the root
    const pos = fig.root.position; let sp = a.speed || 0;
    if (this.prev && dt > 0 && !snap) {
      const d = Math.hypot(pos.x - this.prev.x, pos.z - this.prev.z) / dt;
      if (!sp && d > 0.1 && d < 30 * scale && !a.mount && (a.mode === 'fixed' || a.mode === 'fly' || this.moves[this.key]?.gait)) sp = d;
      const tr = angle(a.yaw - this.yawPrev) / dt; this.turn = follow(this.turn, clamp(tr, -8, 8), 8, dt);
    } else this.prev ||= new THREE.Vector3();
    this.prev.copy(pos); this.yawPrev = a.yaw;
    const v = sp / scale, before = this.speed;
    this.speed = ease(this.speed, v, BEAST.speedRate * (v > this.speed ? 1.5 : 1));
    if (dt > 0) this.acc = follow(this.acc, clamp((this.speed - before) / dt / L, -20, 20), 6, dt);

    // ---- choose the base move
    let stance = a.stance || 'idle';
    const airborne = a.mode === 'walk' && a.grounded === false && !a.mount;
    const sock = a.mount?.socket || '';
    if (a.mount && (stance === 'idle' || !this.moveOf(stance))) stance = /mouth|hand/.test(sock) ? 'dangle' : sock === 'shoulder' || sock === 'back' ? 'carried' : a.mount.on?.info?.rig === 'own' ? 'ride' : 'carried';
    if (a.sneaking && /^(idle|walk)$/.test(stance)) stance = 'sneak';
    if (a.mode === 'fly' && /^(idle|walk|run|gallop)$/.test(stance)) stance = st.flyMove || (v > 1 ? 'fly' : 'hover');
    let name = this.moveOf(stance) || 'idle', M = this.moves[name];
    const moving = this.speed > BEAST.moveMinMps * Math.max(0.5, L);
    if (moving && !M.gait && !M.loop) name = 'idle';
    if (moving && LOW.test(name) && !a.mount) name = 'idle';
    if (airborne && !/jump|leap|fall|fly|hover/.test(name) && (a.vel?.[1] ?? 0) < -4) name = 'fall';
    M = this.moves[name];
    if (name !== this.key) {
      if (!snap) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = LOW.test(name) || LOW.test(this.key) ? BEAST.postureBlendSec : BEAST.blendSec; }
      this.key = name; this.stanceT = 0;
    }
    this.stanceT += dt;
    const meta = info(stance) || { dur: 2, hit: 0.9, loop: true };
    // a one-shot used as a stance holds its end (held clips) or its middle
    const u = M.loop || meta.loop ? (this.stanceT / meta.dur) % 1 : M.hold ? (snap ? 1 : clamp(this.stanceT / meta.dur)) : clamp(meta.hit / meta.dur, 0.3, 0.6);
    this.evalMove(name, this.base, u, this.t, meta);
    this.fade = Math.min(1, this.fade + dt / this.fadeT);
    if (this.fade < 1) blendPose(this.cur, this.from, this.base, smoothstep(0, 1, this.fade)); else copyPose(this.cur, this.base);
    const P = copyPose(this.out, this.cur);
    let face = M.face, faceW = face ? 0.8 : 0;

    // ---- one-shot action
    let A = a.act;
    if (A?.ended) {
      if (A.n !== this.actN) this.actStance = stance;
      this.actStance ??= stance;
      if (stance !== this.actStance || (v > 0.3 && a.up !== false && !a.mount)) this.dropped = A.n;
      if (this.dropped === A.n) A = null;
    }
    const low = LOW.test(name) || !!a.mount || this.cur.plant < 0.5;
    if (A) {
      const an = this.moveOf(A.clip) || 'nod', am = this.moves[an];
      if (A.n !== this.actN) {
        if (this.actW > 0.05 && this.actMove) { copyPose(this.last, this.act); this.lastW = this.actW; this.lastMode = this.actMode; } else this.lastW = 0;
        this.actN = A.n; this.actMove = an; this.actT = 0; this.actStance = A.ended ? stance : null;
        this.actMode = am.gait || an === 'idle' ? 'none' : POSTURE.test(an) && !a.mount ? 'full' : low ? (P.plant < 0.5 || /lie|sleep|knock|stargaze|lounge/.test(name) ? 'head' : 'upper')
          : A.upper || am.up ? 'add' : moving && !A.hold && !FIGHT.test(an) ? 'upper' : 'full';
      }
      this.actT += dt;
      const au = clamp(A.t / Math.max(0.01, A.dur)), keep = A.hold || A.loop, rate = A.rate || 1;
      let w = snap ? 1 : clamp(this.actT / clamp(Math.min(A.fade ?? BEAST.actInSec, A.dur * 0.3 / rate), 0.03, 0.25));
      if (!keep) w *= clamp((A.dur - A.t) / rate / BEAST.actOutSec + 0.1);
      this.evalMove(an, this.act, au, this.t, { dur: A.dur, hit: A.hit ?? A.dur * 0.45, loop: !!info(A.clip)?.loop }, A.n);
      this.actW = w;
      if (am.face && w > 0.3) { face = am.face; faceW = w; }
    } else if (this.actW > 0) {
      for (const k of SPINS) this.act[k] = angle(this.act[k]);
      this.actW = Math.max(0, this.actW - dt / (this.moves[this.actMove]?.hold ? 0.45 : BEAST.actOutSec));
    }
    if (this.lastW > 0) { this.lastW = Math.max(0, this.lastW - dt * 6); this.layer(P, this.last, this.lastW, this.lastMode); }
    if (this.actW > 0) this.layer(P, this.act, this.actW, this.actMode);

    // ---- idle business and talking
    const talking = !!a.line; this.talkW = ease(this.talkW, talking ? 1 : 0, 6);
    if (this.talkW > 0.01 && !A && !a.data?.still) {
      const big = (a.line?.power ?? this.power ?? 0.5); if (a.line) this.power = big;
      const g = this.talkW * (0.5 + big) * (st.talk ?? 1) * (LOW.test(name) && name !== 'sit' ? 0.4 : 1), m = a.mouth || 0;
      P.hp += (Math.sin(this.t * 5.3) * 0.5 + m) * BEAST.talkBob * g * 1.5; P.hy += Math.sin(this.t * 1.7) * 0.12 * g; P.hr += Math.sin(this.t * 1.1) * 0.1 * g; P.np += Math.sin(this.t * 2.3) * 0.06 * g;
      P.ears += 0.2 * g;
    }
    const calm = name === 'idle' && !A && !talking && !moving && !a.data?.calm && !a.data?.still && !a.mount && !(ctx.g?.cine && a.gaze);
    this.idleT = calm ? this.idleT + dt : 0;
    const fl = st.fidgets || ['look_around', 'shake_ears', 'sniff', 'shake_off', 'yawn', 'scratch'];
    if (!this.fidget && calm && this.idleT > this.fidgetAt && fl.length) { this.fidget = this.rand.pick(fl); this.fidgetT = 0; }
    if (this.fidget) {
      this.fidgetT += dt; const d = 1.8, fu = this.fidgetT / d;
      if (fu >= 1 || !calm) { this.fidget = null; this.idleT = 0; this.fidgetAt = this.rand.range(...BEAST.fidgetEverySec); }
      else { this.evalMove(this.fidget, this.tmp, fu, this.t, null); addPose(P, this.tmp, 0.8); }
    }

    // ---- gait
    const gw = clamp(P.gait) * (a.mount ? 0 : 1);
    const vl = this.speed / L, [s1, s2] = st.speeds || [2.6, 5.2];
    let gname = M.gait && M.gait !== 'walk' ? M.gait : vl > s2 ? 'gallop' : vl > s1 ? 'trot' : 'walk';
    if (gname === 'gallop' && M.gait === 'gallop' && vl < s1 && stance === 'run') gname = vl > s1 * 0.6 ? 'trot' : 'walk';
    if (a.sneaking) gname = 'sneak';
    const turning = Math.abs(this.turn) > 1.2 && !moving;
    this.moveW = ease(this.moveW, (moving ? 1 : turning ? 0.5 : 0) * gw, BEAST.gaitFadeRate);
    if (gname !== this.gait) { this.prevGait = this.gait; this.gait = gname; this.gaitMix = snap ? 1 : 0; }
    this.gaitMix = Math.min(1, this.gaitMix + dt * 4);
    const G1 = this.gaits[this.gait], G0 = this.gaits[this.prevGait || this.gait], gm = this.gaitMix, gp = k => mix(G0[k] || 0, G1[k] || 0, gm);
    const stride = gp('stride') * L, rate = clamp((turning ? 1.2 * L : this.speed) / stride, 0.5, st.maxHz || 3.6);
    if (a.dir && sp > 0.1 && a.speed) this.dir = Math.abs(angle(Math.atan2(a.dir[0], a.dir[2]) - a.yaw)) > 1.9 ? -1 : 1;
    if (this.moveW > 0.01) this.phase = (this.phase + rate * dt * this.dir + 1) % 1;
    const mw = this.moveW, ph = this.phase * TAU, cyc = G1.flex ? 1 : 2;
    if (mw > 0.001) {
      P.y += (Math.sin(ph * cyc) * gp('bob') - gp('bob') * 0.5) * mw; P.pitch += Math.sin(ph + 1) * gp('rock') * mw; P.roll += Math.sin(ph) * gp('sway') * mw;
      P.np += Math.sin(ph * cyc + 2) * gp('nod') * mw; P.hp -= Math.sin(ph * cyc + 2) * gp('nod') * 0.6 * mw; P.arch += Math.sin(ph) * gp('flex') * mw;
      P.bend += Math.sin(ph) * 0.05 * mw; P.tw += 0.15 * mw; P.tp += 0.15 * mw * clamp(vl / 5);
    }
    // lean into turns and acceleration
    P.roll -= clamp(this.turn * vl * BEAST.leanGain * 0.3, -BEAST.leanMax, BEAST.leanMax) * mw; P.bend += clamp(this.turn * 0.08, -0.3, 0.3) * gw; P.ny += clamp(this.turn * 0.1, -0.4, 0.4) * mw;
    P.pitch += clamp(-this.acc * BEAST.accelLean * 0.3, -0.08, 0.08) * mw;

    // ---- landing dip and breathing
    if (this.wasAir && !airborne) this.dip = 1; this.wasAir = airborne;
    this.dip = follow(this.dip, 0, 7, dt); P.y -= this.dip * BEAST.landDip;
    this.airW = ease(this.airW || 0, airborne && !A && P.plant > 0.5 ? 1 : 0, 14);
    if (this.airW > 0.01) { const w = this.airW; P.fLy += 0.25 * w; P.fRy += 0.2 * w; P.fLz += 0.2 * w; P.fRz += 0.25 * w; P.fLc += 0.8 * w; P.fRc += 0.8 * w; P.bLz -= 0.25 * w; P.bRz -= 0.2 * w; P.bLy += 0.1 * w; P.bRy += 0.12 * w; P.pitch += clamp((a.vel?.[1] || 0) * 0.04, -0.25, 0.3) * w; }
    const br = Math.sin(this.t * TAU * (st.breathHz || BEAST.breathHz)) * P.breathe;
    P.y += br * BEAST.breathAmp * 0.5; P.np += br * 0.012; P.arch += br * 0.01;

    // ---- look at
    const g = a.gazePoint ?? (Array.isArray(a.gaze) ? a.gaze : null);
    let ly = 0, lp = 0;
    fig.root.updateMatrixWorld();
    if (g && P.look > 0.01) {
      inv.copy(fig.root.matrixWorld).invert(); v1.set(g[0], g[1], g[2]).applyMatrix4(inv).sub(R.P.get(R.head)); if (snap) v1.add(R.P.get(R.head)).sub(fig.J.head);
      ly = Math.atan2(v1.x, v1.z); lp = Math.atan2(v1.y, Math.hypot(v1.x, v1.z));
      if (Math.abs(ly) > 2.4) { ly *= 0.3; lp = 0; }
      ly = clamp(ly, -BEAST.lookYawMax, BEAST.lookYawMax) * P.look; lp = clamp(lp, -BEAST.lookPitchMax, BEAST.lookPitchMax) * P.look;
    }
    this.lookY = ease(this.lookY, ly, BEAST.lookRate); this.lookP = ease(this.lookP, lp, BEAST.lookRate);
    P.ny += this.lookY * BEAST.neckShare; P.hy += this.lookY * (1 - BEAST.neckShare) * 0.8; P.np += this.lookP * 0.5; P.hp += this.lookP * 0.45;

    this.style.pre?.(this, P, a, dt, ctx);

    // ---- feet
    if (a.data?.seat && /sit|lie|sleep|lounge|stargaze|bathe/.test(name)) P.y += a.data.seat / scale / L;
    this.stepFeet(dt, P, a, ctx, G0, G1, gm, stride, rate, scale, snap);
    P.pitch += this.slope * clamp(P.plant) * (1 - Math.max(P.fFree, P.bFree) * 0.5);

    R.solve(P, { feet: this.feet, time: this.t, wagHz: st.wagHz || 1.6, neck: this.neckSolver, tail: this.tailSolver, stab: st.stab, pivot: this.pivot });
    const sq = P.squash * 0.06 + br * 0.004 - P.puff * 0.05;
    fig.inner.scale.set(1 + sq * 0.6 + P.puff * 0.06, 1 - sq + P.puff * 0.04, 1 + sq * 0.3);
    this.style.post?.(this, P, a, dt, ctx);

    // ---- face
    const F = this.faceOut; for (const k in F) delete F[k];
    const own = a.face && a.face !== 'neutral';
    if (own) F[a.face] = a.faceW ?? 1;
    if (face && (!own || (A && !talking && faceW > 0.5))) { if (own) F[a.face] *= 0.3; F[face] = Math.max(F[face] || 0, faceW); }
    fig.setFace(F);
    let open = a.mouth || 0, vis = a.line?.viseme;
    if (talking && !vis) { vis = this.vis = guessViseme(a.line, this.vis); if (vis === 'rest') open *= 0.4; }
    this.jaw = ease(this.jaw, talking ? 0 : clamp(P.jaw) * (st.jaw ?? 0.7) * (face && fig.face.recipe(face).jawOpen ? 0.5 : 1), 20);
    fig.face.extra.jawOpen = this.jaw;
    if (fig.face.has.has('tongueOut')) fig.face.extra.tongueOut = P.lick;
    fig.setMouth(open, vis || (open > 0.03 ? 'A' : 'rest'), a.line?.lips || null);
    fig.setGaze(g);
    fig.earBias = P.ears; (fig.earPose ||= [0, 0])[0] = P.earL; fig.earPose[1] = P.earR;
    const mo = (fig.motion ||= {}); mo.speed = this.speed; mo.phase = this.phase; mo.air = airborne; mo.clip = A?.clip || stance; mo.gait = this.gait; mo.talk = this.talkW;
    this.fresh = false;
  }

  layer(P, Q, w, mode) {
    if (mode === 'none') return;
    if (mode === 'add') { addPose(P, Q, w); return; }
    if (mode === 'upper' || mode === 'head') {
      for (const k of UPPER) P[k] += (Q[k] - CHANNELS[k]) * w * (mode === 'head' ? 0.6 : 1);
      if (mode === 'upper') for (const k of FRONT) P[k] += Q[k] * w * 0.6;
      return;
    }
    for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; P[k] += (Q[k] - P[k]) * w; }
  }

  stepFeet(dt, P, a, ctx, G0, G1, gm, stride, rate, scale, snap) {
    const R = this.rig, L = R.L, root = this.fig.root, mw = this.moveW;
    const ground = ctx.ground && a.mode !== 'fly' && !a.mount && a.grounded !== false && !a.data?.seat && P.plant > 0.5 && (ctx.dist || 0) < 60 * Math.max(1, L);
    inv.copy(root.matrixWorld).invert();
    const duty = mix(G0.duty, G1.duty, gm), lift = mix(G0.lift, G1.lift, gm) * L, curl = mix(G0.curl, G1.curl, gm);
    // distance a planted foot travels under the body
    const travel = Math.min(this.speed / rate * duty, L * (this.style.maxSweep || 1.15));
    let fy = 0, by = 0, stepping = this.feet.some(f => f.step >= 0);
    for (let i = 0; i < 4; i++) {
      const g = R.legs[i], f = this.feet[i], home = g.foot;
      let dph = G1.ph[i] - G0.ph[i]; dph -= Math.round(dph);
      const p = (((this.phase + G0.ph[i] + dph * gm) % 1) + 1) % 1;
      let z = 0, y = 0, c = 0;
      if (p < duty) { z = travel * (0.5 - p / duty); c = smoothstep(duty * 0.7, duty, p) * 0.3; }
      else { const s = (p - duty) / (1 - duty), e = s * s * (3 - 2 * s); z = travel * (e - 0.5); y = Math.sin(Math.PI * Math.pow(s, 0.8)) * lift; c = Math.sin(Math.PI * Math.min(1, s * 1.2)) * curl; }
      f.p.set(home.x, home.y + y * mw, home.z + z * mw + (G1.flex ? 0.05 * L * mw : 0)); f.curl = c * mw;

      // standing: hold feet in the world and re-step when left behind
      const still = mw < 0.05 && ground && P.gait > 0.5 && Math.abs(P[g.id + 'z']) + Math.abs(P[g.id + 'y']) + Math.abs(P[g.id + 'x']) < 0.02 && Math.abs(P.yaw) < 0.05;
      if (still) {
        v1.copy(home).applyMatrix4(root.matrixWorld);
        if (!f.locked || snap || f.world.distanceTo(v1) > L * scale) { f.world.copy(v1); f.locked = true; f.step = -1; }
        if (f.step < 0 && !stepping && Math.hypot(f.world.x - v1.x, f.world.z - v1.z) > BEAST.replantDist * L * scale * 0.6) { f.step = 0; f.fromW.copy(f.world); stepping = true; }
        if (f.step >= 0) { f.step = Math.min(1, f.step + dt / BEAST.replantSec); f.world.lerpVectors(f.fromW, v1, smoothstep(0, 1, f.step)); }
        v2.copy(f.world).applyMatrix4(inv); f.p.x = v2.x; f.p.z = v2.z;
        if (f.step >= 0) { f.p.y += Math.sin(Math.PI * f.step) * 0.12 * L; f.curl = Math.sin(Math.PI * f.step) * 0.5; if (f.step >= 1) f.step = -1; }
      } else { f.locked = false; f.step = -1; }

      let gy = 0;
      if (ground) {
        v1.set(f.p.x, 0, f.p.z).applyMatrix4(root.matrixWorld);
        const up = v1.y + L * scale * 0.3, h = ctx.ground(v1.x, up, v1.z);
        // ctx.ground echoes its input when nothing is below
        gy = Number.isFinite(h) && h !== up ? clamp((h - v1.y) / scale, -BEAST.stepUpMax * L, BEAST.stepUpMax * L) : 0;
        if (a.mode === 'fixed' && Math.abs(h - v1.y) > L * scale) gy = 0;
      }
      f.gy = snap ? gy : follow(f.gy, gy, 18, dt); f.p.y += f.gy;
      if (g.front) fy += f.gy / 2; else by += f.gy / 2;
    }
    const len = Math.max(0.1, R.legs[0].foot.z - R.legs[2].foot.z);
    this.slope = clamp(Math.atan2(fy - by, len), -0.5, 0.5) * 0.85;
    P.y += ((fy + by) / 2 - Math.abs(fy - by) * 0.1) / L;
    if (a.data?.seat && /sit|lie|sleep|lounge|stargaze|bathe/.test(this.key)) for (const f of this.feet) f.p.y += a.data.seat / scale;
  }
}
