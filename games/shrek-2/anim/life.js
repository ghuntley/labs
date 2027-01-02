// What every animated body shares: sensing motion, attention, speech rhythm and facial expression.
import { clamp, damp, angle, rng } from '../core/math.js';
import { ANIM as T } from './tuning.js';
import { scoreOf, stressAt } from './speech.js';
import { Face } from './face.js';

// Families of delivery: energy, gesture set, posture.
const MOOD = {};
const fam = (f, e, list) => { for (const m of list.split(' ')) MOOD[m] = { f, e }; };
fam('calm', 0.45, 'neutral calm');
fam('warm', 0.6, 'warm tender');
fam('bright', 0.9, 'cheerful excited amused joking triumphant');
fam('smug', 0.7, 'smug sly sarcastic flirty');
fam('grand', 1.1, 'grandiose singing commanding');
fam('angry', 1.15, 'angry furious shouting');
fam('cross', 0.8, 'annoyed cold menacing');
fam('urgent', 1, 'determined urgent');
fam('fear', 0.9, 'afraid panicked anxious desperate');
fam('plead', 0.75, 'pleading');
fam('sad', 0.4, 'sad grieving weary embarrassed pained');
fam('shock', 0.9, 'surprised awed');
fam('doubt', 0.7, 'confused disgusted');
fam('flat', 0.3, 'bored whisper');
export const moodOf = m => MOOD[m] || MOOD.neutral;

// Posture that goes with an expression: [bend, nod, shrug, energy].
export const BEARING = {
  smile: [-0.02, -0.02, 0], grin: [-0.04, -0.05, 0], laugh: [-0.08, -0.15, 0.05], smirk: [-0.04, -0.06, 0], angry: [0.1, 0.08, 0.08], rage: [0.16, 0.1, 0.14],
  fear: [-0.06, 0.05, 0.2], pain: [0.18, 0.15, 0.15], surprise: [-0.08, -0.08, 0.1], shock: [-0.12, -0.1, 0.15], sad: [0.12, 0.22, -0.04], grief: [0.18, 0.3, 0.05],
  cry: [0.16, 0.25, 0.12], disgust: [-0.1, -0.08, 0.05], focus: [0.06, 0.05, 0], awe: [-0.05, -0.15, 0], love: [0.02, 0.02, 0.05], sly: [0.06, 0.08, 0.05],
  bored: [0.08, 0.08, -0.05], confused: [0, 0, 0.08], pleading: [0.08, -0.08, 0.12], effort: [0.1, 0.05, 0.1],
};
export class Life {
  constructor(fig, a, reg) {
    this.fig = fig; this.a = a; this.reg = reg;
    this.rand = rng((a.seed || 1) * 7919 + 13); this.seed = this.rand() * 100;
    this.rich = !!fig.faceRig;
    this.t = this.rand() * 20;
    this.mug = new Face(this); this.face = this.mug.F;
    this.reset();
  }
  reset() {
    Object.assign(this, { fresh: true, px: 0, py: 0, pz: 0, pyaw: 0, speed: 0, vx: 0, vz: 0, vy: 0, turn: 0, accel: 0, dx: 0, dz: 1,
      lookYaw: 0, lookPitch: 0, lookW: 0, notice: null, noticeT: 1 + this.rand() * 3, idleT: 0,
      talk: 0, beat: 0, beatT: 0, lastMouth: 0, word: -1, line: null, gestT: 0, gest: 0, mood: MOOD.neutral, power: 0.6, listen: 0,
      bear: [0, 0, 0], air: 0, wasAir: false, fallV: 0, land: 0, landV: 0, score: null, stress: 0, heardLine: null, heardScore: null, react: 0, hearing: false, goalYaw: 0, goalPitch: 0, lod: 0, hit: null });
    this.mug.reset();
  }

  // ------------------------------------------------------------ motion
  sense(dt, a) {
    const r = this.fig.root, p = r.position, sc = r.scale.x || 1, yaw = a.yaw;
    this.sc = sc;
    let mx = 0, my = 0, mz = 0, dyaw = 0;
    if (!this.fresh && dt > 0) {
      mx = (p.x - this.px) / sc; my = (p.y - this.py) / sc; mz = (p.z - this.pz) / sc; dyaw = angle(yaw - this.pyaw);
      const lim = Math.max(3, this.fig.height * 2) + 40 * dt;
      if (mx * mx + mz * mz > lim * lim) { mx = my = mz = dyaw = 0; }
    }
    if (dt <= 0 && !this.fresh) { this.dyaw = 0; return; }
    this.px = p.x; this.py = p.y; this.pz = p.z; this.pyaw = yaw;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let lx = dt > 0 ? (mx * c - mz * s) / dt : 0, lz = dt > 0 ? (mx * s + mz * c) / dt : 0;
    const real = Math.hypot(lx, lz), told = (a.speed || 0) / sc;
    // Trust the stated speed, but notice bodies that are carried along without one.
    let sp = told;
    if (told < 0.05) sp = this.drift && real > this.fig.height * 0.25 && Math.abs(my) < Math.hypot(mx, mz) * 0.5 ? real : 0;
    if (real > 0.2 * Math.max(told, 0.3) && real > 0.05) { lx /= real; lz /= real; } else { lx = 0; lz = 1; }
    const prev = this.speed;
    if (this.fresh) { this.speed = sp; this.dx = lx; this.dz = lz; }
    else {
      this.speed = damp(this.speed, sp, T.speedSmoothRate, dt);
      if (sp > 0.05) { this.dx = damp(this.dx, lx, 10, dt); this.dz = damp(this.dz, lz, 10, dt); const l = Math.hypot(this.dx, this.dz) || 1; this.dx /= l; this.dz /= l; }
      this.turn = damp(this.turn, clamp(dyaw / dt, -12, 12), 8, dt);
      this.accel = damp(this.accel, clamp((this.speed - prev) / dt / Math.max(0.3, this.fig.height / 1.8), -30, 30), 6, dt);
      this.vy = damp(this.vy, my / dt, 15, dt);
    }
    this.raw = real; this.dyaw = dyaw;
    // air and landing
    const air = a.mode === 'ground' && a.grounded === false && !a.mount;
    if (air) { this.fallV = Math.max(this.fallV, -(a.vel?.[1] || 0) / sc); this.airT = (this.airT || 0) + dt; }
    else {
      if (this.wasAir && this.airT > 0.15) this.landV += clamp(this.fallV / (6 * Math.sqrt(this.fig.height / 1.8)), 0.3, 1.4) * 9;
      this.fallV = 0; this.airT = 0;
    }
    this.wasAir = air; this.inAir = air && (this.airT > 0.06 || (a.vel?.[1] || 0) > 0.5);
    this.air = this.fresh ? +air : damp(this.air, this.inAir ? 1 : 0, T.airBlendRate, dt);
    // landing spring
    const w = T.landSpringHz * 6.283, n = Math.ceil(dt / 0.02), h = dt / (n || 1);
    for (let i = 0; i < n; i++) { this.landV += (-w * w * this.land - 2 * T.landDamping * w * this.landV) * h; this.land += this.landV * h; }
    this.land = clamp(this.land, -0.5, 1.5);
  }

  // World point → model space.
  local(p, out) {
    const r = this.fig.root.position, c = Math.cos(this.a.yaw), s = Math.sin(this.a.yaw), x = p[0] - r.x, z = p[2] - r.z, k = 1 / (this.sc || 1);
    out[0] = (x * c - z * s) * k; out[1] = (p[1] - r.y) * k; out[2] = (x * s + z * c) * k; return out;
  }
  // Model-space point → world.
  publish(e, out) {
    const r = this.fig.root, q = r.quaternion, s = r.scale.x, x = e.x * s, y = e.y * s, z = e.z * s;
    const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
    out[0] = r.position.x + x + q.w * tx + (q.y * tz - q.z * ty); out[1] = r.position.y + y + q.w * ty + (q.z * tx - q.x * tz); out[2] = r.position.z + z + q.w * tz + (q.x * ty - q.y * tx);
    return out;
  }
  // Where another actor's eyes are drawn.
  eyesOf(o) { const e = this.reg.get(o); return e?.eyes || o.eye; }

  // ------------------------------------------------------------ attention
  attend(dt, a, g, eye, weight) {
    let target = null, w = 1;
    if (T.on.gaze && weight > 0.01) {
      if (a.gaze) target = a.gaze.char ? (a.gaze.gone ? null : this.eyesOf(a.gaze)) : a.gaze;
      else if (g && a.alive !== false) {
        const sp = g.line?.body, H = a.height;
        const near = (o, r) => o && o !== a && o.visible && !o.gone && Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]) < r;
        const R = Math.max(4, H * T.noticeRangeBodies);
        if (a.f?.tgt && near(a.f.tgt, R * 3)) target = this.eyesOf(a.f.tgt);
        else if (sp && sp !== a && near(sp, R * 1.5) && !a.f?.kind) { target = this.eyesOf(sp); w = 0.85; }
        else if (a.line && near(this.partnerFor(a, g, R * 1.5), R * 1.5)) { target = this.eyesOf(this.heard); w = 0.9; }
        else if (this.speed < 0.5 * a.k) {
          this.noticeT -= dt;
          if (this.noticeT <= 0) {
            this.noticeT = this.rand.range(...T.noticeHoldSec);
            this.notice = null;
            if (this.rand() < 0.6) {
              if (a !== g.player && near(g.player, R)) this.notice = g.player;
              else { let best = R; for (const o of g.actors.values()) { if (o === a || !o.visible || o.mount?.on === a) continue; const d = Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]); if (d < best && this.rand() < 0.7) { best = d; this.notice = o; } } }
            }
          }
          if (this.notice && near(this.notice, R * 1.3)) { target = this.eyesOf(this.notice); w = 0.7; }
        }
      }
    }
    let yaw = 0, pitch = 0;
    if (target) {
      const l = this.local(target, tmp), x = l[0] - eye.x, y = l[1] - eye.y, z = l[2] - eye.z, d = Math.hypot(x, z);
      yaw = Math.atan2(x, z); pitch = -Math.atan2(y, Math.max(d, 1e-3));
      if (Math.abs(yaw) > T.gazeGiveUpRad || d < 1e-3) { yaw = pitch = 0; w = 0; }
      yaw = clamp(yaw, -T.gazeMaxYawRad, T.gazeMaxYawRad) * w * weight; pitch = clamp(pitch, -T.gazeMaxPitchRad, T.gazeMaxPitchRad) * w * weight;
    } else w = 0;
    this.gazeAt = target && w > 0 ? target : null; this.goalYaw = yaw; this.goalPitch = pitch;
    if (this.fresh) { this.lookYaw = yaw; this.lookPitch = pitch; }
    else { this.lookYaw = damp(this.lookYaw, yaw, T.gazeRate, dt); this.lookPitch = damp(this.lookPitch, pitch, T.gazeRate, dt); }
    if (this.fig.gaze) { if (this.gazeAt && !a.gaze) { this.fig.gaze(this.gazeAt); this.gazing = true; } else if (this.gazing) { this.fig.gaze(null); this.gazing = false; } }
  }
  // Someone in front to talk to.
  partnerFor(a, g, R) {
    if (this.heardFor === a.line) return this.heard;
    this.heardFor = a.line; let best = R; this.heard = null;
    for (const o of g.actors.values()) {
      if (o === a || !o.visible || o.gone) continue;
      const dx = o.pos[0] - a.pos[0], dz = o.pos[2] - a.pos[2], d = Math.hypot(dx, dz);
      if (d < best && Math.abs(angle(Math.atan2(dx, dz) - a.yaw)) < 1.6) { best = d; this.heard = o; }
    }
    return this.heard;
  }

  // ------------------------------------------------------------ speech
  speak(dt, a, g, lod = 0) {
    const L = a.line, on = !!L && T.on.talk;
    this.lod = lod;
    if (L && L !== this.line) {
      this.line = L; this.mood = moodOf(L.mood); this.power = L.power ?? 0.6; this.word = -1; this.gestT = 0; this.gest = this.rand.int(0, 99); this.beat = 0.4; this.beatT = 0;
      this.side = this.rand() < 0.5 ? 1 : -1; this.bi = -1; this.lines = (this.lines || 0) + 1;
    }
    if (!L && this.line) { this.line = null; }
    const k = on ? 1 : 0;
    this.talk = this.fresh ? k : damp(this.talk, k, on ? T.talkInRate : T.talkOutRate, dt);
    this.beatT += dt; this.beat = damp(this.beat, 0, T.beatDecay, dt);
    if (on) {
      const S = (this.score = scoreOf(L)), t = L.t || 0;
      let i = this.bi; while (i + 1 < S.beats.length && S.beats[i + 1][0] <= t) i++;
      if (i > S.beats.length - 1) i = S.beats.length - 1;
      if (i !== this.bi) { this.bi = i; this.beat = Math.max(this.beat, 0.4 + S.beats[i][1] * 0.6); this.beatT = 0; this.beatSide = this.rand() < 0.5 ? 1 : -1; this.hit = S.beats[i]; }
      this.stress = typeof L.stress === 'number' ? clamp(L.stress) : stressAt(S, t);
      this.gestT -= dt;
      if (this.gestT <= 0) { this.gestT = this.rand.range(...T.gestureEverySec) / (0.6 + this.mood.e * 0.6); this.gest++; if (this.rand() < 0.3) this.side = -this.side; }
    } else this.stress = damp(this.stress || 0, 0, 8, dt);
    this.energy = this.mood.e * (0.55 + this.power * 0.75) * T.talkAmp;
    this.hear(dt, a, g);
    // bearing
    const b = BEARING[a.face], fw = (a.faceW ?? 1) * (b ? 1 : 0);
    for (let i = 0; i < 3; i++) { const goal = b ? b[i] * fw : 0; this.bear[i] = this.fresh ? goal : damp(this.bear[i], goal, 5, dt); }
  }

  // Follow whoever else is speaking nearby.
  hear(dt, a, g) {
    let H = null;
    if (T.on.talk && g?.line && !a.line && a.alive !== false && !a.f?.kind && this.lod < 2) {
      const L = g.line, sp = L.body;
      if (sp && sp !== a && sp.visible !== false && !sp.gone) {
        const d = Math.hypot(sp.pos[0] - a.pos[0], sp.pos[2] - a.pos[2]), R = Math.max(4, Math.max(a.height, sp.height) * T.noticeRangeBodies) * 1.5;
        if (d < R) H = L;
      }
    }
    if (H && H !== this.heardLine) {
      this.heardLine = H; this.heardScore = scoreOf(H); this.hbi = -1; this.heardFace = null; this.heardN = (this.heardN || 0) + 1;
      const sp = H.body; this.addressed = a.gaze === sp || sp.gaze === a || Math.hypot(sp.pos[0] - a.pos[0], sp.pos[2] - a.pos[2]) < Math.max(a.height, sp.height) * 1.6;
      this.lag = T.reactLagSec * (0.7 + this.rand() * 0.8);
    }
    const k = H ? (this.addressed ? 1 : 0.55) : 0;
    this.listen = this.fresh ? k : damp(this.listen, k, H ? 4 : 1.8, dt);
    this.react = damp(this.react || 0, 0, 3.5, dt); this.heardHit = null;
    if (H) {
      const S = (this.heardScore = scoreOf(H)), t = (H.t || 0) - this.lag;
      let i = this.hbi; while (i + 1 < S.beats.length && S.beats[i + 1][0] <= t) i++;
      if (i >= S.beats.length) i = this.hbi = S.beats.length - 1;
      if (i !== this.hbi) {
        this.hbi = i; const b = S.beats[i];
        if (b[1] > 0.6 || b === S.peak) { this.react = Math.max(this.react, b[1] * (0.5 + (H.power ?? 0.6) * 0.6)); this.heardHit = b; }
      }
    } else if (this.listen < 0.01) this.heardLine = null;
    this.hearing = !!H;
  }

  // ------------------------------------------------------------ face
  express(dt, a, over, w = 1, jaw = 0) { this.mug.update(dt, a, over, w, jaw); }
}
const tmp = [0, 0, 0];

// Moving off cuts short the tail of a move the player has already finished.
export function cutShort(a, mv, g) {
  if (!mv || mv.hold || mv.loop || mv.upper || !g?.play || a !== g.body?.() || g.cine) return false;
  if (!(a.speed > 1.5 * (a.k || 1)) || mv.t < mv.dur * T.cutShortFrac) return false;
  if (g.play.strike || g.play.m?.dash > 0 || g.play.stun > 0 || g.play.m?.mantle) return false;
  return true;
}
